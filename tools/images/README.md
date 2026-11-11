# Images

Composes Allfit One's still images from JSON, with the design system. Today that means
social media posts: files ready to upload to Instagram, TikTok and LinkedIn.

The tool composes images. It does not write, translate or publish copy.

## Use

Run from the repository root.

```bash
npm run images new portable-history   # start posts/<today>-portable-history/post.json
npm run images preview                # live gallery while you edit
npm run images check                  # validate every post, no browser needed
npm run images render                 # export every post to tools/images/out/
npm run images render 2026-11-10-historial-portatil   # export one post
npm run images matte IMG_2132         # cut the people out of a photograph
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
| `product-close` | `title`, `body?`, `mockup`, `person?` | The product from close, cut by the canvas, dissolving into the ground the copy stands on |
| `photo` | `photo`, `grade`, `title`, `body?` | A photograph graded to the brand, with the headline beside its subject |
| `photo-behind` | `photo`, `grade`, `title` | The same photograph with the headline set behind its subject |
| `photo-product` | `photo`, `grade`, `title`, `body?`, `mockup`, `person?` | The photograph's subject above, the product shown working below |

`mockup` is `space-session` (the Allfit Space phone), `studio-review` (the Allfit
Studio panel) or `fitness-id` (the Fitness ID card).

Every template also takes `tag`: a label of at most 28 characters set over the copy
in the tone's accent, saying what kind of piece this is (`"tag": "Allfit Space"`).

`product` shows the whole object; `product-close` shows the top of it at a size its
text can be read at. The less the slide says, the more of the object stays whole: a
tag, each line of the headline and a body all take from it.

### Tones

`void` (brand ink), `chalk` (light) and `signal` (cyan). The mockups are always dark.

### Photographs

Photographs are heavy and belong to the people in them, so they live outside the
repository, in the studio folder. A slide names one by its file name without the
extension:

```json
{ "template": "photo", "photo": "IMG_2132", "grade": "mono", "title": ["Cada serie", "cuenta."] }
```

```text
<studio>/images/raw/IMG_2132.PNG            the photograph, as it came
<studio>/images/raw/IMG_2132.json           its notes
<studio>/images/work/mattes/IMG_2132.png    its matte, written by `matte`
<studio>/images/work/_models/               the matting model
<studio>/images/references/                 pieces whose look a post should match; the engine never reads it
```

The notes hold the photograph's **focus**: the box that has to stay in the frame and
that nothing may cover, such as a face or a grip on a bar. It is written once, in
fractions of the photograph from its top left corner:

```json
{ "focus": { "x": 0.24, "y": 0.47, "width": 0.4, "height": 0.23 } }
```

From the focus the engine decides three things, for each format on its own:

- **The crop.** The photograph fills the canvas and the focus stays inside it.
- **Where the copy goes.** Above the focus or below it, whichever has more of the
  photograph left over. The crop then moves the focus towards the other edge.
- **The exposure.** The photograph is read with a lean towards its focus.

A tight focus leaves more room for the headline; a generous one shows more of the
subject. A headline that still does not fit beside the focus fails the render.

A **grade** is to a photograph what a tone is to a flat ground:

| Grade | What it does |
| --- | --- |
| `natural` | Leaves the photograph as it came; only the copy's ground is the brand's |
| `ink` | Keeps the photograph's colour, held back, between the brand's ink and its chalk |
| `mono` | Sets it in two values: ink for black, chalk for white |
| `signal` | Sets it in ink and the cyan signal |

Photographs come from different days and lights, so every graded one is first
levelled against its own histogram (its darkest part to black, its brightest to
white, its average to the grade's exposure) and only then mapped to the grade's
colours. The grades are defined in `src/styles/canvas.css` as `--grade-*` and read
the design system's colours.

#### A headline behind the subject

`photo-behind` sets the headline across the top of the photograph and lays the
subject, cut out, back over it, so the person stands in front of the type. The crop
keeps the subject low, and the headline ends a little below where the subject begins:
the subject clips the feet of the last line and no letter is lost.

The photograph needs a matte, made once:

```bash
npm run images matte IMG_2132
```

This runs the matting model of [`packages/models`](../../packages/models/README.md),
which needs its Python environment and ffmpeg on the PATH. Look at the result in the
preview: a matte can miss a hand or keep a piece of the background.

A render fails when the subject hides more than 35% of a line or 20% of the headline.
Break the lines differently, shorten the headline, or use `photo` for that photograph.

The studio is the `studio/images` folder beside the code. Set
`ALLFITONE_IMAGES_STUDIO`, or write `{ "studio": "<path>" }` in
`tools/images/studio.local.json`, when it is somewhere else. `check` validates a
photo slide's shape without the studio; `render` needs the photograph, its notes and,
for `photo-behind`, its matte.

Before publishing a photograph, its author confirms what no check can: that the
people in it agreed to this use, and that no other brand's logo is in the frame.

#### A photograph with the product

`photo-product` keeps the subject at the top of the canvas, lets the photograph
dissolve into the brand's ink under it, and stands the product there with the copy.
The layout follows the mockup's shape, not its name:

| Shape | Where it goes |
| --- | --- |
| phone | Beside the copy, hanging from the top of the ground and running off the canvas |
| panel | Under the headline, across the width |
| card | Under the headline when there is room, standing beside the copy when there is not |

The subject and the product share one canvas, so a close-up leaves little room in a
short format. A render fails when the product would span less than 70% of the width
lying under the headline, or less than 36% standing beside it. A panel under a
close-up does not fit a square; a phone fits every format.

### Mockups

The mockups are drawn in `packages/brand-kit` and are expected to change. A template
knows a mockup only by its shape, so:

- **a new mockup** is a component and a name in `packages/brand-kit/src/mockups`, and
  one entry in `src/templates/mockup.tsx` saying which shape it has;
- **a redrawn mockup** changes nothing here: objects are scaled to their slot, and the
  audit measures them against the canvas, not against their own size;
- **a retired mockup** is removed from the kit; the compiler then asks for its entry
  to go, and `check` names every post that still uses it.

Render the posts again after any of the three and look at the images.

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
  templates/mockup.tsx the mockups a slide can show, by shape
  render/audit.ts      finds what does not fit
  photos/              the studio's photographs: where they are, how they are cropped and graded
  app/                 the page: preview gallery and render canvas
  styles/
```

A slide is recomposed for each format, not scaled: the kit's `fit.tsx` grows a headline until
its widest line reaches the margin and scales a mockup to its slot. Headlines are
aligned on their ink, and the leading opens only as far as that headline's accents
need.

The mockups, the fitting and the copy rules live in `packages/brand-kit`, shared
with `tools/video`. The mockups were copied on purpose from `allfitone-landing-page`
and are not shared with it: a post may need a different session than the landing shows.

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
