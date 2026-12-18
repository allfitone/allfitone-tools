/**
 * Validates a `video.json` and turns it into a `Recipe`.
 *
 * Written by hand, like the images tool's: the messages name the field an author has to fix.
 * This checks shape only. Whether a moment exists (a beat past the end, a word the take
 * never says) is found when the clock is resolved, in `plan.ts`.
 */

import { langs, tones } from "@allfitone-tools/brand-kit/brand.ts";
import { checkCopy } from "@allfitone-tools/brand-kit/copy-rules.ts";
import type { CopyEntry } from "@allfitone-tools/brand-kit/copy-rules.ts";
import { mockupKinds } from "@allfitone-tools/brand-kit/mockups/data.ts";
import { isMealHour } from "@allfitone-tools/brand-kit/mockups/meal.ts";
import { phoneKinds, phoneScreens } from "@allfitone-tools/brand-kit/mockups/screens.ts";

import { Issues, isNumber, isObject, isText } from "./issues.ts";
import type { Json } from "./issues.ts";
import { enters, formatIds, macroSubjects, overlayTypes, sceneTypes, sessionMomentNames } from "./types.ts";
import type { Box, Clip, Footage, Lines, Moment, Music, Overlay, PhoneShow, Recipe, Scene, Screen, Span, Tone } from "./types.ts";

export const slugPattern = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/;

const maxLines = 5;
const maxHits = 32;
const maxRows = 6;
const maxScreens = 4;
const minChips = 3;
const maxChips = 12;
const maxChipChars = 32;
const maxSeconds = 600;

function lines(issues: Issues, path: string, value: unknown): Lines {
  if (!Array.isArray(value) || value.length === 0) {
    issues.add(path, "expected a list of lines, one string per line");
    return [];
  }
  if (value.length > maxLines) issues.add(path, `at most ${maxLines} lines; this has ${value.length}`);
  return value.map((line, index) => issues.text(`${path}[${index}]`, line));
}

function moment(issues: Issues, path: string, value: unknown): Moment {
  if (isNumber(value) && value >= 0 && value <= maxSeconds) return value;
  if (isObject(value) && "beat" in value) {
    issues.unknownKeys(path, value, ["beat", "offset"]);
    return { beat: issues.number(`${path}.beat`, value.beat, 0, 4000), offset: issues.optionalNumber(`${path}.offset`, value.offset, -10, 10) };
  }
  if (isObject(value) && "word" in value) {
    issues.unknownKeys(path, value, ["word", "nth", "edge", "offset"]);
    const word = isText(value.word) || (isNumber(value.word) && Number.isInteger(value.word) && value.word >= 0) ? value.word : null;
    if (word === null) issues.add(`${path}.word`, "expected the word's text, or its position in the transcript starting at 0");
    return {
      word: word ?? 0,
      nth: issues.optionalNumber(`${path}.nth`, value.nth, 1, 200),
      edge: value.edge === undefined ? undefined : issues.choice(`${path}.edge`, value.edge, ["start", "end"], "start"),
      offset: issues.optionalNumber(`${path}.offset`, value.offset, -10, 10),
    };
  }
  issues.add(path, 'expected seconds (4.5), a beat ({ "beat": 8 }) or a word ({ "word": "historial" })');
  return 0;
}

function span(issues: Issues, path: string, value: unknown): Span {
  if (isNumber(value) && value > 0 && value <= maxSeconds) return value;
  if (isObject(value) && "beats" in value) {
    issues.unknownKeys(path, value, ["beats"]);
    const beats = issues.number(`${path}.beats`, value.beats, 0.25, 1000);
    return { beats };
  }
  issues.add(path, 'expected seconds (2.5) or beats ({ "beats": 4 })');
  return 1;
}

function tone(issues: Issues, path: string, value: unknown): Tone {
  return issues.choice(path, value, tones, "void");
}

const screenKeys = ["title", "body", "mockup", "person"] as const;

