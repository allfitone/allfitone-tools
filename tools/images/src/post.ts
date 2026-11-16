/**
 * The shape of a post: what an author writes in `posts/<slug>/post.json`.
 *
 * A post is a sequence of slides. One slide is a single image; several are a carousel.
 * Every slide names its template and its tone, so a carousel can change ground from one
 * slide to the next. The engine composes; it never writes or translates copy.
 */

import type { Lang, Tone } from "@allfitone-tools/brand-kit/brand.ts";
import type { MockupKind } from "@allfitone-tools/brand-kit/mockups/data.ts";

import type { FormatId, Network } from "./formats.ts";

// The language, the tones and the mockups are the shared kit's; a post only refers to them.
export { langs, tones } from "@allfitone-tools/brand-kit/brand.ts";
export type { Lang, Tone } from "@allfitone-tools/brand-kit/brand.ts";
export { mockupKinds } from "@allfitone-tools/brand-kit/mockups/data.ts";
export type { MockupKind } from "@allfitone-tools/brand-kit/mockups/data.ts";

/** A headline is written line by line: the author owns every break. */
export type Lines = string[];

/** What any slide may carry: a short label over its copy saying what kind of piece it is. */
interface Tagged {
  tag?: string;
}

export interface StatementSlide extends Tagged {
  template: "statement";
  tone: Tone;
  title: Lines;
  body?: string;
}

/**
 * A phrase alone, stacked large on a worn ground, with one of its lines circled by hand.
 * It carries no tag and no body: the ring is its one emphasis.
 */
/**
 * How a circled phrase speaks: `plain`, in the body face and the author's case; `loud`, in the
 * headline face, in capitals, leaning; or `spray`, loud and painted on a wall with a spray can.
 */
export type CircledVoice = "plain" | "loud" | "spray";
export const circledVoices: readonly CircledVoice[] = ["plain", "loud", "spray"];

export interface CircledSlide {
  template: "circled";
  title: Lines;
  /** `plain` when left out. */
  voice?: CircledVoice;
  /** The wall a `spray` phrase is painted on: a photograph of the library, taken straight on. */
  wall?: string;
  /** The line the hand circles, written as it is in `title`. */
  circle: string;
  /** Signs the piece at its top. Unsigned when left out, as a poster on a wall is. */
  brand?: PosterBrand;
}

export interface LedgerSlide extends Tagged {
  template: "ledger";
  tone: Tone;
  /** The one large value and what it answers. */
  keep: { label: string; value: string };
  /** The record set against it, row by row. */
  leave: { label: string; rows: { label: string; value: string }[] };
}

/**
 * The product with the one piece of its screen that matters pulled out of it and drawn larger.
 * The headline can set one line giant; the tag sits beside the sign-off.
 */
export interface ProductCalloutSlide extends Tagged {
  template: "product-callout";
  tone: Tone;
  title: Lines;
  /** The line set giant across the width, written as it is in `title`. All lines are one size when left out. */
  giant?: string;
  body?: string;
  mockup: MockupKind;
  /** First name shown inside the mockup. Defaults to the mockup's own. */
  person?: string;
}

export interface ProductSlide extends Tagged {
  template: "product";
  tone: Tone;
  title: Lines;
  body?: string;
  mockup: MockupKind;
  /** First name shown inside the mockup. Defaults to the mockup's own. */
  person?: string;
}

/**
 * How a photograph is brought to the brand. `natural` leaves it as it came; `ink` keeps its
 * colour and gives the shadows the brand's ink; `mono` sets it in ink and chalk; `signal`
 * sets it in ink and the cyan signal.
 */
export type Grade = "natural" | "ink" | "mono" | "signal";
export const grades: readonly Grade[] = ["natural", "ink", "mono", "signal"];

export interface PhotoSlide extends Tagged {
  template: "photo";
  /** A photograph of the studio folder, by its file name without the extension. */
  photo: string;
  grade: Grade;
  title: Lines;
  body?: string;
}

/** A photograph with the headline set behind its subject. The photograph needs a matte. */
export interface PhotoBehindSlide extends Tagged {
  template: "photo-behind";
  photo: string;
  grade: Grade;
  title: Lines;
}

/** A photograph's subject above, and the product shown working on the brand's ink below it. */
export interface PhotoProductSlide extends Tagged {
  template: "photo-product";
  photo: string;
  grade: Grade;
  title: Lines;
  body?: string;
  mockup: MockupKind;
  /** First name shown inside the mockup. Defaults to the mockup's own. */
  person?: string;
}

/** The product seen from close: larger than the canvas, cut by its edges, dissolving into the ground the copy stands on. */
export interface ProductCloseSlide extends Tagged {
  template: "product-close";
  tone: Tone;
  title: Lines;
  body?: string;
  mockup: MockupKind;
  /** First name shown inside the mockup. Defaults to the mockup's own. */
  person?: string;
}

/**
 * A photograph and the brand's mark, and nothing else. `behind` stands the mark, large, in
 * the middle of the canvas, behind the people and over everything else, what they hold
 * included (the photograph needs its people matte); `over` stands it the same way in front
 * of everything, people too; `sign` sets it small on the side the subject leaves free.
 */
export type MarkPlace = "behind" | "over" | "sign";
export const markPlaces: readonly MarkPlace[] = ["behind", "over", "sign"];

/**
 * How a photograph meets the canvas. `fill` covers it and crops what does not fit; `whole`
 * shows all of it and draws its outermost line out past the edges the canvas outruns;
 * `width` keeps its sides at the canvas's, cropping or drawing out only above and below.
 */
