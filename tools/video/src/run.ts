/**
 * Runs the programs the passes lean on: ffmpeg, ffprobe, HyperFrames and Python.
 *
 * Nothing goes through a shell, so a file name with a space or a quote is just an argument.
 * A failure carries the end of the program's own output, which is where it says why.
 */

import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

import { pythonArgs, pythonBinary } from "@allfitone-tools/models/python.ts";

import { toolRoot } from "./paths.ts";

export class RunError extends Error {}

export interface RunOptions {
  cwd?: string;
  env?: Record<string, string>;
  /** Show the program's output as it runs, for long renders. */
  live?: boolean;
  /** Exit codes that are not failures. Defaults to 0 only. */
  accept?: number[];
}

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

export function run(command: string, args: string[], options: RunOptions = {}): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: options.cwd, env: { ...process.env, ...options.env }, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
      if (options.live) process.stdout.write(chunk);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
      if (options.live) process.stderr.write(chunk);
    });
    child.on("error", (error) => reject(new RunError(`${command} could not be started: ${error.message}`)));
    child.on("close", (code) => {
      const exit = code ?? 1;
      if (exit === 0 || options.accept?.includes(exit)) resolve({ code: exit, stdout, stderr });
      else reject(new RunError(`${path.basename(command)} ${args[0] ?? ""} failed (exit ${exit}):\n${(stderr || stdout).trim().split("\n").slice(-12).join("\n")}`));
    });
  });
}

export function ffmpeg(args: string[], options?: RunOptions): Promise<RunResult> {
  return run("ffmpeg", ["-hide_banner", "-y", ...args], options);
}

export interface MediaInfo {
  duration: number;
  width: number;
  height: number;
  fps: number;
  /** Degrees the picture must be turned to stand upright. */
  rotation: number;
  hasVideo: boolean;
  hasAudio: boolean;
}

function fraction(value: unknown): number {
  if (typeof value !== "string") return 0;
  const [top, bottom] = value.split("/").map(Number);
  return top !== undefined && bottom ? top / bottom : (top ?? 0);
}

export async function probe(file: string): Promise<MediaInfo> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file]);
  const parsed = JSON.parse(stdout) as { format?: { duration?: string }; streams?: Record<string, unknown>[] };
  const streams = parsed.streams ?? [];
  const video = streams.find((stream) => stream.codec_type === "video");
  const sides = Array.isArray(video?.side_data_list) ? (video.side_data_list as Record<string, unknown>[]) : [];
  const turn = sides.map((side) => Number(side.rotation)).find((value) => Number.isFinite(value)) ?? 0;
  return {
    duration: Number(parsed.format?.duration ?? 0),
    width: Number(video?.width ?? 0),
    height: Number(video?.height ?? 0),
    fps: fraction(video?.avg_frame_rate) || fraction(video?.r_frame_rate),
    rotation: ((turn % 360) + 360) % 360,
    hasVideo: video !== undefined,
    hasAudio: streams.some((stream) => stream.codec_type === "audio"),
  };
}

const require = createRequire(import.meta.url);

/** HyperFrames runs from this tool's pinned copy, with its usage reporting switched off. */
export function hyperframes(args: string[], options: RunOptions = {}): Promise<RunResult> {
  const manifest = require.resolve("hyperframes/package.json");
  const { bin } = require(manifest) as { bin: string | Record<string, string> };
  const entry = typeof bin === "string" ? bin : (bin.hyperframes ?? Object.values(bin)[0] ?? "");
  return run(process.execPath, [path.resolve(path.dirname(manifest), entry), ...args], {
    ...options,
    cwd: options.cwd ?? toolRoot,
    env: { HYPERFRAMES_NO_TELEMETRY: "1", DO_NOT_TRACK: "1", ...options.env },
  });
}

/** Runs one of this tool's scripts in the repository's Python environment. */
export function python(script: string, args: string[], options: RunOptions = {}): Promise<RunResult> {
  return run(pythonBinary(), pythonArgs(script, args), options);
}
