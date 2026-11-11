/**
 * The tool's own sound effects, synthesised from nothing.
 *
 * A video needs impacts, whooshes and risers on its hits, and effects bought or downloaded
 * come with licences to track. These are made here from sine sweeps and filtered noise, so
 * every video has a complete, owned set from the first build. A file with an effect's name
 * in the studio's `sfx/` folder replaces it.
 *
 * Each effect has an anchor: the moment inside it that belongs on the cue. An impact's is
 * its first sample; a whoosh or a riser is placed so that it peaks, or ends, on the cue.
 * Noise comes from a seeded generator, so an effect is the same file on every machine.
 */

import type { SfxName } from "../theme/theme.ts";
import { sampleRate } from "./wav.ts";

export interface Effect {
  samples: Float32Array;
  /** Seconds from the start of the effect to the moment that lands on the cue. */
  anchor: number;
}

function noise(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return (((mixed ^ (mixed >>> 14)) >>> 0) / 2147483648) - 1;
  };
}

function buffer(seconds: number): Float32Array {
  return new Float32Array(Math.round(seconds * sampleRate));
}

/** A sine whose pitch falls or rises exponentially, the body of a drum or a riser. */
function sweep(out: Float32Array, from: number, to: number, glide: number, gain: (time: number) => number): void {
  let phase = 0;
  for (let index = 0; index < out.length; index += 1) {
    const time = index / sampleRate;
    const frequency = to + (from - to) * Math.exp(-time / glide);
    phase += (2 * Math.PI * frequency) / sampleRate;
    out[index] = (out[index] ?? 0) + Math.sin(phase) * gain(time);
  }
}

/** Noise through a band-pass whose centre moves: the air in a whoosh. */
function air(out: Float32Array, seed: number, centre: (time: number) => number, resonance: number, gain: (time: number) => number): void {
  const random = noise(seed);
  let low = 0;
  let band = 0;
  for (let index = 0; index < out.length; index += 1) {
    const time = index / sampleRate;
    const f = 2 * Math.sin((Math.PI * Math.min(centre(time), sampleRate / 6.5)) / sampleRate);
    const high = random() - low - resonance * band;
    band += f * high;
    low += f * band;
    out[index] = (out[index] ?? 0) + band * gain(time);
  }
}

function finish(samples: Float32Array, drive: number, fade = 0.004): Float32Array {
  let peak = 0;
  const edge = Math.round(fade * sampleRate);
  for (let index = 0; index < samples.length; index += 1) {
    const tail = Math.min(1, (samples.length - index) / edge);
    samples[index] = Math.tanh((samples[index] ?? 0) * drive) * tail;
    peak = Math.max(peak, Math.abs(samples[index] ?? 0));
  }
  if (peak > 0) for (let index = 0; index < samples.length; index += 1) samples[index] = ((samples[index] ?? 0) / peak) * 0.89;
  return samples;
}

const decay = (rate: number) => (time: number) => Math.exp(-time / rate);

const makers: Record<SfxName, () => Effect> = {
  /** A kick with weight: a pitch drop into the sub, and a crack of noise on top. */
  impact() {
    const out = buffer(0.75);
    sweep(out, 170, 41, 0.045, decay(0.19));
    air(out, 11, () => 3400, 0.9, (time) => 0.55 * Math.exp(-time / 0.012));
    air(out, 12, () => 520, 1.2, (time) => 0.3 * Math.exp(-time / 0.06));
    return { samples: finish(out, 2.4), anchor: 0 };
  },
  /** The same gesture, shorter and higher, for rows and small pieces. */
  hit() {
    const out = buffer(0.3);
    sweep(out, 260, 78, 0.03, decay(0.07));
    air(out, 21, () => 4200, 0.8, (time) => 0.5 * Math.exp(-time / 0.008));
    return { samples: finish(out, 2), anchor: 0 };
  },
  /** A long, low boom to close on. */
  sub() {
    const out = buffer(1.8);
    sweep(out, 74, 33, 0.22, (time) => Math.min(1, time / 0.006) * Math.exp(-time / 0.55));
    air(out, 31, () => 900, 1.1, (time) => 0.22 * Math.exp(-time / 0.05));
    return { samples: finish(out, 1.7, 0.05), anchor: 0 };
  },
  /** Air that swells into the cue and is gone just after it. */
  whoosh() {
    const anchor = 0.3;
    const out = buffer(0.48);
    const swell = (time: number) => (time < anchor ? (time / anchor) ** 2.4 : Math.exp(-(time - anchor) / 0.05));
    air(out, 41, (time) => 380 + 3400 * Math.min(1, time / anchor) ** 2, 0.55, swell);
    return { samples: finish(out, 1.6), anchor };
  },
  /** Tension that climbs for a second and stops dead on the cue. */
  riser() {
    const anchor = 1;
    const out = buffer(anchor + 0.02);
    const climb = (time: number) => Math.min(1, time / anchor) ** 1.8;
    air(out, 51, (time) => 500 + 5200 * Math.min(1, time / anchor) ** 2, 0.4, climb);
    let phase = 0;
    for (let index = 0; index < out.length; index += 1) {
      const time = index / sampleRate;
      phase += (2 * Math.PI * (180 * 2 ** ((time / anchor) * 3))) / sampleRate;
      out[index] = (out[index] ?? 0) + (((phase / Math.PI) % 2) - 1) * 0.16 * climb(time);
    }
    return { samples: finish(out, 1.3, 0.015), anchor };
  },
  /** A dry click for one row of a list. */
  tick() {
    const out = buffer(0.07);
    sweep(out, 2600, 1900, 0.01, decay(0.011));
    air(out, 61, () => 6000, 0.9, (time) => 0.4 * Math.exp(-time / 0.003));
    return { samples: finish(out, 1.4, 0.002), anchor: 0 };
  },
  /** A stutter of crushed noise. */
  glitch() {
    const out = buffer(0.24);
    const random = noise(71);
    let held = 0;
    for (let index = 0; index < out.length; index += 1) {
      const time = index / sampleRate;
      if (index % 37 === 0) held = random();
      const gate = Math.floor(time / 0.03) % 2 === 0 ? 1 : 0;
      out[index] = Math.round(held * 6) / 6 * gate * Math.exp(-time / 0.2);
    }
    return { samples: finish(out, 1.2), anchor: 0 };
  },
};

export function synthesise(name: SfxName): Effect {
  return makers[name]();
}
