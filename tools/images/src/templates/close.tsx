/**
 * `product-close`: the product seen from close, larger than the canvas and cut by its edges.
 *
 * The object starts under the sign-off and runs off the canvas; from the middle down it
 * dissolves into the tone's ground, and the copy stands on that ground. What is shown is the
 * top of a screen at a size its text can be read at, where `product` shows the whole object.
 *
 * The object lies under the safe area, like a photograph, so the canvas may cut it. The band
 * where it is still whole is the audited piece: nothing an author wrote may reach into it.
 */

import { FitBox, FitText } from "@allfitone-tools/brand-kit/fit.tsx";
import type { CSSProperties } from "react";

import type { Format } from "../formats.ts";
import type { Lang, ProductCloseSlide } from "../post.ts";
import { closeLines } from "./close-lines.ts";
import { Canvas, SignOff, Tag } from "./frame.tsx";
import { Mockup, shapeOf } from "./mockup.tsx";
import type { Shape } from "./mockup.tsx";

/** How much of the slot's width each shape takes. The panel's slot runs past the canvas, so it is cut on the right. */
const share: Record<Shape, number> = { phone: 0.86, card: 0.86, panel: 1 };

export function ProductClose({ slide, format, lang }: { slide: ProductCloseSlide; format: Format; lang: Lang }) {
  const shape = shapeOf(slide.mockup);
  const lines = closeLines(format, { lines: slide.title.length, tag: slide.tag !== undefined, body: slide.body !== undefined });
  const vars = {
    "--close-top": `${lines.top}px`,
    "--close-from": `${lines.from}px`,
    "--close-solid": `${lines.solid}px`,
    "--close-room": `${lines.room}px`,
  } as CSSProperties;

  const backdrop = (
    <div className="close" data-shape={shape} style={vars}>
      <div className="close-light" />
      <FitBox className="close-object" mode="bleed" share={share[shape]}>
        <Mockup kind={slide.mockup} person={slide.person} lang={lang} wide={false} />
      </FitBox>
      <div className="close-ground" />
      <div className="close-seen" data-audit="the product" />
    </div>
  );

  return (
    <Canvas format={format} tone={slide.tone} lang={lang} template="product-close" backdrop={backdrop}>
      <SignOff tone={slide.tone} />
      <div className="close-copy" style={vars}>
        <Tag text={slide.tag} />
        <FitText lines={slide.title} className="poster" fitHeight max={200} min={88} audit="headline" />
        {slide.body && (
          <p className="body" data-audit="body">
            {slide.body}
          </p>
        )}
      </div>
    </Canvas>
  );
}
