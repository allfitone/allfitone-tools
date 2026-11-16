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
import { circledVoices, grades, langs, markPlaces, mockupKinds, partnerJoints, partnerLayouts, photoFits, posterBrands, sweeps, templateIds, tones } from "./post.ts";
import type { CircledSlide, ProductCalloutSlide, Grade, Lang, Lines, MarkPlace, MockupKind, PartnerSlide, PhotoLineSlide, PhotoMarkSlide, PhotoPoint, PhotoPosterSlide, Post, Slide, Tone } from "./post.ts";

export interface ParseResult {
  post: Post | null;
  errors: string[];
}

export const slugPattern = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/;

const networks: readonly Network[] = ["instagram", "tiktok", "linkedin"];
const maxTitleLines = 5;
const maxQuietLines = 4;
/** A poster's phrase is read in one look. */
const maxPosterLines = 3;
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

/** A place on a photograph, or nothing when the value is not one. */
function photoPoint(value: unknown): PhotoPoint | null {
  const share = (part: unknown) => (typeof part === "number" && part >= 0 && part <= 1 ? part : null);
  const x = typeof value === "object" && value !== null && "x" in value ? share(value.x) : null;
  const y = typeof value === "object" && value !== null && "y" in value ? share(value.y) : null;
  return x === null || y === null ? null : { x, y };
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
  // The mark stands alone and a quiet line is said alone: `shape` has already refused a tag beside them.
  if (shaped.template === "photo-mark" || shaped.template === "photo-line" || shaped.template === "photo-poster" || shaped.template === "circled" || tag === undefined) return shaped;
  return { ...shaped, tag };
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
    case "circled": {
      issues.unknownKeys(path, value, ["template", "title", "circle", "voice", "wall", "brand"]);
      const title = lines(issues, `${path}.title`, value.title);
      const circle = typeof value.circle === "string" ? value.circle : "";
      if (title.filter((line) => line === circle).length !== 1) issues.add(`${path}.circle`, "expected one of the title's lines, written as it is there");
      const circled: CircledSlide = { template: "circled", title, circle };
      if (oneOf(value.voice, circledVoices)) circled.voice = value.voice;
      else if (value.voice !== undefined) issues.add(`${path}.voice`, `expected one of ${circledVoices.join(", ")}`);
      if (typeof value.wall === "string" && photoName.test(value.wall)) circled.wall = value.wall;
      else if (value.wall !== undefined) issues.add(`${path}.wall`, "expected the wall's file name without its extension, such as brick-wall");
      if ((circled.voice === "spray") !== (value.wall !== undefined)) issues.add(`${path}.wall`, "a spray phrase needs a wall, and only a spray phrase takes one");
      if (oneOf(value.brand, posterBrands)) circled.brand = value.brand;
      else if (value.brand !== undefined) issues.add(`${path}.brand`, `expected one of ${posterBrands.join(", ")}`);
      return circled;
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
    case "product-callout": {
      issues.unknownKeys(path, value, ["template", "tag", "tone", "title", "giant", "body", "mockup", "person"]);
      let mockup: MockupKind = "space-session";
      if (oneOf(value.mockup, mockupKinds)) mockup = value.mockup;
      else issues.add(`${path}.mockup`, `expected one of ${mockupKinds.join(", ")}`);
      const title = lines(issues, `${path}.title`, value.title);
      const body = optionalText(issues, `${path}.body`, value.body);
      const person = optionalText(issues, `${path}.person`, value.person);
      const pulled: ProductCalloutSlide = { template: "product-callout", tone: tone(issues, `${path}.tone`, value.tone), title, mockup };
      const giant: unknown = value.giant;
      if (typeof giant === "string" && title.filter((line) => line === giant).length === 1) pulled.giant = giant;
      else if (giant !== undefined) issues.add(`${path}.giant`, "expected one of the title's lines, written as it is there");
      if (body !== undefined) pulled.body = body;
      if (person !== undefined) pulled.person = person;
      return pulled;
    }
    case "partner": {
      issues.unknownKeys(path, value, ["template", "tag", "tone", "asset", "title", "layout", "joint", "lockup", "size"]);
      const asset = typeof value.asset === "string" && photoName.test(value.asset) ? value.asset : "";
      if (!asset) issues.add(`${path}.asset`, "expected the asset's file name without its extension, such as partner-logo");
      const layout: unknown = value.layout;
      if (layout !== undefined && !oneOf(layout, partnerLayouts)) issues.add(`${path}.layout`, `expected one of ${partnerLayouts.join(", ")}`);
      const size: unknown = value.size;
      const sized = typeof size === "number" && size >= 0.5 && size <= 1;
      if (size !== undefined && !sized) issues.add(`${path}.size`, "expected the pair's size against the largest that fits, from 0.5 to 1");
      const joint: unknown = value.joint;
      if (joint !== undefined && !oneOf(joint, partnerJoints)) issues.add(`${path}.joint`, `expected one of ${partnerJoints.join(", ")}`);
      const lockup: unknown = value.lockup;
      const reduced = typeof lockup === "number" && lockup >= 0.4 && lockup <= 1;
      if (lockup !== undefined && !reduced) issues.add(`${path}.lockup`, "expected the lockup's size against its usual one, from 0.4 to 1");
      let ground: PartnerSlide["tone"] = "void";
      if (value.tone === "void" || value.tone === "chalk" || value.tone === "white") ground = value.tone;
      else issues.add(`${path}.tone`, value.tone === "signal" ? "the lockup's cyan vanishes on the signal ground; set a partner on void, chalk or white" : "expected one of void, chalk, white");
      return {
        template: "partner",
        tone: ground,
        asset,
        ...(value.title === undefined ? {} : { title: lines(issues, `${path}.title`, value.title) }),
        ...(oneOf(layout, partnerLayouts) ? { layout } : {}),
        ...(oneOf(joint, partnerJoints) ? { joint } : {}),
        ...(typeof size === "number" && sized ? { size } : {}),
        ...(typeof lockup === "number" && reduced ? { lockup } : {}),
      };
    }
    case "asset": {
      issues.unknownKeys(path, value, ["template", "tag", "tone", "asset", "title"]);
      const asset = typeof value.asset === "string" && photoName.test(value.asset) ? value.asset : "";
      if (!asset) issues.add(`${path}.asset`, "expected the asset's file name without its extension, such as partner-logo");
      return { template: "asset", tone: value.tone === "white" ? "white" : tone(issues, `${path}.tone`, value.tone), asset, ...(value.title === undefined ? {} : { title: lines(issues, `${path}.title`, value.title) }) };
    }
    case "photo-mark": {
      issues.unknownKeys(path, value, ["template", "photo", "grade", "mark", "tip", "height", "frame"]);
      const photo = typeof value.photo === "string" && photoName.test(value.photo) ? value.photo : "";
      if (!photo) issues.add(`${path}.photo`, "expected the photograph's file name without its extension, such as IMG_2132");
      let grade: Grade = "natural";
      if (oneOf(value.grade, grades)) grade = value.grade;
      else issues.add(`${path}.grade`, `expected one of ${grades.join(", ")}`);
      let mark: MarkPlace = "sign";
      if (oneOf(value.mark, markPlaces)) mark = value.mark;
      else issues.add(`${path}.mark`, `expected one of ${markPlaces.join(", ")}`);
      const marked: PhotoMarkSlide = { template: "photo-mark", photo, grade, mark };

      if (oneOf(value.frame, photoFits)) marked.frame = value.frame;
      else if (value.frame !== undefined) issues.add(`${path}.frame`, `expected one of ${photoFits.join(", ")}`);

      const tall: unknown = value.height;
      if (tall !== undefined && mark === "sign") issues.add(`${path}.height`, "a mark that signs has its own height; only one set behind or over is told it");
      else if (typeof tall === "number" && tall > 0 && tall <= 1) marked.height = tall;
      else if (tall !== undefined) issues.add(`${path}.height`, "expected the mark's height as a fraction of the photograph's, such as 0.4");

      if (value.tip === undefined) return marked;
      const tip = photoPoint(value.tip);
      if (!tip) {
        issues.add(`${path}.tip`, 'expected a place on the photograph as fractions of it, such as { "x": 0.3, "y": 0.7 }');
        return marked;
      }
      if (mark === "sign") issues.add(`${path}.tip`, "a mark that signs has its own place; only one set behind or over has a tip to place");
      marked.tip = tip;
      return marked;
    }
    case "photo-poster": {
      issues.unknownKeys(path, value, ["template", "photo", "grade", "title", "brand", "grain", "frame", "speed", "sweep"]);
      const photo = typeof value.photo === "string" && photoName.test(value.photo) ? value.photo : "";
      if (!photo) issues.add(`${path}.photo`, "expected the photograph's file name without its extension, such as IMG_2132");
      let grade: Grade = "natural";
      if (oneOf(value.grade, grades)) grade = value.grade;
      else issues.add(`${path}.grade`, `expected one of ${grades.join(", ")}`);
      const title = lines(issues, `${path}.title`, value.title);
      if (title.length > maxPosterLines) issues.add(`${path}.title`, `a poster's phrase is at most ${maxPosterLines} lines; this has ${title.length}`);
      const grain: unknown = value.grain;
      const grained = typeof grain === "number" && grain >= 0 && grain <= 1;
      if (grain !== undefined && !grained) issues.add(`${path}.grain`, "expected how much grain, from 0 to 1");
      const postered: PhotoPosterSlide = { template: "photo-poster", photo, grade, title, ...(typeof grain === "number" && grained ? { grain } : {}) };
      const speed: unknown = value.speed;
      if (typeof speed === "number" && speed >= 0 && speed <= 1) postered.speed = speed;
      else if (speed !== undefined) issues.add(`${path}.speed`, "expected how far the photograph is swept, from 0 to 1");
      if (oneOf(value.brand, posterBrands)) postered.brand = value.brand;
      else if (value.brand !== undefined) issues.add(`${path}.brand`, `expected one of ${posterBrands.join(", ")}`);
      if (oneOf(value.sweep, sweeps)) postered.sweep = value.sweep;
      else if (value.sweep !== undefined) issues.add(`${path}.sweep`, `expected one of ${sweeps.join(", ")}`);
      if (oneOf(value.frame, photoFits)) postered.frame = value.frame;
      else if (value.frame !== undefined) issues.add(`${path}.frame`, `expected one of ${photoFits.join(", ")}`);
      return postered;
    }
    case "photo-line": {
      issues.unknownKeys(path, value, ["template", "photo", "grade", "title", "at", "frame"]);
      const photo = typeof value.photo === "string" && photoName.test(value.photo) ? value.photo : "";
      if (!photo) issues.add(`${path}.photo`, "expected the photograph's file name without its extension, such as IMG_2132");
      let grade: Grade = "natural";
      if (oneOf(value.grade, grades)) grade = value.grade;
      else issues.add(`${path}.grade`, `expected one of ${grades.join(", ")}`);
      const title = lines(issues, `${path}.title`, value.title);
      if (title.length > maxQuietLines) issues.add(`${path}.title`, `a quiet line is at most ${maxQuietLines} lines; this has ${title.length}`);
      const at = photoPoint(value.at);
      if (!at) issues.add(`${path}.at`, 'expected where the line goes on the photograph, as fractions of it, such as { "x": 0.2, "y": 0.3 }');
      const lined: PhotoLineSlide = { template: "photo-line", photo, grade, title, at: at ?? { x: 0.5, y: 0.5 } };
      if (oneOf(value.frame, photoFits)) lined.frame = value.frame;
      else if (value.frame !== undefined) issues.add(`${path}.frame`, `expected one of ${photoFits.join(", ")}`);
      return lined;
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
