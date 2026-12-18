/**
 * Command line of the video tool.
 *
 * A video is a recipe (`videos/<date>-<name>/video.json`) taken through passes. Each pass
 * reads what the one before it left in the studio's `work/<video>/` folder and writes its
 * own numbered folder there, so a pass can be looked at, corrected and run again alone.
 *
 *   new <name>             start a recipe (--kind=motion|take|clips)
 *   check [video]          validate recipes, the theme and the music's licence (no browser)
 *   status [video]         where each pass of a video stands
 *   doctor                 what this machine has and lacks to run every pass
 *
 *   prepare <video>        footage to an upright, constant-rate plate source
 *   transcribe <video>     every word of the take, timed
 *   cut <video>            propose what to remove; nothing is cut until approved
 *   captions <video>       group the words into captions; not used until approved
 *   approve <video> <pass> accept the cut (and make the plate) or the captions
 *   matte <video>          cut the person out, for text set behind them
 *
 *   build <video>          compose every format and audit it
 *   snapshot <video>       build, then save the settled frames as images
 *   preview <video>        build with sound, then open the live player
 *   sound <video>          effects, music and the master
 *   render <video>         build, sound and export every format
 *   clean <video>          delete the video's work folder (--exports for its exports too)
 *
 * Runs on Node's own TypeScript support: keep this file and what it imports free of JSX.
 */

