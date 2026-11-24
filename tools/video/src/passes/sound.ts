/**
 * The sound pass: effects on every hit, music under the voice, and a master at one loudness.
 *
 * The effects come from the score, so a video sounds the way it moves: each cue the build
 * wrote becomes an effect placed to the sample. They are laid into one bus here, in code,
 * and ffmpeg does the rest: cleans the voice, ducks the music while someone speaks, sums
 * the three and masters the result in two passes, the second using the loudness the first
 * measured.
 *
 * Two masters are written, with the music and without it, because a platform's own licensed
 * music is often added at upload and must not fight a track already in the file.
 *
 * A track the recipe marks `untouched` is not mixed at all: it is the master, sample for
 * sample, and the effects are heard only in the master without music.
 */

import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { attachMix } from "../compose/project.ts";
import type { Cue } from "../motion/score.ts";
import type { Studio } from "../paths.ts";
import type { Plan } from "../recipe/plan.ts";
import { ffmpeg, probe } from "../run.ts";
import { synthesise } from "../sound/synth.ts";
import type { Effect } from "../sound/synth.ts";
import { fromDb, readWav, sampleRate, writeWav } from "../sound/wav.ts";
import { sfxNames } from "../theme/theme.ts";
import type { SfxName, Theme } from "../theme/theme.ts";
import { Problems, licenceFile, musicStart, plateFiles } from "../video.ts";
import type { Video } from "../video.ts";
import { buildFiles } from "./build.ts";
import { digest, fileStamp, record } from "./state.ts";

export interface SoundFiles {
  home: string;
  effects: string;
  /** The masters the render muxes: with the music, and without it. */
  master: string;
  masterNoMusic: string;
  report: string;
}

export function soundFiles(video: Video): SoundFiles {
  const home = video.folders.pass("sound");
  return { home, effects: path.join(home, "effects.wav"), master: path.join(home, "mix.wav"), masterNoMusic: path.join(home, "mix-no-music.wav"), report: path.join(home, "report.json") };
}

/** The voice the mix is built around: the cut take's, or the clips' own sound when it is kept. */
export function voiceFile(video: Video): string | null {
  const { recipe, folders } = video;
  if (recipe.footage?.kind === "take") return path.join(folders.pass("cut"), "voice.wav");
  if (recipe.footage?.kind === "clips" && recipe.footage.sound === "keep") return path.join(folders.pass("prepare"), "voice.wav");
  return null;
}

/** An effect from the studio's `sfx/` folder if there is one with that name, else synthesised. */
async function effect(name: SfxName, studio: Studio, scratch: string): Promise<Effect> {
  const files = existsSync(studio.sfx) ? await readdir(studio.sfx) : [];
  const own = files.find((file) => path.parse(file).name === name && /\.(wav|mp3|flac|ogg|m4a|aiff?)$/i.test(file));
  if (!own) return synthesise(name);
  const decoded = path.join(scratch, `${name}.decoded.wav`);
  await ffmpeg(["-i", path.join(studio.sfx, own), "-ac", "1", "-ar", String(sampleRate), "-c:a", "pcm_s16le", decoded]);
  const sidecar = path.join(studio.sfx, `${name}.json`);
  const anchor = existsSync(sidecar) ? Number((JSON.parse(await readFile(sidecar, "utf8")) as { anchor?: number }).anchor ?? 0) : 0;
  return { samples: (await readWav(decoded)).channels[0] ?? new Float32Array(0), anchor };
}

/** Lays every cue's effect into one bus, each so that its anchor lands on the cue. */
async function effectsBus(cues: Cue[], duration: number, studio: Studio, scratch: string): Promise<Float32Array> {
  const bus = new Float32Array(Math.ceil(duration * sampleRate));
  const loaded = new Map<string, Effect>();
  for (const cue of cues) {
    if (!(sfxNames as readonly string[]).includes(cue.sfx)) continue;
    const name = cue.sfx as SfxName;
    const sound = loaded.get(name) ?? (await effect(name, studio, scratch));
    loaded.set(name, sound);
    const gain = fromDb(cue.gainDb);
    const offset = Math.round((cue.at - sound.anchor) * sampleRate);
    for (let index = Math.max(0, -offset); index < sound.samples.length; index += 1) {
      const position = offset + index;
      if (position >= bus.length) break;
      bus[position] = (bus[position] ?? 0) + (sound.samples[index] ?? 0) * gain;
    }
  }
  return bus;
}

interface Loudness {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
}

/** Integrated loudness and true peak of a file, as the mastering filter measures them. */
export async function measure(file: string, target: Theme["sound"]["master"], filters = ""): Promise<Loudness> {
  const chain = `${filters ? `${filters},` : ""}loudnorm=I=${target.lufs}:TP=${target.truePeak}:LRA=11:print_format=json`;
  const { stderr } = await ffmpeg(["-i", file, "-vn", "-af", chain, "-f", "null", "-"]);
  const start = stderr.lastIndexOf("{");
  const end = stderr.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error(`ffmpeg reported no loudness for ${file}.`);
  return JSON.parse(stderr.slice(start, end + 1)) as Loudness;
}

