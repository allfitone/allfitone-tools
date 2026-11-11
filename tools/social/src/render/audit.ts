/**
 * Audits one rendered slide: the shared kit checks its pieces against the safe area, and
 * this adds what only a post can get wrong, a fitted element that never finished sizing.
 *
 * A long headline or one row too many shows up here as a named problem instead of a
 * silently broken image.
 */

import { auditPieces } from "@allfitone-tools/brand-kit/audit.ts";

export interface AuditIssue {
  slide: number;
  message: string;
}

export function auditCanvas(canvas: HTMLElement, slide: number): AuditIssue[] {
  const safeElement = canvas.querySelector<HTMLElement>(".canvas-safe");
  if (!safeElement) return [{ slide, message: "the template rendered no safe area" }];

  const messages = canvas.querySelector('[data-fit="pending"]') ? ["a fitted element never finished sizing"] : [];
  messages.push(...auditPieces(canvas, safeElement.getBoundingClientRect()));
  return messages.map((message) => ({ slide, message }));
}
