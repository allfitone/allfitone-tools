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

export interface LedgerSlide extends Tagged {
  template: "ledger";
  tone: Tone;
  /** The one large value and what it answers. */
  keep: { label: string; value: string };
  /** The record set against it, row by row. */
  leave: { label: string; rows: { label: string; value: string }[] };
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

export type Slide = StatementSlide | LedgerSlide | ProductSlide | ProductCloseSlide | PhotoSlide | PhotoBehindSlide | PhotoProductSlide;
export type TemplateId = Slide["template"];
export const templateIds: readonly TemplateId[] = ["statement", "ledger", "product", "product-close", "photo", "photo-behind", "photo-product"];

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
