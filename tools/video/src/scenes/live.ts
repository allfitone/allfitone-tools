/**
 * Makes the kit's live screens act while a scene films them.
 *
 * On the session screen the clock runs, the live dot breathes, and the sets the screen has
 * waiting are logged at the moments the scene gives, each answered the way the app answers
 * it: the box is pressed and checked, the row takes its tint, its fields dim, the scoreboard
 * counts the set, the bar moves on and the rest it starts counts down under the list. A film
 * of it may skip ahead at a cut, and the clock and the rest say so. On the meal screen a
 * photo is taken, swept while it is recognised and answered. On «Progreso» the week's
 * volume adds up along its line while the figure over it counts. On the opening screen the
 * mark fills with liquid and the product's name comes up under it. Each screen names its
 * parts and holds its own figures and timing (`brand-kit/mockups/session.ts`, `meal.ts`,
 * `progress.ts`, `opening.ts`); a scene only says when.
 *
 * A screen that is a capture has none of these parts, and nothing is written for it.
 */

import { mealMotion } from "@allfitone-tools/brand-kit/mockups/meal.ts";
import { openingCrests, openingLiquid, openingMotion } from "@allfitone-tools/brand-kit/mockups/opening.ts";
import { cumulative, progress, progressChart, progressFigures, progressHead, progressKnots, progressMotion, progressWhen } from "@allfitone-tools/brand-kit/mockups/progress.ts";
import { clockParts, clockPlaces, session, sessionAfter, sessionMotion, sessionRest } from "@allfitone-tools/brand-kit/mockups/session.ts";

import type { SceneMotion } from "./motion.ts";

/** What a film of the session shows of it. */
export interface SessionFilm {
  /** The moments at which the waiting sets are logged, one after the other. */
  logs: readonly number[];
  /** The cuts that leave out a stretch of the session: when, and the seconds of the session that pass unseen. */
  skips: readonly { at: number; seconds: number }[];
}

interface Piece {
  from: number;
  to: number;
}

/** A hair of time: two moments nearer than this are one. */
const hair = 1e-6;

/** Pieces of the film that follow one another without a gap, as one. */
function joined(pieces: readonly Piece[]): Piece[] {
  const whole: Piece[] = [];
  for (const piece of pieces) {
    const last = whole.at(-1);
    if (last && Math.abs(last.to - piece.from) < hair) last.to = piece.to;
    else whole.push({ ...piece });
  }
  return whole;
}

