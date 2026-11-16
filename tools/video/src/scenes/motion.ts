/**
 * What moves in each scene, and when.
 *
 * A scene's motion is a function from its place on the clock to tweens, sound cues and
 * settled moments in the score. It names the scene's parts (`data-part` in the markup) and
 * the primitive each one arrives with; it holds no duration, distance or ease of its own.
 *
 * The matching markup is in `views.tsx`. They are separate files because this one runs in
 * Node when a video is built and that one runs in the browser.
 */

import { captureSize, phoneScreens, screenFocus } from "@allfitone-tools/brand-kit/mockups/screens.ts";

import type { MotionKit } from "../motion/kit.ts";
import type { PlannedOverlay, PlannedCaption, PlannedScene, Plan } from "../recipe/plan.ts";
import type { ChipsScene, FigureScene, SceneType, SpotlightScene } from "../recipe/types.ts";
import type { Behind } from "../stage/input.ts";
import type { Format } from "../theme/theme.ts";
import { playSession } from "./live.ts";
import { odometer } from "./odometer.ts";
import { standingWidth } from "./rig.ts";

export interface SceneMotion {
  planned: PlannedScene;
  kit: MotionKit;
  /** The frame being composed, for a move measured against it. */
  format: Format;
  lang: Plan["lang"];
  /** Selectors of the scene's parts with this name, in document order; with `item`, those of one screen of a deck. */
  parts(name: string, item?: number): string[];
  /** How far each scrolling screen travels, by selector, as measured on the stage. */
  scrolls: Record<string, number>;
  /** Where each object of a deck goes when the next one arrives, by selector. */
  stacks: Record<string, Behind>;
  /** The layer a shake moves. Nothing else may move it. */
  body: string;
  /** When the scene leaves the screen, which a transition can make later than its end. */
  until: number;
}

/** The gap scenes stagger their pieces on: half a beat, kept inside a share of the scene. */
function stepOf({ planned }: SceneMotion, pieces: number, share = 0.5): number {
  const beat = (planned.ticks[1] ?? planned.start + 0.5) - planned.start;
  const room = ((planned.end - planned.start) * share) / Math.max(1, pieces);
  return Math.max(2 / 30, Math.min(beat / 2, room));
}

/** The first beat at or after a moment, so emphasis lands on the music. */
function nextTick({ planned }: SceneMotion, after: number): number {
  return planned.ticks.find((tick) => tick >= after - 1e-6) ?? after;
}

function slam(context: SceneMotion): void {
  const { planned, kit, body } = context;
  const hits = context.parts("hit");
  const words = context.parts("word");
  planned.marks.forEach((mark, index) => {
    const hit = hits[index];
    const word = words[index];
    if (!hit || !word) return;
    const next = planned.marks[index + 1] ?? planned.end;
    // A hit made visible would show through its hidden scene, so the last one leaves with it.
    kit.score.window(hit, mark, planned.marks[index + 1] ?? context.until);
    kit.slam(word, mark);
    kit.shake(body, mark, 1, next - mark);
    kit.score.key(Math.min(mark + kit.theme.motion.slam.duration + kit.frame, next - kit.frame));
  });
}

function phrase(context: SceneMotion): void {
  const { planned, kit, body } = context;
  const words = context.parts("word");
  const marks = context.parts("mark");
  planned.marks.forEach((at, index) => {
    const word = words[index];
    const mark = marks[index];
    if (!word || !mark) return;
    const next = planned.marks[index + 1];
    kit.punch(word, at, { quiet: true });
    if (next === undefined) {
      // The last word keeps its mark and takes the hit the others built up to.
      kit.sound("land", at);
      kit.shake(body, at);
    } else {
      kit.sound("word", at, { gainDb: -5 });
      kit.settle(mark, next);
    }
  });
  const last = planned.marks.at(-1) ?? planned.start;
  kit.score.key(Math.min(last + kit.theme.motion.punch.duration + kit.frame, planned.end - kit.frame));
}

