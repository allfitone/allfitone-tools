/**
 * What a filmed meal promises: every figure on the screen comes from the recogniser's saved
 * answer, worked out the way the app works it out, and the screen is played in the order
 * the app plays it. None of this needs a browser or the studio folder.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { labelArea, mealLabels, mealMoment, mealMotion, mealTotals, placeLabels, readRecognition } from "@allfitone-tools/brand-kit/mockups/meal.ts";

import { writeScore } from "../src/compose/score.ts";
import { compileTimeline } from "../src/compose/timeline.ts";
import { mealNames } from "../src/meals.ts";
import { musicGrid, noGrid } from "../src/recipe/clock.ts";
import type { Grid } from "../src/recipe/clock.ts";
import { planVideo } from "../src/recipe/plan.ts";
import type { Span } from "../src/recipe/types.ts";
import { parseRecipe, publishedStrings } from "../src/recipe/schema.ts";
import { formatOf, parseTheme } from "../src/theme/theme.ts";

const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const parsed = parseTheme(JSON.parse(readFileSync(path.join(toolRoot, "style/theme.json"), "utf8")));
assert.ok(parsed.theme);
const theme = parsed.theme;

/** An answer in the recogniser's shape: a rice bowl seen as two foods. */
const answer = {
  dish: null,
  model: "a-model",
  items: [
    { name: "arroz blanco", units: 1, grams: 180, confidence: 0.9, at: { x: 0.5, y: 0.6 }, icon: "grain", estimate: { energy: 234, protein: 4.3, carbohydrates: 50.76, fat: 0.5 } },
    { name: "pollo a la plancha", units: 1, grams: 120.5, confidence: 0.8, at: { x: 0.45, y: 0.55 }, icon: "an-icon-nobody-drew", estimate: { energy: 198, protein: 37.24, carbohydrates: 0, fat: 4.3 } },
  ],
};

test("a recognition is read as the app shows it: named, weighed and added to a tenth", () => {
  const foods = readRecognition(answer);
  assert.deepEqual(
    foods.map((food) => [food.name, food.portion, food.energy, food.icon]),
    [
      ["Arroz blanco", "180 g", 234, "grain"],
      // A group the design system has no icon for wears the app's generic one.
      ["Pollo a la plancha", "120,5 g", 198, "nutrition"],
    ],
  );
  assert.deepEqual(mealTotals(foods), { energy: 432, protein: 41.5, carbohydrates: 50.8, fat: 4.8 });

  // An answer with a figure missing is refused whole, naming what is wrong.
  const broken = structuredClone(answer);
  delete (broken.items[1]?.estimate as Record<string, unknown>).energy;
  assert.throws(() => readRecognition(broken), /items\[1\]\.estimate\.energy/);
  assert.throws(() => readRecognition({ items: [] }), /holds no items/);
});

test("labels stand where the model pointed, inside their area, one under another", () => {
  // The app's own case: three foods seen close together near the bottom of the area.
  const spots = placeLabels(
    [
      { x: 0.5, y: 0.75 },
      { x: 0.43, y: 0.48 },
      { x: 0.39, y: 0.42 },
    ],
    { width: 370, height: 267.3 },
    { width: 200, height: 52 },
    8,
  );
  const rounded = spots.map((spot) => [Math.round(spot.left * 10) / 10, Math.round(spot.top * 10) / 10]);
  assert.deepEqual(rounded, [
    [170, 215.3],
    [159.1, 172.3],
    [144.3, 112.3],
  ]);

  const placed = mealLabels(readRecognition(answer));
  for (const spot of placed) assert.ok(spot.left >= 0 && spot.left <= labelArea.width - 200 && spot.top >= 0 && spot.top <= labelArea.height - 52, JSON.stringify(spot));
});

