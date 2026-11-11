# Allfit One tools

Internal tools for Allfit One. Nothing here ships to users or runs in production.

Read [`AGENTS.md`](./AGENTS.md) before changing anything.

## Tools

| Tool | What it does |
| --- | --- |
| [`tools/images`](tools/images/README.md) | Composes still images from JSON with the design system: social media posts for Instagram, TikTok and LinkedIn |
| [`tools/video`](tools/video/README.md) | Composes videos from a recipe: motion graphics, a person to camera, or people in the shot |

## Setup

Node 22.18 or newer.

```bash
npm install
npx playwright install chromium   # used by tools/images and tools/video to render
```

`tools/video` also needs ffmpeg on the PATH. Cutting a person out of a take or a
photograph needs the Python environment of [`packages/models`](packages/models/README.md).

## Commands

Run from the repository root.

| Command | What it does |
| --- | --- |
| `npm run check` | Each tool's own validation |
| `npm run typecheck` | `tsc --noEmit` across the tools |
| `npm test` | Unit tests |
| `npm run images <command>` | The images tool; see its README |
| `npm run video <command>` | The video tool; see its README |

## Layout

```text
tools/      one folder per tool, each with its own package.json, README and commands
packages/   code two or more tools share: brand-kit (styles, mockups, copy rules, audit)
            and models (the Python environment and the matting model)
```

A tool is self-contained. It never imports from another tool: what two tools need
moves to `packages/`.

Product, architecture and brand documentation lives in `allfitone-docs`. The UI
library lives in `allfitone-design-system`; tools consume its published packages at
a pinned version.
