/**
 * The brand marks and the vocabulary every tool composes with.
 *
 * Tools take the marks from here and never from the design system directly, so the design
 * system version is pinned in one `package.json`. Nothing is redrawn: these are re-exports.
 */

export { BrandLockup, BrandLogo, ProductWordmark, brandColors, brandDimensions, brandGeometry } from "@allfitone/react/brand";
export { FoundationIcon } from "@allfitone/react/icons";
export { cn } from "@allfitone/react/lib/utils";

/** Copy is written in one language per piece. It sets `lang` and the mockups' own text. */
export type Lang = "es" | "en";
export const langs: readonly Lang[] = ["es", "en"];

/** The ground a canvas sits on: brand ink, brand chalk, or the cyan signal. */
export type Tone = "void" | "chalk" | "signal";
export const tones: readonly Tone[] = ["void", "chalk", "signal"];
