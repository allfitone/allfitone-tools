/**
 * Turns a recipe into a plan: every scene, overlay and caption with its start and end in
 * seconds on the one clock.
 *
 * The plan is the same for every format. It is what the stage draws, what the motion is
 * written against and what the sound pass places its effects on, so it is also where a
 * recipe that cannot be timed (overlapping scenes, a beat with no music, a word the take
 * never says) is refused, with the field named.
 */

import { ClockError, beatAt, beatTime, resolveMoment, resolveSpan, snap } from "./clock.ts";
import type { Clock, Grid, Word } from "./clock.ts";
import { sessionMomentNames } from "./types.ts";
import type { Box, Enter, Lang, Lines, Overlay, Recipe, Scene, Span } from "./types.ts";

/** A caption as the captions pass writes it: a run of transcript words shown together. */
export interface CaptionChunk {
  /** First and last word of the run, as positions in the transcript. */
  from: number;
  to: number;
  /** What is shown. An author may fix spelling here but not the number of words. */
  text: string;
  /** Position inside the run of the word to stress, if any. */
  key?: number;
}

export interface PlannedScene {
  id: string;
  scene: Scene;
  start: number;
  end: number;
  enter: Enter;
  /** The beats that fall inside the scene, the first being its start. */
  ticks: number[];
  /** When each arrival of a run lands: the hits of a slam, the words of a phrase, the screens of a deck, the moments a recipe gave a filmed session. */
  marks: number[];
}

/** The words of a phrase, line by line, as it shows and times them. */
export function wordsOf(lines: Lines): string[][] {
  return lines.map((line) => line.split(" ").filter((word) => word.length > 0));
}

interface Run {
  count: number;
  every: Span;
  hold?: Span;
}

/** Scenes made of evenly spaced arrivals are as long as their run; the others say how long they last. */
function runOf(scene: Scene, beat: Span): Run | null {
  switch (scene.type) {
    case "slam":
      return { count: scene.hits.length, every: scene.every ?? beat, hold: scene.hold };
    case "phrase":
      return { count: wordsOf(scene.lines).flat().length, every: scene.every ?? beat, hold: scene.hold };
    case "screens":
      return { count: scene.screens.length, every: scene.every };
    default:
      return null;
  }
}

export interface PlannedOverlay {
  id: string;
  overlay: Overlay;
  start: number;
  end: number;
}

export interface PlannedCaption {
  id: string;
  start: number;
  end: number;
  words: { text: string; start: number; key: boolean }[];
}

export interface PlannedFootage {
  kind: "take" | "clips";
  duration: number;
  face?: Box;
}

export interface Plan {
  lang: Lang;
  fps: number;
  duration: number;
  grid: Grid;
  scenes: PlannedScene[];
  overlays: PlannedOverlay[];
  captions: PlannedCaption[];
  footage: PlannedFootage | null;
  /** True when something is set behind the person, which takes a second render stage. */
  behind: boolean;
  cover: number | null;
}

export interface PlanInputs {
  grid: Grid;
  fps: number;
  /** The plate, once the footage passes have produced it. */
  plate?: { duration: number; words: Word[]; captions: CaptionChunk[] };
}

export interface PlannedVideo {
  plan: Plan | null;
  errors: string[];
}

/** Without music the scenes still need a pulse to stagger on. */
const freeTick = 0.5;

function ticksOf(grid: Grid, start: number, end: number, fps: number): number[] {
  const ticks: number[] = [];
  if (grid.bpm === null) {
    for (let time = start; time < end - 1e-6; time += freeTick) ticks.push(snap(time, fps));
    return ticks;
  }
  const first = beatAt(grid, start);
  for (let beat = 0; beat < 4000; beat += 1) {
    const time = snap(beatTime(grid, first + beat), fps);
    if (time >= end - 1e-6) break;
    ticks.push(time);
  }
  return ticks;
}

