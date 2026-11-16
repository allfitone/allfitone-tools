/**
 * `product-callout`: the product with the one piece of its screen that matters pulled out of it.
 *
 * The headline can set one of its lines giant, across the whole width, and the rest small:
 * the emphasis is size, not colour. Under it the product stands and runs off the canvas, and
 * its `focus` piece (the part every mockup marks as the thing it is there to show) is drawn
 * again, larger, on a plate over the place it came from. Beside a phone, a hand-drawn arrow
 * runs from the end of the headline to the plate. The tag sits beside the sign-off, and the
 * ground ends in a second one, torn like paper, that the product stands across.
 *
 * Nothing here knows a mockup by name. The piece is found by its `data-part`, measured, and
 * a second drawing of the same mockup is shown through a window cut to that piece, so a
 * redrawn mockup needs no change here. When the piece lies too low to be shown over its own
 * place, a screen that can travel is scrolled up to it, and an object that cannot is set smaller.
 * A phone's screen is a capture of the app: its piece is a box over that picture.
 */

import { FitBox, FitText } from "@allfitone-tools/brand-kit/fit.tsx";
import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties } from "react";

import type { Format } from "../formats.ts";
import type { Lang, ProductCalloutSlide } from "../post.ts";
import { Canvas, SignOff, Tag } from "./frame.tsx";
import { PenFilter, arrowPaths, chance } from "./hand.tsx";
import { Mockup, leanOf, shapeOf } from "./mockup.tsx";
import type { Shape } from "./mockup.tsx";

/** The largest and smallest size of the giant line, of the lines beside it, and of a headline with no giant line. */
const type = { giant: [340, 120], small: [112, 56], even: [190, 72] } as const;

/**
 * The plate: how much larger than in the product the piece is drawn, and at least; the share
 * of the safe width it takes at its narrowest and widest, and of the safe height at its
 * shortest, so a wide strip of small type is still read; the share of a piece its contents
 * must fill for the whole piece to be shown; how far it steps aside from a phone,
 * as a share of its own width; its padding as a share of its shorter side; its edge; and the
 * room kept over it for the arrow's head.
 */
const plate = { pull: 1.3, least: 1.12, narrow: 0.44, wide: 0.58, tall: 0.07, sparse: 0.6, aside: 0.2, pad: 0.1, edge: 8, over: 64 };

/** The share of its slot's width each shape takes. */
const share: Record<Shape, number> = { phone: 1, panel: 1, card: 0.52 };

/**
 * The torn ground: how high it stands at the left and at the right, as shares of the canvas's
 * height, and how its edge is torn: the least and most width of a tooth, how far a tooth
 * strays, how far the whole edge wanders, how often and how deep the tear takes a bite, and
 * how far the paper's thinner fringe stands over the edge, at least and at most.
 */
const floor = { low: 0.12, high: 0.19, step: [3, 10], stray: 2.6, wander: 8, bite: [0.94, 15], fringe: [1.5, 8] } as const;

/** The second ground's torn edge: the sheet and, over it, the thinner fringe a tear leaves. The same on every render. */
function Torn({ format }: { format: Format }) {
  const { width, height } = format;
  const sheet: string[] = [];
  const fringe: string[] = [];
  for (let x = 0, index = 0; x < width + floor.step[1]; index += 1) {
    const line = height * (1 - (floor.low + (floor.high - floor.low) * (x / width)));
    const wander = Math.sin(x / 53) * floor.wander * 0.5 + Math.sin(x / 167 + 1.3) * floor.wander;
    const bite = chance(index, 3, 51) > floor.bite[0] ? (chance(index, 4, 51) - 0.35) * floor.bite[1] : 0;
    const y = line + wander + bite + (chance(index, 2, 51) - 0.5) * 2 * floor.stray;
    const lift = floor.fringe[0] + chance(index, 5, 51) ** 2 * (floor.fringe[1] - floor.fringe[0]);
    sheet.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    fringe.push(`${x.toFixed(1)},${(y - lift).toFixed(1)}`);
    x += floor.step[0] + chance(index, 1, 51) ** 2 * (floor.step[1] - floor.step[0]);
  }
  const closed = (points: string[]) => `0,${height} ${points.join(" ")} ${width},${height}`;
  return (
    <svg className="callout-floor" viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
      <polygon className="callout-fringe" points={closed(fringe)} />
      <polygon points={closed(sheet)} />
    </svg>
  );
}