function statement(context: SceneMotion): void {
  const { planned, kit } = context;
  const lines = context.parts("line");
  const step = stepOf(context, lines.length + 1);
  lines.forEach((line, index) => kit.whip(line, planned.start + index * step, "left", { quiet: index > 0 }));
  const after = planned.start + lines.length * step;
  for (const body of context.parts("body")) kit.rise(body, after);
  kit.score.key(Math.min(after + kit.theme.motion.rise.duration + kit.frame, planned.end - kit.frame));
}

function versus(context: SceneMotion): void {
  const { planned, kit, body } = context;
  const [value] = context.parts("value");
  const rows = context.parts("row");
  if (!value) return;
  kit.slam(value, planned.start);
  kit.shake(body, planned.start);

  const first = Math.min(planned.ticks[1] ?? planned.start + 0.5, planned.start + (planned.end - planned.start) * 0.25);
  for (const label of context.parts("leave")) kit.rise(label, first);
  const step = Math.min(stepOf(context, rows.length, 0.45), 0.3);
  rows.forEach((row, index) => {
    const at = first + (index + 1) * step;
    kit.punch(row, at, { quiet: true });
    kit.sound("row", at);
  });

  // Once the list is in, the value answers it on the next beat.
  const landed = first + rows.length * step + kit.theme.motion.punch.duration;
  const answer = nextTick(context, landed);
  if (answer < planned.end - 0.3) {
    kit.pulse(value, answer);
    kit.sound("land", answer, { gainDb: -3 });
    kit.score.key(answer + kit.theme.motion.pulse.duration + kit.frame);
  } else {
    kit.score.key(Math.min(landed + kit.frame, planned.end - kit.frame));
  }
}

/**
 * A headline and its object, from `start`: the copy flies in, the object arrives, its contents
 * fill in, the screen scrolls to its focus if that is out of sight, and the focus lands on a
 * beat. Returns the moment everything has settled.
 */
function present(context: SceneMotion, start: number, end: number, arrive: "whip" | "dive", item?: number): number {
  const { kit } = context;
  const { stagger } = kit.theme.motion;
  const parts = (name: string) => context.parts(name, item);
  const lines = parts("line");
  // A dive is its own hit, so the copy beside it comes in without one.
  lines.forEach((line, index) => kit.whip(line, start + index * stagger, "left", { quiet: index > 0 || arrive === "dive" }));
  const copyIn = start + lines.length * stagger;
  for (const body of parts("body")) kit.rise(body, copyIn);

  const [object] = parts("object");
  let cursor = start;
  if (arrive === "dive") {
    if (object) kit.dive(object, start);
    cursor = start + kit.theme.motion.dive.duration * 0.5;
  } else {
    // The object arrives on the scene's second half-beat.
    const objectAt = start + Math.min(stepOf(context, 2), 0.3);
    if (object) kit.whip(object, objectAt, "down");
    cursor = objectAt + kit.theme.motion.whip.duration * 0.5;
  }
  for (const piece of [...parts("head"), ...parts("row"), ...parts("panel")]) {
    kit.rise(piece, cursor);
    cursor += stagger;
  }
  parts("mark").forEach((mark, index) => {
    kit.score.tween(mark, cursor + index * 0.03, 0.2, { scaleX: 0, transformOrigin: "0% 50%" }, { scaleX: 1, transformOrigin: "0% 50%" }, "power4.out");
  });

  const focuses = parts("focus");
  let scrolled = false;
  for (const contents of parts("scroll")) {
    const travel = context.scrolls[contents];
    if (travel !== undefined) {
      // What the screen scrolls to has to be there already; its beat then stresses it instead of revealing it.
      for (const focus of focuses) kit.rise(focus, cursor);
      kit.scroll(contents, cursor + stagger, travel);
      scrolled = true;
    }
    // The slot is kept in every format, moved or not, so all of them share one timing and one mix.
    cursor += kit.theme.motion.scroll.duration * 0.6;
  }

  const { punch, pulse, rise } = kit.theme.motion;
  const focusAt = nextTick(context, cursor + 0.1);
  if (focusAt < end - 0.3) {
    for (const focus of focuses) {
      if (scrolled) kit.pulse(focus, focusAt);
      else kit.punch(focus, focusAt, { quiet: true });
    }
    if (focuses.length > 0) kit.sound("punch", focusAt, { gainDb: -4 });
    return focusAt + Math.max(punch.duration, pulse.duration) + kit.frame;
  }
  if (!scrolled) for (const focus of focuses) kit.rise(focus, cursor);
  return Math.min(cursor + rise.duration + kit.frame, end - kit.frame);
}

