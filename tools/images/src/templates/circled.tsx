/**
 * A phrase alone: stacked large and flush left on a worn ground, one of its lines circled by hand.
 *
 * It is the poster pinned to a wall. The phrase is set in the body face at its heaviest, in
 * the author's own case, because the condensed capitals of the headline face shout and this
 * piece talks. The only colour is the ring, in the tone's accent, with three short strokes
 * off its upper right, the way a pen marks what matters. The ground is printed black gone
 * old: grain, dust thicker towards the edges, a few scratches.
 *
 * The same phrase can be said `loud`: in the headline face, in capitals, leaning the way the
 * mark leans, and the ring goes round twice, as a hand does when it is in a hurry.
 *
 * And it can be sprayed: the loud phrase painted on a wall (`wall.tsx`), its edges blown soft,
 * a mist of paint round it, paint running down from a few letters, and the wall's joints
 * coming back through all of it.
 *
 * The ring is drawn in em beside its line, so it keeps its place at every size the phrase
 * is fitted to and nothing has to be measured.
 */

import { BrandLockup, BrandLogo } from "@allfitone-tools/brand-kit/brand.ts";
import { FitText, useFontsReady } from "@allfitone-tools/brand-kit/fit.tsx";
import { useId, useLayoutEffect, useRef, useState } from "react";

import type { Format } from "../formats.ts";
import type { CircledSlide, Lang } from "../post.ts";
import { Canvas } from "./frame.tsx";
import { PenFilter, chance } from "./hand.tsx";
import { grain } from "./photo.tsx";
import { WallLayer, useWall } from "./wall.tsx";

/**
 * The worn ground: how strong the grain is; how likely a point is a speck of dust in the
 * middle and at the very edge, and how fast that falls off inwards; the size of the patches
 * the dust gathers in, in pixels; how many scratches.
 */
const worn = { grain: 0.1, dust: 0.00008, edge: 0.06, fall: 4, blot: 0.00002, blotEdge: 0.012, patch: 110, scratches: 16 };

/** Where dust gathers: a slow noise between 0 and about 4, so wear comes in patches and not as an even sky. */
function gathered(x: number, y: number): number {
  const px = x / worn.patch;
  const py = y / worn.patch;
  const left = Math.floor(px);
  const top = Math.floor(py);
  const ease = (value: number) => value * value * (3 - 2 * value);
  const fx = ease(px - left);
  const fy = ease(py - top);
  const upper = chance(left, top, 21) * (1 - fx) + chance(left + 1, top, 21) * fx;
  const lower = chance(left, top + 1, 21) * (1 - fx) + chance(left + 1, top + 1, 21) * fx;
  return 4 * (upper * (1 - fy) + lower * fy) ** 3;
}

/** Grain, dust and scratches over the whole canvas, the same on every render. */
function Worn({ format }: { format: Format }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const { width, height } = format;
    const half = Math.min(width, height) / 2;
    const pixels = context.createImageData(width, height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const near = 1 - Math.min(x, width - 1 - x, y, height - 1 - y) / half;
        const wear = gathered(x, y);
        const fine = grain(x, y);
        let alpha = Math.abs(fine) * worn.grain;
        let light = fine > 0;
        // Dust: single points, two pixels across.
        const dx = Math.floor(x / 2);
        const dy = Math.floor(y / 2);
        if (chance(dx, dy, 1) < (worn.dust + worn.edge * near ** worn.fall) * wear) {
          alpha = 0.3 + 0.65 * chance(dx, dy, 2);
          light = chance(dx, dy, 3) > 0.2;
        }
        // Blots: round flecks a few pixels across, one to a cell at most.
        const bx = Math.floor(x / 7);
        const by = Math.floor(y / 7);
        if (chance(bx, by, 5) < (worn.blot + worn.blotEdge * near ** worn.fall) * wear) {
          const reach = 1.2 + 2 * chance(bx, by, 6);
          if (Math.hypot(x - (bx * 7 + 3.5), y - (by * 7 + 3.5)) < reach) {
            alpha = 0.45 + 0.5 * chance(bx, by, 7);
            light = true;
          }
        }
        const index = (y * width + x) * 4;
        const shade = light ? 255 : 0;
        pixels.data[index] = shade;
        pixels.data[index + 1] = shade;
        pixels.data[index + 2] = shade;
        pixels.data[index + 3] = Math.round(Math.min(1, alpha) * 255);
      }
    }
    context.putImageData(pixels, 0, 0);

    // Scratches start near an edge and run a short way in.
    context.lineWidth = 1;
    for (let index = 0; index < worn.scratches; index += 1) {
      const along = chance(index, 1, 11);
      const inset = chance(index, 2, 11) * 0.09;
      const side = Math.floor(chance(index, 3, 11) * 4);
      const x = side === 0 ? inset * width : side === 1 ? (1 - inset) * width : along * width;
      const y = side === 2 ? inset * height : side === 3 ? (1 - inset) * height : along * height;
      const turn = chance(index, 4, 11) * Math.PI * 2;
      const length = 40 + chance(index, 5, 11) * 260;
      context.strokeStyle = `rgba(255, 255, 255, ${(0.1 + chance(index, 6, 11) * 0.2).toFixed(3)})`;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + Math.cos(turn) * length, y + Math.sin(turn) * length);
      context.stroke();
    }
  }, [format]);

  return <canvas ref={ref} className="circled-worn" width={format.width} height={format.height} />;
}

