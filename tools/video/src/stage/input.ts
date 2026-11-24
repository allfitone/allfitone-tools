/**
 * What the stage is given and what it hands back.
 *
 * The stage is a page the builder opens in a headless browser. It draws every scene of a
 * plan at rest, in one format, with the real fonts and the design system's styles, so that
 * text is fitted and measured by the browser that will render it. The builder then takes the
 * finished markup and styles away as static HTML; the page itself is never rendered to video.
 */

import type { Meal } from "@allfitone-tools/brand-kit/mockups/meal.ts";

import type { Plan } from "../recipe/plan.ts";
import type { Format, Theme } from "../theme/theme.ts";

export interface StageInput {
  plan: Plan;
  format: Format;
  theme: Theme;
  /** The hardest push in on the footage, for placing the face's keep-out area. */
  maxZoom: number;
  /** The meals the scenes film, by name. A plan holds no pictures, so they travel beside it. */
  meals: Record<string, Meal>;
}

export const layerNames = ["behind", "front", "scenes", "fx"] as const;
export type LayerName = (typeof layerNames)[number];

export interface Frozen {
  /** The markup of each layer, bottom to top. */
  layers: Record<LayerName, string>;
  css: string;
  /** Selectors of every named part, by the id of the scene, overlay or caption that owns it. */
  parts: Record<string, Record<string, string[]>>;
  /**
   * For each screen whose contents must travel to show their focus inside the safe area,
   * and each list longer than the card that holds it: how far, as a percentage of the
   * contents' own height. Negative is up.
   */
  scrolls: Record<string, number>;
  /**
   * For each object of a deck that another one follows: where it goes when that one takes the
   * stage, so that it ends up behind it with one corner showing. Offsets are frame pixels.
   */
  stacks: Record<string, Behind>;
}

/** A place behind the next object: an offset from where the piece rests, and a scale. */
export interface Behind {
  x: number;
  y: number;
  scale: number;
}

export interface StageReport {
  ready: boolean;
  error?: string;
  frozen?: Frozen;
}

declare global {
  interface Window {
    __stageInput?: StageInput;
    __stage?: StageReport;
  }
}
