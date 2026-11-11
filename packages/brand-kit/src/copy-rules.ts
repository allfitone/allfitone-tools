/**
 * Copy rules anything a tool publishes must pass.
 *
 * These are the brand decisions that a regular expression can hold. They do not replace
 * reading the piece: nothing here can tell an invented figure, testimonial or price from a
 * real one, and those stay the author's responsibility.
 */

interface Rule {
  pattern: RegExp;
  message: string;
}

const rules: Rule[] = [
  {
    // The brand is never shortened; only product names may follow the first word.
    // The domain (allfit.one and its subdomains) is the brand's address, not a short form.
    pattern: /\bAllfit\b(?!\s+(?:One|Space|Studio|Pro)\b|\.one\b)/i,
    message: 'write "Allfit One" (or a product name: Allfit Space, Allfit Studio, Allfit Pro), never "Allfit" on its own',
  },
  { pattern: /AllfitOne/i, message: 'the brand is "Allfit One", with a space' },
  { pattern: /\bBackoffice\b/i, message: "Allfit Backoffice is internal and never appears in public copy" },
  {
    // State what the products do; leave out what is not built.
    pattern: /próximamente|muy pronto|en desarrollo|visión de producto|\btesis\b|más adelante|todavía no|coming soon|in development|not yet available/i,
    message: "no hedging copy: describe what the product does and leave out what is not built",
  },
];

/** One published string and where it lives, for error messages. */
export interface CopyEntry {
  path: string;
  value: string;
}

/**
 * A headline split over several lines is one sentence: join its lines into one entry before
 * checking, so a brand name broken across two lines still passes.
 */
export function checkCopy(entries: CopyEntry[]): string[] {
  const errors = new Set<string>();
  for (const { path, value } of entries) {
    if (value.length === 0) continue;
    for (const rule of rules) {
      if (rule.pattern.test(value)) errors.add(`${path}: ${rule.message} ("${value}")`);
    }
  }
  return [...errors];
}
