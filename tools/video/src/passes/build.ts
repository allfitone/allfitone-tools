/**
 * The build pass: from a plan to compositions the renderer can play.
 *
 * For each format it freezes the stage, writes the score, writes the composition and then
 * checks it twice: the audit measures every settled moment against the safe area, and the
 * renderer's own lint reads the composition for anything it cannot play back faithfully.
 * A build that fails either check is not rendered.
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { cleanCss } from "../compose/css.ts";
import { openStage } from "../compose/freeze.ts";
import type { AuditFinding } from "../compose/freeze.ts";
import { writeProject } from "../compose/project.ts";
import { keyMoments, shownMoments, writeScore } from "../compose/score.ts";
import type { Cue } from "../motion/score.ts";
import { mealStamps, mealsOf } from "../meals.ts";
import { repoRoot, themeFile, toolRoot } from "../paths.ts";
import type { Plan } from "../recipe/plan.ts";
import type { FormatId } from "../recipe/types.ts";
import { hyperframes } from "../run.ts";
import { formatOf } from "../theme/theme.ts";
import { Problems, planOf, plateFiles } from "../video.ts";
import type { Video } from "../video.ts";
import { prepareInserts } from "./prepare.ts";
import { digest, fileStamp, record } from "./state.ts";

export interface Built {
  plan: Plan;
  cues: Cue[];
  keys: number[];
  /** The frames `snapshot` saves: the keys, and the first frame of each insert. */
  frames: number[];
  /** Folder of each composition. */
  projects: { format: FormatId; main: string; behind: string | null }[];
}

export interface BuildFiles {
  plan: string;
  score: string;
  /** The inserts' shots, cut to their windows and kept between builds. */
  inserts: string;
  project(format: FormatId, stage?: "main" | "behind"): string;
}

export function buildFiles(video: Video): BuildFiles {
  const home = video.folders.pass("build");
  return { plan: path.join(home, "plan.json"), score: path.join(home, "score.json"), inserts: path.join(home, "inserts"), project: (format, stage = "main") => path.join(home, stage === "main" ? format : `${format}-behind`) };
}

interface LintFinding {
  severity?: string;
  code?: string;
  message?: string;
}

/** The renderer's lint. Its errors stop the build; its warnings are shown. */
async function lint(project: string): Promise<{ errors: string[]; warnings: string[] }> {
  const { stdout } = await hyperframes(["lint", project, "--json"], { accept: [0, 1] });
  const start = stdout.indexOf("{");
  const report = start >= 0 ? (JSON.parse(stdout.slice(start)) as { findings?: LintFinding[] }) : {};
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const finding of report.findings ?? []) {
    const line = `${finding.code ?? "lint"}: ${finding.message ?? ""}`.trim();
    if (finding.severity === "error") errors.push(line);
    else if (finding.severity === "warning") warnings.push(line);
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}

export async function build(video: Video, only?: FormatId[]): Promise<Built> {
  const { recipe, theme, folders } = video;
  const { plan } = await planOf(video);
  const files = buildFiles(video);
  const plate = plateFiles(video);
  const formats = only ?? recipe.formats;
  const maxZoom = Math.max(1, ...plan.overlays.map(({ overlay }) => (overlay.type === "punch" ? (overlay.scale ?? theme.motion.zoom.scale) : 1)));

  // Read before the stage opens: a meal without its answer stops the build here.
  const meals = await mealsOf(video);
  const inserts = await prepareInserts(video, plan.overlays, files.inserts);

  await mkdir(folders.pass("build"), { recursive: true });
  const stage = await openStage();
  const problems: string[] = [];
  const notes: string[] = [];
  const projects: Built["projects"] = [];
  let cues: Cue[] = [];
  let keys: number[] = [];
  let frames: number[] = [];

  try {
    for (const id of formats) {
      const format = formatOf(theme, id);
      const frozen = await stage.freeze({ plan, format, theme, maxZoom, meals });
      const styles = cleanCss(frozen.css, { serverUrl: stage.serverUrl, roots: [toolRoot, repoRoot] });
      const score = writeScore(plan, theme, format, frozen);
      // One mix serves every format, so they must agree on when things happen.
      const timing = JSON.stringify([keyMoments(score, plan), score.cues]);
      if (projects.length > 0 && timing !== JSON.stringify([keys, cues])) problems.push(`${id}: its motion is timed differently from ${projects[0]?.format}; a scene is timing itself on something only one format has`);
      keys = keyMoments(score, plan);
      frames = shownMoments(score, plan);
      cues = score.cues;

      const shared = { plan, format, theme, frozen, styles, score, maxZoom };
      const main = files.project(id);
      await writeProject({ ...shared, folder: main, stage: "main", plate: plate?.video ?? null, inserts });
      const behind = plan.behind ? files.project(id, "behind") : null;
      if (behind) await writeProject({ ...shared, folder: behind, stage: "behind", plate: null, inserts: [] });
      projects.push({ format: id, main, behind });

      const findings: AuditFinding[] = [...(await stage.audit(main, format, keys, score)), ...(behind ? await stage.audit(behind, format, keys, score) : [])];
      const seen = new Set<string>();
      for (const finding of findings) {
        if (seen.has(finding.message)) continue;
        seen.add(finding.message);
        problems.push(`${id} at ${finding.at.toFixed(2)} s: ${finding.message}`);
      }
      for (const project of [main, behind].filter((entry) => entry !== null)) {
        const report = await lint(project);
        for (const error of report.errors) problems.push(`${id}: ${error}`);
        for (const warning of report.warnings) notes.push(`${id}: ${warning}`);
      }
    }
  } finally {
    await stage.close();
  }

  await writeFile(files.plan, `${JSON.stringify(plan, null, 2)}\n`);
  await writeFile(files.score, `${JSON.stringify({ cues, keys }, null, 2)}\n`);
  for (const note of [...new Set(notes)]) console.warn(`  note: ${note}`);
  if (problems.length > 0) throw new Problems("The build does not pass and must not be rendered as it is:", problems);

  await record(folders, "build", await buildInputs(video));
  return { plan, cues, keys, frames, projects };
}

/** Everything a build is made from: the recipe, the theme, the plate, the captions, the meals and the inserts' shots. */
export async function buildInputs(video: Video): Promise<string> {
  const plate = plateFiles(video);
  const shots = (video.recipe.overlays ?? []).flatMap((overlay) => (overlay.type === "insert" ? [path.join(video.studio.footage, overlay.file)] : []));
  const shotStamps = await Promise.all(shots.map((file) => fileStamp(file)));
  return digest(video.recipe, video.theme, await fileStamp(themeFile), plate ? [await fileStamp(plate.video), await fileStamp(plate.captions)] : null, await mealStamps(video), shotStamps);
}
