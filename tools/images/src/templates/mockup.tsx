/**
 * The product objects a slide can show: one entry each, saying how it is drawn. Its shape
 * is the brand kit's to say (`mockupShapes`).
 *
 * Templates never name a mockup. They ask for its shape (a phone stands tall and can run off
 * the canvas, a panel lies wide, a card can stand or lie) and lay out from that. The mockups
 * are expected to change: a new one is one entry here, a redrawn one changes nothing here,
 * and a retired one is an entry the compiler asks to remove, while `check` names the posts
 * that still use it.
 */

import type { ReactNode } from "react";

import { mockupCopy, mockupShapes } from "@allfitone-tools/brand-kit/mockups/data.ts";
import type { MockupCopy, MockupShape } from "@allfitone-tools/brand-kit/mockups/data.ts";
import { FitnessIdCard, SpacePhone, StudioReviewMockup } from "@allfitone-tools/brand-kit/mockups/mockups.tsx";
import { phoneScreens } from "@allfitone-tools/brand-kit/mockups/screens.ts";

import type { Lang, MockupKind } from "../post.ts";

export type Shape = MockupShape;

interface Drawing {
  copy: MockupCopy;
  /** The first name the slide gives, or the mockup's own. A capture of the app keeps the app's. */
  person: string;
  /** Asked of an object that has a wide form: lie down under a headline instead of standing beside it. */
  wide: boolean;
  /** Asked by a template that works on the object's focus: the audit watches that piece. */
  audit: boolean;
}

const mockups: Record<MockupKind, (drawing: Drawing) => ReactNode> = {
  "space-session": ({ audit }) => <SpacePhone screen={phoneScreens["space-session"]} audit={audit} />,
  "space-today": ({ audit }) => <SpacePhone screen={phoneScreens["space-today"]} audit={audit} />,
  "space-history": ({ audit }) => <SpacePhone screen={phoneScreens["space-history"]} audit={audit} />,
  "space-food": ({ audit }) => <SpacePhone screen={phoneScreens["space-food"]} audit={audit} />,
  "studio-review": ({ copy, person }) => <StudioReviewMockup copy={copy} person={person} />,
  "fitness-id": ({ copy, wide }) => <FitnessIdCard copy={copy} columns={wide ? 2 : 1} />,
};

export function shapeOf(kind: MockupKind): Shape {
  return mockupShapes[kind];
}

/** A phone is shown leaning; the flat objects are not. */
export function leanOf(kind: MockupKind): number {
  return mockupShapes[kind] === "phone" ? 2 : 0;
}

export function Mockup({ kind, person, lang, wide, audit = false }: { kind: MockupKind; person?: string; lang: Lang; wide: boolean; audit?: boolean }) {
  const copy = mockupCopy[lang];
  return mockups[kind]({ copy, person: person ?? copy.person, wide, audit });
}