import { existsSync } from "node:fs";
import { mkdir, rm, statfs, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { environment, pythonBinary } from "@allfitone-tools/models/python.ts";

import { build, buildFiles, buildInputs } from "./passes/build.ts";
import { captions, captionsFile, captionsInputs } from "./passes/captions.ts";
import { applyCut, cutFiles, cutInputs, proposeCut } from "./passes/cut.ts";
import { matte, matteInputs, matteModel } from "./passes/matte.ts";
import { prepare, prepareInputs } from "./passes/prepare.ts";
import { render } from "./passes/render.ts";
import { sound, soundInputs } from "./passes/sound.ts";
import { approve, forget, reviewed, statusOf } from "./passes/state.ts";
import { transcribe, transcribeInputs } from "./passes/transcribe.ts";
import { findStudio, passNames, videoFolders, videosRoot } from "./paths.ts";
import type { PassName } from "./paths.ts";
import { slugPattern } from "./recipe/schema.ts";
import { formatIds } from "./recipe/types.ts";
import type { FormatId } from "./recipe/types.ts";
import { RunError, hyperframes, run } from "./run.ts";
import { Problems, licenceFile, listVideos, loadTheme, loadVideo, planOf } from "./video.ts";
import type { Video } from "./video.ts";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const [command, ...rest] = process.argv.slice(2);
const flags = new Map(
  rest
    .filter((value) => value.startsWith("--"))
    .map((flag) => {
      const [name, value] = flag.slice(2).split("=");
      return [name ?? "", value ?? "true"] as const;
    }),
);
const [first, second] = rest.filter((value) => !value.startsWith("--"));

function formatsFlag(): FormatId[] | undefined {
  const value = flags.get("format");
  if (!value) return undefined;
  const wanted = value.split(",");
  if (wanted.some((entry) => !(formatIds as readonly string[]).includes(entry))) fail(`--format must be one or more of ${formatIds.join(", ")}.`);
  return wanted as FormatId[];
}

async function video(): Promise<Video> {
  if (!first) fail(`Name the video: npm run video ${command} <video>`);
  return loadVideo(first);
}

const starters = {
  motion: {
    lang: "es",
    formats: ["vertical"],
    tempo: { bpm: 128 },
    scenes: [
      { type: "slam", hits: [["Tu"], ["titular"], ["aquí."]], hold: { beats: 2 } },
      { type: "signoff", tone: "void", enter: "flash", duration: { beats: 8 } },
    ],
  },
  take: {
    lang: "es",
    formats: ["vertical"],
    tempo: { bpm: 128 },
    footage: { kind: "take", file: "take.mp4" },
    scenes: [],
    overlays: [{ type: "punch", at: 1, duration: 1.5 }],
  },
  clips: {
    lang: "es",
    formats: ["vertical"],
    tempo: { bpm: 128 },
    footage: { kind: "clips", clips: [{ file: "clip-01.mp4", duration: { beats: 4 } }, { file: "clip-02.mp4", duration: { beats: 4 } }] },
    scenes: [{ type: "signoff", tone: "void", enter: "flash", at: { beat: 8 }, duration: { beats: 8 } }],
  },
} as const;

async function create(): Promise<void> {
  if (!first) fail("Give the video a short name: npm run video new portable-history [--kind=motion|take|clips]");
  const kind = flags.get("kind") ?? "motion";
  if (!(kind in starters)) fail("--kind must be motion, take or clips.");
  const slug = `${new Date().toISOString().slice(0, 10)}-${first}`;
  if (!slugPattern.test(slug)) fail(`"${first}" must be lower-case words joined by hyphens, such as portable-history.`);
  const folder = path.join(videosRoot, slug);
  await mkdir(folder, { recursive: false }).catch(() => fail(`videos/${slug} already exists.`));
  await writeFile(path.join(folder, "video.json"), `${JSON.stringify(starters[kind as keyof typeof starters], null, 2)}\n`);
  await writeFile(path.join(folder, "notes.md"), `# ${slug}\n\nReview notes for this video: what was changed after watching a pass, and why.\n`);
  console.log(`Created videos/${slug}/video.json. Edit it, then run: npm run video ${kind === "motion" ? "build" : "prepare"} ${slug}`);
}

async function check(): Promise<void> {
  await loadTheme();
  const slugs = first ? [first] : await listVideos();
  const problems: string[] = [];
  let unchecked = 0;
  for (const slug of slugs) {
    try {
      const loaded = await loadVideo(slug);
      const { recipe, studio } = loaded;
      // Where there is no studio (CI, a fresh clone) a recipe is validated without its media.
      if (!existsSync(studio.root) && (recipe.music || recipe.footage)) {
        unchecked += 1;
        continue;
      }
      const missing: string[] = [];
      if (recipe.music) {
        if (!existsSync(path.join(studio.music, recipe.music.file))) missing.push(`music: ${recipe.music.file} is not in ${studio.music}`);
        else if (!existsSync(licenceFile(studio, recipe.music.file))) missing.push(`music: ${recipe.music.file} has no licence beside it; write its source and terms in ${path.basename(licenceFile(studio, recipe.music.file))}`);
      }
      const footage = recipe.footage ? (recipe.footage.kind === "take" ? [recipe.footage.file] : recipe.footage.clips.map((clip) => clip.file)) : [];
      for (const file of footage) if (!existsSync(path.join(studio.footage, file))) missing.push(`footage: ${file} is not in ${studio.footage}`);
      (recipe.overlays ?? []).forEach((overlay, index) => {
        if (overlay.type === "insert" && !existsSync(path.join(studio.footage, overlay.file))) missing.push(`overlays[${index}]: ${overlay.file} is not in ${studio.footage}`);
      });
      if (missing.length > 0) throw new Problems(`videos/${slug}/video.json`, missing);
      // Footage that has not been through its passes yet is not a fault of the recipe.
      if (!recipe.footage) await planOf(loaded);
    } catch (error) {
      if (!(error instanceof Problems)) throw error;
      problems.push(error.message);
    }
  }
  if (problems.length > 0) fail(`${problems.join("\n\n")}\n\nFix the videos above and run check again.`);
  console.log(`${slugs.length} video${slugs.length === 1 ? "" : "s"} valid.`);
  if (unchecked > 0) console.log(`  note: ${unchecked} checked without music or footage; there is no studio folder at ${(await findStudio()).root}.`);
}

/** The passes a video goes through; motion graphics start at build. */
function passesOf({ recipe }: Video): PassName[] {
  if (!recipe.footage) return ["build", "sound", "render"];
  if (recipe.footage.kind === "clips") return ["prepare", "build", "sound", "render"];
  const needsMatte = recipe.overlays?.some((overlay) => overlay.type === "behind") ?? false;
  return passNames.filter((pass) => (pass !== "matte" || needsMatte) && (pass !== "captions" || (recipe.footage?.kind === "take" && recipe.footage.captions !== false)));
}

const inputsOf: Record<PassName, ((loaded: Video) => Promise<string>) | null> = {
  prepare: prepareInputs,
  transcribe: transcribeInputs,
  cut: cutInputs,
  captions: captionsInputs,
  matte: matteInputs,
  build: buildInputs,
  sound: soundInputs,
  render: null,
};

async function status(): Promise<void> {
  const slugs = first ? [first] : await listVideos();
  for (const slug of slugs) {
    let loaded: Video;
    try {
      loaded = await loadVideo(slug);
    } catch (error) {
      if (!(error instanceof Problems)) throw error;
      console.log(`\n${slug}\n  recipe has problems; run: npm run video check ${slug}`);
      continue;
    }
    console.log(`\n${slug}`);
    for (const pass of passesOf(loaded)) {
      const inputs = inputsOf[pass];
      const state = await statusOf(loaded.folders, pass, inputs ? await inputs(loaded) : null);
      const hint = state === "generated" && reviewed.includes(pass) ? `  (read it, then: npm run video approve ${slug} ${pass})` : state === "stale" ? "  (made from older inputs; run it again)" : "";
      // Only the cut and the captions are approved by a person; the rest are simply done.
      const label = state === "approved" && !reviewed.includes(pass) ? "done" : state;
      console.log(`  ${pass.padEnd(11)} ${label}${hint}`);
    }
    console.log(`  work     ${loaded.folders.work}\n  exports  ${loaded.folders.exports}`);
  }
}

async function doctor(): Promise<void> {
  const studio = await findStudio();
  const lines: [boolean | null, string][] = [];
  const version = async (program: string, args: string[]) => (await run(program, args)).stdout.split("\n")[0]?.trim() ?? "";
  const attempt = async (label: string, probe: () => Promise<string>, missing: string) => {
    try {
      lines.push([true, `${label}: ${await probe()}`]);
    } catch {
      lines.push([false, `${label}: ${missing}`]);
    }
  };

  lines.push([Number(process.versions.node.split(".")[0]) >= 22, `node ${process.versions.node}`]);
  await attempt("ffmpeg", () => version("ffmpeg", ["-version"]), "not on the PATH; every pass needs it");
  await attempt("ffprobe", () => version("ffprobe", ["-version"]), "not on the PATH");
  await attempt("hyperframes", async () => (await hyperframes(["--version"])).stdout.trim(), "the pinned renderer is not installed; run npm install");
  await attempt("python", () => version(pythonBinary(), ["-I", "--version"]), `no environment at ${environment}; see packages/models/README.md (needed for takes only)`);
  await attempt(
    "torch",
    async () => (await run(pythonBinary(), ["-I", "-c", "import torch, whisper; print(torch.__version__, '| GPU:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'none, will run on the CPU')"])).stdout.trim(),
    "PyTorch or Whisper is missing from the environment (needed for takes only)",
  );
  lines.push([existsSync(matteModel(studio)) ? true : null, `matting model: ${existsSync(matteModel(studio)) ? "downloaded" : "not downloaded yet; the matte pass fetches it the first time"}`]);

  for (const [name, folder] of Object.entries({ footage: studio.footage, music: studio.music, sfx: studio.sfx, work: studio.work, exports: studio.exports })) {
    lines.push([existsSync(folder), `studio ${name}: ${folder}${existsSync(folder) ? "" : " (missing)"}`]);
  }
  for (const [label, folder] of [["studio drive", studio.root], ["temp drive", os.tmpdir()]] as const) {
    if (!existsSync(folder)) continue;
    const disk = await statfs(folder);
    const free = (disk.bavail * disk.bsize) / 1024 ** 3;
    lines.push([free > 10 ? true : null, `${label}: ${free.toFixed(0)} GB free${free > 10 ? "" : " (a render of a long take can need more)"}`]);
  }

  for (const [ok, line] of lines) console.log(`${ok === true ? "ok  " : ok === null ? "note" : "FAIL"}  ${line}`);
  if (lines.some(([ok]) => ok === false)) fail("\nFix what is marked FAIL. Motion graphics need only node, ffmpeg and hyperframes.");
}

function printExports(exported: Awaited<ReturnType<typeof render>>, loaded: Video): void {
  const target = loaded.theme.sound.master;
  const aim = loaded.recipe.music?.untouched ? "the track as delivered, not mastered" : `target ${target.lufs} / ${target.truePeak}`;
  for (const entry of exported) {
    const loud = entry.lufs === null ? "effects only, not normalised" : `${entry.lufs.toFixed(1)} LUFS, true peak ${entry.truePeak?.toFixed(1)} dB (${aim})`;
    console.log(`  ${entry.format.padEnd(9)} ${entry.file}\n            ${loud}`);
  }
}

try {
  switch (command) {
    case "new":
      await create();
      break;
    case "check":
      await check();
      break;
    case "status":
      await status();
      break;
    case "doctor":
      await doctor();
      break;
    case "prepare": {
      const loaded = await video();
      await prepare(loaded);
      const next = loaded.recipe.footage?.kind === "take" ? "transcribe" : "build";
      console.log(`Prepared: ${loaded.folders.pass("prepare")}\nNext: npm run video ${next} ${loaded.slug}`);
      break;
    }
    case "transcribe": {
      const loaded = await video();
      const result = await transcribe(loaded, flags.get("model"));
      console.log(`${result.words} words (${result.model} on ${result.device}).\nNext: npm run video cut ${loaded.slug}`);
      break;
    }
    case "cut": {
      const loaded = await video();
      const proposal = await proposeCut(loaded);
      const dropped = proposal.segments.filter((segment) => !segment.keep);
      console.log(`Proposed: keep ${proposal.kept.toFixed(1)} s, remove ${proposal.removed.toFixed(1)} s in ${dropped.length} cut${dropped.length === 1 ? "" : "s"}.`);
      for (const segment of dropped) console.log(`  ${segment.from.toFixed(2)}-${segment.to.toFixed(2)}  ${segment.reason ?? ""}`);
      console.log(`Read ${cutFiles(loaded).proposal}, change what you disagree with, then: npm run video approve ${loaded.slug} cut`);
      break;
    }
    case "captions": {
      const loaded = await video();
      const chunks = await captions(loaded);
      console.log(`${chunks.length} captions.\nRead ${captionsFile(loaded)}, fix any misheard word in "text", then: npm run video approve ${loaded.slug} captions`);
      break;
    }
    case "approve": {
      const loaded = await video();
      if (second !== "cut" && second !== "captions") fail(`Say what is approved: npm run video approve ${loaded.slug} <cut|captions>`);
      if ((await statusOf(loaded.folders, second, null)) === "pending") fail(`There is no ${second} to approve yet; run: npm run video ${second} ${loaded.slug}`);
      if (second === "cut") {
        const applied = await applyCut(loaded);
        await approve(loaded.folders, "cut");
        console.log(`Cut applied: the plate is ${applied.duration.toFixed(2)} s, ${applied.words} words.`);
        if (applied.dropped.length > 0) console.log(`  Words inside what was removed: ${applied.dropped.join(" ")}`);
        console.log(`Next: npm run video ${loaded.recipe.footage?.kind === "take" && loaded.recipe.footage.captions === false ? "build" : "captions"} ${loaded.slug}`);
      } else {
        await approve(loaded.folders, "captions");
        // A caption edited out of step with the transcript is caught here, not at render.
        await planOf(loaded);
        console.log(`Captions approved.\nNext: npm run video build ${loaded.slug}`);
      }
      break;
    }
    case "matte": {
      const loaded = await video();
      console.log(`Matte: ${await matte(loaded)}`);
      break;
    }
    case "build": {
      const loaded = await video();
      const built = await build(loaded, formatsFlag());
      console.log(`Built ${built.projects.length} format${built.projects.length === 1 ? "" : "s"}, ${built.plan.duration.toFixed(2)} s, ${built.cues.length} sound cues: ${path.dirname(buildFiles(loaded).plan)}`);
      break;
    }
    case "snapshot": {
      const loaded = await video();
      const built = await build(loaded, formatsFlag());
      const times = flags.get("at") ?? built.frames.map((frame) => frame.toFixed(3)).join(",");
      for (const { format, main } of built.projects) {
        const out = path.join(loaded.folders.pass("build"), `${format}-frames`);
        await hyperframes(["snapshot", main, "--at", times, "--no-end", "-o", out]);
        console.log(`${format}: ${out}`);
      }
      break;
    }
    case "sound": {
      const loaded = await video();
      const report = await sound(loaded);
      const loud = report.master ? `${report.master.lufs.toFixed(1)} LUFS, true peak ${report.master.truePeak.toFixed(1)} dB` : "effects only, not normalised";
      if (report.untouched) console.log(`Laid ${report.music} as delivered, with no effects over it: ${loud}`);
      else console.log(`Mixed ${report.cues} effects${report.voice ? ", the voice" : ""}${report.music ? ` and ${report.music}` : ""}: ${loud}`);
      break;
    }
    case "preview": {
      const loaded = await video();
      const [format] = formatsFlag() ?? loaded.recipe.formats;
      if (!format) fail("The recipe lists no format.");
      const built = await build(loaded, [format]);
      await sound(loaded);
      console.log("Opening the player. Stop it with Ctrl+C.");
      await hyperframes(["preview", built.projects[0]?.main ?? ""], { live: true });
      break;
    }
    case "render": {
      const loaded = await video();
      const built = await build(loaded, formatsFlag());
      await sound(loaded);
      const exported = await render(loaded, built, { draft: flags.has("draft") });
      console.log(`Exported to ${loaded.folders.exports}`);
      printExports(exported, loaded);
      break;
    }
    case "clean": {
      if (!first) fail("Name the video: npm run video clean <video> [--exports]");
      const folders = videoFolders(await findStudio(), first);
      await forget(folders, "prepare").catch(() => undefined);
      await rm(folders.work, { recursive: true, force: true });
      if (flags.has("exports")) await rm(folders.exports, { recursive: true, force: true });
      console.log(`Removed ${folders.work}${flags.has("exports") ? ` and ${folders.exports}` : ""}. The recipe and the footage are untouched.`);
      break;
    }
    default:
      fail("Usage: npm run video <new|check|status|doctor|prepare|transcribe|cut|captions|approve|matte|build|snapshot|preview|sound|render|clean> [video] [--format=vertical,portrait,square]\nSee tools/video/README.md.");
  }
} catch (error) {
  if (error instanceof Problems || error instanceof RunError) fail(error.message);
  throw error;
}
