/**
 * The matte pass: cuts the person out of the plate, so type can be set behind them.
 *
 * The model is RobustVideoMatting, run on the GPU by the repository's Python environment.
 * The shared models package knows where its weights come from and under what licence; this
 * pass keeps them in the studio folder and runs them over the plate.
 */

import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";

import { fetchMattingModel, mattingModel } from "@allfitone-tools/models/matting.ts";

import { plateSize } from "../compose/frame.ts";
import { pythonRoot } from "../paths.ts";
import type { Studio } from "../paths.ts";
import { python } from "../run.ts";
import { Problems, plateFiles } from "../video.ts";
import type { Video } from "../video.ts";
import { digest, fileStamp, record } from "./state.ts";

export function matteFile(video: Video): string {
  return path.join(video.folders.pass("matte"), "matte.mp4");
}

export function matteModel(studio: Studio): string {
  return mattingModel(studio.models);
}

export async function matte(video: Video): Promise<string> {
  if (video.recipe.footage?.kind !== "take") throw new Problems("matte", ["the matte cuts one person out of a take to camera"]);
  const plate = plateFiles(video);
  if (!plate || !existsSync(plate.video)) throw new Problems("matte", [`the plate is not ready; cut the take first, then: npm run video approve ${video.slug} cut`]);
  const model = await fetchMattingModel(video.studio.models).catch((error: unknown) => {
    throw new Problems("matte", [error instanceof Error ? error.message : String(error)]);
  });
  const out = matteFile(video);
  await mkdir(path.dirname(out), { recursive: true });
  await python(path.join(pythonRoot, "matte.py"), [plate.video, out, "--model", model, "--width", String(plateSize.width), "--height", String(plateSize.height), "--fps", String(video.theme.fps)], { live: true });
  await record(video.folders, "matte", await matteInputs(video));
  return out;
}

export async function matteInputs(video: Video): Promise<string> {
  const plate = plateFiles(video);
  return digest(plate ? await fileStamp(plate.video) : null);
}
