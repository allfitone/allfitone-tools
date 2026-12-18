/**
 * What the compositor promises the renderer: a timeline that shows the same frame however
 * it is seeked, CSS that cannot move on its own, and geometry that keeps a face in frame.
 * Rendering itself is checked by building a video; these run anywhere.
 */

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { mealMotion } from "@allfitone-tools/brand-kit/mockups/meal.ts";
import { clockLabel, clockParts, clockPlaces, placeDigits, session, sessionAfter, sessionNext, sessionRest } from "@allfitone-tools/brand-kit/mockups/session.ts";

import { cleanCss } from "../src/compose/css.ts";
import { captionTop, faceAtZoom, fitPlate } from "../src/compose/frame.ts";
import { writeProject } from "../src/compose/project.ts";
import { keyMoments, shownMoments, writeScore } from "../src/compose/score.ts";
import { compileTimeline } from "../src/compose/timeline.ts";
import { MotionKit } from "../src/motion/kit.ts";
import { Score } from "../src/motion/score.ts";
import { noGrid, tempoGrid } from "../src/recipe/clock.ts";
import { planVideo } from "../src/recipe/plan.ts";
import { parseRecipe } from "../src/recipe/schema.ts";
import { dealChips } from "../src/scenes/chips.ts";
import { overlayMotion } from "../src/scenes/motion.ts";
import { odometer } from "../src/scenes/odometer.ts";
import { formatOf, parseTheme } from "../src/theme/theme.ts";

const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { theme } = parseTheme(JSON.parse(readFileSync(path.join(toolRoot, "style/theme.json"), "utf8")));
assert.ok(theme);