/** A headline with one line set giant across the width and the others small, or all of it at one size. */
function Headline({ lines, giant }: { lines: string[]; giant: string | undefined }) {
  const at = giant === undefined ? -1 : lines.indexOf(giant);
  const runs =
    giant === undefined || at < 0
      ? [{ lines, size: "even" as const }]
      : [
          { lines: lines.slice(0, at), size: "small" as const },
          { lines: [giant], size: "giant" as const },
          { lines: lines.slice(at + 1), size: "small" as const },
        ].filter((run) => run.lines.length > 0);
  return (
    <div className="callout-headline">
      {runs.map((run) => (
        <div key={run.lines.join("\n")} className="callout-run" data-size={run.size}>
          <FitText lines={run.lines} className="poster" max={type[run.size][0]} min={type[run.size][1]} audit="headline" />
        </div>
      ))}
    </div>
  );
}

/** Where the plate stands, in the safe area's own pixels, and what its window shows. */
interface Placed {
  left: number;
  top: number;
  width: number;
  height: number;
  pad: number;
  /** How much larger than drawn the piece is shown, its corner as drawn, and where it lies in its mockup. */
  scale: number;
  radius: number;
  x: number;
  y: number;
  /** Whether the window reaches the plate's edge, showing the picture the piece was cut from. */
  picture: boolean;
  /** Room round what is shown, in the piece's own colour, and the colour the plate itself takes. */
  room: number;
  fill: string | null;
  under: string | null;
  shaft: string | null;
  head: string | null;
}

/** The piece as its mockup draws it: where it lies in the mockup, its size and its corner. */
interface Piece {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  /** Whether this is the piece to its edges, or only what it says. */
  whole: boolean;
  /** Whether the piece is a box over a picture: the plate is then cut from the picture to its own edge. */
  picture: boolean;
  /** Room kept round what a piece says when the piece itself is not shown, in its own colour. */
  room: number;
  fill: string | null;
  /** The colour a piece with no ground of its own is seen on. The plate takes it. */
  under: string | null;
}

/** Colours laid one over the other, as the one colour they make: red, green, blue and alpha, from 0 to 255. */
function painted(colours: string[]): [number, number, number, number] {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return [0, 0, 0, 0];
  for (const colour of colours) {
    // A colour the canvas cannot read leaves the clear one in place, and paints nothing.
    context.fillStyle = "rgba(0, 0, 0, 0)";
    context.fillStyle = colour;
    context.fillRect(0, 0, 1, 1);
  }
  const [red = 0, green = 0, blue = 0, alpha = 0] = context.getImageData(0, 0, 1, 1).data;
  return [red, green, blue, alpha];
}

/** The colour a piece with no ground of its own is seen on: its ancestors' grounds, laid one over the other. */
function groundUnder(piece: HTMLElement, root: HTMLElement): string | null {
  const grounds: string[] = [];
  for (let node = piece.parentElement; node && node !== root.parentElement; node = node.parentElement) grounds.unshift(getComputedStyle(node).backgroundColor);
  const [red, green, blue, alpha] = painted(grounds);
  return alpha === 255 ? `rgb(${red} ${green} ${blue})` : null;
}

function contentsOf(piece: HTMLElement): DOMRect {
  const range = document.createRange();
  range.selectNodeContents(piece);
  return range.getBoundingClientRect();
}

/** Where an element lies on the page as laid out, before any transform. */
function laidOut(element: HTMLElement): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (let node: HTMLElement | null = element; node; node = node.offsetParent instanceof HTMLElement ? node.offsetParent : null) {
    x += node.offsetLeft;
    y += node.offsetTop;
  }
  return { x, y };
}

/** Where a piece lies inside one of its ancestors, in the mockup's own pixels, whatever it is scaled or turned by. */
function offsetWithin(piece: HTMLElement, root: HTMLElement): { x: number; y: number } {
  const inner = laidOut(piece);
  const outer = laidOut(root);
  return { x: inner.x - outer.x, y: inner.y - outer.y };
}

