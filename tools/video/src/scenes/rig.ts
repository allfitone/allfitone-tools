/**
 * How large the filmed phone stands, for the stage that lays it out and the motion that
 * films it. Both measure from here: a lens that took the phone for another size would
 * frame a different part of it than the stage drew.
 */

import type { Format } from "../theme/theme.ts";

/** The phone's shape, as the kit's frame draws it. */
const phoneAspect = 1206 / 2622;

/** The phone's width when it stands whole inside the frame's safe height. */
export function standingWidth(format: Format): number {
  return (format.height - format.safe.top - format.safe.bottom) * phoneAspect;
}
