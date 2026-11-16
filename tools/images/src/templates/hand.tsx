/**
 * What a hand adds to a piece: a ring round a word, an arrow from a headline to what it is about.
 *
 * A stroke drawn by a person is never clean, so every such stroke goes through the same pen:
 * a fixed noise pushes its edge about and takes bites out of it where the pen ran dry.
 * Nothing here is random at render time. `chance` gives the same number for the same point,
 * so a piece renders the same on every machine and every run.
 */

/** A number between 0 and 1 for a point, the same on every render. */
export function chance(x: number, y: number, seed: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

/** The pen. It goes inside an `<svg>` of the piece; a stroke takes it with `filter: url(#id)`. */
export function PenFilter({ id }: { id: string }) {
  return (
    <filter id={id} x="-25%" y="-25%" width="150%" height="150%" colorInterpolationFilters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.035 0.06" numOctaves="2" seed="4" result="wobble" />
      <feDisplacementMap in="SourceGraphic" in2="wobble" scale="5" xChannelSelector="R" yChannelSelector="G" result="drawn" />
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="9" result="tooth" />
      <feColorMatrix in="tooth" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 2.2" result="dry" />
      <feComposite in="drawn" in2="dry" operator="in" />
    </filter>
  );
}

interface Point {
  x: number;
  y: number;
}

/**
 * An arrow from one point to another, as a hand draws it: one curve that sets off the way
 * `heading` says and comes down on its target from above, and two short strokes for the head.
 * Returns the two paths, or nothing when the points are too close for an arrow to read.
 */
export function arrowPaths(from: Point, to: Point, heading: Point): { shaft: string; head: string } | null {
  const reach = Math.hypot(to.x - from.x, to.y - from.y);
  if (reach < 140) return null;
  const length = Math.hypot(heading.x, heading.y) || 1;
  const out = { x: from.x + (heading.x / length) * reach * 0.55, y: from.y + (heading.y / length) * reach * 0.55 };
  // It never swings past its target sideways: what it points at stands there.
  const first = { x: Math.min(out.x, to.x + reach * 0.1), y: out.y };
  const second = { x: to.x - reach * 0.18, y: to.y - reach * 0.5 };
  const along = Math.atan2(to.y - second.y, to.x - second.x);
  const wing = Math.min(60, Math.max(36, reach * 0.16));
  const tip = (turn: number) => `${(to.x - Math.cos(along + turn) * wing).toFixed(1)} ${(to.y - Math.sin(along + turn) * wing).toFixed(1)}`;
  const point = (place: Point) => `${place.x.toFixed(1)} ${place.y.toFixed(1)}`;
  return {
    shaft: `M ${point(from)} C ${point(first)}, ${point(second)}, ${point(to)}`,
    head: `M ${tip(0.56)} L ${point(to)} L ${tip(-0.56)}`,
  };
}
