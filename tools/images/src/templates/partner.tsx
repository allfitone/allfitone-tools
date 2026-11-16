/**
 * The asset templates. `partner` sets the brand's lockup and another company's logo side by
 * side, the brand first; `asset` sets that logo alone in the middle of the canvas. Neither
 * says anything else unless the author writes a line to go under.
 *
 * The logo is an asset of the studio folder and is shown as its owner drew it: never redrawn,
 * recoloured or cut. Two things about a file are not the logo, though, and are worked out
 * here. The empty margin around it is left out, the lockup's own included, so both marks are
 * centred, sized and spaced on what is seen of them. And a wide wordmark and a square emblem
 * of one height do not weigh the same, so two logos are sized by their proportions until
 * neither outweighs the other, with a cross between them.
 *
 * The asset's owner may ask two things of the layout, in the notes beside the file (`asset.ts`):
 * clear space, which becomes the least distance to anything else on the slide, and that it be
 * treated as a badge. A badge marks a membership, not a joint work: nothing joins it to the
 * lockup, and it is weighed like any logo and then held to the lockup's area, so the two look
 * the same size and the badge is never the larger. A slide may overrule both, with `joint` and
 * `lockup`: that is the author answering to the asset's owner, not the engine.
 *
 * `white` is the one ground here that is not a tone of the brand: the canvas is set as chalk,
 * for its inks, and painted over in the design system's white. It carries no light, and
 * neither does chalk under the lockup, whose cyan would sink into a cyan light.
 *
 * On ink the two marks would hang in a flat black, so the ground carries the brand's light:
 * one glow low behind the lockup and a fainter one across, painted with grain so that so
 * dark a ramp does not break into steps.
 *
 * A file can also be the wrong one for the slide, which no layout fixes: a logo drawn for a
 * light ground set on ink, or a picture too small for the size it is shown at. Both are
 * reported by the audit instead of exported.
 */

import { BrandLockup } from "@allfitone-tools/brand-kit/brand.ts";
import { FitText } from "@allfitone-tools/brand-kit/fit.tsx";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

import type { Format } from "../formats.ts";
import { parseAssetNotes } from "../photos/asset.ts";
import type { AssetNotes } from "../photos/asset.ts";
import type { Box } from "../photos/frame.ts";
import type { Rgb } from "../photos/grade.ts";
import type { AssetSlide, Lang, PartnerSlide } from "../post.ts";
import { Canvas, Tag } from "./frame.tsx";
import { grain, readColour, readErrors, thumbnail } from "./photo.tsx";

/**
 * The row: the tallest a mark may stand, as a share of the safe area's height, and the air
 * between two pieces and the cross's size, as shares of the shorter mark's height; `rule` is
 * the thickness, in canvas pixels, of the line that may stand in the cross's place, and `apart`
 * the air on each side of it: a line has no width of its own to hold the marks off. Two logos
 * are weighed by their proportions: a logo's width goes with its ratio to the power `balance`.
 * At 0.5 every logo would cover the same area, which leaves a wide one the lighter.
 */
const pair = { height: 0.18, air: 0.34, cross: 0.4, rule: 2, apart: 0.8, balance: 0.57 };
/** An asset alone: the shares of the safe area's width and height it may take. */
const alone = { width: 0.84, height: 0.3 };
/** Stacked, the brand over the asset: the share of the safe area's width the wider mark may take. */
const stack = { width: 0.64 };
/**
 * The light on an ink ground: ellipses of the brand's cyan, each placed and sized in shares of the
 * canvas's width about the middle of the safe area, and leaning the way the mark leans (`turn`, in
 * degrees). `grain` is in levels of 255.
 */
const light = {
  glows: [
    { x: 0.16, y: 0.3, width: 1.05, height: 0.3, turn: -24, strength: 0.3 },
    { x: 0.9, y: -0.34, width: 0.8, height: 0.24, turn: -24, strength: 0.12 },
  ],
  grain: 1.6,
};

/** How a file is read: the width it is sampled at, and the least alpha that counts as drawn. */
const sample = { width: 512, drawn: 12 };
/** A logo is lost when this share of it stands under this contrast against the ground. */
const lost = { contrast: 1.6, share: 0.25 };
/** How far past its own pixels a picture may be shown before it goes soft. */
const stretch = 1.1;

