/**
 * The macro scene: one screen filmed from very close while it does one thing, the week
 * the live «Progreso» screen draws for it and the liquid the opening screen fills its
 * mark with.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { crestPath, openingCrests, openingLiquid, openingMotion } from "@allfitone-tools/brand-kit/mockups/opening.ts";
import { cumulative, kilos, progress, progressChange, progressChart, progressFigures, progressHead, progressKnots, progressLines, progressMotion, progressPace, progressWhen } from "@allfitone-tools/brand-kit/mockups/progress.ts";
import { session } from "@allfitone-tools/brand-kit/mockups/session.ts";

import { writeScore } from "../src/compose/score.ts";
import { mealNames } from "../src/meals.ts";
import { noGrid } from "../src/recipe/clock.ts";
import { planVideo } from "../src/recipe/plan.ts";
import { parseRecipe, publishedStrings } from "../src/recipe/schema.ts";
import { framedWidth, macroLayout, macroShots } from "../src/scenes/rig.ts";
import { formatOf, parseTheme } from "../src/theme/theme.ts";

const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const parsed = parseTheme(JSON.parse(readFileSync(path.join(toolRoot, "style/theme.json"), "utf8")));
assert.ok(parsed.theme, parsed.errors.join("\n"));
const theme = parsed.theme;
const frame = 1 / theme.fps;
const onFrame = (at: number) => Math.abs(at * theme.fps - Math.round(at * theme.fps)) < 1e-6;
const named = (name: string, count: number) => Array.from({ length: count }, (_, index) => `#${name}-${index}`);

/** The parts the stage would name for a screen, from how many of each it has. */
const partsOf = (counts: Record<string, number>) => Object.fromEntries(Object.entries(counts).map(([name, count]) => [name, named(name, count)]));
/** What every macro has, whatever it films: the rig and the swing it slides in, its light, a plane of focus a shot, the display's pixels and the grain. */
const lens = (shots: number) => ({ swing: 1, rig: 1, light: 2, plane: shots, near: 1, grain: 1 });

function filmed(scene: Record<string, unknown>, counts: Record<string, number>) {
  const { recipe, errors } = parseRecipe({ lang: "es", formats: ["portrait", "vertical", "square"], scenes: [{ type: "macro", ...scene }] });
  assert.deepEqual(errors, []);
  assert.ok(recipe);
  const { plan } = planVideo(recipe, { grid: noGrid, fps: theme.fps });
  const planned = plan?.scenes[0];
  assert.ok(plan && planned);
  const score = (format: "portrait" | "vertical" | "square") => writeScore(plan, theme, formatOf(theme, format), { parts: { [planned.id]: partsOf(counts) }, scrolls: {}, stacks: {} });
  return { planned, score };
}

test("a macro films one subject and has no copy; only the meal takes a picture and an hour", () => {
  const macro = (scene: Record<string, unknown>) => parseRecipe({ lang: "es", formats: ["portrait"], scenes: [{ type: "macro", duration: 6, ...scene }] });
  for (const subject of ["set", "progress", "opening"]) {
    const { recipe, errors } = macro({ subject });
    assert.deepEqual(errors, [], subject);
    assert.ok(recipe);
    assert.deepEqual(mealNames(recipe), []);
    // What the screen says is the product, not copy written for the video.
    assert.deepEqual(publishedStrings(recipe), []);
  }
  const meal = macro({ subject: "meal", meal: "rice-bowl", hour: "12:30" });
  assert.deepEqual(meal.errors, []);
  assert.ok(meal.recipe);
  assert.deepEqual(mealNames(meal.recipe), ["rice-bowl"]);

  assert.match(macro({ subject: "history" }).errors.join("\n"), /scenes\[0\]\.subject: expected one of set, meal, progress, opening$/m);
  assert.match(macro({ subject: "set", meal: "rice-bowl" }).errors.join("\n"), /scenes\[0\]\.meal: only the meal subject films a meal/);
  assert.match(macro({ subject: "progress", hour: "12:30" }).errors.join("\n"), /scenes\[0\]\.hour: only a meal is taken at an hour/);
  assert.match(macro({ subject: "meal", meal: "Rice Bowl.jpeg" }).errors.join("\n"), /scenes\[0\]\.meal: expected the name of a picture/);
  assert.match(macro({ subject: "set", title: ["Nada"] }).errors.join("\n"), /scenes\[0\]\.title/);
});

