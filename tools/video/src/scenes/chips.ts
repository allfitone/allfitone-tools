/**
 * Deals a list of labels into the rows of a chips scene.
 *
 * A row has to run past both edges of the frame for the whole scene, however few labels the
 * author gave, so each row repeats its share of the list until it is long enough. Rows start
 * at different points of the list so that two of them never read the same from the left.
 * The highlighted label is kept out of the dealing and set once, at the centre of the middle
 * row, where it stays put.
 */

export interface ChipRow {
  /** Labels left of the highlight, or the whole row when it carries none. */
  chips: string[];
  /** The highlight and what follows it, on the row that carries it. */
  key?: { label: string; after: string[] };
}

/** Characters a run of chips needs to outrun a 1080 px frame with room to drift. */
const fullRun = 64;

function runFrom(labels: string[], offset: number, characters: number): string[] {
  const run: string[] = [];
  let count = 0;
  for (let index = 0; count < characters && index < 200; index += 1) {
    const label = labels[(offset + index) % labels.length];
    if (label === undefined) break;
    run.push(label);
    count += label.length + 2;
  }
  return run;
}

export function dealChips(items: string[], highlight: string | undefined, rows: number): ChipRow[] {
  const labels = items.filter((item) => item !== highlight);
  if (labels.length === 0) return [];
  const stride = Math.max(1, Math.round(labels.length / rows));
  const middle = Math.floor(rows / 2);
  return Array.from({ length: rows }, (_, row): ChipRow => {
    if (highlight === undefined || row !== middle) return { chips: runFrom(labels, row * stride, fullRun) };
    // Either side of the highlight only has to reach its own edge of the frame.
    const before = runFrom(labels, row * stride, fullRun / 2).reverse();
    return { chips: before, key: { label: highlight, after: runFrom(labels, row * stride + before.length, fullRun / 2) } };
  });
}