/** The ring a hand draws round a word, running past its own start, and three strokes off its upper right. */
const once = "M 88 12 C 62 -2, 5 6, 2 50 C 0 86, 24 97, 50 97 C 80 97, 100 84, 99 52 C 98 20, 78 3, 46 7";
const twice = "M 90 15 C 62 -2, 4 6, 2 50 C 0 88, 26 99, 52 97 C 82 95, 100 82, 99 50 C 98 18, 74 1, 44 6 C 14 11, 4 30, 5 54 C 6 84, 34 93, 58 91 C 84 89, 97 76, 96 52";

function Ring({ filter, loud }: { filter: string; loud: boolean }) {
  return (
    <>
      <svg className="circled-ring" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ filter: `url(#${filter})` }}>
        <path d={loud ? twice : once} vectorEffect="non-scaling-stroke" />
      </svg>
      <svg className="circled-ticks" viewBox="0 0 60 60" aria-hidden="true" style={{ filter: `url(#${filter})` }}>
        <path d={loud ? "M 3 34 L 11 2 M 21 37 L 42 4 M 34 58 L 59 43" : "M 4 32 L 10 7 M 21 35 L 38 8 M 33 57 L 52 46"} />
      </svg>
    </>
  );
}

/** Capitals whose ink meets the baseline at their middle: paint can run down from there. */
const running = "BCDEGIJLOQSTUYZ";
/** How likely one of those letters runs, how many may in a line, and how far paint runs, in em. */
const drip = { chance: 0.45, most: 2, least: 0.14, reach: 0.5 };

/** How far a hand strays from letter to letter: degrees of turn, em of rise or fall, and share of size. */
const hand = { turn: 1.5, rise: 0.016, size: 0.025 };

/** A line set letter by letter, each a little off the last, as letters painted one at a time are. */
function ByHand({ line, index }: { line: string; index: number }) {
  return (
    <>
      {[...line].map((letter, place) => {
        if (letter === " ") return " ";
        const turn = (chance(index, place, 41) - 0.5) * 2 * hand.turn;
        const rise = (chance(index, place, 42) - 0.5) * 2 * hand.rise;
        const size = 1 + (chance(index, place, 43) - 0.5) * 2 * hand.size;
        return (
          <span key={place} className="circled-letter" style={{ transform: `translateY(${rise.toFixed(4)}em) rotate(${turn.toFixed(2)}deg) scale(${size.toFixed(3)})` }}>
            {letter}
          </span>
        );
      })}
    </>
  );
}

