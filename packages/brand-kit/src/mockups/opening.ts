/**
 * The opening screen of Allfit Space: how its mark fills, and when what follows it comes.
 *
 * The design system ships this entrance for React Native alone (`BrandEntrance` in
 * `@allfitone/react-native`, which this repository does not install), so `opening.tsx`
 * draws it for a page from the same description: the mark's own geometry, taken from the
 * design system, and the liquid's, which is that component's. The seconds are the app's
 * (`apps/space/app/index.tsx` in the `allfitone` repository), where the mark is full a
 * second and a half after launch; a tool that films the screen gives the rise its own
 * length and keeps what follows it.
 *
 * No browser code here: a recipe is read in Node too.
 */

/** The mark's box on the screen, in the app's points. */
export const openingMark = { width: 64, height: 182 } as const;

/**
 * The liquid, in the units the mark is drawn in: how deep a crest's sheet is, and how many
 * widths of the mark it spans, so that drifting by one it never shows an end.
 */
export const openingLiquid = { depth: 90, periods: 5 } as const;

/**
 * The two crests that cross on the surface, the far one first: how high each stands, how
 * much of it shows, the seconds it takes to drift one width of the mark, and which way.
 * One crest alone reads as a shape sliding, and a level edge as a progress bar.
 */
export const openingCrests = [
  { amplitude: 46, opacity: 0.45, seconds: 1.7, way: 1 },
  { amplitude: 30, opacity: 1, seconds: 1.1, way: -1 },
] as const;

/** What follows the fill, in the app's seconds. */
export const openingMotion = {
  /** The product's name starts up just before the mark is full, from a share of its own height under its place (the app's 12 points). */
  name: { lead: 0.15, duration: 0.7, travel: 33 },
  /** The brand's line comes once the name is in. */
  powered: { wait: 0.55, duration: 0.65 },
} as const;

/**
 * A crest's sheet over a mark `width` wide: a wave one width long, repeated, with the
 * liquid's depth under it. It starts two widths to the left of the mark, so there is
 * always sheet beyond both of its edges.
 */
export function crestPath(amplitude: number, width: number): string {
  const start = -width * 2;
  const end = start + width * openingLiquid.periods;
  const wave = ` q ${width / 4} ${-amplitude} ${width / 2} 0 t ${width / 2} 0`.repeat(openingLiquid.periods);
  return `M ${start} ${amplitude}${wave} L ${end} ${openingLiquid.depth} L ${start} ${openingLiquid.depth} Z`;
}
