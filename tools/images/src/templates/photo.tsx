/**
 * The photograph templates: a photograph that fills the canvas, graded to the brand.
 *
 * - `photo` sets the headline on the side of the photograph its subject leaves free.
 * - `photo-behind` sets it across the top and runs it behind the subject, whose cut-out is
 *   laid back over the type. It needs the photograph's matte.
 * - `photo-product` keeps the subject at the top and lets the photograph dissolve into the
 *   brand's ink, where the product stands with its copy.
 *
 * The photograph is asked from the studio folder by name, with its notes. Until it is in and
 * graded the backdrop counts as an unfinished fit, so the render page waits for it; one that
 * cannot be found is reported by the audit instead of exported blank.
 *
 * A grade is to a photograph what a tone is to a flat ground. Photographs come from different
 * days and lights, so each is first levelled against its own histogram and only then mapped
 * to the grade's two colours. The stylesheet says which colours and how hard (`--grade-*`,
 * read from the design system); this file turns that into one SVG filter per photograph.
 * `natural` is the photograph as it came, with no filter at all.
 */

import { BrandLockup, BrandLogo } from "@allfitone-tools/brand-kit/brand.ts";
import { FitBox, FitText } from "@allfitone-tools/brand-kit/fit.tsx";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, RefObject } from "react";

import type { Format } from "../formats.ts";
import { frameAbove, frameAlone, frameBehind, framePhoto, frameWhole, frameWidth, parsePhotoNotes } from "../photos/frame.ts";
import type { Box, PhotoFrame, PhotoNotes } from "../photos/frame.ts";
import { edgeDetail, gradeCurves, measureLevels } from "../photos/grade.ts";
import type { GradeCurves, Levels, Luminance, Rgb } from "../photos/grade.ts";
import type { Lang, PhotoBehindSlide, PhotoLineSlide, PhotoMarkSlide, PhotoPosterSlide, PhotoProductSlide, PhotoSlide } from "../post.ts";
import { Canvas, SignOff, Tag } from "./frame.tsx";
import { Mockup, leanOf, shapeOf } from "./mockup.tsx";

type Loaded =
  | { state: "loading" }
  | { state: "missing"; errors: string[] }
  | { state: "ready"; image: HTMLImageElement; matte: Matte | null; notes: PhotoNotes; levels: Levels; quiet: "top" | "bottom" };

/** A photograph's matte: the picture itself, a thumbnail of its alpha, and where the subject begins. */
interface Matte {
  image: HTMLImageElement;
  alpha: ImageData;
  top: number;
}

export function readErrors(body: unknown, fallback: string): string[] {
  if (typeof body === "object" && body !== null && "errors" in body && Array.isArray(body.errors)) {
    return body.errors.filter((error): error is string => typeof error === "string");
  }
  return [fallback];
}

/** Draws an image small and hands back its pixels: enough to read where its light or its matte is. */
export function thumbnail(image: HTMLImageElement, width: number): ImageData | null {
  const height = Math.max(1, Math.round((width * image.naturalHeight) / image.naturalWidth));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
}

function readLuminance(image: HTMLImageElement): Luminance {
  const pixels = thumbnail(image, 96);
  const values: number[] = [];
  for (let index = 0; pixels && index < pixels.data.length; index += 4) {
    values.push((0.2126 * (pixels.data[index] ?? 0) + 0.7152 * (pixels.data[index + 1] ?? 0) + 0.0722 * (pixels.data[index + 2] ?? 0)) / 255);
  }
  return { values, columns: 96 };
}

/** The first row of the matte, from the top, where something stands in the focus's columns. As a fraction of its height. */
function subjectTop(alpha: ImageData, focus: Box): number {
  const from = Math.floor(focus.x * alpha.width);
  const to = Math.ceil((focus.x + focus.width) * alpha.width);
  const enough = Math.max(2, (to - from) * 0.04);
  for (let y = 0; y < alpha.height; y += 1) {
    let covered = 0;
    for (let x = from; x < to; x += 1) if ((alpha.data[(y * alpha.width + x) * 4 + 3] ?? 0) > 127) covered += 1;
    if (covered >= enough) return y / alpha.height;
  }
  return focus.y;
}

/** Fetches a picture whole before it is shown, so a photograph is never caught half loaded. */
async function loadImage(url: string, held: string[]): Promise<HTMLImageElement | string[]> {
  const response = await fetch(url);
  if (!response.ok) return readErrors(await response.json().catch(() => null), `${url} could not be read`);
  const local = URL.createObjectURL(await response.blob());
  held.push(local);
  const image = new Image();
  image.src = local;
  await image.decode();
  return image;
}

