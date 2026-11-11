/**
 * The captions pass: groups the plate's words into the short runs shown on screen.
 *
 * A caption is a few words that are said together and can be read in the time they take to
 * say. A run ends at a pause, at punctuation, or when it would get too long to read at a
 * glance, and never on a word that leans on the next one. One word per run is its stress.
 *
 * The result is a file a person reads before it is used. Whisper mishears names; the fix is
 * made in the caption's `text`, never by changing which words it covers, so the timing that
 * came from the voice stays true.
 */

import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import type { Word } from "../recipe/clock.ts";
import type { CaptionChunk } from "../recipe/plan.ts";
import type { Theme } from "../theme/theme.ts";
import { Problems } from "../video.ts";
import type { Video } from "../video.ts";
import { cutFiles } from "./cut.ts";
import { digest, fileStamp, record } from "./state.ts";

/** Words too common to be the stress of a caption, in the languages a video is written in. */
const weak = new Set(
  "a al algo ante asi aun bien cada como con cual cuando de del desde donde dos el ella ellas ellos en entre era eres es esa ese eso esta estan estas este esto estos fue ha hace hacia han hasta hay la las le les lo los mas me mi mis mucho muy nada ni no nos o os otra otro para pero poco por porque que quien se sea ser si sin sobre solo son soy su sus tal tambien te tiene todo tu tus un una uno unos y ya yo and are as at be but by for from has have he her his i in is it its my not of on or our she so that the their they this to was we were what will with you your".split(" "),
);

function plain(text: string): string {
  return text.toLocaleLowerCase("es").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
}

/** What a caption shows of a word: its closing comma or full stop is noise at this size. */
function shown(text: string): string {
  return text.replace(/[.,;:]+$/u, "");
}

export function chunkWords(words: Word[], captions: Theme["captions"]): CaptionChunk[] {
  const chunks: CaptionChunk[] = [];
  let from = 0;
  const close = (to: number) => {
    const run = words.slice(from, to + 1);
    // The stress is the longest word that carries meaning; a run of one word needs none.
    let key: number | undefined;
    if (run.length > 1) {
      let longest = 0;
      run.forEach((word, position) => {
        const bare = plain(word.text);
        if (!weak.has(bare) && bare.length > longest) {
          longest = bare.length;
          key = position;
        }
      });
    }
    chunks.push({ from, to, text: run.map((word) => shown(word.text)).join(" "), ...(key === undefined ? {} : { key }) });
    from = to + 1;
  };

  while (from < words.length) {
    let to = from;
    let length = shown(words[from]?.text ?? "").length;
    for (;;) {
      const word = words[to];
      const next = words[to + 1];
      if (!word || !next) break;
      if (/[.?!,;:]$/u.test(word.text) || next.start - word.end > captions.pause) break;
      if (to - from + 1 >= captions.maxWords || length + 1 + shown(next.text).length > captions.maxChars) {
        // A run that is full hands its trailing "de" or "que" to the next: it leans on what follows.
        while (to > from && weak.has(plain(words[to]?.text ?? ""))) to -= 1;
        break;
      }
      to += 1;
      length += 1 + shown(next.text).length;
    }
    close(to);
  }
  return chunks;
}

export function captionsFile(video: Video): string {
  return path.join(video.folders.pass("captions"), "captions.json");
}

export async function captions(video: Video): Promise<CaptionChunk[]> {
  if (video.recipe.footage?.kind !== "take") throw new Problems("captions", ["only a take to camera is captioned"]);
  const plate = cutFiles(video);
  if (!existsSync(plate.words)) throw new Problems("captions", [`the take is not cut yet; run cut, read the proposal, then: npm run video approve ${video.slug} cut`]);
  const words = JSON.parse(await readFile(plate.words, "utf8")) as Word[];
  const chunks = chunkWords(words, video.theme.captions);
  await mkdir(video.folders.pass("captions"), { recursive: true });
  // One caption per line keeps the file easy to read and to correct by hand.
  await writeFile(captionsFile(video), `[\n${chunks.map((chunk) => `  ${JSON.stringify(chunk)}`).join(",\n")}\n]\n`);
  await record(video.folders, "captions", await captionsInputs(video));
  return chunks;
}

export async function captionsInputs(video: Video): Promise<string> {
  return digest(await fileStamp(cutFiles(video).words), video.theme.captions);
}
