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
  open: { name: "Dominadas", rest: "1 min 30 s", restSeconds: 90, sets: 4, previous: "32.5 kg × 6", loadKg: 35, reps: 6, effort: 8 },
  /** The sets of the open exercise that are logged while the screen is watched, in order. */
  watched: [3, 4],
  closed: [
    { name: "Remo con barra", summary: "3 de 4" },
    { name: "Remo en polea baja", summary: "0 de 3" },
    { name: "Curl de bíceps con…", summary: "0 de 3" },
  ],
  /** One of the app's own lines for the middle of a rest (`rest-lines.ts`). */
  phrase: "Cada serie cuenta. Esta también.",
} as const;

/** The scoreboard once `logged` of the watched sets are in. */
export function sessionAfter(logged: number): { done: number; volumeKg: number } {
  const missing = session.watched.length - logged;
  return { done: session.done - missing, volumeKg: session.volumeKg - missing * session.open.loadKg * session.open.reps };
}

/** What the rest says comes next once `logged` of the watched sets are in: the open exercise, or the one after it once that is whole. */
export function sessionNext(logged: number): string {
  const whole = session.watched[logged - 1] === session.open.sets;
  return whole ? (session.closed[0]?.name ?? "") : session.open.name;
}

/** A time as the app's clocks write it: «25:35», «1:30». */
export function clockLabel(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * A clock that runs is drawn digit by digit: each place a stack of the digits it can show,
 * so a tool can show any time on it. The session's has four places («25:35»), a rest's
 * three («1:30»).
 */
export const clockPlaces = { session: 4, rest: 3 } as const;

/** How many digits the place `fromLast` places before a clock's last can show: tens of seconds stop at five. */
export const placeDigits = (fromLast: number): number => (fromLast === 1 ? 6 : 10);

/** The part of a clock of `places` places that shows in each one at `seconds`, counted along its parts in document order. */
export function clockParts(seconds: number, places: number): number[] {
  const whole = Math.max(0, Math.floor(seconds));
  const digits = [whole % 10, Math.floor(whole / 10) % 6, Math.floor(whole / 60) % 10, Math.floor(whole / 600) % 10];
  const shown: number[] = [];
  let before = 0;
  for (let fromLast = places - 1; fromLast >= 0; fromLast -= 1) {
    shown.push(before + (digits[fromLast] ?? 0));
    before += placeDigits(fromLast);
  }
  return shown;
}

/**
 * Where the screen has what a film of it looks at, as shares of its height, and of its
 * width for `across`: the middle of what it holds while a set is logged (`shown`), the rest
 * bar with the foot of the list over it (`rest`), its ring on the left, and the tally,
 * which is the scoreboard and the sets of the open exercise under it: its middle, and how
 * much of the screen it takes with some room round it (`span`).
 */
export const sessionAim = { shown: 0.52, rest: 0.81, across: 0.3, tally: 0.39, span: 0.56 } as const;

/**
 * The rest a logged set starts, as the app's bar tells it (`rest-bar.tsx`, `rest-lines.ts`):
 * what comes next for the first seconds and the last, a phrase in between unless the rest
 * is shorter than `shortest`, a beat on each of the final seconds, and a goodbye that stays
 * a moment once it is over.
 */
export const sessionRest = { opening: 3, closing: 10, shortest: 20, final: 5, over: 2.4 } as const;

/**
 * What a logged set sets off, in seconds. The bar, the live dot and the rest bar are timed
 * as the app times them (`session-scoreboard.tsx`, `rest-bar.tsx`); the press, the ring
 * round the box and the rolling figures as the landing's phone plays them.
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
  /** The rest bar comes up from below, by a share of its height, and leaves the way it came. */
  rest: { enter: 0.26, exit: 0.18, travel: 23, ease: "power4.out" },
  /** One of a rest's final seconds: the number swells and settles. */
  beat: { up: 0.12, down: 0.26, scale: 1.18 },
  /** A line of the rest bar rises away as the next comes up from below, a moment behind, each by a share of its height. */
  swap: { out: 0.24, away: -110, wait: 0.06, in: 0.42, from: 45, ease: "power4.out" },
} as const;
