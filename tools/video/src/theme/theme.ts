/**
 * The theme: every number that decides how a video moves, reads and sounds.
 *
 * Colours, type and logos are not here: they come from the design system through the brand
 * kit, so a palette or logo change is a version bump. What the design system does not hold,
 * the feel of the motion, the caption style, the mix, lives in `style/theme.json`, and no
 * scene or pass carries a timing or a level of its own.
 *
 * `shape` below is the single description of that file: the type is derived from it and the
 * validation walks it, so the two cannot drift apart.
 */

import { isNumber, isObject } from "../recipe/issues.ts";
import type { FormatId } from "../recipe/types.ts";

/** The effects the sound pass can synthesise. A file of the same name in `sfx/` replaces one. */
export const sfxNames = ["impact", "hit", "sub", "whoosh", "riser", "tick", "glitch"] as const;
export type SfxName = (typeof sfxNames)[number];

const easePattern = /^(none|(power[1-4]|back|expo|circ|sine|elastic|bounce)\.(in|out|inOut)(\(\s*[\d.]+(\s*,\s*[\d.]+)?\s*\))?|steps\(\d+\))$/;

type Leaf = "number" | "boolean" | "ease" | "sfx";
interface Shape {
  [key: string]: Leaf | Shape;
}

const format = { width: "number", height: "number", safe: { top: "number", right: "number", bottom: "number", left: "number" } } as const;

/** Where a macro's lens stands: the phone's width in the frame, the point of the screen looked at, and how the phone is turned. */
const framing = { width: "number", tall: "number", x: "number", y: "number", pitch: "number", yaw: "number", roll: "number" } as const;
/** One shot of a macro: where the lens starts and ends, the band in focus and where the light lies. */
const shot = {
  from: framing,
  to: framing,
  ease: "ease",
  focus: { angle: "number", at: "number", to: "number", depth: "number", grow: "number" },
  light: { at: "number", to: "number", open: "number" },
} as const;

const shape = {
  fps: "number",
  formats: { vertical: format, portrait: format, square: format },
  motion: {
    blur: "boolean",
    slam: { scale: "number", duration: "number", ease: "ease" },
    punch: { scale: "number", duration: "number", ease: "ease" },
    whip: { travel: "number", skew: "number", blur: "number", duration: "number", ease: "ease" },
    rise: { travel: "number", duration: "number", ease: "ease" },
    pulse: { scale: "number", duration: "number", ease: "ease" },
    shake: { amplitude: "number", frames: "number" },
    flash: { duration: "number", ease: "ease" },
    wipe: { duration: "number" },
    roll: { duration: "number", turns: "number", ease: "ease" },
    zoom: { scale: "number", duration: "number", ease: "ease" },
    insert: { scale: "number" },
    settle: { duration: "number", ease: "ease" },
    dive: { scale: "number", blur: "number", duration: "number", ease: "ease" },
    recede: { scale: "number", peek: "number", turn: "number", blur: "number", dim: "number", duration: "number", ease: "ease" },
    scroll: { duration: "number", ease: "ease" },
    drift: { speed: "number" },
    spotlight: {
      lens: "number",
      layout: "number",
      depth: "number",
      cut: "number",
      rise: { size: "number", tilt: "number", drop: "number", ease: "ease" },
      close: { width: "number", x: "number", y: "number", pitch: "number", yaw: "number", roll: "number" },
      push: { width: "number", x: "number", y: "number", pitch: "number", yaw: "number", roll: "number" },
      light: { from: "number", grow: "number", close: "number", tight: "number", slide: "number", ease: "ease" },
      glow: { near: "number", far: "number" },
      focus: { angle: "number", at: "number" },
      grain: "number",
      session: { log: "number", cut: "number", left: "number", skip: "number", read: { at: "number", log: "number", width: "number", x: "number", y: "number", pitch: "number", yaw: "number", roll: "number", light: "number", open: "number" } },
      meal: {
        shoot: "number",
        cut: "number",
        found: "number",
        read: { at: "number", width: "number", x: "number", y: "number", pitch: "number", yaw: "number", roll: "number", light: "number", open: "number", head: "number" },
        scroll: { wait: "number", every: "number", flicks: "number" },
      },
    },
    macro: {
      lens: "number",
      depth: "number",
      glow: { near: "number", far: "number" },
      grain: "number",
      set: { tap: "number", shot },
      meal: { shoot: "number", cut: "number", found: "number", first: shot, second: shot },
      progress: { drawn: "number", pulses: { first: "number", every: "number", count: "number" }, follow: shot, hold: shot },
      opening: { filled: "number", follow: shot, reveal: shot },
    },
    pair: {
      wait: "number",
      copy: { travel: "number", duration: "number", fade: "number", every: "number", ease: "ease" },
      phone: { travel: "number", duration: "number", fade: "number", every: "number", ease: "ease" },
      float: { travel: "number", starts: "number", period: "number" },
      act: { first: "number", every: "number", legs: "number" },
    },
    stagger: "number",
  },
  captions: { maxWords: "number", maxChars: "number", pause: "number", size: "number", position: "number" },
  cut: { maxPause: "number", padBefore: "number", padAfter: "number", silenceDb: "number" },
  sound: {
    master: { lufs: "number", truePeak: "number" },
    voice: { highpass: "number", denoise: "boolean", compress: "boolean" },
    music: { underVoiceDb: "number", aloneDb: "number", duckDb: "number", attackMs: "number", releaseMs: "number", fadeOut: "number" },
    sfx: { underVoiceDb: "number", aloneDb: "number" },
    cues: { slam: "sfx", punch: "sfx", whip: "sfx", flash: "sfx", wipe: "sfx", roll: "sfx", land: "sfx", row: "sfx", signoff: "sfx", word: "sfx", dive: "sfx", spotlight: "sfx", cut: "sfx", log: "sfx", rested: "sfx", countdown: "sfx", shutter: "sfx", found: "sfx", fill: "sfx" },
  },
} as const satisfies Shape;