test("a spotlight films a screen or a meal, and a meal is named as its files are", () => {
  const filmed = (scene: Record<string, unknown>) => parseRecipe({ lang: "es", formats: ["portrait"], scenes: [{ type: "spotlight", duration: 16, ...scene }] });
  const { recipe, errors } = filmed({ meal: "rice-bowl" });
  assert.deepEqual(errors, []);
  assert.ok(recipe);
  assert.deepEqual(mealNames(recipe), ["rice-bowl"]);
  assert.match(filmed({ meal: "rice-bowl", mockup: "space-food" }).errors.join("\n"), /scenes\[0\]\.mockup: a spotlight films a mockup or a meal, not both/);
  assert.match(filmed({ meal: "Rice Bowl.jpeg" }).errors.join("\n"), /scenes\[0\]\.meal: expected the name of a picture/);
  const session = filmed({ mockup: "space-session" }).recipe;
  assert.ok(session);
  assert.deepEqual(mealNames(session), []);

  // A meal may be filmed at an hour; a screen has none to give.
  const lunch = filmed({ meal: "rice-bowl", hour: "12:30" });
  assert.deepEqual(lunch.errors, []);
  const taken = lunch.recipe?.scenes[0];
  assert.ok(taken?.type === "spotlight" && taken.meal === "rice-bowl" && taken.hour === "12:30");
  assert.ok(recipe.scenes[0] && !("hour" in recipe.scenes[0]));
  assert.match(filmed({ meal: "rice-bowl", hour: "12:30 p. m." }).errors.join("\n"), /scenes\[0\]\.hour: expected an hour of twenty-four/);
  assert.match(filmed({ meal: "rice-bowl", hour: "24:00" }).errors.join("\n"), /scenes\[0\]\.hour: expected an hour of twenty-four/);
  assert.match(filmed({ mockup: "space-session", hour: "12:30" }).errors.join("\n"), /scenes\[0\]\.hour: only a meal is filmed at an hour/);
});

test("a pair stands two phones side by side, each a screen or a meal, and its meals are read like a spotlight's", () => {
  const paired = (phones: unknown, extra: Record<string, unknown> = {}) => parseRecipe({ lang: "es", formats: ["portrait"], scenes: [{ type: "pair", tone: "chalk", title: ["Entrena.", "Come."], phones, duration: 10, ...extra }] });
  const { recipe, errors } = paired([{ mockup: "space-session" }, { meal: "rice-bowl", hour: "12:30" }], { body: "Las dos cosas, en Allfit Space." });
  assert.deepEqual(errors, []);
  assert.ok(recipe);
  assert.deepEqual(mealNames(recipe), ["rice-bowl"]);
  // Its headline and its line are written for the video; what the screens say is the product.
  assert.deepEqual(publishedStrings(recipe).map((entry) => entry.value), ["Entrena. Come.", "Las dos cosas, en Allfit Space."]);
  assert.equal(planVideo(recipe, { grid: noGrid, fps: theme.fps }).plan?.duration, 10);

  // The same meal on both phones is read once, and two screens film none.
  const twice = paired([{ meal: "rice-bowl" }, { meal: "rice-bowl" }]).recipe;
  assert.ok(twice);
  assert.deepEqual(mealNames(twice), ["rice-bowl"]);
  const screens = paired([{ mockup: "space-session" }, { mockup: "space-food" }]).recipe;
  assert.ok(screens);
  assert.deepEqual(mealNames(screens), []);

  assert.match(paired([{ mockup: "space-session" }]).errors.join("\n"), /scenes\[0\]\.phones: expected two phones/);
  assert.match(paired([{ mockup: "space-session" }, { mockup: "studio-review" }]).errors.join("\n"), /scenes\[0\]\.phones\[1\]\.mockup: expected one of space-session/);
  assert.match(paired([{ mockup: "space-session", meal: "rice-bowl" }, { meal: "Rice Bowl.jpeg" }]).errors.join("\n"), /scenes\[0\]\.phones\[0\]\.mockup: a phone shows a mockup or a meal, not both/);
  assert.match(paired([{ mockup: "space-session" }, { meal: "Rice Bowl.jpeg" }]).errors.join("\n"), /scenes\[0\]\.phones\[1\]\.meal: expected the name of a picture/);
  assert.match(paired([{ mockup: "space-session", hour: "12:30" }, { meal: "rice-bowl", hour: "25:00" }]).errors.join("\n"), /scenes\[0\]\.phones\[0\]\.hour: only a meal is taken at an hour\n.*scenes\[0\]\.phones\[1\]\.hour: expected an hour of twenty-four/);
});