export function planVideo(recipe: Recipe, inputs: PlanInputs): PlannedVideo {
  const errors: string[] = [];
  const { grid, fps, plate } = inputs;
  const clock: Clock = { grid, fps, words: plate?.words ?? [] };

  const attempt = <T>(path: string, resolve: () => T, fallback: T): T => {
    try {
      return resolve();
    } catch (error) {
      if (!(error instanceof ClockError)) throw error;
      errors.push(`${path} ${error.message}`);
      return fallback;
    }
  };

  const scenes: PlannedScene[] = [];
  let cursor = 0;
  recipe.scenes.forEach((scene, index) => {
    const path = `scenes[${index}]`;
    const at = scene.at;
    const start = at === undefined ? cursor : attempt(`${path}.at`, () => resolveMoment(at, clock), cursor);
    let length: number;
    const marks: number[] = [];
    const run = runOf(scene, grid.bpm === null ? freeTick : { beats: 1 });
    if (run) {
      const { every, hold } = run;
      const after = (arrivals: number) => (typeof every === "number" ? every * arrivals : { beats: every.beats * arrivals });
      for (let arrival = 0; arrival < run.count; arrival += 1) marks.push(arrival === 0 ? start : start + attempt(`${path}.every`, () => resolveSpan(after(arrival), start, clock), freeTick * arrival));
      const runEnd = start + attempt(`${path}.every`, () => resolveSpan(after(run.count), start, clock), freeTick * run.count);
      length = runEnd - start + (hold === undefined ? 0 : attempt(`${path}.hold`, () => resolveSpan(hold, runEnd, clock), 0));
    } else if ("duration" in scene) {
      const { duration } = scene;
      length = attempt(`${path}.duration`, () => resolveSpan(duration, start, clock), 1);
    } else {
      length = 1;
    }
    const end = snap(start + length, fps);
    if (end - start < 2 / fps) errors.push(`${path}: lasts less than two frames`);
    if (scene.type === "spotlight" && scene.moments) {
      // A filmed session whose recipe places its moments: each on a frame, one after the other inside the scene.
      const { moments } = scene;
      for (const name of sessionMomentNames) marks.push(snap(attempt(`${path}.moments.${name}`, () => resolveMoment(moments[name], clock), start), fps));
      const inOrder = [start, ...marks, end].every((at, index, all) => index === 0 || at > (all[index - 1] ?? at) + 1e-6);
      const found = sessionMomentNames.map((name, index) => `${name} ${(marks[index] ?? 0).toFixed(2)} s`).join(", ");
      if (!inOrder) errors.push(`${path}.moments: have to follow one another inside the scene (${start.toFixed(2)} s to ${end.toFixed(2)} s), and are ${found}`);
    }
    if (start < cursor - 1e-6) errors.push(`${path}: starts at ${start.toFixed(2)} s, before the scene before it ends (${cursor.toFixed(2)} s)`);
    if (!recipe.footage && start > cursor + 1e-6) errors.push(`${path}: leaves nothing on screen from ${cursor.toFixed(2)} s to ${start.toFixed(2)} s; a video without footage needs its scenes back to back`);
    scenes.push({ id: `s${index + 1}`, scene, start, end, enter: scene.enter ?? "cut", ticks: attempt(path, () => ticksOf(grid, start, end, fps), [start]), marks });
    cursor = end;
  });

  const footage: PlannedFootage | null = recipe.footage && plate ? { kind: recipe.footage.kind, duration: snap(plate.duration, fps), face: recipe.footage.kind === "take" ? recipe.footage.face : undefined } : null;
  if (recipe.footage && !plate) errors.push("footage: the plate is not ready yet; run the footage passes first (prepare, then transcribe and cut for a take)");
  const duration = Math.max(cursor, footage?.duration ?? 0);

  const overlays: PlannedOverlay[] = (recipe.overlays ?? []).map((overlay, index) => {
    const path = `overlays[${index}]`;
    const start = attempt(`${path}.at`, () => resolveMoment(overlay.at, clock), 0);
    const length = overlay.type === "flash" ? 0 : attempt(`${path}.duration`, () => resolveSpan(overlay.duration, start, clock), 1);
    const end = snap(start + length, fps);
    if (footage && end > footage.duration + 1e-6) errors.push(`${path}: runs to ${end.toFixed(2)} s, past the end of the footage (${footage.duration.toFixed(2)} s)`);
    if (overlay.type === "behind" && recipe.footage?.kind !== "take") errors.push(`${path}: type behind needs a take with one person to set the text behind`);
    if (overlay.type === "insert" && recipe.footage?.kind !== "take") errors.push(`${path}: type insert needs a take to cut away from`);
    return { id: `o${index + 1}`, overlay, start, end };
  });
  // Two shots at once would leave it to paint order which one is seen.
  const inserts = overlays.map((entry, index) => ({ ...entry, index })).filter((entry) => entry.overlay.type === "insert").sort((a, b) => a.start - b.start);
  inserts.forEach((entry, position) => {
    const before = inserts[position - 1];
    if (before && entry.start < before.end - 1e-6) errors.push(`overlays[${entry.index}]: starts at ${entry.start.toFixed(2)} s, while the insert at overlays[${before.index}] runs to ${before.end.toFixed(2)} s; inserts cannot overlap`);
  });

  const captions: PlannedCaption[] = [];
  if (plate && recipe.footage?.kind === "take" && recipe.footage.captions !== false) {
    plate.captions.forEach((chunk, index) => {
      const run = plate.words.slice(chunk.from, chunk.to + 1);
      const shown = chunk.text.trim().split(/\s+/);
      const first = run[0];
      const last = run.at(-1);
      if (!first || !last || shown.length !== run.length) {
        errors.push(`captions[${index}]: "${chunk.text}" has ${shown.length} words but covers ${run.length} words of the transcript; a caption may fix spelling, not add or drop words`);
        return;
      }
      const next = plate.words[chunk.to + 1];
      // A caption holds until the next one starts, but never across a real pause.
      const end = Math.min(next ? next.start : last.end + 0.3, last.end + 0.3);
      captions.push({
        id: `c${index + 1}`,
        start: snap(first.start, fps),
        end: snap(Math.max(end, first.start + 2 / fps), fps),
        words: run.map((word, position) => ({ text: shown[position] ?? word.text, start: snap(word.start, fps), key: chunk.key === position })),
      });
    });
  }

  const cover = recipe.cover === undefined ? null : attempt("cover", () => resolveMoment(recipe.cover ?? 0, clock), 0);
  if (duration <= 0) errors.push("video: nothing to show; add a scene or footage");
  if (errors.length > 0) return { plan: null, errors };
  return { plan: { lang: recipe.lang, fps, duration: snap(duration, fps), grid, scenes, overlays, captions, footage, behind: overlays.some((entry) => entry.overlay.type === "behind"), cover }, errors };
}
