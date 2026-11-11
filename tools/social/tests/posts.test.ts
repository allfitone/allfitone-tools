/**
 * The post contract: what the engine accepts, what it refuses, and that the posts in the
 * repository are publishable. Rendering is checked by `npm run social render`, which needs
 * a browser; these run anywhere.
 */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { checkPost } from "../src/check.ts";
import { formatIds, formats } from "../src/formats.ts";
import { frameAbove, frameBehind, framePhoto, parsePhotoNotes } from "../src/photos/frame.ts";
import { gradeCurves, measureLevels } from "../src/photos/grade.ts";
import { closeLines } from "../src/templates/close-lines.ts";

const postsRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../posts");
const slug = "2026-11-18-example";

function statement(title: string[], extra: Record<string, unknown> = {}) {
  return { lang: "es", targets: ["instagram-feed"], slides: [{ template: "statement", tone: "void", title }], ...extra };
}

test("every post in the repository is valid", () => {
  for (const folder of readdirSync(postsRoot)) {
    const raw: unknown = JSON.parse(readFileSync(path.join(postsRoot, folder, "post.json"), "utf8"));
    assert.deepEqual(checkPost(raw, folder).errors, [], folder);
  }
});

test("a minimal post is accepted", () => {
  const { post, errors } = checkPost(statement(["Tu historial", "se va contigo."]), slug);
  assert.deepEqual(errors, []);
  assert.equal(post?.slides.length, 1);
});

test("the folder name must carry a date and a lower-case name", () => {
  const { errors } = checkPost(statement(["Hola"]), "Mi Post");
  assert.match(errors.join("\n"), /folder/);
});

test("an unknown format, template or field is named in the error", () => {
  const { errors } = checkPost(
    { lang: "es", targets: ["facebook-feed"], slides: [{ template: "quote", tone: "void" }], colour: "red" },
    slug,
  );
  const report = errors.join("\n");
  assert.match(report, /post\.colour: unknown field/);
  assert.match(report, /targets\[0\]: unknown format/);
  assert.match(report, /slides\[0\]\.template/);
});

test("a headline is a list of lines, at most five", () => {
  assert.match(checkPost(statement("Una sola cadena" as unknown as string[]), slug).errors.join("\n"), /list of lines/);
  assert.match(checkPost(statement(["1", "2", "3", "4", "5", "6"]), slug).errors.join("\n"), /at most 5 lines/);
});

test('the brand is never written as "Allfit" on its own', () => {
  assert.match(checkPost(statement(["Entrena con", "Allfit."]), slug).errors.join("\n"), /Allfit One/);
  assert.deepEqual(checkPost(statement(["Entrena con", "Allfit One."]), slug).errors, []);
  // A product name split across two lines of a headline is still a product name.
  assert.deepEqual(checkPost(statement(["Esto es Allfit", "Space."]), slug).errors, []);
});

test("hedging copy and the internal product are refused, in captions too", () => {
  assert.match(checkPost(statement(["Hola"], { caption: "Próximamente en tu gimnasio." }), slug).errors.join("\n"), /no hedging copy/);
  assert.match(checkPost(statement(["Hola"], { caption: "Lo vemos en Backoffice." }), slug).errors.join("\n"), /internal/);
});

function photo(extra: Record<string, unknown> = {}) {
  return { lang: "es", targets: ["instagram-feed"], slides: [{ template: "photo", photo: "IMG_2132", grade: "mono", title: ["Cada serie", "cuenta."], ...extra }] };
}