type Value<L> = L extends "number" ? number : L extends "boolean" ? boolean : L extends "ease" ? string : L extends "sfx" ? SfxName : { -readonly [K in keyof L]: Value<L[K]> };

export type Theme = Value<typeof shape>;
export type Format = Theme["formats"][FormatId] & { id: FormatId };
export type CueName = keyof Theme["sound"]["cues"];

function walk(path: string, expected: Shape, value: unknown, errors: string[]): void {
  if (!isObject(value)) {
    errors.push(`${path}: expected an object`);
    return;
  }
  for (const key of Object.keys(value)) {
    if (!(key in expected)) errors.push(`${path}.${key}: unknown setting`);
  }
  for (const [key, leaf] of Object.entries(expected)) {
    const at = `${path}.${key}`;
    const found = value[key];
    if (typeof leaf === "object") walk(at, leaf, found, errors);
    else if (leaf === "number" && !isNumber(found)) errors.push(`${at}: expected a number`);
    else if (leaf === "boolean" && typeof found !== "boolean") errors.push(`${at}: expected true or false`);
    else if (leaf === "ease" && !(typeof found === "string" && easePattern.test(found))) errors.push(`${at}: expected a GSAP ease such as "expo.out" or "back.out(2.4)"`);
    else if (leaf === "sfx" && !(sfxNames as readonly unknown[]).includes(found)) errors.push(`${at}: expected one of ${sfxNames.join(", ")}`);
  }
}

export interface ParsedTheme {
  theme: Theme | null;
  errors: string[];
}

export function parseTheme(raw: unknown): ParsedTheme {
  const errors: string[] = [];
  walk("theme", shape, raw, errors);
  if (errors.length > 0) return { theme: null, errors };

  const theme = raw as Theme;
  if (![24, 25, 30, 60].includes(theme.fps)) errors.push("theme.fps: expected 24, 25, 30 or 60");
  for (const [id, entry] of Object.entries(theme.formats)) {
    const { width, height, safe } = entry;
    if (width % 2 !== 0 || height % 2 !== 0) errors.push(`theme.formats.${id}: width and height must be even for the encoder`);
    if (safe.left + safe.right >= width || safe.top + safe.bottom >= height) errors.push(`theme.formats.${id}.safe: leaves no room inside the frame`);
  }
  return { theme: errors.length === 0 ? theme : null, errors };
}

export function formatOf(theme: Theme, id: FormatId): Format {
  return { id, ...theme.formats[id] };
}