/** The gain, in dB, that takes a file to a loudness. Silence is left alone. */
async function gainTo(file: string, lufs: number, theme: Theme, filters = ""): Promise<number> {
  const measured = Number((await measure(file, theme.sound.master, filters)).input_i);
  return Number.isFinite(measured) ? lufs - measured : 0;
}

/** Speech is levelled to this before the mix, so "under the voice" means the same in every video. */
const voiceLufs = -16;

interface MixInput {
  out: string;
  duration: number;
  effects: string;
  voice: string | null;
  music: { file: string; start: number } | null;
  theme: Theme;
}

async function mix({ out, duration, effects, voice, music, theme }: MixInput): Promise<Loudness | null> {
  const { sound } = theme;
  const inputs: string[] = ["-i", effects];
  const graph: string[] = [];
  const buses: string[] = [];
  let next = 1;

  const effectsGain = voice ? sound.sfx.underVoiceDb : sound.sfx.aloneDb;
  graph.push(`[0:a]aformat=channel_layouts=stereo,volume=${effectsGain}dB[fx]`);
  buses.push("[fx]");

  if (voice) {
    const clean = [`highpass=f=${sound.voice.highpass}`, ...(sound.voice.denoise ? ["afftdn=nf=-25"] : []), ...(sound.voice.compress ? ["acompressor=threshold=-21dB:ratio=3:attack=8:release=140:makeup=2"] : [])].join(",");
    const gain = await gainTo(voice, voiceLufs, theme, clean);
    inputs.push("-i", voice);
    graph.push(`[${next}:a]${clean},volume=${gain.toFixed(2)}dB,aformat=channel_layouts=stereo,asplit=2[voice][key]`);
    buses.push("[voice]");
    next += 1;
  }

  if (music) {
    const window = ["-ss", String(music.start), "-t", String(duration)];
    // With a voice the bed is set where it plays in the gaps; the voice then pushes it down to `underVoiceDb`.
    const level = (voice ? sound.music.underVoiceDb + sound.music.duckDb : sound.music.aloneDb) + (await gainTo(music.file, voiceLufs, theme, `atrim=${music.start}:${music.start + duration},asetpts=PTS-STARTPTS`));
    inputs.push(...window, "-i", music.file);
    const fade = `afade=t=in:d=0.008,afade=t=out:st=${Math.max(0, duration - sound.music.fadeOut).toFixed(3)}:d=${sound.music.fadeOut}`;
    graph.push(`[${next}:a]aformat=channel_layouts=stereo,volume=${level.toFixed(2)}dB,${fade}[bed]`);
    if (voice) {
      // The voice keys a compressor on the music: it sits down while someone speaks and comes back after.
      // Speech levelled to -16 LUFS sits about 14 dB over this threshold, which sets the ratio.
      const over = 14;
      const ratio = 1 / (1 - Math.min(sound.music.duckDb, over - 1) / over);
      graph.push(`[bed][key]sidechaincompress=threshold=-34dB:ratio=${ratio.toFixed(2)}:attack=${sound.music.attackMs}:release=${sound.music.releaseMs}:makeup=1[music]`);
      buses.push("[music]");
    } else buses.push("[bed]");
    next += 1;
  } else if (voice) graph.push("[key]anullsink");

  graph.push(`${buses.join("")}amix=inputs=${buses.length}:normalize=0:duration=longest,apad=whole_dur=${duration},atrim=0:${duration}[sum]`);
  const raw = out.replace(/\.wav$/, ".raw.wav");
  await ffmpeg([...inputs, "-filter_complex", graph.join(";"), "-map", "[sum]", "-ar", String(sampleRate), "-c:a", "pcm_f32le", raw]);

  // Effects alone are a few short hits: there is no programme loudness to bring to a target.
  if (!voice && !music) {
    await ffmpeg(["-i", raw, "-af", "alimiter=limit=0.89:level=false", "-c:a", "pcm_s16le", out]);
    await rm(raw, { force: true });
    return null;
  }

  // The master is one gain and a limiter, measured and corrected until the file itself reads
  // the target: the limiter takes a little loudness back, and its ceiling is for sample peaks.
  const { lufs, truePeak } = sound.master;
  let mastered = await measure(raw, sound.master);
  let gain = lufs - Number(mastered.input_i);
  let ceiling = truePeak - 0.4;
  for (let pass = 0; pass < 4; pass += 1) {
    await ffmpeg(["-i", raw, "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=${fromDb(ceiling).toFixed(4)}:level=false:attack=4:release=60`, "-ar", String(sampleRate), "-c:a", "pcm_s16le", out]);
    mastered = await measure(out, sound.master);
    const quiet = lufs - Number(mastered.input_i);
    const over = Number(mastered.input_tp) - truePeak;
    if (Math.abs(quiet) <= 0.1 && over <= 0) break;
    gain += quiet;
    if (over > 0) ceiling -= over + 0.1;
  }
  await rm(raw, { force: true });
  return mastered;
}

/** The track as it was delivered, laid from its first sample: nothing is added to it and nothing is changed. */
async function lay(track: string, duration: number, out: string, theme: Theme): Promise<Loudness> {
  await ffmpeg(["-i", track, "-vn", "-af", `aformat=channel_layouts=stereo,apad=whole_dur=${duration},atrim=0:${duration}`, "-ar", String(sampleRate), "-c:a", "pcm_s16le", out]);
  return measure(out, theme.sound.master);
}

export interface SoundReport {
  cues: number;
  music: string | null;
  /** True when the track was laid as delivered, so the master's loudness is the track's own. */
  untouched: boolean;
  voice: boolean;
  /** Loudness of each master, measured on the file. Null when there is only effects. */
  master: { lufs: number; truePeak: number } | null;
  masterNoMusic: { lufs: number; truePeak: number } | null;
}

export async function sound(video: Video): Promise<SoundReport> {
  const { recipe, studio, theme, folders } = video;
  const build = buildFiles(video);
  if (!existsSync(build.score) || !existsSync(build.plan)) throw new Problems("sound", [`there is no build to put sound on; run: npm run video build ${video.slug}`]);
  const { cues } = JSON.parse(await readFile(build.score, "utf8")) as { cues: Cue[] };
  const plan = JSON.parse(await readFile(build.plan, "utf8")) as Plan;
  const files = soundFiles(video);
  await mkdir(files.home, { recursive: true });

  let music: MixInput["music"] = null;
  if (recipe.music) {
    const file = path.join(studio.music, recipe.music.file);
    if (!existsSync(file)) throw new Problems("music", [`${recipe.music.file} is not in ${studio.music}`]);
    if (!existsSync(licenceFile(studio, recipe.music.file))) {
      throw new Problems("music", [`${recipe.music.file} has no licence beside it. Write where the track came from and what its licence allows in ${licenceFile(studio, recipe.music.file)}`]);
    }
    const start = await musicStart(studio, recipe.music);
    const length = (await probe(file)).duration;
    if (recipe.music.untouched && length > plan.duration + 1e-3) {
      throw new Problems("music", [`${recipe.music.file} is untouched and lasts ${length.toFixed(3)} s, but the video lasts ${plan.duration.toFixed(3)} s and would cut it. Make the video at least as long as the track.`]);
    }
    if (length - start < plan.duration - 0.05) console.warn(`  note: ${recipe.music.file} ends ${(plan.duration - (length - start)).toFixed(1)} s before the video does; the rest plays without music.`);
    music = { file, start };
  }
  const untouched = recipe.music?.untouched === true;

  const voicePath = voiceFile(video);
  const voice = voicePath && existsSync(voicePath) ? voicePath : null;
  if (voicePath && !voice) throw new Problems("sound", ["the footage's sound is not ready; run the footage passes first"]);
  if (untouched && voice) throw new Problems("music", [`${recipe.music?.file} is untouched, and a video with a voice has to mix its music under it. Drop untouched.`]);

  const bus = await effectsBus(cues, plan.duration, studio, files.home);
  await writeWav(files.effects, { rate: sampleRate, channels: [bus] });

  const shared = { duration: plan.duration, effects: files.effects, voice, theme };
  const withMusic = untouched && music ? await lay(music.file, plan.duration, files.master, theme) : await mix({ ...shared, out: files.master, music });
  const withoutMusic = music ? await mix({ ...shared, out: files.masterNoMusic, music: null }) : withMusic;
  if (!music) await ffmpeg(["-i", files.master, "-c:a", "copy", files.masterNoMusic]);

  const read = (loudness: Loudness | null) => (loudness ? { lufs: Number(loudness.input_i), truePeak: Number(loudness.input_tp) } : null);
  const report: SoundReport = { cues: cues.length, music: recipe.music?.file ?? null, untouched, voice: voice !== null, master: read(withMusic), masterNoMusic: read(withoutMusic) };
  await writeFile(files.report, `${JSON.stringify(report, null, 2)}\n`);

  // The built compositions get the mix, so the preview plays with sound.
  for (const format of recipe.formats) {
    const project = build.project(format);
    if (existsSync(path.join(project, "index.html"))) await attachMix(project, files.master, plan.duration);
  }
  await record(folders, "sound", await soundInputs(video));
  return report;
}

export async function soundInputs(video: Video): Promise<string> {
  const { recipe, studio } = video;
  const voice = voiceFile(video);
  const plate = plateFiles(video);
  return digest(await fileStamp(buildFiles(video).score), video.theme.sound, recipe.music ?? null, recipe.music ? await fileStamp(path.join(studio.music, recipe.music.file)) : null, voice ? await fileStamp(voice) : null, plate ? await fileStamp(plate.video) : null);
}
