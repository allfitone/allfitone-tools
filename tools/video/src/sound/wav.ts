/**
 * Reads and writes WAV files as plain samples.
 *
 * The sound pass builds its effects and places them sample by sample, and the cut pass
 * measures loudness window by window; both want numbers, not a codec. Anything that is not
 * already 16-bit PCM is converted by ffmpeg before it gets here.
 */

import { readFile, writeFile } from "node:fs/promises";

export const sampleRate = 48_000;

export interface Audio {
  rate: number;
  /** One array per channel, samples from -1 to 1. */
  channels: Float32Array[];
}

export async function writeWav(file: string, audio: Audio): Promise<void> {
  const frames = audio.channels[0]?.length ?? 0;
  const count = audio.channels.length;
  const data = Buffer.alloc(44 + frames * count * 2);
  data.write("RIFF", 0, "ascii");
  data.writeUInt32LE(36 + frames * count * 2, 4);
  data.write("WAVEfmt ", 8, "ascii");
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(count, 22);
  data.writeUInt32LE(audio.rate, 24);
  data.writeUInt32LE(audio.rate * count * 2, 28);
  data.writeUInt16LE(count * 2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36, "ascii");
  data.writeUInt32LE(frames * count * 2, 40);
  let offset = 44;
  for (let frame = 0; frame < frames; frame += 1) {
    for (const channel of audio.channels) {
      const sample = Math.max(-1, Math.min(1, channel[frame] ?? 0));
      data.writeInt16LE(Math.round(sample * 32767), offset);
      offset += 2;
    }
  }
  await writeFile(file, data);
}

/** Reads 16-bit PCM, the only kind this tool writes or asks ffmpeg for. */
export async function readWav(file: string): Promise<Audio> {
  const data = await readFile(file);
  if (data.toString("ascii", 0, 4) !== "RIFF" || data.toString("ascii", 8, 12) !== "WAVE") throw new Error(`${file} is not a WAV file.`);
  let rate = sampleRate;
  let count = 1;
  let offset = 12;
  while (offset + 8 <= data.length) {
    const id = data.toString("ascii", offset, offset + 4);
    const size = data.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === "fmt ") {
      if (data.readUInt16LE(body) !== 1 || data.readUInt16LE(body + 14) !== 16) throw new Error(`${file} is not 16-bit PCM.`);
      count = data.readUInt16LE(body + 2);
      rate = data.readUInt32LE(body + 4);
    }
    if (id === "data") {
      // A WAV written to a pipe has no true size; read to the end of the file.
      const end = Math.min(data.length, size === 0xffffffff || size === 0 ? data.length : body + size);
      const frames = Math.floor((end - body) / (count * 2));
      const channels = Array.from({ length: count }, () => new Float32Array(frames));
      for (let frame = 0; frame < frames; frame += 1) {
        for (let channel = 0; channel < count; channel += 1) {
          channels[channel]![frame] = data.readInt16LE(body + (frame * count + channel) * 2) / 32768;
        }
      }
      return { rate, channels };
    }
    offset = body + size + (size % 2);
  }
  throw new Error(`${file} holds no audio data.`);
}

/** Loudness of each window, in dB relative to full scale. */
export function loudness(samples: Float32Array, rate: number, window: number): Float32Array {
  const size = Math.max(1, Math.round(rate * window));
  const levels = new Float32Array(Math.ceil(samples.length / size));
  for (let index = 0; index < levels.length; index += 1) {
    let sum = 0;
    const end = Math.min(samples.length, (index + 1) * size);
    for (let position = index * size; position < end; position += 1) sum += samples[position]! ** 2;
    levels[index] = 10 * Math.log10(sum / Math.max(1, end - index * size) + 1e-12);
  }
  return levels;
}

export function fromDb(db: number): number {
  return 10 ** (db / 20);
}
