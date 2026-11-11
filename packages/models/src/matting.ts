/**
 * The matting model: the network that tells a person from what is behind them.
 *
 * It is RobustVideoMatting. Its weights are GPL-3.0, so they are downloaded into a studio
 * folder the first time a tool needs them, run as a separate program on the team's own
 * machine, and are never copied into this repository. A note beside the file says so.
 */

import { existsSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const modelName = "rvm_resnet50_fp32.torchscript";
const modelUrl = `https://github.com/PeterL1n/RobustVideoMatting/releases/download/v1.0.0/${modelName}`;

export function mattingModel(folder: string): string {
  return path.join(folder, modelName);
}

/** Returns the model's file in `folder`, downloading it first when it is not there. */
export async function fetchMattingModel(folder: string): Promise<string> {
  const file = mattingModel(folder);
  if (existsSync(file)) return file;
  await mkdir(folder, { recursive: true });
  console.log(`Downloading the matting model (about 100 MB) to ${folder}`);
  const response = await fetch(modelUrl);
  if (!response.ok) throw new Error(`the matting model could not be downloaded (${response.status} ${response.statusText}) from ${modelUrl}`);
  const partial = `${file}.part`;
  await writeFile(partial, Buffer.from(await response.arrayBuffer()));
  await rename(partial, file);
  await writeFile(`${file}.txt`, `RobustVideoMatting, ResNet50, TorchScript fp32.\nSource: ${modelUrl}\nLicence: GPL-3.0. Used as a separate program; do not copy into a repository or ship in a product.\n`);
  return file;
}
