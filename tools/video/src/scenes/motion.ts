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

import { mealAim, mealMotion } from "@allfitone-tools/brand-kit/mockups/meal.ts";
import { captureSize, phoneScreens, screenFocus } from "@allfitone-tools/brand-kit/mockups/screens.ts";
import { session, sessionAim } from "@allfitone-tools/brand-kit/mockups/session.ts";

import type { MotionKit } from "../motion/kit.ts";
import type { PlannedOverlay, PlannedCaption, PlannedScene, Plan } from "../recipe/plan.ts";
import type { ChipsScene, FigureScene, MacroScene, PairScene, SceneType, SpotlightScene } from "../recipe/types.ts";
import type { Behind } from "../stage/input.ts";
import type { Format } from "../theme/theme.ts";
import { playMeal, playOpening, playProgress, playSession } from "./live.ts";
import { odometer } from "./odometer.ts";
import { framedWidth, macroLayout, macroShots, phoneHeight, standingWidth } from "./rig.ts";
import type { Framing } from "./rig.ts";

export interface SceneMotion {
  planned: PlannedScene;
  kit: MotionKit;
  /** The frame being composed, for a move measured against it. */
  format: Format;
  lang: Plan["lang"];
  /** The beat of the music or the tempo nearest a moment; the moment itself when the video keeps no time. */
  beat(at: number): number;
  /** Selectors of the scene's parts with this name, in document order; with `item`, those of one screen of a deck. */
  parts(name: string, item?: number): string[];
  /** How far each scrolling screen or list travels, by selector, as measured on the stage. */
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
 * frame. A screen the kit draws live acts meanwhile, and has a third shot that faces it to
 * read what came of it: a meal is shot, recognised and answered; a session has a set
 * logged, the close shot finds the rest that set started running out, and the last shot
 * the next set logged and the tally. Each cut of a session skips ahead in it. The theme
 * says when all of it happens; a recipe may place a session's moments on its track itself.
 *
 * The camera never zooms. The rig is laid out `layout` times the phone's standing size, so
 * the phone looks `size` times that size when the rig stands at `lens * (1 - layout / size)`.
 */
/** Where a phone screen has what it is there to show, as a share of its height. */
function focusShare(mockup: keyof typeof phoneScreens): number {
  const focus = screenFocus[phoneScreens[mockup]];
  return (focus.top + focus.height / 2) / captureSize.height;
}

function spotlight(context: SceneMotion): void {
  const { planned, kit } = context;
  const scene = planned.scene as SpotlightScene;
  const { lens, layout, cut, rise, close, push, light, session: film, meal } = kit.theme.motion.spotlight;
  const start = planned.start;
  const end = context.until;
  // A moment of the scene, given as a share of it, on a frame. To music it moves onto the nearest beat, so the cut lands with the track.
  const onFrame = (share: number) => {
    const at = start + (planned.end - start) * share;
    const beat = context.beat(at);
    return Math.round((beat > start && beat < planned.end ? beat : at) / kit.frame) * kit.frame;
  };
  // The session is the one screen of the phone the kit draws live; the others are captures, and only stand there.
  const live = scene.meal === undefined && phoneScreens[scene.mockup] === "session";
  // The moments a recipe gave the session itself; without them the theme's shares place each one.
  const [logMark, cutMark, restedMark, readMark, nextMark] = live ? planned.marks : [];
  const cutAt = cutMark ?? onFrame(scene.meal !== undefined ? meal.cut : live ? film.cut : cut);
  const foundAt = scene.meal === undefined ? end : onFrame(meal.found);
  // More foods than the card holds, and the list is what there is to read: the app's labels, with room for four, lie over one another.
  const long = context.parts("rows").some((rows) => context.scrolls[rows] !== undefined);
  // A screen that acts has a third shot, which faces it to read what came of it: a meal's answer after its labels, or at once for a long list; a session's tally. A capture ends on its close shot.
  const read = scene.meal !== undefined ? meal.read : live ? film.read : undefined;
  const readAt = read === undefined ? end : (readMark ?? (scene.meal !== undefined && long ? foundAt : onFrame(read.at)));
  const stand = (size: number) => context.format.width * lens * (1 - layout / size);
  // The close shot is measured on the frame's width, so every format reads the same lines of the screen.
  const near = (width: number) => stand((width * context.format.width) / standingWidth(context.format));
  // Brought past its laid-out size the phone would be enlarged pixels, and the close shot soft.
  // A session's tally has to stand whole in any frame, so its shot ends the push no closer than the tally allows.
  const fits = standingWidth(context.format) / (sessionAim.span * context.format.width) - Math.max(0, push.width);
  const readWidth = read === undefined ? 0 : live ? Math.min(read.width, fits) : read.width;
  const widest = Math.max(close.width, readWidth) + Math.max(0, push.width);
  const closest = Math.max(rise.size, (widest * context.format.width) / standingWidth(context.format));
  if (closest > layout) throw new Error(`A spotlight brings the phone to ${closest.toFixed(2)} of its standing size in ${context.format.id}, past motion.spotlight.layout (${layout}).`);

  // Where the screen has what it is there to show, and the detail the close shot reads, as shares of its height.
  const aim = scene.meal !== undefined ? mealAim : { from: light.from, shown: live ? sessionAim.shown : focusShare(scene.mockup), detail: live ? sessionAim.rest : light.close };
  // The light is three screens tall with its pool in the middle: this lays the pool at a share of the screen's height.
  const poolAt = (share: number) => ((share - 0.5) * 100) / 3;
  // The close shot is framed on a detail at `light.close`; a detail elsewhere moves the frame by the difference.
  const lift = (light.close - aim.detail) * 100;
  // A screen that says how far over its detail is has the close shot centred there.
  const side = scene.meal !== undefined ? (0.5 - mealAim.across) * 100 : live ? (0.5 - sessionAim.across) * 100 : close.x;
  // What the third shot reads, as a share of the screen's height.
  const answer = scene.meal !== undefined ? mealAim.answer : sessionAim.tally;

  for (const rig of context.parts("rig")) {
    kit.shot(rig, start, cutAt, { z: stand(rise.size), xPercent: 0, yPercent: rise.drop, rotationY: 0, rotation: 0 }, { z: stand(1), xPercent: 0, yPercent: 0, rotationY: 0, rotation: 0 });
    // The tilt is spent early, so the phone is already upright while the camera is still backing away.
    kit.shot(rig, start, cutAt, { rotationX: rise.tilt }, { rotationX: 0 }, rise.ease);
    kit.shot(
      rig,
      cutAt,
      readAt,
      { z: near(close.width), xPercent: side, yPercent: close.y + lift, rotationX: close.pitch, rotationY: close.yaw, rotation: close.roll },
      { z: near(close.width + push.width), xPercent: side + push.x, yPercent: close.y + push.y + lift, rotationX: close.pitch + push.pitch, rotationY: close.yaw + push.yaw, rotation: close.roll + push.roll },
    );
    if (read !== undefined) {
      // The screen's middle stands at the safe area's; the answer is brought there, and the shot comes round to face it.
      const { format } = context;
      // A long list is hung instead: its card's edge a little over the safe area's top, at any width, so the total is the first thing in it.
      const drop = (format.height - format.safe.top - format.safe.bottom) / 2 + meal.read.head * format.width;
      const level = (width: number) => (long ? (0.5 - mealAim.edge) * 100 - (drop * 100) / phoneHeight(width * format.width) : (0.5 - answer) * 100 + read.y);
      kit.shot(
        rig,
        readAt,
        end,
        { z: near(readWidth), xPercent: read.x, yPercent: level(readWidth), rotationX: read.pitch, rotationY: read.yaw, rotation: read.roll },
        { z: near(readWidth + push.width), xPercent: read.x, yPercent: level(readWidth + push.width) + (long ? 0 : push.y), rotationX: read.pitch * 0.5, rotationY: read.yaw * 0.5, rotation: read.roll * 0.5 },
      );
    }
  }
  for (const pool of context.parts("light")) {
    kit.shot(pool, start, cutAt, { yPercent: poolAt(aim.from), scaleY: 1 }, { yPercent: poolAt(aim.shown), scaleY: light.grow }, light.ease);
    kit.shot(pool, cutAt, readAt, { yPercent: poolAt(aim.detail), scaleY: light.tight }, { yPercent: poolAt(aim.detail + light.slide), scaleY: light.tight });
    // The light lies on the figures and falls off towards what is under them.
    if (read !== undefined) {
      const lit = { yPercent: poolAt(answer + read.light), scaleY: read.open };
      kit.shot(pool, readAt, end, lit, lit);
    }
  }
  // The near end of the phone is soft while it lies back, and sharp by the time it stands.
  for (const floor of context.parts("floor")) kit.shot(floor, start, cutAt, { opacity: 1 }, { opacity: 0 });
  // What only a close lens sees. A layer made visible would show through its hidden scene, so these leave with it.
  for (const near of context.parts("near")) kit.score.window(near, cutAt, end);
  // The shallow focus of the close shot, and the deeper one of a shot that reads.
  for (const soft of context.parts("soft")) kit.score.window(soft, cutAt, readAt);
  for (const deep of context.parts("deep")) kit.score.window(deep, readAt, end);
  // Over a hung card stands what is behind the sheet, the photo and the labels: out of focus.
  if (long) for (const veil of context.parts("veil")) kit.score.window(veil, readAt, end);
  // Grain is new on every frame: the sheet jumps a step each one.
  const frames = Math.round((end - start) / kit.frame);
  for (const grain of context.parts("grain")) kit.shot(grain, start, end, { xPercent: 0, yPercent: 0 }, { xPercent: -31, yPercent: 23 }, `steps(${frames})`);

  // What the screen does meanwhile.
  if (live) {
    // A set is logged while the phone stands whole, and the next once the last shot faces the tally.
    const logs = [logMark ?? onFrame(film.log), nextMark ?? onFrame(film.read.log)];
    // The close shot opens on the last seconds of the rest the first set started; the last shot, once the next set is done.
    const left = restedMark === undefined ? film.left : restedMark - cutAt;
    const rested = session.open.restSeconds - (cutAt - (logs[0] ?? cutAt)) - left;
    playSession(context, { logs, skips: [{ at: cutAt, seconds: rested }, { at: readAt, seconds: film.skip }] });
  } else if (scene.meal !== undefined) {
    // The top of a long list is read first; then the thumb goes down it, a flick every so often, none outlasting the scene.
    const first = (readAt - start) / (planned.end - start) + meal.scroll.wait;
    const flicks = Array.from({ length: meal.scroll.flicks }, (_, index) => onFrame(first + index * meal.scroll.every)).filter((at) => at + mealMotion.flick.duration <= end);
    // The photo is taken while the camera backs away, and answered once it is close.
    playMeal(context, onFrame(meal.shoot), foundAt, flicks);
  }

  kit.sound("spotlight", start);
  kit.sound("cut", cutAt, { gainDb: -6 });
  for (const share of [0.02, 0.4, 0.74]) kit.score.key(start + (planned.end - start) * share);
  kit.score.key(cutAt + kit.frame * 2);
  if (read !== undefined) {
    kit.sound("cut", readAt, { gainDb: -6 });
    kit.score.key(readAt + kit.frame * 2);
  }
  kit.score.key(planned.end - kit.frame * 2);
}

/**
 * One screen from very close. Each shot is a drift from one framing to another, under way
 * on its first frame and cut while still moving: the rig turns about the point of the
 * screen the lens looks at, which is kept at the middle of the safe area, so a framing
 * says where the lens looks and never where the phone is. The band in focus and the pool
 * of light travel with the shot. Meanwhile the screen does its one thing: a set is
 * logged, a meal is shot before the cut and answered after it, or the week's line runs
 * under a lens that follows it and then closes in on where it stopped.
 */
function macro(context: SceneMotion): void {
  const { planned, kit, format } = context;
  const scene = planned.scene as MacroScene;
  const film = kit.theme.motion.macro;
  const start = planned.start;
  const end = context.until;
  // A moment of the scene, given as a share of it, on a frame. To music it moves onto the nearest beat.
  const onFrame = (share: number) => {
    const at = start + (planned.end - start) * share;
    const beat = context.beat(at);
    return Math.round((beat > start && beat < planned.end ? beat : at) / kit.frame) * kit.frame;
  };
  const shots = macroShots(kit.theme, scene.subject);
  const layout = macroLayout(format, shots);
  const lens = format.width * film.lens;
  // The swing stands back from its laid-out size by as much as the framing asks, and never comes past it. It turns about its middle,
  // and the rig slides inside it until the point looked at lies there: so the lens turns about what it looks at, wherever that goes.
  const turns = (framing: Framing) => ({ z: lens * (1 - layout / framedWidth(format, framing)), rotationX: framing.pitch, rotationY: framing.yaw, rotation: framing.roll });
  const looks = (framing: Framing) => ({ xPercent: 50 - framing.x * 100, yPercent: 50 - framing.y * 100 });
  // The light is three screens tall with its pool in the middle: this lays the pool at a share of the screen's height.
  const poolAt = (share: number) => ((share - 0.5) * 100) / 3;
  // The lens looks at the middle of the safe area, so the band is measured from there: turned, and moved along its own normal.
  const centre = { x: (format.safe.left - format.safe.right) / 2, y: (format.safe.top - format.safe.bottom) / 2 };
  const band = (angle: number, at: number) => {
    const turn = (angle * Math.PI) / 180;
    return { rotation: angle, x: centre.x - at * format.width * Math.sin(turn), y: centre.y + at * format.width * Math.cos(turn) };
  };

  const cuts = shots.map((shot, index) => (index === 0 ? start : onFrame(shot.at)));
  const layers = context.parts("plane");
  shots.forEach((shot, index) => {
    const from = cuts[index] ?? start;
    const to = cuts[index + 1] ?? end;
    for (const swing of context.parts("swing")) kit.shot(swing, from, to, turns(shot.from), turns(shot.to), shot.ease);
    for (const rig of context.parts("rig")) kit.shot(rig, from, to, looks(shot.from), looks(shot.to), shot.ease);
    for (const pool of context.parts("light")) kit.shot(pool, from, to, { yPercent: poolAt(shot.light.at), scaleY: shot.light.open }, { yPercent: poolAt(shot.light.to), scaleY: shot.light.open }, shot.ease);
    const layer = layers[index];
    if (layer) {
      kit.score.window(layer, from, to);
      kit.shot(layer, from, to, { ...band(shot.focus.angle, shot.focus.at), scale: 1 }, { ...band(shot.focus.angle, shot.focus.to), scale: shot.focus.grow }, shot.ease);
    }
    if (index > 0 && shot.cut) kit.sound("cut", from, { gainDb: -6 });
    kit.score.key(from + kit.frame * 2);
  });
  // The display's own pixels, which so close a lens sees throughout.
  for (const near of context.parts("near")) kit.score.window(near, start, end);
  // Grain is new on every frame: the sheet jumps a step each one.
  const frames = Math.round((end - start) / kit.frame);
  for (const grain of context.parts("grain")) kit.shot(grain, start, end, { xPercent: 0, yPercent: 0 }, { xPercent: -31, yPercent: 23 }, `steps(${frames})`);

  if (scene.subject === "meal") playMeal(context, onFrame(film.meal.shoot), onFrame(film.meal.found), []);
  else if (scene.subject === "progress") {
    const { drawn, pulses } = film.progress;
    playProgress(context, { from: start, to: onFrame(drawn), pulses: Array.from({ length: pulses.count }, (_, index) => onFrame(pulses.first + index * pulses.every)) });
  } else if (scene.subject === "opening") {
    // The liquid rises at the pace of the lens that follows it, so its surface stays where the lens has it.
    playOpening(context, { from: start, to: onFrame(film.opening.filled), until: end, ease: film.opening.follow.ease });
  } else playSession(context, { logs: [onFrame(film.set.tap)], skips: [] });

  kit.sound("spotlight", start);
  for (const share of [0.4, 0.75]) kit.score.key(start + (planned.end - start) * share);
  kit.score.key(planned.end - kit.frame * 2);
}

/**
 * Two phones under their copy, in the one calm register the engine has: a still piece come
 * alive. After a breath of empty ground the copy comes up a piece at a time and the phones
 * one after the other, each fading in as it rises. Once both stand they hover, one rising
 * as the other comes down, on one slow wave written a quarter at a time, so the last quarter
 * ends with the scene while still under way. Then each screen acts in its turn: a session
 * has a set logged, a meal is shot and answered. Nothing here makes a sound of its own.
 */
function pair(context: SceneMotion): void {
  const { planned, kit } = context;
  const scene = planned.scene as PairScene;
  const { wait, copy, phone, float, act } = kit.theme.motion.pair;
  const start = planned.start;
  const end = context.until;
  const onFrame = (at: number) => Math.round(at * kit.theme.fps) / kit.theme.fps;
  // A moment of the scene, given as a share of it, on a frame. To music it moves onto the nearest beat.
  const moment = (at: number) => {
    const beat = context.beat(at);
    return onFrame(beat > start && beat < planned.end ? beat : at);
  };

  const pieces = [...context.parts("brand"), ...context.parts("line"), ...context.parts("body")];
  pieces.forEach((piece, index) => kit.surface(piece, onFrame(start + wait + index * copy.every), copy));

  const standing = start + wait + (scene.phones.length - 1) * phone.every + phone.duration;
  const hovers = onFrame(Math.max(start + float.starts, standing + kit.frame));
  const quarters = Math.max(1, Math.round((end - hovers) / (float.period / 4)));
  const turn = (step: number) => onFrame(hovers + ((end - hovers) * step) / quarters);
  const acts: number[] = [];

  scene.phones.forEach((show, index) => {
    const parts = (name: string) => context.parts(name, index);
    for (const body of parts("phone")) kit.surface(body, onFrame(start + wait + index * phone.every), phone);

    // The first lands at its lowest and the next at its highest, and they change places. Neither goes under where it was laid out.
    const level = (step: number) => Math.round(float.travel * (Math.cos((step / 2 + index) * Math.PI) - 1) * 50) / 100;
    for (const body of parts("float")) {
      if (end - hovers < kit.frame * 2) kit.score.set(body, start, { y: level(0) }, { y: level(0) });
      else for (let step = 0; step < quarters; step += 1) kit.shot(body, turn(step), turn(step + 1), { y: level(step) }, { y: level(step + 1) }, step % 2 === 0 ? "sine.in" : "sine.out");
    }

    const at = moment(start + (planned.end - start) * (act.first + index * act.every));
    const acting = { ...context, parts };
    if (show.meal !== undefined) {
      // The line sweeps the photo a leg or so, and the answer comes.
      const found = Math.min(moment(at + act.legs * mealMotion.sweep.leg), end);
      playMeal(acting, at, found, []);
      acts.push(at + mealMotion.sweep.leg / 2, found + mealMotion.card.duration + mealMotion.label.duration);
    } else if (phoneScreens[show.mockup] === "session") {
      playSession(acting, { logs: [at], skips: [] });
      acts.push(at + 0.5);
    }
  });

  kit.score.key(start + wait + phone.every * 2);
  for (let step = 0; step < quarters; step += 1) kit.score.key(turn(step));
  for (const at of acts) if (at < planned.end - kit.frame * 2) kit.score.key(at);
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

export const sceneMotions: Record<SceneType, (context: SceneMotion) => void> = { slam, phrase, statement, versus, product, screens, chips, figure, spotlight, macro, pair, signoff };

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
    case "insert":
      // The renderer shows the shot for its window; the camera keeps pushing in on it until the cut back.
      kit.shot(`#insert-${id}`, start, end, { scale: 1 }, { scale: kit.theme.motion.insert.scale });
      // A sample, not a key: the caption of the word it cuts in on is still arriving, and a cover must be settled.
      kit.score.sample(start + kit.frame);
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
