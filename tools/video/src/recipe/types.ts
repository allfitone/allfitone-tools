/**
 * A video recipe: the `video.json` an author writes.
 *
 * One recipe covers three kinds of piece with the same parts. Without `footage` it is motion
 * graphics only and the scenes fill the whole running time. With a `take` a person talks to
 * camera and scenes, overlays and captions sit on that take. With `clips` several shots are
 * laid end to end under the same scenes and overlays.
 *
 * Every moment is written against one clock, as seconds, as a beat of the music, or as a
 * word of the take, and is resolved to seconds when the video is built.
 */

import type { Lang, Tone } from "@allfitone-tools/brand-kit/brand.ts";
import type { MockupKind } from "@allfitone-tools/brand-kit/mockups/data.ts";
import type { PhoneKind } from "@allfitone-tools/brand-kit/mockups/screens.ts";

export type { Lang, Tone, MockupKind, PhoneKind };

export type FormatId = "vertical" | "portrait" | "square";
export const formatIds: readonly FormatId[] = ["vertical", "portrait", "square"];

/** A headline, one string per line. The author decides where it breaks. */
export type Lines = string[];

/** The n-th beat of the music, counted from 0 at the start of the video. */
export interface BeatMoment {
  beat: number;
  offset?: number;
}

/** A word of the take: its position in the transcript, or its text and which occurrence. */
export interface WordMoment {
  word: number | string;
  nth?: number;
  edge?: "start" | "end";
  offset?: number;
}

export type Moment = number | BeatMoment | WordMoment;

/** A length of time: seconds, or a number of beats. */
export type Span = number | { beats: number };

/** How a scene arrives. Everything else about the motion comes from the theme. */
export type Enter = "cut" | "flash" | "wipe" | "whip";
export const enters: readonly Enter[] = ["cut", "flash", "wipe", "whip"];

interface SceneBase {
  /** Defaults to the end of the scene before it. */
  at?: Moment;
  enter?: Enter;
  /** Drops this scene's sound effects. */
  mute?: boolean;
}

/** Words that land one per hit, each on its own ground. */
export interface SlamScene extends SceneBase {
  type: "slam";
  hits: Lines[];
  /** Time between hits. Defaults to one beat. */
  every?: Span;
  /** How long the last hit stays. Defaults to `every`. */
  hold?: Span;
  /** Grounds the hits cycle through. Defaults to void, signal, chalk. */
  tones?: Tone[];
}

export interface StatementScene extends SceneBase {
  type: "statement";
  tone: Tone;
  title: Lines;
  body?: string;
  duration: Span;
}

/** One value at full size against the list that answers it. */
export interface VersusScene extends SceneBase {
  type: "versus";
  tone: Tone;
  keep: { label: string; value: string };
  leave: { label: string; rows: { label: string; value: string }[] };
  duration: Span;
}

/** A sentence built a word at a time. Each word lands marked and settles when the next one lands. */
export interface PhraseScene extends SceneBase {
  type: "phrase";
  tone: Tone;
  lines: Lines;
  /** Time between words. Defaults to one beat. */
  every?: Span;
  /** How much longer the finished sentence stays, on top of the last word's own `every`. */
  hold?: Span;
}

/** A product screen and the headline that goes with it. */
export interface Screen {
  title: Lines;
  body?: string;
  mockup: MockupKind;
  /** The person named in the mockup. Defaults to the mockup's own. */
  person?: string;
}

export interface ProductScene extends SceneBase, Screen {
  type: "product";
  tone: Tone;
  duration: Span;
}

/** Several screens in one shot: each arrives from the front while the last drops back behind it. */
export interface ScreensScene extends SceneBase {
  type: "screens";
  tone: Tone;
  screens: Screen[];
  /** How long each screen has the stage. */
  every: Span;
}

/** Rows of short labels crossing the frame under a headline, one of them lit at the end. */
export interface ChipsScene extends SceneBase {
  type: "chips";
  tone: Tone;
  title?: Lines;
  items: string[];
  /** The item that lights up. It must be one of `items`. */
  highlight?: string;
  duration: Span;
}

/** A number that counts up to its value. The author vouches for the figure. */
export interface FigureScene extends SceneBase {
  type: "figure";
  tone: Tone;
  value: number;
  from?: number;
  unit?: string;
  label: string;
  duration: Span;
}

/**
 * The phone alone in the dark, filmed: the camera comes up it and backs away until it stands
 * whole, while a pool of light crosses the screen, then cuts in close from one side. It has
 * no copy and no tone of its own: the dark is the scene. It films one thing: a screen of
 * the phone (`mockup`), or the phone taking a meal from a photo (`meal`).
 */
export type SpotlightScene = SpotlightBase & (SpotlightScreen | SpotlightMeal);

interface SpotlightBase extends SceneBase {
  type: "spotlight";
  duration: Span;
}

interface SpotlightScreen {
  /** One of the phone's screens. */
  mockup: PhoneKind;
  /** When a filmed session's moments fall, for a recipe that places them on its track itself. Left out, the theme places them. */
  moments?: SessionMoments;
  meal?: undefined;
}

/** The moments of a filmed session, in the order they come: a set is logged, the film cuts to its rest, the rest is over, the film cuts to the tally, the next set is logged. */
export const sessionMomentNames = ["log", "cut", "rested", "read", "next"] as const;
export type SessionMoments = Record<(typeof sessionMomentNames)[number], Moment>;

