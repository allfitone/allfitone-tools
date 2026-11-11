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

import { FitBox, FitText } from "@allfitone-tools/brand-kit/fit.tsx";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

import type { Format } from "../formats.ts";
import { frameAbove, frameBehind, framePhoto, parsePhotoNotes } from "../photos/frame.ts";
import type { Box, PhotoFrame, PhotoNotes } from "../photos/frame.ts";
import { gradeCurves, measureLevels } from "../photos/grade.ts";
import type { GradeCurves, Levels, Luminance, Rgb } from "../photos/grade.ts";
import type { Lang, PhotoBehindSlide, PhotoProductSlide, PhotoSlide } from "../post.ts";
import { Canvas, SignOff, Tag } from "./frame.tsx";
import { Mockup, leanOf, shapeOf } from "./mockup.tsx";

type Loaded =
  | { state: "loading" }
  | { state: "missing"; errors: string[] }
  | { state: "ready"; image: HTMLImageElement; matte: Matte | null; notes: PhotoNotes; levels: Levels };

/** A photograph's matte: the picture itself, a thumbnail of its alpha, and where the subject begins. */
interface Matte {
  image: HTMLImageElement;
  alpha: ImageData;
  top: number;
}

function readErrors(body: unknown, fallback: string): string[] {
  if (typeof body === "object" && body !== null && "errors" in body && Array.isArray(body.errors)) {
    return body.errors.filter((error): error is string => typeof error === "string");
  }
  return [fallback];
}

/** Draws an image small and hands back its pixels: enough to read where its light or its matte is. */
function thumbnail(image: HTMLImageElement, width: number): ImageData | null {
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

function usePhoto(name: string, wantsMatte: boolean): Loaded {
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
      const cut = wantsMatte ? await loadImage(`${src}.matte.png`, held) : null;
      if (Array.isArray(cut)) return { state: "missing", errors: cut };
      const alpha = cut ? thumbnail(cut, 180) : null;
      const matte = cut && alpha ? { image: cut, alpha, top: subjectTop(alpha, notes.focus) } : null;
      return { state: "ready", image, matte, notes, levels: measureLevels(readLuminance(image), notes.focus) };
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
  }, [name, wantsMatte]);

  return loaded;
}

/** Resolves whatever colour a custom property holds to its red, green and blue, from 0 to 1. */
function readColour(style: CSSStyleDeclaration, property: string): Rgb {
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

/** The most of one line, and of the whole headline, that may be behind the subject and still read. */
const hidden = { line: 0.35, headline: 0.2 };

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

/** Refuses a headline set behind its subject when too much of it is hidden to be read. */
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

export function Photo({ slide, format, lang }: { slide: PhotoSlide | PhotoBehindSlide | PhotoProductSlide; format: Format; lang: Lang }) {
  const behind = slide.template === "photo-behind";
  const product = slide.template === "photo-product";
  const graded = slide.grade !== "natural";
  const photo = usePhoto(slide.photo, behind);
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
    behind ? frameBehind(photo, focus, format, ready?.matte?.top) : product ? frameAbove(photo, focus, format) : framePhoto(photo, focus, format);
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
  const placed: CSSProperties = { width, height, translate: `${x}px ${y}px`, filter: graded ? `url(#${filterId})` : undefined };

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
          <img src={ready.image.src} alt="" style={placed} />
          <div className={product ? "photo-ground" : "photo-scrim"} data-for="copy" />
          {side === "floor" && <div className="photo-scrim" data-for="brand" />}
          <div className="photo-focus" data-audit="the photograph's focus" data-audit-group={behind ? "focus" : undefined} style={frame.focus} />
        </>
      )}
    </div>
  );

  const overlay = shown && ready.matte && (
    <div className="photo-cutout">
      <canvas ref={cutoutRef} style={placed} />
    </div>
  );

  return (
    <Canvas format={format} tone="void" lang={lang} template={slide.template} backdrop={backdrop} overlay={overlay}>
      <SignOff tone="void" />
      {shown && slide.template === "photo-product" && (
        <Stage slide={slide} format={format} lang={lang} room={Math.max(0, reach - format.safe.bottom)} style={vars} />
      )}
      {shown && slide.template !== "photo-product" && (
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