function screen(issues: Issues, path: string, value: Json): Screen {
  return {
    title: lines(issues, `${path}.title`, value.title),
    body: issues.optionalText(`${path}.body`, value.body),
    mockup: issues.choice(`${path}.mockup`, value.mockup, mockupKinds, "space-session"),
    person: issues.optionalText(`${path}.person`, value.person),
  };
}

/** A meal as a recipe names it: a picture in the studio's assets and, if one is given, the hour it is taken at. */
function meal(issues: Issues, path: string, value: Json): { meal: string; hour?: string } {
  const name = issues.text(`${path}.meal`, value.meal);
  // It names files, so it is held to what every file system reads the same way.
  if (name !== "" && !/^[a-z0-9][a-z0-9-]*$/.test(name)) issues.add(`${path}.meal`, "expected the name of a picture in the studio's assets, without its extension: lower case, digits and hyphens");
  const hour = value.hour === undefined ? "" : issues.text(`${path}.hour`, value.hour);
  if (hour !== "" && !isMealHour(hour)) issues.add(`${path}.hour`, "expected an hour of twenty-four, as 12:30");
  return { meal: name, ...(hour === "" ? {} : { hour }) };
}

/** One phone of a pair: a screen of the app or a meal, never both. */
function phone(issues: Issues, path: string, value: unknown): PhoneShow {
  if (!isObject(value)) issues.add(path, "expected { mockup } or { meal }");
  const fields: Json = isObject(value) ? value : {};
  issues.unknownKeys(path, fields, ["mockup", "meal", "hour"]);
  if (fields.meal !== undefined) {
    if (fields.mockup !== undefined) issues.add(`${path}.mockup`, "a phone shows a mockup or a meal, not both");
    return meal(issues, path, fields);
  }
  if (fields.hour !== undefined) issues.add(`${path}.hour`, "only a meal is taken at an hour");
  return { mockup: issues.choice(`${path}.mockup`, fields.mockup, phoneKinds, "space-session") };
}

const sceneKeys = {
  slam: ["hits", "every", "hold", "tones"],
  phrase: ["tone", "lines", "every", "hold"],
  screens: ["tone", "screens", "every"],
  chips: ["tone", "title", "items", "highlight", "duration"],
  statement: ["tone", "title", "body", "duration"],
  versus: ["tone", "keep", "leave", "duration"],
  product: ["tone", ...screenKeys, "duration"],
  figure: ["tone", "value", "from", "unit", "label", "duration"],
  spotlight: ["mockup", "meal", "hour", "moments", "duration"],
  macro: ["subject", "meal", "hour", "duration"],
  pair: ["tone", "title", "body", "phones", "duration"],
  signoff: ["tone", "line", "handle", "duration"],
} as const;

