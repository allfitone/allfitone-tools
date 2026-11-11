/**
 * The photographs, which live outside the repository.
 *
 * Photographs are heavy and belong to the people in them, so they stay in the studio folder
 * and a post names one by its file name without the extension:
 *
 *   <studio>/raw/IMG_2132.PNG            the photograph, as it came
 *   <studio>/raw/IMG_2132.json           its notes: { "focus": { x, y, width, height } }
 *   <studio>/work/mattes/IMG_2132.png    its matte, written by `npm run images matte`
 *   <studio>/work/_models/               the matting model
 *
 * The studio is `ALLFITONE_IMAGES_STUDIO`, then `studio.local.json` in this tool, then the
 * `studio/images` folder beside the code. The video tool finds its own studio the same way;
 * the lookup is repeated here because a tool never imports from another one.
 *
 * Node only: the page asks for photographs over HTTP, through `serve.ts`.
 */

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, open, readdir, readFile, rename } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { fetchMattingModel } from "@allfitone-tools/models/matting.ts";
import { pythonArgs, pythonBinary } from "@allfitone-tools/models/python.ts";

import { parsePhotoNotes } from "./frame.ts";
import type { PhotoNotes } from "./frame.ts";

const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const extensions = [".png", ".jpg", ".jpeg", ".webp"];

export interface PhotoLibrary {
  raw: string;
  mattes: string;
  models: string;
}

export interface FoundPhoto {
  file: string;
  /** Read from the file's first bytes: phones export JPEG under a `.PNG` name. */
  type: "image/png" | "image/jpeg" | "image/webp";
  notes: PhotoNotes;
  /** The matte's file, when the photograph has been cut out. */
  matte: string | null;
}

export async function findPhotoLibrary(): Promise<PhotoLibrary> {
  let root = process.env.ALLFITONE_IMAGES_STUDIO;
  const local = path.join(toolRoot, "studio.local.json");
  if (!root && existsSync(local)) {
    const parsed: unknown = JSON.parse(await readFile(local, "utf8"));
    if (typeof parsed === "object" && parsed !== null && "studio" in parsed && typeof parsed.studio === "string") root = parsed.studio;
    else throw new Error('studio.local.json: expected { "studio": "<path to the images studio folder>" }');
  }
  const studio = path.resolve(root ?? path.join(toolRoot, "../../../../studio/images"));
  return { raw: path.join(studio, "raw"), mattes: path.join(studio, "work", "mattes"), models: path.join(studio, "work", "_models") };
}

async function sniff(file: string): Promise<FoundPhoto["type"] | null> {
  const handle = await open(file, "r");
  try {
    const { buffer } = await handle.read(Buffer.alloc(12), 0, 12, 0);
    if (buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image/png";
    if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
    if (buffer.toString("latin1", 0, 4) === "RIFF" && buffer.toString("latin1", 8, 12) === "WEBP") return "image/webp";
    return null;
  } finally {
    await handle.close();
  }
}

function matteFile(library: PhotoLibrary, name: string): string {
  return path.join(library.mattes, `${name}.png`);
}

/** Finds a photograph and its notes by name. The errors say what to put where. */
export async function findPhoto(library: PhotoLibrary, name: string): Promise<{ photo: FoundPhoto | null; errors: string[] }> {
  const entries = await readdir(library.raw).catch(() => null);
  if (!entries) return { photo: null, errors: [`the photo library ${library.raw} does not exist`] };
  const entry = entries.find((candidate) => path.parse(candidate).name === name && extensions.includes(path.extname(candidate).toLowerCase()));
  if (!entry) return { photo: null, errors: [`no photograph named "${name}" in ${library.raw}`] };

  const file = path.join(library.raw, entry);
  const type = await sniff(file);
  if (!type) return { photo: null, errors: [`${entry} is not a PNG, JPEG or WebP image`] };

  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(path.join(library.raw, `${name}.json`), "utf8"));
  } catch {
    return { photo: null, errors: [`${name}.json is missing or is not JSON. Write it beside the photograph: { "focus": { "x": 0.3, "y": 0.2, "width": 0.4, "height": 0.3 } }`] };
  }
  const { notes, errors } = parsePhotoNotes(raw);
  if (!notes) return { photo: null, errors: errors.map((error) => `${name}.json: ${error}`) };
  const matte = matteFile(library, name);
  return { photo: { file, type, notes, matte: existsSync(matte) ? matte : null }, errors: [] };
}

/** Cuts the people out of a photograph with the repository's matting model. Returns what the model reported. */
export async function mattePhoto(library: PhotoLibrary, photo: FoundPhoto, name: string): Promise<string> {
  if (!existsSync(pythonBinary())) throw new Error("the Python environment is not set up; see packages/models/README.md");
  const model = await fetchMattingModel(library.models);
  await mkdir(library.mattes, { recursive: true });
  const out = matteFile(library, name);
  const partial = path.join(library.mattes, `${name}.part.png`);
  const script = path.join(toolRoot, "python", "matte.py");
  const { stdout } = await promisify(execFile)(pythonBinary(), pythonArgs(script, [photo.file, partial, "--model", model]), { windowsHide: true });
  await rename(partial, out);
  return stdout.trim();
}