/** `cut` says what is laid back over the page: nothing, the photograph's matte, or only the people of it. */
function usePhoto(name: string, cut: "matte" | "people" | null): Loaded {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });

  useEffect(() => {
    let live = true;
    const held: string[] = [];
    const src = `/photos/${encodeURIComponent(name)}`;
    const load = async (): Promise<Loaded> => {
      const response = await fetch(`${src}.json`);
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) return { state: "missing", errors: readErrors(body, `the photograph "${name}" could not be read`) };
      const { notes, errors } = parsePhotoNotes(typeof body === "object" && body !== null && "notes" in body ? body.notes : null);
      if (!notes) return { state: "missing", errors };

      const image = await loadImage(src, held);
      if (Array.isArray(image)) return { state: "missing", errors: image };
      const laid = cut ? await loadImage(`${src}.${cut}.png`, held) : null;
      if (Array.isArray(laid)) return { state: "missing", errors: laid };
      const alpha = laid ? thumbnail(laid, 180) : null;
      const matte = laid && alpha ? { image: laid, alpha, top: subjectTop(alpha, notes.focus) } : null;
      const luminance = readLuminance(image);
      const detail = edgeDetail(luminance);
      // The emptier of the top and the bottom is the one a whole photograph can be continued past.
      return { state: "ready", image, matte, notes, levels: measureLevels(luminance, notes.focus), quiet: detail.top <= detail.bottom ? "top" : "bottom" };
    };
    setLoaded({ state: "loading" });
    load()
      .catch((): Loaded => ({ state: "missing", errors: [`the photograph "${name}" could not be decoded`] }))
      .then((result) => {
        if (live) setLoaded(result);
      });
    return () => {
      live = false;
      for (const url of held) URL.revokeObjectURL(url);
    };
  }, [name, cut]);

  return loaded;
}

/** Resolves whatever colour a custom property holds to its red, green and blue, from 0 to 1. */
export function readColour(style: CSSStyleDeclaration, property: string): Rgb {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return [0, 0, 0];
  context.fillStyle = style.getPropertyValue(property).trim();
  context.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0] = context.getImageData(0, 0, 1, 1).data;
  return [red / 255, green / 255, blue / 255];
}

function GradeFilter({ id, curves }: { id: string; curves: GradeCurves }) {
  const { slope, intercept, exponent, saturation, tables } = curves;
  return (
    <svg className="photo-filter" aria-hidden="true">
      <filter id={id} colorInterpolationFilters="sRGB" x="0" y="0" width="1" height="1">
        <feComponentTransfer>
          {(["feFuncR", "feFuncG", "feFuncB"] as const).map((Channel) => (
            <Channel key={Channel} type="linear" slope={slope} intercept={intercept} />
          ))}
        </feComponentTransfer>
        <feComponentTransfer>
          {(["feFuncR", "feFuncG", "feFuncB"] as const).map((Channel) => (
            <Channel key={Channel} type="gamma" amplitude={1} exponent={exponent} offset={0} />
          ))}
        </feComponentTransfer>
        <feColorMatrix type="saturate" values={String(saturation)} />
        <feComponentTransfer>
          <feFuncR type="table" tableValues={tables[0]} />
          <feFuncG type="table" tableValues={tables[1]} />
          <feFuncB type="table" tableValues={tables[2]} />
        </feComponentTransfer>
      </filter>
    </svg>
  );
}

/** What the audit needs to know how much of a headline its subject hides. */
interface Cutout {
  alpha: ImageData;
  frame: PhotoFrame;
}
const cutouts = new WeakMap<Element, Cutout>();

/** The most of one line, of the whole headline, and of the mark's own shape, that may be behind the subject and still read. */
const hidden = { line: 0.35, headline: 0.2, mark: 0.45 };

/** The share of a box, in canvas pixels, that the subject covers. */
function coverage({ alpha, frame }: Cutout, box: { left: number; top: number; right: number; bottom: number }): number {
  const column = (x: number) => Math.round(((x - frame.x) / frame.width) * alpha.width);
  const row = (y: number) => Math.round(((y - frame.y) / frame.height) * alpha.height);
  let covered = 0;
  let total = 0;
  for (let y = row(box.top); y < row(box.bottom); y += 1) {
    for (let x = column(box.left); x < column(box.right); x += 1) {
      total += 1;
      if (x >= 0 && y >= 0 && x < alpha.width && y < alpha.height && (alpha.data[(y * alpha.width + x) * 4 + 3] ?? 0) > 127) covered += 1;
    }
  }
  return total === 0 ? 0 : covered / total;
}

/** Whether the subject covers a point of the canvas. */
function covers({ alpha, frame }: Cutout, x: number, y: number): boolean {
  const column = Math.floor(((x - frame.x) / frame.width) * alpha.width);
  const row = Math.floor(((y - frame.y) / frame.height) * alpha.height);
  return column >= 0 && row >= 0 && column < alpha.width && row < alpha.height && (alpha.data[(row * alpha.width + column) * 4 + 3] ?? 0) > 127;
}

