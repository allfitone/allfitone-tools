/**
 * The geometry of a frame: its safe area, and where the footage sits inside each format.
 *
 * The plate is always the vertical master. A 4:5 or 1:1 format shows a band of it, chosen so
 * the face stays in frame, and every overlay has to know where that band puts the face.
 */

import type { Box } from "../recipe/types.ts";
import type { Format, Theme } from "../theme/theme.ts";

/** The plate's size. Footage is normalised to this by the prepare pass. */
export const plateSize = { width: 1080, height: 1920 };

/** Share of the frame's height the face is centred on when the format crops the plate. */
const faceLine = 0.38;

/** The frame's size and CSS variables. `face` is the face at the hardest push in, if any. */
export function rootStyle(format: Format, captions: Theme["captions"], face: PlateFit["face"]): Record<string, string> {
  return {
    width: `${format.width}px`,
    height: `${format.height}px`,
    "--safe-top": `${format.safe.top}px`,
    "--safe-right": `${format.safe.right}px`,
    "--safe-bottom": `${format.safe.bottom}px`,
    "--safe-left": `${format.safe.left}px`,
    "--caption-size": `${captions.size}px`,
    "--caption-top": `${captionTop(format, captions, face)}px`,
  };
}

/**
 * The line captions are centred on. The theme says where they go; a face that reaches that
 * far down, as it does once a vertical take is cropped to a square, pushes them under the chin.
 */
export function captionTop(format: Format, captions: Theme["captions"], face: PlateFit["face"]): number {
  const wanted = captions.position * format.height;
  if (!face) return Math.round(wanted);
  // Half the height of a caption's box, and the air it keeps under the chin.
  const half = captions.size * 0.64;
  const clear = face.top + face.height + captions.size * 0.3 + half;
  return Math.round(Math.min(Math.max(wanted, clear), format.height - format.safe.bottom - half));
}

export interface PlateFit {
  /** `object-position` of the plate, as percentages. */
  position: { x: number; y: number };
  /** The point pushes in on the footage zoom around, as percentages of the frame. */
  origin: { x: number; y: number };
  /** The face in frame pixels, when the recipe declares one. */
  face: { left: number; top: number; width: number; height: number } | null;
  /** The same fit for ffmpeg: scale the plate to `scaled`, then crop the frame at `offset`. */
  scaled: { width: number; height: number };
  offset: { x: number; y: number };
}

export function fitPlate(format: Format, face?: Box): PlateFit {
  const scale = Math.max(format.width / plateSize.width, format.height / plateSize.height);
  const shown = { width: plateSize.width * scale, height: plateSize.height * scale };
  const spare = { x: shown.width - format.width, y: shown.height - format.height };
  const centre = face ? { x: face.x + face.width / 2, y: face.y + face.height / 2 } : { x: 0.5, y: 0.34 };

  const along = (spareAxis: number, shownAxis: number, frameAxis: number, at: number, line: number) =>
    spareAxis <= 0 ? 0.5 : Math.min(1, Math.max(0, (at * shownAxis - line * frameAxis) / spareAxis));
  const position = { x: along(spare.x, shown.width, format.width, centre.x, 0.5), y: along(spare.y, shown.height, format.height, centre.y, faceLine) };
  const offset = { x: spare.x * position.x, y: spare.y * position.y };

  const placed = face
    ? { left: face.x * shown.width - offset.x, top: face.y * shown.height - offset.y, width: face.width * shown.width, height: face.height * shown.height }
    : null;
  const origin = { x: ((centre.x * shown.width - offset.x) / format.width) * 100, y: ((centre.y * shown.height - offset.y) / format.height) * 100 };
  const even = (value: number) => Math.round(value / 2) * 2;
  return {
    position: { x: position.x * 100, y: position.y * 100 },
    origin,
    face: placed,
    scaled: { width: even(shown.width), height: even(shown.height) },
    offset: { x: Math.round(offset.x), y: Math.round(offset.y) },
  };
}

/** The face as it sits at the hardest push in: the area nothing on the footage may cover. */
export function faceAtZoom(format: Format, fit: PlateFit, zoom: number): PlateFit["face"] {
  if (!fit.face) return null;
  const pivot = { x: (fit.origin.x / 100) * format.width, y: (fit.origin.y / 100) * format.height };
  return {
    left: pivot.x + (fit.face.left - pivot.x) * zoom,
    top: pivot.y + (fit.face.top - pivot.y) * zoom,
    width: fit.face.width * zoom,
    height: fit.face.height * zoom,
  };
}
