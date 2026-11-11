/**
 * The cut pass: proposes what to take out of a take, and makes the plate once a person agrees.
 *
 * It runs in two steps on purpose. `proposeCut` writes `cut.json`, the whole take as a list
 * of segments each marked keep or not, with the reason for every one it would drop: a pause,
 * a false start said again straight after, the dead air before the first word and after the
 * last. A person reads it, flips whatever they disagree with, and approves. Only then does
 * `applyCut` cut the picture and the sound and move every word to its new time.
 *
 * The transcript says roughly where a word ends; where speech actually stops is measured on
 * the sound itself, so a cut never clips a syllable.
 */

import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import type { Word } from "../recipe/clock.ts";
import { snap } from "../recipe/clock.ts";
import { ffmpeg } from "../run.ts";
import { loudness, readWav, sampleRate } from "../sound/wav.ts";
import type { Theme } from "../theme/theme.ts";
import { Problems } from "../video.ts";
import type { Video } from "../video.ts";
import { prepareFiles } from "./prepare.ts";
import { digest, fileStamp, record } from "./state.ts";
import { transcribeFiles } from "./transcribe.ts";

export interface Segment {
  from: number;
  to: number;
  keep: boolean;
  /** What is said in a kept segment, or why a dropped one is dropped. */
  text?: string;
  reason?: string;
}

export interface CutFiles {
  home: string;
  proposal: string;
  plate: string;
  info: string;
  /** The transcript's words with their edges pulled in to the sound, in the take's time. */
  sourceWords: string;
  /** The same words in the plate's time, once the cut is applied. */
  words: string;
  voice: string;
}

export function cutFiles(video: Video): CutFiles {
  const home = video.folders.pass("cut");
  return { home, proposal: path.join(home, "cut.json"), plate: path.join(home, "plate.mp4"), info: path.join(home, "plate.json"), sourceWords: path.join(home, "words.source.json"), words: path.join(home, "words.json"), voice: path.join(home, "voice.wav") };
}

const window = 0.01;
/** A removal shorter than this is not worth a jump in the picture. */
const shortestCut = 0.18;

function plain(text: string): string {
  return text.toLocaleLowerCase("es").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
}

interface Removal {
  from: number;
  to: number;
  reason: string;
}

/** Where speech really ends after `time`, and where it really starts before it. */
function speechEdges(levels: Float32Array, silenceDb: number) {
  const loud = (index: number) => (levels[index] ?? -120) > silenceDb;
  return {
    endAfter(time: number, limit: number): number {
      let index = Math.max(0, Math.floor(time / window) - 8);
      const last = Math.min(levels.length - 1, Math.floor(limit / window));
      // Walk on while there is sound; three quiet windows in a row is the end of the word.
      let quiet = 0;
      let end = time;
      for (; index <= last && quiet < 3; index += 1) {
        if (loud(index)) {
          quiet = 0;
          end = Math.max(end, (index + 1) * window);
        } else if (index * window >= time) quiet += 1;
      }
      return Math.min(end, limit);
    },
    startBefore(time: number, limit: number): number {
      let index = Math.min(levels.length - 1, Math.ceil(time / window) + 8);
      const first = Math.max(0, Math.ceil(limit / window));
      let quiet = 0;
      let start = time;
      for (; index >= first && quiet < 3; index -= 1) {
        if (loud(index)) {
          quiet = 0;
          start = Math.min(start, index * window);
        } else if (index * window <= time) quiet += 1;
      }
      return Math.max(start, limit);
    },
  };
}

/**
 * Pulls each word's edges in to where its sound is. Whisper stretches a word over the
 * silence beside it, most of all the first word of a take and any word after a pause.
 */
export function tightenWords(words: Word[], levels: Float32Array, silenceDb: number): Word[] {
  const loud = (index: number) => (levels[index] ?? -120) > silenceDb;
  return words.map((word) => {
    let first = Math.floor(word.start / window);
    let last = Math.ceil(word.end / window) - 1;
    while (first < last && !loud(first)) first += 1;
    while (last > first && !loud(last)) last -= 1;
    // A word with no sound of its own is left as the transcript has it.
    if (!loud(first)) return word;
    const start = first * window;
    const end = (last + 1) * window;
    return { text: word.text, start: start - word.start > 0.05 ? Math.round(start * 1000) / 1000 : word.start, end: word.end - end > 0.05 ? Math.round(end * 1000) / 1000 : word.end };
  });
}

/** A false start: the same two or more words said, abandoned, and said again right after. */
function repeats(words: Word[]): Removal[] {
  const found: Removal[] = [];
  const keys = words.map((word) => plain(word.text));
  let index = 0;
  while (index < words.length) {
    let matched = false;
    for (let gap = 2; gap <= 8 && !matched; gap += 1) {
      let length = 0;
      while (index + gap + length < words.length && length < gap && keys[index + length] !== "" && keys[index + length] === keys[index + gap + length]) length += 1;
      if (length >= 2) {
        const first = words[index];
        const again = words[index + gap];
        if (first && again) found.push({ from: first.start, to: again.start, reason: `repeat: "${words.slice(index, index + gap).map((word) => word.text).join(" ")}" is said again straight after` });
        index += gap;
        matched = true;
      }
    }
    if (!matched) index += 1;
  }
  return found;
}

