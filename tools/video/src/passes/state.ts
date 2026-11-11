/**
 * The state of a video's passes, kept in `work/<video>/state.json`.
 *
 * Each pass records what it was made from. When a recipe, the theme or an earlier pass
 * changes, the passes built on it show as stale instead of quietly staying wrong, and a pass
 * a person has to look at (the cut, the captions) is not used until it is approved.
 */

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { passNames } from "../paths.ts";
import type { PassName, VideoFolders } from "../paths.ts";

/** Passes a person signs off before anything is built on them. */
export const reviewed: readonly PassName[] = ["cut", "captions"];

export type Status = "pending" | "generated" | "approved" | "stale";

interface Entry {
  status: "generated" | "approved";
  /** A digest of everything the pass was made from. */
  inputs: string;
  at: string;
}

type State = Partial<Record<PassName, Entry>>;

export function digest(...parts: unknown[]): string {
  return createHash("sha1").update(JSON.stringify(parts)).digest("hex").slice(0, 16);
}

/** A file's identity without reading it: a take is too large to hash on every command. */
export async function fileStamp(file: string): Promise<string> {
  if (!existsSync(file)) return "missing";
  const info = await stat(file);
  return `${path.basename(file)}:${info.size}:${Math.round(info.mtimeMs)}`;
}

async function load(folders: VideoFolders): Promise<State> {
  if (!existsSync(folders.state)) return {};
  return JSON.parse(await readFile(folders.state, "utf8")) as State;
}

async function save(folders: VideoFolders, state: State): Promise<void> {
  await mkdir(folders.work, { recursive: true });
  await writeFile(folders.state, `${JSON.stringify(state, null, 2)}\n`);
}

export async function record(folders: VideoFolders, pass: PassName, inputs: string, approved = false): Promise<void> {
  const state = await load(folders);
  state[pass] = { status: approved || !reviewed.includes(pass) ? "approved" : "generated", inputs, at: new Date().toISOString() };
  await save(folders, state);
}

export async function approve(folders: VideoFolders, pass: PassName): Promise<boolean> {
  const state = await load(folders);
  const entry = state[pass];
  if (!entry) return false;
  entry.status = "approved";
  entry.at = new Date().toISOString();
  await save(folders, state);
  return true;
}

/** The status of a pass given what it would be made from now. */
export async function statusOf(folders: VideoFolders, pass: PassName, inputs: string | null): Promise<Status> {
  const entry = (await load(folders))[pass];
  if (!entry) return "pending";
  if (inputs !== null && entry.inputs !== inputs) return "stale";
  return entry.status;
}

export async function inputsOf(folders: VideoFolders, pass: PassName): Promise<string | null> {
  return (await load(folders))[pass]?.inputs ?? null;
}

export async function forget(folders: VideoFolders, from: PassName): Promise<void> {
  const state = await load(folders);
  for (const pass of passNames.slice(passNames.indexOf(from))) delete state[pass];
  await save(folders, state);
}
