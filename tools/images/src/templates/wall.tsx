/**
 * A wall to paint on: a photograph of bricks taken straight on, laid over the whole canvas.
 *
 * Such a photograph is a texture, not a scene, so it is not cropped to a subject: it is set
 * to the canvas's width and repeated down it, cut between two of its own mortar lines so no
 * course of bricks is broken where it repeats. It steps back into the dark, so paint reads
 * on it, and darkens towards the corners.
 *
 * Paint does not lie flat on bricks. `relief` is the same wall again, opaque only where a
 * spray would not have reached: a little in the joints, more wherever the wall is darker
 * than what surrounds it (its pits, cracks and the shadowed edge of each brick), and in a
 * fine grain. Laid over whatever was painted, it lets the wall come back through the paint.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { Format } from "../formats.ts";
import { grain } from "./photo.tsx";

/**
 * How far the wall steps back, how dark its corners get and how much colour it gives up;
 * then how much of a joint, of a pit and of the wall's own grain comes back through paint,
 * and over how many pixels a point is compared with what surrounds it.
 */
const wall = { shade: 0.5, corner: 0.5, grey: 0.16, joint: 0.26, pit: 4.2, tooth: 0.2, around: 14 };

export type Wall = { state: "loading" } | { state: "missing"; errors: string[] } | { state: "ready"; ground: ImageData; relief: ImageData };

function smooth(from: number, to: number, value: number): number {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
}

function saturation(red: number, green: number, blue: number): number {
  const most = Math.max(red, green, blue);
  return most === 0 ? 0 : (most - Math.min(red, green, blue)) / most;
}

/** The first and the last mortar line of the photograph, as rows of it: the wall repeats between them. */
function courses(image: HTMLImageElement): { top: number; bottom: number } {
  const whole = { top: 0, bottom: image.naturalHeight };
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return whole;
  context.drawImage(image, 0, 0);
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  const rows: number[] = [];
  for (let y = 0; y < height; y += 1) {
    let sum = 0;
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      sum += saturation(data[index] ?? 0, data[index + 1] ?? 0, data[index + 2] ?? 0);
    }
    rows.push(sum / width);
  }
  // A mortar line is a run of rows greyer than the middle between the greyest and the reddest row.
  const middle = (Math.min(...rows) + Math.max(...rows)) / 2;
  const lines: number[] = [];
  let start = -1;
  rows.forEach((row, y) => {
    if (row < middle && start < 0) start = y;
    if ((row >= middle || y === height - 1) && start >= 0) {
      lines.push((start + y) / 2);
      start = -1;
    }
  });
  const inner = lines.filter((line) => line > 3 && line < height - 3);
  const top = inner[0];
  const bottom = inner.at(-1);
  return top === undefined || bottom === undefined || bottom - top < height / 2 ? whole : { top, bottom };
}

function build(image: HTMLImageElement, format: Format): { ground: ImageData; relief: ImageData } | null {
  const canvas = document.createElement("canvas");
  canvas.width = format.width;
  canvas.height = format.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  const { top, bottom } = courses(image);
  const tile = ((bottom - top) * format.width) / image.naturalWidth;
  context.imageSmoothingQuality = "high";
  // Each repeat runs a pixel past its end, so no seam shows where two meet.
  for (let y = 0; y < format.height; y += tile) context.drawImage(image, 0, top, image.naturalWidth, bottom - top, 0, y, format.width, tile + 1);

  const ground = context.getImageData(0, 0, format.width, format.height);
  // The wall seen from far: drawn small and back to size, each point holds the light of what surrounds it.
  const small = document.createElement("canvas");
  small.width = Math.ceil(format.width / wall.around);
  small.height = Math.ceil(format.height / wall.around);
  small.getContext("2d")?.drawImage(canvas, 0, 0, small.width, small.height);
  const blurred = document.createElement("canvas");
  blurred.width = format.width;
  blurred.height = format.height;
  const far = blurred.getContext("2d", { willReadFrequently: true });
  far?.drawImage(small, 0, 0, format.width, format.height);
  const around = far?.getImageData(0, 0, format.width, format.height) ?? ground;
  const relief = context.createImageData(format.width, format.height);
  const reach = Math.hypot(format.width, format.height) / 2;
  for (let y = 0; y < format.height; y += 1) {
    for (let x = 0; x < format.width; x += 1) {
      const index = (y * format.width + x) * 4;
      const red = (ground.data[index] ?? 0) / 255;
      const green = (ground.data[index + 1] ?? 0) / 255;
      const blue = (ground.data[index + 2] ?? 0) / 255;
      const light = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      const joint = 1 - smooth(0.16, 0.42, saturation(red, green, blue));
      const mean = (0.2126 * (around.data[index] ?? 0) + 0.7152 * (around.data[index + 1] ?? 0) + 0.0722 * (around.data[index + 2] ?? 0)) / 255;
      const out = Math.hypot(x - format.width / 2, y - format.height / 2) / reach;
      const shade = wall.shade * (1 - wall.corner * out * out) + grain(x, y) * 0.02;
      [red, green, blue].forEach((channel, offset) => {
        const value = Math.round(Math.min(1, Math.max(0, (channel + (light - channel) * wall.grey) * shade)) * 255);
        ground.data[index + offset] = value;
        relief.data[index + offset] = value;
      });
      ground.data[index + 3] = 255;
      const through = joint * wall.joint + Math.max(0, mean - light - 0.02) * wall.pit + Math.max(0, grain(x + 31, y + 17)) * wall.tooth;
      relief.data[index + 3] = Math.round(Math.min(1, through) * 255);
    }
  }
  return { ground, relief };
}

/** Reads a wall from the photo library and lays it out for one format. Nothing when no wall was asked for. */
export function useWall(name: string | undefined, format: Format): Wall | null {
  const [loaded, setLoaded] = useState<Wall>({ state: "loading" });

  useEffect(() => {
    if (name === undefined) return;
    let live = true;
    let held = "";
    const load = async (): Promise<Wall> => {
      const response = await fetch(`/photos/${encodeURIComponent(name)}`);
      if (!response.ok) return { state: "missing", errors: [`the wall "${name}" could not be read from the photo library`] };
      held = URL.createObjectURL(await response.blob());
      const image = new Image();
      image.src = held;
      await image.decode();
      const built = build(image, format);
      return built ? { state: "ready", ...built } : { state: "missing", errors: [`the wall "${name}" could not be drawn`] };
    };
    setLoaded({ state: "loading" });
    load()
      .catch((): Wall => ({ state: "missing", errors: [`the wall "${name}" could not be decoded`] }))
      .then((result) => {
        if (live) setLoaded(result);
      });
    return () => {
      live = false;
      if (held) URL.revokeObjectURL(held);
    };
  }, [name, format]);

  return name === undefined ? null : loaded;
}

/** One layer of a wall: `ground` goes under what is painted, `relief` over it. */
export function WallLayer({ wall: loaded, layer, format }: { wall: Wall; layer: "ground" | "relief"; format: Format }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pixels = loaded.state === "ready" ? loaded[layer] : null;

  useLayoutEffect(() => {
    const context = ref.current?.getContext("2d");
    if (context && pixels) context.putImageData(pixels, 0, 0);
  }, [pixels]);

  return (
    <canvas
      ref={ref}
      className="wall-layer"
      data-layer={layer}
      data-fit={loaded.state === "loading" ? "pending" : undefined}
      data-photo-error={loaded.state === "missing" ? loaded.errors.join("; ") : undefined}
      width={format.width}
      height={format.height}
    />
  );
}
