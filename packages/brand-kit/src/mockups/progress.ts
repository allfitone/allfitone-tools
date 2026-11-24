/**
 * The week the live «Progreso» screen of Allfit Space shows, and how its volume line is
 * drawn.
 *
 * `progress.tsx` draws it and a tool that makes it act reads the same description, so the
 * figure on screen is always the height of the line under it. The totals are the sample
 * the app itself shows behind its Pro offer (`apps/space/app/progress/index.tsx` in the
 * `allfitone` repository): 12.480 kg in four sessions against 10.600 kg in three. The
 * days they fall on are this file's: the week ends on a session, so the line is still
 * climbing when it stops and passes the week before on its last day.
 *
 * No browser code here: a recipe is read in Node too.
 */

export const progress = {
  /** The week and the one it is read against, as the app labels them. */
  period: "9 – 15 nov",
  against: "2 – 8 nov",
  /** Kilograms lifted on each day, Monday first: this week, and the one before. */
  days: [2880, 2460, 0, 0, 3120, 0, 4020],
  before: [3200, 0, 3700, 0, 3700, 0, 0],
  sessions: 4,
  planned: 4,
  minutes: 220,
  minutesBefore: 165,
  sets: 40,
  setsBefore: 30,
} as const;

/** The days under the chart, as the app letters them. */
export const weekdays = ["L", "M", "X", "J", "V", "S", "D"] as const;

/** The chart's box, in the app's points. */
export const progressChart = { width: 320, height: 104 } as const;

/** How the drawn line acts, each length a share of what it moves. */
export const progressMotion = {
  /** Straight pieces a day's stretch of the line is drawn in, so the pace bends between days too. */
  pieces: 6,
  /** Times the count is read off the line while it is drawn, evenly, so it ticks at one rate and slows as the line does. */
  count: 64,
  /** What the week changed by comes up once the count lands, by a share of its height. */
  change: { wait: 0.16, duration: 0.5, travel: 70 },
  /** The ring the last point gives off, each time it beats. */
  pulse: { duration: 0.75, opacity: 0.6, scale: 3.4 },
} as const;

/** The volume added up day by day, as the app's line reads it. */
export function cumulative(days: readonly number[]): number[] {
  let running = 0;
  return days.map((day) => (running += day));
}

/** «12.480»: kilograms with a thousands dot, as the app writes them. */
export function kilos(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** What the week changed by against the one before, in whole per cent, as the app's line under the figure says it. */
export function progressChange(): number {
  const now = cumulative(progress.days).at(-1) ?? 0;
  const before = cumulative(progress.before).at(-1) ?? 0;
  return Math.round(((now - before) / before) * 100);
}

export interface ChartPoint {
  x: number;
  y: number;
}

/** The two lines in the chart's points, a point a day, placed as the app places them: the tallest value near the top, nothing at the foot. */
export function progressLines(): { now: ChartPoint[]; before: ChartPoint[] } {
  const now = cumulative(progress.days);
  const before = cumulative(progress.before);
  const top = Math.max(1, ...now, ...before);
  const step = progressChart.width / (now.length - 1);
  const place = (value: number, index: number): ChartPoint => ({ x: index * step, y: progressChart.height - (value / top) * (progressChart.height - 10) - 2 });
  return { now: now.map(place), before: before.map(place) };
}

/** The head of the line when a share of its width is drawn: where it stands in the chart, in its points, and the kilograms it has reached. */
export function progressHead(share: number): ChartPoint & { kilos: number } {
  const { now } = progressLines();
  const totals = cumulative(progress.days);
  const last = now.length - 1;
  const along = Math.min(1, Math.max(0, share)) * last;
  const day = Math.min(last - 1, Math.floor(along));
  const part = along - day;
  const from = now[day] ?? { x: 0, y: 0 };
  const to = now[day + 1] ?? from;
  const lifted = totals[day] ?? 0;
  return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part, kilos: lifted + ((totals[day + 1] ?? lifted) - lifted) * part };
}

/**
 * The figures the count shows on its way up, each with the share of the line drawn when
 * it is first read. While the line runs level the figure waits, and the week's total is
 * only read once the line is whole, however near a rounding brings the value before it.
 */
export function progressFigures(): { share: number; kilos: number }[] {
  const total = cumulative(progress.days).at(-1) ?? 0;
  const figures: { share: number; kilos: number }[] = [];
  for (let step = 0; step <= progressMotion.count; step += 1) {
    const whole = step === progressMotion.count;
    const share = whole ? 1 : progressPace(step / progressMotion.count);
    const reached = whole ? total : Math.min(total - 1, Math.round(progressHead(share).kilos));
    if (reached !== figures.at(-1)?.kilos) figures.push({ share, kilos: reached });
  }
  return figures;
}

/**
 * The shares of the line at which its drawing bends: every day, and the pieces between
 * two days. Drawn straight from one to the next, the head never leaves the line.
 */
export function progressKnots(): number[] {
  const pieces = (progress.days.length - 1) * progressMotion.pieces;
  return Array.from({ length: pieces + 1 }, (_, index) => index / pieces);
}

/**
 * How much of the line is drawn after a share of the time the drawing takes: slow off the
 * first day, fastest at midweek and slow into the last. It is the pace of GSAP's
 * `power2.inOut`, so a camera eased with it keeps the head where it has it.
 */
export function progressPace(time: number): number {
  const gone = Math.min(1, Math.max(0, time));
  return gone < 0.5 ? 4 * gone ** 3 : 1 - (2 - 2 * gone) ** 3 / 2;
}

/** When a share of the line is drawn, as a share of the time the drawing takes: `progressPace` read the other way. */
export function progressWhen(share: number): number {
  const drawn = Math.min(1, Math.max(0, share));
  return drawn < 0.5 ? Math.cbrt(drawn / 4) : 1 - Math.cbrt(2 * (1 - drawn)) / 2;
}