/**
 * The share of the mark's own shape that the subject covers. Its box would not do: the mark leans, so
 * half of its box is empty. The drawing itself is asked, point by point, whether a point is inside it.
 */
function markCovered(cutout: Cutout, mark: HTMLElement, origin: DOMRect): number | null {
  const shapes = [...mark.querySelectorAll<SVGGeometryElement>("path, polygon, rect, circle, ellipse")].flatMap((shape) => {
    const toShape = shape.getScreenCTM()?.inverse();
    return toShape ? [{ shape, toShape }] : [];
  });
  if (shapes.length === 0) return null;
  const rect = mark.getBoundingClientRect();
  const step = Math.max(1, rect.height / 160);
  let inside = 0;
  let covered = 0;
  for (let y = rect.top + step / 2; y < rect.bottom; y += step) {
    for (let x = rect.left + step / 2; x < rect.right; x += step) {
      if (!shapes.some(({ shape, toShape }) => shape.isPointInFill(new DOMPoint(x, y).matrixTransform(toShape)))) continue;
      inside += 1;
      if (covers(cutout, x - origin.left, y - origin.top)) covered += 1;
    }
  }
  return inside === 0 ? null : covered / inside;
}

/** Refuses a headline, or the mark, set behind its subject when too much of it is hidden to be read. */
export function auditBehind(canvas: HTMLElement): string[] {
  const backdrop = canvas.querySelector(".photo[data-behind]");
  const cutout = backdrop ? cutouts.get(backdrop) : undefined;
  if (!cutout) return [];
  const origin = canvas.getBoundingClientRect();
  const lines = [...canvas.querySelectorAll<HTMLElement>(".photo-copy .poster-line")].map((line) => {
    const rect = line.getBoundingClientRect();
    const box = { left: rect.left - origin.left, top: rect.top - origin.top, right: rect.right - origin.left, bottom: rect.bottom - origin.top };
    return { text: line.textContent ?? "", area: rect.width * rect.height, share: coverage(cutout, box) };
  });
  const messages = lines
    .filter((line) => line.share > hidden.line)
    .map((line) => `"${line.text}" is ${Math.round(line.share * 100)}% behind the subject; a line reads with at most ${hidden.line * 100}% hidden`);
  const area = lines.reduce((sum, line) => sum + line.area, 0);
  const share = area === 0 ? 0 : lines.reduce((sum, line) => sum + line.share * line.area, 0) / area;
  if (share > hidden.headline) messages.push(`the headline is ${Math.round(share * 100)}% behind the subject; at most ${hidden.headline * 100}% may be`);

  const mark = canvas.querySelector<HTMLElement>('.photo-mark[data-place="behind"]');
  if (mark) {
    const covered = markCovered(cutout, mark, origin) ?? 1;
    if (covered > hidden.mark) messages.push(`the mark is ${Math.round(covered * 100)}% behind the subject; it reads as the mark with at most ${hidden.mark * 100}% hidden`);
  }
  return messages;
}

/** The least of the stage's width an object may span: lying under the copy, and standing beside it. */
const least = { stacked: 0.7, split: 0.36 };

/** How much of the stage a headline may take when the object lies under it. */
const headlineShare = 0.42;

/**
 * Refuses a product squeezed under a photograph until it stops reading as one. Measured
 * against the canvas, not the mockup's own size, so it holds when a mockup is redrawn.
 */
export function auditStage(canvas: HTMLElement): string[] {
  return [...canvas.querySelectorAll<HTMLElement>(".photo-stage .product")].flatMap((stage) => {
    const object = stage.querySelector<HTMLElement>(".fit-holder");
    if (!object) return [];
    const share = object.getBoundingClientRect().width / stage.getBoundingClientRect().width;
    const wanted = stage.dataset.layout === "stacked" ? least.stacked : least.split;
    if (share >= wanted) return [];
    return [`the mockup spans ${Math.round(share * 100)}% of the width and needs ${wanted * 100}%: the photograph's subject leaves it too little room in this format`];
  });
}

/** The product under the photograph: a phone hangs beside the copy, a panel lies under it, a card does what the room allows. */
function Stage({ slide, format, lang, room, style }: { slide: PhotoProductSlide; format: Format; lang: Lang; room: number; style: CSSProperties }) {
  const shape = shapeOf(slide.mockup);
  const width = format.width - format.safe.left - format.safe.right;
  const stacked = shape === "panel" || (shape === "card" && room >= width * 0.75);
  // Under a headline the object needs its share of the room, so the headline is held to the rest.
  const max = stacked ? Math.max(72, Math.min(170, Math.floor((room * headlineShare) / slide.title.length))) : 220;
  return (
    <div className="photo-stage" style={style}>
      <div className="product" data-layout={stacked ? "stacked" : "split"} data-mockup={slide.mockup} data-shape={shape}>
        <div className="stack product-copy">
          <Tag text={slide.tag} />
          <FitText lines={slide.title} className="poster" fitHeight={!stacked} max={max} audit="headline" />
          {slide.body && (
            <p className="body" data-audit="body">
              {slide.body}
            </p>
          )}
        </div>
        <FitBox className="product-object" rotate={leanOf(slide.mockup)} mode={shape === "phone" ? "bleed" : "contain"} share={0.9} audit="mockup">
          <Mockup kind={slide.mockup} person={slide.person} lang={lang} wide={stacked} />
        </FitBox>
      </div>
    </div>
  );
}

