/**
 * The scenes and overlays as markup, drawn at rest.
 *
 * Each view lays out the last frame of its scene: everything in place, nothing moving. The
 * pieces that move carry a `data-part` name, which `motion.ts` animates, and the pieces an
 * author wrote carry `data-audit`, which the audit measures against the safe area.
 *
 * - `slam`: one word or short line per hit, each on its own ground.
 * - `phrase`: a sentence that builds a word at a time and stays.
 * - `statement`: a headline and nothing to compete with it.
 * - `versus`: one value at full size against the list that answers it.
 * - `product`: a headline and the product, shown working.
 * - `screens`: several of those in one shot, each in front of the last.
 * - `chips`: rows of labels crossing the frame, one of them lit.
 * - `figure`: a number that counts up to its value.
 * - `spotlight`: the phone alone in the dark, filmed by a camera.
 * - `macro`: one screen filmed from very close in the dark, while it does one thing.
 * - `pair`: two phones side by side under a headline, each with its screen at work.
 * - `signoff`: the brand, to close.
 */

import { BrandLockup, BrandLogo } from "@allfitone-tools/brand-kit/brand.ts";
import { FitBox, FitText } from "@allfitone-tools/brand-kit/fit.tsx";
import { mockupCopy, mockupShapes } from "@allfitone-tools/brand-kit/mockups/data.ts";
import type { Meal } from "@allfitone-tools/brand-kit/mockups/meal.ts";
import { FitnessIdCard, MealPhone, OpeningPhone, ProgressPhone, SpacePhone, StudioReviewMockup } from "@allfitone-tools/brand-kit/mockups/mockups.tsx";
import { phoneScreens } from "@allfitone-tools/brand-kit/mockups/screens.ts";
import type { CSSProperties, ReactNode } from "react";

import { wordsOf } from "../recipe/plan.ts";
import type { PlannedCaption, PlannedOverlay, PlannedScene } from "../recipe/plan.ts";
import type { ChipsScene, FigureScene, Lang, MacroScene, PairScene, PhoneShow, PhraseScene, ProductScene, Screen, ScreensScene, SignoffScene, SlamScene, SpotlightScene, StatementScene, Tone, VersusScene } from "../recipe/types.ts";
import type { Format, Theme } from "../theme/theme.ts";
import { dealChips } from "./chips.ts";
import { odometer } from "./odometer.ts";
import { macroLayout, macroShots, phoneHeight, standingWidth } from "./rig.ts";

interface ViewProps<T> {
  planned: PlannedScene;
  scene: T;
  format: Format;
  lang: Lang;
  theme: Theme;
  /** The meals the scenes film, by name. */
  meals: Record<string, Meal>;
}

const slamTones: Tone[] = ["void", "signal", "chalk"];

function Shell({ planned, tone, children }: { planned: PlannedScene; tone?: Tone; children: ReactNode }) {
  return (
    <section className="scene" id={planned.id} data-owner={planned.id} data-scene={planned.scene.type} data-tone={tone}>
      <div className="scene-body" id={`${planned.id}-body`}>
        {children}
      </div>
    </section>
  );
}

/** The brand, once per scene. On the cyan ground the lockup would vanish, so the mark stands alone. */
function Brand({ tone }: { tone: Tone }) {
  return (
    <header className="brand" data-audit="brand">
      {tone === "signal" ? <BrandLogo variant="ink" title="Allfit One" /> : <BrandLockup surface={tone === "void" ? "dark" : "light"} title="Allfit One" />}
    </header>
  );
}

function Slam({ planned, scene }: ViewProps<SlamScene>) {
  const cycle = scene.tones ?? slamTones;
  return (
    <Shell planned={planned}>
      {scene.hits.map((lines, index) => (
        <div key={index} className="slam-hit" data-part="hit" data-tone={cycle[index % cycle.length]}>
          <div className="scene-safe">
            <div className="slam-word" data-part="word">
              <FitText lines={lines} className="poster" fitHeight max={880} audit={`hit ${index + 1}`} />
            </div>
          </div>
        </div>
      ))}
    </Shell>
  );
}

