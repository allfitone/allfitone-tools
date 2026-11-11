# Social

Composes Allfit One's social media posts from JSON, with the design system, into
files ready to upload to Instagram, TikTok and LinkedIn.

The tool composes images. It does not write, translate or publish copy.

## Use

Run from the repository root.

```bash
npm run social new portable-history   # start posts/<today>-portable-history/post.json
npm run social preview                # live gallery while you edit
npm run social check                  # validate every post, no browser needed
npm run social render                 # export every post to tools/social/out/
npm run social render 2026-11-10-historial-portatil   # export one post
```

`render` writes one folder per post under `out/`, which is not committed:

```text
out/2026-11-10-historial-portatil/
  instagram-feed-01.png … -04.png
  instagram-story-01.png …
  tiktok-photo-01.png …
  linkedin-square-01.png …
  linkedin-portrait-01.png …
  linkedin-document.pdf        every slide as a page: LinkedIn shows it as a carousel
  caption-instagram.txt        one per network the post targets
  alt.txt
```

Images are exported at the canvas size. Pass `--scale=2` for double resolution.

## A post

One folder per post, named `<date>-<name>`, holding a `post.json`:

```json
{
  "lang": "es",
  "targets": ["instagram-feed", "tiktok-photo", "linkedin-square"],
  "slides": [
    { "template": "statement", "tone": "signal", "title": ["Cambias de", "gimnasio.", "¿Qué te", "llevas?"] }
  ],
  "caption": "Text that goes with the post.",
  "alt": "What the images show, for people who cannot see them."
}
```

- **`lang`**: `es` or `en`. A post is written in one language; it also sets the text
  inside the product mockups.
- **`targets`**: the formats to export, from the table below.
- **`slides`**: one slide is an image, several are a carousel. Each slide picks its own
  template and tone.
- **`caption`**: text, or an object with a caption per network
  (`instagram`, `tiktok`, `linkedin`).

A headline (`title`) is a list of lines. The author decides every line break; the
engine then sets the headline at the largest size its space allows.

### Formats

| Format | Size | Output |
| --- | --- | --- |
| `instagram-feed` | 1080 × 1350 | PNG per slide |
| `instagram-story` | 1080 × 1920 | PNG per slide |
| `tiktok-photo` | 1080 × 1920 | PNG per slide |
| `linkedin-square` | 1080 × 1080 | PNG per slide |
| `linkedin-portrait` | 1080 × 1350 | PNG per slide |
| `linkedin-document` | 1080 × 1350 | one PDF |

Each format has a safe area, the part the network does not cover with its own
interface. Content stays inside it and only the ground bleeds to the edge. The
networks do not publish these margins; the values in `src/formats.ts` follow common
guidance and were not confirmed against real uploads. Post a test slide before
relying on a format, and correct the inset there if it is off.

### Templates

| Template | Fields | Use it for |
| --- | --- | --- |
| `statement` | `title`, `body?` | A headline with nothing competing with it |
| `ledger` | `keep { label, value }`, `leave { label, rows[] }` | One large value against the record that answers it |
| `product` | `title`, `body?`, `mockup`, `person?` | A headline beside the product, shown working |

`mockup` is `space-session` (the Allfit Space phone), `studio-review` (the Allfit
Studio panel) or `fitness-id` (the Fitness ID card).

### Tones

`void` (brand ink), `chalk` (light) and `signal` (cyan). The mockups are always dark.

## What a render refuses

`check` and `render` stop with a message naming the field when a post:

- has a shape the engine does not know (unknown field, format, template or tone);
- writes "Allfit" on its own, "AllfitOne", or mentions Backoffice;
- uses hedging copy ("próximamente", "coming soon", "más adelante" and the like).

`render` also fails when a slide does not fit: text or an object leaving the safe
area, being cut off, or overlapping another piece. Shorten the copy or change the
template. Do not publish a slide that failed.

No rule can tell an invented figure, testimonial or price from a real one. That
check is the author's.

## How it works

`preview` and `render` serve the same page (`src/app`). `render` opens it in
Chromium at the exact canvas size and photographs it, so an export never differs
from the preview.

```text
posts/                 the content
src/
  cli.ts               new, check, preview, render
  post.ts              what a post is
  schema.ts            validates post.json
  brand-rules.ts       copy rules
  formats.ts           sizes and safe areas
  templates/           one composition per template, plus the shared canvas
  mockups/             the product mockups and the story they tell
  render/fit.tsx       sizes headlines and objects to their space
  render/audit.ts      finds what does not fit
  app/                 the page: preview gallery and render canvas
  styles/
```

A slide is recomposed for each format, not scaled: `fit.tsx` grows a headline until
its widest line reaches the margin and scales a mockup to its slot. Headlines are
aligned on their ink, and the leading opens only as far as that headline's accents
need.

The mockups in `src/mockups` were copied on purpose from `allfitone-landing-page`.
They are not shared: a post may need a different session than the landing shows.

## Design

Design work here uses the `frontend-design` skill, always: new templates, new
tones, and changes to existing ones. Look at the rendered PNG of every target
format before calling a template done; the type and the mockups behave differently
on a square and on a 9:16 canvas.

House rules, taken from the brand and the landings:

- Colours, type, radii and brand marks come from `@allfitone/react`. A template
  reads the tone (`--tone-*`) and never names a colour of its own.
- One emphasis per slide. One cyan thing per slide, or none.
- No labels above headings, no numbered markers, no decorative gradients or glows.
- Add a template when a post needs a composition the existing ones cannot give.
  Do not add a variant flag to an existing template.

## First run

```bash
npm install
npx playwright install chromium
```