function product(context: SceneMotion): void {
  const { planned, kit } = context;
  kit.score.key(present(context, planned.start, planned.end, "whip"));
}

function screens(context: SceneMotion): void {
  const { planned, kit, body } = context;
  planned.marks.forEach((mark, index) => {
    const item = `#${planned.id}-i${index}`;
    const next = planned.marks[index + 1];
    // A screen stays on, behind, while the next has the stage. The last ones leave with the scene.
    const gone = planned.marks[index + 2] ?? context.until;
    kit.score.window(item, mark, gone);
    const settled = present(context, mark, next ?? planned.end, index === 0 ? "whip" : "dive", index);
    if (index > 0) kit.shake(body, mark, 0.5, (next ?? planned.end) - mark);
    kit.score.key(Math.min(settled, (next ?? planned.end) - kit.frame));
    if (next === undefined) return;
    for (const copy of context.parts("copy", index)) kit.score.set(copy, next, { opacity: 1 }, { opacity: 0 });
    for (const object of context.parts("object", index)) {
      const behind = context.stacks[object];
      if (behind) kit.recede(object, next, behind);
      else kit.score.set(object, next, { opacity: 1 }, { opacity: 0 });
    }
    kit.score.backdrop(item, next, gone);
  });
}

function chips(context: SceneMotion): void {
  const { planned, kit } = context;
  const scene = planned.scene as ChipsScene;
  const { stagger, whip, pulse } = kit.theme.motion;
  const lines = context.parts("line");
  lines.forEach((line, index) => kit.whip(line, planned.start + index * stagger, "left", { quiet: index > 0 }));

  // Rows come in from alternate sides and keep sliding; the one with the highlight stays put.
  const rows = context.parts("row");
  const still = scene.highlight === undefined ? -1 : Math.floor(rows.length / 2);
  // A format with more rows brings them in closer together, so every format lands at once.
  const spread = Math.min(stepOf(context, 1, 0.2) * 2, 0.45);
  rows.forEach((row, index) => {
    const side = index % 2 === 0 ? "left" : "right";
    // Quiet: the headline's whip is already sounding, and the number of rows changes with the format.
    kit.whip(row, planned.start + ((index + 1) * spread) / rows.length, side, { quiet: true });
    if (index !== still) kit.drift(row, planned.start, context.until, side === "left" ? 1 : -1);
  });

  const landed = planned.start + spread + whip.duration;
  const [highlight] = context.parts("highlight");
  const [mark] = context.parts("mark");
  if (!highlight || !mark) {
    kit.score.key(Math.min(landed + kit.frame, planned.end - kit.frame));
    return;
  }
  const beat = nextTick(context, landed + 0.1);
  const at = beat < planned.end - 0.3 ? beat : landed;
  kit.score.set(mark, at, { opacity: 0 }, { opacity: 1 });
  kit.pulse(highlight, at);
  kit.sound("land", at, { gainDb: -3 });
  kit.score.key(Math.min(at + pulse.duration + kit.frame, planned.end - kit.frame));
}