function scene(issues: Issues, path: string, value: unknown): Scene | null {
  if (!isObject(value)) {
    issues.add(path, "expected an object");
    return null;
  }
  const type = value.type;
  if (typeof type !== "string" || !(sceneTypes as readonly string[]).includes(type)) {
    issues.add(`${path}.type`, `expected one of ${sceneTypes.join(", ")}`);
    return null;
  }
  const kind = type as Scene["type"];
  issues.unknownKeys(path, value, ["type", "at", "enter", "mute", ...sceneKeys[kind]]);
  const base = {
    at: value.at === undefined ? undefined : moment(issues, `${path}.at`, value.at),
    enter: value.enter === undefined ? undefined : issues.choice(`${path}.enter`, value.enter, enters, "cut"),
    mute: value.mute === true ? true : undefined,
  };
  if (value.mute !== undefined && typeof value.mute !== "boolean") issues.add(`${path}.mute`, "expected true or false");

  switch (kind) {
    case "slam": {
      const hits = Array.isArray(value.hits) ? value.hits.map((hit, index) => lines(issues, `${path}.hits[${index}]`, hit)) : [];
      if (hits.length === 0) issues.add(`${path}.hits`, "expected a list of hits, each a list of lines");
      if (hits.length > maxHits) issues.add(`${path}.hits`, `at most ${maxHits} hits; this has ${hits.length}`);
      const cycle = value.tones === undefined ? undefined : Array.isArray(value.tones) && value.tones.length > 0 ? value.tones.map((entry, index) => tone(issues, `${path}.tones[${index}]`, entry)) : null;
      if (cycle === null) issues.add(`${path}.tones`, `expected a list of ${tones.join(", ")}`);
      return {
        type: "slam",
        ...base,
        hits,
        every: value.every === undefined ? undefined : span(issues, `${path}.every`, value.every),
        hold: value.hold === undefined ? undefined : span(issues, `${path}.hold`, value.hold),
        tones: cycle ?? undefined,
      };
    }
    case "statement":
      return {
        type: "statement",
        ...base,
        tone: tone(issues, `${path}.tone`, value.tone),
        title: lines(issues, `${path}.title`, value.title),
        body: issues.optionalText(`${path}.body`, value.body),
        duration: span(issues, `${path}.duration`, value.duration),
      };
    case "versus": {
      const keep = isObject(value.keep) ? value.keep : {};
      const leave = isObject(value.leave) ? value.leave : {};
      if (!isObject(value.keep)) issues.add(`${path}.keep`, "expected { label, value }");
      if (!isObject(value.leave)) issues.add(`${path}.leave`, "expected { label, rows }");
      const rows = Array.isArray(leave.rows) ? leave.rows : [];
      if (rows.length === 0) issues.add(`${path}.leave.rows`, "expected a list of { label, value }");
      if (rows.length > maxRows) issues.add(`${path}.leave.rows`, `at most ${maxRows} rows; this has ${rows.length}`);
      return {
        type: "versus",
        ...base,
        tone: tone(issues, `${path}.tone`, value.tone),
        keep: { label: issues.text(`${path}.keep.label`, keep.label), value: issues.text(`${path}.keep.value`, keep.value) },
        leave: {
          label: issues.text(`${path}.leave.label`, leave.label),
          rows: rows.map((row, index) => {
            const entry: Json = isObject(row) ? row : {};
            return { label: issues.text(`${path}.leave.rows[${index}].label`, entry.label), value: issues.text(`${path}.leave.rows[${index}].value`, entry.value) };
          }),
        },
        duration: span(issues, `${path}.duration`, value.duration),
      };
    }
    case "phrase":
      return {
        type: "phrase",
        ...base,
        tone: tone(issues, `${path}.tone`, value.tone),
        lines: lines(issues, `${path}.lines`, value.lines),
        every: value.every === undefined ? undefined : span(issues, `${path}.every`, value.every),
        hold: value.hold === undefined ? undefined : span(issues, `${path}.hold`, value.hold),
      };
    case "product":
      return { type: "product", ...base, tone: tone(issues, `${path}.tone`, value.tone), ...screen(issues, path, value), duration: span(issues, `${path}.duration`, value.duration) };
    case "screens": {
      const list = Array.isArray(value.screens) ? value.screens : [];
      if (list.length < 2) issues.add(`${path}.screens`, "expected a list of at least two { title, mockup }; one screen alone is a product scene");
      if (list.length > maxScreens) issues.add(`${path}.screens`, `at most ${maxScreens} screens; this has ${list.length}`);
      return {
        type: "screens",
        ...base,
        tone: tone(issues, `${path}.tone`, value.tone),
        screens: list.map((entry, index) => {
          const at = `${path}.screens[${index}]`;
          if (!isObject(entry)) issues.add(at, "expected an object");
          const fields: Json = isObject(entry) ? entry : {};
          issues.unknownKeys(at, fields, screenKeys);
          return screen(issues, at, fields);
        }),
        every: span(issues, `${path}.every`, value.every),
      };
    }
    case "chips": {
      const list = Array.isArray(value.items) ? value.items : [];
      if (list.length < minChips || list.length > maxChips) issues.add(`${path}.items`, `expected ${minChips} to ${maxChips} short labels; this has ${list.length}`);
      const items = list.map((entry, index) => {
        const label = issues.text(`${path}.items[${index}]`, entry);
        if (label.length > maxChipChars) issues.add(`${path}.items[${index}]`, `at most ${maxChipChars} characters; "${label}" has ${label.length}`);
        return label;
      });
      const highlight = issues.optionalText(`${path}.highlight`, value.highlight);
      if (highlight !== undefined && !items.includes(highlight)) issues.add(`${path}.highlight`, "expected one of the items, written the same way");
      return {
        type: "chips",
        ...base,
        tone: tone(issues, `${path}.tone`, value.tone),
        title: value.title === undefined ? undefined : lines(issues, `${path}.title`, value.title),
        items,
        highlight,
        duration: span(issues, `${path}.duration`, value.duration),
      };
    }
    case "figure": {
      const figure = issues.number(`${path}.value`, value.value, 0, 99_999_999);
      if (!Number.isInteger(figure)) issues.add(`${path}.value`, "expected a whole number; put decimals and symbols in the unit");
      const from = issues.optionalNumber(`${path}.from`, value.from, 0, 99_999_999);
      if (from !== undefined && (!Number.isInteger(from) || from > figure)) issues.add(`${path}.from`, "expected a whole number no larger than the value");
      return {
        type: "figure",
        ...base,
        tone: tone(issues, `${path}.tone`, value.tone),
        value: figure,
        from,
        unit: issues.optionalText(`${path}.unit`, value.unit),
        label: issues.text(`${path}.label`, value.label),
        duration: span(issues, `${path}.duration`, value.duration),
      };
    }
    case "spotlight": {
      const duration = span(issues, `${path}.duration`, value.duration);
      if (value.meal === undefined && value.hour !== undefined) issues.add(`${path}.hour`, "only a meal is filmed at an hour");
      if (value.meal === undefined) {
        const mockup = issues.choice(`${path}.mockup`, value.mockup, phoneKinds, "space-session");
        if (value.moments === undefined) return { type: "spotlight", ...base, mockup, duration };
        if (phoneScreens[mockup] !== "session") issues.add(`${path}.moments`, "only a filmed session has moments to place; the other screens are captures");
        // All of them or none: one left to the theme could fall on the wrong side of one the recipe placed.
        const given = isObject(value.moments) ? value.moments : {};
        if (isObject(value.moments)) issues.unknownKeys(`${path}.moments`, value.moments, sessionMomentNames);
        else issues.add(`${path}.moments`, `expected the session's moments: ${sessionMomentNames.join(", ")}`);
        const [log, cut, rested, read, next] = sessionMomentNames.map((name) => moment(issues, `${path}.moments.${name}`, given[name]));
        return { type: "spotlight", ...base, mockup, duration, moments: { log: log ?? 0, cut: cut ?? 0, rested: rested ?? 0, read: read ?? 0, next: next ?? 0 } };
      }
      if (value.moments !== undefined) issues.add(`${path}.moments`, "only a filmed session has moments to place; a meal's are the theme's");
      if (value.mockup !== undefined) issues.add(`${path}.mockup`, "a spotlight films a mockup or a meal, not both");
      return { type: "spotlight", ...base, ...meal(issues, path, value), duration };
    }
    case "macro": {
      const duration = span(issues, `${path}.duration`, value.duration);
      const subject = issues.choice(`${path}.subject`, value.subject, macroSubjects, "set");
      if (subject === "meal") return { type: "macro", ...base, subject, ...meal(issues, path, value), duration };
      if (value.meal !== undefined) issues.add(`${path}.meal`, "only the meal subject films a meal");
      if (value.hour !== undefined) issues.add(`${path}.hour`, "only a meal is taken at an hour");
      return { type: "macro", ...base, subject, duration };
    }
    case "pair": {
      const list = Array.isArray(value.phones) ? value.phones : [];
      if (list.length !== 2) issues.add(`${path}.phones`, "expected two phones, the left one and the right one, each a { mockup } or a { meal }");
      const [left, right] = list.length === 2 ? list.map((entry, index) => phone(issues, `${path}.phones[${index}]`, entry)) : [];
      return {
        type: "pair",
        ...base,
        tone: tone(issues, `${path}.tone`, value.tone),
        title: lines(issues, `${path}.title`, value.title),
        body: issues.optionalText(`${path}.body`, value.body),
        phones: [left ?? { mockup: "space-session" }, right ?? { mockup: "space-session" }],
        duration: span(issues, `${path}.duration`, value.duration),
      };
    }
    case "signoff":
      return {
        type: "signoff",
        ...base,
        tone: tone(issues, `${path}.tone`, value.tone),
        line: value.line === undefined ? undefined : lines(issues, `${path}.line`, value.line),
        handle: issues.optionalText(`${path}.handle`, value.handle),
        duration: span(issues, `${path}.duration`, value.duration),
      };
  }
}

