/**
 * Validates a `post.json` and turns it into a `Post`.
 *
 * Written by hand rather than with a schema library: the shape is small, the messages can
 * name the exact field an author has to fix, and the same module runs in the CLI and in the
 * browser preview without a dependency.
 */

import { formats, isFormatId } from "./formats.ts";
import type { Network } from "./formats.ts";
import { photoName } from "./photos/frame.ts";
import { grades, langs, mockupKinds, templateIds, tones } from "./post.ts";
import type { Grade, Lang, Lines, MockupKind, Post, Slide, Tone } from "./post.ts";

export interface ParseResult {
  post: Post | null;
  errors: string[];
}

export const slugPattern = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/;

const networks: readonly Network[] = ["instagram", "tiktok", "linkedin"];
const maxTitleLines = 5;
const maxLedgerRows = 6;
const maxSlides = 20;
const maxTagLength = 28;

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function oneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

class Issues {
  readonly list: string[] = [];
  add(path: string, message: string): void {
    this.list.push(`${path}: ${message}`);
  }
  unknownKeys(path: string, value: Json, known: readonly string[]): void {
    for (const key of Object.keys(value)) {
      if (!known.includes(key)) this.add(`${path}.${key}`, `unknown field; expected one of ${known.join(", ")}`);
    }
  }
}

function text(issues: Issues, path: string, value: unknown): string {
  if (isText(value)) return value;
  issues.add(path, "expected non-empty text");
  return "";
}

function optionalText(issues: Issues, path: string, value: unknown): string | undefined {
  if (value === undefined) return undefined;
  return text(issues, path, value);
}

function lines(issues: Issues, path: string, value: unknown): Lines {
  if (!Array.isArray(value) || value.length === 0) {
    issues.add(path, "expected a list of lines, one string per line of the headline");
    return [];
  }
  if (value.length > maxTitleLines) issues.add(path, `at most ${maxTitleLines} lines; this has ${value.length}`);
  return value.map((line, index) => text(issues, `${path}[${index}]`, line));
}

function tone(issues: Issues, path: string, value: unknown): Tone {
  if (oneOf(value, tones)) return value;
  issues.add(path, `expected one of ${tones.join(", ")}`);
  return "void";
}

function slide(issues: Issues, path: string, value: unknown): Slide | null {
  if (!isObject(value)) {
    issues.add(path, "expected an object");
    return null;
  }
  if (!oneOf(value.template, templateIds)) {
    issues.add(`${path}.template`, `expected one of ${templateIds.join(", ")}`);
    return null;
  }
  // Any slide may carry a tag: a label, not a sentence.
  const tag = optionalText(issues, `${path}.tag`, value.tag);
  if (tag !== undefined && tag.length > maxTagLength) issues.add(`${path}.tag`, `at most ${maxTagLength} characters; this has ${tag.length}`);
  const shaped = shape(issues, path, value, value.template);
  return shaped && tag !== undefined ? { ...shaped, tag } : shaped;
}

