/**
 * How large the filmed phone stands, for the stage that lays it out and the motion that
 * films it. Both measure from here: a lens that took the phone for another size would
 * frame a different part of it than the stage drew.
 */

import type { MacroSubject } from "../recipe/types.ts";
import type { Format, Theme } from "../theme/theme.ts";

/** The phone's shape, as the kit's frame draws it. */
const phoneAspect = 1206 / 2622;

/** How tall the phone is at a width. */
export const phoneHeight = (width: number): number => width / phoneAspect;

/** The phone's width when it stands whole inside the frame's safe height. */
export function standingWidth(format: Format): number {
  return (format.height - format.safe.top - format.safe.bottom) * phoneAspect;
}

/**
 * Where a macro's lens stands for a moment: how wide the phone is in the frame, in frame
 * widths and at most `tall` frame heights; the point of the screen at the middle of the
 * safe area, as shares of the screen; and how the phone is turned before the lens.
 */
export type Framing = Theme["motion"]["macro"]["set"]["shot"]["from"];

/** One shot of a macro, with the share of the scene it starts at. One that does not start on a cut carries on the move before it. */
export type MacroShot = Theme["motion"]["macro"]["set"]["shot"] & { at: number; cut: boolean };

/** The shots a macro takes of its subject, in order. */
export function macroShots(theme: Theme, subject: MacroSubject): MacroShot[] {
  const { set, meal, progress, opening } = theme.motion.macro;
  if (subject === "meal") return [{ ...meal.first, at: 0, cut: true }, { ...meal.second, at: meal.cut, cut: true }];
  // The lens follows the line while it is drawn, and then closes in on where it stopped.
  if (subject === "progress") return [{ ...progress.follow, at: 0, cut: true }, { ...progress.hold, at: progress.drawn, cut: false }];
  // The lens follows the liquid up the mark from close, and backs away as it fills to show the mark whole.
  if (subject === "opening") return [{ ...opening.follow, at: 0, cut: true }, { ...opening.reveal, at: opening.filled, cut: false }];
  return [{ ...set.shot, at: 0, cut: true }];
}

/** The phone's width in the frame at a framing, in px. A squat frame brings it less close, so it sees as far down the screen as a tall one. */
export const framedWidth = (format: Format, framing: Framing): number => Math.min(framing.width * format.width, framing.tall * format.height);

/** The width a macro's rig is laid out at: the widest any shot brings the phone, so none enlarges its pixels. */
export function macroLayout(format: Format, shots: readonly MacroShot[]): number {
  return Math.ceil(Math.max(...shots.flatMap((shot) => [framedWidth(format, shot.from), framedWidth(format, shot.to)])));
}