type Loaded =
  | { state: "loading" }
  | { state: "missing"; errors: string[] }
  | { state: "ready"; image: HTMLImageElement; vector: boolean; pixels: ImageData; ink: Box; notes: AssetNotes };

/** The box that holds everything drawn in a file, in fractions of it. Nothing when the file is empty. */
function inkBox(pixels: ImageData): Box | null {
  let left = pixels.width;
  let top = pixels.height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < pixels.height; y += 1) {
    for (let x = 0; x < pixels.width; x += 1) {
      if ((pixels.data[(y * pixels.width + x) * 4 + 3] ?? 0) <= sample.drawn) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return null;
  return { x: left / pixels.width, y: top / pixels.height, width: (right - left + 1) / pixels.width, height: (bottom - top + 1) / pixels.height };
}

function luminance([red, green, blue]: Rgb): number {
  const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

/** The share of what a file draws that all but disappears on a ground of this colour. */
function lostShare(pixels: ImageData, ground: Rgb): number {
  const under = luminance(ground);
  let drawn = 0;
  let faint = 0;
  for (let index = 0; index < pixels.data.length; index += 4) {
    const alpha = (pixels.data[index + 3] ?? 0) / 255;
    if (alpha * 255 <= sample.drawn) continue;
    // What is seen is the pixel over the ground, so a half-clear edge counts for half.
    const over = (channel: 0 | 1 | 2) => ((pixels.data[index + channel] ?? 0) / 255) * alpha + ground[channel] * (1 - alpha);
    const seen = luminance([over(0), over(1), over(2)]);
    const contrast = (Math.max(seen, under) + 0.05) / (Math.min(seen, under) + 0.05);
    drawn += alpha;
    if (contrast < lost.contrast) faint += alpha;
  }
  return drawn === 0 ? 0 : faint / drawn;
}

function useAsset(name: string): Loaded {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });

  useEffect(() => {
    let live = true;
    let held = "";
    const load = async (): Promise<Loaded> => {
      const src = `/studio/assets/${encodeURIComponent(name)}`;
      const noted = await fetch(`${src}.json`);
      const body: unknown = await noted.json().catch(() => null);
      if (!noted.ok) return { state: "missing", errors: readErrors(body, `the asset "${name}" could not be read`) };
      const { notes, errors } = parseAssetNotes(typeof body === "object" && body !== null && "notes" in body ? body.notes : null);
      if (!notes) return { state: "missing", errors };
      const response = await fetch(src);
      if (!response.ok) return { state: "missing", errors: readErrors(await response.json().catch(() => null), `the asset "${name}" could not be read`) };
      const blob = await response.blob();
      held = URL.createObjectURL(blob);
      const image = new Image();
      image.src = held;
      await image.decode();
      const pixels = image.naturalWidth > 0 && image.naturalHeight > 0 ? thumbnail(image, sample.width) : null;
      const ink = pixels ? inkBox(pixels) : null;
      if (!pixels || !ink) return { state: "missing", errors: [`the asset "${name}" draws nothing, or has no size of its own`] };
      return { state: "ready", image, vector: blob.type === "image/svg+xml", pixels, ink, notes };
    };
    setLoaded({ state: "loading" });
    load()
      .catch((): Loaded => ({ state: "missing", errors: [`the asset "${name}" could not be decoded`] }))
      .then((result) => {
        if (live) setLoaded(result);
      });
    return () => {
      live = false;
      if (held) URL.revokeObjectURL(held);
    };
  }, [name]);

  return loaded;
}

/** The ink ground with the brand's light in it, painted once per canvas. */
function GroundLight({ format }: { format: Format }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const style = getComputedStyle(canvas);
    const ground = readColour(style, "--tone-ground");
    const cyan = readColour(style, "--afo-color-brand-primary");
    const middle = (format.safe.top + format.height - format.safe.bottom) / 2;
    const pixels = context.createImageData(format.width, format.height);
    for (let y = 0; y < format.height; y += 1) {
      for (let x = 0; x < format.width; x += 1) {
        let lit = 0;
        for (const glow of light.glows) {
          const turn = (glow.turn * Math.PI) / 180;
          const right = x - glow.x * format.width;
          const below = y - middle - glow.y * format.width;
          const across = (right * Math.cos(turn) + below * Math.sin(turn)) / (glow.width * format.width);
          const down = (below * Math.cos(turn) - right * Math.sin(turn)) / (glow.height * format.width);
          lit += glow.strength * Math.exp(-2.6 * (across * across + down * down));
        }
        const speck = grain(x, y) * light.grain;
        const index = (y * format.width + x) * 4;
        // Light is added to the ground in fractions of a level; the grain goes on before the rounding.
        for (const channel of [0, 1, 2] as const) pixels.data[index + channel] = Math.round((ground[channel] + (cyan[channel] - ground[channel]) * Math.min(lit, 1)) * 255 + speck);
        pixels.data[index + 3] = 255;
      }
    }
    context.putImageData(pixels, 0, 0);
  }, [format]);

  return <canvas ref={ref} className="partner-light" width={format.width} height={format.height} />;
}