function overlay(issues: Issues, path: string, value: unknown): Overlay | null {
  if (!isObject(value)) {
    issues.add(path, "expected an object");
    return null;
  }
  const type = value.type;
  if (typeof type !== "string" || !(overlayTypes as readonly string[]).includes(type)) {
    issues.add(`${path}.type`, `expected one of ${overlayTypes.join(", ")}`);
    return null;
  }
  const at = moment(issues, `${path}.at`, value.at);
  switch (type as Overlay["type"]) {
    case "card":
      issues.unknownKeys(path, value, ["type", "at", "duration", "title", "place"]);
      return {
        type: "card",
        at,
        duration: span(issues, `${path}.duration`, value.duration),
        title: lines(issues, `${path}.title`, value.title),
        place: value.place === undefined ? undefined : issues.choice(`${path}.place`, value.place, ["top", "bottom"], "bottom"),
      };
    case "behind":
      issues.unknownKeys(path, value, ["type", "at", "duration", "text"]);
      return { type: "behind", at, duration: span(issues, `${path}.duration`, value.duration), text: lines(issues, `${path}.text`, value.text) };
    case "punch":
      issues.unknownKeys(path, value, ["type", "at", "duration", "scale"]);
      return { type: "punch", at, duration: span(issues, `${path}.duration`, value.duration), scale: issues.optionalNumber(`${path}.scale`, value.scale, 1.02, 1.6) };
    case "flash":
      issues.unknownKeys(path, value, ["type", "at"]);
      return { type: "flash", at };
    case "insert":
      issues.unknownKeys(path, value, ["type", "at", "file", "from", "duration", "focus"]);
      return { type: "insert", at, ...shot(issues, path, value) };
  }
}

