/**
 * Small helpers for validating hand-written JSON with messages that name the exact field.
 *
 * The same shape as the social tool's validation, duplicated on purpose: it is forty lines,
 * and the two tools validate unrelated documents.
 */

export type Json = Record<string, unknown>;

export function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function oneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

export class Issues {
  readonly list: string[] = [];

  add(path: string, message: string): void {
    this.list.push(`${path}: ${message}`);
  }

  unknownKeys(path: string, value: Json, known: readonly string[]): void {
    for (const key of Object.keys(value)) {
      if (!known.includes(key)) this.add(`${path}.${key}`, `unknown field; expected one of ${known.join(", ")}`);
    }
  }

  text(path: string, value: unknown): string {
    if (isText(value)) return value;
    this.add(path, "expected non-empty text");
    return "";
  }

  optionalText(path: string, value: unknown): string | undefined {
    return value === undefined ? undefined : this.text(path, value);
  }

  number(path: string, value: unknown, min: number, max: number): number {
    if (isNumber(value) && value >= min && value <= max) return value;
    this.add(path, `expected a number from ${min} to ${max}`);
    return min;
  }

  optionalNumber(path: string, value: unknown, min: number, max: number): number | undefined {
    return value === undefined ? undefined : this.number(path, value, min, max);
  }

  choice<const T extends string>(path: string, value: unknown, options: readonly T[], fallback: T): T {
    if (oneOf(value, options)) return value;
    this.add(path, `expected one of ${options.join(", ")}`);
    return fallback;
  }
}
