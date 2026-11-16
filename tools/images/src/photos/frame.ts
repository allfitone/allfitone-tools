/**
 * Framing: how one photograph fills canvases of different shapes without losing its point.
 *
 * A photograph carries a note written by whoever knows it, its focus: the box that has to
 * stay in the frame and that nothing may cover (a face, a grip on a bar). From that box and
 * a format this works out the crop, which side of the focus the copy takes, and the band of
 * canvas left for it. The copy goes where the photograph has more room, and the crop then
 * pushes the focus towards the other edge to give that band all it can.
 *
 * `frameBehind` is the other composition: the headline across the top, running behind the
 * subject, so the crop keeps the focus low and the band reaches into it. `frameAbove` is the
 * third: the focus at the top, and the rest of the canvas given to a product.
 *
 * Pure geometry, so the same code runs in the page and in the tests.
 */

import type { Format } from "../formats.ts";

/** A box inside a photograph, in fractions of its width and height from the top left. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What is written beside a photograph, in `<name>.json`. */
export interface PhotoNotes {
  focus: Box;
}

export interface PhotoFrame {
  /** The photograph's size and offset on the canvas, in canvas pixels. */
  width: number;
  height: number;
  x: number;
  y: number;
  /** The focus, in canvas pixels. */
  focus: { left: number; top: number; width: number; height: number };
  /** The side of the focus the copy takes. */
  side: "top" | "floor";
  /** Where the copy's band ends on the side that faces the focus, as a distance from that canvas edge. */
  reach: number;
  /** For a photograph that gives way to a flat ground: the canvas lines where the ground starts and where it is solid. */
  ground?: { from: number; solid: number };
}

/** Air kept between the focus and anything set beside it. */
export const focusGap = 48;
/** Room the brand's sign-off takes above a focus pushed to the top of the canvas. */
const signOffRoom = 104;
/**
 * Behind the subject: how far down the safe area the subject starts, and how much of the
 * headline's band tucks behind it. Little, so the subject clips the feet of the last line
 * instead of swallowing its letters.
 */
const behind = { subjectTop: 0.46, tuck: 0.13 };

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

export function parsePhotoNotes(raw: unknown): { notes: PhotoNotes | null; errors: string[] } {
  const example = 'expected { "focus": { "x": 0.3, "y": 0.2, "width": 0.4, "height": 0.3 } }, in fractions of the photograph';
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { notes: null, errors: [example] };
  const errors = Object.keys(raw).filter((key) => key !== "focus").map((key) => `${key}: unknown field; the only one is focus`);
  const focus: unknown = "focus" in raw ? raw.focus : undefined;
  if (typeof focus !== "object" || focus === null) return { notes: null, errors: [...errors, `focus: ${example}`] };

  const read = (key: keyof Box): number => {
    const value: unknown = key in focus ? (focus as Record<string, unknown>)[key] : undefined;
    if (typeof value === "number" && value >= 0 && value <= 1) return value;
    errors.push(`focus.${key}: expected a number from 0 to 1`);
    return 0;
  };
  const box: Box = { x: read("x"), y: read("y"), width: read("width"), height: read("height") };
  if (errors.length === 0 && (box.width <= 0 || box.height <= 0)) errors.push("focus: its width and height must be more than 0");
  if (errors.length === 0 && (box.x + box.width > 1.0001 || box.y + box.height > 1.0001)) errors.push("focus: the box runs past the edge of the photograph");
  return errors.length > 0 ? { notes: null, errors } : { notes: { focus: box }, errors: [] };
}

/** The side of the focus with more of the photograph left over. The same in every format, so a post reads alike everywhere. */
export function copySide(focus: Box): PhotoFrame["side"] {
  return focus.y > 1 - (focus.y + focus.height) ? "top" : "floor";
}