function shape(issues: Issues, path: string, value: Json, template: Slide["template"]): Slide {
  switch (template) {
    case "statement": {
      issues.unknownKeys(path, value, ["template", "tag", "tone", "title", "body"]);
      const body = optionalText(issues, `${path}.body`, value.body);
      return {
        template: "statement",
        tone: tone(issues, `${path}.tone`, value.tone),
        title: lines(issues, `${path}.title`, value.title),
        ...(body === undefined ? {} : { body }),
      };
    }
    case "ledger": {
      issues.unknownKeys(path, value, ["template", "tag", "tone", "keep", "leave"]);
      const keep = isObject(value.keep) ? value.keep : {};
      const leave = isObject(value.leave) ? value.leave : {};
      if (!isObject(value.keep)) issues.add(`${path}.keep`, "expected an object with label and value");
      if (!isObject(value.leave)) issues.add(`${path}.leave`, "expected an object with label and rows");
      const rows = Array.isArray(leave.rows) ? leave.rows : [];
      if (rows.length === 0) issues.add(`${path}.leave.rows`, "expected at least one row");
      if (rows.length > maxLedgerRows) issues.add(`${path}.leave.rows`, `at most ${maxLedgerRows} rows; this has ${rows.length}`);
      return {
        template: "ledger",
        tone: tone(issues, `${path}.tone`, value.tone),
        keep: {
          label: text(issues, `${path}.keep.label`, keep.label),
          value: text(issues, `${path}.keep.value`, keep.value),
        },
        leave: {
          label: text(issues, `${path}.leave.label`, leave.label),
          rows: rows.map((row, index) => {
            const rowPath = `${path}.leave.rows[${index}]`;
            const cells = isObject(row) ? row : {};
            if (!isObject(row)) issues.add(rowPath, "expected an object with label and value");
            return { label: text(issues, `${rowPath}.label`, cells.label), value: text(issues, `${rowPath}.value`, cells.value) };
          }),
        },
      };
    }
    case "product":
    case "product-close": {
      issues.unknownKeys(path, value, ["template", "tag", "tone", "title", "body", "mockup", "person"]);
      let mockup: MockupKind = "space-session";
      if (oneOf(value.mockup, mockupKinds)) mockup = value.mockup;
      else issues.add(`${path}.mockup`, `expected one of ${mockupKinds.join(", ")}`);
      const body = optionalText(issues, `${path}.body`, value.body);
      const person = optionalText(issues, `${path}.person`, value.person);
      return {
        template,
        tone: tone(issues, `${path}.tone`, value.tone),
        title: lines(issues, `${path}.title`, value.title),
        mockup,
        ...(body === undefined ? {} : { body }),
        ...(person === undefined ? {} : { person }),
      };
    }
    case "photo":
    case "photo-behind":
    case "photo-product": {
      const behind = template === "photo-behind";
      const product = template === "photo-product";
      const known = ["template", "tag", "photo", "grade", "title", ...(behind ? [] : ["body"]), ...(product ? ["mockup", "person"] : [])];
      issues.unknownKeys(path, value, known);
      const photo = typeof value.photo === "string" && photoName.test(value.photo) ? value.photo : "";
      if (!photo) issues.add(`${path}.photo`, "expected the photograph's file name without its extension, such as IMG_2132");
      let grade: Grade = "natural";
      if (oneOf(value.grade, grades)) grade = value.grade;
      else issues.add(`${path}.grade`, `expected one of ${grades.join(", ")}`);
      const title = lines(issues, `${path}.title`, value.title);
      if (behind) return { template: "photo-behind", photo, grade, title };
      const body = optionalText(issues, `${path}.body`, value.body);
      if (!product) return { template: "photo", photo, grade, title, ...(body === undefined ? {} : { body }) };
      let mockup: MockupKind = "space-session";
      if (oneOf(value.mockup, mockupKinds)) mockup = value.mockup;
      else issues.add(`${path}.mockup`, `expected one of ${mockupKinds.join(", ")}`);
      const person = optionalText(issues, `${path}.person`, value.person);
      return { template: "photo-product", photo, grade, title, mockup, ...(body === undefined ? {} : { body }), ...(person === undefined ? {} : { person }) };
    }
  }
}

/** `slug` is the post's folder name; it is not repeated inside the file. */
export function parsePost(raw: unknown, slug: string): ParseResult {
  const issues = new Issues();

  if (!slugPattern.test(slug)) {
    issues.add("folder", `"${slug}" must look like 2026-11-18-short-name (date, then lower-case words)`);
  }
  if (!isObject(raw)) {
    issues.add("post", "expected an object");
    return { post: null, errors: issues.list };
  }
  issues.unknownKeys("post", raw, ["lang", "targets", "slides", "caption", "alt"]);

  let lang: Lang = "es";
  if (oneOf(raw.lang, langs)) lang = raw.lang;
  else issues.add("lang", `expected one of ${langs.join(", ")}`);

  const targets = Array.isArray(raw.targets) ? raw.targets : [];
  if (targets.length === 0) issues.add("targets", `expected at least one of ${Object.keys(formats).join(", ")}`);
  const validTargets = targets.filter((target, index) => {
    if (isFormatId(target)) return true;
    issues.add(`targets[${index}]`, `unknown format; expected one of ${Object.keys(formats).join(", ")}`);
    return false;
  });
  if (new Set(validTargets).size !== validTargets.length) issues.add("targets", "lists the same format twice");

  const rawSlides = Array.isArray(raw.slides) ? raw.slides : [];
  if (rawSlides.length === 0) issues.add("slides", "expected at least one slide");
  if (rawSlides.length > maxSlides) issues.add("slides", `at most ${maxSlides} slides; this has ${rawSlides.length}`);
  const slides = rawSlides.map((entry, index) => slide(issues, `slides[${index}]`, entry)).filter((entry) => entry !== null);

  let caption: Post["caption"];
  if (typeof raw.caption === "string") {
    caption = text(issues, "caption", raw.caption);
  } else if (isObject(raw.caption)) {
    issues.unknownKeys("caption", raw.caption, networks);
    const perNetwork: Partial<Record<Network, string>> = {};
    for (const network of networks) {
      if (raw.caption[network] !== undefined) perNetwork[network] = text(issues, `caption.${network}`, raw.caption[network]);
    }
    caption = perNetwork;
  } else if (raw.caption !== undefined) {
    issues.add("caption", "expected text, or an object with a caption per network");
  }

  const alt = optionalText(issues, "alt", raw.alt);

  if (issues.list.length > 0) return { post: null, errors: issues.list };
  return {
    post: {
      slug,
      lang,
      targets: validTargets,
      slides,
      ...(caption === undefined ? {} : { caption }),
      ...(alt === undefined ? {} : { alt }),
    },
    errors: [],
  };
}
