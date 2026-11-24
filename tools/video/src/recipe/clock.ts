/**
 * The one clock every moment of a video is resolved against.
 *
 * A recipe names moments as seconds, as beats of the music or as words of the take. All
 * three become seconds here, snapped to a frame, so that motion, captions and sound agree
 * to the frame on when something happens.
 */

import type { Moment, Span } from "./types.ts";

/** The beats of the music in video time. Beat 0 is the first beat at or after second 0. */
export interface Grid {
  source: "music" | "tempo" | "none";
  bpm: number | null;
  beats: number[];
}

/** One spoken word of the plate, in plate time. */
export interface Word {
  text: string;
  start: number;
  end: number;
}

export const noGrid: Grid = { source: "none", bpm: null, beats: [] };

export function tempoGrid(bpm: number): Grid {
  return { source: "tempo", bpm, beats: [] };
}

/** Detected beat times are in track time; the video may start part-way into the track. */
export function musicGrid(beatTimes: number[], bpm: number, start: number): Grid {
  const beats = beatTimes.map((time) => time - start).filter((time) => time >= -0.03).map((time) => Math.max(0, time));
  // Detection can miss a beat at the very start; a first beat one period in means beat 0 was at 0.
  const period = 60 / bpm;
  const first = beats[0];
  if (first !== undefined && first > period * 0.75 && first < period * 1.25) beats.unshift(Math.max(0, first - period));
  return { source: "music", bpm, beats };
}

export class ClockError extends Error {}

/** Second of beat `n`. Before the first detected beat and past the last, the tempo carries on. */
export function beatTime(grid: Grid, n: number): number {
  if (grid.bpm === null) throw new ClockError("is timed in beats, but the video has neither music with detected beats nor a tempo");
  const period = 60 / grid.bpm;
  if (grid.beats.length === 0) return n * period;
  const whole = Math.floor(n);
  const last = grid.beats.length - 1;
  // A video joins its track a hair ahead of a beat, so its first frame is a little before beat 0.
  const at = (index: number) => (index < 0 ? grid.beats[0]! + index * period : grid.beats[Math.min(index, last)]! + Math.max(0, index - last) * period);
  return at(whole) + (n - whole) * (at(whole + 1) - at(whole));
}

/** The beat nearest to a second, as a possibly fractional index when the second is off-grid. */
export function beatAt(grid: Grid, seconds: number): number {
  if (grid.bpm === null) throw new ClockError("is timed in beats, but the video has neither music with detected beats nor a tempo");
  const period = 60 / grid.bpm;
  if (grid.beats.length === 0) return seconds / period;
  if (seconds < grid.beats[0]!) return (seconds - grid.beats[0]!) / period;
  let index = 0;
  while (index < grid.beats.length - 1 && grid.beats[index + 1]! <= seconds) index += 1;
  const here = grid.beats[index]!;
  const next = index < grid.beats.length - 1 ? grid.beats[index + 1]! : here + period;
  return index + (seconds - here) / (next - here);
}

export function snap(seconds: number, fps: number): number {
  return Math.round(seconds * fps) / fps;
}

function normalise(text: string): string {
  return text.toLocaleLowerCase("es").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
}

export interface Clock {
  grid: Grid;
  words: Word[];
  fps: number;
}

export function resolveMoment(moment: Moment, clock: Clock): number {
  if (typeof moment === "number") return snap(moment, clock.fps);
  if ("beat" in moment) return snap(beatTime(clock.grid, moment.beat) + (moment.offset ?? 0), clock.fps);

  if (clock.words.length === 0) throw new ClockError("is timed on a word, but there is no transcript yet: run transcribe and cut first");
  let word: Word | undefined;
  if (typeof moment.word === "number") {
    word = clock.words[moment.word];
    if (!word) throw new ClockError(`names word ${moment.word}, but the take has ${clock.words.length} words`);
  } else {
    const wanted = normalise(moment.word);
    const matches = clock.words.filter((entry) => normalise(entry.text) === wanted);
    word = matches[(moment.nth ?? 1) - 1];
    if (!word) throw new ClockError(`names the word "${moment.word}"${moment.nth ? ` (occurrence ${moment.nth})` : ""}, which the take says ${matches.length} time${matches.length === 1 ? "" : "s"}`);
  }
  return snap((moment.edge === "end" ? word.end : word.start) + (moment.offset ?? 0), clock.fps);
}

/** A span in beats is counted from the beat its start falls on, so it ends on a beat too. */
export function resolveSpan(span: Span, start: number, clock: Clock): number {
  if (typeof span === "number") return snap(span, clock.fps);
  const from = beatAt(clock.grid, start);
  return snap(beatTime(clock.grid, from + span.beats) - start, clock.fps);
}
