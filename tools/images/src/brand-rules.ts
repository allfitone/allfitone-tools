/**
 * Gathers every string a post publishes and runs the brand's copy rules over them.
 *
 * The rules themselves are shared with the other tools and live in the brand kit. They do
 * not replace reading the post: nothing there can tell an invented figure, testimonial or
 * price from a real one, and those stay the author's responsibility.
 */

import { checkCopy } from "@allfitone-tools/brand-kit/copy-rules.ts";
import type { CopyEntry } from "@allfitone-tools/brand-kit/copy-rules.ts";

import type { Post, Slide } from "./post.ts";

function slideStrings(slide: Slide): string[] {
  return ["tag" in slide ? (slide.tag ?? "") : "", ...copyStrings(slide)];
}

function copyStrings(slide: Slide): string[] {
  switch (slide.template) {
    case "photo-mark":
      return [];
    // A headline is checked as one sentence, so a brand name split across lines still passes.
    case "statement":
    case "photo":
      return [slide.title.join(" "), slide.body ?? ""];
    case "partner":
    case "asset":
      return [slide.title?.join(" ") ?? ""];
    case "circled":
    case "photo-behind":
    case "photo-line":
    case "photo-poster":
      return [slide.title.join(" ")];
    case "ledger":
      return [slide.keep.label, slide.keep.value, slide.leave.label, ...slide.leave.rows.flatMap((row) => [row.label, row.value])];
    case "product":
    case "product-close":
    case "product-callout":
    case "photo-product":
      return [slide.title.join(" "), slide.body ?? "", slide.person ?? ""];
  }
}

/** Every string the post publishes, with where it lives, for error messages. */
export function publishedStrings(post: Post): CopyEntry[] {
  const strings: CopyEntry[] = [];
  post.slides.forEach((slide, index) => {
    for (const value of slideStrings(slide)) strings.push({ path: `slides[${index}]`, value });
  });
  if (typeof post.caption === "string") strings.push({ path: "caption", value: post.caption });
  else if (post.caption) {
    for (const [network, value] of Object.entries(post.caption)) strings.push({ path: `caption.${network}`, value });
  }
  if (post.alt) strings.push({ path: "alt", value: post.alt });
  return strings.filter((entry) => entry.value.length > 0);
}

export function checkBrandRules(post: Post): string[] {
  return checkCopy(publishedStrings(post));
}
