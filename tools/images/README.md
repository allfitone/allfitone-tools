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
npm run images matte IMG_2132 --people  # keep the people alone, without what they hold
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
| `instagram-portrait` | 1080 × 1440 | PNG per slide |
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
| `product-callout` | `title`, `giant?`, `body?`, `mockup`, `person?` | The product with the one piece of its screen that matters pulled out and drawn larger |
| `circled` | `title`, `circle`, `voice?`, `wall?`, `brand?` | A phrase alone on a worn ground, one of its lines circled by hand |
| `ledger` | `keep { label, value }`, `leave { label, rows[] }` | One large value against the record that answers it |
| `product` | `title`, `body?`, `mockup`, `person?` | A headline beside the product, shown working |
| `product-close` | `title`, `body?`, `mockup`, `person?` | The product from close, cut by the canvas, dissolving into the ground the copy stands on |
| `photo` | `photo`, `grade`, `title`, `body?` | A photograph graded to the brand, with the headline beside its subject |
| `photo-behind` | `photo`, `grade`, `title` | The same photograph with the headline set behind its subject |
| `photo-product` | `photo`, `grade`, `title`, `body?`, `mockup`, `person?` | The photograph's subject above, the product shown working below |
| `photo-mark` | `photo`, `grade`, `mark`, `tip?`, `height?`, `frame?` | The photograph and the brand's mark, and nothing else |
| `photo-line` | `photo`, `grade`, `title`, `at`, `frame?` | The photograph, one short line said quietly in its open air, and the mark under the line |
| `photo-poster` | `photo`, `grade`, `title`, `brand?`, `grain?`, `speed?`, `sweep?`, `frame?` | The photograph under film grain, the mark small at the top and one phrase large across the subject |
| `partner` | `tone`, `asset`, `title?`, `layout?`, `joint?`, `lockup?`, `size?` | The lockup beside another company's logo, and nothing else unless a line is written |
| `asset` | `tone`, `asset`, `title?` | Another company's logo alone on the brand's ground |

`mockup` is one of the Allfit Space phone's screens (`space-session`, `space-today`,
`space-history`, `space-food`), `studio-review` (the Allfit Studio panel) or
`fitness-id` (the Fitness ID card). The phone is the Space landing's: its frame round
a real capture of the app, in Spanish and with the app's own sample person, so `person`
changes nothing on it. A capture is 720 px wide; a phone drawn wider than that on the
canvas is soft.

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
<studio>/images/assets/partner-logo.svg     a logo that is not the brand's (see Assets)
<studio>/images/work/mattes/IMG_2132.png          its matte, written by `matte`
<studio>/images/work/mattes/IMG_2132.people.png   the people of it alone, written by `matte --people`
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

#### A photograph with the mark alone

`photo-mark` writes nothing: no headline, no tag, no lockup. `mark` says where the
brand's mark goes:

| `mark` | What it does |
| --- | --- |
| `behind` | Stands the mark in the middle of the canvas, as tall as the safe area, behind the people and over everything else, and steps the photograph back so the mark is the light in it. Needs the people matte |
| `over` | Stands the mark the same way, in front of everything, people too. Needs no matte |
| `sign` | Sets the mark small on the side of the canvas the subject leaves free |

The mark goes between the people and what they hold: over the barbell, the bench and the
room, behind the person. That takes a matte of the people alone, made once, after the
photograph's own:

```bash
npm run images matte IMG_2132
npm run images matte IMG_2132 --people
```

The matting model keeps whatever stands in front, a plate or a bench with the person. The
second command finds each person with a detector, draws their edge with an outliner, and
keeps the first matte only there. Its edge is then laid on the photograph's own, so the
mark meets the skin with no rim of background. Both models are downloaded into the studio
folder the first time. Look at the result: a limb in shadow can be cut short.

A flat shape with nothing around it reads as pasted on, so a mark set behind is drawn as
the light in the picture: it blooms a little into the air around it and reaches round the
edge of the people in front of it. Its colour and its shape stay the kit's.

A render fails when the people hide more than 45% of the mark's shape, or when the mark
leaves the safe area.

`height` says how tall the mark is, as a fraction of the photograph's height:
`"height": 0.6` is three fifths of it, so the mark is the same size beside the subject in
every format.

`tip` moves the mark off the middle: it says where its lower tip comes to rest, as
fractions of the photograph. `"tip": { "x": 0.31, "y": 0.7 }` rests it 31% across and 70%
down, and the mark stands from the top of the safe area down to that point, or as tall as
`height` says.

A photograph fills the canvas and is cropped to it. `"frame": "whole"` shows all of it
instead, for one that is already composed: as large as fits, with its outermost line drawn
out to the canvas past each edge the canvas outruns. That reads as more of the same ground
when the edge is empty, a studio wall or a sky; something that touches the edge is drawn out
into a streak, so look at it. Where the canvas is taller, the room opens past the emptier of
the top and the bottom.

`"frame": "width"` is for a photograph with something at its sides, an arm or a plate, that
can be neither cropped nor drawn out there: its sides stay at the canvas's, a shorter canvas
crops its height around the focus, and a taller one opens past the emptier of top and bottom.

#### A photograph with one quiet line

