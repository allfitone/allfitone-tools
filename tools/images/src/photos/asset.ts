/**
 * What an asset's owner asks of whoever shows it, written once beside the file.
 *
 * A logo that is not the brand's comes with its owner's rules, and two of them change how a
 * slide is laid out: the air that has to be kept around it, and whether it is a badge, a
 * seal of membership or approval that may never be larger than the logo it stands beside.
 * They are notes on the asset, not on a slide, so every post that shows it obeys them:
 *
 *   <studio>/assets/<name>.json   { "clear": 0.42, "badge": true }
 *
 * The file is optional; an asset without one asks for nothing. Pure, so the same code runs
 * in the command line, in the page and in the tests.
 */

export interface AssetNotes {
  /** The clear space kept on every side of the asset, as a fraction of its height. */
  clear: number;
  /** A badge never covers more than the brand's logo, and nothing joins the two. */
  badge: boolean;
}

export const plainAsset: AssetNotes = { clear: 0, badge: false };

export function parseAssetNotes(raw: unknown): { notes: AssetNotes | null; errors: string[] } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { notes: null, errors: ['expected an object such as { "clear": 0.4, "badge": true }'] };
  const errors = Object.keys(raw).filter((key) => key !== "clear" && key !== "badge").map((key) => `${key}: unknown field; the fields are clear and badge`);
  const clear: unknown = "clear" in raw ? raw.clear : 0;
  const badge: unknown = "badge" in raw ? raw.badge : false;
  if (typeof clear !== "number" || clear < 0 || clear > 1) errors.push("clear: expected the clear space as a fraction of the asset's height, from 0 to 1");
  if (typeof badge !== "boolean") errors.push("badge: expected true or false");
  if (errors.length > 0 || typeof clear !== "number" || typeof badge !== "boolean") return { notes: null, errors };
  return { notes: { clear, badge }, errors: [] };
}
