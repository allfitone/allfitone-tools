/**
 * What the live meal screen of Allfit Space shows (`meal.tsx`), and how the app plays it.
 *
 * The screen is the app's capture of a meal from a photo (`apps/space/app/nutrition/capture.tsx`
 * in the `allfitone` repository): the camera, the wait while the photo is recognised and the
 * review, with each food where the model saw it. What it shows is never typed by hand: it is
 * read from the answer the app's own recogniser gave for the photo, and worked out the way
 * the app works it out when the catalogue holds none of the foods, so each one stands as the
 * model's estimate.
 *
 * No browser code here: a recipe is read in Node too.
 */

/** The app's screen in its points, an iPhone 17 Pro, and what the device keeps of it. */
export const mealScreen = { width: 402, height: 874, top: 62, bottom: 34 } as const;

/** The food groups the recogniser names. Each is an icon of the design system. */
export const foodGroups = [
  "egg", "dairy", "cheese", "grain", "bread", "sandwich", "poultry", "meat", "fish", "ham", "fruit", "banana", "citrus", "grape", "vegetable", "salad",
  "greens", "legume", "nut", "soup", "coffee", "drink", "water", "sweet", "cookie", "dessert", "cake", "pizza", "burger", "snack", "oil", "wine",
] as const;
export type FoodGroup = (typeof foodGroups)[number];

/** One food of the meal, as the review shows it. */
export interface MealFood {
  name: string;
  /** How much, as the app writes it: «320 g». */
  portion: string;
  /** Kilocalories, then grams of each macro, for that much. */
  energy: number;
  protein: number;
  carbohydrates: number;
  fat: number;
  /** The group the model saw, or the app's generic icon. */
  icon: FoodGroup | "nutrition";
  /** Where the model saw it, as shares of the picture. */
  at: { x: number; y: number };
}

/** A meal to show: its photo, as a URL the browser can load, and what was recognised in it. */
export interface Meal {
  photo: string;
  foods: MealFood[];
}

const macros = ["protein", "carbohydrates", "fat"] as const;
export type Macro = (typeof macros)[number];

/** The macros in the app's order, each with the name the legend gives it. */
export const macroNames: readonly { code: Macro; name: string }[] = [
  { code: "protein", name: "proteína" },
  { code: "carbohydrates", name: "carbos" },
  { code: "fat", name: "grasa" },
];

const tenth = (value: number) => Math.round(value * 10) / 10;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/**
 * Reads the answer the app's recogniser gave for a photo into the foods the review shows.
 * No catalogue is asked, so every food is the model's own estimate, the state the app marks
 * «IA». Throws with everything that is wrong, so an answer is never half read.
 */
export function readRecognition(answer: unknown): MealFood[] {
  const items = record(answer)?.items;
  if (!Array.isArray(items) || items.length === 0) throw new Error("the recognition holds no items");
  const problems: string[] = [];
  const foods = items.map((entry: unknown, index): MealFood => {
    const item = record(entry) ?? {};
    const estimate = record(item.estimate) ?? {};
    const at = record(item.at) ?? {};
    const number = (name: string, value: unknown, min: number, max: number): number => {
      if (typeof value === "number" && Number.isFinite(value) && value >= min && value <= max) return value;
      problems.push(`items[${index}].${name}: expected a number from ${min} to ${max}`);
      return 0;
    };
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (name === "") problems.push(`items[${index}].name: expected a name`);
    const grams = number("grams", item.grams, 0.1, 5000);
    const icon = (foodGroups as readonly unknown[]).includes(item.icon) ? (item.icon as FoodGroup) : "nutrition";
    return {
      // The app says a recognised name with a capital, and an amount no measure fits in grams.
      name: name.charAt(0).toLocaleUpperCase("es-CO") + name.slice(1),
      portion: `${String(Math.round(grams * 100) / 100).replace(".", ",")} g`,
      energy: tenth(number("estimate.energy", estimate.energy, 0, 10000)),
      protein: tenth(number("estimate.protein", estimate.protein, 0, 5000)),
      carbohydrates: tenth(number("estimate.carbohydrates", estimate.carbohydrates, 0, 5000)),
      fat: tenth(number("estimate.fat", estimate.fat, 0, 5000)),
      icon,
      at: { x: number("at.x", at.x, 0, 1), y: number("at.y", at.y, 0, 1) },
    };
  });
  if (problems.length > 0) throw new Error(problems.join("; "));
  return foods;
}

/** The meal's totals, added to a tenth food by food as the app adds them. */
export function mealTotals(foods: readonly MealFood[]): Record<"energy" | Macro, number> {
  const totals = { energy: 0, protein: 0, carbohydrates: 0, fat: 0 };
  for (const food of foods) {
    for (const code of ["energy", ...macros] as const) totals[code] = tenth(totals[code] + food[code]);
  }
  return totals;
}

interface Size {
  width: number;
  height: number;
}

/**
 * Where each label sits over the photo, in points: at what the model pointed to, pulled
 * inside the area, and stepped down below any label it would cover. The app's own rule
 * (`placeLabels` in `apps/space/src/client/capture.ts`), kept as it is.
 */
