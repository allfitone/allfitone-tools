/**
 * The motion primitives: the few ways anything in a video is allowed to arrive.
 *
 * The house rule is that motion behaves like a drum: it starts on its cue, fastest at the
 * first frame, and settles. Nothing eases in gently and nothing fades up. Every number
 * comes from the theme, and each primitive brings its own sound effect, so a scene that
 * uses `slam` gets the impact without naming it.
 *
 * Two moves stand outside that rule because they are not arrivals: `drift` and `shot` run
 * for as long as their piece is on screen and never settle. And one arrival breaks it on
 * purpose: `surface`, for the one calm scene, a still piece that comes alive (`pair`).
 */

import type { Theme, CueName } from "../theme/theme.ts";
import type { Score, Vars } from "./score.ts";

/** A decaying, fixed pattern: the same shake every render. */
const shakePattern: [number, number][] = [[-1, 0.55], [0.82, -0.7], [-0.6, 0.45], [0.42, -0.3], [-0.26, 0.18], [0.14, -0.1], [-0.06, 0.04]];

export type Side = "left" | "right" | "up" | "down";

export interface Options {
  /** Leaves the primitive's sound effect out. */
  quiet?: boolean;
  /** Trim on the sound effect, in dB. */
  gainDb?: number;
}

export class MotionKit {
  readonly score: Score;
  readonly theme: Theme;
  private readonly muted: boolean;

  constructor(score: Score, theme: Theme, muted = false) {
    this.score = score;
    this.theme = theme;
    this.muted = muted;
  }

  get frame(): number {
    return 1 / this.theme.fps;
  }

  /** A kit for one scene, whose sound effects the recipe may have switched off. */
  muteWhen(muted: boolean): MotionKit {
    return new MotionKit(this.score, this.theme, muted);
  }

  sound(cue: CueName, at: number, options: Options = {}): void {
    if (this.muted || options.quiet) return;
    this.score.cue(this.theme.sound.cues[cue], at, options.gainDb ?? 0);
  }

  /** Lands at full size out of an oversized first frame. The hardest hit there is. */
  slam(target: string, at: number, options: Options = {}): void {
    const { scale, duration, ease } = this.theme.motion.slam;
    this.score.set(target, at, { opacity: 0 }, { opacity: 1 });
    this.score.tween(target, at, duration, { scale }, { scale: 1 }, ease);
    this.sound("slam", at, options);
  }

  /** Pops up from small with an overshoot. For rows, marks and secondary pieces. */
  punch(target: string, at: number, options: Options = {}): void {
    const { scale, duration, ease } = this.theme.motion.punch;
    this.score.set(target, at, { opacity: 0 }, { opacity: 1 });
    this.score.tween(target, at, duration, { scale }, { scale: 1 }, ease);
    this.sound("punch", at, { gainDb: -4, ...options });
  }

  /** Flies in from a side, skewed and blurred by its own speed. */
  whip(target: string, at: number, side: Side, options: Options = {}): void {
    const { travel, skew, blur, duration, ease } = this.theme.motion.whip;
    const sign = side === "left" || side === "up" ? -1 : 1;
    const horizontal = side === "left" || side === "right";
    this.score.set(target, at, { opacity: 0 }, { opacity: 1 });
    this.score.tween(
      target,
      at,
      duration,
      horizontal ? { xPercent: sign * travel, skewX: -sign * skew, filter: `blur(${blur}px)` } : { yPercent: sign * travel, filter: `blur(${blur}px)` },
      horizontal ? { xPercent: 0, skewX: 0, filter: "blur(0px)" } : { yPercent: 0, filter: "blur(0px)" },
      ease,
    );
    this.sound("whip", at, options);
  }

  /** Leaves the way `whip` arrives, accelerating out. */
  whipOut(target: string, at: number, side: Side): void {
    const { travel, skew, blur, duration } = this.theme.motion.whip;
    const sign = side === "left" || side === "up" ? -1 : 1;
    const horizontal = side === "left" || side === "right";
    const length = duration * 0.6;
    this.score.tween(
      target,
      at - length,
      length,
      horizontal ? { xPercent: 0, skewX: 0, filter: "blur(0px)" } : { yPercent: 0, filter: "blur(0px)" },
      horizontal ? { xPercent: sign * travel, skewX: sign * skew, filter: `blur(${blur}px)` } : { yPercent: sign * travel, filter: `blur(${blur}px)` },
      "power3.in",
    );
    this.score.set(target, at, { opacity: 1 }, { opacity: 0 });
  }

  /** Comes up a short way into place. For body copy, which should not shout. */
  rise(target: string, at: number): void {
    const { travel, duration, ease } = this.theme.motion.rise;
    this.score.set(target, at, { opacity: 0 }, { opacity: 1 });
    this.score.tween(target, at, duration, { y: travel }, { y: 0 }, ease);
  }

  /** Comes up into place as it fades in, with no sound. The calm arrival, for a still piece that comes alive. */
  surface(target: string, at: number, { travel, duration, fade, ease }: { travel: number; duration: number; fade: number; ease: string }): void {
    this.score.tween(target, at, fade, { opacity: 0 }, { opacity: 1 }, "power1.out");
    this.score.tween(target, at, duration, { y: travel }, { y: 0 }, ease);
  }

