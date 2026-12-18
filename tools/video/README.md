# Video

Composes Allfit One's videos for Instagram, TikTok and LinkedIn from a recipe. One
engine covers three kinds of video:

- **Motion graphics**: type, figures and product mockups, with no footage at all.
- **A person to camera**: a take is cut, captioned and dressed with overlays.
- **People in the shot**: clips cut to the beat, with overlays and scenes between them.

The tool composes, mixes and renders. It does not write copy, pick music or publish.

Colours, type, logos and mockups come from the design system through
`packages/brand-kit`. When the brand changes, update the pinned design-system version
and render again; nothing about the brand is written in this tool. How things move,
how captions look and how the mix is balanced live in one file, `style/theme.json`.

## Setup

From the repository root, `npm install` and `npx playwright install chromium`.
ffmpeg and ffprobe must be on the PATH.

Motion graphics and clips need nothing else. A take to camera also needs the Python
environment that transcribes it and cuts the person out. It belongs to the whole
repository and is set up once; see [`packages/models`](../../packages/models/README.md).

`npm run video doctor` says what this machine has and what is missing.

## Where things live

Recipes and code are in the repository. Everything heavy is in the studio folder,
outside it:

```text
tools/video/videos/<date>-<name>/video.json    the recipe
tools/video/style/theme.json                   motion, captions, cut and sound settings

D:\Allfit One\studio\video\
  footage/               takes and clips, as they came off the camera; only ever read
  music/                 tracks, each with <track>.license.txt beside it
  sfx/                   optional: a file named after an effect replaces the built-in one
  assets/                pictures a filmed screen shows, each with what was read from it
  references/            videos whose pace or look a piece should match; the engine never reads it
  work/<video>/          one numbered folder per pass, safe to delete
    01-prepare  02-transcribe  03-cut  04-captions  05-matte  06-build  07-sound  08-render
  exports/<video>/       what gets published
```

The studio is `../../studio/video` from the repository. Another path goes in the
`ALLFITONE_VIDEO_STUDIO` variable or in `tools/video/studio.local.json`
(`{ "studio": "E:\\video" }`), which is not committed.

`exports/<video>/` holds, for each format, `<video>-<format>.mp4`, the same without
music (`-no-music.mp4`) and a cover frame (`-cover.png`), plus `caption.txt` and,
for a take, `captions.srt`.

## Use

Run from the repository root. `npm run video status <video>` shows where each pass of
a video stands and what to run next.

### Motion graphics

```bash
npm run video new portable-history        # videos/<today>-portable-history/video.json
npm run video check                       # validate every recipe, no browser needed
npm run video snapshot <video>            # build, then save the settled frames as images
npm run video preview <video>             # build with sound and open the live player
npm run video render <video>              # build, mix and export every format
```

`--format=vertical` limits a build or render to some formats, and `--draft` renders
faster and rougher, for checking timing.

### A person to camera

```bash
npm run video new gym-switch --kind=take  # then name the take in the recipe
npm run video prepare <video>             # upright, 1080 x 1920, 30 fps
npm run video transcribe <video>          # every word, timed (Whisper, on the GPU)
npm run video cut <video>                 # proposes what to remove; cuts nothing yet
npm run video approve <video> cut         # after reading work/<video>/03-cut/cut.json
npm run video captions <video>
npm run video approve <video> captions    # after reading 04-captions/captions.json
npm run video matte <video>               # only if the recipe sets text behind the person
npm run video render <video>
```

Two passes stop for a person on purpose. The cut lists every stretch it would drop
and why (a pause, dead air, a sentence started twice); change `keep` on any segment
before approving. The captions come from a transcript, and a transcript mishears
names: fix the `text` of a caption, never the words it covers.

A recipe can time things on the take's words (`{ "word": "gimnasio" }`) only after
the cut is approved, because that is when the words have their final times.

An `insert` cuts away from the take to another shot for a while, as the person names what
it shows, and back: `{ "type": "insert", "at": { "word": "gimnasio" }, "duration": 1.2,
"file": "C0412.MP4", "from": 3.5 }`. The voice and the captions carry on over it. `from`
is the second of the shot to start at, and `focus` the point kept in frame when it is
cropped: upright, as with a clip, and again by a 4:5 or 1:1 format, which shows a band of
the upright shot. The build cuts each shot to its window and keeps it in
`work/<video>/06-build/inserts/`, so a rebuild only cuts what changed. Two inserts may
not overlap, and a push in moves the person, never the shot. `snapshot` saves the first
frame of each insert beside the settled ones, and the cover is never taken from it.

