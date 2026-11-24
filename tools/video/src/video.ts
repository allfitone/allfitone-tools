/**
 * Loads a video: its recipe, the theme, the music's beats and whatever the footage passes
 * have produced so far, and resolves them into a plan.
 *
 * Every command starts here, so every command refuses the same broken recipe with the same
 * message.
 */

import { existsSync } from "node:fs";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { findStudio, themeFile, videoFolders, videosRoot } from "./paths.ts";
import type { Studio, VideoFolders } from "./paths.ts";
import { statusOf } from "./passes/state.ts";
import { musicGrid, noGrid, tempoGrid } from "./recipe/clock.ts";
import type { Grid, Word } from "./recipe/clock.ts";
import { planVideo } from "./recipe/plan.ts";
import type { CaptionChunk, Plan, PlanInputs } from "./recipe/plan.ts";
import { parseRecipe } from "./recipe/schema.ts";
import type { Music, Recipe } from "./recipe/types.ts";
import { hyperframes } from "./run.ts";
import { parseTheme } from "./theme/theme.ts";
import type { Theme } from "./theme/theme.ts";

/** A problem the author can fix, listed line by line. */
export class Problems extends Error {
  readonly list: string[];
  constructor(heading: string, list: string[]) {
    super(`${heading}\n${list.map((line) => `  - ${line}`).join("\n")}`);
    this.list = list;
  }
}

export interface Video {
  slug: string;
  recipe: Recipe;
  theme: Theme;
  studio: Studio;
  folders: VideoFolders;
}

export async function readJson(file: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    throw new Problems(path.basename(file), [`cannot be read as JSON (${error instanceof Error ? error.message : String(error)})`]);
  }
}

export async function loadTheme(): Promise<Theme> {
  const { theme, errors } = parseTheme(await readJson(themeFile));
  if (!theme) throw new Problems("style/theme.json", errors);
  return theme;
}

export async function listVideos(): Promise<string[]> {
  if (!existsSync(videosRoot)) return [];
  const entries = await readdir(videosRoot, { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

export async function loadVideo(slug: string): Promise<Video> {
  const slugs = await listVideos();
  if (!slugs.includes(slug)) throw new Problems(`No video named "${slug}" in videos/.`, [`found: ${slugs.join(", ") || "none"}`]);
  const studio = await findStudio();
  const folders = videoFolders(studio, slug);
  const { recipe, errors } = parseRecipe(await readJson(folders.recipe));
  if (!recipe) throw new Problems(`videos/${slug}/video.json`, errors);
  return { slug, recipe, theme: await loadTheme(), studio, folders };
}

/** Where the music's licence must be written down, beside the track. */
export function licenceFile(studio: Studio, track: string): string {
  return path.join(studio.music, `${track}.license.txt`);
}

interface Beats {
  bpm: number;
  beatTimes: number[];
}

/** The beats of a track, detected once and kept beside it. */
export async function beatsOf(studio: Studio, track: string): Promise<Beats> {
  const source = path.join(studio.music, track);
  const cache = path.join(studio.music, `${track}.beats.json`);
  if (!existsSync(source)) throw new Problems("music", [`${track} is not in ${studio.music}`]);
  if (existsSync(cache)) return (await readJson(cache)) as Beats;
  const { stdout } = await hyperframes(["beats", source, "--json"]);
  const found = JSON.parse(stdout.slice(stdout.indexOf("{"))) as Partial<Beats>;
  if (typeof found.bpm !== "number" || !Array.isArray(found.beatTimes)) throw new Problems("music", [`no beats could be detected in ${track}; give the recipe a tempo instead`]);
  const beats: Beats = { bpm: found.bpm, beatTimes: found.beatTimes };
  await writeFile(cache, `${JSON.stringify(beats)}\n`);
  return beats;
}

/**
 * The second of the track the video starts on: the first beat at or after the recipe's
 * `start`. A video is laid out from its first frame, so that frame has to be a beat. An
 * untouched track is the exception: it is joined at its first sample, and the beats fall
 * where they fall.
 */
export async function musicStart(studio: Studio, music: Music): Promise<number> {
  if (music.untouched) return 0;
  const wanted = music.start ?? 0;
  let beatTimes: number[];
  try {
    ({ beatTimes } = await beatsOf(studio, music.file));
  } catch (error) {
    // A track with no detectable beat plays from where the recipe says, on the recipe's tempo.
    if (error instanceof Problems && existsSync(path.join(studio.music, music.file))) return wanted;
    throw error;
  }
  const first = beatTimes.find((time) => time >= wanted - 0.03);
  // A hair ahead of the beat, so the drum's attack is not cut off.
  return first === undefined ? wanted : Math.max(0, first - 0.01);
}

export async function gridOf(video: Video): Promise<Grid> {
  const { recipe, studio } = video;
  if (recipe.tempo) return tempoGrid(recipe.tempo.bpm);
  if (!recipe.music) return noGrid;
  const beats = await beatsOf(studio, recipe.music.file);
  return musicGrid(beats.beatTimes, beats.bpm, await musicStart(studio, recipe.music));
}

/** The plate and where it came from: the cut take, or the clips laid end to end. */
export function plateFiles(video: Video): { video: string; info: string; words: string; captions: string } | null {
  const { recipe, folders } = video;
  if (!recipe.footage) return null;
  const home = folders.pass(recipe.footage.kind === "take" ? "cut" : "prepare");
  return { video: path.join(home, "plate.mp4"), info: path.join(home, "plate.json"), words: path.join(home, "words.json"), captions: path.join(folders.pass("captions"), "captions.json") };
}

export async function plateOf(video: Video): Promise<PlanInputs["plate"]> {
  const files = plateFiles(video);
  if (!files || !existsSync(files.video) || !existsSync(files.info)) return undefined;
  const info = (await readJson(files.info)) as { duration: number };
  const take = video.recipe.footage?.kind === "take";
  const words = take && existsSync(files.words) ? ((await readJson(files.words)) as Word[]) : [];
  const wanted = take && video.recipe.footage?.kind === "take" && video.recipe.footage.captions !== false;
  let captions: CaptionChunk[] = [];
  if (wanted) {
    const status = await statusOf(video.folders, "captions", null);
    if (status === "generated") throw new Problems("captions", [`generated but not approved: read ${files.captions}, fix what is wrong, then run: npm run video approve ${video.slug} captions`]);
    if (status === "approved" && existsSync(files.captions)) captions = (await readJson(files.captions)) as CaptionChunk[];
  }
  return { duration: info.duration, words, captions };
}

export interface Planned {
  plan: Plan;
  grid: Grid;
}

export async function planOf(video: Video): Promise<Planned> {
  const grid = await gridOf(video);
  const { plan, errors } = planVideo(video.recipe, { grid, fps: video.theme.fps, plate: await plateOf(video) });
  if (!plan) throw new Problems(`videos/${video.slug}/video.json cannot be timed`, errors);
  return { plan, grid };
}
