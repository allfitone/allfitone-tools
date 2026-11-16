/**
 * The photographs and the assets, which live outside the repository.
 *
 * Photographs are heavy and belong to the people in them, and another company's logo belongs
 * to that company, so both stay in the studio folder and a post names one by its file name
 * without the extension:
 *
 *   <studio>/raw/IMG_2132.PNG            the photograph, as it came
 *   <studio>/raw/IMG_2132.json           its notes: { "focus": { x, y, width, height } }
 *   <studio>/assets/partner.svg          a logo that is not the brand's, as its owner handed it over
 *   <studio>/assets/partner.json         optional: what its owner asks of whoever shows it (`asset.ts`)
 *   <studio>/work/mattes/IMG_2132.png          its matte, written by `npm run images matte`
 *   <studio>/work/mattes/IMG_2132.people.png   the people of that matte alone, written by `matte --people`
 *   <studio>/work/_models/                     the models that cut them out
 *
 * The studio is `ALLFITONE_IMAGES_STUDIO`, then `studio.local.json` in this tool, then the
 * `studio/images` folder beside the code. The video tool finds its own studio the same way;
 * the lookup is repeated here because a tool never imports from another one.
 *
 * Node only: the page asks for photographs over HTTP, through `serve.ts`.
 */

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, open, readdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { fetchMattingModel } from "@allfitone-tools/models/matting.ts";
import { pythonArgs, pythonBinary } from "@allfitone-tools/models/python.ts";

import { parseAssetNotes, plainAsset } from "./asset.ts";
import type { AssetNotes } from "./asset.ts";
import { parsePhotoNotes } from "./frame.ts";
import type { PhotoNotes } from "./frame.ts";

const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const extensions = [".png", ".jpg", ".jpeg", ".webp"];

export interface PhotoLibrary {
  raw: string;
  assets: string;
  mattes: string;
  models: string;
}

export interface FoundAsset {
  file: string;
  type: "image/svg+xml" | "image/png" | "image/webp";
  notes: AssetNotes;
}

export interface FoundPhoto {
  file: string;
  /** Read from the file's first bytes: phones export JPEG under a `.PNG` name. */
  type: "image/png" | "image/jpeg" | "image/webp";
  notes: PhotoNotes;
  /** The matte's file, when the photograph has been cut out. */
  matte: string | null;
  /** The file of the matte that keeps the people and nothing they hold, when it has been made. */
  people: string | null;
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
  return { raw: path.join(studio, "raw"), assets: path.join(studio, "assets"), mattes: path.join(studio, "work", "mattes"), models: path.join(studio, "work", "_models") };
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

function peopleFile(library: PhotoLibrary, name: string): string {
  return path.join(library.mattes, `${name}.people.png`);
}

/** Segment Anything's smallest model, which draws a person's edge. Apache-2.0; it stays in the studio folder like the others. */
const outliner = {
  name: "sam_vit_b_01ec64.pth",
  url: "https://huggingface.co/ybelkada/segment-anything/resolve/main/checkpoints/sam_vit_b_01ec64.pth",
  sha256: "ec2df62732614e57411cdcf32a23ffdf28910380d03139ee0f4fcbe91eb8c912",
};

/** Returns the outliner's file, downloading it first when it is not there. The checksum is what makes the copy the model. */
async function fetchOutliner(folder: string): Promise<string> {
  const file = path.join(folder, outliner.name);
  if (existsSync(file)) return file;
  await mkdir(folder, { recursive: true });
  console.log(`Downloading the outlining model (about 375 MB) to ${folder}`);
  const response = await fetch(outliner.url);
  if (!response.ok) throw new Error(`the outlining model could not be downloaded (${response.status} ${response.statusText}) from ${outliner.url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== outliner.sha256) throw new Error(`the file at ${outliner.url} is not the outlining model: its checksum is not the expected one`);
  const partial = `${file}.part`;
  await writeFile(partial, bytes);
  await rename(partial, file);
  await writeFile(`${file}.txt`, `Segment Anything, ViT-B.\nSource: ${outliner.url}\nLicence: Apache-2.0.\n`);
  return file;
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
  const people = peopleFile(library, name);
  return { photo: { file, type, notes, matte: existsSync(matte) ? matte : null, people: existsSync(people) ? people : null }, errors: [] };
}

/**
 * Finds an asset by name: a logo set on a flat ground, so it has to come without one of its own.
 * A JPEG cannot, and an SVG that still holds live text would be set in whatever face this machine has.
 */
export async function findAsset(library: PhotoLibrary, name: string): Promise<{ asset: FoundAsset | null; errors: string[] }> {
  const entries = await readdir(library.assets).catch(() => null);
  if (!entries) return { asset: null, errors: [`the assets folder ${library.assets} does not exist`] };
  const entry = entries.find((candidate) => path.parse(candidate).name === name && [".svg", ...extensions].includes(path.extname(candidate).toLowerCase()));
  if (!entry) return { asset: null, errors: [`no asset named "${name}" in ${library.assets}`] };

  let notes = plainAsset;
  if (entries.includes(`${name}.json`)) {
    let raw: unknown = null;
    try {
      raw = JSON.parse(await readFile(path.join(library.assets, `${name}.json`), "utf8"));
    } catch {
      return { asset: null, errors: [`${name}.json is not JSON`] };
    }
    const parsed = parseAssetNotes(raw);
    if (!parsed.notes) return { asset: null, errors: parsed.errors.map((error) => `${name}.json: ${error}`) };
    notes = parsed.notes;
  }

  const file = path.join(library.assets, entry);
  const type = await sniff(file);
  if (type === "image/jpeg") return { asset: null, errors: [`${entry} is a JPEG, which has no transparency; ask for the logo as SVG, or as PNG with a transparent ground`] };
  if (type) return { asset: { file, type, notes }, errors: [] };
  const source = await readFile(file, "utf8");
  if (!/<svg[\s>]/i.test(source)) return { asset: null, errors: [`${entry} is not an SVG, PNG or WebP image`] };
  if (/<text[\s>]/i.test(source)) return { asset: null, errors: [`${entry} holds live text, which is set in whatever face this machine has; ask for the SVG with its text converted to outlines`] };
  return { asset: { file, type: "image/svg+xml", notes }, errors: [] };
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

/**
 * Keeps only the people of a photograph's matte, for what is set between a person and what they hold.
 * The detector's weights are fetched by PyTorch itself, into the same models folder.
 */
export async function mattePeople(library: PhotoLibrary, photo: FoundPhoto, name: string): Promise<string> {
  if (!photo.matte) throw new Error(`"${name}" has no matte yet; run: npm run images matte ${name}`);
  if (!existsSync(pythonBinary())) throw new Error("the Python environment is not set up; see packages/models/README.md");
  const model = await fetchOutliner(library.models);
  const out = peopleFile(library, name);
  const partial = path.join(library.mattes, `${name}.people.part.png`);
  const script = path.join(toolRoot, "python", "people.py");
  const { stdout } = await promisify(execFile)(pythonBinary(), pythonArgs(script, [photo.file, photo.matte, partial, "--outliner", model]), {
    windowsHide: true,
    env: { ...process.env, TORCH_HOME: path.join(library.models, "torch") },
  });
  await rename(partial, out);
  return stdout.trim();
}