function box(issues: Issues, path: string, value: unknown): Box | undefined {
  if (!isObject(value)) {
    issues.add(path, "expected { x, y, width, height } as fractions of the frame, each from 0 to 1");
    return undefined;
  }
  issues.unknownKeys(path, value, ["x", "y", "width", "height"]);
  return {
    x: issues.number(`${path}.x`, value.x, 0, 1),
    y: issues.number(`${path}.y`, value.y, 0, 1),
    width: issues.number(`${path}.width`, value.width, 0.01, 1),
    height: issues.number(`${path}.height`, value.height, 0.01, 1),
  };
}

function mediaFile(issues: Issues, path: string, value: unknown): string {
  const name = issues.text(path, value);
  if (/[\\/]|\.\./.test(name)) issues.add(path, "expected a file name inside the studio folder, without a path");
  return name;
}

/** A shot from the footage folder, laid end to end as a clip or cut away to as an insert. */
function shot(issues: Issues, path: string, value: Json): Clip {
  const focus = value.focus;
  if (focus !== undefined && !isObject(focus)) issues.add(`${path}.focus`, "expected { x, y } as fractions from 0 to 1");
  return {
    file: mediaFile(issues, `${path}.file`, value.file),
    from: issues.optionalNumber(`${path}.from`, value.from, 0, 36_000),
    duration: span(issues, `${path}.duration`, value.duration),
    focus: isObject(focus) ? { x: issues.number(`${path}.focus.x`, focus.x, 0, 1), y: issues.number(`${path}.focus.y`, focus.y, 0, 1) } : undefined,
  };
}

