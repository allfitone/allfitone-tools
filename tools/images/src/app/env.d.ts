/// <reference types="vite/client" />

import type { RenderReport } from "./render-page.tsx";

declare global {
  interface Window {
    /** Set by the render page once a canvas is fitted and audited; read by the CLI. */
    __images?: RenderReport;
  }
}
