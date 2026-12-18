/**
 * The recipe contract: what a `video.json` may say, how its moments become seconds, and
 * that the videos in the repository can be planned. None of this needs a browser, ffmpeg
 * or the studio folder.
 */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { ClockError, beatAt, beatTime, musicGrid, noGrid, resolveMoment, resolveSpan, snap, tempoGrid } from "../src/recipe/clock.ts";
import { planVideo } from "../src/recipe/plan.ts";
import { parseRecipe, publishedStrings } from "../src/recipe/schema.ts";
import { parseTheme } from "../src/theme/theme.ts";

const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (file: string): unknown => JSON.parse(readFileSync(path.join(toolRoot, file), "utf8"));
const fps = 30;

test("the phone can be filmed alone: one of its screens, and nothing written on it", () => {
  const filmed = (extra: Record<string, unknown> = {}) => parseRecipe({ lang: "es", formats: ["portrait"], scenes: [{ type: "spotlight", mockup: "space-session", duration: 14, ...extra }] });
  assert.deepEqual(filmed().errors, []);
  assert.deepEqual(filmed({ mockup: "space-food" }).errors, []);
  // The panel and the card are not phones, and the dark is not a tone an author picks.
  assert.match(filmed({ mockup: "studio-review" }).errors.join("\n"), /scenes\[0\]\.mockup: expected one of space-session/);
  assert.match(filmed({ tone: "chalk" }).errors.join("\n"), /scenes\[0\]\.tone/);
  const { recipe } = filmed();
  assert.ok(recipe);
  assert.deepEqual(publishedStrings(recipe), []);
  const { plan, errors } = planVideo(recipe, { grid: noGrid, fps });
  assert.deepEqual(errors, []);
  assert.equal(plan?.duration, 14);

  // A recipe may place a session's moments on its track: all five, in order, inside the scene.
  const moments = { log: 4, cut: 6, rested: 8, read: 9, next: 10 };
  const placed = filmed({ moments }).recipe;
  assert.ok(placed);
  assert.deepEqual(planVideo(placed, { grid: noGrid, fps }).plan?.scenes[0]?.marks, [4, 6, 8, 9, 10]);
  assert.match(filmed({ moments: { log: 4, cut: 6 } }).errors.join("\n"), /scenes\[0\]\.moments\.rested: expected seconds/);
  assert.match(filmed({ moments: { ...moments, shoot: 2 } }).errors.join("\n"), /scenes\[0\]\.moments/);
  assert.match(filmed({ mockup: "space-food", moments }).errors.join("\n"), /scenes\[0\]\.moments: only a filmed session has moments to place/);
  const late = filmed({ moments: { ...moments, rested: 9.5 } }).recipe;
  assert.ok(late);
  assert.match(planVideo(late, { grid: noGrid, fps }).errors.join("\n"), /scenes\[0\]\.moments: have to follow one another inside the scene/);
});

function motion(extra: Record<string, unknown> = {}) {
  return {
    lang: "es",
    formats: ["vertical"],
    tempo: { bpm: 120 },
    scenes: [
      { type: "slam", hits: [["Uno"], ["dos"]], hold: { beats: 2 } },
      { type: "signoff", tone: "void", enter: "flash", duration: { beats: 4 } },
    ],
    ...extra,
  };
}

test("the theme in the repository is valid", () => {
  assert.deepEqual(parseTheme(readJson("style/theme.json")).errors, []);
});

test("a theme with a value of the wrong kind is refused", () => {
  const theme = readJson("style/theme.json") as { fps: unknown };
  theme.fps = "thirty";
  const { errors } = parseTheme(theme);
  assert.equal(errors.length, 1);
  assert.match(errors[0] ?? "", /fps/);
});

test("every video in the repository is valid, and the motion-graphics ones can be planned", () => {
  for (const folder of readdirSync(path.join(toolRoot, "videos"))) {
    const { recipe, errors } = parseRecipe(readJson(`videos/${folder}/video.json`));
    assert.deepEqual(errors, [], folder);
    assert.ok(recipe);
    // A video that is only the phone filmed, whole or from close, has nothing written on it.
    const written = recipe.scenes.some((scene) => scene.type !== "spotlight" && scene.type !== "macro");
    assert.equal(publishedStrings(recipe).length > 0, written, folder);
    // A video with footage or detected music is planned once the studio has its files.
    if (recipe.footage || !recipe.tempo) continue;
    const planned = planVideo(recipe, { grid: tempoGrid(recipe.tempo.bpm), fps });
    assert.deepEqual(planned.errors, [], folder);
  }
});

test("a minimal recipe is accepted and an unknown key is named", () => {
  assert.deepEqual(parseRecipe(motion()).errors, []);
  const { errors } = parseRecipe(motion({ colour: "red" }));
  assert.equal(errors.length, 1);
  assert.match(errors[0] ?? "", /colour/);
});

