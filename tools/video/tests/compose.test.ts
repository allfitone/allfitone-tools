/**
 * What the compositor promises the renderer: a timeline that shows the same frame however
 * it is seeked, CSS that cannot move on its own, and geometry that keeps a face in frame.
 * Rendering itself is checked by building a video; these run anywhere.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { session, sessionAfter, sessionClock } from "@allfitone-tools/brand-kit/mockups/session.ts";

import { cleanCss } from "../src/compose/css.ts";
import { captionTop, faceAtZoom, fitPlate } from "../src/compose/frame.ts";
import { writeScore } from "../src/compose/score.ts";
import { compileTimeline } from "../src/compose/timeline.ts";
import { Score } from "../src/motion/score.ts";
import { noGrid } from "../src/recipe/clock.ts";
import { planVideo } from "../src/recipe/plan.ts";
import { parseRecipe } from "../src/recipe/schema.ts";
import { dealChips } from "../src/scenes/chips.ts";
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

test("a filmed session acts: its clock never stops, each set is logged once and it ends where its capture stands", () => {
  const seconds = 14;
  const { recipe } = parseRecipe({ lang: "es", formats: ["portrait"], scenes: [{ type: "spotlight", mockup: "space-session", duration: seconds }] });
  assert.ok(recipe);
  const { plan } = planVideo(recipe, { grid: noGrid, fps: theme.fps });
  const scene = plan?.scenes[0];
  assert.ok(plan && scene);

  // The parts as the stage would name them for a screen drawn live.
  const named = (name: string, count: number) => Array.from({ length: count }, (_, index) => `#${name}-${index}`);
  const sets = session.watched.length;
  const counts = { rig: 1, light: 2, floor: 2, near: 4, grain: 1, clock: seconds, halo: 1, volume: sets + 1, count: sets + 1, bar: 1, tint: sets, "tick-off": sets, "tick-on": sets, ring: sets, ground: sets * 3, dim: sets * 4 };
  const parts = { [scene.id]: Object.fromEntries(Object.entries(counts).map(([name, count]) => [name, named(name, count)])) };
  const score = writeScore(plan, theme, formatOf(theme, "portrait"), { parts, scrolls: {}, stacks: {} });

  // One clock value at a time, from the first frame to the last.
  named("clock", seconds).forEach((target, index) => {
    const turns = score.tweens.filter((tween) => tween.target === target).map((tween) => [tween.at, tween.to.visibility]);
    assert.deepEqual(turns, [[index, "visible"], [index + 1, "hidden"]], target);
  });
  assert.equal(sessionClock(0), "25:35");
  assert.equal(sessionClock(seconds - 1), "25:22");

  // Every waiting set is logged, the last of them in the close shot with time left to read it.
  const logs = score.cues.filter((cue) => cue.sfx === theme.sound.cues.log).map((cue) => cue.at);
  assert.equal(logs.length, sets);
  const last = logs.at(-1) ?? 0;
  assert.ok(last > seconds * theme.motion.spotlight.cut && last < seconds - 1, String(last));
  named("tint", sets).forEach((target, index) => {
    assert.deepEqual(score.tweens.filter((tween) => tween.target === target).map((tween) => tween.at), [logs[index]], target);
  });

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

test("a tween must say where it starts, and may only move what the renderer can seek", () => {
  const score = new Score();
  assert.throws(() => score.tween("#a", 0, 1, {}, { opacity: 1 }), /no starting opacity/);
  assert.throws(() => score.tween("#a", 0, 1, { width: 0 } as never, { width: 10 } as never), /not a property/);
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