test("a photo slide names a photograph of the studio and a grade", () => {
  assert.deepEqual(checkPost(photo(), slug).errors, []);
  assert.match(checkPost(photo({ photo: "../raw/IMG_2132.PNG" }), slug).errors.join("\n"), /slides\[0\]\.photo/);
  assert.match(checkPost(photo({ grade: "sepia" }), slug).errors.join("\n"), /slides\[0\]\.grade: expected one of natural, ink, mono, signal/);
  assert.match(checkPost(photo({ tone: "void" }), slug).errors.join("\n"), /slides\[0\]\.tone: unknown field/);
  // Behind its subject a headline stands alone: there is no body to set.
  assert.deepEqual(checkPost(photo({ template: "photo-behind" }), slug).errors, []);
  assert.match(checkPost(photo({ template: "photo-behind", body: "Una línea." }), slug).errors.join("\n"), /slides\[0\]\.body: unknown field/);
  // With a product the slide also names a mockup, like the product slide does.
  assert.deepEqual(checkPost(photo({ template: "photo-product", mockup: "space-session", person: "Kevin" }), slug).errors, []);
  assert.match(checkPost(photo({ template: "photo-product" }), slug).errors.join("\n"), /slides\[0\]\.mockup: expected one of/);
  assert.match(checkPost(photo({ mockup: "space-session" }), slug).errors.join("\n"), /slides\[0\]\.mockup: unknown field/);
});

test("a photograph's notes hold one box, inside the photograph", () => {
  assert.deepEqual(parsePhotoNotes({ focus: { x: 0.3, y: 0.2, width: 0.4, height: 0.3 } }).errors, []);
  assert.match(parsePhotoNotes({ focus: { x: 0.8, y: 0.2, width: 0.4, height: 0.3 } }).errors.join("\n"), /runs past the edge/);
  assert.match(parsePhotoNotes({ focus: { x: 30, y: 20, width: 40, height: 30 } }).errors.join("\n"), /from 0 to 1/);
  assert.match(parsePhotoNotes({}).errors.join("\n"), /focus/);
});

test("a photograph is cropped around its focus, and the copy takes the side with more room", () => {
  const upright = { width: 2160, height: 3840 };
  const low = { x: 0.2, y: 0.55, width: 0.4, height: 0.2 };
  const high = { x: 0.3, y: 0.2, width: 0.4, height: 0.25 };

  for (const id of formatIds) {
    const format = formats[id];
    for (const focus of [low, high]) {
      const frame = framePhoto(upright, focus, format);
      // The photograph always covers the canvas, and the whole focus stays on it.
      assert.ok(frame.x <= 0 && frame.y <= 0 && frame.x + frame.width >= format.width - 0.5 && frame.y + frame.height >= format.height - 0.5, id);
      assert.ok(frame.focus.top >= 0 && frame.focus.top + frame.focus.height <= format.height + 0.5, id);
      assert.equal(frame.side, focus === low ? "top" : "floor", id);
      assert.ok(frame.reach > 0, id);
    }
  }

  // On a canvas of the photograph's own shape there is nothing to crop.
  const story = framePhoto(upright, low, formats["instagram-story"]);
  assert.deepEqual([story.x, story.y, story.width, story.height], [0, 0, 1080, 1920]);
  // On a square the crop moves the focus away from the copy: down to the floor of the safe area.
  const square = framePhoto(upright, low, formats["linkedin-square"]);
  assert.equal(Math.round(square.focus.top + square.focus.height), 1080 - formats["linkedin-square"].safe.bottom);
});

test("any slide may carry a tag, and a tag is a label", () => {
  assert.deepEqual(checkPost(photo({ tag: "Allfit Space" }), slug).errors, []);
  const tagged = (tag: string) => ({ lang: "es", targets: ["instagram-feed"], slides: [{ template: "statement", tone: "void", tag, title: ["Cada serie", "cuenta."] }] });
  assert.deepEqual(checkPost(tagged("Allfit Space"), slug).errors, []);
  assert.match(checkPost(tagged("Una frase entera no es una etiqueta"), slug).errors.join("\n"), /slides\[0\]\.tag: at most 28 characters/);
  // A tag is published copy, so the brand's rules read it too.
  assert.match(checkPost(tagged("Allfit"), slug).errors.join("\n"), /slides\[0\]/);
});

