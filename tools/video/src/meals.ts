/**
 * The meals a video's scenes film.
 *
 * A meal is a picture in the studio's `assets` folder with, beside it, the answer the app's
 * recogniser gave for that picture (`<name>.recognition.json`). What the screen shows is
 * read from that answer and never written in a recipe, so a video cannot show a result
 * nobody got. This tool only reads the saved answer: asking the recogniser is a person's
 * doing, outside it.
 */

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { readRecognition } from "@allfitone-tools/brand-kit/mockups/meal.ts";
import type { Meal } from "@allfitone-tools/brand-kit/mockups/meal.ts";

import type { Studio } from "./paths.ts";
import { fileStamp } from "./passes/state.ts";
import type { Recipe } from "./recipe/types.ts";
import { Problems, readJson } from "./video.ts";
import type { Video } from "./video.ts";

/** The pictures a meal can be, by extension. */
const pictureTypes: Record<string, string> = { ".jpeg": "image/jpeg", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

/** The meals a recipe films, each once: a spotlight's, a macro's, and those on the phones of a pair. */
export function mealNames(recipe: Recipe): string[] {
  const filmed = recipe.scenes.flatMap((scene) => (scene.type === "spotlight" || scene.type === "macro" ? [scene.meal] : scene.type === "pair" ? scene.phones.map((phone) => phone.meal) : []));
  return [...new Set(filmed.filter((name) => name !== undefined))];
}

/** A meal's picture, if the studio has it, and where its answer must be. */
export function mealFiles(studio: Studio, name: string): { photo: string | null; answer: string } {
  const photo = Object.keys(pictureTypes)
    .map((extension) => path.join(studio.assets, `${name}${extension}`))
    .find((file) => existsSync(file));
  return { photo: photo ?? null, answer: path.join(studio.assets, `${name}.recognition.json`) };
}

/** Every meal of the video, its picture as a data URL: a composition is one standing file. */
export async function mealsOf(video: Video): Promise<Record<string, Meal>> {
  const meals: Record<string, Meal> = {};
  const problems: string[] = [];
  for (const name of mealNames(video.recipe)) {
    const { photo, answer } = mealFiles(video.studio, name);
    if (!photo) problems.push(`${name}: no picture with this name (${Object.keys(pictureTypes).join(", ")}) in ${video.studio.assets}`);
    if (!existsSync(answer)) problems.push(`${name}: ${path.basename(answer)} is not beside the picture. A meal is shown with what the app's recogniser answered for it, never with figures written by hand`);
    if (!photo || !existsSync(answer)) continue;
    try {
      const foods = readRecognition(await readJson(answer));
      const bytes = await readFile(photo);
      meals[name] = { photo: `data:${pictureTypes[path.extname(photo)] ?? "image/jpeg"};base64,${bytes.toString("base64")}`, foods };
    } catch (error) {
      problems.push(`${path.basename(answer)}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (problems.length > 0) throw new Problems("The meals of this video cannot be shown:", problems);
  return meals;
}

/** The identity of every file a video's meals are read from, so a build knows when one changes. */
export async function mealStamps(video: Video): Promise<string[]> {
  const stamps: string[] = [];
  for (const name of mealNames(video.recipe)) {
    const { photo, answer } = mealFiles(video.studio, name);
    stamps.push(photo ? await fileStamp(photo) : `${name}:missing`, await fileStamp(answer));
  }
  return stamps;
}
