/**
 * The prepare pass: turns footage as it came off the camera into something every later pass
 * can rely on: upright, 1080 x 1920, a constant frame rate, sound beside it as a WAV.
 *
 * A take is normalised whole and goes on to be transcribed and cut. Clips are trimmed to
 * their beats and laid end to end here, which makes them the plate straight away.
 * The shots a take cuts away to are made the same way, but by the build: their windows are
 * only known once the take is cut and its words have their final times.
 * The originals in the studio's `footage/` folder are only ever read.
 */

import { existsSync } from "node:fs";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { plateSize } from "../compose/frame.ts";
import type { PreparedInsert } from "../compose/project.ts";
import { ClockError, resolveSpan } from "../recipe/clock.ts";
import type { PlannedOverlay } from "../recipe/plan.ts";
import type { ClipsFootage, TakeFootage } from "../recipe/types.ts";
import { ffmpeg, probe } from "../run.ts";
import { sampleRate } from "../sound/wav.ts";
import { Problems, gridOf } from "../video.ts";
import type { Video } from "../video.ts";
import { digest, fileStamp, record } from "./state.ts";

export interface PrepareFiles {
  home: string;
  /** The normalised take, picture only. */
  source: string;
  /** The take's sound, mono, for transcription and for measuring silences. */
  audio: string;
  info: string;
}

export function prepareFiles(video: Video): PrepareFiles {
  const home = video.folders.pass("prepare");
  return { home, source: path.join(home, "source.mp4"), audio: path.join(home, "audio.wav"), info: path.join(home, "info.json") };
}

const picture = ["-c:v", "libx264", "-preset", "medium", "-crf", "14", "-pix_fmt", "yuv420p"];

const centre = { x: 0.5, y: 0.5 };

/** Fills the vertical frame, keeping `focus` in it when the source is wider or taller. */
function upright(fps: number, focus = centre): string {
  const { width, height } = plateSize;
  return `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height}:(iw-${width})*${focus.x}:(ih-${height})*${focus.y},fps=${fps},setsar=1`;
}

function footageFile(video: Video, name: string): string {
  const file = path.join(video.studio.footage, name);
  if (!existsSync(file)) throw new Problems("footage", [`${name} is not in ${video.studio.footage}`]);
  return file;
}

async function prepareTake(video: Video, footage: TakeFootage, files: PrepareFiles): Promise<void> {
  const { fps } = video.theme;
  const original = footageFile(video, footage.file);
  const found = await probe(original);
  if (!found.hasVideo) throw new Problems("footage", [`${footage.file} has no picture`]);
  if (!found.hasAudio) throw new Problems("footage", [`${footage.file} has no sound; a take to camera needs its voice`]);

  await ffmpeg(["-i", original, "-vf", upright(fps), ...picture, "-g", String(fps), "-an", files.source]);
  await ffmpeg(["-i", original, "-vn", "-ac", "1", "-ar", String(sampleRate), "-c:a", "pcm_s16le", files.audio]);
  const prepared = await probe(files.source);
  await writeFile(files.info, `${JSON.stringify({ duration: prepared.duration, original: { file: footage.file, width: found.width, height: found.height, fps: found.fps, rotation: found.rotation } }, null, 2)}\n`);
}

