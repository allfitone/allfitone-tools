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
  children: ReactNode;
}

/** The 9:16 canvases stack what the squarer ones set side by side. */
export function isTall(format: Format): boolean {
  return format.height / format.width >= 1.6;
}

export function Canvas({ format, tone, lang, template, children }: CanvasProps) {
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
      <div className="canvas-safe">{children}</div>
    </article>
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