export function framePhoto(photo: { width: number; height: number }, focus: Box, format: Format): PhotoFrame {
  const scale = Math.max(format.width / photo.width, format.height / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;
  const side = copySide(focus);
  const floor = format.height - format.safe.bottom;

  const x = clamp(format.width / 2 - (focus.x + focus.width / 2) * width, format.width - width, 0);
  // Copy on the floor: the focus goes up under the sign-off. Copy on top: the focus stands on the floor.
  const wanted = side === "floor" ? format.safe.top + signOffRoom - focus.y * height : floor - (focus.y + focus.height) * height;
  const y = clamp(wanted, format.height - height, 0);

  const box = { left: x + focus.x * width, top: y + focus.y * height, width: focus.width * width, height: focus.height * height };
  const reach = side === "floor" ? format.height - (box.top + box.height + focusGap) : box.top - focusGap;
  return { width, height, x, y, focus: box, side, reach: Math.round(reach) };
}

/**
 * The crop for a headline set behind the subject: the subject low in the frame, and a band
 * that ends a little below where the subject begins. `top` is that beginning as the matte
 * shows it, in fractions of the photograph; without it the focus box stands in.
 */
export function frameBehind(photo: { width: number; height: number }, focus: Box, format: Format, top: number = focus.y): PhotoFrame {
  const scale = Math.max(format.width / photo.width, format.height / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;
  const floor = format.height - format.safe.bottom;

  const x = clamp(format.width / 2 - (focus.x + focus.width / 2) * width, format.width - width, 0);
  const wanted = format.safe.top + (floor - format.safe.top) * behind.subjectTop - top * height;
  // Low, but with the whole focus above the floor of the safe area.
  const y = clamp(Math.min(wanted, floor - (focus.y + focus.height) * height), format.height - height, 0);

  const box = { left: x + focus.x * width, top: y + focus.y * height, width: focus.width * width, height: focus.height * height };
  const subject = y + top * height;
  const band = subject - (format.safe.top + signOffRoom);
  return { width, height, x, y, focus: box, side: "top", reach: Math.round(subject + Math.max(0, band) * behind.tuck) };
}

/** The ground a product stands on: how far up the focus it starts, as a share of the focus, and how far under it the photograph is gone. */
const ground = { into: 0.3, depth: 300 };

/**
 * The crop for a photograph that shares the canvas with a product: the focus goes up under
 * the sign-off and everything below it is the product's. The photograph is not held to the
 * bottom of the canvas, because by then it has dissolved into the ground.
 */
export function frameAbove(photo: { width: number; height: number }, focus: Box, format: Format): PhotoFrame {
  const scale = Math.max(format.width / photo.width, format.height / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;

  const x = clamp(format.width / 2 - (focus.x + focus.width / 2) * width, format.width - width, 0);
  const y = Math.min(0, format.safe.top + signOffRoom - focus.y * height);
  const box = { left: x + focus.x * width, top: y + focus.y * height, width: focus.width * width, height: focus.height * height };
  const bottom = box.top + box.height;
  const from = Math.round(bottom - box.height * ground.into);
  const solid = Math.round(Math.min(y + height, bottom + ground.depth));
  return { width, height, x, y, focus: box, side: "floor", reach: Math.round(format.height - (bottom + focusGap)), ground: { from, solid } };
}

/** For a photograph that carries only the mark: how far down the canvas the middle of its focus sits. */
const markFocus = 0.6;

/** The crop for a photograph with nothing set on it: the focus in the middle of the width, a little under the middle of the height. */
export function frameAlone(photo: { width: number; height: number }, focus: Box, format: Format, middle = format.height * markFocus): PhotoFrame {
  const scale = Math.max(format.width / photo.width, format.height / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;
  const x = clamp(format.width / 2 - (focus.x + focus.width / 2) * width, format.width - width, 0);
  const y = clamp(middle - (focus.y + focus.height / 2) * height, format.height - height, 0);
  const box = { left: x + focus.x * width, top: y + focus.y * height, width: focus.width * width, height: focus.height * height };
  return { width, height, x, y, focus: box, side: "top", reach: 0 };
}

/**
 * A photograph that keeps its width, edge to edge of the canvas, for one whose sides cannot be cropped
 * or drawn out: something touches them. A taller canvas leaves room past the `quiet` edge, as a
 * photograph shown whole does; a shorter one crops the height around the focus.
 */
export function frameWidth(photo: { width: number; height: number }, focus: Box, format: Format, quiet: "top" | "bottom", middle = format.height * markFocus): PhotoFrame {
  const width = format.width;
  const height = (photo.height * width) / photo.width;
  const fits = height <= format.height;
  const against = quiet === "top" ? format.height - height : 0;
  const y = fits ? against : clamp(middle - (focus.y + focus.height / 2) * height, format.height - height, 0);
  const box = { left: focus.x * width, top: y + focus.y * height, width: focus.width * width, height: focus.height * height };
  return { width, height, x: 0, y, focus: box, side: "top", reach: 0 };
}

/**
 * A photograph shown whole: as large as fits, in the middle of the width. Where the canvas is taller,
 * it stands against the edge that is not `quiet`, so the room left over opens past the quiet one.
 */
export function frameWhole(photo: { width: number; height: number }, focus: Box, format: Format, quiet: "top" | "bottom"): PhotoFrame {
  const scale = Math.min(format.width / photo.width, format.height / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;
  const x = (format.width - width) / 2;
  const y = quiet === "top" ? format.height - height : 0;
  const box = { left: x + focus.x * width, top: y + focus.y * height, width: focus.width * width, height: focus.height * height };
  return { width, height, x, y, focus: box, side: "top", reach: 0 };
}

/** A photograph is named by its file name without the extension: no folders, no dots. */
export const photoName = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
