/**
 * Writes the score of a whole video: when each scene is on screen, how it arrives, what
 * moves inside it, and everything that happens on the footage.
 *
 * This is the one place that knows the order of things. Scenes and overlays only describe
 * themselves; here they are given their window on the clock and their way in.
 */

import { MotionKit } from "../motion/kit.ts";
import { Score } from "../motion/score.ts";
import { beatAt, beatTime } from "../recipe/clock.ts";
import type { Plan, PlannedScene } from "../recipe/plan.ts";
import { captionMotion, overlayMotion, sceneMotions } from "../scenes/motion.ts";
import type { Frozen } from "../stage/input.ts";
import type { Format, Theme } from "../theme/theme.ts";

function follows(previous: PlannedScene, next: PlannedScene): boolean {
  return Math.abs(previous.end - next.start) < 1e-6;
}

function enter(planned: PlannedScene, previous: PlannedScene | undefined, kit: MotionKit): void {
  const root = `#${planned.id}`;
  const effect = `#fx-${planned.id}`;
  switch (planned.enter) {
    case "cut":
      break;
    case "flash":
      kit.flash(effect, planned.start);
      break;
    case "wipe":
      kit.wipe(effect, planned.start);
      break;
    case "whip": {
      // A whip pan: the two scenes travel as one strip, this one pushing the last out of frame.
      const { blur, duration, ease } = kit.theme.motion.whip;
      if (previous && follows(previous, planned)) {
        kit.score.tween(`#${previous.id}`, planned.start, duration, { yPercent: 0, filter: "blur(0px)" }, { yPercent: -100, filter: `blur(${blur}px)` }, ease);
      }
      kit.score.tween(root, planned.start, duration, { yPercent: 100, filter: `blur(${blur}px)` }, { yPercent: 0, filter: "blur(0px)" }, ease);
      kit.sound("whip", planned.start);
      break;
    }
  }
}

export function writeScore(plan: Plan, theme: Theme, format: Format, { parts, scrolls, stacks }: Pick<Frozen, "parts" | "scrolls" | "stacks">): Score {
  const score = new Score();
  const kit = new MotionKit(score, theme);
  const partsOf = (id: string, name: string) => parts[id]?.[name] ?? [];

  plan.scenes.forEach((planned, index) => {
    const sceneKit = kit.muteWhen(planned.scene.mute === true);
    const last = index === plan.scenes.length - 1 && planned.end >= plan.duration - 1e-6;
    // A scene pushed out by a whip stays on screen while it travels.
    const next = plan.scenes[index + 1];
    const pushed = next?.enter === "whip" && follows(planned, next) ? theme.motion.whip.duration : 0;
    const until = planned.end + pushed;
    score.window(`#${planned.id}`, planned.start, last ? null : until);
    enter(planned, plan.scenes[index - 1], sceneKit);
    sceneMotions[planned.scene.type]({
      planned,
      kit: sceneKit,
      format,
      lang: plan.lang,
      beat: (at) => (plan.grid.source === "none" ? at : beatTime(plan.grid, Math.round(beatAt(plan.grid, at)))),
      parts: (name, item) => partsOf(item === undefined ? planned.id : `${planned.id}-i${item}`, name),
      scrolls,
      stacks,
      body: `#${planned.id}-body`,
      until,
    });
  });

  for (const overlay of plan.overlays) overlayMotion(overlay, { kit, parts: partsOf });
  for (const caption of plan.captions) captionMotion(caption, { kit, parts: partsOf });

  // With nothing settled to show (footage alone), the middle of the video is still a frame worth checking.
  if (score.keys.length === 0) score.key(plan.duration / 2);
  return score;
}

/** Moments in order, a frame apart at least and inside the video. */
function onFrames(moments: number[], plan: Plan): number[] {
  const frame = 1 / plan.fps;
  const frames = [...new Set(moments.map((moment) => Math.round(Math.min(Math.max(moment, 0), plan.duration - frame) * plan.fps) / plan.fps))];
  return frames.sort((a, b) => a - b);
}

/** The settled moments: the audit measures each of them, and the first is the cover. */
export function keyMoments(score: Score, plan: Plan): number[] {
  return onFrames(score.keys, plan);
}

/** Every frame `snapshot` saves: the settled moments, and the samples of what never settles. */
export function shownMoments(score: Score, plan: Plan): number[] {
  return onFrames([...score.keys, ...score.samples], plan);
}