test("the product from close shows more of itself the less the slide says", () => {
  const close = (extra: Record<string, unknown> = {}) => ({ lang: "es", targets: ["instagram-feed"], slides: [{ template: "product-close", tone: "void", title: ["Cada serie", "cuenta."], mockup: "space-session", ...extra }] });
  assert.deepEqual(checkPost(close(), slug).errors, []);
  assert.match(checkPost(close({ mockup: "watch" }), slug).errors.join("\n"), /slides\[0\]\.mockup: expected one of/);
  for (const id of formatIds) {
    const format = formats[id];
    const bare = closeLines(format, { lines: 2, tag: false, body: false });
    const full = closeLines(format, { lines: 3, tag: true, body: true });
    assert.ok(bare.top < bare.from && bare.from < bare.solid, id);
    assert.equal(bare.solid + bare.room, format.height - format.safe.bottom, id);
    assert.ok(full.from < bare.from, id);
    // However much a slide says, a part of the object stays whole above the copy.
    assert.ok(closeLines(format, { lines: 5, tag: true, body: true }).from - full.top > 0, id);
  }
});

test("a photograph that shares the canvas with a product keeps its focus at the top", () => {
  const upright = { width: 2160, height: 3840 };
  const focus = { x: 0.3, y: 0.55, width: 0.4, height: 0.18 };
  for (const id of formatIds) {
    const format = formats[id];
    const frame = frameAbove(upright, focus, format);
    const bottom = frame.focus.top + frame.focus.height;
    assert.ok(frame.focus.top >= format.safe.top, id);
    // The stage starts under the focus, and the ground is solid before the photograph ends.
    assert.ok(format.height - frame.reach > bottom, id);
    assert.ok(frame.ground && frame.ground.from < bottom && frame.ground.solid > bottom, id);
    assert.ok(frame.ground.solid <= frame.y + frame.height + 0.5, id);
  }
});

test("a headline set behind the subject ends just under where the subject begins", () => {
  const upright = { width: 2160, height: 3840 };
  const focus = { x: 0.3, y: 0.3, width: 0.4, height: 0.25 };
  for (const id of formatIds) {
    const format = formats[id];
    const frame = frameBehind(upright, focus, format, 0.28);
    const subject = frame.y + 0.28 * frame.height;
    assert.equal(frame.side, "top", id);
    // The band reaches past the subject's top, by a small share of its own height and no more.
    assert.ok(frame.reach >= subject && frame.reach - subject < (subject - format.safe.top) * 0.2, id);
    assert.ok(frame.focus.top + frame.focus.height <= format.height - format.safe.bottom + 0.5, id);
  }
  // Without a matte the focus box stands in for the subject.
  const story = formats["instagram-story"];
  assert.ok(frameBehind(upright, focus, story).reach > frameBehind(upright, focus, story, 0.28).reach);
});

test("a grade levels a photograph before it maps it to the brand's colours", () => {
  const dim = { values: Array.from({ length: 400 }, (_, index) => 0.05 + (index % 20) * 0.01), columns: 20 };
  const levels = measureLevels(dim, { x: 0, y: 0, width: 1, height: 1 });
  assert.ok(levels.black < 0.07 && levels.white > 0.22 && levels.white < 0.25);

  const recipe = { dark: [0, 0, 0.1] as [number, number, number], light: [1, 1, 0.9] as [number, number, number], saturation: 0, contrast: 0.6, exposure: 0.44 };
  const curves = gradeCurves(levels, recipe);
  // A dim photograph is stretched, but never past the point where noise becomes texture.
  assert.equal(curves.slope, 2.4);
  assert.ok(curves.exponent >= 0.68 && curves.exponent < 1);
  const blue = curves.tables[2].split(" ").map(Number);
  assert.equal(blue.length, 17);
  assert.deepEqual([blue[0], blue.at(-1)], [0.1, 0.9]);
  // A bright photograph is not pulled down to the same exposure: that is the scrim's work.
  assert.ok(gradeCurves({ black: 0, white: 1, mean: 0.7, focus: 0.7 }, recipe).exponent <= 1.06);
});

test("every format keeps a safe area inside its canvas", () => {
  for (const id of formatIds) {
    const { width, height, safe } = formats[id];
    assert.ok(safe.left + safe.right < width / 2, id);
    assert.ok(safe.top + safe.bottom < height / 2, id);
  }
});
