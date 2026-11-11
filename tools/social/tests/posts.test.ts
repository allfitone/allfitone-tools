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

test("every format keeps a safe area inside its canvas", () => {
  for (const id of formatIds) {
    const { width, height, safe } = formats[id];
    assert.ok(safe.left + safe.right < width / 2, id);
    assert.ok(safe.top + safe.bottom < height / 2, id);
  }
});