test("the header names the meal the app suggests at the hour, and writes the hour as the app does", () => {
  // Left alone, the hour is the one in the status bar's capture.
  assert.deepEqual(mealMoment(), { name: "Cena", icon: "evening", clock: "9:41 p. m.", bar: "9:41" });
  assert.deepEqual(mealMoment("12:30"), { name: "Almuerzo", icon: "nutrition", clock: "12:30 p. m.", bar: "12:30" });
  // The app's own edges: breakfast before eleven, lunch before four, a snack before seven, then dinner.
  assert.deepEqual(["00:05", "10:59", "11:00", "15:59", "16:00", "18:59", "19:00", "23:59"].map((hour) => mealMoment(hour).name), ["Desayuno", "Desayuno", "Almuerzo", "Almuerzo", "Snack", "Snack", "Cena", "Cena"]);
  assert.equal(mealMoment("00:05").clock, "12:05 a. m.");
  assert.equal(mealMoment("16:00").clock, "4:00 p. m.");
});

const named = (name: string, count: number) => Array.from({ length: count }, (_, index) => `#${name}-${index}`);

/** The score of a video that only films a meal, with the parts the stage would name for the live meal screen: two foods, unless told. */
function filmedMeal(duration: Span, grid: Grid, { foods = 2, scrolls = {} }: { foods?: number; scrolls?: Record<string, number> } = {}) {
  const { recipe } = parseRecipe({ lang: "es", formats: ["portrait"], scenes: [{ type: "spotlight", meal: "rice-bowl", duration }] });
  assert.ok(recipe);
  const { plan } = planVideo(recipe, { grid, fps: theme.fps });
  const scene = plan?.scenes[0];
  assert.ok(plan && scene);
  const counts = { rig: 1, light: 2, floor: 2, near: 1, soft: 3, deep: 2, grain: 1, feed: 1, camera: 1, shutter: 1, looking: 1, sweep: 1, spinner: 1, open: 1, found: 2, label: foods, card: 1, rows: 1, veil: 1 };
  const parts = { [scene.id]: Object.fromEntries(Object.entries(counts).map(([name, count]) => [name, named(name, count)])) };
  const score = writeScore(plan, theme, formatOf(theme, "portrait"), { parts, scrolls, stacks: {} });
  /** When a part is shown and hidden. */
  const turns = (target: string) => score.tweens.filter((tween) => tween.target === target && "visibility" in tween.to).map((tween) => [tween.at, tween.to.visibility]);
  return { plan, scene, score, turns };
}