function figure(context: SceneMotion): void {
  const { planned, kit, body } = context;
  const scene = planned.scene as FigureScene;
  const { roll } = kit.theme.motion;
  // The count lands on the beat nearest to where the theme's roll would end.
  const wanted = planned.start + Math.min(roll.duration, (planned.end - planned.start) * 0.6);
  const beats = planned.ticks.filter((tick) => tick > planned.start + 0.3 && tick < planned.end - 0.3);
  const land = beats.reduce((best, tick) => (Math.abs(tick - wanted) < Math.abs(best - wanted) ? tick : best), beats[0] ?? wanted);
  const length = land - planned.start;

  const strips = context.parts("strip");
  const columns = odometer(scene.from ?? 0, scene.value, context.lang, roll.turns).filter((column) => column.kind === "roll");
  columns.forEach((column, index) => {
    const strip = strips[index];
    if (strip) kit.roll(strip, planned.start, column.glyphs.length, length);
  });
  for (const label of context.parts("label")) kit.rise(label, planned.start);

  if (columns.length > 0) kit.sound("roll", land);
  kit.sound("land", land);
  kit.shake(body, land);
  for (const unit of context.parts("unit")) kit.punch(unit, land, { quiet: true });
  kit.score.key(Math.min(land + kit.theme.motion.punch.duration + kit.frame, planned.end - kit.frame));
}

/**
 * Two shots of one phone. In the first the camera starts low over the phone lying back,
 * comes up it and backs away until it stands whole, while the pool of light crosses the
 * screen to what the screen is there to show and opens over all of it. The second cuts in
 * close from one side and keeps pushing. Neither settles: each is under way on its first
 * frame.
 *
 * The camera never zooms. The rig is laid out `layout` times the phone's standing size, so
 * the phone looks `size` times that size when the rig stands at `lens * (1 - layout / size)`.
 */
function spotlight(context: SceneMotion): void {
  const { planned, kit } = context;
  const scene = planned.scene as SpotlightScene;
  const { lens, layout, cut, rise, close, push, light, log } = kit.theme.motion.spotlight;
  const start = planned.start;
  const end = context.until;
  const cutAt = Math.round((start + (planned.end - start) * cut) / kit.frame) * kit.frame;
  const stand = (size: number) => context.format.width * lens * (1 - layout / size);
  // The close shot is measured on the frame's width, so every format reads the same lines of the screen.
  const near = (width: number) => stand((width * context.format.width) / standingWidth(context.format));
  // Brought past its laid-out size the phone would be enlarged pixels, and the close shot soft.
  const closest = Math.max(rise.size, ((close.width + Math.max(0, push.width)) * context.format.width) / standingWidth(context.format));
  if (closest > layout) throw new Error(`A spotlight brings the phone to ${closest.toFixed(2)} of its standing size in ${context.format.id}, past motion.spotlight.layout (${layout}).`);

  const focus = screenFocus[phoneScreens[scene.mockup]];
  // The light is three screens tall with its pool in the middle: this lays the pool at a share of the screen's height.
  const poolAt = (share: number) => ((share - 0.5) * 100) / 3;
  const shown = (focus.top + focus.height / 2) / captureSize.height;

  for (const rig of context.parts("rig")) {
    kit.shot(rig, start, cutAt, { z: stand(rise.size), xPercent: 0, yPercent: rise.drop, rotationY: 0, rotation: 0 }, { z: stand(1), xPercent: 0, yPercent: 0, rotationY: 0, rotation: 0 });
    // The tilt is spent early, so the phone is already upright while the camera is still backing away.
    kit.shot(rig, start, cutAt, { rotationX: rise.tilt }, { rotationX: 0 }, rise.ease);
    kit.shot(
      rig,
      cutAt,
      end,
      { z: near(close.width), xPercent: close.x, yPercent: close.y, rotationX: close.pitch, rotationY: close.yaw, rotation: close.roll },
      { z: near(close.width + push.width), xPercent: close.x + push.x, yPercent: close.y + push.y, rotationX: close.pitch + push.pitch, rotationY: close.yaw + push.yaw, rotation: close.roll + push.roll },
    );
  }
  for (const pool of context.parts("light")) {
    kit.shot(pool, start, cutAt, { yPercent: poolAt(light.from), scaleY: 1 }, { yPercent: poolAt(shown), scaleY: light.grow }, light.ease);
    kit.shot(pool, cutAt, end, { yPercent: poolAt(light.close), scaleY: light.tight }, { yPercent: poolAt(light.close + light.slide), scaleY: light.tight });
  }
  // The near end of the phone is soft while it lies back, and sharp by the time it stands.
  for (const floor of context.parts("floor")) kit.shot(floor, start, cutAt, { opacity: 1 }, { opacity: 0 });
  // What only a close lens sees. A layer made visible would show through its hidden scene, so these leave with it.
  for (const near of context.parts("near")) kit.score.window(near, cutAt, end);
  // Grain is new on every frame: the sheet jumps a step each one.
  const frames = Math.round((end - start) / kit.frame);
  for (const grain of context.parts("grain")) kit.shot(grain, start, end, { xPercent: 0, yPercent: 0 }, { xPercent: -31, yPercent: 23 }, `steps(${frames})`);

  // What the screen does meanwhile: a set logged every so often, each on a frame.
  const onFrame = (share: number) => Math.round((start + (planned.end - start) * share) / kit.frame) * kit.frame;
  const logs = Array.from({ length: Math.floor((1 - log.first) / log.every) + 1 }, (_, index) => onFrame(log.first + index * log.every));
  playSession(context, logs.filter((at) => at < planned.end - kit.frame));

  kit.sound("spotlight", start);
  kit.sound("cut", cutAt, { gainDb: -6 });
  for (const share of [0.02, 0.4, 0.74]) kit.score.key(start + (planned.end - start) * share);
  kit.score.key(cutAt + kit.frame * 2);
  kit.score.key(planned.end - kit.frame * 2);
}