export function Partner({ slide, format, lang }: { slide: PartnerSlide | AssetSlide; format: Format; lang: Lang }) {
  const asset = useAsset(slide.asset);
  const paired = slide.template === "partner";
  const white = slide.tone === "white";
  const tone = slide.tone === "white" ? "chalk" : slide.tone;
  const lit = slide.tone === "void" || (slide.tone === "chalk" && !paired);
  const rootRef = useRef<HTMLDivElement>(null);
  const brandRef = useRef<HTMLDivElement>(null);
  const [brandInk, setBrandInk] = useState<Box | null>(null);
  const [viewRatio, setViewRatio] = useState<number | null>(null);
  const [faint, setFaint] = useState<number | null>(null);
  const ready = asset.state === "ready" ? asset : null;

  // The lockup is the kit's to draw, so what it draws, and how much of its own box that takes, is read from it.
  useLayoutEffect(() => {
    const svg = brandRef.current?.querySelector("svg");
    const view = svg?.viewBox.baseVal;
    const drawn = svg?.getBBox();
    if (!view || !drawn || view.width <= 0 || view.height <= 0 || drawn.width <= 0 || drawn.height <= 0) return;
    setBrandInk({ x: (drawn.x - view.x) / view.width, y: (drawn.y - view.y) / view.height, width: drawn.width / view.width, height: drawn.height / view.height });
    setViewRatio(view.width / view.height);
  }, []);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (root && ready) setFaint(lostShare(ready.pixels, readColour(getComputedStyle(root), white ? "--afo-color-neutral-white" : "--tone-ground")));
  }, [ready, slide.tone]);

  const room = {
    width: (format.width - format.safe.left - format.safe.right) * (paired ? 1 : alone.width),
    height: (format.height - format.safe.top - format.safe.bottom) * (paired ? pair.height : alone.height),
  };
  const weigh = (ratio: number) => ({ width: ratio ** pair.balance, height: ratio ** (pair.balance - 1) });
  const brandRatio = brandInk && viewRatio ? (brandInk.width * viewRatio) / brandInk.height : null;
  const assetRatio = ready ? (ready.ink.width * ready.image.naturalWidth) / (ready.ink.height * ready.image.naturalHeight) : null;
  const badge = ready?.notes.badge ?? false;
  const joint = !paired ? "none" : (slide.joint ?? (badge ? "none" : "cross"));
  const stacked = paired && slide.layout === "stack";
  const small = paired ? (slide.lockup ?? 1) : 1;
  const ours = paired && brandRatio ? weigh(brandRatio) : null;
  const theirs = assetRatio ? weigh(assetRatio) : null;
  // A badge that would still cover more than the lockup is brought down to the lockup's area.
  const held = badge && ours && theirs ? Math.min(1, Math.sqrt((ours.width * ours.height) / (theirs.width * theirs.height))) : 1;
  // The author's own reduction of the lockup comes after: the badge is not brought down with it.
  const weights = !theirs ? null : !paired ? [theirs] : ours ? [{ width: ours.width * small, height: ours.height * small }, { width: theirs.width * held, height: theirs.height * held }] : null;
  // Everything in the row is a share of one scale: the marks, the air between them, which is never
  // less than the clear space the asset's owner asks for, and the cross two logos are joined by.
  const short = weights ? Math.min(...weights.map((weight) => weight.height)) : 1;
  const air = Math.max((joint === "rule" ? pair.apart : pair.air) * short, (ready?.notes.clear ?? 0) * (weights?.at(-1)?.height ?? 0));
  const cross = joint === "cross" ? pair.cross * short : 0;
  const gaps = !paired ? 0 : joint === "none" ? 1 : 2;
  // A rule is as thick on every canvas, so it is taken off the row's room, not weighed.
  const line = joint === "rule" && !stacked ? pair.rule : 0;
  const across = weights ? weights.reduce((sum, weight) => sum + weight.width, 0) + air * gaps + cross : 1;
  // One scale for all of it, the largest at which no mark outgrows its height and the row fits the
  // safe width or, stacked, the wider mark fits its share of it.
  const reach = stacked && weights ? Math.max(...weights.map((weight) => weight.width)) / stack.width : across;
  // A picture made of pixels also holds the scale to what it can show without going soft: a
  // small file gives a small logo, and the lockup beside it comes down with it.
  const sharp = ready && !ready.vector && weights ? (ready.image.naturalWidth * ready.ink.width * stretch) / (weights.at(-1)?.width ?? 1) : Infinity;
  const fitted = weights ? Math.min(sharp, (room.width - line) / reach, ...weights.map((weight) => room.height / weight.height)) : 0;
  // The author may ask for more air around the pair than the engine leaves.
  const scale = fitted * (paired ? (slide.size ?? 1) : 1);
  const sizes = (weights ?? []).map((weight) => ({ width: weight.width * scale, height: weight.height * scale }));
  const brand = paired ? sizes[0] : undefined;
  const logo = sizes.at(-1);
  // Each picture is laid so that what it draws fills its box, and its empty margin falls outside.
  const lay = (box: { width: number; height: number }, ink: Box) => {
    const whole = { width: box.width / ink.width, height: box.height / ink.height };
    return { ...whole, translate: `${-ink.x * whole.width}px ${-ink.y * whole.height}px` };
  };
  const whole = ready && logo ? lay(logo, ready.ink) : null;

  const errors = asset.state === "missing" ? [...asset.errors] : [];
  if (faint !== null && faint > lost.share) {
    errors.push(
      `${Math.round(faint * 100)}% of "${slide.asset}" all but disappears on the ${slide.tone} ground; use the version of the logo drawn for a ${slide.tone === "void" ? "dark" : "light"} ground, or set the slide on another tone`,
    );
  }
  // The owner's clear space, in canvas pixels: the rows of the slide stand at least this far from the asset.
  const clear = { "--partner-clear": `${Math.round((ready?.notes.clear ?? 0) * (logo?.height ?? 0))}px` } as CSSProperties;
  const pending = asset.state === "loading" || (ready !== null && (logo === undefined || faint === null));

  return (
    <Canvas format={format} tone={tone} lang={lang} template={slide.template} backdrop={white ? <div className="partner-white" /> : lit ? <GroundLight format={format} /> : undefined}>
      <div ref={rootRef} className="partner" style={clear} data-fit={pending ? "pending" : undefined} data-asset-error={errors.length > 0 ? errors.join("; ") : undefined}>
        <Tag text={slide.tag} />
        <div className="partner-pair" data-layout={stacked ? "stack" : "row"} style={{ gap: air * scale }}>
          {paired && (
            <div ref={brandRef} className="partner-brand" data-audit="brand" style={brand}>
              <BrandLockup surface={slide.tone === "void" ? "dark" : "light"} title="Allfit One" style={brand && brandInk ? lay(brand, brandInk) : undefined} />
            </div>
          )}
          {joint === "rule" && weights && (
            <div
              className="partner-rule"
              style={
                stacked
                  ? { width: Math.min(...weights.map((weight) => weight.width)) * scale, height: pair.rule }
                  : { width: pair.rule, height: Math.max(...weights.map((weight) => weight.height)) * scale }
              }
            />
          )}
          {joint === "cross" && (
            <svg className="partner-cross" viewBox="0 0 40 40" aria-hidden="true" style={{ width: cross * scale, height: cross * scale }}>
              <path d="M6 6 34 34M34 6 6 34" />
            </svg>
          )}
          {ready && logo && whole && (
            <div className="partner-logo" data-audit={paired ? "the partner's logo" : "the asset"} style={logo}>
              <div className="partner-crop">
                <img src={ready.image.src} alt="" style={whole} />
              </div>
            </div>
          )}
        </div>
        {slide.title && <FitText lines={slide.title} className="partner-line" max={64} min={40} audit="headline" />}
      </div>
    </Canvas>
  );
}
