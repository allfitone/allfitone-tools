/**
 * The templates: one way of composing a slide each.
 *
 * - `statement`: a headline and nothing to compete with it.
 * - `ledger`: one large value set against the record that answers it.
 * - `product`: a headline beside the product, shown working.
 *
 * A template spends its emphasis once. Add a template when a post needs a composition these
 * cannot give, not a variant flag on an existing one.
 */

import { mockupCopy } from "@allfitone-tools/brand-kit/mockups/data.ts";
import { FitBox, FitText } from "@allfitone-tools/brand-kit/fit.tsx";
import { FitnessIdCard, SpaceSessionMockup, StudioReviewMockup } from "@allfitone-tools/brand-kit/mockups/mockups.tsx";

import type { Format } from "../formats.ts";
import type { Lang, LedgerSlide, ProductSlide, Slide, StatementSlide } from "../post.ts";
import { Canvas, SignOff, isTall } from "./frame.tsx";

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

function Mockup({ slide, lang, stacked }: { slide: ProductSlide; lang: Lang; stacked: boolean }) {
  const copy = mockupCopy[lang];
  switch (slide.mockup) {
    case "space-session":
      return <SpaceSessionMockup copy={copy} />;
    case "studio-review":
      return <StudioReviewMockup copy={copy} person={slide.person ?? copy.person} />;
    case "fitness-id":
      // Stacked, the card lies wide under the headline; beside the copy it stands tall.
      return <FitnessIdCard copy={copy} columns={stacked ? 2 : 1} />;
  }
}

function Product({ slide, format, lang }: TemplateProps<ProductSlide>) {
  // Each object has a shape, and the layout follows it: the wide panel always lies under the
  // headline, the card does wherever the canvas is taller than it is wide, the phone only on 9:16.
  const portrait = format.height / format.width >= 1.2;
  const stacked = slide.mockup === "studio-review" || (slide.mockup === "fitness-id" && portrait) || isTall(format);
  // On a 9:16 canvas a whole phone would be a thumbnail, so it runs off the bottom instead.
  const bleed = slide.mockup === "space-session" && isTall(format);

  return (
    <Canvas format={format} tone={slide.tone} lang={lang} template="product">
      <SignOff tone={slide.tone} />
      <div className="product" data-layout={stacked ? "stacked" : "split"} data-mockup={slide.mockup}>
        <div className="stack product-copy">
          <FitText lines={slide.title} className="poster" fitHeight={!stacked} max={stacked ? 170 : 220} audit="headline" />
          {slide.body && (
            <p className="body" data-audit="body">
              {slide.body}
            </p>
          )}
        </div>
        <FitBox className="product-object" rotate={slide.mockup === "space-session" ? 2 : 0} mode={bleed ? "bleed" : "contain"} audit="mockup">
          <Mockup slide={slide} lang={lang} stacked={stacked} />
        </FitBox>
      </div>
    </Canvas>
  );
}

export function SlideView({ slide, format, lang }: TemplateProps<Slide>) {
  switch (slide.template) {
    case "statement":
      return <Statement slide={slide} format={format} lang={lang} />;
    case "ledger":
      return <Ledger slide={slide} format={format} lang={lang} />;
    case "product":
      return <Product slide={slide} format={format} lang={lang} />;
  }
}
