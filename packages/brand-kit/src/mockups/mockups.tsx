/**
 * The product mockups a piece can show: the Allfit Space phone, the Allfit Studio review
 * panel and the Fitness ID card.
 *
 * The phone is the Space landing's: its frame round a real capture of the app
 * (`captures.ts`, with what each screen is there to show in `screens.ts`). The panel and the card are copied on purpose from `allfitone-landing-page`
 * (`src/components/product-mockups.tsx` and `fitness-id-card.tsx`); they take their copy as
 * a prop instead of the landing's bilingual content and per-visit name. All are laid out
 * for one fixed size: the template scales the whole object to its slot.
 *
 * `data-part` names the pieces a tool can address on their own: `head`, `row`, `mark`,
 * `panel`, and `focus` for the one thing the object is there to show. On the phone the
 * focus is a box over the capture, which cannot be taken apart. A screen that has to act
 * is drawn live instead (`session.tsx`, `meal.tsx`, `progress.tsx`, `opening.tsx`), and
 * names its own parts.
 */

import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

import { BrandLogo, FoundationIcon, ProductWordmark, cn } from "../brand.ts";
import { exerciseTarget } from "./data.ts";
import type { MockupCopy } from "./data.ts";
import { captures } from "./captures.ts";
import { MealScreen } from "./meal.tsx";
import { OpeningScreen } from "./opening.tsx";
import type { Meal } from "./meal.ts";
import { ProgressScreen } from "./progress.tsx";
import { captureSize, screenFocus } from "./screens.ts";
import type { Box, SpaceScreen } from "./screens.ts";
import { SessionScreen } from "./session.tsx";

/** The screens that can be drawn live. The others are their captures. */
const liveScreens: Partial<Record<SpaceScreen, (props: { watch: boolean }) => ReactNode>> = { session: SessionScreen };

/** Places a box given in the capture's pixels. */
function at(box: Box): CSSProperties {
  return {
    left: `${(box.left / captureSize.width) * 100}%`,
    top: `${(box.top / captureSize.height) * 100}%`,
    width: `${(box.width / captureSize.width) * 100}%`,
    height: `${(box.height / captureSize.height) * 100}%`,
  };
}

/** The Allfit Space phone's frame, round whatever its screen shows. */
export function PhoneFrame({ pending = false, children }: { pending?: boolean; children: ReactNode }) {
  return (
    <div className="phone" data-afo-theme="dark" data-fit={pending ? "pending" : undefined}>
      <div className="phone-screen">
        <div className="phone-capture">{children}</div>
      </div>
    </div>
  );
}

/**
 * The Allfit Space phone with one screen of the app on it. With `audit`, the screen's focus
 * is a piece the audit watches, so no copy may lie over it. With `watch`, a screen that can
 * be drawn live is, as it was before what it has waiting happened, for a tool to play it.
 * Its children are laid over the screen, inside it.
 */
export function SpacePhone({ screen, audit = false, watch = false, children }: { screen: SpaceScreen; audit?: boolean; watch?: boolean; children?: ReactNode }) {
  const Live = watch ? liveScreens[screen] : undefined;
  const image = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);

  // A picture that was decoded before React attached its handler never fires it.
  useEffect(() => {
    if (image.current?.complete) setReady(true);
  }, []);

  return (
    <PhoneFrame pending={!ready && !Live}>
      {Live ? <Live watch /> : <img ref={image} src={captures[screen]} alt="" width={captureSize.width} height={captureSize.height} onLoad={() => setReady(true)} />}
      <span className="phone-part" data-part="focus" data-audit={audit ? "mockup focus" : undefined} style={at(screenFocus[screen])} />
      {children}
    </PhoneFrame>
  );
}

/** The Allfit Space phone taking a meal from a photo, drawn live, at an hour if one is given. Its children are laid over the screen, inside it. */
export function MealPhone({ meal, hour, children }: { meal: Meal; hour?: string | undefined; children?: ReactNode }) {
  return (
    <PhoneFrame>
      <MealScreen meal={meal} hour={hour} />
      {children}
    </PhoneFrame>
  );
}

/**
 * The Allfit Space phone on the top of «Progreso», drawn live. With `watch`, as it was
 * before the week's line ran, for a tool to play it. Only the top of the screen is drawn
 * (`progress.tsx`): it is for a lens that stays on the chart. Its children are laid over
 * the screen, inside it.
 */
export function ProgressPhone({ watch = false, children }: { watch?: boolean; children?: ReactNode }) {
  return (
    <PhoneFrame>
      <ProgressScreen watch={watch} />
      {children}
    </PhoneFrame>
  );
}

