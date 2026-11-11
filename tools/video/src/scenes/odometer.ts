/**
 * Lays out a figure as an odometer: one strip of glyphs per digit, rolled into place.
 *
 * The view draws the strips and the motion rolls them, so both read this one description.
 * A count is moved with transforms alone, which renders the same on every frame; rewriting
 * the text as it counts would not.
 */

import type { Lang } from "../recipe/types.ts";

export type OdometerColumn = { kind: "roll"; glyphs: string[] } | { kind: "still"; glyph: string };

const maxGlyphs = 32;

function group(value: number, lang: Lang): string {
  return value.toLocaleString(lang === "es" ? "es-CO" : "en-US", { useGrouping: "always", maximumFractionDigits: 0 });
}

/**
 * The units column turns `turns` full times and each column to its left one time fewer, so
 * the figure settles from the left the way a real counter does.
 */
export function odometer(from: number, to: number, lang: Lang, turns: number): OdometerColumn[] {
  const target = [...group(to, lang)];
  const origin = [...group(from, lang)];
  const pad = target.length - origin.length;
  let place = target.filter((glyph) => /\d/.test(glyph)).length;

  return target.map((glyph, index): OdometerColumn => {
    const before = origin[index - pad];
    // A separator the starting figure is too short to have arrives with the digits beside it.
    if (!/\d/.test(glyph)) return before === undefined && from !== to ? { kind: "roll", glyphs: ["", glyph] } : { kind: "still", glyph };
    place -= 1;
    const start = before !== undefined && /\d/.test(before) ? Number(before) : null;
    const end = Number(glyph);
    // A column that does not exist yet starts empty and counts up from 1: no leading zero.
    const glyphs = [start === null ? "" : String(start)];
    let digit = start ?? 0;
    const rest = (end - digit + 10) % 10;
    // An empty column always turns at least once, or it would open on its final digit.
    const steps = Math.max(0, turns - place) * 10 + (start === null && rest === 0 ? 10 : rest);
    for (let step = 0; step < Math.min(steps, maxGlyphs - 1); step += 1) {
      digit = (digit + 1) % 10;
      glyphs.push(String(digit));
    }
    // Capped strips skip ahead so the last glyph is always the true digit.
    glyphs[glyphs.length - 1] = glyph;
    return from === to ? { kind: "still", glyph } : { kind: "roll", glyphs };
  });
}
