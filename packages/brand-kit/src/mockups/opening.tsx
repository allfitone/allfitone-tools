/**
 * The opening screen of Allfit Space, drawn live so a tool can make it act: the mark fills
 * with liquid, the product's name comes up under it and the brand's line after it.
 *
 * It is rebuilt from the app's source (`apps/space/app/index.tsx` in the `allfitone`
 * repository) and from the entrance the design system ships for React Native, with their
 * own layout, type and colours. The mark is the design system's geometry, never a copy of
 * it: the liquid is clipped to that same path, as a mask, so the page needs no clip with a
 * name of its own. The status bar, which the device draws, is shown through windows on the
 * session capture.
 *
 * Without `watch` the screen stands as it ends: the mark full and both lines in. With it,
 * the mark is empty and the lines are still to come, and `data-part` names what a tool
 * moves to play it: `level` (the liquid, which rises by its own height), `crest` (the two
 * sheets that cross on its surface, the far one first; a fifth of a sheet is one width of
 * the mark), `name` and `powered`.
 */

import type { CSSProperties } from "react";

import { brandColors, brandDimensions, brandGeometry } from "../brand.ts";
import { captures } from "./captures.ts";
import { crestPath, openingCrests, openingLiquid, openingMark } from "./opening.ts";

/** A custom property of the screen's styles. */
function vars(values: Record<string, number | string>): CSSProperties {
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [`--${name}`, value])) as CSSProperties;
}

export function OpeningScreen({ watch = false }: { watch?: boolean }) {
  const { width, height, viewBox } = brandDimensions.logo;
  const shape = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"><path d="${brandGeometry.logoPath}"/></svg>`;
  const liquid = vars({
    "opening-shape": `url("data:image/svg+xml,${encodeURIComponent(shape)}")`,
    periods: openingLiquid.periods,
    deep: openingLiquid.depth / height,
    // The body starts a hair inside the sheets, so no line shows between them.
    under: (openingLiquid.depth - 1) / height,
  });

  return (
    <div className="opening">
      <div className="opening-page" data-watch={watch ? "" : undefined} style={vars({ "opening-status": `url("${captures.session}")`, "opening-cyan": brandColors.cyan })}>
        <span className="opening-crop" style={vars({ x: 86, y: 30, w: 92, h: 56 })} />
        <span className="opening-crop" style={vars({ x: 500, y: 30, w: 176, h: 56 })} />
        <span className="opening-island" />

        <div className="opening-core">
          <div className="opening-mark" style={vars({ w: openingMark.width, h: openingMark.height })}>
            <svg viewBox={viewBox} aria-hidden="true">
              <path d={brandGeometry.logoPath} data-mark="body" />
              <path d={brandGeometry.logoPath} data-mark="edge" />
            </svg>
            <div className="opening-fill" style={liquid}>
              <div className="opening-level" data-part="level">
                {openingCrests.map((crest) => (
                  <svg key={crest.amplitude} className="opening-crest" data-part="crest" viewBox={`${-2 * width} 0 ${openingLiquid.periods * width} ${openingLiquid.depth}`} preserveAspectRatio="none" style={vars({ show: crest.opacity })} aria-hidden="true">
                    <path d={crestPath(crest.amplitude, width)} />
                  </svg>
                ))}
                <i className="opening-body" />
              </div>
            </div>
          </div>
          <p className="opening-name" data-part="name">
            Space
          </p>
        </div>

        <p className="opening-powered" data-part="powered">
          Powered by Allfit One
        </p>
      </div>
    </div>
  );
}