  /** A beat's worth of emphasis on something already in place. */
  pulse(target: string, at: number): void {
    const { scale, duration, ease } = this.theme.motion.pulse;
    this.score.set(target, at, { scale: 1 }, { scale });
    this.score.tween(target, at, duration, { scale }, { scale: 1 }, ease);
  }

  /** Jolts a whole layer for a few frames. The target must not be moved by anything else. */
  shake(target: string, at: number, strength = 1, room = Number.POSITIVE_INFINITY): void {
    const { amplitude } = this.theme.motion.shake;
    // Never run into the next hit: a shake that is cut short reads as a glitch.
    const frames = Math.min(this.theme.motion.shake.frames, shakePattern.length, Math.floor(room / this.frame) - 1);
    if (frames < 1) return;
    let from = { x: 0, y: 0 };
    for (let step = 0; step < frames; step += 1) {
      const [dx, dy] = shakePattern[step] ?? [0, 0];
      const to = { x: Math.round(dx * amplitude * strength), y: Math.round(dy * amplitude * strength) };
      this.score.set(target, at + step * this.frame, from, to);
      from = to;
    }
    this.score.set(target, at + frames * this.frame, from, { x: 0, y: 0 });
  }

  /** A full-frame flash that is brightest on its cue. */
  flash(target: string, at: number, options: Options = {}): void {
    const { duration, ease } = this.theme.motion.flash;
    this.score.set(target, at, { opacity: 0 }, { opacity: 1 });
    this.score.tween(target, at, duration, { opacity: 1 }, { opacity: 0 }, ease);
    this.sound("flash", at, { gainDb: -3, ...options });
  }

  /** A panel that crosses the frame; whatever changes under it changes at `at`. */
  wipe(target: string, at: number, options: Options = {}): void {
    const half = this.theme.motion.wipe.duration / 2;
    // At the very start there is nothing to cover, so the panel begins already across.
    if (at - half >= 0) this.score.tween(target, at - half, half, { xPercent: -101 }, { xPercent: 0 }, "power3.in");
    this.score.tween(target, at, half, { xPercent: 0 }, { xPercent: 101 }, "power3.out");
    this.sound("wipe", at, options);
  }

  /** Rolls one column of an odometer to its last glyph. */
  roll(target: string, at: number, glyphs: number, duration: number): void {
    if (glyphs < 2) return;
    this.score.tween(target, at, duration, { yPercent: 0 }, { yPercent: (-100 * (glyphs - 1)) / glyphs }, this.theme.motion.roll.ease);
  }

  /** Wipes a word's mark off, left to right, leaving the word in the sentence's own colour. */
  settle(target: string, at: number): void {
    const { duration, ease } = this.theme.motion.settle;
    // The mark's plate overhangs its box, so the clip starts outside it.
    this.score.tween(target, at, duration, { clipPath: "inset(-20% -20% -20% -20%)" }, { clipPath: "inset(-20% -20% -20% 120%)" }, ease);
  }

  /** Arrives from in front of the frame: oversized and out of focus, sharp where it lands. */
  dive(target: string, at: number, options: Options = {}): void {
    const { scale, blur, duration, ease } = this.theme.motion.dive;
    this.score.set(target, at, { opacity: 0 }, { opacity: 1 });
    this.score.tween(target, at, duration, { scale, filter: `blur(${blur}px)` }, { scale: 1, filter: "blur(0px)" }, ease);
    this.sound("dive", at, options);
  }

  /** Drops back to a place behind whatever arrives next: smaller, turned, dim and out of focus. */
  recede(target: string, at: number, to: { x: number; y: number; scale: number }): void {
    const { turn, blur, dim, duration, ease } = this.theme.motion.recede;
    this.score.tween(
      target,
      at,
      duration,
      { x: 0, y: 0, scale: 1, rotation: 0, filter: "blur(0px)", opacity: 1 },
      { x: to.x, y: to.y, scale: to.scale, rotation: turn, filter: `blur(${blur}px)`, opacity: dim },
      ease,
    );
  }

  /**
   * Flicks a screen's contents up by a share of their own height, like a thumb would. Silent:
   * whether a screen needs it depends on the format, and the formats share one mix.
   */
  scroll(target: string, at: number, percent: number): void {
    const { duration, ease } = this.theme.motion.scroll;
    this.score.tween(target, at, duration, { yPercent: 0 }, { yPercent: percent }, ease);
  }

  /**
   * A camera move for as long as a shot lasts: under way on its first frame and cut while
   * still moving. With `drift`, the one kind of move that never settles.
   */
  shot(target: string, start: number, end: number, from: Vars, to: Vars, ease = "none"): void {
    this.score.tween(target, start, end - start, from, to, ease);
  }

  /** A slow, even slide for as long as a row is on screen. Like a shot, it never settles. */
  drift(target: string, start: number, end: number, direction: 1 | -1): void {
    const half = (this.theme.motion.drift.speed * (end - start)) / 2;
    this.score.tween(target, start, end - start, { x: -direction * half }, { x: direction * half }, "none");
  }

  /** Pushes in on the footage and cuts back out. */
  zoom(target: string, start: number, end: number, scale?: number): void {
    const { scale: themed, duration, ease } = this.theme.motion.zoom;
    const to = scale ?? themed;
    this.score.tween(target, start, duration, { scale: 1 }, { scale: to }, ease);
    this.score.set(target, end, { scale: to }, { scale: 1 });
  }
}