test("a timeline states every opening state and never renders a tween early", () => {
  const score = new Score();
  score.window("#s1", 0, 2);
  score.window("#s2", 2, null);
  score.tween("#s2-line-1", 2, 0.3, { xPercent: 118, opacity: 0 }, { xPercent: 0, opacity: 1 }, "expo.out");
  const source = compileTimeline(score, { id: "main", duration: 4 });

  // A change at second 0 is the opening state, not a timeline entry.
  assert.match(source, /gsap\.set\("#s1", \{[^}]*visibility: ?"visible"/);
  assert.match(source, /gsap\.set\("#s2", \{[^}]*visibility: ?"hidden"/);
  assert.match(source, /gsap\.set\("#s2-line-1", \{[^}]*xPercent: ?118/);
  assert.ok(source.indexOf("gsap.set") < source.indexOf("gsap.timeline"));
  for (const line of source.split("\n").filter((entry) => entry.startsWith("tl.fromTo") || entry.startsWith("tl.set"))) {
    assert.match(line, /immediateRender: ?false/, line);
  }
  assert.match(source, /tl\.to\(\{\}, \{ ?duration: ?0\.001 ?\}, 3\.999\)/);
  assert.match(source, /window\.__timelines\["main"\] = tl;/);
});

const named = (name: string, count: number) => Array.from({ length: count }, (_, index) => `#${name}-${index}`);

/** The parts of a filmed session, as the stage would name them for a screen drawn live. */
function sessionParts(): Record<string, string[]> {
  const sets = session.watched.length;
  const digits = (places: number) => Array.from({ length: places }, (_, fromLast) => placeDigits(fromLast)).reduce((sum, count) => sum + count, 0);
  const counts = {
    ...{ rig: 1, light: 2, floor: 2, near: 4, deep: 2, grain: 1, halo: 1, bar: 1 },
    ...{ clock: digits(clockPlaces.session), volume: sets + 1, count: sets + 1 },
    ...{ tint: sets, "tick-off": sets, "tick-on": sets, ring: sets, ground: sets * 3, dim: sets * 4 },
    ...{ "rest-dock": 2, "rest-bar": 2, arc: 2, cap: 1, "rest-beat": 1, "rest-clock": digits(clockPlaces.rest), "rest-next": sets, "rest-go": sets, "rest-phrase": 1 },
  };
  return Object.fromEntries(Object.entries(counts).map(([name, count]) => [name, named(name, count)]));
}

test("a filmed session acts: a set is logged and rested from, the film skips to the rest's end and to the next set, and it ends where its capture stands", () => {
  const seconds = 17;
  const { recipe } = parseRecipe({ lang: "es", formats: ["portrait"], scenes: [{ type: "spotlight", mockup: "space-session", duration: seconds }] });
  assert.ok(recipe);
  const { plan } = planVideo(recipe, { grid: noGrid, fps: theme.fps });
  const scene = plan?.scenes[0];
  assert.ok(plan && scene);

  const sets = session.watched.length;
  const parts = { [scene.id]: sessionParts() };
  const score = writeScore(plan, theme, formatOf(theme, "portrait"), { parts, scrolls: {}, stacks: {} });

  const frame = 1 / theme.fps;
  /** Whether a part a tool windows is on screen at a moment. */
  const shows = (target: string, at: number): boolean => {
    const turns = score.tweens.filter((tween) => tween.target === target && tween.to.visibility !== undefined && tween.at <= at + 1e-9).sort((one, other) => one.at - other.at);
    return turns.at(-1)?.to.visibility === "visible";
  };
  /** The time a clock reads at a moment, in seconds, or nothing unless each of its places shows one digit. */
  const reads = (name: string, places: number, at: number): number | undefined => {
    const shown: number[] = [];
    let before = 0;
    for (let fromLast = places - 1; fromLast >= 0; fromLast -= 1) {
      const lit = Array.from({ length: placeDigits(fromLast) }, (_, digit) => digit).filter((digit) => shows(`#${name}-${before + digit}`, at));
      if (lit.length !== 1) return undefined;
      shown.push(lit[0] ?? 0);
      before += placeDigits(fromLast);
    }
    const [units = 0, tens = 0, minutes = 0, tenMinutes = 0] = shown.reverse();
    return (tenMinutes * 10 + minutes) * 60 + tens * 10 + units;
  };
  const cuesOf = (sfx: string) => score.cues.filter((cue) => cue.sfx === sfx).map((cue) => cue.at);

  // A set is logged while the phone stands whole, and the next once the last shot faces the tally, with time left to read it.
  const { session: film } = theme.motion.spotlight;
  const cutAt = Math.round((seconds * film.cut) / frame) * frame;
  const readAt = Math.round((seconds * film.read.at) / frame) * frame;
  const logs = named("tint", sets).map((target) => {
    const tints = score.tweens.filter((tween) => tween.target === target).map((tween) => tween.at);
    assert.equal(tints.length, 1, target);
    return tints[0] ?? 0;
  });
  const [first = 0, second = 0] = logs;
  assert.ok(first < cutAt && second > readAt && second < seconds - 1, `${first}, ${second}`);
  for (const at of logs) assert.ok(cuesOf(theme.sound.cues.log).includes(at), `a log is heard at ${at}`);

  // The clock shows one time on every frame, never runs back, and ends on the capture's.
  const times = Array.from({ length: Math.round(seconds / frame) }, (_, index) => reads("clock", clockPlaces.session, (index + 0.5) * frame));
  times.forEach((time, index) => assert.ok(time !== undefined && time >= (times[index - 1] ?? 0), `frame ${index}: ${time}`));
  assert.equal(times.at(-1), session.seconds);
  assert.equal(clockLabel(session.seconds), "25:35");
  assert.deepEqual(clockParts(session.seconds, clockPlaces.session), [2, 15, 23, 31]);
  assert.deepEqual(clockParts(session.open.restSeconds, clockPlaces.rest), [1, 13, 16]);

  // The rest the first set starts counts down from the exercise's own, and is over when the session's clock says so: the cut skips to its last seconds.
  const rest = session.open.restSeconds;
  const [rested = 0] = score.cues.filter((cue) => cue.sfx === theme.sound.cues.rested && cue.at > cutAt).map((cue) => cue.at);
  assert.ok(Math.abs(rested - (cutAt + film.left)) < 1e-9, String(rested));
  const clockAt = (at: number) => reads("clock", clockPlaces.session, at + frame / 2) ?? 0;
  assert.equal(clockAt(rested) - clockAt(first), rest);
  assert.equal(reads("rest-clock", clockPlaces.rest, first + frame / 2), rest);
  assert.equal(reads("rest-clock", clockPlaces.rest, cutAt + frame / 2), Math.ceil(film.left));
  assert.equal(reads("rest-clock", clockPlaces.rest, rested - frame / 2), 1);
  // Each of the final seconds the film sees arrive beats, and is heard.
  const beats = score.tweens.filter((tween) => tween.target === "#rest-beat-0" && tween.from.scale === 1).map((tween) => tween.at);
  assert.equal(beats.length, Math.ceil(film.left) - 1);
  assert.deepEqual(cuesOf(theme.sound.cues.countdown).filter((at) => beats.includes(at)), beats);
  assert.ok(shows("#rest-dock-0", first + frame / 2) && shows("#rest-next-0", first + frame / 2));
  assert.ok(!shows("#rest-dock-0", first - frame / 2), "no rest before a set is logged");

  // The ring holds what is left: whole as the rest starts, empty as it ends.
  const turnsOf = (target: string) => score.tweens.filter((tween) => tween.target === target && tween.from.rotation !== undefined).sort((one, other) => one.at - other.at);
  assert.deepEqual([turnsOf("#arc-0")[0]?.from.rotation, turnsOf("#arc-1")[0]?.from.rotation, turnsOf("#cap-0")[0]?.from.rotation], [180, 180, 360]);
  const closing = turnsOf("#cap-0").find((tween) => Math.abs(tween.at + tween.duration - rested) < 1e-9);
  assert.ok(closing && Math.abs(Number(closing.to.rotation)) < 1e-9, "the ring is empty as the rest ends");

  // Over, the bar says so until the next cut, and the counting one is gone until the next set starts its own rest.
  assert.ok(shows("#rest-dock-1", rested + frame / 2) && shows("#rest-go-0", rested + frame / 2) && !shows("#rest-dock-0", rested + frame / 2));
  assert.ok(!shows("#rest-dock-1", readAt + frame / 2) && !shows("#rest-dock-0", second - frame / 2));
  assert.equal(reads("rest-clock", clockPlaces.rest, second + frame / 2), rest);
  // What comes next opens the rest, and the phrase takes over for its middle.
  assert.ok(shows("#rest-next-1", second + 1) && !shows("#rest-next-0", second + 1) && !shows("#rest-phrase-0", second + 1));
  assert.ok(shows("#rest-phrase-0", second + sessionRest.opening + 1) && !shows("#rest-next-1", second + sessionRest.opening + 1));
  assert.equal(sessionNext(1), session.open.name);
  assert.equal(sessionNext(sets), session.closed[0]?.name);

  // The bar moves on from set to set and stops where the capture has it.
  const bar = score.tweens.filter((tween) => tween.target === "#bar-0").map((tween) => [tween.from.scaleX, tween.to.scaleX]);
  assert.deepEqual(bar, session.watched.map((_, index) => [sessionAfter(index).done / session.planned, sessionAfter(index + 1).done / session.planned]));
  assert.deepEqual(sessionAfter(sets), { done: session.done, volumeKg: session.volumeKg });

  // A figure that is still to come opens hidden, and nothing moves after the scene has left.
  const source = compileTimeline(score, { id: "main", duration: plan.duration });
  assert.match(source, /gsap\.set\("#volume-0", \{[^}]*opacity: ?1/);
  assert.match(source, new RegExp(`gsap\\.set\\("#volume-${sets}", \\{[^}]*opacity: ?0`));
  for (const tween of score.tweens) assert.ok(tween.at >= 0 && tween.at + tween.duration <= seconds + 1e-9, tween.target);

  // A close shot that brings the phone past its laid-out size would enlarge pixels, and is refused.
  const wide = structuredClone(theme);
  wide.motion.spotlight.close.width = 2;
  assert.throws(() => writeScore(plan, wide, formatOf(wide, "portrait"), { parts, scrolls: {}, stacks: {} }), /past motion\.spotlight\.layout/);
});

test("a recipe places a filmed session's moments on its track, and a second off the beat is seen but not heard", () => {
  const filmed = (bpm: number) => {
    const moments = { log: { beat: 8 }, cut: { beat: 12 }, rested: { beat: 16 }, read: { beat: 18 }, next: { beat: 20 } };
    const { recipe } = parseRecipe({ lang: "es", formats: ["portrait"], tempo: { bpm }, scenes: [{ type: "spotlight", mockup: "space-session", duration: { beats: 28 }, moments }] });
    assert.ok(recipe);
    const { plan, errors } = planVideo(recipe, { grid: tempoGrid(bpm), fps: theme.fps });
    assert.deepEqual(errors, []);
    const scene = plan?.scenes[0];
    assert.ok(plan && scene);
    const score = writeScore(plan, theme, formatOf(theme, "portrait"), { parts: { [scene.id]: sessionParts() }, scrolls: {}, stacks: {} });
    const heard = (sfx: string) => score.cues.filter((cue) => cue.sfx === sfx && cue.at > 0).map((cue) => cue.at).sort((one, other) => one - other);
    return { marks: scene.marks, score, heard };
  };

  // At 120 a beat is half a second: the moments fall on whole seconds, and so does the rest's last one.
  const even = filmed(120);
  assert.deepEqual(even.marks, [4, 6, 8, 9, 10]);
  assert.deepEqual(even.score.tweens.filter((tween) => tween.target === "#tint-0" || tween.target === "#tint-1").map((tween) => tween.at), [4, 10]);
  // The cut, the rest over and the cut to the tally; then both sets and the one second the close shot counts.
  assert.deepEqual(even.heard(theme.sound.cues.cut), [6, 8, 9]);
  assert.deepEqual(even.heard(theme.sound.cues.log), [4, 7, 10]);

  // At another tempo the same beats fall elsewhere, and the seconds of the rest fall off them: its number still beats, unheard.
  const odd = filmed(97.92);
  const frame = 1 / theme.fps;
  odd.marks.forEach((at, index) => assert.ok(Math.abs(at - ([8, 12, 16, 18, 20][index] ?? 0) * (60 / 97.92)) <= frame / 2 + 1e-9, String(at)));
  const [log = 0, , rested = 0, , next = 0] = odd.marks;
  assert.deepEqual(odd.heard(theme.sound.cues.log), [log, next]);
  const beats = odd.score.tweens.filter((tween) => tween.target === "#rest-beat-0" && tween.from.scale === 1).map((tween) => tween.at);
  assert.deepEqual(beats.map((at) => Math.round(rested - at)), [2, 1]);
});

test("a pair comes up softly, hovers one phone against the other until it ends, and each phone acts with its own parts", () => {
  const seconds = 10;
  const { recipe, errors } = parseRecipe({ lang: "es", formats: ["portrait"], scenes: [{ type: "pair", tone: "chalk", title: ["Uno", "Dos"], body: "Tres.", phones: [{ mockup: "space-session" }, { meal: "rice-bowl" }], duration: seconds }] });
  assert.deepEqual(errors, []);
  assert.ok(recipe);
  const { plan } = planVideo(recipe, { grid: noGrid, fps: theme.fps });
  const scene = plan?.scenes[0];
  assert.ok(plan && scene);

  const meal = { feed: 1, camera: 1, shutter: 1, looking: 1, sweep: 1, spinner: 1, open: 1, found: 2, label: 3, card: 1, rows: 1 };
  const parts: Record<string, Record<string, string[]>> = {
    [scene.id]: { brand: ["#brand"], line: ["#line-0", "#line-1"], body: ["#body"] },
    [`${scene.id}-i0`]: { ...sessionParts(), phone: ["#left"], float: ["#left-float"] },
    [`${scene.id}-i1`]: { ...Object.fromEntries(Object.entries(meal).map(([name, count]) => [name, named(name, count)])), phone: ["#right"], float: ["#right-float"] },
  };
  const score = writeScore(plan, theme, formatOf(theme, "portrait"), { parts, scrolls: {}, stacks: {} });
  const { pair } = theme.motion;
  const frame = 1 / theme.fps;
  const onFrame = (at: number) => Math.abs(at * theme.fps - Math.round(at * theme.fps)) < 1e-6;
  const moves = (target: string, property: "opacity" | "y") => score.tweens.filter((tween) => tween.target === target && property in tween.to).sort((one, other) => one.at - other.at);
  /** When a piece starts to surface: it fades in from nothing as it comes up into place, both from the same frame. */
  const surfaces = (target: string, travel: number): number => {
    const [fade, ...fades] = moves(target, "opacity");
    const [rise, ...rises] = moves(target, "y");
    assert.ok(fade && rise && fades.length === 0 && rises.length === 0, target);
    assert.deepEqual([fade.from.opacity, fade.to.opacity, rise.from.y, rise.to.y], [0, 1, travel, 0], target);
    assert.equal(fade.at, rise.at, target);
    assert.ok(onFrame(fade.at), target);
    return fade.at;
  };

  // After a breath of empty ground the copy comes up in reading order, and the left phone before the right one.
  const copy = ["#brand", "#line-0", "#line-1", "#body"].map((target) => surfaces(target, pair.copy.travel));
  assert.ok((copy[0] ?? 0) >= pair.wait - frame);
  copy.slice(1).forEach((at, index) => assert.ok(at > (copy[index] ?? 0), `copy piece ${index + 1}`));
  const [left = 0, right = 0] = ["#left", "#right"].map((target) => surfaces(target, pair.phone.travel));
  assert.ok(Math.abs(right - left - pair.phone.every) < frame, `${left} ${right}`);

  // They hover from the moment both stand to the last frame, without a gap or a jump, each a mirror of the other.
  const [low = [], high = []] = ["#left-float", "#right-float"].map((target) => moves(target, "y"));
  assert.ok(low.length > 1 && low.length === high.length);
  assert.ok((low[0]?.at ?? 0) >= right + pair.phone.duration);
  low.forEach((quarter, index) => {
    const other = high[index];
    assert.ok(other && other.at === quarter.at && other.duration === quarter.duration, `quarter ${index}`);
    assert.ok(onFrame(quarter.at), `quarter ${index}`);
    if (index > 0) {
      const before = low[index - 1];
      assert.ok(before && Math.abs(before.at + before.duration - quarter.at) < 1e-9 && before.to.y === quarter.from.y, `quarter ${index}`);
    }
    // One rises as much as the other comes down, and neither goes under where it was laid out.
    for (const end of [quarter.from, quarter.to]) assert.ok(Number(end.y) <= 1e-9 && Number(end.y) >= -pair.float.travel - 1e-9);
    assert.ok(Math.abs(Number(quarter.from.y) + Number(other.from.y) + pair.float.travel) < 1e-9, `quarter ${index}`);
    assert.ok(Math.abs(Number(quarter.to.y) + Number(other.to.y) + pair.float.travel) < 1e-9, `quarter ${index}`);
  });
  assert.equal(Number(low[0]?.from.y), 0);
  const last = low.at(-1);
  assert.ok(last && Math.abs(last.at + last.duration - seconds) < 1e-9);

  // The session has one set logged, and the meal is shot after it and answered a leg of the line later: each is heard.
  const logs = named("tint", session.watched.length).flatMap((target) => score.tweens.filter((tween) => tween.target === target).map((tween) => tween.at));
  assert.equal(logs.length, 1);
  const turns = (target: string) => score.tweens.filter((tween) => tween.target === target && "visibility" in tween.to).map((tween) => [tween.at, tween.to.visibility]);
  const shoot = Number(turns("#camera-0")[1]?.[0]);
  const found = Number(turns("#looking-0")[1]?.[0]);
  const [log = 0] = logs;
  assert.ok(log > right + pair.phone.duration && shoot > log && Math.abs(found - shoot - pair.act.legs * mealMotion.sweep.leg) < frame && found < seconds - 2, `${log} ${shoot} ${found}`);
  for (const at of [log, shoot, found]) assert.ok(onFrame(at), String(at));
  const cuesOf = (sfx: string) => score.cues.filter((cue) => cue.sfx === sfx).map((cue) => cue.at);
  assert.ok(cuesOf(theme.sound.cues.log).includes(log) && cuesOf(theme.sound.cues.shutter).includes(shoot) && cuesOf(theme.sound.cues.found).includes(found));
  // The arrivals and the hover are silent: nothing is heard before the first set.
  assert.ok(score.cues.every((cue) => cue.at >= log));

  // Every format hears and checks the same moments, and nothing moves after the scene has left.
  const square = writeScore(plan, theme, formatOf(theme, "square"), { parts, scrolls: {}, stacks: {} });
  assert.deepEqual(square.keys, score.keys);
  assert.deepEqual(square.cues, score.cues);
  for (const tween of score.tweens) assert.ok(tween.at >= 0 && tween.at + tween.duration <= seconds + 1e-9, tween.target);
});

test("the camera pushes in on an insert for as long as it is on screen, silently, and its first frame is a sample, not a key", () => {
  assert.ok(theme);
  const score = new Score();
  const insert = { type: "insert", at: 2, duration: 2.5, file: "C0101.MP4" } as const;
  overlayMotion({ id: "o2", overlay: insert, start: 2, end: 4.5 }, { kit: new MotionKit(score, theme), parts: () => [] });
  assert.deepEqual(score.tweens, [{ target: "#insert-o2", at: 2, duration: 2.5, from: { scale: 1 }, to: { scale: theme.motion.insert.scale }, ease: "none" }]);
  assert.deepEqual(score.cues, []);
  assert.deepEqual(score.samples, [2 + 1 / theme.fps]);
  assert.deepEqual(score.keys, []);
});

/** A take of six seconds that says two words, and the plan of a recipe laid over it. */
const takePlan = (footage: Record<string, unknown>, overlays: unknown[], captions: { from: number; to: number; text: string }[] = []) => {
  const { recipe } = parseRecipe({ lang: "es", formats: ["vertical"], footage: { kind: "take", file: "take.mp4", ...footage }, scenes: [], overlays });
  assert.ok(recipe);
  const words = [{ text: "Entreno", start: 0.3, end: 0.8 }, { text: "aquí.", start: 0.8, end: 1.3 }];
  const { plan } = planVideo(recipe, { grid: noGrid, fps: theme.fps, plate: { duration: 6, words, captions } });
  assert.ok(plan);
  return plan;
};

test("snapshot shows an insert from its first frame, but the cover waits for the first settled moment", () => {
  // The shot cuts in on the take's first word, while that word's caption is still arriving.
  const plan = takePlan({}, [{ type: "insert", at: { word: "Entreno" }, duration: 1.5, file: "C0101.MP4" }], [{ from: 0, to: 1, text: "Entreno aquí." }]);
  const score = writeScore(plan, theme, formatOf(theme, "vertical"), { parts: {}, scrolls: {}, stacks: {} });
  const [cutIn, settled] = [10 / theme.fps, 13 / theme.fps];
  assert.deepEqual(keyMoments(score, plan), [settled]);
  assert.deepEqual(shownMoments(score, plan), [cutIn, settled]);

  // With no caption to wait for, the cover falls back to the middle of the take, as footage alone does.
  const bare = takePlan({ captions: false }, [{ type: "insert", at: 1, duration: 1.5, file: "C0101.MP4" }]);
  assert.deepEqual(keyMoments(writeScore(bare, theme, formatOf(theme, "vertical"), { parts: {}, scrolls: {}, stacks: {} }), bare), [3]);
});

test("an insert paints over the plate, and a format that crops it shows the band that holds its focus", async () => {
  const folder = mkdtempSync(path.join(os.tmpdir(), "afo-video-"));
  try {
    const shot = path.join(folder, "shot.mp4");
    writeFileSync(shot, "");
    const inserts = [
      { id: "o1", file: shot, start: 1, end: 2.5, focus: { x: 0.5, y: 0.5 } },
      { id: "o2", file: shot, start: 3, end: 4.5, focus: { x: 0.25, y: 0.1 } },
    ];
    const frozen = { layers: { behind: "", front: "", scenes: "", fx: "" }, css: "", parts: {}, scrolls: {}, stacks: {} };
    const project = path.join(folder, "square");
    await writeProject({ folder: project, stage: "main", plan: takePlan({ captions: false }, []), format: formatOf(theme, "square"), theme, frozen, styles: { css: "", fonts: new Map() }, score: new Score(), plate: shot, inserts, maxZoom: 1 });
    const html = readFileSync(path.join(project, "index.html"), "utf8");
    assert.match(html, /<video id="insert-o1"[^>]* style="object-position: 50\.00% 50\.00%"/);
    assert.match(html, /<video id="insert-o2"[^>]* style="object-position: 25\.00% 10\.00%"/);
    assert.ok(html.indexOf('id="plate"') < html.indexOf('id="insert-o1"') && html.indexOf('id="insert-o1"') < html.indexOf('class="layer"'));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("a tween must say where it starts, and may only move what the renderer can seek", () => {
  const score = new Score();
  assert.throws(() => score.tween("#a", 0, 1, {}, { opacity: 1 }), /no starting opacity/);
  assert.throws(() => score.tween("#a", 0, 1, { width: 0 } as never, { width: 10 } as never), /not a property/);
  // A timeline takes the point a target turns about at once: one that changed would make the target jump, so it may only be stated.
  assert.throws(() => score.tween("#a", 0, 1, { rotation: 0, transformOrigin: "0% 0%" }, { rotation: 9, transformOrigin: "50% 50%" }), /moves its transformOrigin/);
  score.tween("#a", 0, 1, { scaleX: 0, transformOrigin: "0% 50%" }, { scaleX: 1, transformOrigin: "0% 50%" });
});

test("compiled CSS loses everything that would move without the timeline", () => {
  const css = [
    "@keyframes spin { from { rotate: 0deg } to { rotate: 360deg } }",
    ".a { color: red; transition: opacity .2s ease; animation: spin 1s infinite; }",
    ".b { transition-duration: .3s; }",
  ].join("\n");
  const cleaned = cleanCss(css, { serverUrl: "http://localhost:5320", roots: [toolRoot] }).css;
  assert.doesNotMatch(cleaned, /@keyframes/);
  assert.doesNotMatch(cleaned, /transition/);
  assert.doesNotMatch(cleaned, /animation/);
  assert.match(cleaned, /color: ?red/);
});

test("a count opens on its starting figure, with no leading zero, and settles on its value", () => {
  const opening = (columns: ReturnType<typeof odometer>) => columns.map((column) => (column.kind === "roll" ? column.glyphs[0] : column.glyph)).join("");
  const settled = (columns: ReturnType<typeof odometer>) => columns.map((column) => (column.kind === "roll" ? column.glyphs.at(-1) : column.glyph)).join("");

  const columns = odometer(0, 184, "es", 2);
  assert.equal(opening(columns), "0");
  assert.equal(settled(columns), "184");

  // A figure that grows a separator opens without it, and without the zeros beside it.
  const thousands = odometer(0, 1200, "es", 1);
  assert.equal(opening(thousands), "0");
  assert.equal(settled(thousands), "1.200");

  const near = odometer(90, 95, "es", 0);
  assert.equal(opening(near), "90");
  assert.equal(settled(near), "95");
  assert.deepEqual(near[0], { kind: "roll", glyphs: ["9"] });
  assert.ok(odometer(184, 184, "es", 2).every((column) => column.kind === "still"));
});

test("chips are dealt into rows that outrun the frame, with the highlight once, in the middle", () => {
  const items = ["Objetivos", "Marcas personales", "Logros", "Historial"];
  const run = (labels: string[]) => labels.reduce((sum, label) => sum + label.length + 2, 0);
  const rows = dealChips(items, "Historial", 5);
  assert.equal(rows.length, 5);
  rows.forEach((row, index) => {
    assert.ok(![...row.chips, ...(row.key?.after ?? [])].includes("Historial"), "the highlight is not dealt");
    assert.equal(row.key !== undefined, index === 2);
    assert.ok(run(row.chips) + run(row.key?.after ?? []) >= 64, "long enough to cross the frame");
  });
  assert.equal(rows[2]?.key?.label, "Historial");
  // Rows start at different points of the list, so two of them never read the same.
  assert.notEqual(rows[0]?.chips[0], rows[1]?.chips[0]);
  assert.ok(dealChips(items, undefined, 3).every((row) => row.key === undefined));
});

test("a cropped format keeps the face in frame and tells ffmpeg the same crop", () => {
  const face = { x: 0.3, y: 0.18, width: 0.4, height: 0.22 };
  for (const id of ["vertical", "portrait", "square"] as const) {
    const format = formatOf(theme, id);
    const fit = fitPlate(format, face);
    assert.ok(fit.face, id);
    assert.ok(fit.face.top >= 0 && fit.face.top + fit.face.height <= format.height, `${id}: face inside the frame`);
    assert.ok(fit.offset.y >= 0 && fit.offset.y + format.height <= fit.scaled.height, `${id}: crop inside the plate`);
    assert.equal(fit.scaled.width % 2, 0);
    assert.equal(fit.scaled.height % 2, 0);
  }
  assert.deepEqual(fitPlate(formatOf(theme, "vertical"), face).offset, { x: 0, y: 0 });
});

test("captions move under the chin when the crop brings the face down to them", () => {
  const face = { x: 0.3, y: 0.18, width: 0.4, height: 0.22 };
  const vertical = formatOf(theme, "vertical");
  assert.equal(captionTop(vertical, theme.captions, null), Math.round(theme.captions.position * vertical.height));

  const square = formatOf(theme, "square");
  const zoomed = faceAtZoom(square, fitPlate(square, face), theme.motion.zoom.scale);
  assert.ok(zoomed);
  const top = captionTop(square, theme.captions, zoomed);
  assert.ok(top - theme.captions.size * 0.64 > zoomed.top + zoomed.height, "the caption's box starts below the face");
  assert.ok(top + theme.captions.size * 0.64 <= square.height - square.safe.bottom, "and stays in the safe area");
});