/** A word carries its mark as a second copy of itself, on the plate, which the timeline wipes off. */
function Phrase({ planned, scene }: ViewProps<PhraseScene>) {
  const words = wordsOf(scene.lines);
  return (
    <Shell planned={planned} tone={scene.tone}>
      <div className="scene-safe">
        <Brand tone={scene.tone} />
        <div className="stack phrase">
          <FitText
            lines={scene.lines}
            className="poster"
            fitHeight
            audit="phrase"
            renderLine={(_, line) =>
              (words[line] ?? []).flatMap((word, index) => [
                index > 0 ? " " : null,
                <span key={index} className="phrase-word" data-part="word">
                  {word}
                  <span className="phrase-mark" data-part="mark" aria-hidden="true">
                    {word}
                  </span>
                </span>,
              ])
            }
          />
        </div>
      </div>
    </Shell>
  );
}

function Statement({ planned, scene }: ViewProps<StatementScene>) {
  return (
    <Shell planned={planned} tone={scene.tone}>
      <div className="scene-safe">
        <Brand tone={scene.tone} />
        <div className="stack">
          <FitText lines={scene.title} className="poster" fitHeight audit="headline" />
          {scene.body && (
            <p className="body" data-part="body" data-audit="body">
              {scene.body}
            </p>
          )}
        </div>
      </div>
    </Shell>
  );
}

