/**
 * Entry of the page that draws the posts. Without a `post` in the URL it is the preview
 * gallery; with one it is the bare canvas the renderer photographs.
 *
 * Stylesheet order matters: the design system as the shared kit loads it (layer order
 * first), then the kit's bridge, mockups and tones, then this tool's own styles.
 */

import "@allfitone-tools/brand-kit/styles/design-system.css";
import "@allfitone-tools/brand-kit/styles/bridge.css";
import "@allfitone-tools/brand-kit/mockups/mockups.css";
import "@allfitone-tools/brand-kit/styles/tones.css";
import "@allfitone-tools/brand-kit/styles/fit.css";
import "../styles/canvas.css";
import "../styles/gallery.css";

import { createRoot } from "react-dom/client";

import { Gallery } from "./gallery.tsx";
import { RenderPage } from "./render-page.tsx";

const params = new URLSearchParams(window.location.search);
const slug = params.get("post");
const container = document.getElementById("root");

if (container) {
  createRoot(container).render(
    slug ? <RenderPage slug={slug} formatId={params.get("format") ?? ""} slide={params.get("slide") ?? "1"} /> : <Gallery />,
  );
}
