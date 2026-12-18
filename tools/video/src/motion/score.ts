/**
 * The score: a video's motion and sound written as data.
 *
 * Scenes never talk to the animation library. They add tweens, sound cues and checkpoints
 * here, and the compositor turns the finished score into one timeline. That keeps a scene
 * to a list of what moves when, lets the sound pass read the same list to place its
 * effects, and gives the audit the settled moments worth photographing.
 */

/** Properties a tween may move. Layout properties are left out: they reflow, and they shake. */
const animatable = ["opacity", "visibility", "x", "y", "z", "xPercent", "yPercent", "scale", "scaleX", "scaleY", "rotation", "rotationX", "rotationY", "skewX", "skewY", "transformOrigin", "filter", "clipPath"] as const;
export type Property = (typeof animatable)[number];
export type Vars = Partial<Record<Property, number | string>>;

export interface Tween {
  /** A literal CSS selector. */
  target: string;
  at: number;
  /** Zero for an instant change. */
  duration: number;
  from: Vars;
  to: Vars;
  ease: string;
}

export interface Cue {
  sfx: string;
  at: number;
  /** Trim against the level the theme gives effects. */
  gainDb: number;
}

/** A stretch during which a target is still drawn but is no longer what the frame is about. */
export interface Scenery {
  target: string;
  start: number;
  end: number;
}

export class Score {
  readonly tweens: Tween[] = [];
  readonly cues: Cue[] = [];
  /** Moments at which everything on screen has settled. */
  readonly keys: number[] = [];
  /** Frames worth a look where nothing settles: they are not audited and are never the cover. */
  readonly samples: number[] = [];
  readonly scenery: Scenery[] = [];

  /** Moves `target` from one state to another. Both ends are stated: nothing is inferred. */
  tween(target: string, at: number, duration: number, from: Vars, to: Vars, ease = "none"): void {
    for (const vars of [from, to]) {
      for (const property of Object.keys(vars)) {
        if (!(animatable as readonly string[]).includes(property)) throw new Error(`"${property}" is not a property a tween may move`);
      }
    }
    const missing = Object.keys(to).filter((property) => !(property in from));
    if (missing.length > 0) throw new Error(`tween on ${target} gives no starting ${missing.join(", ")}`);
    // The timeline does not move a turning point: it takes the last one at the tween's first frame, and the target jumps.
    if (from.transformOrigin !== to.transformOrigin) throw new Error(`tween on ${target} moves its transformOrigin, which a timeline cannot: turn a parent about its own middle and move the target inside it`);
    this.tweens.push({ target, at, duration, from, to, ease });
  }

  /** An instant change. `from` is the state before it. */
  set(target: string, at: number, from: Vars, to: Vars): void {
    this.tween(target, at, 0, from, to);
  }

  /** Makes `target` visible for a window. Scenes and layers are hidden outside theirs. */
  window(target: string, start: number, end: number | null): void {
    this.set(target, start, { visibility: "hidden" }, { visibility: "visible" });
    if (end !== null) this.set(target, end, { visibility: "visible" }, { visibility: "hidden" });
  }

  cue(sfx: string, at: number, gainDb = 0): void {
    this.cues.push({ sfx, at, gainDb });
  }

  key(at: number): void {
    this.keys.push(at);
  }

  /** A frame for `snapshot` to show of something that cuts in and never settles. */
  sample(at: number): void {
    this.samples.push(at);
  }

  /** Marks `target` as background for a stretch: the audit does not judge it then. */
  backdrop(target: string, start: number, end: number): void {
    this.scenery.push({ target, start, end });
  }
}