export function proposeSegments(words: Word[], levels: Float32Array, duration: number, cut: Theme["cut"], fps: number): Segment[] {
  const edges = speechEdges(levels, cut.silenceDb);
  const removals: Removal[] = [];
  const first = words[0];
  const last = words.at(-1);
  if (!first || !last) return [{ from: 0, to: duration, keep: true, text: "" }];

  const head = edges.startBefore(first.start, 0) - cut.padBefore;
  if (head > shortestCut) removals.push({ from: 0, to: head, reason: `${head.toFixed(2)} s before the first word` });
  for (let index = 0; index < words.length - 1; index += 1) {
    const here = words[index];
    const next = words[index + 1];
    if (!here || !next || next.start - here.end <= cut.maxPause) continue;
    const from = edges.endAfter(here.end, next.start) + cut.padAfter;
    const to = edges.startBefore(next.start, here.end) - cut.padBefore;
    if (to - from > shortestCut) removals.push({ from, to, reason: `pause of ${(next.start - here.end).toFixed(2)} s` });
  }
  const tail = edges.endAfter(last.end, duration) + cut.padAfter;
  if (duration - tail > shortestCut) removals.push({ from: tail, to: duration, reason: `${(duration - tail).toFixed(2)} s after the last word` });
  // A repeat is cut just ahead of each word's onset, the same lead a pause leaves.
  for (const repeat of repeats(words)) removals.push({ ...repeat, from: Math.max(0, repeat.from - cut.padBefore), to: repeat.to - cut.padBefore });

  // Removals that overlap, or that have no word between them, become one: a kept sliver
  // of silence would only be a flash of picture. The take is then removals and what is left.
  removals.sort((a, b) => a.from - b.from);
  const wordBetween = (from: number, to: number) => words.some((word) => (word.start + word.end) / 2 >= from && (word.start + word.end) / 2 < to);
  const merged: Removal[] = [];
  for (const removal of removals) {
    const before = merged.at(-1);
    if (before && (removal.from <= before.to || !wordBetween(before.to, removal.from))) {
      before.to = Math.max(before.to, removal.to);
      before.reason = `${before.reason}; ${removal.reason}`;
    } else merged.push({ ...removal });
  }

  const segments: Segment[] = [];
  const said = (from: number, to: number) => words.filter((word) => (word.start + word.end) / 2 >= from && (word.start + word.end) / 2 < to).map((word) => word.text).join(" ");
  let cursor = 0;
  for (const removal of merged) {
    const from = snap(removal.from, fps);
    const to = snap(removal.to, fps);
    if (from > cursor) segments.push({ from: cursor, to: from, keep: true, text: said(cursor, from) });
    if (to > from) segments.push({ from, to, keep: false, reason: removal.reason });
    cursor = Math.max(cursor, to);
  }
  const end = snap(duration, fps);
  if (end > cursor) segments.push({ from: cursor, to: end, keep: true, text: said(cursor, end) });
  return segments;
}

/**
 * Moves each word to the plate's time. A word belongs to the kept segment it overlaps most,
 * and is dropped only when almost none of it survived the cut.
 */
export function remapWords(words: Word[], segments: Segment[]): Word[] {
  const kept = segments.filter((segment) => segment.keep);
  const offsets: number[] = [];
  let total = 0;
  for (const segment of kept) {
    offsets.push(total);
    total += segment.to - segment.from;
  }
  const moved: Word[] = [];
  for (const word of words) {
    let best = -1;
    let most = 0;
    kept.forEach((segment, index) => {
      const overlap = Math.min(word.end, segment.to) - Math.max(word.start, segment.from);
      if (overlap > most) {
        most = overlap;
        best = index;
      }
    });
    const segment = kept[best];
    if (!segment || most < Math.min(0.15, (word.end - word.start) * 0.5)) continue;
    const base = (offsets[best] ?? 0) - segment.from;
    moved.push({ text: word.text, start: Math.round((Math.max(word.start, segment.from) + base) * 1000) / 1000, end: Math.round((Math.min(word.end, segment.to) + base) * 1000) / 1000 });
  }
  return moved;
}

async function sourceDuration(video: Video): Promise<number> {
  return (JSON.parse(await readFile(prepareFiles(video).info, "utf8")) as { duration: number }).duration;
}

export interface Proposal {
  segments: Segment[];
  removed: number;
  kept: number;
}