export function playSession(context: SceneMotion, film: SessionFilm): void {
  const { planned, kit } = context;
  const { score } = kit;
  const { press, answer, ring, roll, bar, halo, dimmed, rest: slide, beat, swap } = sessionMotion;
  const start = planned.start;
  const end = context.until;

  // The stretches of the session the film shows, each with the second of the session it opens on. The last one ends where the capture stands.
  const cuts = film.skips.filter((skip) => skip.at > start + hair && skip.at < end - hair).sort((one, other) => one.at - other.at);
  const takes = [start, ...cuts.map((cut) => cut.at)].map((from, index, all) => ({ from, to: all[index + 1] ?? end, opens: 0 }));
  let opens = session.seconds + 1;
  for (let index = takes.length - 1; index >= 0; index -= 1) {
    const take = takes[index];
    if (!take) continue;
    opens -= take.to - take.from;
    take.opens = opens;
    opens -= cuts[index - 1]?.seconds ?? 0;
  }
  /** The second of the session a moment of the film shows. */
  const secondAt = (at: number): number => {
    const take = takes.find((one) => at < one.to - hair) ?? takes.at(-1);
    return take ? take.opens + (at - take.from) : session.seconds;
  };
  /** The pieces of the film in which a stretch of the session is on screen. */
  const shown = (from: number, to: number): Piece[] =>
    takes.map((take) => ({ from: Math.max(take.from, take.from + (from - take.opens)), to: Math.min(take.to, take.from + (to - take.opens)) })).filter((piece) => piece.to - piece.from > hair);
  /** A piece told second by second: the whole seconds gone since `zero`, a second of the session, for as long as each lasts. */
  const counted = (piece: Piece, zero: number): { from: number; to: number; gone: number }[] => {
    const first = secondAt(piece.from) - zero;
    const marks = [piece.from];
    for (let whole = Math.floor(first + hair) + 1; piece.from + (whole - first) < piece.to - hair; whole += 1) marks.push(piece.from + (whole - first));
    return marks.map((from, index) => ({ from, to: marks[index + 1] ?? piece.to, gone: Math.floor(first + hair) + index }));
  };
  /** Shows a part for pieces of the film, and nothing of it between them. */
  const show = (target: string | undefined, pieces: readonly Piece[]): void => {
    if (target) for (const piece of joined(pieces)) score.window(target, piece.from, Math.min(piece.to, end));
  };
  /** Sets a clock drawn digit by digit: each place shows a digit for as long as the time keeps it. */
  const setClock = (name: string, places: number, times: readonly { from: number; to: number; seconds: number }[]): void => {
    const parts = context.parts(name);
    for (let place = 0; place < places; place += 1) {
      const runs = new Map<number, Piece[]>();
      for (const time of times) {
        const part = clockParts(time.seconds, places)[place] ?? 0;
        runs.set(part, [...(runs.get(part) ?? []), { from: time.from, to: time.to }]);
      }
      for (const [part, pieces] of runs) show(parts[part], pieces);
    }
  };

  setClock("clock", clockPlaces.session, takes.flatMap((take) => counted(take, 0).map((time) => ({ from: time.from, to: time.to, seconds: time.gone }))));

  // Whole breaths only, counted back from the end: a breath cut short would change its pace.
  for (const dot of context.parts("halo")) {
    for (let at = end - halo.duration; at >= start; at -= halo.duration) {
      score.tween(dot, at, halo.duration, { opacity: halo.opacity, scale: 1 }, { opacity: 0, scale: halo.scale }, "power4.out");
    }
  }

  const rows = context.parts("tint");
  /** The parts with this name that belong to one waiting row. */
  const ofRow = (name: string, row: number): string[] => {
    const all = context.parts(name);
    const each = rows.length === 0 ? 0 : all.length / rows.length;
    return all.slice(row * each, (row + 1) * each);
  };
  const share = (logged: number) => sessionAfter(logged).done / session.planned;
  const logs = film.logs.slice(0, rows.length);

  logs.forEach((at, row) => {
    for (const box of ofRow("tick-off", row)) {
      score.tween(box, at - press.duration, press.duration, { scale: 1 }, { scale: press.scale }, "power2.out");
      score.tween(box, at, kit.frame * 2, { opacity: 1 }, { opacity: 0 });
    }
    for (const box of ofRow("tick-on", row)) score.tween(box, at, answer, { opacity: 0, scale: press.scale }, { opacity: 1, scale: 1 }, "back.out(2.2)");
    for (const edge of ofRow("ring", row)) score.tween(edge, at, ring.duration, { opacity: ring.opacity, scale: 1 }, { opacity: 0, scale: ring.scale }, "power2.out");
    for (const tint of ofRow("tint", row)) score.tween(tint, at, answer, { opacity: 0 }, { opacity: 1 }, "power2.out");
    for (const ground of ofRow("ground", row)) score.tween(ground, at, answer, { opacity: 1 }, { opacity: 0 }, "power2.out");
    for (const field of ofRow("dim", row)) score.tween(field, at, answer, { opacity: 1 }, { opacity: dimmed }, "power2.out");

    // The scoreboard counts it: each figure leaves upwards as the next arrives from below.
    for (const name of ["volume", "count"]) {
      const values = context.parts(name);
      const leaving = values[row];
      const arriving = values[row + 1];
      if (leaving) score.tween(leaving, at, roll.duration * 0.6, { opacity: 1, yPercent: 0 }, { opacity: 0, yPercent: -roll.travel }, "power2.in");
      if (arriving) score.tween(arriving, at + roll.duration * 0.25, roll.duration, { opacity: 0, yPercent: roll.travel }, { opacity: 1, yPercent: 0 }, "power3.out");
    }
    for (const fill of context.parts("bar")) score.tween(fill, at, bar, { scaleX: share(row) }, { scaleX: share(row + 1) }, "power4.out");

    kit.sound("log", at, { gainDb: -8 });
  });
  // With nothing logged the bar still has to stand where the session is.
  if (logs.length === 0) for (const fill of context.parts("bar")) score.set(fill, start, { scaleX: share(0) }, { scaleX: share(0) });

  // The rest each logged set starts. It runs on the session's clock, so a cut that skips ahead finds it further on, or over.
  const total = session.open.restSeconds;
  const [countingDock, overDock] = context.parts("rest-dock");
  const [countingBar, overBar] = context.parts("rest-bar");
  const [right, left] = context.parts("arc");
  const [cap] = context.parts("cap");
  const [number] = context.parts("rest-beat");
  const [phrase] = context.parts("rest-phrase");
  const standing = { opacity: 1, yPercent: 0 };
  const lefts: { from: number; to: number; seconds: number }[] = [];
  const docked: { counting: Piece[]; over: Piece[] } = { counting: [], over: [] };

  logs.forEach((at, index) => {
    const starts = secondAt(at);
    const ends = starts + total;
    // A set logged meanwhile starts its own rest, which takes this one's place.
    const next = logs[index + 1];
    const taken = next === undefined ? Infinity : secondAt(next);
    const counting = shown(starts, Math.min(ends, taken));
    docked.counting.push(...counting);

    for (const piece of counting) {
      // The bar comes up as the set is logged; found already counting after a cut, it simply stands.
      const begins = Math.abs(piece.from - at) < hair;
      if (countingBar && begins) score.tween(countingBar, at, slide.enter, { opacity: 0, yPercent: slide.travel }, standing, slide.ease);
      else if (countingBar) score.set(countingBar, piece.from, standing, standing);

      // The ring holds what is left of the rest: its right half below a half, its left half above it, and the round end with both.
      const left0 = total - (secondAt(piece.from) - starts);
      const leftAt = (moment: number) => (left0 - (moment - piece.from)) / total;
      const half = piece.from + (left0 - total / 2);
      const stops = half > piece.from + hair && half < piece.to - hair ? [piece.from, half, piece.to] : [piece.from, piece.to];
      stops.slice(0, -1).forEach((from, stop) => {
        const to = stops[stop + 1] ?? piece.to;
        // A half with nothing of it left is put out: turned away, a hair of its edge would still show where the halves lap.
        const turn = (target: string | undefined, angle: (share: number) => number) => {
          const lit = angle((leftAt(from) + leftAt(to)) / 2) > 0 ? 1 : 0;
          if (target) score.tween(target, from, to - from, { rotation: angle(leftAt(from)), opacity: lit }, { rotation: angle(leftAt(to)), opacity: lit });
        };
        turn(right, (share) => Math.min(share, 0.5) * 360);
        turn(left, (share) => Math.max(share - 0.5, 0) * 360);
        turn(cap, (share) => share * 360);
      });

      // What is left, a second at a time; each of the final ones beats as it arrives.
      counted(piece, starts).forEach((time, step) => {
        const seconds = total - time.gone;
        lefts.push({ from: time.from, to: time.to, seconds });
        if (!number || step === 0 || seconds > sessionRest.final || time.from + beat.up + beat.down > end) return;
        score.tween(number, time.from, beat.up, { scale: 1 }, { scale: beat.scale });
        score.tween(number, time.from + beat.up, beat.down, { scale: beat.scale }, { scale: 1 });
        // To music a second is heard only where it falls on a beat: a tick off the beat would fight the track.
        if (Math.abs(context.beat(time.from) - time.from) < kit.frame) kit.sound("countdown", time.from, { gainDb: -12 });
      });
    }

    // What the bar says while it counts: what comes next, a phrase through the long middle, and what comes next again.
    const until = Math.min(ends, taken);
    const middle = total >= sessionRest.shortest;
    const said = middle
      ? [
          { line: context.parts("rest-next")[index], from: starts, to: starts + sessionRest.opening },
          { line: phrase, from: starts + sessionRest.opening, to: ends - sessionRest.closing },
          { line: context.parts("rest-next")[index], from: ends - sessionRest.closing, to: ends },
        ]
      : [{ line: context.parts("rest-next")[index], from: starts, to: ends }];
    for (const stretch of said) {
      const { line } = stretch;
      const to = Math.min(stretch.to, until);
      if (!line || to - stretch.from < hair) continue;
      const pieces = shown(stretch.from, to).map((piece) => {
        // A line arrives or leaves with a roll only where the film sees it change; at a cut it is simply there.
        const arrives = stretch.from > starts + hair && Math.abs(secondAt(piece.from) - stretch.from) < hair;
        const leaves = to < until - hair && Math.abs(secondAt(piece.from) + (piece.to - piece.from) - to) < hair;
        if (arrives) score.tween(line, piece.from + swap.wait, swap.in, { opacity: 0, yPercent: swap.from }, standing, swap.ease);
        else score.set(line, piece.from, standing, standing);
        if (leaves) score.tween(line, piece.to, swap.out, standing, { opacity: 0, yPercent: swap.away }, swap.ease);
        return { from: piece.from + (arrives ? swap.wait : 0), to: piece.to + (leaves ? swap.out : 0) };
      });
      show(line, pieces);
    }

    // Over, the ring is whole and green for a moment, and then the bar leaves the way it came.
    if (ends >= taken) return;
    const gone = Math.min(ends + sessionRest.over, taken);
    const over = shown(ends, gone);
    for (const piece of over) {
      if (overBar) score.set(overBar, piece.from, standing, standing);
      if (Math.abs(secondAt(piece.from) - ends) < hair) kit.sound("rested", piece.from, { gainDb: -6 });
      const leaves = gone < taken - hair && Math.abs(secondAt(piece.from) + (piece.to - piece.from) - gone) < hair && piece.to + slide.exit <= end;
      if (overBar && leaves) score.tween(overBar, piece.to, slide.exit, standing, { opacity: 0, yPercent: slide.travel });
      const stays = { from: piece.from, to: piece.to + (leaves ? slide.exit : 0) };
      docked.over.push(stays);
      show(context.parts("rest-go")[index], [stays]);
    }
  });

  show(countingDock, docked.counting);
  show(overDock, docked.over);
  setClock("rest-clock", clockPlaces.rest, lefts);
}

