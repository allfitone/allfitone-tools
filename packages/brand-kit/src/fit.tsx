/**
 * Fitting: how a piece fills its canvas without a breakpoint.
 *
 * The same piece renders to a square, a 4:5 and a 9:16 canvas, each with its own safe area,
 * so no fixed size is right everywhere. A headline grows until its widest line meets the
 * edge of its box (or it runs out of height), and a mockup is scaled whole to its slot.
 * Both wait for the fonts: measured against a fallback face, every size would be wrong.
 *
 * Headlines are set on their ink, not on their type metrics. At 400px the side bearing of a
 * letter is 20px of visible misalignment and an accent runs into the line above, so each
 * line is pulled to the margin by its own bearings and the leading opens only as far as the
 * accents and descenders of that headline need.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

/** The faces the canvases use. Loaded by name, so nothing is measured before they arrive. */
const faces = [
  '500 100px "Barlow Condensed"',
  '600 100px "Barlow Condensed"',
  '700 100px "Barlow Condensed"',
  '800 100px "Barlow Condensed"',
  '400 100px "Manrope Variable"',
  '600 100px "Manrope Variable"',
  '800 100px "Manrope Variable"',
];
const sample = "AÁÑ¿?abc012";

let fontsLoaded: Promise<void> | null = null;

function loadFonts(): Promise<void> {
  fontsLoaded ??= Promise.all(faces.map((face) => document.fonts.load(face, sample)))
    .then(() => document.fonts.ready)
    .then(() => undefined);
  return fontsLoaded;
}

export function useFontsReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void loadFonts().then(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, []);
  return ready;
}

/** Counts every fit, so the render page can tell when the layout has stopped moving. */
let fits = 0;
export function fitCount(): number {
  return fits;
}

/**
 * Resolves once fonts are in and no fit has run for a few frames. A fit can change the room
 * another one has, so one quiet frame is not enough.
 */
export function whenSettled(root: ParentNode): Promise<void> {
  return loadFonts().then(
    () =>
      new Promise<void>((resolve) => {
        let seen = -1;
        let quiet = 0;
        const settle = () => {
          quiet = fits === seen && !root.querySelector('[data-fit="pending"]') ? quiet + 1 : 0;
          seen = fits;
          if (quiet < 4) requestAnimationFrame(settle);
          else resolve();
        };
        requestAnimationFrame(settle);
      }),
  );
}

function outerHeight(element: Element): number {
  const style = getComputedStyle(element);
  return (element as HTMLElement).offsetHeight + parseFloat(style.marginTop) + parseFloat(style.marginBottom);
}

/** Re-fits when the box changes size, a frame later so the observer never loops on itself. */
function watch(box: Element, fit: () => void): () => void {
  let frame = 0;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fit);
  });
  observer.observe(box);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
  };
}

interface LineInk {
  /** All in em. `left`: gap before the first glyph's ink. `right`: gap after the last one's. */
  left: number;
  right: number;
  ascent: number;
  descent: number;
}

let measurer: CanvasRenderingContext2D | null = null;

function measureInk(lines: string[], element: HTMLElement): LineInk[] {
  measurer ??= document.createElement("canvas").getContext("2d");
  const context = measurer;
  if (!context) return lines.map(() => ({ left: 0, right: 0, ascent: 0.7, descent: 0 }));

  // Read the style at 100px so every figure below is already a hundredth of an em.
  element.style.fontSize = "100px";
  const style = getComputedStyle(element);
  const lang = element.closest("[lang]")?.getAttribute("lang") ?? undefined;
  context.font = `${style.fontWeight} 100px ${style.fontFamily}`;
  context.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
  context.fontKerning = "normal";
  const range = document.createRange();

  return lines.map((line, index) => {
    const text = style.textTransform === "uppercase" ? line.toLocaleUpperCase(lang) : line;
    const metrics = context.measureText(text);
    // The laid-out advance ends one tracking step after the last glyph; the ink does not.
    const span = element.children[index];
    let advance = metrics.width;
    if (span) {
      range.selectNodeContents(span);
      advance = range.getBoundingClientRect().width;
    }
    return {
      left: -metrics.actualBoundingBoxLeft / 100,
      right: (advance - metrics.actualBoundingBoxRight) / 100,
      ascent: metrics.actualBoundingBoxAscent / 100,
      descent: metrics.actualBoundingBoxDescent / 100,
    };
  });
}

/** Tightest leading the brand sets a headline at, and the air kept between two lines' ink. */
const tightLeading = 0.84;
const inkGap = 0.07;

interface FitTextProps {
  lines: string[];
  className?: string;
  /** Largest and smallest size the headline may take, in canvas pixels. */
  max?: number;
  min?: number;
  /** Also keep the block inside its parent's height, beside its siblings. */
  fitHeight?: boolean;
  audit?: string;
  /** For type that fills the frame on purpose: the audit does not hold it to the safe area. */
  ignoreSafeArea?: boolean;
  /** Draws a line as pieces of its own (one per word, say). It must set the same text as the line. */
  renderLine?: (line: string, index: number) => ReactNode;
}

/**
 * A headline set line by line at the largest size its parent allows. The parent gives the
 * width and, with `fitHeight`, the height left over once its other children are placed.
 */