test("the brand name written alone is refused, and the domain is not", () => {
  const signoff = (line: string) => motion({ scenes: [{ type: "signoff", tone: "void", line: [line], handle: "allfit.one", duration: 2 }] });
  const { recipe, errors } = parseRecipe(signoff("Entrena con Allfit"));
  assert.equal(recipe, null);
  assert.equal(errors.length, 1);
  assert.match(errors[0] ?? "", /never "Allfit" on its own/);
  assert.deepEqual(parseRecipe(signoff("Entrena con Allfit One")).errors, []);
});

test("scenes follow one another on the beat", () => {
  const { recipe } = parseRecipe(motion());
  assert.ok(recipe);
  const { plan, errors } = planVideo(recipe, { grid: tempoGrid(120), fps });
  assert.deepEqual(errors, []);
  assert.ok(plan);
  // Two hits of a beat each, then held two beats, at 120 BPM: the sign-off starts on beat 4.
  assert.deepEqual(plan.scenes.map((scene) => scene.start), [0, 2]);
  assert.equal(plan.duration, 4);
});

test("a phrase lands a word per beat, and a deck gives each screen its turn", () => {
  const { recipe, errors } = parseRecipe(
    motion({
      scenes: [
        { type: "phrase", tone: "void", lines: ["Cada vez", "que cambias,"], hold: { beats: 1 } },
        {
          type: "screens",
          tone: "chalk",
          every: { beats: 4 },
          screens: [
            { title: ["Uno"], mockup: "space-session" },
            { title: ["Dos"], mockup: "fitness-id" },
          ],
        },
      ],
    }),
  );
  assert.deepEqual(errors, []);
  assert.ok(recipe);
  const { plan } = planVideo(recipe, { grid: tempoGrid(120), fps });
  assert.ok(plan);
  const [phrase, deck] = plan.scenes;
  assert.deepEqual(phrase?.marks, [0, 0.5, 1, 1.5]);
  // Four words of a beat each and one more beat held, at 120 BPM: the deck starts on beat 5.
  assert.deepEqual(deck?.marks, [2.5, 4.5]);
  assert.equal(plan.duration, 6.5);
});

test("chips need enough labels and a highlight that is one of them; a deck needs two screens", () => {
  const chips = (extra: Record<string, unknown>) => motion({ scenes: [{ type: "chips", tone: "void", items: ["Objetivos", "Marcas personales", "Logros"], duration: 4, ...extra }] });
  assert.deepEqual(parseRecipe(chips({ highlight: "Logros" })).errors, []);
  assert.match(parseRecipe(chips({ highlight: "Otra cosa" })).errors.join("\n"), /highlight/);
  assert.match(parseRecipe(chips({ items: ["Una", "Dos"] })).errors.join("\n"), /3 to 12/);
  const alone = motion({ scenes: [{ type: "screens", tone: "void", every: 2, screens: [{ title: ["Uno"], mockup: "fitness-id" }] }] });
  assert.match(parseRecipe(alone).errors.join("\n"), /at least two/);
});

test("a recipe timed in beats needs a tempo or music", () => {
  const { recipe } = parseRecipe(motion({ tempo: undefined }));
  assert.ok(recipe);
  const { plan, errors } = planVideo(recipe, { grid: noGrid, fps });
  assert.equal(plan, null);
  assert.match(errors.join("\n"), /neither music with detected beats nor a tempo/);
});

test("a moment on a word needs a take, and finds the word whatever its accents and case", () => {
  const words = [
    { text: "Tu", start: 0.2, end: 0.4 },
    { text: "sesión,", start: 0.4, end: 0.9 },
    { text: "tu", start: 1.2, end: 1.3 },
    { text: "sesión.", start: 1.3, end: 1.8 },
  ];
  const clock = { grid: noGrid, fps, words };
  assert.equal(resolveMoment({ word: "sesion" }, clock), snap(0.4, fps));
  assert.equal(resolveMoment({ word: "SESIÓN", nth: 2, edge: "end" }, clock), snap(1.8, fps));
  assert.throws(() => resolveMoment({ word: "gimnasio" }, clock), ClockError);
  assert.throws(() => resolveMoment({ word: "sesión" }, { ...clock, words: [] }), ClockError);
});

const take = (overlays: unknown[], footage: unknown = { kind: "take", file: "take.mp4" }) => ({ lang: "es", formats: ["vertical"], footage, scenes: [], overlays });
const shot = { type: "insert", at: { word: "gimnasio" }, duration: 1.5, file: "C0101.MP4" };

