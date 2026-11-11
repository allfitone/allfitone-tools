/**
 * The render pass: from built compositions to the files that get published.
 *
 * HyperFrames renders the picture; the sound is the master the sound pass made, muxed here
 * so its encode is ours to control. When type is set behind the person the picture takes
 * two stages: the behind layer is rendered alone with transparency, ffmpeg lays it between
 * the footage and the cut-out person, and the main composition plays over that base.
 *
 * What lands in `exports/<video>/` is the video with music, the video without it, a cover
 * frame, and the caption text. The loudness printed at the end is measured on the final
 * file, not assumed from the mix.
 */

import { existsSync } from "node:fs";
import { copyFile, link, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { fitPlate } from "../compose/frame.ts";
import type { Plan } from "../recipe/plan.ts";
import type { FormatId } from "../recipe/types.ts";
import { ffmpeg, hyperframes } from "../run.ts";
import { formatOf } from "../theme/theme.ts";
import { Problems, plateFiles } from "../video.ts";
import type { Video } from "../video.ts";
import type { Built } from "./build.ts";
import { matteFile } from "./matte.ts";
import { measure, soundFiles } from "./sound.ts";
import { digest, record } from "./state.ts";

export interface Exported {
  format: FormatId;
  file: string;
  /** Loudness and true peak of the exported file. Null when it carries only effects. */
  lufs: number | null;
  truePeak: number | null;
}

export interface RenderOptions {
  /** A quick, rougher encode for checking timing. */
  draft?: boolean;
}

function workers(): string {
  return String(Math.max(1, Math.floor(os.availableParallelism() / 2)));
}

async function renderComposition(video: Video, project: string, out: string, options: RenderOptions & { transparent?: boolean }): Promise<void> {
  await mkdir(video.studio.cache, { recursive: true });
  await rm(out, { force: true });
  const args = ["render", project, "-o", out, "--workers", workers(), "--frames-cache-dir", video.studio.cache, "--quiet"];
  if (options.transparent) args.push("--format", "mov");
  else args.push("--quality", options.draft ? "draft" : "high");
  await hyperframes(args);
  if (!existsSync(out)) throw new Error(`The renderer finished without writing ${out}.`);
}

/** Footage, then the behind layer, then the person cut out of the same footage on top. */
async function composeBase(video: Video, plan: Plan, format: FormatId, behind: string, out: string): Promise<void> {
  const plate = plateFiles(video);
  const matte = matteFile(video);
  if (!plate || !plan.footage) throw new Error("A behind layer needs footage.");
  if (!existsSync(matte)) throw new Problems("render", [`this video sets text behind the person, which needs the matte; run: npm run video matte ${video.slug}`]);
  const frame = formatOf(video.theme, format);
  const fit = fitPlate(frame, plan.footage.face);
  const crop = `scale=${fit.scaled.width}:${fit.scaled.height}:flags=lanczos,crop=${frame.width}:${frame.height}:${fit.offset.x}:${fit.offset.y}`;
  const graph = [
    `[0:v]${crop},split[ground][source]`,
    `[2:v]${crop},format=gray[matte]`,
    "[source][matte]alphamerge[person]",
    "[ground][1:v]overlay=eof_action=pass[lettered]",
    "[lettered][person]overlay=format=auto,format=yuv420p[out]",
  ].join(";");
  await ffmpeg(["-i", plate.video, "-i", behind, "-i", matte, "-filter_complex", graph, "-map", "[out]", "-t", String(plan.footage.duration), "-r", String(plan.fps), "-c:v", "libx264", "-preset", "medium", "-crf", "12", "-an", out]);
}

function srtTime(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  const pad = (value: number, width = 2) => String(value).padStart(width, "0");
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

export function subtitles(plan: Plan): string {
  return plan.captions.map((caption, index) => `${index + 1}\n${srtTime(caption.start)} --> ${srtTime(caption.end)}\n${caption.words.map((word) => word.text).join(" ")}\n`).join("\n");
}

export async function render(video: Video, built: Built, options: RenderOptions = {}): Promise<Exported[]> {
  const { slug, folders, recipe, theme } = video;
  const { plan } = built;
  const home = folders.pass("render");
  const sound = soundFiles(video);
  if (!existsSync(sound.master)) throw new Problems("render", [`there is no mix yet; run: npm run video sound ${slug}`]);
  await mkdir(home, { recursive: true });
  await mkdir(folders.exports, { recursive: true });

  const exported: Exported[] = [];
  for (const { format, main, behind } of built.projects) {
    if (behind) {
      const layer = path.join(home, `${format}-behind.mov`);
      const base = path.join(home, `${format}-base.mp4`);
      await renderComposition(video, behind, layer, { transparent: true });
      await composeBase(video, plan, format, layer, base);
      // The main composition now plays over the base instead of the bare footage.
      const target = path.join(main, "assets", "plate.mp4");
      await rm(target, { force: true });
      await link(base, target).catch(() => copyFile(base, target));
    }

    const picture = path.join(home, `${format}.mp4`);
    await renderComposition(video, main, picture, options);

    const mux = (master: string, out: string) =>
      ffmpeg(["-i", picture, "-i", master, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-movflags", "+faststart", "-t", String(plan.duration), out]);
    const file = path.join(folders.exports, `${slug}-${format}.mp4`);
    await mux(sound.master, file);
    if (recipe.music) await mux(sound.masterNoMusic, path.join(folders.exports, `${slug}-${format}-no-music.mp4`));

    const cover = plan.cover ?? built.keys[0] ?? 0;
    await ffmpeg(["-ss", cover.toFixed(3), "-i", picture, "-frames:v", "1", "-update", "1", path.join(folders.exports, `${slug}-${format}-cover.png`)]);

    const programme = recipe.music || plan.footage ? await measure(file, theme.sound.master) : null;
    exported.push({ format, file, lufs: programme ? Number(programme.input_i) : null, truePeak: programme ? Number(programme.input_tp) : null });
  }

  if (recipe.caption) await writeFile(path.join(folders.exports, "caption.txt"), `${recipe.caption}\n`);
  if (plan.captions.length > 0) await writeFile(path.join(folders.exports, "captions.srt"), subtitles(plan));
  await record(folders, "render", digest(plan, options));
  return exported;
}