export function FitText({ lines, className, max = 520, min = 56, fitHeight = false, audit, ignoreSafeArea = false, renderLine }: FitTextProps) {
  const ref = useRef<HTMLParagraphElement>(null);
  const fontsReady = useFontsReady();
  const key = lines.join("\n");

  useLayoutEffect(() => {
    const element = ref.current;
    const box = element?.parentElement;
    if (!element || !box || !fontsReady) return;
    let fitted = "";

    const fit = () => {
      const style = getComputedStyle(box);
      const width = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const boxHeight = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const signature = fitHeight ? `${width}x${boxHeight}` : `${width}`;
      if (signature === fitted) return;
      fitted = signature;

      const ink = measureInk(lines, element);
      const spans = [...element.children] as HTMLElement[];
      let leading = tightLeading;
      ink.forEach((line, index) => {
        const span = spans[index];
        if (span) {
          span.style.marginLeft = `${-line.left}em`;
          span.style.marginRight = `${-line.right}em`;
        }
        const next = ink[index + 1];
        if (next) leading = Math.max(leading, line.descent + next.ascent + inkGap);
      });
      element.style.lineHeight = leading.toFixed(3);

      let height = Number.POSITIVE_INFINITY;
      if (fitHeight) {
        const siblings = [...box.children].filter((child) => child !== element);
        const gaps = (parseFloat(style.rowGap) || 0) * siblings.length;
        height = boxHeight - siblings.reduce((sum, sibling) => sum + outerHeight(sibling), 0) - gaps;
      }

      let low = min;
      let high = max;
      for (let step = 0; step < 14; step += 1) {
        const size = (low + high) / 2;
        element.style.fontSize = `${size}px`;
        if (element.offsetWidth <= width + 0.5 && element.offsetHeight <= height + 0.5) low = size;
        else high = size;
      }
      element.style.fontSize = `${Math.floor(low)}px`;
      element.dataset.fit = "done";
      fits += 1;
    };

    fit();
    return watch(box, fit);
  }, [fontsReady, key, max, min, fitHeight]);

  return (
    <p ref={ref} className={className} data-fit="pending" data-audit={audit} data-audit-safe={ignoreSafeArea ? "off" : undefined}>
      {lines.map((line, index) => (
        <span key={index} className="poster-line" data-part="line">
          {renderLine ? renderLine(line, index) : line}
        </span>
      ))}
    </p>
  );
}

interface FitBoxProps {
  children: ReactNode;
  className?: string;
  /** Degrees the object leans; its rotated bounds are what must fit. */
  rotate?: number;
  /**
   * `contain` keeps the whole object inside the slot. `bleed` sizes it to a share of the
   * slot's width and lets it run off the bottom of the canvas.
   */
  mode?: "contain" | "bleed";
  /** For `bleed`: the share of the slot's width the object takes. */
  share?: number;
  /** Largest scale allowed. */
  max?: number;
  audit?: string;
}

/** Scales one object whole to the slot around it, keeping its proportions. */
export function FitBox({ children, className, rotate = 0, mode = "contain", share = 0.8, max = 4, audit }: FitBoxProps) {
  const slotRef = useRef<HTMLDivElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const fontsReady = useFontsReady();

  useLayoutEffect(() => {
    const slot = slotRef.current;
    const holder = holderRef.current;
    const inner = innerRef.current;
    if (!slot || !holder || !inner || !fontsReady) return;
    let fitted = "";

    const fit = () => {
      const signature = `${slot.clientWidth}x${slot.clientHeight}`;
      if (signature === fitted) return;
      fitted = signature;

      inner.style.zoom = "1";
      const width = inner.offsetWidth;
      const height = inner.offsetHeight;
      const angle = (Math.abs(rotate) * Math.PI) / 180;
      const boundsWidth = width * Math.cos(angle) + height * Math.sin(angle);
      const boundsHeight = height * Math.cos(angle) + width * Math.sin(angle);
      const wanted =
        mode === "bleed"
          ? (slot.clientWidth * share) / boundsWidth
          : Math.min(slot.clientWidth / boundsWidth, slot.clientHeight / boundsHeight);
      // Text re-wraps by a pixel or two once zoomed; a hair of slack keeps the object inside.
      const scale = Math.floor(Math.min(wanted * 0.994, max) * 1000) / 1000;

      inner.style.zoom = String(scale);
      // Zoomed, the object can lay out a pixel taller than it measured, so it is measured again.
      const zoomedWidth = inner.offsetWidth;
      const zoomedHeight = inner.offsetHeight;
      // The holder takes the rotated bounds, so the slot aligns what is seen, not the unrotated box.
      holder.style.width = `${(zoomedWidth * Math.cos(angle) + zoomedHeight * Math.sin(angle)) * scale}px`;
      holder.style.height = `${(zoomedHeight * Math.cos(angle) + zoomedWidth * Math.sin(angle)) * scale}px`;
      inner.dataset.fit = "done";
      fits += 1;
    };

    fit();
    return watch(slot, fit);
  }, [fontsReady, rotate, mode, share, max]);

  return (
    <div ref={slotRef} className={className} data-mode={mode}>
      <div ref={holderRef} className="fit-holder" data-part="object">
        <div
          ref={innerRef}
          className="fit-box"
          data-fit="pending"
          data-audit={audit}
          data-bleed={mode === "bleed" ? "bottom" : undefined}
          style={{ rotate: `${rotate}deg` }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
