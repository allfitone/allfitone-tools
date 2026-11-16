/**
 * Makes the kit's live session screen act while a scene films it.
 *
 * The clock steps on every second, the live dot breathes, and the sets the screen has
 * waiting are logged at the moments the scene gives, each answered the way the app answers
 * it: the box is pressed and checked, the row takes its tint, its fields dim, the
 * scoreboard counts the set and the bar moves on. The screen names its parts and holds its
 * own figures and timing (`brand-kit/mockups/session.ts`); a scene only says when.
 *
 * A screen that is a capture has none of these parts, and nothing is written for it.
 */

import { session, sessionAfter, sessionMotion } from "@allfitone-tools/brand-kit/mockups/session.ts";

import type { SceneMotion } from "./motion.ts";

/** `logs` are the moments at which the waiting sets are logged, one after the other. */
export function playSession(context: SceneMotion, logs: number[]): void {
  const { planned, kit } = context;
  const { score } = kit;
  const { press, answer, ring, roll, bar, halo, dimmed } = sessionMotion;
  const start = planned.start;
  const end = context.until;

  // One value a second; the last one stays. A shown child would show through its hidden scene, so it leaves with it.
  const clocks = context.parts("clock");
  clocks.forEach((value, index) => {
    const from = start + index;
    if (from < end) score.window(value, from, index === clocks.length - 1 ? end : Math.min(from + 1, end));
  });

  // Whole breaths only, counted back from the end: a breath cut short would change its pace.
  for (const dot of context.parts("halo")) {
    for (let at = end - halo.duration; at >= start; at -= halo.duration) {
      score.tween(dot, at, halo.duration, { opacity: halo.opacity, scale: 1 }, { opacity: 0, scale: halo.scale }, "power4.out");
    }
  }

  const rows = context.parts("tint");
  /** The parts with this name that belong to one waiting row. */
  const ofRow = (name: string, row: number): string[] => {
    const all = context.parts(name);
    const each = rows.length === 0 ? 0 : all.length / rows.length;
    return all.slice(row * each, (row + 1) * each);
  };
  const share = (logged: number) => sessionAfter(logged).done / session.planned;

  logs.slice(0, rows.length).forEach((at, row) => {
    for (const box of ofRow("tick-off", row)) {
      score.tween(box, at - press.duration, press.duration, { scale: 1 }, { scale: press.scale }, "power2.out");
      score.tween(box, at, kit.frame * 2, { opacity: 1 }, { opacity: 0 });
    }
    for (const box of ofRow("tick-on", row)) score.tween(box, at, answer, { opacity: 0, scale: press.scale }, { opacity: 1, scale: 1 }, "back.out(2.2)");
    for (const edge of ofRow("ring", row)) score.tween(edge, at, ring.duration, { opacity: ring.opacity, scale: 1 }, { opacity: 0, scale: ring.scale }, "power2.out");
    for (const tint of ofRow("tint", row)) score.tween(tint, at, answer, { opacity: 0 }, { opacity: 1 }, "power2.out");
    for (const ground of ofRow("ground", row)) score.tween(ground, at, answer, { opacity: 1 }, { opacity: 0 }, "power2.out");
    for (const field of ofRow("dim", row)) score.tween(field, at, answer, { opacity: 1 }, { opacity: dimmed }, "power2.out");

    // The scoreboard counts it: each figure leaves upwards as the next arrives from below.
    for (const name of ["volume", "count"]) {
      const values = context.parts(name);
      const leaving = values[row];
      const arriving = values[row + 1];
      if (leaving) score.tween(leaving, at, roll.duration * 0.6, { opacity: 1, yPercent: 0 }, { opacity: 0, yPercent: -roll.travel }, "power2.in");
      if (arriving) score.tween(arriving, at + roll.duration * 0.25, roll.duration, { opacity: 0, yPercent: roll.travel }, { opacity: 1, yPercent: 0 }, "power3.out");
    }
    for (const fill of context.parts("bar")) score.tween(fill, at, bar, { scaleX: share(row) }, { scaleX: share(row + 1) }, "power4.out");

    kit.sound("log", at, { gainDb: -8 });
  });
  // With nothing logged the bar still has to stand where the session is.
  if (logs.length === 0) for (const fill of context.parts("bar")) score.set(fill, start, { scaleX: share(0) }, { scaleX: share(0) });
}