/**
 * Reads the piece off the second drawing, while that still lies unscaled and unturned.
 * A box over a picture (a capture of the app) is that part of the picture, and the plate is
 * cut from the picture to its own edge. A piece with a ground of its own is shown whole. One with none (a note, a figure) is what
 * it says and nothing of the cell it sits in; and a strip that is mostly empty is cut to
 * what it says, with the room the strip itself leaves beside it.
 */
function pieceOf(piece: HTMLElement, root: HTMLElement): Piece {
  const style = getComputedStyle(piece);
  const frame = root.getBoundingClientRect();
  // A preview shows the canvas smaller than it is: what is read off the screen is taken back to the canvas's own pixels.
  const ratio = frame.width / root.offsetWidth || 1;
  if (!piece.hasChildNodes()) {
    const box = piece.getBoundingClientRect();
    return { x: (box.left - frame.left) / ratio, y: (box.top - frame.top) / ratio, width: box.width / ratio, height: box.height / ratio, radius: 0, whole: true, picture: true, room: 0, fill: null, under: null };
  }
  const contents = contentsOf(piece);
  const said = { x: (contents.left - frame.left) / ratio, y: (contents.top - frame.top) / ratio, width: contents.width / ratio, height: contents.height / ratio };
  if (painted([style.backgroundColor])[3] === 0) return { ...said, radius: 0, whole: false, picture: false, room: 0, fill: null, under: groundUnder(piece, root) };
  if (said.width < piece.offsetWidth * plate.sparse) {
    const room = parseFloat(style.paddingLeft) || 0;
    return { ...said, radius: room / 2, whole: false, picture: false, room, fill: style.backgroundColor, under: null };
  }
  return { ...offsetWithin(piece, root), width: piece.offsetWidth, height: piece.offsetHeight, radius: parseFloat(style.borderTopLeftRadius) || 0, whole: true, picture: false, room: 0, fill: null, under: null };
}

const round = (value: number) => Math.round(value * 10) / 10;

