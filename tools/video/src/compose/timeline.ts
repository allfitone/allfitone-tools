/**
 * Compiles a score into the script of a HyperFrames composition: one paused GSAP timeline.
 *
 * The renderer seeks this timeline to each frame, in any order and across several browser
 * workers, so the script must give the same picture for the same time however it got there.
 * Three rules make that true:
 *
 * - every element's state before its first tween is set outright, outside the timeline;
 * - every tween states both ends and never renders early (`immediateRender: false`), or the
 *   starting pose of a late tween would show from the first frame;
 * - an instant change at time zero is folded into that opening state, because a paused
 *   timeline does not apply it.
 *
 * Selectors are written out as literals: the renderer's lint reads them from the source.
 */

import type { Score, Tween, Vars } from "../motion/score.ts";

function round(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function literal(vars: Record<string, number | string | boolean>): string {
  return `{ ${Object.entries(vars).map(([key, value]) => `${key}: ${typeof value === "number" ? round(value) : JSON.stringify(value)}`).join(", ")} }`;
}

export interface TimelineOptions {
  /** The composition id the renderer looks the timeline up by. */
  id: string;
  duration: number;
  /** Compile only tweens on these targets, for a composition that holds one layer. */
  only?: (target: string) => boolean;
}

export function compileTimeline(score: Score, { id, duration, only }: TimelineOptions): string {
  const tweens = score.tweens
    .filter((tween) => !only || only(tween.target))
    .map((tween, order) => ({ tween, order }))
    .sort((a, b) => a.tween.at - b.tween.at || a.order - b.order)
    .map(({ tween }) => tween);

  // The opening state of each target: for every property, where its earliest tween starts.
  const opening = new Map<string, Vars>();
  const timed: Tween[] = [];
  for (const tween of tweens) {
    if (tween.at < -1e-6) throw new Error(`A tween on ${tween.target} starts before the video does (${tween.at.toFixed(3)} s).`);
    const state = opening.get(tween.target) ?? {};
    opening.set(tween.target, state);
    const instantAtZero = tween.duration === 0 && tween.at <= 1e-6;
    for (const [property, value] of Object.entries(instantAtZero ? tween.to : tween.from) as [keyof Vars, number | string][]) {
      if (instantAtZero || !(property in state)) state[property] = value;
    }
    if (!instantAtZero) timed.push(tween);
  }

  const lines: string[] = [];
  for (const [target, state] of opening) lines.push(`gsap.set(${JSON.stringify(target)}, ${literal(state)});`);
  lines.push("const tl = gsap.timeline({ paused: true });");
  for (const tween of timed) {
    const target = JSON.stringify(tween.target);
    if (tween.duration === 0) lines.push(`tl.set(${target}, ${literal({ ...tween.to, immediateRender: false })}, ${round(tween.at)});`);
    else lines.push(`tl.fromTo(${target}, ${literal(tween.from)}, ${literal({ ...tween.to, duration: tween.duration, ease: tween.ease, immediateRender: false })}, ${round(tween.at)});`);
  }
  // An empty tween at the end makes the timeline as long as the video, whatever moves last.
  lines.push(`tl.to({}, { duration: 0.001 }, ${round(Math.max(0, duration - 0.001))});`);
  lines.push("window.__timelines = window.__timelines || {};");
  lines.push(`window.__timelines[${JSON.stringify(id)}] = tl;`);
  return lines.join("\n");
}
