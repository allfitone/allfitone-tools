/**
 * The one Python environment of the repository.
 *
 * Python is here only to run models that have no equal in Node: Whisper for transcripts and
 * a matting network that cuts a person out of a picture. Each tool keeps its own scripts in
 * its `python/` folder; they all run in the environment of this package, so PyTorch is
 * installed once.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** The virtual environment, created by hand from `requirements.txt` and never committed. */
export const environment = path.join(packageRoot, ".venv");
export const requirements = path.join(packageRoot, "requirements.txt");

export function pythonBinary(): string {
  return process.platform === "win32" ? path.join(environment, "Scripts", "python.exe") : path.join(environment, "bin", "python");
}

/** The interpreter's arguments for one script. `-I` keeps it from importing out of the folders it is pointed at. */
export function pythonArgs(script: string, args: string[]): string[] {
  return ["-I", "-X", "utf8", script, ...args];
}
