/**
 * Checks a rendered canvas the way an art director would before it ships: nothing an author
 * wrote may leave the safe area, be cut off, or sit on top of something else.
 *
 * Templates mark the pieces that carry content with `data-audit="<name>"`. Three more
 * attributes describe intent: `data-bleed="<side>"` lets a piece run off that edge on
 * purpose, `data-audit-group` limits the overlap check to pieces of the same group, and
 * `data-audit-safe="off"` exempts a piece that is meant to ignore the safe area (a word set
 * behind a person, a full-frame flash).
 *
 * `auditPieces` runs inside the page, either bundled or handed to the browser as source by
 * a renderer, so it must stay self-contained: no imports and no references outside its body.
 */

/** The safe area as edges, in the same viewport coordinates `getBoundingClientRect` uses. */
export interface SafeEdges {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export function auditPieces(root: Element, safe: SafeEdges): string[] {
  const tolerance = 1;
  const messages: string[] = [];
  const shown = (piece: Element) =>
    typeof piece.checkVisibility !== "function" || piece.checkVisibility({ opacityProperty: true, visibilityProperty: true });

  const bounds = [...root.querySelectorAll<HTMLElement>("[data-audit]")]
    .filter(shown)
    .map((piece) => ({ piece, name: piece.dataset.audit ?? "element", group: piece.dataset.auditGroup ?? "", rect: piece.getBoundingClientRect() }))
    .filter(({ rect }) => rect.width > 0 && rect.height > 0);

  for (const { piece, name, rect } of bounds) {
    if (piece.dataset.auditSafe !== "off") {
      const over: [string, number][] = [
        ["top", safe.top - rect.top],
        ["right", rect.right - safe.right],
        ["bottom", rect.bottom - safe.bottom],
        ["left", safe.left - rect.left],
      ];
      for (const [side, amount] of over) {
        // An object that bleeds runs off that edge of the canvas on purpose.
        if (piece.dataset.bleed === side) continue;
        if (amount > tolerance) messages.push(`${name} leaves the safe area by ${Math.ceil(amount)}px on the ${side}`);
      }
    }
    if (piece.scrollWidth > piece.clientWidth + tolerance && getComputedStyle(piece).overflowX !== "visible") {
      messages.push(`${name} is cut off: its text is wider than its box`);
    }
  }

  for (let first = 0; first < bounds.length; first += 1) {
    for (let second = first + 1; second < bounds.length; second += 1) {
      const a = bounds[first];
      const b = bounds[second];
      if (!a || !b || a.group !== b.group || a.piece.contains(b.piece) || b.piece.contains(a.piece)) continue;
      const overlapX = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
      const overlapY = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (overlapX > tolerance && overlapY > tolerance) {
        messages.push(`${a.name} overlaps ${b.name} by ${Math.ceil(Math.min(overlapX, overlapY))}px`);
      }
    }
  }

  return messages;
}