test("a filmed meal is shot once, swept until its answer comes and answered food by food", () => {
  const seconds = 16;
  const { plan, score, turns } = filmedMeal(seconds, noGrid);

  // One moment of the screen at a time: the camera, the wait, the answer.
  const [, left] = turns("#camera-0");
  const [, answered] = turns("#looking-0");
  const shoot = Number(left?.[0]);
  const found = Number(answered?.[0]);
  assert.deepEqual(turns("#camera-0"), [[0, "visible"], [shoot, "hidden"]]);
  assert.deepEqual(turns("#looking-0"), [[shoot, "visible"], [found, "hidden"]]);
  assert.deepEqual(turns("#open-0"), [[0, "visible"], [found, "hidden"]]);
  for (const piece of named("found", 2)) assert.deepEqual(turns(piece), [[found, "visible"], [seconds, "hidden"]]);

  // The photo is taken in the wide shot and answered in the close one; then a third shot faces the answer to read it.
  const cut = Number(turns("#near-0")[0]?.[0]);
  const read = Number(turns("#deep-0")[0]?.[0]);
  assert.ok(shoot > 2 && shoot < cut && found > cut && read > found && read < seconds - 3, `${shoot} ${cut} ${found} ${read}`);
  for (const moment of [shoot, cut, found, read]) assert.ok(Math.abs(moment * theme.fps - Math.round(moment * theme.fps)) < 1e-6, String(moment));
  // The answer has more of the video than the wait for it.
  assert.ok(seconds - found > found - shoot, `${shoot} ${found}`);
  // Each lens leaves with its shot: the close one's shallow focus at the third shot, the pixels and the deep focus with the scene.
  assert.deepEqual(turns("#near-0"), [[cut, "visible"], [seconds, "hidden"]]);
  for (const layer of named("soft", 3)) assert.deepEqual(turns(layer), [[cut, "visible"], [read, "hidden"]]);
  for (const layer of named("deep", 2)) assert.deepEqual(turns(layer), [[read, "visible"], [seconds, "hidden"]]);
  // The camera takes its three shots one after the other, without a gap.
  const moves = score.tweens.filter((tween) => tween.target === "#rig-0" && "z" in tween.to).map((tween) => [tween.at, tween.at + tween.duration]);
  const shots = [[0, cut], [cut, read], [read, seconds]];
  assert.equal(moves.length, shots.length);
  moves.forEach((move, index) => move.forEach((edge, side) => assert.ok(Math.abs(edge - (shots[index]?.[side] ?? Number.NaN)) < 1e-9, `shot ${index}: ${move.join(" to ")}`)));

  // The line goes down and comes back without a jump, and is still crossing when the answer comes.
  const legs = score.tweens.filter((tween) => tween.target === "#sweep-0");
  assert.equal(legs[0]?.at, shoot);
  legs.forEach((leg, index) => {
    assert.equal(leg.duration, mealMotion.sweep.leg);
    assert.equal(leg.from.yPercent, index === 0 ? 0 : legs[index - 1]?.to.yPercent);
    if (index > 0) assert.ok(Math.abs(leg.at - ((legs[index - 1]?.at ?? 0) + mealMotion.sweep.leg)) < 1e-9);
  });
  const last = legs.at(-1);
  assert.ok(last && last.at < found && last.at + last.duration >= found);

  // Each food's label comes a little after the one before, and the card with the first.
  named("label", 2).forEach((target, index) => {
    const fades = score.tweens.filter((tween) => tween.target === target);
    assert.equal(fades.length, 1);
    assert.ok(Math.abs((fades[0]?.at ?? 0) - (found + index * mealMotion.label.every)) < 1e-9, target);
  });
  assert.deepEqual(score.tweens.filter((tween) => tween.target === "#card-0").map((tween) => [tween.at, tween.to.opacity]), [[found, 1]]);
  // A list the card holds stays where it is, and nothing is drawn over its labels.
  assert.deepEqual(score.tweens.filter((tween) => tween.target === "#rows-0"), []);
  assert.deepEqual(turns("#veil-0"), []);

  // What the answer brings opens hidden, and nothing moves after the scene has left.
  const source = compileTimeline(score, { id: "main", duration: plan.duration });
  assert.match(source, /gsap\.set\("#label-0", \{[^}]*opacity: ?0/);
  assert.match(source, /gsap\.set\("#card-0", \{[^}]*opacity: ?0/);
  for (const tween of score.tweens) assert.ok(tween.at >= 0 && tween.at + tween.duration <= seconds + 1e-9, tween.target);
});

test("a meal with more foods than its card holds is read as it is answered, and its list gone down to the end", () => {
  const seconds = 16;
  const travel = -60;
  const { score, turns } = filmedMeal(seconds, noGrid, { foods: 10, scrolls: { "#rows-0": travel } });
  const found = Number(turns("#looking-0")[1]?.[0]);
  const read = Number(turns("#deep-0")[0]?.[0]);
  // No shot on the labels: the one that reads the card starts with the answer.
  assert.equal(read, found);
  for (const layer of named("soft", 3)) assert.equal(turns(layer)[1]?.[0], found);
  // What stands over the card is out of focus for as long as the card is read.
  assert.deepEqual(turns("#veil-0"), [[found, "visible"], [seconds, "hidden"]]);
  // The card hangs from the top of the frame at both ends of the push: the nearer the phone, the less it is raised.
  const hung = score.tweens.find((tween) => tween.target === "#rig-0" && tween.at === found && "z" in tween.to);
  assert.ok(hung && Number(hung.from.yPercent) < Number(hung.to.yPercent) && Number(hung.to.yPercent) < 0, JSON.stringify(hung?.to));

  // Flicks start once the top has been read, each from where the last one stopped, and the last reaches the end.
  const flicks = score.tweens.filter((tween) => tween.target === "#rows-0");
  assert.equal(flicks.length, theme.motion.spotlight.meal.scroll.flicks);
  assert.ok((flicks[0]?.at ?? 0) > found + 1, String(flicks[0]?.at));
  assert.equal(flicks[0]?.from.yPercent, 0);
  flicks.forEach((flick, index) => {
    assert.equal(flick.duration, mealMotion.flick.duration);
    assert.ok(Math.abs(flick.at * theme.fps - Math.round(flick.at * theme.fps)) < 1e-6, String(flick.at));
    if (index > 0) {
      assert.equal(flick.from.yPercent, flicks[index - 1]?.to.yPercent);
      assert.ok(flick.at >= (flicks[index - 1]?.at ?? 0) + mealMotion.flick.duration - 1e-9, String(flick.at));
    }
  });
  const last = flicks.at(-1);
  assert.ok(last && Math.abs(Number(last.to.yPercent) - travel) < 1e-9 && last.at + last.duration <= seconds);

  // A list only a little longer than its card asks for one flick.
  const short = filmedMeal(seconds, noGrid, { foods: 5, scrolls: { "#rows-0": -24 } }).score.tweens.filter((tween) => tween.target === "#rows-0");
  assert.deepEqual(short.map((flick) => [flick.from.yPercent, flick.to.yPercent]), [[0, -24]]);
});

test("to music the photo, the cut and the answer each land on a beat", () => {
  // A track at 108 BPM, joined a hair ahead of one of its beats.
  const period = 60 / 108;
  const grid = musicGrid(Array.from({ length: 60 }, (_, index) => 20 + index * period), 108, 19.99);
  const { plan, scene, score, turns } = filmedMeal({ beats: 28 }, grid);
  // The track's own beats, each on the frame it falls in.
  const frame = 1 / theme.fps;
  const onBeat = (moment: number) => grid.beats.some((beat) => Math.abs(beat - moment) <= frame / 2 + 1e-9);
  assert.equal(scene.ticks.length, 28);

  const shoot = Number(turns("#camera-0")[1]?.[0]);
  const found = Number(turns("#looking-0")[1]?.[0]);
  const cut = Number(turns("#near-0")[0]?.[0]);
  const read = Number(turns("#deep-0")[0]?.[0]);
  for (const moment of [shoot, cut, found, read]) assert.ok(onBeat(moment), `${moment} is on no beat of the track`);
  assert.ok(shoot < cut && cut < found && found < read && read < plan.duration - 2, `${shoot} ${cut} ${found} ${read}`);

  // Each sound of the scene falls with its moment, so it falls with the track.
  assert.deepEqual(score.cues.map((cue) => cue.at).sort((a, b) => a - b), [0, shoot, cut, found, read]);
  for (const tween of score.tweens) assert.ok(tween.at >= 0 && tween.at + tween.duration <= plan.duration + 1e-9, tween.target);
});

test("an untouched track is joined at its first sample, and the moments still find its beats", () => {
  // The first beat falls a quarter of a second into the track, and the video lasts a length given in seconds.
  const period = 60 / 108;
  const beats = Array.from({ length: 40 }, (_, index) => 0.25 + index * period);
  const seconds = 17;
  const { turns } = filmedMeal(seconds, musicGrid(beats, 108, 0));
  const frame = 1 / theme.fps;
  const onBeat = (moment: number) => beats.some((beat) => Math.abs(beat - moment) <= frame / 2 + 1e-9);

  const shoot = Number(turns("#camera-0")[1]?.[0]);
  const found = Number(turns("#looking-0")[1]?.[0]);
  const cut = Number(turns("#near-0")[0]?.[0]);
  const read = Number(turns("#deep-0")[0]?.[0]);
  for (const moment of [shoot, cut, found, read]) assert.ok(onBeat(moment), `${moment} is on no beat of the track`);
  assert.ok(shoot < cut && cut < found && found < read && read < seconds - 2, `${shoot} ${cut} ${found} ${read}`);
});