test("a macro's rig is laid out as wide as its closest shot brings the phone, so no shot enlarges it", () => {
  for (const subject of ["set", "meal", "progress", "opening"] as const) {
    const shots = macroShots(theme, subject);
    for (const id of ["portrait", "vertical", "square"] as const) {
      const format = formatOf(theme, id);
      const layout = macroLayout(format, shots);
      for (const shot of shots) {
        for (const framing of [shot.from, shot.to]) assert.ok(framedWidth(format, framing) <= layout, `${subject} ${id}`);
      }
    }
  }
  // A shot that does not start on a cut starts where the one before it stopped, with the band of focus as that left it.
  for (const subject of ["progress", "opening"] as const) {
    const [first, second] = macroShots(theme, subject);
    assert.ok(first && second && !second.cut, subject);
    assert.deepEqual(second.from, first.to, subject);
    assert.deepEqual([second.focus.angle, second.focus.at, second.focus.depth], [first.focus.angle, first.focus.to, first.focus.depth * first.focus.grow], subject);
  }
});

test("a set is filmed in one drifting shot about the point it looks at, and logged at its moment", () => {
  const sets = session.watched.length;
  const { planned, score: write } = filmed({ subject: "set", duration: 6 }, { ...lens(1), halo: 1, bar: 1, volume: sets + 1, count: sets + 1, tint: sets, "tick-off": sets, "tick-on": sets, ring: sets, ground: sets * 3, dim: sets * 4 });
  const score = write("portrait");
  const { shot, tap } = theme.motion.macro.set;

  // One move from the first frame to the last: it never settles.
  const moves = score.tweens.filter((tween) => tween.target === "#swing-0");
  const slides = score.tweens.filter((tween) => tween.target === "#rig-0");
  assert.deepEqual([moves.length, slides.length], [1, 1]);
  const [move] = moves;
  const [slide] = slides;
  assert.ok(move && slide);
  assert.deepEqual([move.at, move.at + move.duration], [planned.start, planned.end]);
  assert.deepEqual([slide.at, slide.duration, slide.ease], [move.at, move.duration, move.ease]);
  // The swing turns about its middle and the phone slides in it until the point looked at lies there, at both ends of the move:
  // nothing travels but what a timeline can move, so the lens turns about what it looks at on every frame.
  assert.deepEqual(Object.keys(move.from).sort(), ["rotation", "rotationX", "rotationY", "z"]);
  assert.deepEqual(slide.from, { xPercent: 50 - shot.from.x * 100, yPercent: 50 - shot.from.y * 100 });
  assert.deepEqual(slide.to, { xPercent: 50 - shot.to.x * 100, yPercent: 50 - shot.to.y * 100 });
  assert.deepEqual([move.to.rotationX, move.to.rotationY, move.to.rotation], [shot.to.pitch, shot.to.yaw, shot.to.roll]);
  // It never comes past its laid out size.
  assert.ok(Number(move.from.z) <= 0 && Number(move.to.z) <= 0);
  assert.ok(!score.tweens.some((tween) => tween.from.transformOrigin !== tween.to.transformOrigin));

  // The set is logged on a frame, at the moment the theme gives, and nothing cuts.
  const logged = score.tweens.find((tween) => tween.target === "#tick-on-0");
  assert.ok(logged && onFrame(logged.at));
  assert.ok(Math.abs(logged.at - 6 * tap) < frame);
  assert.ok(!score.tweens.some((tween) => tween.target === "#tick-on-1"));
  assert.deepEqual([...score.cues].sort((one, other) => one.at - other.at).map((cue) => cue.sfx), [theme.sound.cues.spotlight, theme.sound.cues.log]);

  // The sound is the same in every format.
  for (const format of ["vertical", "square"] as const) assert.deepEqual(write(format).cues, score.cues);
});