export function placeLabels(points: readonly { x: number; y: number }[], area: Size, size: Size, gap: number): { left: number; top: number }[] {
  const wanted = points.map((point) => ({
    left: Math.max(0, Math.min(point.x * area.width, area.width - size.width)),
    top: Math.max(0, Math.min(point.y * area.height, area.height - size.height)),
  }));
  const order = wanted.map((_, at) => at).sort((a, b) => (wanted[a]?.top ?? 0) - (wanted[b]?.top ?? 0));
  const placed: { left: number; top: number }[] = [];
  const result = [...wanted];
  for (const at of order) {
    const spot = { ...(wanted[at] ?? { left: 0, top: 0 }) };
    const covers = (other: { left: number; top: number }) => Math.abs(other.left - spot.left) < size.width && Math.abs(other.top - spot.top) < size.height + gap;
    for (let other = placed.find(covers); other; other = placed.find(covers)) spot.top = other.top + size.height + gap;
    spot.top = Math.min(spot.top, area.height - size.height);
    placed.push(spot);
    result[at] = spot;
  }
  return result;
}

/** The meal pill's top, and the room the app keeps for a label. */
const pillTop = mealScreen.top + 8;
const labelRoom = { width: 200, height: 52 };

/** Where the labels may stand: under the header, over the top 45 % of the screen. */
export const labelArea = { left: 16, top: pillTop + 56, width: mealScreen.width - 32, height: mealScreen.height * 0.45 - (pillTop + 56) } as const;

/** Each food's label, in points from the corner of the label area. */
export function mealLabels(foods: readonly MealFood[]): { left: number; top: number }[] {
  return placeLabels(
    foods.map((food) => food.at),
    labelArea,
    labelRoom,
    8,
  );
}

/** The hour the device's status bar says in the capture this screen borrows it from: 9:41 at night. */
export const mealHour = "21:41";

/** An hour a recipe may give: hours and minutes, of twenty-four. */
export const isMealHour = (value: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** The meal the app suggests until each hour, with its icon (`mealTypeForHour`, `MEAL_NAMES` and `MEAL_ICON` in the app). */
const mealKinds = [
  { until: 11, name: "Desayuno", icon: "morning" },
  { until: 16, name: "Almuerzo", icon: "nutrition" },
  { until: 19, name: "Snack", icon: "energy" },
  { until: 24, name: "Cena", icon: "evening" },
] as const;

/** What the header says at an hour: the meal the app suggests then, and the hour as the app writes it and as the status bar does. */
export function mealMoment(hour: string = mealHour): { name: string; icon: (typeof mealKinds)[number]["icon"]; clock: string; bar: string } {
  const [hours = 0, minutes = 0] = hour.split(":").map(Number);
  const kind = mealKinds.find((one) => hours < one.until) ?? mealKinds[3];
  const bar = `${hours % 12 || 12}:${String(minutes).padStart(2, "0")}`;
  return { name: kind.name, icon: kind.icon, clock: `${bar} ${hours < 12 ? "a. m." : "p. m."}`, bar };
}

/**
 * Where a camera filming the screen should look, as shares of the screen. Down it: the light
 * starts at `from`, on the plate, so the shutter is lit by the time it is pressed; `shown`
 * is where it ends, and `detail` is just over the edge where the labels meet the total. `across`
 * is how far over a close shot looks, so the total on the left stays in the frame. `answer`
 * is the middle of what the card says: the total, the macros and the foods. `edge` is the top
 * of a card grown as tall as the app lets it, which a list too long for it does.
 */
export const mealAim = { from: 0.5, shown: 0.45, detail: 0.43, across: 0.47, answer: 0.66, edge: 0.42 } as const;

/**
 * How the app plays the screen, in seconds. The sweep, the labels and the card are timed as
 * the app times them. The framing, the press and the flicks down a long list are the hand
 * holding the phone, which the app does not draw.
 */
export const mealMotion = {
  /** The hand settles on the plate: how far off the picture starts, and how long before the shot it rests. */
  framing: { scale: 1.14, x: 3.5, y: -5, rest: 0.7 },
  /** The shutter gives under the finger. */
  press: { duration: 0.1, scale: 0.86 },
  /** The line crosses 60 % of the screen and comes back, each way on the same curve. */
  sweep: { leg: 1.6, travel: 60, ease: "power3.inOut" },
  /** The system's spinner: eight spokes, a turn a second, a spoke at a time. */
  spinner: { turn: 1, spokes: 8 },
  /** Each label fades in a little after the one before. */
  label: { duration: 0.22, every: 0.06, ease: "power1.inOut" },
  /** The card comes up 25 points, a share of its own height, as it fades in. */
  card: { duration: 0.28, travel: 5.2, ease: "power1.inOut" },
  /** The thumb goes down a list the card cannot hold: how long a flick carries, and how many foods it passes. */
  flick: { duration: 0.8, foods: 2.5, ease: "power3.out" },
} as const;
