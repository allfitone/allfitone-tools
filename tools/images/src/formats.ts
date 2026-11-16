/**
 * The canvases a post can be rendered to.
 *
 * A format is a size plus the area the network leaves free of its own interface. Templates
 * lay out inside that safe area and only the ground bleeds to the canvas edge, so the same
 * slide is recomposed per format rather than scaled.
 *
 * None of the networks publishes these margins as a pixel spec. The values below follow the
 * guidance most widely repeated in November 2026 and were not confirmed against a real upload;
 * post a test slide before trusting a new format, and correct the inset here if it is wrong.
 */

export type Network = "instagram" | "tiktok" | "linkedin";

export type FormatId =
  | "instagram-feed"
  | "instagram-portrait"
  | "instagram-story"
  | "tiktok-photo"
  | "linkedin-square"
  | "linkedin-portrait"
  | "linkedin-document";

export interface SafeArea {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Format {
  id: FormatId;
  network: Network;
  label: string;
  width: number;
  height: number;
  safe: SafeArea;
  /** One PNG per slide, or one PDF holding every slide as a page. */
  output: "png" | "pdf";
}

const margin = 72;
const even: SafeArea = { top: margin, right: margin, bottom: margin, left: margin };

export const formats: Record<FormatId, Format> = {
  // The profile grid crops a 4:5 post to a centered 3:4, about 34px off each side.
  "instagram-feed": {
    id: "instagram-feed",
    network: "instagram",
    label: "Instagram feed",
    width: 1080,
    height: 1350,
    safe: even,
    output: "png",
  },
  // The feed's taller post, and the shape the profile grid shows: nothing of it is cropped there.
  "instagram-portrait": {
    id: "instagram-portrait",
    network: "instagram",
    label: "Instagram portrait",
    width: 1080,
    height: 1440,
    safe: even,
    output: "png",
  },
  // The account row covers the top and the reply bar the bottom.
  "instagram-story": {
    id: "instagram-story",
    network: "instagram",
    label: "Instagram story",
    width: 1080,
    height: 1920,
    safe: { top: 250, right: margin, bottom: 340, left: margin },
    output: "png",
  },
  // The caption covers the bottom and the action column the right edge.
  "tiktok-photo": {
    id: "tiktok-photo",
    network: "tiktok",
    label: "TikTok photo",
    width: 1080,
    height: 1920,
    safe: { top: 150, right: 150, bottom: 480, left: margin },
    output: "png",
  },
  "linkedin-square": {
    id: "linkedin-square",
    network: "linkedin",
    label: "LinkedIn square",
    width: 1080,
    height: 1080,
    safe: even,
    output: "png",
  },
  "linkedin-portrait": {
    id: "linkedin-portrait",
    network: "linkedin",
    label: "LinkedIn portrait",
    width: 1080,
    height: 1350,
    safe: even,
    output: "png",
  },
  // LinkedIn shows a multi-page PDF as a swipeable carousel.
  "linkedin-document": {
    id: "linkedin-document",
    network: "linkedin",
    label: "LinkedIn document",
    width: 1080,
    height: 1350,
    safe: even,
    output: "pdf",
  },
};

export const formatIds = Object.keys(formats) as FormatId[];

export function isFormatId(value: unknown): value is FormatId {
  return typeof value === "string" && value in formats;
}
