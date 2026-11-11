/**
 * The product objects a slide can show: one entry each, saying what shape it has and how
 * it is drawn.
 *
 * Templates never name a mockup. They ask for its shape (a phone stands tall and can run off
 * the canvas, a panel lies wide, a card can stand or lie) and lay out from that. The mockups
 * are expected to change: a new one is one entry here, a redrawn one changes nothing here,
 * and a retired one is an entry the compiler asks to remove, while `check` names the posts
 * that still use it.
 */

import type { ReactNode } from "react";

import { mockupCopy } from "@allfitone-tools/brand-kit/mockups/data.ts";
import type { MockupCopy } from "@allfitone-tools/brand-kit/mockups/data.ts";
import { FitnessIdCard, SpaceSessionMockup, StudioReviewMockup } from "@allfitone-tools/brand-kit/mockups/mockups.tsx";

import type { Lang, MockupKind } from "../post.ts";

export type Shape = "phone" | "panel" | "card";

interface Drawing {
  copy: MockupCopy;
  /** The first name the slide gives, or the mockup's own. */
  person: string;
  /** Asked of an object that has a wide form: lie down under a headline instead of standing beside it. */
  wide: boolean;
}

const mockups: Record<MockupKind, { shape: Shape; draw: (drawing: Drawing) => ReactNode }> = {
  "space-session": { shape: "phone", draw: ({ copy }) => <SpaceSessionMockup copy={copy} /> },
  "studio-review": { shape: "panel", draw: ({ copy, person }) => <StudioReviewMockup copy={copy} person={person} /> },
  "fitness-id": { shape: "card", draw: ({ copy, wide }) => <FitnessIdCard copy={copy} columns={wide ? 2 : 1} /> },
};

export function shapeOf(kind: MockupKind): Shape {
  return mockups[kind].shape;
}

/** A phone is shown leaning; the flat objects are not. */
export function leanOf(kind: MockupKind): number {
  return mockups[kind].shape === "phone" ? 2 : 0;
}

export function Mockup({ kind, person, lang, wide }: { kind: MockupKind; person?: string; lang: Lang; wide: boolean }) {
  const copy = mockupCopy[lang];
  return mockups[kind].draw({ copy, person: person ?? copy.person, wide });
}