function signoff(context: SceneMotion): void {
  const { planned, kit } = context;
  for (const logo of context.parts("logo")) kit.punch(logo, planned.start, { quiet: true });
  kit.sound("signoff", planned.start);
  const step = stepOf(context, 3);
  const lines = context.parts("line");
  lines.forEach((line, index) => kit.whip(line, planned.start + step + index * kit.theme.motion.stagger, "left", { quiet: index > 0 }));
  const after = planned.start + step * 2 + lines.length * kit.theme.motion.stagger;
  for (const handle of context.parts("handle")) kit.rise(handle, after);
  kit.score.key(Math.min(after + kit.theme.motion.rise.duration + kit.frame, planned.end - kit.frame));
}

export const sceneMotions: Record<SceneType, (context: SceneMotion) => void> = { slam, phrase, statement, versus, product, screens, chips, figure, spotlight, signoff };

export interface LayerMotion {
  kit: MotionKit;
  parts(id: string, name: string): string[];
}

/** Overlays sit on the footage: they arrive hard and leave fast, out of the speaker's way. */
export function overlayMotion({ id, overlay, start, end }: PlannedOverlay, { kit, parts }: LayerMotion): void {
  const root = `#${id}`;
  switch (overlay.type) {
    case "card": {
      kit.score.window(root, start, end);
      for (const panel of parts(id, "panel")) {
        kit.whip(panel, start, "left");
        kit.whipOut(panel, end, "left");
      }
      kit.score.key(start + kit.theme.motion.whip.duration + kit.frame);
      break;
    }
    case "behind": {
      kit.score.window(root, start, end);
      for (const word of parts(id, "word")) kit.slam(word, start);
      kit.score.key(start + kit.theme.motion.slam.duration + kit.frame);
      break;
    }
    case "punch":
      kit.zoom("#zoom", start, end, overlay.scale);
      break;
    case "flash":
      kit.flash(root, start);
      break;
  }
}

/** A caption cuts in with its first word, and each word lights as it is said. */
export function captionMotion({ id, start, end, words }: PlannedCaption, { kit, parts }: LayerMotion): void {
  kit.score.window(`#${id}`, start, end);
  for (const cap of parts(id, "cap")) kit.score.tween(cap, start, 0.12, { scale: 0.86 }, { scale: 1 }, "back.out(3)");
  const spans = parts(id, "w");
  words.forEach((word, index) => {
    const span = spans[index];
    if (span && word.start > start) kit.score.set(span, word.start, { opacity: 0.42 }, { opacity: 1 });
  });
  kit.score.key(Math.min(start + 0.14, end - kit.frame));
}