/** The phone as Allfit Space opens: its mark fills, and the product's name comes up under it. */
export function OpeningPhone({ watch = false, children }: { watch?: boolean; children?: ReactNode }) {
  return (
    <PhoneFrame>
      <OpeningScreen watch={watch} />
      {children}
    </PhoneFrame>
  );
}

/** The studio reviews the finished session, plan beside log. The row that differs is the cyan. */
export function StudioReviewMockup({ copy, person }: { copy: MockupCopy; person: string }) {
  const { review, exercises } = copy;
  const [exerciseColumn, planColumn, loggedColumn] = review.columns;

  return (
    <div className="studio-shell" data-afo-theme="dark">
      <div className="studio-topbar">
        <ProductWordmark product="studio" surface="dark" className="h-3.5 w-auto" />
        <div className="flex items-center gap-2.5">
          <span className="mock-eyebrow text-white/56">{copy.organization}</span>
          <span className="flex size-7 items-center justify-center rounded-full bg-bolt font-display text-xs font-bold text-void">
            {copy.organization.split(" ").at(-1)?.charAt(0)}
          </span>
        </div>
      </div>

      <div className="studio-main">
        <header className="studio-review-head" data-part="head">
          <div className="studio-shared-person">
            <span className="studio-shared-avatar">{person.charAt(0)}</span>
            <div className="min-w-0">
              <p className="mock-eyebrow text-white/48">{review.section}</p>
              <p className="mt-1 font-display text-3xl font-semibold uppercase leading-none">{person}</p>
            </div>
          </div>
          <span className="studio-review-action mock-label">
            {review.action}
            <FoundationIcon name="forward" size="xs" decorative />
          </span>
        </header>

        <div className="studio-review-grid">
          <section className="studio-panel">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-white/10 pb-3">
              <p className="mock-label text-white/88">{copy.sessionName}</p>
              <p className="mock-body text-white/56">{review.status}</p>
            </div>
            <div className="studio-review-row studio-review-columns mock-eyebrow">
              <span>{exerciseColumn}</span>
              <span>{planColumn}</span>
              <span>{loggedColumn}</span>
              <span />
            </div>
            {exercises.map((exercise) => {
              const fewer = Number(exercise.reps) - Number(exercise.logged);
              const note = fewer > 0 ? review.fewerReps.replace("{n}", String(fewer)) : null;
              return (
                <div key={exercise.name} className="studio-review-row" data-part="row">
                  <span className="mock-body font-semibold text-white/88">{exercise.name}</span>
                  <span className="mock-body tabular-nums text-white/56">{exerciseTarget(exercise)}</span>
                  <span className={cn("mock-body tabular-nums", note ? "text-white" : "text-white/56")}>
                    {exerciseTarget({ ...exercise, reps: exercise.logged })}
                  </span>
                  {note ? (
                    <span className="mock-eyebrow text-bolt" data-part="focus">
                      {note}
                    </span>
                  ) : (
                    <span className="mock-eyebrow flex items-center gap-1.5 text-white/48">
                      <FoundationIcon name="success" size="xs" decorative />
                      {review.asPlanned}
                    </span>
                  )}
                </div>
              );
            })}
          </section>

          <div className="flex flex-col gap-3">
            <section className="studio-panel" data-part="panel">
              <p className="mock-eyebrow text-white/48">{review.programLabel}</p>
              <p className="mock-label mt-2 text-white/88">{review.program}</p>
              <p className="mock-body mt-1 text-white/56">{review.programWeek}</p>
            </section>
            <section className="studio-panel" data-part="panel">
              <p className="mock-eyebrow text-white/48">{review.accessLabel}</p>
              <p className="mock-label mt-2 flex items-center gap-1.5 text-white/88">
                <FoundationIcon name="permissions" size="xs" className="text-bolt" decorative />
                {review.access}
              </p>
              <p className="mock-body mt-1 text-white/56">{review.accessPurpose.replace("{name}", person)}</p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The Fitness ID as one object: what it holds and, in the cyan foot, where it stays. */
export function FitnessIdCard({ copy, columns = 1 }: { copy: MockupCopy; columns?: 1 | 2 }) {
  return (
    <figure className="fid-card" data-columns={columns} data-afo-theme="dark">
      <div className="fid-card-head" data-part="head">
        <BrandLogo variant="cyan" className="h-7 w-auto" aria-hidden="true" />
        <p className="fid-card-title">Fitness ID</p>
      </div>

      <ul className="fid-card-list">
        {copy.fitnessId.fields.map((field) => (
          <li key={field} className="fid-card-row" data-part="row">
            {field}
          </li>
        ))}
      </ul>

      <figcaption className="fid-card-foot" data-part="focus">{copy.fitnessId.footer}</figcaption>
    </figure>
  );
}