function footage(issues: Issues, path: string, value: unknown): Footage | undefined {
  if (!isObject(value)) {
    issues.add(path, 'expected { "kind": "take", "file": ... } or { "kind": "clips", "clips": [...] }');
    return undefined;
  }
  if (value.kind === "take") {
    issues.unknownKeys(path, value, ["kind", "file", "face", "captions", "cut"]);
    for (const key of ["captions", "cut"] as const) {
      if (value[key] !== undefined && typeof value[key] !== "boolean") issues.add(`${path}.${key}`, "expected true or false");
    }
    return {
      kind: "take",
      file: mediaFile(issues, `${path}.file`, value.file),
      face: value.face === undefined ? undefined : box(issues, `${path}.face`, value.face),
      captions: value.captions === false ? false : undefined,
      cut: value.cut === false ? false : undefined,
    };
  }
  if (value.kind === "clips") {
    issues.unknownKeys(path, value, ["kind", "clips", "sound"]);
    const list = Array.isArray(value.clips) ? value.clips : [];
    if (list.length === 0) issues.add(`${path}.clips`, "expected a list of { file, duration }");
    const clips = list.map((entry, index): Clip => {
      const at = `${path}.clips[${index}]`;
      const clip: Json = isObject(entry) ? entry : {};
      if (!isObject(entry)) issues.add(at, "expected an object");
      issues.unknownKeys(at, clip, ["file", "from", "duration", "focus"]);
      return shot(issues, at, clip);
    });
    return { kind: "clips", clips, sound: value.sound === undefined ? undefined : issues.choice(`${path}.sound`, value.sound, ["mute", "keep"], "mute") };
  }
  issues.add(`${path}.kind`, "expected take or clips");
  return undefined;
}

function music(issues: Issues, path: string, value: unknown): Music | undefined {
  if (!isObject(value)) {
    issues.add(path, 'expected { "file": "track.mp3" }');
    return undefined;
  }
  issues.unknownKeys(path, value, ["file", "start", "untouched"]);
  if (value.untouched !== undefined && typeof value.untouched !== "boolean") issues.add(`${path}.untouched`, "expected true or false");
  const untouched = value.untouched === true;
  if (untouched && value.start !== undefined) issues.add(`${path}.start`, "an untouched track plays from its first sample; leave start out");
  return { file: mediaFile(issues, `${path}.file`, value.file), start: issues.optionalNumber(`${path}.start`, value.start, 0, 3600), ...(untouched ? { untouched } : {}) };
}

/** Every string the video shows or publishes, with where it lives, for the copy rules. */
export function publishedStrings(recipe: Recipe): CopyEntry[] {
  const entries: CopyEntry[] = [];
  recipe.scenes.forEach((entry, index) => {
    const path = `scenes[${index}]`;
    const add = (...values: (string | undefined)[]) => {
      for (const value of values) if (value) entries.push({ path, value });
    };
    switch (entry.type) {
      // Hits are one sentence said a word at a time, so a brand name split across them passes.
      case "slam":
        return add(entry.hits.flat().join(" "));
      case "statement":
        return add(entry.title.join(" "), entry.body);
      case "versus":
        return add(entry.keep.label, entry.keep.value, entry.leave.label, ...entry.leave.rows.flatMap((row) => [row.label, row.value]));
      case "phrase":
        return add(entry.lines.join(" "));
      case "product":
        return add(entry.title.join(" "), entry.body, entry.person);
      case "screens":
        return add(...entry.screens.flatMap((shown) => [shown.title.join(" "), shown.body, shown.person]));
      case "chips":
        return add(entry.title?.join(" "), ...entry.items);
      case "figure":
        return add(entry.label, entry.unit);
      // A capture of the app is the product itself, not copy written for the video.
      case "spotlight":
      case "macro":
        return;
      case "pair":
        return add(entry.title.join(" "), entry.body);
      case "signoff":
        return add(entry.line?.join(" "), entry.handle);
    }
  });
  recipe.overlays?.forEach((entry, index) => {
    if (entry.type === "card") entries.push({ path: `overlays[${index}]`, value: entry.title.join(" ") });
    if (entry.type === "behind") entries.push({ path: `overlays[${index}]`, value: entry.text.join(" ") });
  });
  if (recipe.caption) entries.push({ path: "caption", value: recipe.caption });
  return entries;
}