test("a meal is filmed in two shots: the photo is taken before the cut and answered after it", () => {
  const { planned, score: write } = filmed({ subject: "meal", meal: "rice-bowl", duration: 7 }, { ...lens(2), feed: 1, camera: 1, shutter: 1, looking: 1, sweep: 1, spinner: 1, open: 1, found: 2, label: 2, card: 1, rows: 1 });
  const score = write("portrait");
  const moves = score.tweens.filter((tween) => tween.target === "#swing-0").sort((one, other) => one.at - other.at);
  assert.equal(moves.length, 2);
  const [first, second] = moves;
  assert.ok(first && second);
  const cut = second.at;
  assert.ok(onFrame(cut) && Math.abs(cut - 7 * theme.motion.macro.meal.cut) < frame);
  assert.deepEqual([first.at, first.at + first.duration, second.at + second.duration], [planned.start, cut, planned.end]);

  // Each shot has its own plane of focus, shown for as long as the shot lasts.
  const turns = (target: string) => score.tweens.filter((tween) => tween.target === target && "visibility" in tween.to).map((tween) => [tween.at, tween.to.visibility]);
  assert.deepEqual(turns("#plane-0"), [[planned.start, "visible"], [cut, "hidden"]]);
  assert.deepEqual(turns("#plane-1"), [[cut, "visible"], [planned.end, "hidden"]]);

  const cueAt = (sfx: string) => score.cues.filter((cue) => cue.sfx === sfx).map((cue) => cue.at);
  const [shot] = cueAt(theme.sound.cues.shutter);
  const answered = score.tweens.find((tween) => tween.target === "#card-0" && "opacity" in tween.to);
  assert.ok(shot !== undefined && answered);
  assert.ok(shot < cut && cut < answered.at, `${shot} ${cut} ${answered.at}`);
  assert.ok(score.cues.some((cue) => cue.sfx === theme.sound.cues.cut && cue.at === cut));
});

test("the week on «Progreso» adds up to the app's own sample, and its count reads the line", () => {
  const now = cumulative(progress.days);
  const before = cumulative(progress.before);
  assert.deepEqual([now.at(-1), before.at(-1), progressChange()], [12480, 10600, 18]);
  assert.equal(progress.days.filter((day) => day > 0).length, progress.sessions);
  assert.deepEqual([kilos(12480), kilos(980), kilos(1234567)], ["12.480", "980", "1.234.567"]);

  // The tallest value stands near the top of the chart and the line never leaves its box.
  const lines = progressLines();
  for (const point of [...lines.now, ...lines.before]) assert.ok(point.x >= 0 && point.x <= progressChart.width && point.y >= 0 && point.y <= progressChart.height);
  assert.deepEqual(progressHead(0), { ...lines.now[0], kilos: now[0] });
  assert.deepEqual(progressHead(1), { ...lines.now.at(-1), kilos: now.at(-1) });

  // The pace and its reverse are one curve, and every day is a knot of the drawing.
  for (const time of [0, 0.1, 0.35, 0.5, 0.8, 1]) assert.ok(Math.abs(progressWhen(progressPace(time)) - time) < 1e-9, String(time));
  const knots = progressKnots();
  now.forEach((_, day) => assert.ok(knots.some((knot) => Math.abs(knot - day / (now.length - 1)) < 1e-9), `day ${day}`));

  // The count starts on the first day's volume, only ever climbs and ends on the week's.
  const figures = progressFigures();
  assert.deepEqual([figures[0], figures.at(-1)], [{ share: 0, kilos: now[0] }, { share: 1, kilos: now.at(-1) }]);
  assert.ok(figures.length > 20 && figures.length <= progressMotion.count + 1);
  figures.slice(1).forEach((figure, index) => assert.ok(figure.kilos > (figures[index]?.kilos ?? 0) && figure.share > (figures[index]?.share ?? 0), `figure ${index + 1}`));
});

