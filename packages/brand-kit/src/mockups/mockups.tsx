/**
 * The product mockups a piece can show: the Allfit Space phone, the Allfit Studio review
 * panel and the Fitness ID card.
 *
 * Copied on purpose from `allfitone-landing-page` (`src/components/product-mockups.tsx` and
 * `fitness-id-card.tsx`). Here they take their copy as a prop instead of the landing's
 * bilingual content and per-visit name, and they are laid out for one fixed size: the
 * template scales the whole object to its slot. Each renders at its natural width.
 *
 * `data-part` names the pieces a video can move on their own: `head`, `row`, `mark`,
 * `panel`, `focus` for the one thing the object is there to show, and `scroll` for the
 * contents of a screen that can be flicked up to bring that thing into view.
 */

import type { ReactNode } from "react";

import { BrandLogo, FoundationIcon, ProductWordmark, cn } from "../brand.ts";
import { exerciseTarget } from "./data.ts";
import type { MockupCopy } from "./data.ts";

/** The window a screen's contents travel in, when a video is going to scroll them. */
function Scrolling({ on, children }: { on: boolean; children: ReactNode }) {
  if (!on) return children;
  return (
    <div className="phone-view">
      <div className="phone-scroll" data-part="scroll">
        {children}
      </div>
    </div>
  );
}

/**
 * The person's 18:00 session under way. The set being logged is the screen's one cyan block.
 * With `scroll`, the contents sit in a window they can travel in, and the block is audited.
 */
export function SpaceSessionMockup({ copy, scroll = false }: { copy: MockupCopy; scroll?: boolean }) {
  const { session, exercises } = copy;
  const current = exercises.find((exercise) => exercise.done < exercise.sets) ?? exercises[0];
  if (!current) return null;
  const setLabel = session.setOf.replace("{set}", String(current.done + 1)).replace("{sets}", String(current.sets));

  return (
    <div className="phone-shell" data-afo-theme="dark">
      <div className="phone-screen">
        <div className="phone-island" />
        <Scrolling on={scroll}>
          <div className="mt-6" data-part="head">
            <p className="mock-eyebrow text-bolt">{session.status}</p>
            <p className="mt-2 font-display text-[2rem] font-semibold uppercase leading-none">{copy.sessionName}</p>
            <p className="mock-body mt-2 text-white/60">{session.plan}</p>
          </div>

          <ol className="space-exercises">
            {exercises.map((exercise) => (
              <li
                key={exercise.name}
                className="space-exercise"
                data-part="row"
                data-state={exercise === current ? "current" : exercise.done === exercise.sets ? "done" : "next"}
              >
                <div className="min-w-0">
                  <p className="mock-label">{exercise.name}</p>
                  <p className="mock-body mt-1 tabular-nums text-white/56">{exerciseTarget(exercise)}</p>
                </div>
                <span className="space-set-marks">
                  {Array.from({ length: exercise.sets }, (_, set) => (
                    <span key={set} className={cn("space-set-mark", set < exercise.done && "space-set-mark-done")} data-part={set < exercise.done ? "mark" : undefined} />
                  ))}
                </span>
              </li>
            ))}
          </ol>

          <div className="mt-4 rounded-2xl bg-bolt p-4 text-void" data-part="focus" data-audit={scroll ? "mockup focus" : undefined}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="mock-label">{current.name}</p>
              <p className="mock-body text-void/72">{setLabel}</p>
            </div>
            <div className="mt-3 flex items-baseline gap-5 tabular-nums">
              <p className="flex items-baseline gap-1.5">
                <span className="font-display text-[2.75rem] font-semibold leading-none">{current.reps}</span>
                <span className="mock-label">{session.reps}</span>
              </p>
              {current.load !== null && (
                <p className="flex items-baseline gap-1.5">
                  <span className="font-display text-[2.75rem] font-semibold leading-none">{current.load}</span>
                  <span className="mock-label">kg</span>
                </p>
              )}
            </div>
            <div className="mock-label mt-4 flex h-10 items-center justify-between rounded-full bg-void px-4 text-white">
              {session.logSet}
              <FoundationIcon name="success" size="xs" className="text-bolt" decorative />
            </div>
          </div>
        </Scrolling>
      </div>
    </div>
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