/** Paint running down from a few letters of a line. It hangs from the line's baseline. */
function Drips({ line, index }: { line: string; index: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const fontsReady = useFontsReady();
  const [runs, setRuns] = useState<{ at: number; length: number }[]>([]);

  useLayoutEffect(() => {
    const anchor = ref.current;
    const context = document.createElement("canvas").getContext("2d");
    if (!anchor || !context || !fontsReady) return;
    const style = getComputedStyle(anchor);
    const size = parseFloat(style.fontSize) || 100;
    const text = style.textTransform === "uppercase" ? line.toLocaleUpperCase() : line;
    // Measured at 100px, so every figure is a hundredth of an em whatever size the phrase is fitted to.
    context.font = `${style.fontWeight} 100px ${style.fontFamily}`;
    context.letterSpacing = `${((parseFloat(style.letterSpacing) || 0) / size) * 100}px`;
    context.wordSpacing = `${((parseFloat(style.wordSpacing) || 0) / size) * 100}px`;
    const found: { at: number; length: number }[] = [];
    [...text].forEach((letter, place) => {
      if (found.length >= drip.most || !running.includes(letter) || chance(index, place, 31) > drip.chance) return;
      const before = context.measureText(text.slice(0, place)).width;
      const through = context.measureText(text.slice(0, place + 1)).width;
      found.push({ at: (before + through) / 200, length: drip.least + drip.reach * chance(index, place, 32) });
    });
    setRuns(found);
  }, [fontsReady, line, index]);

  return (
    <span ref={ref} className="circled-drips" aria-hidden="true">
      {runs.map((run) => (
        <i key={run.at} style={{ left: `${run.at}em`, height: `${run.length}em` }} />
      ))}
    </span>
  );
}

export function Circled({ slide, format, lang }: { slide: CircledSlide; format: Format; lang: Lang }) {
  const filter = `${useId().replace(/[^A-Za-z0-9_-]/g, "")}-pen`;
  const spray = slide.voice === "spray";
  const loud = slide.voice === "loud" || spray;
  const wall = useWall(spray ? slide.wall : undefined, format);

  return (
    <Canvas
      format={format}
      tone="void"
      lang={lang}
      template="circled"
      backdrop={wall ? <WallLayer wall={wall} layer="ground" format={format} /> : undefined}
      overlay={wall ? <WallLayer wall={wall} layer="relief" format={format} /> : <Worn format={format} />}
    >
      {/* A pen's edge is never clean: the stroke is pushed about by a fixed noise. */}
      <svg className="circled-defs" aria-hidden="true">
        <PenFilter id={filter} />
        {/*
          A spray can. The shape wanders; its edge breaks into grain instead of ending on a line; the
          paint lies thinner in patches; a haze and a scatter of dots settle round what was painted.
        */}
        <filter id={`${filter}-spray`} x="-20%" y="-12%" width="150%" height="130%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="3" result="wander" />
          <feDisplacementMap in="SourceGraphic" in2="wander" scale="8" xChannelSelector="R" yChannelSelector="G" result="shaky" />
          <feGaussianBlur in="shaky" stdDeviation="2.6" result="near" />
          {/* The paint's colour, held wherever any of it reached, so a mask can cut it without fading it. */}
          <feComponentTransfer in="near" result="colour">
            <feFuncA type="linear" slope="60" />
          </feComponentTransfer>
          <feColorMatrix in="near" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="edge" />
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="12" result="fine" />
          <feColorMatrix in="fine" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="grit" />
          <feComposite in="edge" in2="grit" operator="arithmetic" k1="0" k2="1" k3="0.62" k4="-0.31" result="rough" />
          <feComponentTransfer in="rough" result="broken">
            <feFuncA type="linear" slope="4.2" intercept="-1.8" />
          </feComponentTransfer>
          <feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="2" seed="5" result="slow" />
          <feColorMatrix in="slow" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.1 0 0 0 0.5" result="patches" />
          <feComposite in="broken" in2="patches" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" result="cover" />
          <feComposite in="colour" in2="cover" operator="in" result="paint" />
          <feGaussianBlur in="shaky" stdDeviation="8" result="spread" />
          <feComponentTransfer in="spread" result="haze">
            <feFuncA type="linear" slope="0.26" />
          </feComponentTransfer>
          <feGaussianBlur in="shaky" stdDeviation="16" result="cloud" />
          <feTurbulence type="fractalNoise" baseFrequency="0.62" numOctaves="2" seed="20" result="specks" />
          <feColorMatrix in="specks" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 5 -2.3" result="dots" />
          <feComposite in="cloud" in2="dots" operator="arithmetic" k1="0.85" k2="0" k3="0" k4="0" result="mist" />
          <feMerge>
            <feMergeNode in="mist" />
            <feMergeNode in="haze" />
            <feMergeNode in="paint" />
          </feMerge>
        </filter>
      </svg>
      {slide.brand && (
        <header className="circled-brand" data-brand={slide.brand} data-audit="brand">
          {slide.brand === "lockup" ? <BrandLockup surface="dark" title="Allfit One" /> : <BrandLogo variant="cyan" title="Allfit One" />}
        </header>
      )}
      <div className="circled-box" data-voice={slide.voice ?? "plain"} style={spray ? { filter: `url(#${filter}-spray)` } : undefined}>
        <FitText
          lines={slide.title}
          className="circled-phrase"
          max={loud ? 420 : 300}
          min={72}
          fitHeight
          audit="headline"
          renderLine={(line, index) => (
            <>
              {spray && <Drips line={line} index={index} />}
              {line === slide.circle ? (
                <span className="circled-word">
                  {spray ? <ByHand line={line} index={index} /> : line}
                  <Ring filter={filter} loud={loud} />
                </span>
              ) : spray ? (
                <ByHand line={line} index={index} />
              ) : (
                line
              )}
            </>
          )}
        />
      </div>
    </Canvas>
  );
}
