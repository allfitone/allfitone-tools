/**
 * The stage: draws a plan at rest in one format and freezes it.
 *
 * Once fonts are in and every fitted piece has stopped moving, each named part gets an id
 * (so the timeline can address it with a literal selector) and the page publishes its
 * layers' markup, its compiled styles and the map of parts on `window.__stage`.
 *
 * Stylesheet order matters: the design system as the shared kit loads it, then the kit's
 * bridge, mockups and tones, then this tool's own styles.
 */

import "@allfitone-tools/brand-kit/styles/design-system.css";
import "@allfitone-tools/brand-kit/styles/bridge.css";
import "@allfitone-tools/brand-kit/mockups/mockups.css";
import "@allfitone-tools/brand-kit/styles/tones.css";
import "@allfitone-tools/brand-kit/styles/fit.css";
import "./stage.css";

import { whenSettled } from "@allfitone-tools/brand-kit/fit.tsx";
import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import { createRoot } from "react-dom/client";

import { faceAtZoom, fitPlate, rootStyle } from "../compose/frame.ts";
import { BehindView, CaptionView, CardView, EnterEffect, FlashView, SceneView } from "../scenes/views.tsx";
import { layerNames } from "./input.ts";
import type { Frozen, LayerName, StageInput } from "./input.ts";
import type { Format, Theme } from "../theme/theme.ts";

/** Gives every named part an id and returns the selectors, grouped by owner and part name. */
function nameParts(frame: HTMLElement): Frozen["parts"] {
  const parts: Frozen["parts"] = {};
  for (const part of frame.querySelectorAll<HTMLElement>("[data-part]")) {
    const owner = part.closest<HTMLElement>("[data-owner]")?.dataset.owner;
    const name = part.dataset.part;
    if (!owner || !name) continue;
    const list = ((parts[owner] ??= {})[name] ??= []);
    part.id ||= `${owner}-${name}-${list.length}`;
    list.push(`#${part.id}`);
  }
  return parts;
}

/** Air kept between a screen's focus and the edge of the safe area, in frame pixels. */
const scrollGap = 28;

/**
 * Measures how far each scrolling screen has to travel for its focus to clear the safe area's
 * floor, and how far a list inside a card has to go for its last line to be in.
 */
function measureScrolls(frame: HTMLElement, format: Format): Frozen["scrolls"] {
  const scrolls: Frozen["scrolls"] = {};
  const floor = frame.getBoundingClientRect().top + format.height - format.safe.bottom - scrollGap;
  for (const contents of frame.querySelectorAll<HTMLElement>('[data-part="scroll"]')) {
    const focus = contents.querySelector('[data-part="focus"]')?.getBoundingClientRect();
    const view = contents.parentElement?.getBoundingClientRect();
    const height = contents.getBoundingClientRect().height;
    if (!focus || !view || height <= 0 || !contents.id) continue;
    // Never further than keeps the focus whole inside the screen's own window.
    const travel = Math.min(focus.bottom - floor, focus.top - view.top);
    if (travel > 1) scrolls[`#${contents.id}`] = -(travel / height) * 100;
  }
  // Laid-out heights: the camera that films the screen changes what a rectangle measures.
  for (const rows of frame.querySelectorAll<HTMLElement>('[data-part="rows"]')) {
    const travel = rows.offsetHeight - (rows.parentElement?.clientHeight ?? rows.offsetHeight);
    if (travel > 1 && rows.id) scrolls[`#${rows.id}`] = -(travel / rows.offsetHeight) * 100;
  }
  return scrolls;
}

/**
 * Places each object of a deck behind the one that follows it: no wider than it, its top edge
 * tucked under, and `peek` pixels of it showing past the right side, away from the copy.
 */
function measureStacks(frame: HTMLElement, { scale: smallest, peek }: Theme["motion"]["recede"]): Frozen["stacks"] {
  const stacks: Frozen["stacks"] = {};
  for (const deck of frame.querySelectorAll(".screens")) {
    const objects = [...deck.querySelectorAll<HTMLElement>(':scope > .screens-item [data-part="object"]')];
    objects.forEach((object, index) => {
      const next = objects[index + 1]?.getBoundingClientRect();
      const own = object.getBoundingClientRect();
      if (!next || !object.id || own.width <= 0) return;
      const scale = Math.min(smallest, next.width / own.width);
      stacks[`#${object.id}`] = {
        x: Math.round(next.right + peek - (own.width * scale) / 2 - (own.left + own.width / 2)),
        y: Math.round(next.top + peek / 2 + (own.height * scale) / 2 - (own.top + own.height / 2)),
        scale: Math.round(scale * 1000) / 1000,
      };
    });
  }
  return stacks;
}

function compiledCss(): string {
  return [...document.styleSheets].map((sheet) => [...sheet.cssRules].map((rule) => rule.cssText).join("\n")).join("\n");
}

function Stage({ input }: { input: StageInput }) {
  const { plan, format, theme, maxZoom, meals } = input;
  const frameRef = useRef<HTMLDivElement>(null);
  const face = plan.footage ? faceAtZoom(format, fitPlate(format, plan.footage.face), maxZoom) : null;

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let live = true;
    void whenSettled(frame).then(() => {
      if (!live) return;
      const parts = nameParts(frame);
      const layers = Object.fromEntries(layerNames.map((name) => [name, frame.querySelector(`[data-stage-layer="${name}"]`)?.innerHTML ?? ""])) as Record<LayerName, string>;
      window.__stage = { ready: true, frozen: { layers, css: compiledCss(), parts, scrolls: measureScrolls(frame, format), stacks: measureStacks(frame, theme.motion.recede) } };
    });
    return () => {
      live = false;
    };
  }, []);

  const style = rootStyle(format, theme.captions, face) as CSSProperties;

  return (
    <div ref={frameRef} className="frame" lang={plan.lang} style={style}>
      <div className="layer" data-stage-layer="behind">
        {plan.overlays.map((planned) => (
          <BehindView key={planned.id} planned={planned} />
        ))}
      </div>
      <div className="layer" data-stage-layer="front">
        {face && <div className="face-zone" data-audit="face" data-audit-group="front" data-audit-safe="off" style={face} />}
        {plan.captions.map((caption) => (
          <CaptionView key={caption.id} caption={caption} />
        ))}
        {plan.overlays.map((planned) => (
          <CardView key={planned.id} planned={planned} />
        ))}
      </div>
      <div className="layer" data-stage-layer="scenes">
        {plan.scenes.map((planned) => (
          <SceneView key={planned.id} planned={planned} format={format} lang={plan.lang} theme={theme} meals={meals} />
        ))}
      </div>
      <div className="layer" data-stage-layer="fx">
        {plan.overlays.map((planned) => (
          <FlashView key={planned.id} planned={planned} />
        ))}
        {plan.scenes.map((planned) => (
          <EnterEffect key={planned.id} planned={planned} />
        ))}
      </div>
    </div>
  );
}

const container = document.getElementById("app");
const input = window.__stageInput;
if (container) {
  if (input) {
    createRoot(container).render(<Stage input={input} />);
  } else {
    window.__stage = { ready: true, error: "The stage was opened without a plan. It is driven by the build command, not opened by hand." };
    createRoot(container).render(<p className="stage-error">{window.__stage.error}</p>);
  }
}