interface SpotlightMeal {
  /** A picture in the studio's `assets`, named without its extension, with the recogniser's answer for it beside it. */
  meal: string;
  /** The hour on the phone as it films the meal, «HH:MM» of twenty-four. The header names the meal the app suggests then. */
  hour?: string;
  mockup?: undefined;
  moments?: undefined;
}

/** What a macro films. Each names a screen and the one thing it does: a set of the session being logged, a meal taken from a photo, the week's volume adding up on «Progreso», or the mark filling as the app opens. */
export const macroSubjects = ["set", "meal", "progress", "opening"] as const;
export type MacroSubject = (typeof macroSubjects)[number];

/**
 * One screen filmed from very close in the dark: the lens almost on the glass and at a
 * slant, a band of the screen in focus and the rest soft, drifting while the screen does
 * one thing. Like the spotlight it has no copy and no tone: the dark is the scene. Only
 * the meal takes a picture from the studio's `assets`, and the hour it is taken at.
 */
export type MacroScene = MacroBase & ({ subject: Exclude<MacroSubject, "meal">; meal?: undefined; hour?: undefined } | { subject: "meal"; meal: string; hour?: string });

interface MacroBase extends SceneBase {
  type: "macro";
  duration: Span;
}

/** What one phone of a pair shows: a screen of the app, or a meal it takes from a photo, at an hour if one is given. */
export type PhoneShow = { mockup: PhoneKind; meal?: undefined } | { meal: string; hour?: string; mockup?: undefined };

/**
 * Two phones side by side under a headline, each with its screen at work. It is the one
 * calm scene, a still piece come alive: its copy and its phones come up as they fade in,
 * and the phones then hover, one rising as the other comes down, for as long as it lasts.
 */
export interface PairScene extends SceneBase {
  type: "pair";
  tone: Tone;
  title: Lines;
  body?: string;
  /** The left phone, then the right one. Each acts in its turn. */
  phones: [PhoneShow, PhoneShow];
  duration: Span;
}

export interface SignoffScene extends SceneBase {
  type: "signoff";
  tone: Tone;
  line?: Lines;
  handle?: string;
  duration: Span;
}

export type Scene = SlamScene | PhraseScene | StatementScene | VersusScene | ProductScene | ScreensScene | ChipsScene | FigureScene | SpotlightScene | MacroScene | PairScene | SignoffScene;
export type SceneType = Scene["type"];
export const sceneTypes: readonly SceneType[] = ["slam", "phrase", "statement", "versus", "product", "screens", "chips", "figure", "spotlight", "macro", "pair", "signoff"];

/** A panel of text under the person's chin. */
export interface CardOverlay {
  type: "card";
  at: Moment;
  duration: Span;
  title: Lines;
  /** Above the head or under the captions. Defaults to bottom. */
  place?: "top" | "bottom";
}

/** Type set behind the person. Needs the matte pass. */
export interface BehindOverlay {
  type: "behind";
  at: Moment;
  duration: Span;
  text: Lines;
}

/** A push in on the footage. */
export interface PunchOverlay {
  type: "punch";
  at: Moment;
  duration: Span;
  scale?: number;
}

export interface FlashOverlay {
  type: "flash";
  at: Moment;
}

/** A shot from the footage folder that covers the take for a while; the voice and the captions go on over it. */
export interface InsertOverlay extends Clip {
  type: "insert";
  at: Moment;
}

export type Overlay = CardOverlay | BehindOverlay | PunchOverlay | FlashOverlay | InsertOverlay;
export type OverlayType = Overlay["type"];
export const overlayTypes: readonly OverlayType[] = ["card", "behind", "punch", "flash", "insert"];

/** A region of the footage as fractions of its width and height. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One person talking to camera. The take is cut, transcribed and captioned. */
export interface TakeFootage {
  kind: "take";
  file: string;
  /** Where the face is, so nothing set on the footage covers it. */
  face?: Box;
  /** Defaults to true. */
  captions?: boolean;
  /** Set false to keep the take whole. Defaults to true. */
  cut?: boolean;
}

export interface Clip {
  file: string;
  /** Second of the source the clip starts at. Defaults to 0. */
  from?: number;
  duration: Span;
  /** The point kept in frame when the clip is cropped, as fractions. Defaults to the centre. */
  focus?: { x: number; y: number };
}

/** Several shots laid end to end. */
export interface ClipsFootage {
  kind: "clips";
  clips: Clip[];
  /** Whether the clips' own sound is kept under the music. Defaults to mute. */
  sound?: "mute" | "keep";
}

export type Footage = TakeFootage | ClipsFootage;

export interface Music {
  /** A file in the studio's `music/` folder. Its licence sidecar must sit beside it. */
  file: string;
  /** Second of the track to start from; the video starts on the first beat at or after it. Defaults to 0. */
  start?: number;
  /**
   * The track is the video's sound as it was delivered: from its first sample to its last,
   * at its own level, with no fade, no effects over it and no master.
   */
  untouched?: boolean;
}

export interface Recipe {
  lang: Lang;
  formats: FormatId[];
  music?: Music;
  /** The grid when there is no music yet, or to overrule the detected one. */
  tempo?: { bpm: number };
  footage?: Footage;
  scenes: Scene[];
  overlays?: Overlay[];
  /** Names the transcription should recognise, besides the brand's own. */
  vocabulary?: string[];
  /** The text published with the video. */
  caption?: string;
  /** The frame exported as the cover. Defaults to the first settled frame. */
  cover?: Moment;
}
