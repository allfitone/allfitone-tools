/**
 * The post contract: what the engine accepts, what it refuses, and that the posts in the
 * repository are publishable. Rendering is checked by `npm run images render`, which needs
 * a browser; these run anywhere.
 */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { mockupKinds, mockupShapes } from "@allfitone-tools/brand-kit/mockups/data.ts";

import { checkPost } from "../src/check.ts";
import { formatIds, formats } from "../src/formats.ts";
import { parseAssetNotes } from "../src/photos/asset.ts";
import { frameAbove, frameAlone, frameBehind, framePhoto, frameWhole, frameWidth, parsePhotoNotes } from "../src/photos/frame.ts";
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

test("a photograph can carry the mark and nothing else", () => {
  const marked = (extra: Record<string, unknown> = {}) => ({ lang: "es", targets: ["instagram-feed"], slides: [{ template: "photo-mark", photo: "IMG_2132", grade: "mono", mark: "behind", ...extra }] });
  assert.deepEqual(checkPost(marked(), slug).errors, []);
  assert.deepEqual(checkPost(marked({ mark: "sign" }), slug).errors, []);
  assert.match(checkPost(marked({ mark: "corner" }), slug).errors.join("\n"), /slides\[0\]\.mark: expected one of behind, over, sign/);
  // The tip is a place on the photograph, and a mark that signs has none to place.
  assert.deepEqual(checkPost(marked({ tip: { x: 0.31, y: 0.7 } }), slug).errors, []);
  assert.match(checkPost(marked({ tip: { x: 31, y: 0.7 } }), slug).errors.join("\n"), /slides\[0\]\.tip: expected a place on the photograph/);
  assert.match(checkPost(marked({ mark: "sign", tip: { x: 0.31, y: 0.7 } }), slug).errors.join("\n"), /slides\[0\]\.tip: a mark that signs has its own place/);
  assert.deepEqual(checkPost(marked({ mark: "over", tip: { x: 0.62, y: 0.42 }, height: 0.26 }), slug).errors, []);
  assert.deepEqual(checkPost(marked({ tip: { x: 0.31, y: 0.7 }, height: 0.4 }), slug).errors, []);
  assert.deepEqual(checkPost(marked({ height: 0.6 }), slug).errors, []);
  assert.match(checkPost(marked({ mark: "sign", height: 0.4 }), slug).errors.join("\n"), /slides\[0\]\.height: a mark that signs has its own height/);
  assert.match(checkPost(marked({ tip: { x: 0.31, y: 0.7 }, height: 40 }), slug).errors.join("\n"), /slides\[0\]\.height: expected the mark's height/);
  // Whole, no edge of the photograph is cropped; it stands against the edge that is not quiet.
  assert.deepEqual(checkPost(marked({ frame: "whole" }), slug).errors, []);
  assert.match(checkPost(marked({ frame: "contain" }), slug).errors.join("\n"), /slides\[0\]\.frame: expected one of fill, whole, width/);
  const tall = { width: 1024, height: 1536 };
  for (const id of formatIds) {
    const format = formats[id];
    const whole = frameWhole(tall, { x: 0.24, y: 0.37, width: 0.42, height: 0.25 }, format, "top");
    assert.ok(whole.x >= -0.5 && whole.y >= -0.5 && whole.x + whole.width <= format.width + 0.5 && whole.y + whole.height <= format.height + 0.5, id);
    assert.ok(Math.abs(whole.y + whole.height - format.height) < 0.5, id);
    // Kept to its width, its sides are the canvas's; only the height is cropped or left open.
    const wide = frameWidth(tall, { x: 0.37, y: 0.19, width: 0.33, height: 0.31 }, format, "top");
    assert.ok(wide.x === 0 && Math.abs(wide.width - format.width) < 0.5, id);
    assert.ok(wide.height <= format.height ? Math.abs(wide.y + wide.height - format.height) < 0.5 : wide.y <= 0 && wide.y + wide.height >= format.height - 0.5, id);
  }
  // Nothing is written on it: no headline, no tag.
  assert.match(checkPost(marked({ title: ["Cada serie", "cuenta."] }), slug).errors.join("\n"), /slides\[0\]\.title: unknown field/);
  assert.match(checkPost(marked({ tag: "Allfit Space" }), slug).errors.join("\n"), /slides\[0\]\.tag: unknown field/);

  const upright = { width: 2160, height: 3840 };
  const focus = { x: 0.24, y: 0.47, width: 0.4, height: 0.23 };
  for (const id of formatIds) {
    const format = formats[id];
    const frame = frameAlone(upright, focus, format);
    // The photograph covers the canvas and its focus stays whole inside it.
    assert.ok(frame.x <= 0 && frame.y <= 0 && frame.x + frame.width >= format.width - 0.5 && frame.y + frame.height >= format.height - 0.5, id);
    assert.ok(frame.focus.top >= 0 && frame.focus.top + frame.focus.height <= format.height, id);
  }
});

test("a product can have its one piece pulled out, under a headline with a giant line", () => {
  const pulled = (extra: Record<string, unknown> = {}) => ({
    lang: "es",
    targets: ["instagram-feed"],
    slides: [{ template: "product-callout", tone: "signal", title: ["Cada serie", "cuenta."], mockup: "space-session", ...extra }],
  });
  assert.deepEqual(checkPost(pulled(), slug).errors, []);
  assert.deepEqual(checkPost(pulled({ giant: "cuenta.", tag: "Allfit Space", body: "Tu sesión, serie por serie." }), slug).errors, []);
  assert.match(checkPost(pulled({ giant: "cuenta" }), slug).errors.join("\n"), /slides\[0\]\.giant: expected one of the title's lines/);
  assert.match(checkPost(pulled({ mockup: "watch" }), slug).errors.join("\n"), /slides\[0\]\.mockup: expected one of/);
  assert.match(checkPost(pulled({ callout: "row" }), slug).errors.join("\n"), /slides\[0\]/);
});

test("a phrase can stand alone with one of its lines circled", () => {
  const circled = (extra: Record<string, unknown> = {}) => ({
    lang: "en",
    targets: ["instagram-feed"],
    slides: [{ template: "circled", title: ["All the", "fitness", "in one", "place."], circle: "fitness", ...extra }],
  });
  assert.deepEqual(checkPost(circled(), slug).errors, []);
  assert.deepEqual(checkPost(circled({ brand: "lockup" }), slug).errors, []);
  assert.deepEqual(checkPost(circled({ voice: "loud" }), slug).errors, []);
  assert.deepEqual(checkPost(circled({ voice: "spray", wall: "brick-wall" }), slug).errors, []);
  assert.match(checkPost(circled({ voice: "spray" }), slug).errors.join("\n"), /slides\[0\]\.wall: a spray phrase needs a wall/);
  assert.match(checkPost(circled({ wall: "brick-wall" }), slug).errors.join("\n"), /slides\[0\]\.wall: a spray phrase needs a wall/);
  assert.match(checkPost(circled({ voice: "angry" }), slug).errors.join("\n"), /slides\[0\]\.voice: expected one of plain, loud/);
  assert.match(checkPost(circled({ circle: "fit" }), slug).errors.join("\n"), /slides\[0\]\.circle: expected one of the title's lines/);
  assert.match(checkPost(circled({ circle: undefined }), slug).errors.join("\n"), /slides\[0\]\.circle/);
  assert.match(checkPost(circled({ brand: "name" }), slug).errors.join("\n"), /slides\[0\]\.brand: expected one of mark, lockup/);
  assert.match(checkPost(circled({ tag: "Hoy" }), slug).errors.join("\n"), /slides\[0\]/);
});

test("a photograph can be a poster: the mark, one phrase, and grain", () => {
  const poster = (extra: Record<string, unknown> = {}) => ({
    lang: "es",
    targets: ["instagram-feed"],
    slides: [{ template: "photo-poster", photo: "EDIT_0004", grade: "mono", title: ["Dos líneas", "y nada más"], ...extra }],
  });
  assert.deepEqual(checkPost(poster(), slug).errors, []);
  assert.deepEqual(checkPost(poster({ grain: 0, frame: "width" }), slug).errors, []);
  assert.deepEqual(checkPost(poster({ speed: 0.6, sweep: "down" }), slug).errors, []);
  assert.deepEqual(checkPost(poster({ brand: "lockup" }), slug).errors, []);
  assert.match(checkPost(poster({ brand: "name" }), slug).errors.join("\n"), /slides\[0\]\.brand: expected one of mark, lockup/);
  assert.match(checkPost(poster({ speed: 3 }), slug).errors.join("\n"), /slides\[0\]\.speed: expected how far the photograph is swept/);
  assert.match(checkPost(poster({ sweep: "sideways" }), slug).errors.join("\n"), /slides\[0\]\.sweep: expected one of across, down/);
  assert.match(checkPost(poster({ grain: 2 }), slug).errors.join("\n"), /slides\[0\]\.grain: expected how much grain, from 0 to 1/);
  assert.match(checkPost(poster({ title: ["a", "b", "c", "d"] }), slug).errors.join("\n"), /slides\[0\]\.title: a poster's phrase is at most 3 lines/);
  // The phrase is said alone, and it is still copy: the brand's name is checked in it.
  assert.match(checkPost(poster({ tag: "Hoy" }), slug).errors.join("\n"), /slides\[0\]/);
  assert.notDeepEqual(checkPost(poster({ title: ["Allfit", "empieza"] }), slug).errors, []);
});

test("a photograph can carry one quiet line and the mark", () => {
  const lined = (extra: Record<string, unknown> = {}) => ({
    lang: "es",
    targets: ["instagram-feed"],
    slides: [{ template: "photo-line", photo: "EDIT_0004", grade: "natural", title: ["Esto apenas", "comienza."], at: { x: 0.2, y: 0.3 }, ...extra }],
  });
  assert.deepEqual(checkPost(lined(), slug).errors, []);
  assert.deepEqual(checkPost(lined({ frame: "whole" }), slug).errors, []);
  assert.match(checkPost(lined({ at: undefined }), slug).errors.join("\n"), /slides\[0\]\.at: expected where the line goes/);
  assert.match(checkPost(lined({ at: { x: 2, y: 0.3 } }), slug).errors.join("\n"), /slides\[0\]\.at: expected where the line goes/);
  assert.match(checkPost(lined({ title: ["a", "b", "c", "d", "e"] }), slug).errors.join("\n"), /slides\[0\]\.title: a quiet line is at most 4 lines/);
  // It is said alone, and it is still copy: the brand's name is checked in it.
  assert.match(checkPost(lined({ tag: "Hoy" }), slug).errors.join("\n"), /slides\[0\]/);
  assert.notDeepEqual(checkPost(lined({ title: ["Allfit", "empieza."] }), slug).errors, []);
});

test("the brand can stand beside another company's logo", () => {
  const partner = (extra: Record<string, unknown> = {}) => ({
    lang: "es",
    targets: ["instagram-feed"],
    slides: [{ template: "partner", tone: "void", asset: "partner-logo", title: ["Una línea", "que une a las dos."], ...extra }],
  });
  assert.deepEqual(checkPost(partner(), slug).errors, []);
  assert.deepEqual(checkPost(partner({ tone: "chalk", tag: "Alianza" }), slug).errors, []);
  // The two marks can say it alone: the line is the author's to add.
  assert.deepEqual(checkPost(partner({ title: undefined }), slug).errors, []);
  assert.match(checkPost(partner({ title: "Una línea" }), slug).errors.join("\n"), /slides\[0\]\.title: expected a list of lines/);
  // The author may choose what joins the two and bring the lockup down, never up.
  assert.deepEqual(checkPost(partner({ joint: "rule", lockup: 0.8 }), slug).post?.slides[0], { template: "partner", tone: "void", asset: "partner-logo", title: ["Una línea", "que une a las dos."], joint: "rule", lockup: 0.8 });
  assert.match(checkPost(partner({ joint: "plus" }), slug).errors.join("\n"), /slides\[0\]\.joint: expected one of cross, rule, none/);
  assert.match(checkPost(partner({ cross: true }), slug).errors.join("\n"), /slides\[0\]\.cross: unknown field/);
  assert.deepEqual(checkPost(partner({ size: 0.85 }), slug).errors, []);
  assert.match(checkPost(partner({ size: 1.2 }), slug).errors.join("\n"), /slides\[0\]\.size: expected the pair's size/);
  assert.deepEqual(checkPost(partner({ layout: "stack" }), slug).errors, []);
  assert.match(checkPost(partner({ layout: "column" }), slug).errors.join("\n"), /slides\[0\]\.layout: expected one of row, stack/);
  assert.match(checkPost(partner({ lockup: 1.5 }), slug).errors.join("\n"), /slides\[0\]\.lockup: expected the lockup's size/);
  // The asset is a name in the studio folder, never a path.
  assert.match(checkPost(partner({ asset: "../assets/partner-logo.svg" }), slug).errors.join("\n"), /slides\[0\]\.asset: expected the asset's file name/);
  assert.match(checkPost(partner({ asset: undefined }), slug).errors.join("\n"), /slides\[0\]\.asset/);
  // The lockup's cyan has nothing to stand on over the signal ground.
  assert.match(checkPost(partner({ tone: "signal" }), slug).errors.join("\n"), /slides\[0\]\.tone: the lockup's cyan vanishes/);
  assert.match(checkPost(partner({ tone: "sepia" }), slug).errors.join("\n"), /slides\[0\]\.tone: expected one of void, chalk, white/);
  // White is the ground other companies draw their logos for; only the asset templates take it.
  assert.deepEqual(checkPost(partner({ tone: "white" }), slug).errors, []);
  assert.match(checkPost(partner({ body: "Más texto." }), slug).errors.join("\n"), /slides\[0\]\.body: unknown field/);
  // The line is copy like any other: the brand's name is checked in it.
  assert.notDeepEqual(checkPost(partner({ title: ["Allfit y su aliado."] }), slug).errors, []);
});

test("an asset can stand alone on any tone", () => {
  const alone = (extra: Record<string, unknown> = {}) => ({ lang: "es", targets: ["instagram-feed"], slides: [{ template: "asset", tone: "void", asset: "partner-logo", ...extra }] });
  assert.deepEqual(checkPost(alone(), slug).errors, []);
  assert.deepEqual(checkPost(alone({ tone: "signal", title: ["Una línea."] }), slug).errors, []);
  assert.deepEqual(checkPost(alone({ tone: "white" }), slug).errors, []);
  assert.match(checkPost(alone({ asset: "assets/partner-logo.svg" }), slug).errors.join("\n"), /slides\[0\]\.asset: expected the asset's file name/);
  assert.match(checkPost(alone({ mockup: "space-session" }), slug).errors.join("\n"), /slides\[0\]\.mockup: unknown field/);
});

test("an asset's notes hold what its owner asks: clear space, and whether it is a badge", () => {
  assert.deepEqual(parseAssetNotes({ clear: 0.42, badge: true }).notes, { clear: 0.42, badge: true });
  // Both are optional: an asset that says nothing asks for nothing.
  assert.deepEqual(parseAssetNotes({}).notes, { clear: 0, badge: false });
  assert.match(parseAssetNotes({ clear: 40 }).errors.join("\n"), /clear: expected the clear space as a fraction/);
  assert.match(parseAssetNotes({ badge: "yes" }).errors.join("\n"), /badge: expected true or false/);
  assert.match(parseAssetNotes({ size: 2 }).errors.join("\n"), /size: unknown field/);
  assert.match(parseAssetNotes([]).errors.join("\n"), /expected an object/);
});

test("any slide may carry a tag, and a tag is a label", () => {
  assert.deepEqual(checkPost(photo({ tag: "Allfit Space" }), slug).errors, []);
  const tagged = (tag: string) => ({ lang: "es", targets: ["instagram-feed"], slides: [{ template: "statement", tone: "void", tag, title: ["Cada serie", "cuenta."] }] });
  assert.deepEqual(checkPost(tagged("Allfit Space"), slug).errors, []);
  assert.match(checkPost(tagged("Una frase entera no es una etiqueta"), slug).errors.join("\n"), /slides\[0\]\.tag: at most 28 characters/);
  // A tag is published copy, so the brand's rules read it too.
  assert.match(checkPost(tagged("Allfit"), slug).errors.join("\n"), /slides\[0\]/);
});

test("a product slide shows any of the mockups, and every mockup says its shape", () => {
  const shown = (mockup: string) => ({ lang: "es", targets: ["instagram-feed"], slides: [{ template: "product", tone: "void", title: ["Cada serie", "cuenta."], mockup }] });
  for (const kind of mockupKinds) {
    assert.deepEqual(checkPost(shown(kind), slug).errors, [], kind);
    assert.ok(["phone", "panel", "card"].includes(mockupShapes[kind]), kind);
  }
  // Every screen of the app is shown on the phone, whatever it is named.
  for (const kind of mockupKinds.filter((kind) => kind.startsWith("space-"))) assert.equal(mockupShapes[kind], "phone", kind);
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