/** The mark's height as a share of the safe area's: standing behind the subject, and signing under it. */
const markHeight = { behind: 0.92, sign: 0.14 };

type Edge = "left" | "right" | "top" | "bottom";

/** The share of a photograph, from an edge inwards, that is drawn out past that edge; how many points along the edge it is read at; and its grain, in levels of 255. */
const outerLine = { depth: 0.01, points: 96, grain: 1.5 };

/** The bands a photograph leaves open when it does not cover the canvas, in canvas pixels. */
function openBands(frame: PhotoFrame, format: Format): { edge: Edge; left: number; top: number; width: number; height: number }[] {
  const { x, y, width, height } = frame;
  const right = format.width - x - width;
  const bottom = format.height - y - height;
  const open = 0.5;
  return [
    ...(x > open ? [{ edge: "left" as const, left: 0, top: y, width: x, height }] : []),
    ...(right > open ? [{ edge: "right" as const, left: x + width, top: y, width: right, height }] : []),
    ...(y > open ? [{ edge: "top" as const, left: x, top: 0, width, height: y }] : []),
    ...(bottom > open ? [{ edge: "bottom" as const, left: x, top: y + height, width, height: bottom }] : []),
  ];
}

/** Grain for a painted ground, the same on every render: between -1 and 1, and likelier near 0. */
export function grain(x: number, y: number): number {
  const noise = (seed: number) => {
    const value = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
    return value - Math.floor(value);
  };
  return noise(0) - noise(17);
}

/**
 * One band past an edge of a photograph shown whole: the photograph's outermost line, read at a few
 * points so nothing in it streaks, and drawn out across the band. It is painted point by point, with
 * a grain, because a smooth ramp this dark breaks into steps once a grade lifts it.
 */
function Band({ image, edge, style }: { image: HTMLImageElement; edge: Edge; style: CSSProperties & { width: number; height: number } }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const width = Math.round(style.width);
  const height = Math.round(style.height);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const { naturalWidth: wide, naturalHeight: tall } = image;
    const side = edge === "left" || edge === "right";
    const depth = Math.max(1, Math.round((side ? wide : tall) * outerLine.depth));
    const strip = document.createElement("canvas");
    strip.width = side ? depth : wide;
    strip.height = side ? tall : depth;
    const reader = strip.getContext("2d");
    const context = canvas?.getContext("2d");
    if (!canvas || !reader || !context || width === 0 || height === 0) return;
    reader.drawImage(image, edge === "right" ? depth - wide : 0, edge === "bottom" ? depth - tall : 0);
    const pixels = reader.getImageData(0, 0, strip.width, strip.height).data;
    // Each point is the average of its stretch of the strip, kept as a fraction: whole levels would show as steps.
    const sums = new Float64Array(outerLine.points * 3);
    const counts = new Float64Array(outerLine.points);
    const length = side ? strip.height : strip.width;
    for (let y = 0; y < strip.height; y += 1) {
      for (let x = 0; x < strip.width; x += 1) {
        const point = Math.min(outerLine.points - 1, Math.floor(((side ? y : x) / length) * outerLine.points));
        const index = (y * strip.width + x) * 4;
        for (let channel = 0; channel < 3; channel += 1) sums[point * 3 + channel] = (sums[point * 3 + channel] ?? 0) + (pixels[index + channel] ?? 0);
        counts[point] = (counts[point] ?? 0) + 1;
      }
    }
    const level = (point: number, channel: number) => (sums[point * 3 + channel] ?? 0) / Math.max(1, counts[point] ?? 0);

    canvas.width = width;
    canvas.height = height;
    const painted = context.createImageData(width, height);
    const along = side ? height : width;
    for (let step = 0; step < along; step += 1) {
      const at = Math.min(outerLine.points - 1, Math.max(0, ((step + 0.5) / along) * outerLine.points - 0.5));
      const from = Math.floor(at);
      const to = Math.min(outerLine.points - 1, from + 1);
      const colour = [0, 1, 2].map((channel) => level(from, channel) + (level(to, channel) - level(from, channel)) * (at - from));
      for (let across = 0; across < (side ? width : height); across += 1) {
        const x = side ? across : step;
        const y = side ? step : across;
        const index = (y * width + x) * 4;
        const speck = grain(x, y) * outerLine.grain;
        // Rounded here, after the grain, so the grain decides between two levels and the ramp stays smooth.
        painted.data[index] = Math.round((colour[0] ?? 0) + speck);
        painted.data[index + 1] = Math.round((colour[1] ?? 0) + speck);
        painted.data[index + 2] = Math.round((colour[2] ?? 0) + speck);
        painted.data[index + 3] = 255;
      }
    }
    context.putImageData(painted, 0, 0);
  }, [image, edge, width, height]);

  return <canvas ref={ref} className="photo-band" style={style} />;
}

