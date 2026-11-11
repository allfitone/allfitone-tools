/**
 * The canvas lines `product-close` hangs on: where the object starts, where it begins to
 * dissolve, where the ground is solid, and the band the copy keeps.
 *
 * Pure geometry, apart from the template, so the tests can hold it to its promise: the less
 * a slide says, the more of the object it shows, and some of the object always stays whole.
 */

import type { Format } from "../formats.ts";

/**
 * The copy's band, in shares of the safe area's height: what it always has, what each line of
 * the headline, a tag and a body add, and the most it may take. The object dissolves over the
 * last stretch above it.
 */
const band = { base: 0.11, line: 0.075, tag: 0.045, body: 0.085, most: 0.44, dissolve: 0.15 };

/** The room the sign-off keeps above the object. */
const signOffRoom = 120;

export interface CloseLines {
  top: number;
  from: number;
  solid: number;
  room: number;
}

export function closeLines(format: Format, copy: { lines: number; tag: boolean; body: boolean }): CloseLines {
  const floor = format.height - format.safe.bottom;
  const height = floor - format.safe.top;
  const wanted = band.base + band.line * copy.lines + (copy.tag ? band.tag : 0) + (copy.body ? band.body : 0);
  const room = Math.round(height * Math.min(band.most, wanted));
  const solid = floor - room;
  return { top: format.safe.top + signOffRoom, from: Math.round(solid - height * band.dissolve), solid, room };
}
