/**
 * The transcribe pass: every word of the take, with when it starts and ends.
 *
 * Those word times are the clock a take is cut and captioned on. Whisper runs in the tool's
 * Python environment, on the GPU, and is told the brand's names so that it writes them the
 * way the brand does.
 */

import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { pythonRoot } from "../paths.ts";
import type { Word } from "../recipe/clock.ts";
import { python } from "../run.ts";
import { Problems } from "../video.ts";
import type { Video } from "../video.ts";
import { prepareFiles } from "./prepare.ts";
import { digest, fileStamp, record } from "./state.ts";

export interface TranscribeFiles {
  home: string;
  /** Whisper's own output: the model that ran, the text and every word. */
  raw: string;
  /** The words alone, in the take's time. */
  words: string;
  text: string;
}

export function transcribeFiles(video: Video): TranscribeFiles {
  const home = video.folders.pass("transcribe");
  return { home, raw: path.join(home, "whisper.json"), words: path.join(home, "words.json"), text: path.join(home, "transcript.txt") };
}

const brandNames = ["Allfit One", "Allfit Space", "Allfit Studio", "Allfit Pro", "Fitness ID"];

export interface Transcribed {
  model: string;
  device: string;
  words: number;
}

export async function transcribe(video: Video, model = "turbo"): Promise<Transcribed> {
  const { recipe, studio } = video;
  if (recipe.footage?.kind !== "take") throw new Problems("transcribe", ["only a take to camera is transcribed"]);
  const prepared = prepareFiles(video);
  if (!existsSync(prepared.audio)) throw new Problems("transcribe", [`the take is not prepared yet; run: npm run video prepare ${video.slug}`]);
  const files = transcribeFiles(video);
  await mkdir(files.home, { recursive: true });
  const models = path.join(studio.models, "whisper");
  await mkdir(models, { recursive: true });

  // The prompt is how Whisper is given vocabulary: it leans towards words it has just "heard".
  const prompt = [...brandNames, ...(recipe.vocabulary ?? [])].join(", ");
  await python(path.join(pythonRoot, "transcribe.py"), [prepared.audio, files.raw, "--language", recipe.lang, "--model", model, "--model-dir", models, "--prompt", prompt], { live: true });

  const result = JSON.parse(await readFile(files.raw, "utf8")) as { model: string; device: string; text: string; words: (Word & { probability: number })[] };
  if (result.words.length === 0) throw new Problems("transcribe", ["no speech was found in the take"]);
  await writeFile(files.words, `${JSON.stringify(result.words.map(({ text, start, end }) => ({ text, start, end })), null, 1)}\n`);
  await writeFile(files.text, `${result.text}\n`);
  await record(video.folders, "transcribe", await transcribeInputs(video));
  return { model: result.model, device: result.device, words: result.words.length };
}

export async function transcribeInputs(video: Video): Promise<string> {
  return digest(await fileStamp(prepareFiles(video).audio), video.recipe.lang, video.recipe.vocabulary ?? []);
}