test("an insert names a shot of the footage folder, and where in it to start and what to keep in frame", () => {
  const { recipe, errors } = parseRecipe(take([{ ...shot, from: 2, focus: { x: 0.5, y: 0.3 } }]));
  assert.deepEqual(errors, []);
  const { at, ...insert } = recipe?.overlays?.[0] ?? { at: 0 };
  assert.deepEqual(insert, { type: "insert", file: "C0101.MP4", from: 2, duration: 1.5, focus: { x: 0.5, y: 0.3 } });
  assert.equal(typeof at === "object" && "word" in at ? at.word : at, "gimnasio");
  assert.match(parseRecipe(take([{ ...shot, volume: 1 }])).errors.join("\n"), /overlays\[0\].*volume/);
});

test("an insert cuts away from a take on one of its words, never from clips, and never over another insert", () => {
  const plate = { duration: 6, words: [{ text: "Entreno", start: 0.5, end: 1 }, { text: "en", start: 1, end: 1.1 }, { text: "el", start: 1.1, end: 1.3 }, { text: "gimnasio.", start: 1.3, end: 1.9 }], captions: [] };
  const planOf = (recipe: unknown, footage = plate) => {
    const parsed = parseRecipe(recipe).recipe;
    assert.ok(parsed);
    return planVideo(parsed, { grid: noGrid, fps, plate: footage });
  };
  const placed = planOf(take([shot])).plan?.overlays[0];
  assert.deepEqual([placed?.start, placed?.end], [snap(1.3, fps), snap(2.8, fps)]);
  const clips = { kind: "clips", clips: [{ file: "a.mp4", duration: 6 }] };
  assert.match(planOf(take([{ ...shot, at: 1 }], clips), { ...plate, words: [] }).errors.join("\n"), /overlays\[0\]: type insert needs a take to cut away from/);
  assert.deepEqual(planOf(take([{ ...shot, at: 3 }, { ...shot, at: 1 }])).errors, []);
  const overlapping = planOf(take([{ ...shot, at: 3 }, { ...shot, at: 2 }])).errors.join("\n");
  assert.match(overlapping, /overlays\[0\]: starts at 3\.00 s, while the insert at overlays\[1\] runs to 3\.50 s; inserts cannot overlap/);
});

test("detected beats carry the clock, and the tempo carries on past the last one", () => {
  const grid = musicGrid([0.52, 1.0, 1.5, 2.02], 120, 0.5);
  assert.deepEqual(grid.beats.map((beat) => Number(beat.toFixed(2))), [0.02, 0.5, 1, 1.52]);
  assert.equal(Number(beatTime(grid, 3).toFixed(2)), 1.52);
  assert.equal(Number(beatTime(grid, 5).toFixed(2)), 2.52);
  assert.equal(Math.round(beatAt(grid, beatTime(grid, 2))), 2);
  // Four beats from beat 1 land on beat 5, on a whole frame.
  const span = resolveSpan({ beats: 4 }, 0.5, { grid, fps, words: [] });
  assert.equal(span, snap(2.52 - 0.5, fps));
});

test("a video that joins its track a hair ahead of a beat still starts on its first beat", () => {
  // The track is joined 10 ms before a beat, so the drum's attack is whole.
  const grid = musicGrid([10.01, 10.51, 11.01, 11.51], 120, 10);
  assert.ok(Math.abs(grid.beats[0]! - 0.01) < 1e-9);
  assert.ok(Math.abs(beatTime(grid, beatAt(grid, 0))) < 1e-9);
  assert.ok(Math.abs(beatTime(grid, -1) - (0.01 - 0.5)) < 1e-9);

  const { recipe } = parseRecipe(motion());
  assert.ok(recipe);
  const { plan, errors } = planVideo(recipe, { grid, fps });
  assert.deepEqual(errors, []);
  assert.ok(plan);
  for (const scene of plan.scenes) {
    assert.equal(scene.ticks[0], scene.start);
    for (const tick of scene.ticks) assert.ok(Number.isFinite(tick), `${scene.id}: ${scene.ticks.join(" ")}`);
  }
});

test("a track is laid untouched only from its first sample", () => {
  const withMusic = (music: Record<string, unknown>) => parseRecipe(motion({ music }));
  const { recipe, errors } = withMusic({ file: "track.mp3", untouched: true });
  assert.deepEqual(errors, []);
  assert.equal(recipe?.music?.untouched, true);
  assert.equal(withMusic({ file: "track.mp3" }).recipe?.music?.untouched, undefined);
  assert.match(withMusic({ file: "track.mp3", untouched: true, start: 12 }).errors.join("\n"), /music\.start: an untouched track plays from its first sample/);
  assert.match(withMusic({ file: "track.mp3", untouched: "yes" }).errors.join("\n"), /music\.untouched: expected true or false/);
});

test("a first beat the detector missed is put back", () => {
  const grid = musicGrid([0.5, 1.0, 1.5], 120, 0);
  assert.equal(grid.beats[0], 0);
  assert.equal(grid.beats.length, 4);
});
