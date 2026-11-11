/**
 * Where everything lives.
 *
 * The repository holds what is small and worth versioning: the recipes, the theme and the
 * code. The studio folder, outside it, holds what is heavy or licensed: footage, music, the
 * intermediate files of every pass and the finished exports.
 *
 *   <studio>/footage/        takes and clips, as they came off the camera
 *   <studio>/music/          tracks, each with its licence sidecar
 *   <studio>/sfx/            sound effects that replace the synthesised ones
 *   <studio>/work/<video>/   one numbered folder per pass, plus state.json
 *   <studio>/exports/<video>/ what gets published
 */

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const repoRoot = path.resolve(toolRoot, "../..");
export const videosRoot = path.join(toolRoot, "videos");
export const themeFile = path.join(toolRoot, "style", "theme.json");
export const pythonRoot = path.join(toolRoot, "python");

/** The passes, in the order their folders are numbered. */
export const passNames = ["prepare", "transcribe", "cut", "captions", "matte", "build", "sound", "render"] as const;
export type PassName = (typeof passNames)[number];

export interface Studio {
  root: string;
  footage: string;
  music: string;
  sfx: string;
  work: string;
  exports: string;
  /** Downloaded model weights. Never versioned. */
  models: string;
  /** Extracted frames the renderer caches, kept off the system drive. */
  cache: string;
}

export interface VideoFolders {
  slug: string;
  recipe: string;
  work: string;
  exports: string;
  state: string;
  pass(name: PassName): string;
}

/** `ALLFITONE_VIDEO_STUDIO`, then `studio.local.json`, then the folder beside the code. */
export async function findStudio(): Promise<Studio> {
  let root = process.env.ALLFITONE_VIDEO_STUDIO;
  const local = path.join(toolRoot, "studio.local.json");
  if (!root && existsSync(local)) {
    const parsed: unknown = JSON.parse(await readFile(local, "utf8"));
    if (typeof parsed === "object" && parsed !== null && "studio" in parsed && typeof parsed.studio === "string") root = parsed.studio;
    else throw new Error('studio.local.json: expected { "studio": "<path to the studio folder>" }');
  }
  root = path.resolve(root ?? path.join(repoRoot, "..", "..", "studio", "video"));
  const work = path.join(root, "work");
  return { root, footage: path.join(root, "footage"), music: path.join(root, "music"), sfx: path.join(root, "sfx"), work, exports: path.join(root, "exports"), models: path.join(work, "_models"), cache: path.join(work, "_cache") };
}

export function videoFolders(studio: Studio, slug: string): VideoFolders {
  const work = path.join(studio.work, slug);
  return {
    slug,
    recipe: path.join(videosRoot, slug, "video.json"),
    work,
    exports: path.join(studio.exports, slug),
    state: path.join(work, "state.json"),
    pass: (name) => path.join(work, `${String(passNames.indexOf(name) + 1).padStart(2, "0")}-${name}`),
  };
}

/** The virtual environment the Python passes run in. */
export function pythonBinary(): string {
  const venv = path.join(toolRoot, ".venv");
  return process.platform === "win32" ? path.join(venv, "Scripts", "python.exe") : path.join(venv, "bin", "python");
}