export function ProductCallout({ slide, format, lang }: { slide: ProductCalloutSlide; format: Format; lang: Lang }) {
  const shape = shapeOf(slide.mockup);
  const split = shape === "phone";
  // Twice the lean the phone has beside a headline: here it is the piece's stage, not a column of the layout.
  const lean = leanOf(slide.mockup) * 2;
  const pen = `${useId().replace(/[^A-Za-z0-9_-]/g, "")}-pen`;

  const stageRef = useRef<HTMLDivElement>(null);
  const cloneRef = useRef<HTMLDivElement>(null);
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [largest, setLargest] = useState(4);
  const [settled, setSettled] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let frame = 0;
    let frames = 0;
    let last = "";
    let quiet = 0;
    let cap = 4;
    let shift = 0;
    let piece: Piece | null = null;
    setPlaced(null);
    setLargest(4);
    setSettled(false);
    setProblem(null);

    /** One look at the page: a placement, or nothing while it is still moving or was just adjusted. */
    const measure = (): Placed | null => {
      const stage = stageRef.current;
      const clone = cloneRef.current;
      const safe = stage?.closest<HTMLElement>(".canvas-safe");
      const object = stage?.querySelector<HTMLElement>(".fit-box");
      const holder = stage?.querySelector<HTMLElement>(".fit-holder");
      if (!stage || !clone || !safe || !object || !holder || object.dataset.fit !== "done") return null;
      const headline = [...safe.querySelectorAll<HTMLElement>(".callout-headline .poster")];
      if (headline.some((run) => run.dataset.fit !== "done")) return null;
      const focus = object.querySelector<HTMLElement>('[data-part="focus"]');
      const again = clone.querySelector<HTMLElement>('[data-part="focus"]');
      if (!focus || !again) {
        setProblem("this mockup marks no piece as its focus, so there is nothing to pull out of it");
        return null;
      }

      if (!piece) {
        if (clone.style.transform) return null;
        piece = pieceOf(again, clone);
      }
      const drawn = piece;
      if (drawn.width === 0 || drawn.height === 0) return null;

      const origin = safe.getBoundingClientRect();
      // A preview shows the canvas smaller than it is: every place read off the screen is taken back to the canvas's own pixels.
      const ratio = origin.width / safe.offsetWidth || 1;
      const across = (value: number) => (value - origin.left) / ratio;
      const down = (value: number) => (value - origin.top) / ratio;
      const width = safe.clientWidth;
      const height = safe.clientHeight;
      const zoom = parseFloat(object.style.zoom) || 1;
      const seen = drawn.whole ? focus.getBoundingClientRect() : contentsOf(focus);
      const centre = { x: across((seen.left + seen.right) / 2), y: down((seen.top + seen.bottom) / 2) };
      const shown = { width: drawn.width + drawn.room * 2, height: drawn.height + drawn.room * 2 };

      const wanted = Math.min(Math.max(zoom * plate.pull, (plate.narrow * width) / shown.width), (plate.wide * width) / shown.width);
      const scale = Math.min(Math.max(wanted, zoom * plate.least, (plate.tall * height) / shown.height), (0.9 * width) / shown.width);
      const inner = { width: shown.width * scale, height: shown.height * scale };
      const pad = Math.round(Math.min(28, Math.max(10, Math.min(inner.width, inner.height) * plate.pad)));
      const outer = { width: inner.width + (pad + plate.edge) * 2, height: inner.height + (pad + plate.edge) * 2 };
      const turn = (Math.abs(lean) * Math.PI) / 180;
      const bounds = { width: outer.width * Math.cos(turn) + outer.height * Math.sin(turn), height: outer.height * Math.cos(turn) + outer.width * Math.sin(turn) };

      const stageTop = down(stage.getBoundingClientRect().top);
      const lowest = height - bounds.height / 2 - 2;
      const highest = Math.min(lowest, stageTop + (split ? plate.over : 12) + bounds.height / 2);
      const x = Math.min(width - bounds.width / 2 - 2, Math.max(bounds.width / 2 + 2, centre.x - (split ? plate.aside * inner.width : 0)));
      // A piece at the foot of its object has nothing under it to hide: its plate hangs from it and leaves what stands over it to be read.
      const whole = focus.getBoundingClientRect();
      const foot = holder.getBoundingClientRect().bottom - whole.bottom < whole.height;
      const anchor = foot ? down(seen.top) : centre.y;
      const drop = foot ? bounds.height / 2 - pad - plate.edge : 0;
      const y = Math.min(lowest, Math.max(highest, anchor + drop));

      // The piece lies lower than its plate can stand: bring the piece up to it.
      if (anchor + drop - y > 1) {
        const travels = object.querySelector<HTMLElement>('[data-part="scroll"]');
        if (travels) {
          const needed = shift + (anchor + drop - y) / zoom;
          // A screen stops with a whole piece at its top, never with a line cut in half; the plate follows the piece up.
          const stops = [...travels.querySelectorAll<HTMLElement>("[data-part]")].map((part) => offsetWithin(part, travels).y);
          const most = offsetWithin(focus, travels).y;
          shift = Math.min(most, ...stops.filter((stop) => stop >= needed - 0.5));
          travels.style.translate = `0 ${(-shift).toFixed(2)}px`;
          return null;
        }
        const top = down(holder.getBoundingClientRect().top);
        const smaller = Math.floor(((zoom * (y - drop - top)) / (anchor - top)) * 1000) / 1000;
        if (smaller < cap - 0.001 && smaller > 0.2) {
          cap = smaller;
          setLargest(smaller);
          return null;
        }
      }

      let shaft: string | null = null;
      let head: string | null = null;
      const lines = [...safe.querySelectorAll<HTMLElement>(".callout-headline .poster-line")];
      const lastLine = lines.at(-1)?.getBoundingClientRect();
      if (split && lastLine) {
        const to = { x: x - outer.width * 0.3, y: y - bounds.height / 2 - 20 };
        const end = across(lastLine.right);
        // The arrow leaves from the end of the last line when there is room beside it, and from under it when there is not.
        const beside = end + 30 <= to.x - 40;
        const from = beside ? { x: end + 30, y: down(lastLine.top + lastLine.height * 0.52) } : { x: Math.max(40, Math.min(end, to.x) - 110), y: down(lastLine.bottom) + 18 };
        const paths = arrowPaths(from, to, beside ? { x: 1, y: 0.2 } : { x: -0.2, y: 1 });
        shaft = paths?.shaft ?? null;
        head = paths?.head ?? null;
      }

      return {
        left: round(x - outer.width / 2),
        top: round(y - outer.height / 2),
        width: round(outer.width),
        height: round(outer.height),
        pad,
        scale: Math.round(scale * 1000) / 1000,
        radius: drawn.radius,
        x: round(drawn.x),
        y: round(drawn.y),
        picture: drawn.picture,
        room: round(drawn.room * scale),
        fill: drawn.fill,
        under: drawn.under,
        shaft,
        head,
      };
    };

    const step = () => {
      frames += 1;
      const next = measure();
      const key = JSON.stringify(next);
      if (next && key === last) quiet += 1;
      else quiet = 0;
      if (next && key !== last) setPlaced(next);
      last = key;
      if (quiet >= 5) {
        setSettled(true);
        return;
      }
      if (frames > 900) {
        setProblem((known) => known ?? "the piece pulled out of the mockup never came to rest");
        return;
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [slide, format, lang, lean, split]);

  // How far the torn ground reaches into the safe area: copy keeps above it.
  const clear = Math.max(0, format.height * floor.high - format.safe.bottom) + 28;
  const rounded = placed ? placed.radius * placed.scale : 0;
  // A piece cut from a picture brings the picture round it as far as the plate's edge.
  const bleed = placed?.picture ? placed.pad : 0;
  const plateStyle: CSSProperties = placed
    ? {
        left: placed.left,
        top: placed.top,
        width: placed.width,
        height: placed.height,
        padding: placed.picture ? 0 : placed.pad,
        borderWidth: plate.edge,
        borderRadius: rounded + placed.pad + plate.edge,
        background: placed.under ?? undefined,
        rotate: `${lean}deg`,
      }
    : { visibility: "hidden" };

  return (
    <Canvas format={format} tone={slide.tone} lang={lang} template="product-callout" backdrop={<Torn format={format} />}>
      <svg className="callout-defs" aria-hidden="true">
        <PenFilter id={pen} />
      </svg>
      <header className="callout-top">
        <SignOff tone={slide.tone} />
        <Tag text={slide.tag} />
      </header>
      <Headline lines={slide.title} giant={slide.giant} />
      <div ref={stageRef} className="callout-stage" data-layout={split ? "split" : "stacked"} data-shape={shape} style={{ "--floor-clear": `${clear}px`, "--floor-top": `${Math.round(format.height * floor.high)}px` } as CSSProperties}>
        <div className="callout-copy">
          {slide.body && (
            <p className="body" data-audit="body">
              {slide.body}
            </p>
          )}
        </div>
        <FitBox className="callout-object" mode="bleed" share={share[shape]} rotate={lean} max={largest} audit="mockup">
          <Mockup kind={slide.mockup} person={slide.person} lang={lang} wide={false} audit />
        </FitBox>
      </div>
      {placed?.shaft && placed.head && (
        <svg className="callout-arrow" aria-hidden="true">
          <g style={{ filter: `url(#${pen})` }}>
            <path d={placed.shaft} />
            <path d={placed.head} />
          </g>
        </svg>
      )}
      <div
        className="callout-plate"
        data-audit="the piece pulled out"
        data-audit-group="callout"
        data-fit={settled || problem ? undefined : "pending"}
        data-render-error={problem ?? undefined}
        style={plateStyle}
      >
        <div className="callout-lens" style={placed ? { width: placed.width - (placed.pad - bleed + plate.edge) * 2, height: placed.height - (placed.pad - bleed + plate.edge) * 2, padding: placed.room, borderRadius: rounded + bleed, background: placed.fill ?? undefined } : undefined}>
          <div className="callout-window">
            <div ref={cloneRef} className="callout-clone" style={placed ? { transform: `translate(${bleed}px, ${bleed}px) scale(${placed.scale}) translate(${-placed.x}px, ${-placed.y}px)` } : undefined}>
              <Mockup kind={slide.mockup} person={slide.person} lang={lang} wide={false} />
            </div>
          </div>
        </div>
      </div>
    </Canvas>
  );
}