/**
 * Plays the kit's live meal screen: the hand settles on the plate, the photo is taken at
 * `shoot`, the line sweeps it while it is recognised, and at `found` the answer arrives as
 * the app brings it, a label on each food and the meal on its card.
 */
export function playMeal(context: SceneMotion, shoot: number, found: number, flicks: readonly number[]): void {
  const { planned, kit } = context;
  const { score } = kit;
  const { framing, press, sweep, spinner, label, card, flick } = mealMotion;
  const start = planned.start;
  const end = context.until;

  const rest = Math.max(start, shoot - framing.rest);
  for (const feed of context.parts("feed")) kit.shot(feed, start, rest, { scale: framing.scale, xPercent: framing.x, yPercent: framing.y }, { scale: 1, xPercent: 0, yPercent: 0 }, "power2.inOut");
  for (const core of context.parts("shutter")) score.tween(core, shoot - press.duration, press.duration, { scale: 1 }, { scale: press.scale }, "power2.out");

  // The app swaps one moment for the next at once. A shown child would show through its hidden scene, so the last leaves with it.
  for (const piece of context.parts("camera")) score.window(piece, start, shoot);
  for (const piece of context.parts("looking")) score.window(piece, shoot, found);
  for (const piece of context.parts("open")) score.window(piece, start, found);
  for (const piece of context.parts("found")) score.window(piece, found, end);

  // Down and back, each way on the same curve, until the answer cuts it short.
  for (const sheet of context.parts("sweep")) {
    for (let at = shoot, leg = 0; at < found && at + sweep.leg <= end; at += sweep.leg, leg += 1) {
      const down = leg % 2 === 0;
      score.tween(sheet, at, sweep.leg, { yPercent: down ? 0 : sweep.travel }, { yPercent: down ? sweep.travel : 0 }, sweep.ease);
    }
  }
  // Whole turns, so each step is a spoke; none may outlast the scene.
  const turns = Math.min(Math.ceil((found - shoot) / spinner.turn), Math.floor((end - shoot) / spinner.turn));
  if (turns > 0) for (const wheel of context.parts("spinner")) kit.shot(wheel, shoot, shoot + turns * spinner.turn, { rotation: 0 }, { rotation: 360 * turns }, `steps(${turns * spinner.spokes})`);

  context.parts("label").forEach((piece, index) => score.tween(piece, found + index * label.every, label.duration, { opacity: 0 }, { opacity: 1 }, label.ease));
  for (const sheet of context.parts("card")) score.tween(sheet, found, card.duration, { opacity: 0, yPercent: card.travel }, { opacity: 1, yPercent: 0 }, card.ease);

  // A list the card cannot hold is gone down in as many flicks as its hidden foods ask for, the last one to its end.
  const foods = context.parts("label").length;
  for (const rows of context.parts("rows")) {
    const travel = context.scrolls[rows];
    if (travel === undefined) continue;
    const taken = flicks.slice(0, Math.max(1, Math.ceil(((-travel / 100) * foods) / flick.foods)));
    const reached = (flicked: number) => (flicked === 0 ? 0 : (travel * flicked) / taken.length);
    taken.forEach((at, index) => score.tween(rows, at, flick.duration, { yPercent: reached(index) }, { yPercent: reached(index + 1) }, flick.ease));
  }

  kit.sound("shutter", shoot);
  kit.sound("found", found, { gainDb: -6 });
}