export async function proposeCut(video: Video): Promise<Proposal> {
  const { recipe, theme } = video;
  if (recipe.footage?.kind !== "take") throw new Problems("cut", ["only a take to camera is cut"]);
  const prepared = prepareFiles(video);
  const transcript = transcribeFiles(video);
  if (!existsSync(transcript.words)) throw new Problems("cut", [`the take is not transcribed yet; run: npm run video transcribe ${video.slug}`]);
  const duration = await sourceDuration(video);
  const files = cutFiles(video);
  await mkdir(files.home, { recursive: true });

  const audio = await readWav(prepared.audio);
  const levels = loudness(audio.channels[0] ?? new Float32Array(0), audio.rate, window);
  const words = tightenWords(JSON.parse(await readFile(transcript.words, "utf8")) as Word[], levels, theme.cut.silenceDb);
  await writeFile(files.sourceWords, `${JSON.stringify(words, null, 1)}\n`);

  const segments: Segment[] =
    recipe.footage.cut === false
      ? [{ from: 0, to: snap(duration, theme.fps), keep: true, text: words.map((word) => word.text).join(" ") }]
      : proposeSegments(words, levels, duration, theme.cut, theme.fps);
  await writeFile(files.proposal, `${JSON.stringify({ how: "Each segment is kept or dropped. Change keep to true or false, or move from/to (seconds of the prepared take), then approve.", segments }, null, 2)}\n`);
  await record(video.folders, "cut", await cutInputs(video));
  const length = (keep: boolean) => segments.filter((segment) => segment.keep === keep).reduce((sum, segment) => sum + segment.to - segment.from, 0);
  return { segments, removed: length(false), kept: length(true) };
}

export interface Applied {
  duration: number;
  words: number;
  /** Words of the transcript that fell entirely inside what was dropped. */
  dropped: string[];
}

export async function applyCut(video: Video): Promise<Applied> {
  const { theme } = video;
  const files = cutFiles(video);
  const prepared = prepareFiles(video);
  if (!existsSync(files.proposal)) throw new Problems("cut", [`there is no cut to apply; run: npm run video cut ${video.slug}`]);
  const { segments } = JSON.parse(await readFile(files.proposal, "utf8")) as { segments: Segment[] };
  const kept = segments.filter((segment) => segment.keep).map((segment) => ({ ...segment, from: snap(segment.from, theme.fps), to: snap(segment.to, theme.fps) }));
  const problems: string[] = [];
  kept.forEach((segment, index) => {
    const before = kept[index - 1];
    if (segment.to <= segment.from) problems.push(`a kept segment ends (${segment.to}) before it starts (${segment.from})`);
    if (before && segment.from < before.to) problems.push(`the segment at ${segment.from} starts before the one before it ends (${before.to})`);
  });
  if (kept.length === 0) problems.push("nothing is kept");
  if (problems.length > 0) throw new Problems("cut.json cannot be applied:", problems);

  // Picture and sound are trimmed from the same list, so they cannot drift. Each sound
  // segment gets a few milliseconds of fade at both ends: a hard cut in a waveform clicks.
  const fade = 0.006;
  const graph: string[] = [];
  kept.forEach((segment, index) => {
    const length = segment.to - segment.from;
    graph.push(`[0:v]trim=start=${segment.from}:end=${segment.to},setpts=PTS-STARTPTS[v${index}]`);
    graph.push(`[1:a]atrim=start=${segment.from}:end=${segment.to},asetpts=PTS-STARTPTS,afade=t=in:d=${fade},afade=t=out:st=${Math.max(0, length - fade).toFixed(4)}:d=${fade}[a${index}]`);
  });
  graph.push(`${kept.map((_, index) => `[v${index}][a${index}]`).join("")}concat=n=${kept.length}:v=1:a=1[v][a]`);
  const script = path.join(files.home, "cut.filter");
  await writeFile(script, graph.join(";\n"));
  const fps = String(theme.fps);
  await ffmpeg(["-i", prepared.source, "-i", prepared.audio, "-/filter_complex", script, "-map", "[v]", "-r", fps, "-c:v", "libx264", "-preset", "medium", "-crf", "14", "-pix_fmt", "yuv420p", "-g", fps, "-an", files.plate, "-map", "[a]", "-ac", "1", "-ar", String(sampleRate), "-c:a", "pcm_s16le", files.voice]);

  const words = JSON.parse(await readFile(files.sourceWords, "utf8")) as Word[];
  const moved = remapWords(words, kept);
  const duration = kept.reduce((sum, segment) => sum + segment.to - segment.from, 0);
  await writeFile(files.words, `${JSON.stringify(moved, null, 1)}\n`);
  await writeFile(files.info, `${JSON.stringify({ duration, segments: kept.map(({ from, to }) => ({ from, to })) }, null, 2)}\n`);

  const inside = (word: Word) => kept.some((segment) => Math.min(word.end, segment.to) - Math.max(word.start, segment.from) > 0);
  return { duration, words: moved.length, dropped: words.filter((word) => !inside(word)).map((word) => word.text) };
}

export async function cutInputs(video: Video): Promise<string> {
  const footage = video.recipe.footage;
  return digest(await fileStamp(transcribeFiles(video).words), video.theme.cut, footage?.kind === "take" ? footage.cut !== false : null);
}
