/**
 * The session the live Allfit Space screen shows, and how the app answers a logged set.
 *
 * `session.tsx` draws it and a tool that makes it act reads the same description, so the
 * figures on screen and the moments they change cannot disagree. The session ends where
 * the capture of the same screen stands (`captures/space-session.webp`): the live screen
 * is that capture's twin.
 *
 * No browser code here: a recipe is read in Node too.
 */

export const session = {
  title: "Tirón",
  /** As the app cuts it to one line. */
  muscles: "Espalda superior · Dorsal…",
  /** Working sets planned for the whole session. */
  planned: 14,
  /** Where the capture stands: sets logged, kilograms moved, seconds on the clock. */
  done: 7,
  volumeKg: 1920,
  seconds: 25 * 60 + 35,
  open: { name: "Dominadas", rest: "1 min 30 s", sets: 4, previous: "32.5 kg × 6", loadKg: 35, reps: 6, effort: 8 },
  /** The sets of the open exercise that are logged while the screen is watched, in order. */
  watched: [2, 3, 4],
  closed: [
    { name: "Remo con barra", summary: "3 de 4" },
    { name: "Remo en polea baja", summary: "0 de 3" },
    { name: "Curl de bíceps con…", summary: "0 de 3" },
  ],
} as const;

/** The scoreboard once `logged` of the watched sets are in. */
export function sessionAfter(logged: number): { done: number; volumeKg: number } {
  const missing = session.watched.length - logged;
  return { done: session.done - missing, volumeKg: session.volumeKg - missing * session.open.loadKg * session.open.reps };
}

/** The clock `early` seconds before the session reaches the capture. */
export function sessionClock(early: number): string {
  const seconds = session.seconds - early;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * What a logged set sets off, in seconds. The bar and the live dot are timed as the app
 * times them (`session-scoreboard.tsx`); the press, the ring and the rolling figures as
 * the landing's phone plays them.
 */
export const sessionMotion = {
  /** The box gives under the finger. */
  press: { duration: 0.1, scale: 0.88 },
  /** Check, tint and dimmed fields. */
  answer: 0.2,
  ring: { duration: 0.5, opacity: 0.7, scale: 1.5 },
  /** A figure leaves upwards while the next arrives from below, by a share of its height. */
  roll: { duration: 0.34, travel: 60 },
  bar: 0.42,
  /** The live dot's halo, over and over. */
  halo: { duration: 1.8, opacity: 0.55, scale: 2.6 },
  /** How far the app dims a logged set's fields. */
  dimmed: 0.5,
} as const;
