/**
 * The canvas every template draws on: one format, one tone, and the brand's sign-off.
 *
 * The ground bleeds to the canvas edge; everything an author wrote sits inside the format's
 * safe area. A tone sets the colours a template reads through `--tone-*`, so a template
 * never names a colour of its own.
 */

import { BrandLockup, BrandLogo } from "@allfitone-tools/brand-kit/brand.ts";
import type { CSSProperties, ReactNode } from "react";

import type { Format } from "../formats.ts";
import type { Lang, Tone } from "../post.ts";

interface CanvasProps {
  format: Format;
  tone: Tone;
  lang: Lang;
  template: string;
  /** What lies under the safe area and bleeds to the canvas edge, such as a photograph. */
  backdrop?: ReactNode;
  /** What lies over everything else, such as a subject cut out to stand in front of the type. */
  overlay?: ReactNode;
  children: ReactNode;
}

/** The 9:16 canvases stack what the squarer ones set side by side. */
export function isTall(format: Format): boolean {
  return format.height / format.width >= 1.6;
}

export function Canvas({ format, tone, lang, template, backdrop, overlay, children }: CanvasProps) {
  const style = {
    width: format.width,
    height: format.height,
    "--safe-top": `${format.safe.top}px`,
    "--safe-right": `${format.safe.right}px`,
    "--safe-bottom": `${format.safe.bottom}px`,
    "--safe-left": `${format.safe.left}px`,
  } as CSSProperties;

  return (
    <article className="canvas" lang={lang} data-tone={tone} data-template={template} data-format={format.id} style={style}>
      {backdrop}
      <div className="canvas-safe">{children}</div>
      {overlay}
    </article>
  );
}

/** A slide's tag: a short label over its copy saying what kind of piece this is. */
export function Tag({ text }: { text: string | undefined }) {
  if (text === undefined) return null;
  return (
    <p className="tag" data-audit="tag">
      {text}
    </p>
  );
}

/**
 * The brand, once per slide. On the cyan ground the lockup would vanish (its mark and
 * `ONE` are cyan), so the signal tone signs off with the ink mark alone.
 */
export function SignOff({ tone }: { tone: Tone }) {
  return (
    <header className="signoff" data-audit="brand">
      {tone === "signal" ? (
        <BrandLogo variant="ink" title="Allfit One" />
      ) : (
        <BrandLockup surface={tone === "void" ? "dark" : "light"} title="Allfit One" />
      )}
    </header>
  );
}
