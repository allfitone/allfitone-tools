/**
 * The screens the Allfit Space phone can show, and what each is there to show.
 *
 * A screen is a real capture of the app (`captures.ts` holds the pictures). A capture cannot
 * be taken apart, so the one thing each screen is there to show is given as a box in the
 * capture's own pixels. A new capture needs its box measured again.
 *
 * Nothing here loads a picture, so the code that plans a piece can read it without a browser.
 */

import type { MockupKind } from "./data.ts";

/** Every capture's size in px: an iPhone 17 Pro screen, as the Space landing stores it. */
export const captureSize = { width: 720, height: 1566 } as const;

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type SpaceScreen = "session" | "today" | "history" | "food";

export const screenFocus: Record<SpaceScreen, Box> = {
  // A logged set under its column heads: last time's weight beside this time's.
  session: { left: 59, top: 578, width: 602, height: 152 },
  // The week so far: time training, sets and weight lifted.
  today: { left: 40, top: 1088, width: 640, height: 180 },
  // The latest session in the history, with its new records.
  history: { left: 43, top: 970, width: 634, height: 158 },
  // The day's energy against its target.
  food: { left: 36, top: 388, width: 648, height: 282 },
};

/** The screen each phone mockup shows. */
export const phoneScreens = {
  "space-session": "session",
  "space-today": "today",
  "space-history": "history",
  "space-food": "food",
} as const satisfies Partial<Record<MockupKind, SpaceScreen>>;

/** The mockups that are a phone. */
export type PhoneKind = keyof typeof phoneScreens;
export const phoneKinds = Object.keys(phoneScreens) as PhoneKind[];