/** What a film of «Progreso» shows of it. */
export interface ProgressFilm {
  /** When the week's line starts to run, and when it is whole. */
  from: number;
  to: number;
  /** The moments the last point beats, once the line is whole. */
  pulses: readonly number[];
}

/**
 * The week's line runs from its first day to its last at the screen's own pace, the point
 * at its end with it, and the figure over it counts what the line has reached: it climbs
 * with each session and waits while the line runs level. A tick marks each session added
 * on the way. When the line is whole the week lands, what it changed by comes up, and the
 * last point beats.
 */
export function playProgress(context: SceneMotion, film: ProgressFilm): void {
  const { kit } = context;
  const { score } = kit;
  const { change, pulse } = progressMotion;
  /** When a share of the line is drawn. */
  const when = (share: number): number => film.from + (film.to - film.from) * progressWhen(share);
  const onFrame = (at: number): number => Math.round(at / kit.frame) * kit.frame;

  // Uncovered from the left a piece at a time, straight from one knot to the next, so the point at its end never leaves it.
  const first = progressHead(0);
  const uncovered = (share: number) => ({ clipPath: `inset(-20% ${((1 - share) * 100).toFixed(3)}% -20% -5%)` });
  const carried = (share: number) => {
    const head = progressHead(share);
    return { xPercent: Number((((head.x - first.x) / progressChart.width) * 100).toFixed(3)), yPercent: Number((((head.y - first.y) / progressChart.height) * 100).toFixed(3)) };
  };
  const knots = progressKnots();
  knots.slice(1).forEach((knot, index) => {
    const before = knots[index] ?? 0;
    const at = when(before);
    for (const line of context.parts("line")) score.tween(line, at, when(knot) - at, uncovered(before), uncovered(knot));
    for (const head of context.parts("head")) score.tween(head, at, when(knot) - at, carried(before), carried(knot));
  });

  // The count: each value stands from the moment the line reaches it until it reaches the next.
  const figures = progressFigures();
  const values = context.parts("figure");
  figures.forEach((figure, index) => {
    const value = values[index];
    const next = figures[index + 1];
    if (value) score.window(value, index === 0 ? context.planned.start : when(figure.share), next ? when(next.share) : null);
  });

  // A session is in when the line has climbed it. The last one is the landing itself.
  const totals = cumulative(progress.days);
  const last = totals.length - 1;
  totals.forEach((total, day) => {
    if (day > 0 && day < last && total > (totals[day - 1] ?? 0)) kit.sound("log", onFrame(when(day / last)), { gainDb: -10 });
  });

  kit.sound("found", film.to, { gainDb: -4 });
  for (const row of context.parts("change")) score.tween(row, film.to + change.wait, change.duration, { opacity: 0, yPercent: change.travel }, { opacity: 1, yPercent: 0 }, "power3.out");
  for (const ring of context.parts("pulse")) {
    for (const at of film.pulses) score.tween(ring, at, pulse.duration, { opacity: pulse.opacity, scale: 1 }, { opacity: 0, scale: pulse.scale }, "power2.out");
  }
}

