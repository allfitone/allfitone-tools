/**
 * The page the renderer photographs: one post in one format, at the canvas's exact size.
 *
 * `?post=<slug>&format=<id>&slide=<n>` shows a single slide; `slide=all` stacks every slide,
 * one per printed page, for the PDF. Once fonts are in and everything is fitted, the page
 * audits itself and publishes the result on `window.__social` for the CLI to read.
 */

import { useEffect, useRef } from "react";

import { formats, isFormatId } from "../formats.ts";
import { auditCanvas } from "../render/audit.ts";
import type { AuditIssue } from "../render/audit.ts";
import { fitCount, useFontsReady } from "@allfitone-tools/brand-kit/fit.tsx";
import { SlideView } from "../templates/templates.tsx";
import { findPost } from "./posts.ts";

export interface SocialReport {
  ready: boolean;
  errors: string[];
  issues: AuditIssue[];
}

function report(value: SocialReport): void {
  window.__social = value;
}

function Problem({ errors }: { errors: string[] }) {
  useEffect(() => report({ ready: true, errors, issues: [] }), [errors]);
  return (
    <ul className="render-error">
      {errors.map((error) => (
        <li key={error}>{error}</li>
      ))}
    </ul>
  );
}

export function RenderPage({ slug, formatId, slide }: { slug: string; formatId: string; slide: string }) {
  const pageRef = useRef<HTMLDivElement>(null);
  const fontsReady = useFontsReady();
  const checked = findPost(slug);
  const post = checked?.post ?? null;
  const format = isFormatId(formatId) ? formats[formatId] : null;

  const all = slide === "all";
  const index = all ? 0 : Number(slide) - 1;
  const shown = post ? (all ? post.slides.map((_, position) => position) : [index]) : [];
  const valid = post !== null && format !== null && shown.every((position) => post.slides[position] !== undefined);

  useEffect(() => {
    const page = pageRef.current;
    if (!page || !fontsReady || !valid) return;
    // A fit can change the room another one has, so wait until none has run for a few frames.
    let frame = 0;
    let seen = -1;
    let quiet = 0;
    const settle = () => {
      const count = fitCount();
      quiet = count === seen && !page.querySelector('[data-fit="pending"]') ? quiet + 1 : 0;
      seen = count;
      if (quiet < 4) {
        frame = requestAnimationFrame(settle);
        return;
      }
      const issues = [...page.querySelectorAll<HTMLElement>(".canvas")].flatMap((canvas, position) =>
        auditCanvas(canvas, (shown[position] ?? 0) + 1),
      );
      report({ ready: true, errors: [], issues });
    };
    frame = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(frame);
  });

  if (!checked) return <Problem errors={[`No post named "${slug}" in posts/.`]} />;
  if (!post) return <Problem errors={checked.errors} />;
  if (!format) return <Problem errors={[`Unknown format "${formatId}".`]} />;
  if (!valid) return <Problem errors={[`Post "${slug}" has no slide ${slide}.`]} />;

  return (
    <div ref={pageRef} className="render-page">
      <style>{`@page { size: ${format.width}px ${format.height}px; margin: 0; }`}</style>
      {shown.map((position) => {
        const current = post.slides[position];
        return current ? <SlideView key={position} slide={current} format={format} lang={post.lang} /> : null;
      })}
    </div>
  );
}
