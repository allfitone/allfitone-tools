# brand-kit

What the tools in this repository share, so a brand change is made in one place.

| Module | What it holds |
| --- | --- |
| `styles/design-system.css` | The design system's tokens and styles plus the brand fonts, in the order the landings load them |
| `styles/bridge.css` | Tailwind, reading the design system tokens |
| `styles/tones.css` | The grounds a canvas can sit on: `void`, `chalk`, `signal` |
| `brand.ts` | The brand marks, re-exported from the design system |
| `mockups/` | The Allfit Space phone (the Space landing's frame round real captures of the app, in `mockups/captures/`; its session screen can also be drawn live, `session.tsx`, for a tool that makes it act, with the rest a logged set starts, and so can the screen that takes a meal from a photo, `meal.tsx`, which shows what the app's recogniser answered for that photo, and the top of «Progreso», `progress.tsx`, where the week's volume adds up along its line: only the volume card and the tiles, for a lens that stays on the chart, and the screen the app opens on, `opening.tsx`, where the mark fills with liquid: the design system ships that entrance for React Native only, so the liquid is laid out here over the design system's own outline of the mark, with its measures), the Allfit Studio review panel and the Fitness ID card |
| `copy-rules.ts` | The brand's copy rules that a pattern can hold |
| `audit.ts` | Checks that nothing an author wrote leaves the safe area, is cut off or overlaps |

This package is the only one that depends on `@allfitone/react`. To move every tool to a new
design system version, change the version here, run `npm install`, and render again.

A tool imports modules by path, with the extension:

```ts
import { BrandLockup } from "@allfitone-tools/brand-kit/brand.ts";
import "@allfitone-tools/brand-kit/styles/design-system.css";
```