/** Behind a mark: the most a photograph is darkened, and the average light a natural one is brought down to. */
const markDim = { most: 0.6, mean: 0.2 };

/** How far in from the mark's left edge its lower tip is, as a share of its width. Measured on the design system's drawing. */
const markTip = 11 / 405;

/**
 * Where the mark goes. Behind: in the middle of the canvas, both ways, or standing on the point its
 * tip is given; as tall as the safe area allows, or as it is told. Signing: small, in the middle of
 * the width, on the side of the safe area the focus leaves.
 */
function placeMark(slide: PhotoMarkSlide, frame: PhotoFrame, format: Format): CSSProperties {
  const floor = format.height - format.safe.bottom;
  const room = floor - format.safe.top;
  if (slide.mark === "sign") {
    const height = Math.round(room * markHeight.sign);
    // The top when the focus sits low.
    const low = frame.focus.top + frame.focus.height / 2 > format.height / 2;
    return { height, left: format.width / 2, top: low ? format.safe.top : floor - height };
  }
  const told = slide.height === undefined ? null : slide.height * frame.height;
  if (slide.tip) {
    const foot = frame.y + slide.tip.y * frame.height;
    const top = told === null ? format.safe.top + (room * (1 - markHeight.behind)) / 2 : foot - told;
    return { height: Math.max(0, Math.round(foot - top)), left: frame.x + slide.tip.x * frame.width, top, translate: `${-markTip * 100}% 0` };
  }
  const height = Math.round(told ?? room * markHeight.behind);
  return { height, left: format.width / 2, top: (format.safe.top + floor - height) / 2 };
}

/**
 * How a mark set behind lights the room. `bloom`: how far its light spreads into the air around it,
 * near and far, as shares of its height, and how strong. `wrap`: how far its light reaches round the
 * edge of the people in front of it, as a share of the photograph's short side, how far from the mark
 * it still reaches, as a share of the mark's height, and how strong.
 */
const markGlow = {
  bloom: { near: 0.02, far: 0.11, strength: 0.3 },
  wrap: { edge: 0.011, reach: 0.035, strength: 0.75 },
};

type MarkLayer = "bloom" | "wrap";

/** The kit's drawing of the mark, painted where it stands on a canvas the size of the format. */
function paintMark(mark: HTMLElement, anchor: number, format: Format): { canvas: HTMLCanvasElement; tall: number } | null {
  const shapes = [...mark.querySelectorAll<SVGGeometryElement>("path, polygon, rect, circle, ellipse")];
  const drawn = shapes.flatMap((shape) => {
    const path = shape.getAttribute("d");
    const placed = shape.getCTM();
    return shape instanceof SVGPathElement && path && placed ? [{ path: new Path2D(path), placed, fill: getComputedStyle(shape).fill }] : [];
  });
  // A drawing made of anything but paths is not painted in part: the mark then goes without its light.
  if (drawn.length === 0 || drawn.length !== shapes.length) return null;
  const canvas = document.createElement("canvas");
  canvas.width = format.width;
  canvas.height = format.height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const left = mark.offsetLeft - anchor * mark.offsetWidth;
  for (const { path, placed, fill } of drawn) {
    context.setTransform(placed.a, placed.b, placed.c, placed.d, placed.e + left, placed.f + mark.offsetTop);
    context.fillStyle = fill;
    context.fill(path);
  }
  return { canvas, tall: mark.offsetHeight };
}

/**
 * The light of a mark that stands in the picture. A flat shape with nothing around it reads as pasted
 * on, so the mark is treated as what it is there, the light in it: it blooms into the air around it,
 * and, set behind, it reaches a little round the edge of the people standing in front of it. Both are
 * painted from the kit's own drawing; `bloom` goes under the mark and `wrap` over the cut-out.
 */