### People in the shot

```bash
npm run video new morning-class --kind=clips
npm run video prepare <video>             # trims each clip to its beats and joins them
npm run video render <video>
```

## A recipe

```json
{
  "lang": "es",
  "formats": ["vertical", "portrait", "square"],
  "music": { "file": "track.mp3" },
  "scenes": [
    { "type": "slam", "hits": [["Cambias"], ["de"], ["gimnasio."]], "hold": { "beats": 2 } },
    { "type": "figure", "tone": "signal", "enter": "wipe", "value": 184, "label": "Sesiones registradas", "duration": { "beats": 8 } },
    { "type": "signoff", "tone": "void", "enter": "flash", "line": ["Lo que entrenas", "es tuyo."], "duration": { "beats": 8 } }
  ],
  "caption": "Text published with the video."
}
```

- **`formats`**: `vertical` (1080 x 1920, with the safe area Reels and TikTok leave),
  `portrait` (1080 x 1350) and `square` (1080 x 1080). Each is composed again from
  the same recipe, not cropped from another.
- **`music`**: a file in the studio's `music/` folder. Its beats are detected once and
  kept beside it. The video starts on the first beat at or after `start`. Without
  music, give `"tempo": { "bpm": 128 }`; with both, the tempo wins. With
  `"untouched": true` the track is the video's sound as it was delivered: from its
  first sample to its last, at its own level, with no fade, no effects over it and no
  master. The video has to last at least as long as the track, and the effects are
  heard only in the export without music.
- **`footage`**: `{ "kind": "take", "file": "take.mp4", "face": { "x": 0.3, "y": 0.18, "width": 0.4, "height": 0.22 } }`
  or `{ "kind": "clips", "clips": [{ "file": "a.mp4", "from": 2, "duration": { "beats": 4 } }] }`.
  `face` is where the face sits in the vertical frame, as fractions; nothing set on the
  footage may cover it, in any format.
- **`vocabulary`**: names the transcription should recognise, besides the brand's own.
- **`cover`**: the moment exported as the cover. Defaults to the first settled frame.

### One clock

Every moment is seconds, a beat of the music or a word of the take, and every length
is seconds or beats:

| Written as | Means |
| --- | --- |
| `2.5` | second 2.5 |
| `{ "beat": 8, "offset": -0.1 }` | a tenth of a second before beat 8, counted from 0 |
| `{ "word": "gimnasio", "nth": 2, "edge": "end" }` | the end of the second "gimnasio" said |
| `{ "beats": 4 }` | four beats long |

A scene without `at` starts where the one before it ends.

### Scenes

Scenes fill the frame. Each takes a `tone` (`void`, `chalk` or `signal`), except
`spotlight` and `macro`, which are always the dark, and may set how it arrives with `enter`: `cut`,
`flash`, `wipe` or `whip`.