`product-callout` shows the product and, on a plate over it, the piece every mockup marks
as its focus, drawn larger. `"giant"` names one line of the title, written as it is
there, to set across the whole width; the other lines are set small. The tag sits beside
the sign-off, the ground ends in a second one torn like paper, and beside a phone a
hand-drawn arrow runs from the headline to the plate. When the piece lies too low to be
shown over its own place, a screen is scrolled up to it and a card is set smaller.

`circled` sets a phrase alone, large and flush left, in the body face at its heaviest and
in the case its author wrote it, on a black ground gone old (grain, dust, scratches).
`"circle"` names the line a hand circles in the accent colour, written as it is in
`"title"`; it has to be a line of its own. `"voice": "loud"` says the same phrase in the
headline face, in capitals, leaning, with the ring gone round twice. `"voice": "spray"`
paints that loud phrase on a wall: `"wall"` names a photograph of the photo library taken
straight on (bricks, say), which is repeated down the canvas between its own mortar lines
and darkened; the paint gets soft edges, a mist round it and a few drips, and the wall's
joints show through it. A wall needs the same notes file beside it as any photograph. The piece is unsigned unless `"brand"` says
`mark` or `lockup`, which stands at the top left.

`photo-poster` makes a poster of a photograph: it steps back into the dark, the mark
stands small at the top, and one phrase of at most three lines goes across the subject,
under the photograph's focus, in the poster face with its edges let go soft. Film grain
lies over all of it, type and mark included; `"grain"` says how much, from 0 to 1 (0.5
when left out). `mono` is the grade it was drawn for. `"brand": "lockup"` signs it with
the mark and the brand's name beside it instead of the mark alone.

`"speed"` sweeps the photograph the way a shot taken in motion is swept, from 0 (still,
the default) to 1, and `"sweep"` says which way: `across`, as a camera follows a runner,
or `down`, as a body drops under a bar. Part of the still photograph shows through, so
the subject stays a person; the phrase and the mark are never swept.

`photo-line` is for a photograph strong enough to carry the post: it says one short line,
small and in sentence case, in the photograph's open air, and signs it with the mark under
the line. No tag, no lockup, no body. `title` is the line, broken where the author breaks
it, four lines at most. `at` is where the middle of the line and the mark goes, as fractions
of the photograph: `"at": { "x": 0.21, "y": 0.27 }`. A render fails when the line touches
the photograph's focus or leaves the safe area. `frame` works as it does for `photo-mark`.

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

### Assets

The brand's own marks come from the design system and are never files. A logo that is
not the brand's, a partner's or a programme's, is an **asset**: it lives in the studio
folder, in `assets/`, and a slide names it by its file name without the extension.

```json
{ "template": "partner", "tone": "void", "asset": "partner-logo" }
```

`partner` sets the lockup and the asset side by side, the brand first, with a cross
between two logos. That is the whole slide; `title` adds one line under the row when the
two marks do not say it alone.
The asset is shown as its owner drew it: the engine does not redraw, recolour or cut it.
It only leaves out the empty margin of the file, and sizes the two marks by their
proportions so that a wide wordmark and a square emblem weigh the same. `tone` is `void`
or `chalk`; on `signal` the lockup's cyan would vanish.

`"layout": "stack"` sets the lockup over the asset instead of beside it, for a canvas
taller than the pair is wide; the marks are larger that way.

The pair is set as large as the canvas lets it. `"size": 0.85` brings both marks down
together to that share of it (0.5 to 1), for more air around them.

A slide may overrule the two things the engine decides: `"joint"` says what stands
between the two (`cross`, `rule` for a thin line, or `none`), and `"lockup": 0.8` brings the lockup down to that share
of its usual size (0.4 to 1) when it outweighs the asset. Both are the author's answer
to the asset's owner: check them against the owner's guidelines.

Both templates also take `"tone": "white"`, which no other template does. It is not a
tone of the brand: it is the ground most companies draw their logo for, and a logo with
black lettering reads on nothing darker.

`asset` sets the same file alone in the middle of the canvas, on any tone. The brand's own
mark is not on that slide, so the account that posts it and the caption say whose it is.

Ask the company for the file, and for the right one:

- **SVG** with its text converted to outlines, or a **PNG or WebP with a transparent
  ground**. A JPEG has no transparency, and live text in an SVG would be set in whatever
  face this machine has; both are refused.
- **the version drawn for the ground**: most logos come in one for dark grounds and one
  for light. A render fails when a quarter of the logo all but disappears on the tone.
- **large enough**: a PNG is never shown more than a tenth past its own width, so a
  small file gives a small logo, and the lockup beside it comes down with it. An SVG
  is sharp at any size.

An owner's brand rules often ask two things of the layout. They are written once, in a
file with the asset's name beside it, and every slide that shows the asset obeys them:

```json
{ "clear": 0.42, "badge": true }
```

- `clear` is the clear space kept on every side of the asset, as a fraction of its
  height. Nothing on the slide comes closer.
- `badge` is for a seal of membership or approval that its owner does not allow to be
  larger than the logo beside it. A badge is sized like any logo and then held to the
  area the lockup covers, and the cross is left out: a badge marks a membership, not a
  joint work.

The file is optional. Read the owner's guidelines before writing it, and before writing
the line: they usually also say how the programme or the company may be named.

No check can tell a logo with a box around it from a logo that is a box, so look at the
render: a file that brings its own ground shows it. Using another company's logo needs
that company's agreement and follows its own brand rules; that is the author's check.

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
  photos/              the studio's photographs and assets: where they are, how photographs are cropped and graded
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