function MarkGlow({ layer, backdrop, people, frame, anchor, format }: { layer: MarkLayer; backdrop: RefObject<HTMLDivElement | null>; people: HTMLImageElement | null; frame: PhotoFrame; anchor: number; format: Format }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { x, y, width, height } = frame;

  useLayoutEffect(() => {
    const canvas = ref.current;
    const mark = backdrop.current?.querySelector<HTMLElement>('.photo-mark:not([data-place="sign"])');
    const painted = mark ? paintMark(mark, anchor, format) : null;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !painted) return;
    canvas.width = format.width;
    canvas.height = format.height;

    if (layer === "bloom") {
      for (const spread of [markGlow.bloom.near, markGlow.bloom.far]) {
        context.filter = `blur(${(painted.tall * spread).toFixed(2)}px)`;
        context.drawImage(painted.canvas, 0, 0);
      }
      return;
    }
    if (!people) return;
    // The edge of the people: all of them, less what lies deeper in than the light reaches.
    context.drawImage(people, x, y, width, height);
    context.globalCompositeOperation = "destination-out";
    context.filter = `blur(${(Math.min(width, height) * markGlow.wrap.edge).toFixed(2)}px)`;
    context.drawImage(people, x, y, width, height);
    context.globalCompositeOperation = "source-in";
    context.filter = `blur(${(painted.tall * markGlow.wrap.reach).toFixed(2)}px)`;
    context.drawImage(painted.canvas, 0, 0);
  }, [layer, backdrop, people, x, y, width, height, anchor, format]);

  return <canvas ref={ref} className="photo-mark-glow" data-layer={layer} style={{ opacity: markGlow[layer].strength }} />;
}

/**
 * A poster: how far the photograph steps back under the phrase; where, in the safe area's
 * height, the mark stands, the middle of the photograph's focus sits and the phrase starts
 * at the highest; how far under the focus the phrase keeps, in pixels; and the width it may
 * take of the safe area's.
 */
const poster = { dim: 0.5, mark: 0.03, focus: 0.36, phrase: 0.5, under: 36, width: 0.86 };
/**
 * A photograph taken in motion: at full speed it is smeared this far, as a share of the canvas's
 * width, the smear trails behind the subject by this many times its own reach, and this much of
 * the still photograph shows through, so the subject stays a person.
 */
const swept = { reach: 0.045, trail: 1.3, still: 0.4 };
/**
 * Film grain: fine specks and coarser clumps, in these shares, lighter or darker than what
 * they lie on by up to `depth` of the way to white or black at full strength.
 */
const film = { fine: 0.5, clump: 0.5, cell: 3, depth: 0.62 };

/** Grain over the whole canvas, type included, the same on every render. */
function Grain({ format, amount }: { format: Format; amount: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const pixels = context.createImageData(format.width, format.height);
    for (let y = 0; y < format.height; y += 1) {
      for (let x = 0; x < format.width; x += 1) {
        const speck = film.fine * grain(x, y) + film.clump * grain(Math.floor(x / film.cell) + 4096, Math.floor(y / film.cell) + 4096);
        const index = (y * format.width + x) * 4;
        const shade = speck > 0 ? 255 : 0;
        pixels.data[index] = shade;
        pixels.data[index + 1] = shade;
        pixels.data[index + 2] = shade;
        pixels.data[index + 3] = Math.round(Math.min(1, Math.abs(speck) * film.depth * amount) * 255);
      }
    }
    context.putImageData(pixels, 0, 0);
  }, [format, amount]);

  return <canvas ref={ref} className="photo-grain" width={format.width} height={format.height} />;
}