async function prepareClips(video: Video, footage: ClipsFootage, files: PrepareFiles): Promise<void> {
  const { fps } = video.theme;
  const clock = { grid: await gridOf(video), fps, words: [] };
  const problems: string[] = [];
  const parts: string[] = [];
  const cuts: number[] = [];
  let cursor = 0;

  for (const [index, clip] of footage.clips.entries()) {
    const original = footageFile(video, clip.file);
    const found = await probe(original);
    let length: number;
    try {
      length = resolveSpan(clip.duration, cursor, clock);
    } catch (error) {
      if (!(error instanceof ClockError)) throw error;
      problems.push(`footage.clips[${index}].duration ${error.message}`);
      continue;
    }
    const from = clip.from ?? 0;
    if (from + length > found.duration + 0.05) problems.push(`footage.clips[${index}]: needs ${length.toFixed(2)} s from second ${from}, but ${clip.file} is ${found.duration.toFixed(2)} s long`);
    const part = path.join(files.home, `clip-${String(index + 1).padStart(2, "0")}.mp4`);
    // Every part carries a sound track, silent if the clip has none, so they join cleanly.
    const silence = found.hasAudio ? [] : ["-f", "lavfi", "-t", String(length), "-i", `anullsrc=r=${sampleRate}:cl=mono`];
    await ffmpeg([
      ...["-ss", String(from), "-t", String(length), "-i", original],
      ...silence,
      ...["-map", "0:v:0", "-map", found.hasAudio ? "0:a:0" : "1:a:0"],
      ...["-vf", upright(fps, clip.focus), "-frames:v", String(Math.round(length * fps)), ...picture, "-g", String(fps)],
      ...["-ac", "1", "-ar", String(sampleRate), "-c:a", "aac", "-b:a", "192k"],
      part,
    ]);
    parts.push(part);
    cuts.push(cursor);
    cursor += length;
  }
  if (problems.length > 0) throw new Problems("The clips cannot be laid out:", problems);

  const list = path.join(files.home, "clips.txt");
  await writeFile(list, parts.map((part) => `file '${part.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"));
  const joined = path.join(files.home, "joined.mp4");
  await ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-c", "copy", joined]);
  await ffmpeg(["-i", joined, "-map", "0:v:0", "-c", "copy", "-an", path.join(files.home, "plate.mp4")]);
  await ffmpeg(["-i", joined, "-vn", "-ac", "1", "-ar", String(sampleRate), "-c:a", "pcm_s16le", path.join(files.home, "voice.wav")]);
  await rm(joined, { force: true });
  await writeFile(path.join(files.home, "plate.json"), `${JSON.stringify({ duration: cursor, cuts }, null, 2)}\n`);
}

/**
 * Cuts each insert's shot to its window, upright and at the take's frame rate, into `home`.
 * A shot is named after everything it is cut from, so a rebuild only cuts what changed.
 */
export async function prepareInserts(video: Video, overlays: PlannedOverlay[], home: string): Promise<PreparedInsert[]> {
  const { fps } = video.theme;
  const problems: string[] = [];
  const prepared: PreparedInsert[] = [];
  for (const [index, planned] of overlays.entries()) {
    const { overlay } = planned;
    if (overlay.type !== "insert") continue;
    const original = path.join(video.studio.footage, overlay.file);
    if (!existsSync(original)) {
      problems.push(`overlays[${index}]: ${overlay.file} is not in ${video.studio.footage}`);
      continue;
    }
    const found = await probe(original);
    const from = overlay.from ?? 0;
    const length = planned.end - planned.start;
    if (!found.hasVideo) problems.push(`overlays[${index}]: ${overlay.file} has no picture`);
    else if (from + length > found.duration + 0.05) problems.push(`overlays[${index}]: needs ${length.toFixed(2)} s from second ${from}, but ${overlay.file} is ${found.duration.toFixed(2)} s long`);
    // Once the build is known to fail, the rest are still checked but no longer cut.
    if (problems.length > 0) continue;

    const file = path.join(home, `${digest(await fileStamp(original), from, length, overlay.focus ?? null, fps)}.mp4`);
    if (!existsSync(file)) {
      await mkdir(home, { recursive: true });
      // Written aside and moved in whole, so a cut that stops halfway is never taken for a finished one.
      const partial = `${file.slice(0, -".mp4".length)}.part.mp4`;
      await ffmpeg(["-ss", String(from), "-t", String(length), "-i", original, "-vf", upright(fps, overlay.focus), "-frames:v", String(Math.round(length * fps)), ...picture, "-g", String(fps), "-an", partial]);
      await rename(partial, file);
    }
    prepared.push({ id: planned.id, file, start: planned.start, end: planned.end, focus: overlay.focus ?? centre });
  }
  if (problems.length > 0) throw new Problems("The inserts cannot be cut:", problems);
  return prepared;
}

export async function prepare(video: Video): Promise<void> {
  const { footage } = video.recipe;
  if (!footage) throw new Problems("prepare", ["this video has no footage: it is motion graphics only, and starts at build"]);
  const files = prepareFiles(video);
  await rm(files.home, { recursive: true, force: true });
  await mkdir(files.home, { recursive: true });
  if (footage.kind === "take") await prepareTake(video, footage, files);
  else await prepareClips(video, footage, files);
  await record(video.folders, "prepare", await prepareInputs(video));
}

export async function prepareInputs(video: Video): Promise<string> {
  const { footage, tempo, music } = video.recipe;
  if (!footage) return digest(null);
  const names = footage.kind === "take" ? [footage.file] : footage.clips.map((clip) => clip.file);
  const stamps = await Promise.all(names.map((name) => fileStamp(path.join(video.studio.footage, name))));
  return digest(footage.kind === "take" ? footage.file : [footage, tempo, music], stamps, video.theme.fps);
}
