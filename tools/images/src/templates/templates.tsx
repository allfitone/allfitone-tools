/**
 * The templates: one way of composing a slide each.
 *
 * - `statement`: a headline and nothing to compete with it.
 * - `circled`: a phrase alone on a worn ground, one of its lines circled by hand (`circled.tsx`).
 * - `ledger`: one large value set against the record that answers it.
 * - `product`: a headline beside the product, shown working.
 * - `product-close`: the product from close, cut by the canvas, over the copy (`close.tsx`).
 * - `product-callout`: the product with one piece of its screen pulled out and drawn larger (`callout.tsx`).
 * - `photo`: a photograph graded to the brand, with the headline beside its subject (`photo.tsx`).
 * - `photo-behind`: the same photograph with the headline set behind its subject.
 * - `photo-product`: the photograph's subject above, the product shown working below.
 * - `photo-mark`: the photograph and the brand's mark, and nothing else.
 * - `photo-line`: the photograph, one short line said quietly, and the mark under it.
 * - `photo-poster`: the photograph under grain, the mark small at the top and one phrase large across the subject.
 * - `partner`: the lockup beside another company's logo (`partner.tsx`).
 * - `asset`: another company's logo alone on the brand's ground.
 *
 * A template spends its emphasis once. Add a template when a post needs a composition these
 * cannot give, not a variant flag on an existing one.
 */

import { FitBox, FitText } from "@allfitone-tools/brand-kit/fit.tsx";

import type { Format } from "../formats.ts";
import type { Lang, LedgerSlide, ProductSlide, Slide, StatementSlide } from "../post.ts";
import { ProductCallout } from "./callout.tsx";
import { Circled } from "./circled.tsx";
import { ProductClose } from "./close.tsx";
import { Canvas, SignOff, Tag, isTall } from "./frame.tsx";
import { Mockup, leanOf, shapeOf } from "./mockup.tsx";
import { Partner } from "./partner.tsx";
import { Photo } from "./photo.tsx";

interface TemplateProps<T extends Slide> {
  slide: T;
  format: Format;
  lang: Lang;
}

function Statement({ slide, format, lang }: TemplateProps<StatementSlide>) {
  return (
    <Canvas format={format} tone={slide.tone} lang={lang} template="statement">
      <SignOff tone={slide.tone} />
      <div className="stack">
        <Tag text={slide.tag} />
        <FitText lines={slide.title} className="poster" fitHeight audit="headline" />
        {slide.body && (
          <p className="body" data-audit="body">
            {slide.body}
          </p>
        )}
      </div>
    </Canvas>
  );
}

function Ledger({ slide, format, lang }: TemplateProps<LedgerSlide>) {
  return (
    <Canvas format={format} tone={slide.tone} lang={lang} template="ledger">
      <SignOff tone={slide.tone} />
      <div className="stack ledger-keep">
        <Tag text={slide.tag} />
        <p className="ledger-label" data-audit="keep label">
          {slide.keep.label}
        </p>
        <FitText lines={[slide.keep.value]} className="poster" fitHeight max={640} audit="keep value" />
      </div>
      <div className="ledger-leave">
        <p className="ledger-label" data-audit="leave label">
          {slide.leave.label}
        </p>
        <dl className="ledger-rows" data-audit="rows">
          {slide.leave.rows.map((row) => (
            <div key={row.label} className="ledger-row">
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Canvas>
  );
}

function Product({ slide, format, lang }: TemplateProps<ProductSlide>) {
  // Each object has a shape, and the layout follows it: the wide panel always lies under the
  // headline, the card does wherever the canvas is taller than it is wide, the phone only on 9:16.
  const shape = shapeOf(slide.mockup);
  const portrait = format.height / format.width >= 1.2;
  const stacked = shape === "panel" || (shape === "card" && portrait) || isTall(format);
  // On a 9:16 canvas a whole phone would be a thumbnail, so it runs off the bottom instead.
  const bleed = shape === "phone" && isTall(format);

  return (
    <Canvas format={format} tone={slide.tone} lang={lang} template="product">
      <SignOff tone={slide.tone} />
      <div className="product" data-layout={stacked ? "stacked" : "split"} data-mockup={slide.mockup}>
        <div className="stack product-copy">
          <Tag text={slide.tag} />
          <FitText lines={slide.title} className="poster" fitHeight={!stacked} max={stacked ? 170 : 220} audit="headline" />
          {slide.body && (
            <p className="body" data-audit="body">
              {slide.body}
            </p>
          )}
        </div>
        <FitBox className="product-object" rotate={leanOf(slide.mockup)} mode={bleed ? "bleed" : "contain"} audit="mockup">
          <Mockup kind={slide.mockup} person={slide.person} lang={lang} wide={stacked} />
        </FitBox>
      </div>
    </Canvas>
  );
}

export function SlideView({ slide, format, lang }: TemplateProps<Slide>) {
  switch (slide.template) {
    case "statement":
      return <Statement slide={slide} format={format} lang={lang} />;
    case "circled":
      return <Circled slide={slide} format={format} lang={lang} />;
    case "ledger":
      return <Ledger slide={slide} format={format} lang={lang} />;
    case "product":
      return <Product slide={slide} format={format} lang={lang} />;
    case "product-close":
      return <ProductClose slide={slide} format={format} lang={lang} />;
    case "product-callout":
      return <ProductCallout slide={slide} format={format} lang={lang} />;
    case "partner":
    case "asset":
      return <Partner slide={slide} format={format} lang={lang} />;
    case "photo":
    case "photo-behind":
    case "photo-product":
    case "photo-mark":
    case "photo-line":
    case "photo-poster":
      return <Photo slide={slide} format={format} lang={lang} />;
  }
}
