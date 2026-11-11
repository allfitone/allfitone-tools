/**
 * Makes the stage's compiled styles fit for a frame-by-frame render.
 *
 * The renderer seeks to each frame and photographs it, so anything that plays on its own
 * clock is wrong: CSS transitions and animations are removed, and the timeline is the only
 * thing that moves. Fonts must be files beside the composition, so font URLs are pointed at
 * local copies and fallback families the composition does not ship are dropped, which keeps
 * a missing font from being silently replaced by whatever the machine has.
 */

import { existsSync } from "node:fs";
import path from "node:path";

const generic = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-serif", "ui-sans-serif", "ui-monospace", "ui-rounded", "emoji", "math", "fangsong", "inherit", "initial", "unset", "revert", "revert-layer"]);

/** Splits a comma-separated value without breaking `var(--x, fallback)` apart. */
function splitList(value: string): string[] {
  const items: string[] = [];
  let depth = 0;
  let current = "";
  for (const character of value) {
    if (character === "(") depth += 1;
    if (character === ")") depth -= 1;
    if (character === "," && depth === 0) {
      items.push(current.trim());
      current = "";
    } else current += character;
  }
  if (current.trim()) items.push(current.trim());
  return items;
}

function unquote(name: string): string {
  return name.replace(/^["']|["']$/g, "");
}

export interface CleanCss {
  css: string;
  /** Font files to copy beside the composition: local file name to source path. */
  fonts: Map<string, string>;
}

export interface CssSources {
  /** The address the stage was served from, to resolve font URLs against. */
  serverUrl: string;
  /** Folders a served path may be relative to, most specific first. */
  roots: string[];
}

function servedFile(pathname: string, roots: string[]): string | null {
  const decoded = decodeURIComponent(pathname);
  if (decoded.startsWith("/@fs/")) {
    const rest = decoded.slice("/@fs/".length);
    return /^[A-Za-z]:/.test(rest) ? rest : `/${rest}`;
  }
  for (const root of roots) {
    const candidate = path.join(root, decoded);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function cleanCss(css: string, sources: CssSources): CleanCss {
  const fonts = new Map<string, string>();

  let cleaned = css.replace(/url\(\s*["']?([^"')]+\.(?:woff2?|ttf|otf))(?:\?[^"')]*)?["']?\s*\)/g, (whole, source: string) => {
    const file = servedFile(new URL(source, sources.serverUrl).pathname, sources.roots);
    if (!file) throw new Error(`The stage loads the font ${source}, which is not a file this tool can copy.`);
    const name = path.basename(file);
    fonts.set(name, file);
    return `url("fonts/${name}")`;
  });

  cleaned = cleaned.replace(/@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  // Custom properties are left alone: `--default-transition-duration` is data, not motion.
  cleaned = cleaned.replace(/(^|[;{\s])(?:transition|animation)(?:-[a-z-]+)?\s*:[^;{}]*;?/g, "$1");

  const shipped = new Set([...cleaned.matchAll(/@font-face\s*\{[^}]*?font-family:\s*([^;}]+)/g)].map((match) => unquote((match[1] ?? "").trim()).toLowerCase()));
  const keep = (family: string) => family.startsWith("var(") || generic.has(family.toLowerCase()) || shipped.has(unquote(family).toLowerCase());
  cleaned = cleaned.replace(/(^|[;{\s])((?:--[\w-]*font[\w-]*|font-family)\s*:\s*)([^;{}]+)/g, (whole, lead: string, property: string, value: string) => {
    const items = splitList(value);
    const isList = property.startsWith("font-family") || (items.length > 1 && items.some((item) => generic.has(item.toLowerCase()) || /^["']/.test(item)));
    if (!isList) return whole;
    const kept = items.filter(keep);
    return `${lead}${property}${(kept.length > 0 ? kept : ["sans-serif"]).join(", ")}`;
  });

  return { css: cleaned, fonts };
}