function Versus({ planned, scene }: ViewProps<VersusScene>) {
  return (
    <Shell planned={planned} tone={scene.tone}>
      <div className="scene-safe">
        <Brand tone={scene.tone} />
        <div className="stack versus-keep">
          <p className="label" data-audit="keep label">
            {scene.keep.label}
          </p>
          <div className="versus-value" data-part="value">
            <FitText lines={[scene.keep.value]} className="poster" fitHeight max={640} audit="keep value" />
          </div>
        </div>
        <div className="versus-leave">
          <p className="label" data-part="leave" data-audit="leave label">
            {scene.leave.label}
          </p>
          <dl className="versus-rows" data-audit="rows">
            {scene.leave.rows.map((row) => (
              <div key={row.label} className="versus-row" data-part="row">
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Shell>
  );
}

function Mockup({ screen, lang, stacked }: { screen: Screen; lang: Lang; stacked: boolean }) {
  const copy = mockupCopy[lang];
  switch (screen.mockup) {
    case "space-session":
    case "space-today":
    case "space-history":
    case "space-food":
      return <SpacePhone screen={phoneScreens[screen.mockup]} audit />;
    case "studio-review":
      return <StudioReviewMockup copy={copy} person={screen.person ?? copy.person} />;
    case "fitness-id":
      return <FitnessIdCard copy={copy} columns={stacked ? 2 : 1} />;
  }
}

/** A headline and the product it is about, laid out for the object's shape and the frame's. */
function Showcase({ screen, format, lang }: { screen: Screen; format: Format; lang: Lang }) {
  // The wide panel always lies under the headline, the card wherever the frame is taller
  // than wide, the phone only on the vertical frame.
  const tall = format.height / format.width >= 1.6;
  const portrait = format.height / format.width >= 1.2;
  const shape = mockupShapes[screen.mockup];
  const stacked = shape === "panel" || (shape === "card" && portrait) || tall;
  // A whole phone on the vertical frame would be a thumbnail, so it runs off the bottom instead.
  const bleed = shape === "phone" && tall;

  return (
    <div className="product" data-layout={stacked ? "stacked" : "split"}>
      <div className="stack product-copy" data-part="copy">
        <FitText lines={screen.title} className="poster" fitHeight={!stacked} max={stacked ? 170 : 220} audit="headline" />
        {screen.body && (
          <p className="body" data-part="body" data-audit="body">
            {screen.body}
          </p>
        )}
      </div>
      <FitBox className="product-object" rotate={shape === "phone" ? 2 : 0} mode={bleed ? "bleed" : "contain"} audit="mockup">
        <Mockup screen={screen} lang={lang} stacked={stacked} />
      </FitBox>
    </div>
  );
}

function Product({ planned, scene, format, lang }: ViewProps<ProductScene>) {
  return (
    <Shell planned={planned} tone={scene.tone}>
      <div className="scene-safe">
        <Brand tone={scene.tone} />
        <Showcase screen={scene} format={format} lang={lang} />
      </div>
    </Shell>
  );
}

/** Every screen is laid out in the same place; each owns its parts, so they are timed apart. */
function Screens({ planned, scene, format, lang }: ViewProps<ScreensScene>) {
  return (
    <Shell planned={planned} tone={scene.tone}>
      <div className="scene-safe">
        <Brand tone={scene.tone} />
        <div className="screens">
          {scene.screens.map((screen, index) => (
            <div key={index} className="screens-item" id={`${planned.id}-i${index}`} data-owner={`${planned.id}-i${index}`}>
              <Showcase screen={screen} format={format} lang={lang} />
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

function Chip({ label }: { label: string }) {
  return <span className="chip">{label}</span>;
}

function Chips({ planned, scene, format }: ViewProps<ChipsScene>) {
  const rows = dealChips(scene.items, scene.highlight, format.height / format.width >= 1.6 ? 5 : 3);
  return (
    <Shell planned={planned} tone={scene.tone}>
      <div className="scene-safe">
        <Brand tone={scene.tone} />
        <div className="chips">
          {scene.title && <FitText lines={scene.title} className="poster" fitHeight max={190} audit="headline" />}
          <div className="chips-rows">
            {rows.map((row, index) =>
              row.key ? (
                <div key={index} className="chips-row" data-part="row" data-key="">
                  <span className="chips-side">
                    {row.chips.map((label, position) => (
                      <Chip key={position} label={label} />
                    ))}
                  </span>
                  <span className="chip" data-part="highlight" data-audit="highlight">
                    {row.key.label}
                    <span className="chip-mark" data-part="mark" aria-hidden="true">
                      {row.key.label}
                    </span>
                  </span>
                  <span className="chips-side">
                    {row.key.after.map((label, position) => (
                      <Chip key={position} label={label} />
                    ))}
                  </span>
                </div>
              ) : (
                <div key={index} className="chips-row" data-part="row" aria-hidden="true">
                  {row.chips.map((label, position) => (
                    <Chip key={position} label={label} />
                  ))}
                </div>
              ),
            )}
          </div>
        </div>
      </div>
    </Shell>
  );
}

function Figure({ planned, scene, lang, theme }: ViewProps<FigureScene>) {
  const columns = odometer(scene.from ?? 0, scene.value, lang, theme.motion.roll.turns);
  return (
    <Shell planned={planned} tone={scene.tone}>
      <div className="scene-safe">
        <Brand tone={scene.tone} />
        <div className="stack figure">
          <FitBox className="figure-slot" audit="figure" max={3}>
            <p className="odometer" aria-label={`${scene.value}${scene.unit ? ` ${scene.unit}` : ""}`}>
              {columns.map((column, index) =>
                column.kind === "still" ? (
                  <span key={index} className="odometer-still">
                    {column.glyph}
                  </span>
                ) : (
                  <span key={index} className="odometer-column">
                    <span className="odometer-strip" data-part="strip">
                      {column.glyphs.map((glyph, position) => (
                        <span key={position}>{glyph}</span>
                      ))}
                    </span>
                  </span>
                ),
              )}
              {scene.unit && (
                <span className="odometer-unit" data-part="unit">
                  {scene.unit}
                </span>
              )}
            </p>
          </FitBox>
          <p className="figure-label" data-part="label" data-audit="label">
            {scene.label}
          </p>
        </div>
      </div>
    </Shell>
  );
}

/** How many rings, one behind the other, make the phone's body. */
const bodyRings = 14;

/**
 * The phone as an object in a dark room, before a lens.
 *
 * The rig is the phone's place before the lens. It is laid out at the size of the closest
 * shot and stands far back, because a layer seen in perspective is painted once at its laid
 * out size: laid out small and brought close, its type would be enlarged pixels.
 *
 * A lens that looks at a point of the screen which travels needs a `swing`: a box round
 * the rig that turns about its own middle while the rig slides inside it, so that the
 * point looked at is always the one it turns about. A timeline cannot move the point an
 * element turns about, only what turns.
 *
 * The screen is drawn live where the kit can, so it acts while it is filmed (`live.ts`),
 * and developed like film (`develop`): what the light does not reach is left in the dark
 * first, and only then do the bright parts glow. `children` is handed what lies over the
 * screen, inside the phone, and gives back the phone with it.
 */
function Rig({ id, format, lens, width, depth, glow, swing = false, children }: { id: string; format: Format; lens: number; width: number; depth: number; glow: { near: number; far: number }; swing?: boolean; children: (over: ReactNode) => ReactNode }) {
  const develop = `${id}-develop`;
  const rig = { "--spot-unit": `${(width / 100).toFixed(3)}px`, "--spot-develop": `url(#${develop})` } as CSSProperties;
  const back = (ring: number) => ({ transform: `translateZ(${((-ring * width * depth) / bodyRings).toFixed(2)}px)` });
  // What lies over the screen, inside the phone: the light, the pixels a close lens sees and the glass.
  const over = (
    <>
      <div className="spot-light" data-part="light">
        <div className="spot-shade" />
      </div>
      <div className="spot-light" data-part="light">
        <div className="spot-sheen" />
      </div>
      <div className="spot-pixels" data-part="near" />
      <div className="spot-glass" />
    </>
  );
  const phone = (
    <div className="spot-rig" data-part="rig" style={rig}>
      <div className="spot-back" style={back(bodyRings)} />
      {Array.from({ length: bodyRings }, (_, index) => (
        <div key={index} className="spot-ring" style={back(bodyRings - index)} />
      ))}
      {children(over)}
      <div className="spot-band" />
    </div>
  );
  return (
    <>
      <svg className="spot-defs" aria-hidden="true">
        <filter id={develop} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feComponentTransfer in="SourceGraphic" result="graded">
            <feFuncR type="gamma" amplitude="1.1" exponent="1.38" offset="0" />
            <feFuncG type="gamma" amplitude="1.1" exponent="1.38" offset="0" />
            <feFuncB type="gamma" amplitude="1.1" exponent="1.38" offset="0" />
          </feComponentTransfer>
          <feColorMatrix in="graded" type="matrix" values="1.9 0 0 0 -0.72  0 1.9 0 0 -0.72  0 0 1.9 0 -0.72  0 0 0 1 0" result="bright" />
          <feGaussianBlur in="bright" stdDeviation={(width * glow.near).toFixed(2)} result="near" />
          <feGaussianBlur in="bright" stdDeviation={(width * glow.far).toFixed(2)} result="far" />
          <feComposite in="near" in2="far" operator="arithmetic" k1="0" k2=".55" k3=".5" k4="0" result="glow" />
          <feBlend in="graded" in2="glow" mode="screen" />
        </filter>
      </svg>
      <div className="spot-haze" />
      <div className="scene-safe spot-stand" style={{ perspective: `${Math.round(format.width * lens)}px` }}>
        {swing ? (
          <div className="spot-swing" data-part="swing">
            {phone}
          </div>
        ) : (
          phone
        )}
      </div>
    </>
  );
}

/**
 * The phone alone in the dark, and the lens that films it whole and then from close. Over
 * the frame lie what belongs to the lens and not to the phone: the planes out of focus,
 * the vignette and the grain.
 */
function Spotlight({ planned, scene, format, theme, meals }: ViewProps<SpotlightScene>) {
  // The build reads every meal before the stage opens, so one missing here is a fault, not an author's slip.
  const meal = scene.meal === undefined ? undefined : meals[scene.meal];
  if (scene.meal !== undefined && !meal) throw new Error(`The stage was not given the meal "${scene.meal}".`);
  const { lens, layout, depth, glow, focus, grain } = theme.motion.spotlight;
  // Where the edge of a hung card stands in the frame, for the veil over it.
  const edge = format.safe.top - theme.motion.spotlight.meal.read.head * format.width;
  const lensStyle = { "--spot-focus-angle": `${focus.angle}deg`, "--spot-focus-at": `${focus.at}%`, "--spot-edge": `${edge.toFixed(1)}px` } as CSSProperties;
  return (
    <Shell planned={planned} tone="void">
      <Rig id={planned.id} format={format} lens={lens} width={standingWidth(format) * layout} depth={depth} glow={glow}>
        {(over) =>
          scene.meal === undefined ? (
            <SpacePhone screen={phoneScreens[scene.mockup]} watch>
              {over}
            </SpacePhone>
          ) : (
            meal && (
              <MealPhone meal={meal} hour={scene.hour}>
                {over}
              </MealPhone>
            )
          )
        }
      </Rig>
      <div className="spot-lens" style={lensStyle}>
        <div className="spot-floor" data-part="floor" data-reach="1" />
        <div className="spot-floor" data-part="floor" data-reach="2" />
        <div className="spot-soft" data-part="soft" data-reach="1" />
        <div className="spot-soft" data-part="soft" data-reach="2" />
        <div className="spot-soft" data-part="soft" data-reach="3" />
        {(scene.meal !== undefined || phoneScreens[scene.mockup] === "session") && (
          <>
            <div className="spot-deep" data-part="deep" data-reach="1" />
            <div className="spot-deep" data-part="deep" data-reach="2" />
          </>
        )}
        {scene.meal !== undefined && <div className="spot-veil" data-part="veil" />}
        <div className="spot-vignette" />
        <div className="spot-grain" data-part="grain" style={{ opacity: grain }} />
      </div>
    </Shell>
  );
}

/** How many planes, each softer than the last, lie either side of a macro's band of focus. */
const macroReaches = 4;

/**
 * One screen from very close, on the spotlight's rig, laid out as wide as its closest shot
 * brings it. Each shot has its own band of focus, a layer far larger than the frame that
 * the motion turns and moves, so the focus can cross the screen while the lens drifts.
 */
function Macro({ planned, scene, format, theme, meals }: ViewProps<MacroScene>) {
  // The build reads every meal before the stage opens, so one missing here is a fault, not an author's slip.
  const meal = scene.subject === "meal" ? meals[scene.meal] : undefined;
  if (scene.subject === "meal" && !meal) throw new Error(`The stage was not given the meal "${scene.meal}".`);
  const { lens, depth, glow, grain } = theme.motion.macro;
  const shots = macroShots(theme, scene.subject);
  return (
    <Shell planned={planned} tone="void">
      <Rig id={planned.id} format={format} lens={lens} width={macroLayout(format, shots)} depth={depth} glow={glow} swing>
        {(over) =>
          meal ? (
            <MealPhone meal={meal} hour={scene.hour}>
              {over}
            </MealPhone>
          ) : scene.subject === "progress" ? (
            <ProgressPhone watch>{over}</ProgressPhone>
          ) : scene.subject === "opening" ? (
            <OpeningPhone watch>{over}</OpeningPhone>
          ) : (
            <SpacePhone screen="session" watch>
              {over}
            </SpacePhone>
          )
        }
      </Rig>
      <div className="spot-lens">
        {shots.map((shot, index) => (
          <div key={index} className="macro-focus" data-part="plane" style={{ "--macro-near": `${(format.width * shot.focus.depth).toFixed(1)}px` } as CSSProperties}>
            {Array.from({ length: macroReaches }, (_, reach) => (
              <div key={reach} className="macro-soft" data-reach={reach + 1} />
            ))}
          </div>
        ))}
        <div className="spot-vignette" />
        <div className="spot-grain" data-part="grain" style={{ opacity: grain }} />
      </div>
    </Shell>
  );
}

/** What a phone of a pair shows, drawn live wherever the kit can, so it acts while it stands there. */
function Shown({ show, meals }: { show: PhoneShow; meals: Record<string, Meal> }) {
  if (show.meal === undefined) return <SpacePhone screen={phoneScreens[show.mockup]} watch />;
  // The build reads every meal before the stage opens, so one missing here is a fault, not an author's slip.
  const meal = meals[show.meal];
  if (!meal) throw new Error(`The stage was not given the meal "${show.meal}".`);
  return <MealPhone meal={meal} hour={show.hour} />;
}

/** A pair's phones: the air between them, the share of each kept inside the safe area, the widest one may be against the safe height, and how far each leans in, in degrees. */
const pairLayout = { gap: 60, shown: 0.62, tall: 0.42, lean: 1.5 };

/**
 * Two phones under their copy. The top of each, as far as `shown`, stands inside the safe
 * area at its lowest; what is under that runs on, off the frame where the frame ends. Each
 * phone owns its parts, so two of the same screen can act apart.
 */
function Pair({ planned, scene, format, theme, meals }: ViewProps<PairScene>) {
  const safe = { width: format.width - format.safe.left - format.safe.right, height: format.height - format.safe.top - format.safe.bottom };
  // Side by side they fill the safe width, less on a frame that is not tall, where the copy would lose its room.
  const width = Math.floor(Math.min((safe.width - pairLayout.gap) / 2, safe.height * pairLayout.tall));
  const floor = Math.round(phoneHeight(width) * pairLayout.shown);
  // Leaning, the inner corner of that part dips under its outer one: the row is taller by as much, so the corner rests on the floor.
  const dip = Math.ceil(width * Math.sin((pairLayout.lean * Math.PI) / 180));
  const style = {
    "--pair-width": `${width}px`,
    "--pair-gap": `${pairLayout.gap}px`,
    "--pair-floor": `${floor}px`,
    "--pair-row": `${floor + dip}px`,
    "--pair-lean": `${pairLayout.lean}deg`,
    "--pair-float": `${theme.motion.pair.float.travel}px`,
  } as CSSProperties;
  return (
    <Shell planned={planned} tone={scene.tone}>
      <div className="scene-safe pair" style={style}>
        <div className="pair-copy">
          <div className="pair-brand" data-part="brand">
            <Brand tone={scene.tone} />
          </div>
          <FitText lines={scene.title} className="poster" fitHeight max={104} audit="headline" />
          {scene.body && (
            <p className="body" data-part="body" data-audit="body">
              {scene.body}
            </p>
          )}
        </div>
        <div className="pair-phones">
          {scene.phones.map((show, index) => (
            <div key={index} className="pair-phone" id={`${planned.id}-i${index}`} data-owner={`${planned.id}-i${index}`} data-side={index === 0 ? "left" : "right"}>
              <div data-part="phone">
                <div data-part="float">
                  <div className="pair-lean">
                    <Shown show={show} meals={meals} />
                    <span className="pair-shown" data-audit={`phone ${index + 1}`} />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

function Signoff({ planned, scene }: ViewProps<SignoffScene>) {
  return (
    <Shell planned={planned} tone={scene.tone}>
      <div className="scene-safe">
        <div className="stack signoff">
          <div className="signoff-mark" data-part="logo" data-audit="brand">
            {scene.tone === "signal" ? <BrandLogo variant="ink" title="Allfit One" /> : <BrandLockup surface={scene.tone === "void" ? "dark" : "light"} title="Allfit One" />}
          </div>
          {scene.line && <FitText lines={scene.line} className="poster" max={230} audit="line" />}
          {scene.handle && (
            <p className="handle" data-part="handle" data-audit="handle">
              {scene.handle}
            </p>
          )}
        </div>
      </div>
    </Shell>
  );
}

export function SceneView(props: Omit<ViewProps<never>, "scene">) {
  const { scene } = props.planned;
  switch (scene.type) {
    case "slam":
      return <Slam {...props} scene={scene} />;
    case "phrase":
      return <Phrase {...props} scene={scene} />;
    case "statement":
      return <Statement {...props} scene={scene} />;
    case "versus":
      return <Versus {...props} scene={scene} />;
    case "product":
      return <Product {...props} scene={scene} />;
    case "screens":
      return <Screens {...props} scene={scene} />;
    case "chips":
      return <Chips {...props} scene={scene} />;
    case "figure":
      return <Figure {...props} scene={scene} />;
    case "spotlight":
      return <Spotlight {...props} scene={scene} />;
    case "macro":
      return <Macro {...props} scene={scene} />;
    case "pair":
      return <Pair {...props} scene={scene} />;
    case "signoff":
      return <Signoff {...props} scene={scene} />;
  }
}

/** How a scene arrives, when it is not a plain cut. The ground is what the effect is drawn in. */
export function EnterEffect({ planned }: { planned: PlannedScene }) {
  if (planned.enter !== "flash" && planned.enter !== "wipe") return null;
  const scene = planned.scene;
  const incoming = scene.type === "slam" ? (scene.tones ?? slamTones)[0] : scene.type === "spotlight" || scene.type === "macro" ? "void" : scene.tone;
  // Cyan is the brand's flash, except onto a cyan scene, where it would not be seen.
  return <div className="fx" id={`fx-${planned.id}`} data-fx={planned.enter} data-ground={incoming === "signal" ? "chalk" : "signal"} />;
}

/** A panel of text on the footage. */
export function CardView({ planned }: { planned: PlannedOverlay }) {
  if (planned.overlay.type !== "card") return null;
  return (
    <div className="overlay card" id={planned.id} data-owner={planned.id} data-place={planned.overlay.place ?? "bottom"}>
      <div className="card-panel" data-part="panel" data-audit="card" data-audit-group="front">
        {planned.overlay.title.map((line, index) => (
          <span key={index}>{line}</span>
        ))}
      </div>
    </div>
  );
}

export function FlashView({ planned }: { planned: PlannedOverlay }) {
  if (planned.overlay.type !== "flash") return null;
  return <div className="fx" id={planned.id} data-fx="flash" data-ground="signal" />;
}

/** Type set behind the person: it ignores the safe area on purpose and fills the frame's width. */
export function BehindView({ planned }: { planned: PlannedOverlay }) {
  if (planned.overlay.type !== "behind") return null;
  return (
    <div className="overlay behind" id={planned.id} data-owner={planned.id}>
      <div className="behind-word" data-part="word">
        <FitText lines={planned.overlay.text} className="poster" fitHeight max={900} audit="behind text" ignoreSafeArea />
      </div>
    </div>
  );
}

export function CaptionView({ caption }: { caption: PlannedCaption }) {
  return (
    <div className="overlay caption" id={caption.id} data-owner={caption.id}>
      <p className="cap" data-part="cap" data-audit="caption" data-audit-group="front">
        {caption.words.map((word, index) => (
          <span key={index} className="cap-word" data-part="w" data-key={word.key ? "" : undefined}>
            {word.text}
          </span>
        ))}
      </p>
    </div>
  );
}
