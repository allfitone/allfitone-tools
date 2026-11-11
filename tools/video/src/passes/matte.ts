/**
 * The matte pass: cuts the person out of the plate, so type can be set behind them.
 *
 * The model is RobustVideoMatting, run on the GPU by the tool's Python environment. Its
 * weights are downloaded once into the studio folder. The model is GPL-3.0: it is used here
 * as a separate program on the team's own machine and is never copied into the repository.
 */

import { existsSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";

import { plateSize } from "../compose/frame.ts";
import { pythonRoot } from "../paths.ts";
import type { Studio } from "../paths.ts";
import { python } from "../run.ts";
import { Problems, plateFiles } from "../video.ts";
import type { Video } from "../video.ts";
import { digest, fileStamp, record } from "./state.ts";

const modelName = "rvm_resnet50_fp32.torchscript";
const modelUrl = `https://github.com/PeterL1n/RobustVideoMatting/releases/download/v1.0.0/${modelName}`;

export function matteFile(video: Video): string {
  return path.join(video.folders.pass("matte"), "matte.mp4");
}

export function matteModel(studio: Studio): string {
  return path.join(studio.models, modelName);
}

async function fetchModel(studio: Studio): Promise<string> {
  const file = matteModel(studio);
  if (existsSync(file)) return file;
  await mkdir(studio.models, { recursive: true });
  console.log(`Downloading the matting model (about 100 MB) to ${studio.models}`);
  const response = await fetch(modelUrl);
  if (!response.ok) throw new Problems("matte", [`the model could not be downloaded (${response.status} ${response.statusText}) from ${modelUrl}`]);
  const partial = `${file}.part`;
  await writeFile(partial, Buffer.from(await response.arrayBuffer()));
  await rename(partial, file);
  await writeFile(`${file}.txt`, `RobustVideoMatting, ResNet50, TorchScript fp32.\nSource: ${modelUrl}\nLicence: GPL-3.0. Used as a separate program; do not copy into a repository or ship in a product.\n`);
  return file;
}

export async function matte(video: Video): Promise<string> {
  if (video.recipe.footage?.kind !== "take") throw new Problems("matte", ["the matte cuts one person out of a take to camera"]);
  const plate = plateFiles(video);
  if (!plate || !existsSync(plate.video)) throw new Problems("matte", [`the plate is not ready; cut the take first, then: npm run video approve ${video.slug} cut`]);
  const model = await fetchModel(video.studio);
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
