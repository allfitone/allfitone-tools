/**
 * Grading: the arithmetic that brings photographs from different days to one look.
 *
 * Two steps. Levelling reads the photograph's own histogram and stretches it so its darkest
 * part is black and its brightest is white, then lifts it until the photograph, read with a
 * lean towards its focus, sits where the grade wants it; a dim gym and a noon street then start from
 * the same place. Mapping sends that levelled range to the grade's two colours through a
 * contrast curve.
 *
 * Everything here is numbers in, numbers out. The page turns the result into an SVG filter.
 */

export type Rgb = [number, number, number];

/** Where a photograph's luminance sits, from 0 to 1. */
export interface Levels {
  black: number;
  white: number;
  /** The average of the whole photograph, and of its focus alone. */
  mean: number;
  focus: number;
}

/** A thumbnail's luminance, row by row. */
export interface Luminance {
  values: number[];
  columns: number;
}

interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What a grade asks for. The stylesheet holds these, as `--grade-*`. */
export interface GradeRecipe {
  /** The colours black and white become. */
  dark: Rgb;
  light: Rgb;
  /** 1 keeps the photograph's colour, 0 leaves only its luminance. */
  saturation: number;
  /** 0 maps tones in a straight line; 1 is a full S-curve. */
  contrast: number;
  /** The average luminance a levelled photograph is brought to. */
  exposure: number;
}

export interface GradeCurves {
  slope: number;
  intercept: number;
  exponent: number;
  saturation: number;
  /** One lookup table per channel, as an SVG `tableValues` string. */
  tables: [string, string, string];
}

/** A stretch past this turns sensor noise into texture. */
const maxSlope = 2.4;
/** Exposure lifts a photograph, within reason, and barely ever lowers it: holding it back is the scrim's work. */
const exponents = { lift: 0.68, lower: 1.06 };
/** How much of the exposure reading is the focus alone; the rest is the whole photograph. */
const focusWeight = 0.3;
const steps = 16;

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** `focus` is the photograph's focus box, in fractions of the thumbnail. */
/**
 * How much is drawn near a photograph's top and near its bottom: the average step in light from one
 * point to the next, across and down, in the outer strip. A wall or a sky is near zero; things are not.
 */
export function edgeDetail({ values, columns }: Luminance): { top: number; bottom: number } {
  const rows = columns > 0 ? Math.floor(values.length / columns) : 0;
  const depth = Math.max(2, Math.round(rows * 0.1));
  if (rows < depth * 2 || columns < 2) return { top: 0, bottom: 0 };
  const at = (row: number, column: number) => values[row * columns + column] ?? 0;
  const detail = (from: number) => {
    const steps: number[] = [];
    for (let row = from; row < from + depth - 1; row += 1) {
      for (let column = 0; column < columns - 1; column += 1) {
        steps.push(Math.abs(at(row, column + 1) - at(row, column)) + Math.abs(at(row + 1, column) - at(row, column)));
      }
    }
    return average(steps);
  };
  return { top: detail(0), bottom: detail(rows - depth) };
}

export function measureLevels({ values, columns }: Luminance, focus: Region): Levels {
  if (values.length === 0 || columns <= 0) return { black: 0, white: 1, mean: 0.5, focus: 0.5 };
  const rows = values.length / columns;
  const inside = values.filter((_, index) => {
    const x = ((index % columns) + 0.5) / columns;
    const y = (Math.floor(index / columns) + 0.5) / rows;
    return x >= focus.x && x <= focus.x + focus.width && y >= focus.y && y <= focus.y + focus.height;
  });
  const sorted = [...values].sort((a, b) => a - b);
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;
  const mean = average(values);
  // A few stray pixels are not the photograph's black or white.
  return { black: at(0.01), white: at(0.995), mean, focus: inside.length > 0 ? average(inside) : mean };
}

export function gradeCurves(levels: Levels, recipe: GradeRecipe): GradeCurves {
  const slope = Math.min(1 / Math.max(levels.white - levels.black, 0.05), maxSlope);
  const intercept = -levels.black * slope;
  const mean = clamp((levels.mean * (1 - focusWeight) + levels.focus * focusWeight) * slope + intercept, 0.04, 0.96);
  // The exponent that carries that levelled average to the exposure the grade asks for.
  const exponent = clamp(Math.log(clamp(recipe.exposure, 0.05, 0.95)) / Math.log(mean), exponents.lift, exponents.lower);

  const curve = (tone: number) => tone + recipe.contrast * (tone * tone * (3 - 2 * tone) - tone);
  const table = (channel: 0 | 1 | 2) =>
    Array.from({ length: steps + 1 }, (_, step) => {
      const tone = curve(step / steps);
      return (recipe.dark[channel] + (recipe.light[channel] - recipe.dark[channel]) * tone).toFixed(4);
    }).join(" ");

  return { slope, intercept, exponent, saturation: clamp(recipe.saturation, 0, 1), tables: [table(0), table(1), table(2)] };
}