/** What a film of the opening screen shows of it. */
export interface OpeningFilm {
  /** When the liquid starts up the mark, when the mark is full, and until when its surface is seen moving. */
  from: number;
  to: number;
  until: number;
  /** The pace of the rise. */
  ease: string;
}

/**
 * Plays the opening screen: the liquid climbs the mark while its two crests cross on the
 * surface, each at its own speed for as long as the film lasts. Tension climbs with it and
 * stops dead as the mark is full; the product's name is already on its way up then, and
 * the brand's line follows. The app takes a second and a half over the rise; a film takes
 * what its scene gives it.
 */
export function playOpening(context: SceneMotion, film: OpeningFilm): void {
  const { kit } = context;
  const { score } = kit;
  const { name, powered } = openingMotion;

  // The liquid is hidden until it is played, so both ends say that it shows.
  for (const level of context.parts("level")) score.tween(level, film.from, film.to - film.from, { opacity: 1, yPercent: 100 }, { opacity: 1, yPercent: 0 }, film.ease);

  // A sheet is some widths of the mark long, and a lap of its drift is one of them: each lap starts where the last one seemed to stop.
  const lap = 100 / openingLiquid.periods;
  context.parts("crest").forEach((crest, index) => {
    const wave = openingCrests[index];
    if (!wave) return;
    for (let at = film.from; at < film.until - hair; at += wave.seconds) {
      const seconds = Math.min(wave.seconds, film.until - at);
      score.tween(crest, at, seconds, { xPercent: 0 }, { xPercent: Number((lap * wave.way * (seconds / wave.seconds)).toFixed(3)) });
    }
  });

  kit.sound("fill", film.to, { gainDb: -6 });
  kit.sound("land", film.to, { gainDb: -4 });

  for (const word of context.parts("name")) score.tween(word, film.to - name.lead, name.duration, { opacity: 0, yPercent: name.travel }, { opacity: 1, yPercent: 0 }, "power2.out");
  for (const line of context.parts("powered")) score.tween(line, film.to + powered.wait, powered.duration, { opacity: 0 }, { opacity: 1 }, "power1.out");
}
