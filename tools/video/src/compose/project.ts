/**
 * Writes a HyperFrames composition: one `index.html` with its fonts, styles, GSAP and media
 * beside it, readable with the network unplugged.
 *
 * A video is one composition, or two when type is set behind the person: the `behind` layer
 * is rendered on its own with transparency, laid between the footage and the cut-out person
 * by ffmpeg, and the main composition then plays over that base.
 */

import { copyFile, link, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

import type { Score } from "../motion/score.ts";
import type { Plan } from "../recipe/plan.ts";
import type { Frozen, LayerName } from "../stage/input.ts";
import type { Format, Theme } from "../theme/theme.ts";
import type { CleanCss } from "./css.ts";
import { faceAtZoom, fitPlate, rootStyle } from "./frame.ts";
import { compileTimeline } from "./timeline.ts";

const require = createRequire(import.meta.url);

export type Stage = "main" | "behind";

/** A shot that covers the plate for its window, already cut to it. */
export interface PreparedInsert {
  /** The planned overlay it fills. */
  id: string;
  file: string;
  start: number;
  end: number;
  /** The point a format that crops the shot keeps in frame, as fractions. */
  focus: { x: number; y: number };
}

export interface ProjectInput {
  folder: string;
  stage: Stage;
  plan: Plan;
  format: Format;
  theme: Theme;
  frozen: Frozen;
  styles: CleanCss;
  score: Score;
  /** The footage the main composition plays over, if any. */
  plate: string | null;
  /** The shots that cover the plate for a while, each already cut to its window. */
  inserts: PreparedInsert[];
  /** The hardest push in on the footage, which is where the face reaches furthest. */
  maxZoom: number;
}

/** Large media is hard-linked where the drive allows it; a copy of a take is gigabytes. */
async function place(source: string, target: string): Promise<void> {
  await rm(target, { force: true });
  await link(source, target).catch(() => copyFile(source, target));
}

function attributes(values: Record<string, string | number | undefined>): string {
  return Object.entries(values)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => (value === "" ? name : `${name}="${String(value).replace(/"/g, "&quot;")}"`))
    .join(" ");
}

const layersOf: Record<Stage, LayerName[]> = { main: ["front", "scenes", "fx"], behind: ["behind"] };

export async function writeProject(input: ProjectInput): Promise<void> {
  const { folder, stage, plan, format, theme, frozen, styles, score, plate, inserts, maxZoom } = input;
  const assets = path.join(folder, "assets");
  await rm(folder, { recursive: true, force: true });
  await mkdir(path.join(assets, "fonts"), { recursive: true });

  await writeFile(path.join(assets, "styles.css"), styles.css);
  for (const [name, source] of styles.fonts) await copyFile(source, path.join(assets, "fonts", name));
  await copyFile(require.resolve("gsap/dist/gsap.min.js"), path.join(assets, "gsap.min.js"));

  const fit = fitPlate(format, plan.footage?.face);
  const media: string[] = [];
  if (stage === "main" && plate && plan.footage) {
    await place(plate, path.join(assets, "plate.mp4"));
    const video = attributes({ id: "plate", class: "clip", src: "assets/plate.mp4", "data-start": 0, "data-duration": plan.footage.duration, "data-track-index": 0, muted: "", playsinline: "", style: `object-position: ${fit.position.x.toFixed(2)}% ${fit.position.y.toFixed(2)}%` });
    media.push(`<div id="zoom" style="transform-origin: ${fit.origin.x.toFixed(2)}% ${fit.origin.y.toFixed(2)}%"><video ${video}></video></div>`);
    // After the plate so they paint over it, and outside the zoom: a push in is on the person, not on the shot.
    for (const insert of inserts) {
      const name = `insert-${insert.id}.mp4`;
      await place(insert.file, path.join(assets, name));
      // A shot has no face to follow: the band a 4:5 or 1:1 format shows of it slides with its focus, as its upright crop did.
      const position = `${(insert.focus.x * 100).toFixed(2)}% ${(insert.focus.y * 100).toFixed(2)}%`;
      media.push(`<video ${attributes({ id: `insert-${insert.id}`, class: "clip insert", src: `assets/${name}`, "data-start": insert.start, "data-duration": insert.end - insert.start, "data-track-index": 1, muted: "", playsinline: "", style: `object-position: ${position}` })}></video>`);
    }
  }

  const style = Object.entries({
    ...rootStyle(format, theme.captions, plan.footage ? faceAtZoom(format, fit, maxZoom) : null),
    // The behind layer is rendered with transparency: it must not paint a ground.
    ...(stage === "behind" ? { background: "transparent" } : {}),
  })
    .map(([name, value]) => `${name}: ${value}`)
    .join("; ");
  const root = attributes({
    id: "root",
    class: "frame",
    lang: plan.lang,
    "data-composition-id": "main",
    "data-start": 0,
    "data-duration": plan.duration,
    "data-width": format.width,
    "data-height": format.height,
    "data-fps": plan.fps,
    "data-motion-blur": theme.motion.blur ? "on" : undefined,
    style,
  });

  const layers = layersOf[stage].map((name) => `      <div class="layer" data-stage-layer="${name}">${frozen.layers[name]}</div>`);
  const inLayer = new RegExp(`id="([^"]+)"`, "g");
  const ids = new Set(layersOf[stage].flatMap((name) => [...frozen.layers[name].matchAll(inLayer)].map((match) => match[1])));
  if (stage === "main") {
    ids.add("zoom");
    for (const insert of inserts) ids.add(`insert-${insert.id}`);
  }
  const timeline = compileTimeline(score, { id: "main", duration: plan.duration, only: (target) => ids.has(target.replace(/^#/, "")) });
  const ground = stage === "behind" ? "" : " background: #000;";

  const html = `<!doctype html>
<html lang="${plan.lang}" data-afo-theme="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${format.width}, height=${format.height}" />
    <link rel="stylesheet" href="assets/styles.css" />
    <script src="assets/gsap.min.js"></script>
    <style>
      html, body { margin: 0; width: ${format.width}px; height: ${format.height}px; overflow: hidden;${ground} }
    </style>
  </head>
  <body>
    <div ${root}>
${[...media.map((line) => `      ${line}`), ...layers].join("\n")}
    </div>
    <script>
${timeline}
    </script>
  </body>
</html>
`;
  await writeFile(path.join(folder, "index.html"), html);
}

const mixMarker = "<!-- mix -->";

/**
 * Gives a built composition the finished mix, so the preview has sound. The render does not
 * use it: it muxes the master itself, to keep control of the encode.
 */
export async function attachMix(folder: string, mix: string, duration: number): Promise<void> {
  const file = path.join(folder, "index.html");
  const html = await readFile(file, "utf8");
  await place(mix, path.join(folder, "assets", "mix.wav"));
  if (html.includes(mixMarker)) return;
  const audio = `<audio ${attributes({ id: "mix", src: "assets/mix.wav", "data-start": 0, "data-duration": duration, "data-track-index": 9, "data-volume": 1 })}></audio>`;
  await writeFile(file, html.replace('      <div class="layer"', `      ${mixMarker}${audio}\n      <div class="layer"`));
}