export function Photo({ slide, format, lang }: { slide: PhotoSlide | PhotoBehindSlide | PhotoProductSlide | PhotoMarkSlide | PhotoLineSlide | PhotoPosterSlide; format: Format; lang: Lang }) {
  const marked = slide.template === "photo-mark";
  const lined = slide.template === "photo-line";
  const postered = slide.template === "photo-poster";
  // The photograph has the canvas to itself: no copy takes a side of it, and no ground.
  const alone = marked || lined || postered;
  // Only a photograph told how to meet the canvas is continued past its edges; the others cover it or give way to a ground.
  const fit = slide.template === "photo-mark" || slide.template === "photo-line" || slide.template === "photo-poster" ? (slide.frame ?? "fill") : "fill";
  const safeHeight = format.height - format.safe.top - format.safe.bottom;
  // A poster's subject stands higher than a photograph left alone: the phrase goes under its focus.
  const middle = postered ? format.safe.top + safeHeight * poster.focus : undefined;
  const behind = slide.template === "photo-behind" || (marked && slide.mark === "behind");
  const product = slide.template === "photo-product";
  const graded = slide.grade !== "natural";
  const photo = usePhoto(slide.photo, marked && behind ? "people" : behind ? "matte" : null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const cutoutRef = useRef<HTMLCanvasElement>(null);
  const [curves, setCurves] = useState<GradeCurves | null>(null);
  const filterId = `grade-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const ready = photo.state === "ready" ? photo : null;

  useLayoutEffect(() => {
    const backdrop = backdropRef.current;
    if (!backdrop || !ready || !graded) {
      setCurves(null);
      return;
    }
    const style = getComputedStyle(backdrop);
    const number = (property: string) => Number(style.getPropertyValue(property));
    setCurves(
      gradeCurves(ready.levels, {
        dark: readColour(style, "--grade-dark"),
        light: readColour(style, "--grade-light"),
        saturation: number("--grade-saturation"),
        contrast: number("--grade-contrast"),
        exposure: number("--grade-exposure"),
      }),
    );
  }, [ready, graded, slide.grade]);

  const size = ready ? { width: ready.image.naturalWidth, height: ready.image.naturalHeight } : null;
  const framed = (photo: { width: number; height: number }, focus: Box) =>
    alone ? (fit === "whole" ? frameWhole(photo, focus, format, ready?.quiet ?? "top") : fit === "width" ? frameWidth(photo, focus, format, ready?.quiet ?? "top", middle) : frameAlone(photo, focus, format, middle)) : behind ? frameBehind(photo, focus, format, ready?.matte?.top) : product ? frameAbove(photo, focus, format) : framePhoto(photo, focus, format);
  const frame = ready && size ? framed(size, ready.notes.focus) : null;
  const shown = ready !== null && frame !== null && (!graded || curves !== null);
  const { x = 0, y = 0, width = 0, height = 0 } = frame ?? {};

  // The cut-out is the photograph with everything but its subject erased, drawn once per photograph.
  useLayoutEffect(() => {
    const canvas = cutoutRef.current;
    const backdrop = backdropRef.current;
    if (!canvas || !backdrop || !ready?.matte || !frame) return;
    canvas.width = ready.image.naturalWidth;
    canvas.height = ready.image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(ready.image, 0, 0);
    context.globalCompositeOperation = "destination-in";
    context.drawImage(ready.matte.image, 0, 0, canvas.width, canvas.height);
    cutouts.set(backdrop, { alpha: ready.matte.alpha, frame });
  }, [ready, shown, x, y, width, height]);

  const side = frame?.side ?? "floor";
  const reach = frame?.reach ?? 0;
  // The band the copy keeps to: lifted off the floor when it has the top, a set height on the floor.
  const vars = {
    "--photo-reach": `${reach}px`,
    "--photo-lift": `${Math.max(0, format.height - format.safe.bottom - reach)}px`,
    "--photo-room": `${Math.max(0, reach - format.safe.bottom)}px`,
    "--ground-from": `${frame?.ground?.from ?? 0}px`,
    "--ground-solid": `${frame?.ground?.solid ?? format.height}px`,
  } as CSSProperties;
  // Under a mark that stands in it the whole photograph steps back, subject and all, so the mark is the light in it.
  // A grade has already set the exposure; left natural, a photograph that is dark enough is not darkened again.
  const stepBack = graded || !ready ? markDim.most : Math.min(1, Math.max(markDim.most, markDim.mean / Math.max(ready.levels.mean, 0.01)));
  const dim = postered ? ` brightness(${poster.dim})` : marked && slide.mark !== "sign" && stepBack < 1 ? ` brightness(${stepBack.toFixed(3)})` : "";
  const placed: CSSProperties = { width, height, translate: `${x}px ${y}px`, filter: graded ? `url(#${filterId})${dim}` : dim.trim() || undefined };
  const speed = postered ? (slide.speed ?? 0) : 0;
  const smear = speed * swept.reach * format.width;
  const down = postered && slide.sweep === "down";
  const sweeping: CSSProperties = { ...placed, filter: `${graded ? `url(#${filterId}) ` : ""}url(#${filterId}-speed)${dim}` };

  // A mark that stands in the picture lights the room; its light is painted again whenever the mark moves.
  const lit = slide.template === "photo-mark" && slide.mark !== "sign" ? `${slide.height}/${slide.tip?.x}/${slide.tip?.y}/${format.id}` : null;
  const anchor = slide.template === "photo-mark" && slide.tip ? markTip : 0.5;

  const backdrop = (
    <div
      ref={backdropRef}
      className="photo"
      data-grade={slide.grade}
      data-side={side}
      data-behind={behind ? "" : undefined}
      data-fit={photo.state === "loading" || (ready && !shown) ? "pending" : undefined}
      data-photo-error={photo.state === "missing" ? photo.errors.join("; ") : undefined}
      style={vars}
    >
      {curves && <GradeFilter id={filterId} curves={curves} />}
      {shown && frame && (
        <>
          {(fit === "fill" ? [] : openBands(frame, format)).map(({ edge, ...band }) => (
            <Band key={edge} image={ready.image} edge={edge} style={{ ...band, filter: placed.filter }} />
          ))}
          {speed > 0 && (
            <>
              <svg className="photo-poster-ink" aria-hidden="true">
                <filter id={`${filterId}-speed`} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
                  <feGaussianBlur stdDeviation={down ? `0 ${smear}` : `${smear} 0`} edgeMode="duplicate" result="smeared" />
                  {/* The smear trails one way, as a body leaves it behind; the unmoved smear fills the edge it leaves bare. */}
                  <feOffset in="smeared" dx={down ? 0 : smear * swept.trail} dy={down ? -smear * swept.trail : 0} result="trailing" />
                  <feMerge>
                    <feMergeNode in="smeared" />
                    <feMergeNode in="trailing" />
                  </feMerge>
                </filter>
              </svg>
              <img src={ready.image.src} alt="" style={sweeping} />
            </>
          )}
          <img src={ready.image.src} alt="" style={speed > 0 ? { ...placed, opacity: 1 - speed * (1 - swept.still) } : placed} />
          {!alone && <div className={product ? "photo-ground" : "photo-scrim"} data-for="copy" />}
          {(marked ? slide.mark === "sign" : !lined && !postered && side === "floor") && <div className="photo-scrim" data-for="brand" />}
          {lit && <MarkGlow key={lit} layer="bloom" backdrop={backdropRef} people={null} frame={frame} anchor={anchor} format={format} />}
          {slide.template === "photo-mark" && (
            <div className="photo-mark" data-place={slide.mark} data-audit="brand" data-audit-group={slide.mark === "sign" ? undefined : "mark"} style={placeMark(slide, frame, format)}>
              <BrandLogo variant="cyan" title="Allfit One" />
            </div>
          )}
          {slide.template === "photo-line" && (
            <div className="photo-line" style={{ left: frame.x + slide.at.x * frame.width, top: frame.y + slide.at.y * frame.height }}>
              <p data-audit="headline">
                {slide.title.map((line, index) => (
                  <span key={index}>{line}</span>
                ))}
              </p>
              <div data-audit="brand">
                <BrandLogo variant="cyan" title="Allfit One" />
              </div>
            </div>
          )}
          {postered && (
            <>
              <svg className="photo-poster-ink" aria-hidden="true">
                <filter id={`${filterId}-ink`} x="-10%" y="-20%" width="120%" height="140%" colorInterpolationFilters="sRGB">
                  <feGaussianBlur stdDeviation="3.2" />
                  <feComponentTransfer>
                    <feFuncA type="linear" slope="2.6" intercept="-0.8" />
                  </feComponentTransfer>
                  <feGaussianBlur stdDeviation="1.3" />
                </filter>
              </svg>
              <div className="photo-poster-shade" />
              <div className="photo-poster-mark" data-brand={slide.brand ?? "mark"} data-audit="brand" style={{ top: format.safe.top + safeHeight * poster.mark }}>
                {slide.brand === "lockup" ? <BrandLockup surface="dark" title="Allfit One" /> : <BrandLogo variant="cyan" title="Allfit One" />}
              </div>
              <div
                className="photo-poster-phrase"
                style={{
                  top: Math.max(format.safe.top + safeHeight * poster.phrase, frame.focus.top + frame.focus.height + poster.under),
                  left: format.safe.left,
                  width: (format.width - format.safe.left - format.safe.right) * poster.width,
                  marginLeft: ((format.width - format.safe.left - format.safe.right) * (1 - poster.width)) / 2,
                  filter: `url(#${filterId}-ink)`,
                }}
              >
                <FitText lines={slide.title} className="poster" max={150} min={72} audit="headline" />
              </div>
            </>
          )}
          <div className="photo-focus" data-audit="the photograph's focus" data-audit-group={behind ? "focus" : undefined} style={frame.focus} />
        </>
      )}
    </div>
  );

  const overlay = postered ? (
    shown && (slide.grain ?? 0.5) > 0 && <Grain format={format} amount={slide.grain ?? 0.5} />
  ) : shown && ready.matte && (
    <div className="photo-cutout">
      <canvas ref={cutoutRef} style={placed} />
      {lit && frame && <MarkGlow key={lit} layer="wrap" backdrop={backdropRef} people={ready.matte.image} frame={frame} anchor={anchor} format={format} />}
    </div>
  );

  return (
    <Canvas format={format} tone="void" lang={lang} template={slide.template} backdrop={backdrop} overlay={overlay}>
      {!alone && <SignOff tone="void" />}
      {shown && slide.template === "photo-product" && (
        <Stage slide={slide} format={format} lang={lang} room={Math.max(0, reach - format.safe.bottom)} style={vars} />
      )}
      {shown && slide.template !== "photo-product" && slide.template !== "photo-mark" && slide.template !== "photo-line" && slide.template !== "photo-poster" && (
        <div className="photo-copy" data-side={side} data-behind={behind ? "" : undefined} style={vars}>
          <Tag text={slide.tag} />
          <FitText lines={slide.title} className="poster" fitHeight max={behind ? 420 : 260} min={104} audit="headline" />
          {slide.template === "photo" && slide.body && (
            <p className="body" data-audit="body">
              {slide.body}
            </p>
          )}
        </div>
      )}
    </Canvas>
  );
}
