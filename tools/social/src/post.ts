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

export interface StatementSlide {
  template: "statement";
  tone: Tone;
  title: Lines;
  body?: string;
}

export interface LedgerSlide {
  template: "ledger";
  tone: Tone;
  /** The one large value and what it answers. */
  keep: { label: string; value: string };
  /** The record set against it, row by row. */
  leave: { label: string; rows: { label: string; value: string }[] };
}

export interface ProductSlide {
  template: "product";
  tone: Tone;
  title: Lines;
  body?: string;
  mockup: MockupKind;
  /** First name shown inside the mockup. Defaults to the mockup's own. */
  person?: string;
}

export type Slide = StatementSlide | LedgerSlide | ProductSlide;
export type TemplateId = Slide["template"];
export const templateIds: readonly TemplateId[] = ["statement", "ledger", "product"];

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