test("«Progreso» is filmed while its line runs: the lens follows at the line's pace, the count lands with it, and the last point beats", () => {
  const figures = progressFigures();
  const { planned, score: write } = filmed({ subject: "progress", duration: 6 }, { ...lens(2), line: 1, head: 1, figure: figures.length, change: 1, pulse: 1 });
  const score = write("portrait");
  const { drawn, pulses, follow } = theme.motion.macro.progress;
  const of = (target: string, property: string) => score.tweens.filter((tween) => tween.target === target && property in tween.to).sort((one, other) => one.at - other.at);

  // The lens follows until the line is whole and then carries on closing in, without a cut.
  const [following, holding, ...more] = of("#swing-0", "z");
  assert.ok(following && holding && more.length === 0);
  const whole = holding.at;
  assert.ok(onFrame(whole) && Math.abs(whole - 6 * drawn) < frame);
  assert.deepEqual([following.at, following.at + following.duration, holding.at + holding.duration], [planned.start, whole, planned.end]);
  assert.deepEqual(holding.from, following.to);
  assert.ok(!score.cues.some((cue) => cue.sfx === theme.sound.cues.cut));
  // The line is drawn at the pace of this ease, so the head stays where the lens has it.
  assert.equal(follow.ease, "power2.inOut");
  assert.equal(following.ease, follow.ease);

  // The line is uncovered a piece at a time from the first frame to the moment it is whole, and the point at its end goes with its edge.
  const pieces = of("#line-0", "clipPath");
  const carries = of("#head-0", "xPercent");
  const knots = progressKnots();
  assert.equal(pieces.length, knots.length - 1);
  assert.equal(carries.length, pieces.length);
  pieces.forEach((piece, index) => {
    const carry = carries[index];
    const knot = knots[index + 1] ?? 1;
    assert.ok(carry && carry.at === piece.at && carry.duration === piece.duration, `piece ${index}`);
    assert.ok(Math.abs(piece.at - (pieces[index - 1] ? (pieces[index - 1]?.at ?? 0) + (pieces[index - 1]?.duration ?? 0) : planned.start)) < 1e-9, `piece ${index} follows`);
    assert.equal(piece.to.clipPath, `inset(-20% ${((1 - knot) * 100).toFixed(3)}% -20% -5%)`);
    assert.ok(Math.abs(Number(carry.to.xPercent) - knot * 100) < 0.001, `head ${index}`);
  });
  const lastPiece = pieces.at(-1);
  assert.ok(lastPiece && Math.abs(lastPiece.at + lastPiece.duration - whole) < 1e-9);
  // It ends on the week's last point, as high as the chart goes.
  const lines = progressLines();
  const [start, end] = [lines.now[0], lines.now.at(-1)];
  assert.ok(start && end);
  assert.ok(Math.abs(Number(carries.at(-1)?.to.yPercent) - ((end.y - start.y) / progressChart.height) * 100) < 0.001);

  // The count: one value at a time from the first frame on, the last one from the moment the line is whole.
  const shown = named("figure", figures.length).map((target) => score.tweens.filter((tween) => tween.target === target && "visibility" in tween.to).map((tween) => ({ at: tween.at, to: tween.to.visibility })));
  shown.forEach((turns, index) => {
    const next = shown[index + 1];
    assert.equal(turns[0]?.to, "visible", `figure ${index}`);
    if (next) assert.deepEqual([turns.length, turns[1]?.to, turns[1]?.at], [2, "hidden", next[0]?.at], `figure ${index}`);
    else assert.equal(turns.length, 1, "the total stays");
  });
  assert.equal(shown[0]?.[0]?.at, planned.start);
  assert.ok(Math.abs((shown.at(-1)?.[0]?.at ?? 0) - whole) < 1e-9);

  // The week lands as the line stops; what it changed by comes up after it, and then the last point beats, one beat after the other.
  const landed = score.cues.filter((cue) => cue.sfx === theme.sound.cues.found);
  assert.deepEqual(landed.map((cue) => cue.at), [whole]);
  const [change] = of("#change-0", "opacity");
  assert.ok(change && change.at > whole && change.from.opacity === 0 && change.to.opacity === 1);
  const beats = of("#pulse-0", "scale");
  assert.equal(beats.length, pulses.count);
  beats.forEach((beat, index) => {
    assert.ok(onFrame(beat.at) && beat.at > change.at, `beat ${index}`);
    assert.ok(beat.at + beat.duration <= (beats[index + 1]?.at ?? planned.end) + 1e-9, `beat ${index} ends before the next`);
  });
  // A session before the last ticks as the line climbs it, on a frame.
  const ticks = score.cues.filter((cue) => cue.sfx === theme.sound.cues.log);
  assert.equal(ticks.length, progress.sessions - 2);
  for (const tick of ticks) assert.ok(onFrame(tick.at) && tick.at > planned.start && tick.at < whole);

  // The sound is the same in every format.
  for (const format of ["vertical", "square"] as const) assert.deepEqual(write(format).cues, score.cues);
});

test("the liquid's crests are sheets some widths of the mark long, so a drift of one width shows no end", () => {
  const width = 405;
  const sheet = crestPath(30, width);
  assert.ok(sheet.startsWith(`M ${-2 * width} 30 q ${width / 4} -30 ${width / 2} 0 t ${width / 2} 0`), sheet.slice(0, 60));
  assert.equal(sheet.split(" q ").length - 1, openingLiquid.periods);
  assert.ok(sheet.endsWith(`L ${3 * width} ${openingLiquid.depth} L ${-2 * width} ${openingLiquid.depth} Z`), sheet.slice(-40));
  // Two crests, the far one taller, fainter and slower, going the other way.
  const [far, near] = openingCrests;
  assert.ok(far.amplitude > near.amplitude && far.opacity < near.opacity && far.seconds > near.seconds && far.way === -near.way);
  // A wave swings half its height over and under its line, and neither reaches the foot of its sheet.
  for (const crest of openingCrests) assert.ok(crest.amplitude * 1.5 < openingLiquid.depth);
});

