/**
 * Opens the stage in a headless browser and takes its frozen markup and styles away.
 *
 * One server and one browser serve every format of a build. The same browser is then used
 * to audit the finished compositions, so the picture that is measured is the picture that
 * will be rendered.
 */

import path from "node:path";
import { pathToFileURL } from "node:url";

import { auditPieces } from "@allfitone-tools/brand-kit/audit.ts";
import type { Browser } from "playwright";

import type { Score, Tween } from "../motion/score.ts";
import { toolRoot } from "../paths.ts";
import type { Frozen, StageInput } from "../stage/input.ts";
import type { Format } from "../theme/theme.ts";

export interface StageSession {
  serverUrl: string;
  freeze(input: StageInput): Promise<Frozen>;
  /** Checks the built composition at each moment. A piece still travelling then, or one the score calls scenery, is not judged. */
  audit(project: string, format: Format, moments: number[], score: Pick<Score, "tweens" | "scenery">): Promise<AuditFinding[]>;
  close(): Promise<void>;
}

export interface AuditFinding {
  at: number;
  message: string;
}

export async function openStage(): Promise<StageSession> {
  // Vite resolves the shared kit and the fonts relative to the tool, wherever the command ran from.
  process.chdir(toolRoot);
  const { createServer } = await import("vite");
  const { chromium } = await import("playwright");
  const server = await createServer({ root: toolRoot, configFile: path.join(toolRoot, "vite.config.ts"), logLevel: "warn" });
  await server.listen();
  const serverUrl = server.resolvedUrls?.local[0];
  if (!serverUrl) throw new Error("The stage server started without an address.");
  const browser: Browser = await chromium.launch();

  return {
    serverUrl,
    async freeze(input) {
      const context = await browser.newContext({ viewport: { width: input.format.width, height: input.format.height } });
      try {
        const page = await context.newPage();
        const problems: string[] = [];
        page.on("pageerror", (error) => problems.push(error.message));
        await page.addInitScript((stageInput) => {
          window.__stageInput = stageInput;
        }, input);
        await page.goto(serverUrl);
        await page.waitForFunction(() => window.__stage?.ready === true, undefined, { timeout: 45_000 }).catch(() => {
          throw new Error(`The stage never settled for ${input.format.id}.${problems.length > 0 ? ` The page reported: ${problems.join("; ")}` : ""}`);
        });
        const report = await page.evaluate(() => window.__stage);
        if (!report?.frozen) throw new Error(report?.error ?? "The stage reported nothing.");
        return report.frozen;
      } finally {
        await context.close();
      }
    },

    async audit(project, format, moments, { tweens, scenery }) {
      const context = await browser.newContext({ viewport: { width: format.width, height: format.height } });
      try {
        const page = await context.newPage();
        await page.goto(pathToFileURL(path.join(project, "index.html")).href);
        await page.waitForFunction(() => document.fonts.status === "loaded" && typeof (window as unknown as { __timelines?: Record<string, unknown> }).__timelines?.main === "object");
        const safe = { top: format.safe.top, left: format.safe.left, right: format.width - format.safe.right, bottom: format.height - format.safe.bottom };
        const findings: AuditFinding[] = [];
        const travels = (tween: Tween) => Object.keys(tween.to).some((name) => name !== "opacity");
        for (const at of moments) {
          // One layer's checkpoint can fall while another is still arriving: that one waits for its own.
          const travelling = tweens.filter((tween) => tween.duration > 0 && at > tween.at && at < tween.at + tween.duration - 0.001 && travels(tween)).map((tween) => tween.target);
          const behind = scenery.filter((entry) => at >= entry.start && at < entry.end).map((entry) => entry.target);
          const moving = [...new Set([...travelling, ...behind])];
          // The audit is handed over as source: it is written to carry no reference outside its body.
          const messages = await page.evaluate(
            ([source, time, edges, selectors]) => {
              const timelines = (window as unknown as { __timelines: Record<string, { seek(time: number, suppress: boolean): void }> }).__timelines;
              timelines.main?.seek(time, false);
              const root = document.querySelector("#root");
              if (!root) return ["the composition has no root"];
              const held: [Element, string][] = [];
              for (const selector of selectors) {
                for (const mover of root.querySelectorAll(selector)) {
                  for (const piece of [mover, ...mover.querySelectorAll("[data-audit]")]) {
                    const name = piece.getAttribute("data-audit");
                    if (name === null) continue;
                    held.push([piece, name]);
                    piece.removeAttribute("data-audit");
                  }
                }
              }
              const audit = new Function(`return (${source})`)() as (root: Element, safe: typeof edges) => string[];
              const found = audit(root, edges);
              for (const [piece, name] of held) piece.setAttribute("data-audit", name);
              return found;
            },
            [auditPieces.toString(), at, safe, moving] as const,
          );
          for (const message of messages) findings.push({ at, message });
        }
        return findings;
      } finally {
        await context.close();
      }
    },

    async close() {
      await browser.close();
      await server.close();
    },
  };
}