export interface ParsedRecipe {
  recipe: Recipe | null;
  errors: string[];
}

export function parseRecipe(raw: unknown): ParsedRecipe {
  const issues = new Issues();
  if (!isObject(raw)) return { recipe: null, errors: ["video.json: expected an object"] };
  issues.unknownKeys("video", raw, ["lang", "formats", "music", "tempo", "footage", "scenes", "overlays", "vocabulary", "caption", "cover"]);

  const lang = issues.choice("lang", raw.lang, langs, "es");
  const formats = Array.isArray(raw.formats) && raw.formats.length > 0 ? raw.formats.map((entry, index) => issues.choice(`formats[${index}]`, entry, formatIds, "vertical")) : [];
  if (formats.length === 0) issues.add("formats", `expected a list with at least one of ${formatIds.join(", ")}`);
  if (new Set(formats).size !== formats.length) issues.add("formats", "lists a format twice");

  const sceneList = Array.isArray(raw.scenes) ? raw.scenes : [];
  if (!Array.isArray(raw.scenes)) issues.add("scenes", "expected a list of scenes");
  const scenes = sceneList.map((entry, index) => scene(issues, `scenes[${index}]`, entry)).filter((entry) => entry !== null);

  const overlayList = raw.overlays === undefined ? [] : Array.isArray(raw.overlays) ? raw.overlays : null;
  if (overlayList === null) issues.add("overlays", "expected a list of overlays");
  const overlays = (overlayList ?? []).map((entry, index) => overlay(issues, `overlays[${index}]`, entry)).filter((entry) => entry !== null);

  const parsedFootage = raw.footage === undefined ? undefined : footage(issues, "footage", raw.footage);
  if (!parsedFootage && raw.footage === undefined && scenes.length === 0) issues.add("scenes", "a video without footage needs at least one scene");
  if (!parsedFootage && overlays.length > 0) issues.add("overlays", "overlays sit on footage; this video has none");

  let tempo: Recipe["tempo"];
  if (raw.tempo !== undefined) {
    if (isObject(raw.tempo)) tempo = { bpm: issues.number("tempo.bpm", raw.tempo.bpm, 40, 240) };
    else issues.add("tempo", 'expected { "bpm": 128 }');
  }

  let vocabulary: string[] | undefined;
  if (raw.vocabulary !== undefined) {
    if (Array.isArray(raw.vocabulary)) vocabulary = raw.vocabulary.map((entry, index) => issues.text(`vocabulary[${index}]`, entry));
    else issues.add("vocabulary", "expected a list of names");
  }

  const recipe: Recipe = {
    lang,
    formats,
    music: raw.music === undefined ? undefined : music(issues, "music", raw.music),
    tempo,
    footage: parsedFootage,
    scenes,
    overlays: overlays.length > 0 ? overlays : undefined,
    vocabulary,
    caption: issues.optionalText("caption", raw.caption),
    cover: raw.cover === undefined ? undefined : moment(issues, "cover", raw.cover),
  };

  const errors = [...issues.list, ...checkCopy(publishedStrings(recipe))];
  return { recipe: errors.length === 0 ? recipe : null, errors };
}