test("the app's opening is filmed while its mark fills: the lens follows the liquid from close and backs away as it lands, with the name on its way", () => {
  const { planned, score: write } = filmed({ subject: "opening", duration: 6 }, { ...lens(2), level: 1, crest: openingCrests.length, name: 1, powered: 1 });
  const score = write("portrait");
  const { filled, follow, reveal } = theme.motion.macro.opening;
  const of = (target: string, property: string) => score.tweens.filter((tween) => tween.target === target && property in tween.to).sort((one, other) => one.at - other.at);

  // The liquid climbs the mark by its whole height, from the first frame to a frame the theme places, and shows from the start.
  const [rise, ...others] = of("#level-0", "yPercent");
  assert.ok(rise && others.length === 0);
  const full = rise.at + rise.duration;
  assert.equal(rise.at, planned.start);
  assert.ok(onFrame(full) && Math.abs(full - 6 * filled) < frame);
  assert.deepEqual([rise.from, rise.to], [{ opacity: 1, yPercent: 100 }, { opacity: 1, yPercent: 0 }]);

  // The lens that follows it moves at its pace. The one that backs away starts where that stopped, on no cut, fastest at its first frame.
  const [following, backing, ...more] = of("#swing-0", "z");
  assert.ok(following && backing && more.length === 0);
  assert.deepEqual([following.at, following.at + following.duration, backing.at + backing.duration], [planned.start, full, planned.end]);
  assert.deepEqual([rise.ease, following.ease], [follow.ease, follow.ease]);
  assert.deepEqual(backing.from, following.to);
  assert.match(backing.ease, /\.out$/);
  assert.ok(Number(backing.to.z) < Number(backing.from.z));
  assert.ok(!score.cues.some((cue) => cue.sfx === theme.sound.cues.cut));
  // From further back more of the screen is sharp: the band of focus deepens as the lens backs away, and only then.
  const bands = [of("#plane-0", "scale")[0], of("#plane-1", "scale")[0]];
  assert.deepEqual(bands.map((band) => [band?.from.scale, band?.to.scale]), [[1, 1], [1, reveal.focus.grow]]);
  assert.ok(follow.focus.grow === 1 && reveal.focus.grow > 1);

  // Each crest drifts a width of the mark at a time, at its own speed and its own way, lap after lap until the film ends.
  openingCrests.forEach((crest, index) => {
    const laps = of(`#crest-${index}`, "xPercent");
    assert.equal(laps.length, Math.ceil((planned.end - planned.start) / crest.seconds - 1e-6), `crest ${index}`);
    laps.forEach((lap, turn) => {
      assert.ok(Math.abs(lap.at - (planned.start + turn * crest.seconds)) < 1e-9, `crest ${index} lap ${turn}`);
      assert.equal(lap.from.xPercent, 0);
      if (turn < laps.length - 1) assert.deepEqual([lap.duration, lap.to.xPercent], [crest.seconds, (100 / openingLiquid.periods) * crest.way]);
      else assert.ok(Math.abs(lap.at + lap.duration - planned.end) < 1e-9 && Math.abs(Number(lap.to.xPercent)) <= 100 / openingLiquid.periods);
    });
  });

  // The name starts up just before the mark is full, and the brand's line comes once it is in.
  const [word] = of("#name-0", "opacity");
  const [line] = of("#powered-0", "opacity");
  assert.ok(word && line);
  assert.ok(Math.abs(word.at - (full - openingMotion.name.lead)) < 1e-9);
  assert.deepEqual([word.duration, word.from, word.to], [openingMotion.name.duration, { opacity: 0, yPercent: openingMotion.name.travel }, { opacity: 1, yPercent: 0 }]);
  assert.ok(Math.abs(line.at - (full + openingMotion.powered.wait)) < 1e-9 && line.at >= word.at + word.duration - 1e-9);
  assert.ok(line.at + line.duration <= planned.end);

  // Tension climbs with the liquid and stops dead as the mark is full.
  const cues = [...score.cues].sort((one, other) => one.at - other.at || one.sfx.localeCompare(other.sfx));
  assert.deepEqual(cues.map((cue) => [cue.sfx, cue.at]), [[theme.sound.cues.spotlight, planned.start], ...[theme.sound.cues.land, theme.sound.cues.fill].sort().map((sfx) => [sfx, full])]);
  // The sound is the same in every format.
  for (const format of ["vertical", "square"] as const) assert.deepEqual(write(format).cues, score.cues);
});
