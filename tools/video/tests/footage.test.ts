/**
 * The footage passes' own logic: what a cut proposes, that no kept word is lost when the
 * take is cut, how words become captions, and that the effects are sound a mix can use.
 * The transcription and the matte run models and are checked by running them on a take.
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import { chunkWords } from "../src/passes/captions.ts";
import { proposeSegments, remapWords, tightenWords } from "../src/passes/cut.ts";
import { synthesise } from "../src/sound/synth.ts";
import { loudness, readWav, sampleRate, writeWav } from "../src/sound/wav.ts";
import { sfxNames } from "../src/theme/theme.ts";

const cut = { maxPause: 0.5, padBefore: 0.08, padAfter: 0.14, silenceDb: -38 };
const fps = 30;

/** Loudness per 10 ms window: speech wherever a word is, silence everywhere else. */
function levelsFor(words: { start: number; end: number }[], duration: number): Float32Array {
  const levels = new Float32Array(Math.ceil(duration * 100)).fill(-80);
  for (const word of words) for (let index = Math.round(word.start * 100); index < Math.round(word.end * 100); index += 1) levels[index] = -18;
  return levels;
}

const spoken = [
  { text: "Hola.", start: 1, end: 1.4 },
  { text: "Tu", start: 3, end: 3.2 },
  { text: "historial,", start: 3.2, end: 3.8 },
  { text: "tu", start: 4.0, end: 4.2 },
  { text: "historial", start: 4.2, end: 4.8 },
  { text: "es", start: 4.8, end: 5 },
  { text: "tuyo.", start: 5, end: 5.5 },
];

test("a cut drops the dead air and the false start, and says why", () => {
  const segments = proposeSegments(spoken, levelsFor(spoken, 7), 7, cut, fps);
  const dropped = segments.filter((segment) => !segment.keep);
  assert.equal(dropped.length, 3);
  assert.match(dropped[0]?.reason ?? "", /before the first word/);
  assert.match(dropped[1]?.reason ?? "", /pause/);
  assert.match(dropped[1]?.reason ?? "", /repeat/);
  assert.match(dropped[2]?.reason ?? "", /after the last word/);
  assert.deepEqual(segments.filter((segment) => segment.keep).map((segment) => segment.text), ["Hola.", "tu historial es tuyo."]);
  // The segments cover the take end to end, each starting where the last one stopped.
  segments.forEach((segment, index) => assert.equal(segment.from, index === 0 ? 0 : segments[index - 1]?.to));
  assert.equal(segments.at(-1)?.to, 7);
});

test("no kept word is lost or reordered by the cut, and none is clipped", () => {
  const segments = proposeSegments(spoken, levelsFor(spoken, 7), 7, cut, fps);
  const moved = remapWords(spoken, segments);
  assert.deepEqual(moved.map((word) => word.text), ["Hola.", "tu", "historial", "es", "tuyo."]);
  moved.forEach((word, index) => {
    assert.ok(word.end > word.start);
    assert.ok(index === 0 || word.start >= (moved[index - 1]?.end ?? 0) - 0.001);
  });
  const lengths = Object.fromEntries(spoken.map((word) => [word.text, word.end - word.start]));
  for (const word of moved) assert.ok(Math.abs(word.end - word.start - (lengths[word.text] ?? 0)) < 0.002, `${word.text} keeps its length`);
  const kept = segments.filter((segment) => segment.keep).reduce((sum, segment) => sum + segment.to - segment.from, 0);
  assert.ok((moved.at(-1)?.end ?? 0) <= kept);
});

test("a take that is spoken straight through is left whole", () => {
  const words = [
    { text: "Entrena", start: 0.1, end: 0.6 },
    { text: "hoy.", start: 0.6, end: 1.0 },
  ];
  const segments = proposeSegments(words, levelsFor(words, 1.15), 1.15, cut, fps);
  assert.deepEqual(segments.map((segment) => segment.keep), [true]);
});

test("a word stretched over silence by the transcript is pulled in to its sound", () => {
  const heard = [{ start: 0.9, end: 1.3 }];
  const [word] = tightenWords([{ text: "Hola.", start: 0, end: 1.3 }], levelsFor(heard, 2), cut.silenceDb);
  assert.equal(word?.start, 0.9);
  assert.equal(word?.end, 1.3);
});

test("captions break at pauses and punctuation, stay short and never end on a leaning word", () => {
  const text = "Cada vez que cambias de gimnasio, empiezas de cero. En Allfit Space lo que entrenas es tuyo";
  const words = text.split(" ").map((entry, index) => ({ text: entry, start: index * 0.3, end: index * 0.3 + 0.28 }));
  const chunks = chunkWords(words, { maxWords: 3, maxChars: 18, pause: 0.35, size: 92, position: 0.6 });

  assert.equal(chunks[0]?.from, 0);
  assert.equal(chunks.at(-1)?.to, words.length - 1);
  chunks.forEach((chunk, index) => {
    assert.equal(chunk.from, index === 0 ? 0 : (chunks[index - 1]?.to ?? 0) + 1, "every word is in exactly one caption");
    assert.ok(chunk.to - chunk.from < 3);
    assert.ok(chunk.text.length <= 18, chunk.text);
    assert.doesNotMatch(chunk.text, /[.,]$/);
  });
  const texts = chunks.map((chunk) => chunk.text);
  assert.ok(texts.includes("de gimnasio"));
  assert.ok(texts.includes("empiezas de cero"));
  assert.ok(!texts.some((entry) => / (de|que|lo|en)$/.test(entry)), texts.join(" | "));
  const stressed = chunks.find((chunk) => chunk.text === "de gimnasio");
  assert.equal(stressed?.key, 1);
});

test("every effect is finite, inside full scale and lands where its anchor says", () => {
  for (const name of sfxNames) {
    const effect = synthesise(name);
    let peak = 0;
    for (const sample of effect.samples) {
      assert.ok(Number.isFinite(sample), name);
      peak = Math.max(peak, Math.abs(sample));
    }
    assert.ok(peak > 0.05 && peak <= 1, `${name} peaks at ${peak.toFixed(3)}`);
    assert.ok(effect.anchor >= 0 && effect.anchor <= effect.samples.length / sampleRate, name);
    // The same name gives the same samples: a render can be repeated bit for bit.
    assert.deepEqual(synthesise(name).samples.slice(0, 64), effect.samples.slice(0, 64));
  }
});

test("a WAV file reads back as it was written", async () => {
  const folder = mkdtempSync(path.join(os.tmpdir(), "afo-video-"));
  try {
    const tone = Float32Array.from({ length: sampleRate / 10 }, (_, index) => Math.sin((2 * Math.PI * 440 * index) / sampleRate) * 0.5);
    const file = path.join(folder, "tone.wav");
    await writeWav(file, { rate: sampleRate, channels: [tone] });
    const read = await readWav(file);
    assert.equal(read.rate, sampleRate);
    assert.equal(read.channels[0]?.length, tone.length);
    assert.ok(Math.abs((read.channels[0]?.[100] ?? 0) - (tone[100] ?? 0)) < 1e-3);
    // Half-scale sine: about -9 dB RMS in every window.
    const levels = loudness(read.channels[0] ?? new Float32Array(0), read.rate, 0.01);
    assert.ok(Math.abs((levels[3] ?? 0) + 9) < 0.5, String(levels[3]));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
