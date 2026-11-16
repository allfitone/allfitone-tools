/**
 * Audits one rendered slide: the shared kit checks its pieces against the safe area, and
 * this adds what only a post can get wrong: a fitted element that never finished sizing, a
 * photograph or an asset that cannot be used, a template that could not compose what it was
 * asked to, a headline hidden behind its subject, and a product shown too small to read.
 *
 * A long headline or one row too many shows up here as a named problem instead of a
 * silently broken image.
 */

import { auditPieces } from "@allfitone-tools/brand-kit/audit.ts";

import { auditBehind, auditStage } from "../templates/photo.tsx";

export interface AuditIssue {
  slide: number;
  message: string;
}

export function auditCanvas(canvas: HTMLElement, slide: number): AuditIssue[] {
  const safeElement = canvas.querySelector<HTMLElement>(".canvas-safe");
  if (!safeElement) return [{ slide, message: "the template rendered no safe area" }];

  const messages = canvas.querySelector('[data-fit="pending"]') ? ["a fitted element never finished sizing"] : [];
  for (const failed of canvas.querySelectorAll<HTMLElement>("[data-photo-error]")) messages.push(failed.dataset.photoError ?? "a photograph is missing");
  for (const failed of canvas.querySelectorAll<HTMLElement>("[data-asset-error]")) messages.push(failed.dataset.assetError ?? "an asset is missing");
  for (const failed of canvas.querySelectorAll<HTMLElement>("[data-render-error]")) messages.push(failed.dataset.renderError ?? "a template could not compose its slide");
  messages.push(...auditPieces(canvas, safeElement.getBoundingClientRect()), ...auditBehind(canvas), ...auditStage(canvas));
  return messages.map((message) => ({ slide, message }));
}