| Scene | Shows | Fields |
| --- | --- | --- |
| `slam` | Words that land one per hit, each on its own ground | `hits`, `every`, `hold`, `tones` |
| `phrase` | A sentence built a word at a time, which stays | `lines`, `every`, `hold` |
| `statement` | A headline and a line under it | `title`, `body`, `duration` |
| `versus` | One value at full size against a list | `keep`, `leave`, `duration` |
| `product` | A product mockup with its data arriving | `title`, `body`, `mockup`, `person`, `duration` |
| `screens` | Several mockups in one shot, each in front of the last | `screens` (each a `title`, `body`, `mockup`, `person`), `every` |
| `chips` | Rows of short labels crossing the frame, one of them lit | `title`, `items`, `highlight`, `duration` |
| `figure` | A number that counts up to its value | `value`, `from`, `unit`, `label`, `duration` |
| `spotlight` | The phone alone in the dark, filmed in two shots, or three when its screen acts | `mockup` (a phone screen, and for the session the `moments` it may place itself) or `meal` (a picture in the studio's `assets`, and the `hour` it is taken at), `duration` |
| `macro` | One screen filmed from very close in the dark, while it does one thing | `subject` (`set`, `meal`, `progress` or `opening`), for a meal its `meal` and `hour`, `duration` |
| `pair` | Two phones side by side under a headline, each with its screen at work | `title`, `body`, `phones` (two, each a `mockup` or a `meal` with its `hour`), `duration` |
| `signoff` | The logo, a closing line and the handle | `line`, `handle`, `duration` |

### Overlays

Overlays sit on footage.

| Overlay | Does | Fields |
| --- | --- | --- |
| `card` | A panel of text clear of the face | `at`, `duration`, `title`, `place` |
| `behind` | Type set behind the person | `at`, `duration`, `text` |
| `punch` | A push in on the footage | `at`, `duration`, `scale` |
| `flash` | A flash of the brand colour, for a cut | `at` |
| `insert` | A shot from `footage/` that covers a take while the voice goes on | `at`, `duration`, `file`, `from`, `focus` |

A headline is a list of lines; the author decides every break and the engine sets the
size. `"mute": true` on a scene drops its sound effects.

Three things the scenes do on their own:

- In a `phrase`, the word that has just landed sits on the brand's plate and gives it up
  when the next one lands. The last word keeps it.
- In `screens`, the mockup that leaves the stage stays behind the one that takes it:
  smaller, dim and out of focus, with one side showing.
- A mockup that marks a `scroll` part and whose focus falls outside the safe area scrolls
  until the focus is inside. The Allfit Space phone is a capture of the app and does not
  scroll.

## What the engine checks

`build` refuses a video it would not publish. In a browser, at every moment where the
frame has settled, in every format: nothing leaves the safe area, no text is cut off,
nothing overlaps, and nothing covers the face, measured at the hardest push in. The
renderer's own linter runs on each composition as well.

One mix serves every format, so `build` also refuses a video whose formats disagree on
when something happens.

`check` applies the brand's copy rules to everything a recipe publishes, and fails
when a track has no licence file beside it.

`spotlight` is the one scene that is filmed instead of built. The phone is an object in
a dark room: it has a body, a band that catches the light, and a screen exposed the way
a camera would expose it, so what the light leaves is black and what is bright glows. In
the first shot the camera starts low over the phone lying back, comes up it and backs
away until it stands whole, while the pool of light crosses the screen to what that
screen is there to show and opens over it. The second shot cuts in close from one side,
with the display's own pixels showing and everything off the plane of focus soft. It
carries no copy: put a `statement` or a `signoff` after it.

`macro` is the spotlight's lens brought almost onto the glass: a teaser of one thing the
app does, a few seconds long, on the same phone in the same dark. The lens is short, so
what is near it is large and what is far is small; it looks at the screen from a slant,
keeps one band of it in focus and drifts for as long as the shot lasts, cut while still
moving. Each subject is a screen the kit draws live and the one thing it does. `set`: a
set of the session is ticked, in one shot. `meal`: the photo of a plate is taken at the
top of the phone and, after a cut, answered with its calories from the other side.
`progress`: the week's volume adds up along its line on «Progreso» while the figure
over it counts; the lens follows the head of the line from close, backing away until
the whole week stands, and then closes in again as the last point beats. That screen is
part of Allfit Pro, and the kit draws only its top, so it is filmed and never shown
whole. `opening`: the screen the app opens on, where the mark fills with liquid; the
lens climbs the mark with the liquid's surface, from close, and backs away as it
lands, until the whole mark stands over the product's name. The rise takes longer
than in the app, which fills its mark in a second and a half, so that there is
something to follow. A macro carries no copy and no logo beyond what its screen
shows: put a `signoff` after it when a piece needs one.

`pair` is the one calm scene: a still piece come alive, for a feed where the others
would shout. After a breath of empty ground its copy comes up a piece at a time, the
lockup, each line of the headline and the body, and its phones one after the other, each
fading in as it rises. Once both stand they hover, one rising as the other comes down,
until the scene ends. Each phone then acts in its turn, with the screens the kit draws
live: a session has a set logged, and a meal is shot and answered. The phones fill the
safe width, and the top of each, down to where its screen answers, stands inside the
safe area; what is under that runs on, off the frame where the frame ends. It is silent
but for what its screens do, and it takes no music to work.

The theme places the cut, and what a filmed meal does, as shares of the scene. To music
or a tempo each of those moments moves onto the nearest beat, so the cut falls with the
track: choose where the track starts (`music.start`) and how many beats the scene lasts,
and a change in the music can land on the cut.

The session screen (`space-session`) is drawn live by the kit and acts while it is
filmed, in three takes: logging a set, resting from it, and the next set. While the
phone stands whole a set is logged: its box is checked, the scoreboard counts it, and
the rest it starts comes up under the list, counting down from the exercise's own. The
close shot cuts to that rest's last seconds, the number beating on each, until the ring
closes green over «¡A DARLE!». The third shot faces the scoreboard and the open exercise
while its last set is logged, and ends where the capture of that screen stands. Each cut
skips ahead in the session, and the clock and the rest say so: the rest is over exactly
its length after the set that started it. Everything the rest bar does is the app's
(`rest-bar.tsx`, `rest-lines.ts`); there is no capture of it, so it is checked against
the source alone. The other screens are their captures, 720 px wide: still, and in the
close shot as sharp as a capture allows.

The nearest beat is not always the one a track calls for: its entrance may come a beat
after the share the theme gives a set. So a recipe may place a session's moments itself,
all five, each as any moment of the recipe is written:
`"moments": { "log": { "beat": 8 }, "cut": { "beat": 12 }, "rested": { "beat": 16 }, "read": { "beat": 18 }, "next": { "beat": 20 } }`
is a set logged on the ninth beat, the cut to its rest, the rest over, the cut to the
tally and the next set logged. They have to follow one another inside the scene. The
rest still counts real seconds, so to music its last seconds beat on screen and are
heard only where one falls on a beat.

With `meal` instead of `mockup` the phone takes a meal from a photo, on a screen the kit
draws live from the app's source: the camera frames the plate, the photo is taken while
the camera backs away, a line sweeps it while it is recognised, and the answer arrives in
the close shot, a label on each food and the meal's energy and macros on a card. A meal
has a third shot, and the answer has more of the scene than the wait for it: the camera
cuts once more and faces the card to read it, the total, the macros and each food with
its energy, in a deeper focus and with the light on the figures. A meal with more foods
than its card holds is read from the moment it is answered, with no shot on the labels
(the app gives them room for four, and more lie over one another): the card hangs from
the top of the safe area with what stands over it out of focus, and the list is gone down
in flicks, as a thumb would, until its last food is in. `meal` names a picture in the
studio's `assets` folder, without its extension:

```text
assets/fries-beef-guacamole.jpeg               the photo
assets/fries-beef-guacamole.recognition.json   what the app's recogniser answered for it
```

Every food and figure on the screen is read from that answer; a recipe cannot state
one, and a picture without its answer stops the build. The tool never asks the
recogniser itself: a person runs the photo through it once and saves what it said. The
answer is shown as the app shows foods its catalogue does not hold, each as the model's
estimate, marked «IA»; the app would show the catalogue's own figures for a food it
matched. There is no capture of this screen to compare it with, so it is checked
against the source alone, and the hand that frames the plate and presses the shutter is
the one move on it that is not the app's.

`hour` is the hour on the phone while it films the meal, as `"12:30"`, of twenty-four.
The header names the meal the app suggests at that hour (breakfast before eleven, lunch
before four, a snack before seven, then dinner) and the button saves that meal. Without
it the hour is 9:41 at night, the one in the capture the status bar is borrowed from; at
any other, the status bar's clock is set in the screen's own type.

`render` prints the loudness of each exported file, measured on the file itself.

## The theme

`style/theme.json` is validated on every run. What its sections hold:

- **`formats`**: sizes and safe areas.
- **`motion`**: one entry per move (`slam`, `punch`, `whip`, `rise`, `pulse`, `shake`,
  `flash`, `wipe`, `roll`, `zoom`, `insert`, `settle`, `dive`, `recede`, `scroll`, `drift`)
  with its size, duration and ease. The house rule is that motion behaves like a drum: it
  starts on its cue, is fastest at its first frame and settles. Nothing eases in or
  fades up. The exceptions never settle at all: `drift`, the slow slide of a row of
  chips; `insert`, the push in on a shot the take cuts away to, which reaches its
  `scale` as the shot ends; and the camera of a `spotlight`, whose entry holds the lens (as a multiple of
  the frame's width), how large the phone is laid out so the close shot stays sharp
  (`layout`), its depth, where the cut falls, where each shot starts (`rise`, as a
  multiple of the phone standing whole; `close`, whose `width` is the phone's in frame
  widths, so every format reads the same lines of the screen and a taller one sees
  further down it), how far the close shot pushes (`push`), where the light lies and
  how far it opens, the glow, the plane of focus, the grain, a session's own moments
  (`session`, as shares of the scene: `log`, when the first set is logged; its own
  `cut`; `left`, the seconds of rest left as the close shot opens; `skip`, the seconds
  of the session the last cut leaves out; and `read`, the shot that faces the tally, as
  a meal's, with when the next set is logged, `log`; that shot is never closer than
  shows the whole tally in the format),
  and a meal's own moments (`meal`, as shares of the scene: `shoot`, when the photo is
  taken; its own `cut`; `found`, when the answer arrives, kept after the cut so it
  lands in the close shot; and `read`, the shot that faces the answer, with when it
  starts (`at`), the phone's `width` in frame widths, where it stands and how it is
  turned, how far over the figures the light lies (`light`), how far it opens and, for
  a long list, how far over the safe area's top the card's edge stands (`head`); and
  `scroll`, for a list longer than its card: how long its top is read first (`wait`), the
  gap between flicks (`every`) and how many there are at most). A `macro` has a lens
  of its own, shorter, with the phone's `depth`, the `glow` and the `grain`, and for
  each subject its shots and its moments as shares of the scene (`set`: the `tap`;
  `meal`: `shoot`, `cut` and `found`; `progress`: when the line is whole, `drawn`, and
  the `pulses` of its last point; `opening`: when the mark is full, `filled`). A shot says where the lens starts and ends (`from`,
  `to`: the phone's `width` in frame widths and at most `tall` frame heights, the point
  of the screen it looks at as shares of the screen, `x` and `y`, which stays at the
  middle of the safe area, and how the phone is turned, `pitch`, `yaw` and `roll`), the
  `ease` of the move, the band in `focus` (its `angle`, where it lies from the point
  looked at and where it ends, `at` and `to`, in frame widths, how deep it is and how
  many times deeper it ends, `grow`, for a lens that backs away) and
  the `light` (where its pool lies on the screen, `at` and `to`, and how far it
  `open`s). The shot that follows the line of `progress` takes `power2.inOut`, the pace
  the line is drawn at, so the head stays where the lens has it; the liquid of
  `opening` takes the pace of the shot that follows it, for the same reason. A macro's
  phone slides inside a box that turns about its own middle, because a timeline cannot
  move the point an element turns about: a tween that states two of them is refused.
  One more stands
  outside the rule on purpose, `pair`, whose pieces fade up as they rise: the empty
  ground it opens on (`wait`), how its `copy` and each `phone` surface (how far each
  comes up, for how long, how long it fades and how long after the piece before it), the
  hover (`float`: how far, from when, and the seconds of one full wave) and when its
  screens `act`, as shares of the scene (`first`, then `every` for the next phone), with
  the `legs` of the line a meal waits for its answer.
- **`captions`**: words and characters per caption, the pause that ends one, size and
  height in the frame. A face that reaches that height pushes the captions under it.
- **`cut`**: the longest pause left in a take, the air kept around a cut, and the
  level under which the take counts as silent.
- **`sound`**: the master's loudness and peak; the voice clean-up; the music's level
  alone (`aloneDb`) and while someone speaks (`underVoiceDb`), how far it comes up in
  the gaps (`duckDb`) and how fast; the effects' level; and which effect each move
  plays (`cues`: `fill` is the tension that climbs while the opening's mark fills, and
  ends as it is full).

The effects (`impact`, `hit`, `sub`, `whoosh`, `riser`, `tick`, `glitch`) are
synthesised by the tool, so there is nothing to license. A file with one of those
names in the studio's `sfx/` folder is used instead.

## How it works

```text
recipe ─▶ plan ─▶ stage ─▶ composition ─▶ audit ─▶ render ─▶ mux with the mix
          clock    React     HTML + GSAP    Chromium   HyperFrames   ffmpeg
```

A recipe is resolved against the clock into a plan that says when everything starts
and ends. The stage is a React page that draws every scene at rest with the design
system. A headless browser freezes it into static HTML and CSS, and each scene's
motion, written as data, is compiled into one paused GSAP timeline. That composition
is what HyperFrames renders, frame by frame. Each motion names its sound, so the list
of effects comes out of the same score and is placed to the sample.

Text behind a person takes two stages: the layer behind is rendered alone with
transparency, ffmpeg lays it between the footage and the cut-out person, and the main
composition plays over the result.

## Dependencies

- **`hyperframes`** (Apache-2.0), pinned: renders an HTML composition to video frame by
  frame, which is what makes a render repeatable. It is younger than 1.0 and changes
  fast, hence the exact version. Its usage reporting is switched off on every call.
- **`gsap`**, pinned: the animation library a HyperFrames composition is driven by.
- **PyTorch and `openai-whisper`** (Python, in the environment of `packages/models`): the
  word-level transcript a take is cut and captioned on. Node has no equivalent that runs
  on the GPU.
- **RobustVideoMatting** (GPL-3.0): cuts the person out for text set behind them. The
  matte pass downloads its weights into the studio's `work/_models/` the first time. It
  runs as a separate program and must never be copied into this repository.

The scripts that run those two models are in `python/`. Nothing else here is Python.

## Verification

```bash
npm run typecheck
npm test
npm run check
npm run video snapshot <video>   # then look at the frames, in every format
```

Compiling is not verification: after a change to a scene, a move or the stage's
styles, build a video and look at the frames at every size.