export type PhotoFit = "fill" | "whole" | "width";
export const photoFits: readonly PhotoFit[] = ["fill", "whole", "width"];

/** A place on a photograph, as fractions of its width and height from the top left. */
export interface PhotoPoint {
  x: number;
  y: number;
}

export interface PhotoMarkSlide {
  template: "photo-mark";
  photo: string;
  grade: Grade;
  mark: MarkPlace;
  /**
   * For a mark behind: where on the photograph its lower tip comes to rest, in place of the
   * middle of the canvas. The mark then stands from the top of the safe area down to that
   * point, unless `height` says how tall.
   */
  tip?: PhotoPoint;
  /** For a mark behind: its height as a fraction of the photograph's, so it is the same beside the subject in every format. */
  height?: number;
  /** `fill` when left out. */
  frame?: PhotoFit;
}

/**
 * A photograph, one short line said quietly in its open air, and the mark under the line.
 * The photograph does the talking, so the line is small and nothing else is written: no
 * tag, no lockup. `at` is where the middle of the line and the mark goes.
 */
export interface PhotoLineSlide {
  template: "photo-line";
  photo: string;
  grade: Grade;
  title: Lines;
  at: PhotoPoint;
  /** `fill` when left out. */
  frame?: PhotoFit;
}

/**
 * A photograph as a poster: the mark small at the top, one phrase large across the subject,
 * and film grain over all of it, type included. The phrase is set in the poster face with
 * its edges let go soft, the way ink spreads on paper, so it belongs to the photograph
 * instead of lying on it.
 */
/** The way a poster's photograph is swept: `across`, as a camera follows a runner, or `down`, as a body drops under a bar. */
export type Sweep = "across" | "down";
export const sweeps: readonly Sweep[] = ["across", "down"];

/** What signs a poster at its top: the `mark` alone, or the `lockup`, the mark with the brand's name beside it. */
export type PosterBrand = "mark" | "lockup";
export const posterBrands: readonly PosterBrand[] = ["mark", "lockup"];

export interface PhotoPosterSlide {
  template: "photo-poster";
  photo: string;
  grade: Grade;
  title: Lines;
  /** `mark` when left out. */
  brand?: PosterBrand;
  /** How far the photograph is swept, as a shot taken in motion is, from 0 (still) to 1. Still when left out. */
  speed?: number;
  /** `across` when left out. */
  sweep?: Sweep;
  /** How much grain lies over the poster, from 0 (none) to 1. 0.5 when left out. */
  grain?: number;
  /** `fill` when left out. */
  frame?: PhotoFit;
}

/**
 * The brand beside another company: the lockup and that company's logo in one row, and
 * nothing else unless a line is written to go under them. The logo is an asset of the studio
 * folder, shown as its owner drew it. Never on the signal ground, where the lockup's cyan
 * would vanish.
 *
 * `white` is not one of the brand's tones. It is the ground most companies draw their logo
 * for, so the two asset templates take it and no other template does.
 */
export type AssetGround = "white";
export type PartnerJoint = "cross" | "rule" | "none";
export const partnerJoints: readonly PartnerJoint[] = ["cross", "rule", "none"];
export type PartnerLayout = "row" | "stack";
export const partnerLayouts: readonly PartnerLayout[] = ["row", "stack"];

export interface PartnerSlide extends Tagged {
  template: "partner";
  tone: Exclude<Tone, "signal"> | AssetGround;
  /** An asset of the studio folder, by its file name without the extension. */
  asset: string;
  /** The two marks say it alone when this is left out. */
  title?: Lines;
  /** `row` sets the two side by side, the brand first; `stack`, the brand over the asset. `row` when left out. */
  layout?: PartnerLayout;
  /** The pair's size against the largest that fits, from 0.5 to 1, for more air around it. */
  size?: number;
  /** What stands between the two. Left out, two logos get a cross and a badge gets nothing. */
  joint?: PartnerJoint;
  /** The lockup's size against the one the engine gives it, from 0.4 to 1, for an asset the lockup outweighs. */
  lockup?: number;
}

/**
 * Another company's logo alone on the brand's ground: a badge the brand has earned, shown
 * as what it is. The brand's own mark is not on the slide, so the account that posts it and
 * the caption are what say whose it is.
 */
export interface AssetSlide extends Tagged {
  template: "asset";
  tone: Tone | AssetGround;
  /** An asset of the studio folder, by its file name without the extension. */
  asset: string;
  title?: Lines;
}

export type Slide = ProductCalloutSlide | CircledSlide | AssetSlide | PartnerSlide | PhotoLineSlide | PhotoPosterSlide | PhotoMarkSlide | StatementSlide | LedgerSlide | ProductSlide | ProductCloseSlide | PhotoSlide | PhotoBehindSlide | PhotoProductSlide;
export type TemplateId = Slide["template"];
export const templateIds: readonly TemplateId[] = ["statement", "circled", "ledger", "product", "product-close", "product-callout", "photo", "photo-behind", "photo-product", "photo-mark", "photo-line", "photo-poster", "partner", "asset"];

export interface Post {
  slug: string;
  lang: Lang;
  targets: FormatId[];
  slides: Slide[];
  /** One caption for every network, or one per network. */
  caption?: string | Partial<Record<Network, string>>;
  /** Alternative text for the images, written to `alt.txt`. */
  alt?: string;
}
