/**
 * The session screen of Allfit Space, drawn live so a tool can make it act.
 *
 * It is the twin of the capture of the same screen: the app's own layout, type, colours
 * and icons, laid over the capture and compared until only the edges of the glyphs
 * differed. A capture is one picture at one size; this is sharp at any size and every
 * piece of it can move. What the device draws and the app does not hold (the status bar,
 * the exercise pictures) is shown through windows on the capture.
 *
 * Without `watch` it stands where the capture does. With it, the screen is drawn as it was
 * that many seconds earlier, and `data-part` names what a tool moves to play them: `clock`
 * (one value per second, stacked), `halo`, `volume` and `count` (one value per state,
 * stacked), `bar`, and for each set logged while watched `tick-off`, `tick-on`, `ring`,
 * `tint`, `ground` (a cell's own ground) and `dim` (what the app dims once logged).
 */

import type { CSSProperties } from "react";

import { FoundationIcon } from "../brand.ts";
import { captures } from "./captures.ts";
import { session, sessionAfter, sessionClock } from "./session.ts";

type IconName = Parameters<typeof FoundationIcon>[0]["name"];

/** A custom property of the screen's styles. */
function vars(values: Record<string, number | string>): CSSProperties {
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [`--${name}`, value])) as CSSProperties;
}

/** An icon of the app, sized in its points. */
function Icon({ name, size }: { name: IconName; size: number }) {
  return <FoundationIcon name={name} decorative style={vars({ s: size })} />;
}

/** A window on the capture, given in its pixels. */
function Crop({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  return <span className="session-crop" style={vars({ x, y, w: width, h: height })} />;
}

function grouped(value: number): string {
  return value.toLocaleString("es-CO", { useGrouping: "always" });
}

/** Where each exercise's picture stands in the capture, top to bottom. */
const pictures = [415.7, 1171.9, 1296.9, 1421.9];

function SetRow({ order, waiting }: { order: number; waiting: boolean }) {
  const { open } = session;
  const part = (name: string) => (waiting ? name : undefined);
  return (
    <div className="session-set" data-state={waiting ? "waiting" : "done"}>
      <span className="session-set-tint" data-part={part("tint")} />
      <span className="session-set-kind session-col-set" data-part={part("dim")}>
        <b className="session-control" data-size="md">
          {order}
        </b>
        <Icon name="expand" size={10} />
      </span>
      <span className="session-col-previous session-body-text" data-size="sm">
        {open.previous}
      </span>
      {[open.loadKg, open.reps].map((value, index) => (
        <span key={index} className="session-set-field session-col-input">
          <span className="session-set-ground" data-part={part("ground")} />
          <b data-part={part("dim")}>{value}</b>
        </span>
      ))}
      <span className="session-set-effort session-col-effort">
        <span className="session-set-ground" data-part={part("ground")} />
        <b className="session-data" data-size="sm" data-part={part("dim")}>
          {open.effort}
        </b>
      </span>
      <span className="session-set-tick session-col-tick">
        <span className="session-tick-off" data-part={part("tick-off")} />
        <span className="session-tick-on" data-part={part("tick-on")}>
          <Icon name="check" size={12} />
        </span>
        <span className="session-tick-ring" data-part={part("ring")} />
      </span>
    </div>
  );
}

function Exercise({ name, summary, picture, open = false, waiting = [] }: { name: string; summary: string; picture: number; open?: boolean; waiting?: readonly number[] }) {
  return (
    <article className="session-card" data-open={open ? "" : undefined}>
      <div className="session-card-head">
        <span className="session-card-picture" style={vars({ x: 59.5, y: picture })}>
          <span className="session-card-play">
            <Icon name="start" size={9} />
          </span>
        </span>
        <div className="session-card-toggle">
          <p className="session-card-title session-control" data-size="md">
            {name}
          </p>
          <span className="session-card-summary session-control" data-size="xs">
            {summary}
          </span>
          <Icon name="expand" size={16} />
        </div>
        <span className="session-card-more">
          <Icon name="more" size={16} />
        </span>
      </div>
      {open && (
        <div className="session-card-drawer">
          <div className="session-rest">
            <Icon name="rest" size={14} />
            <span className="session-control session-muted" data-size="xs">
              Descanso
            </span>
            <span className="session-control" data-size="xs">
              {session.open.rest}
            </span>
            <Icon name="expand" size={12} />
          </div>
          <div className="session-columns session-eyebrow session-muted" data-size="xs">
            <span className="session-col-set">SERIE</span>
            <span className="session-col-previous">ANTERIOR</span>
            <span className="session-col-input">KG</span>
            <span className="session-col-input">REPS</span>
            <span className="session-col-effort">RPE</span>
            <span className="session-col-tick" />
          </div>
          {Array.from({ length: session.open.sets }, (_, index) => (
            <SetRow key={index} order={index + 1} waiting={waiting.includes(index + 1)} />
          ))}
          <div className="session-add">
            <svg className="session-add-edge" aria-hidden="true">
              <rect />
            </svg>
            <Icon name="add" size={12} />
            <span className="session-control" data-size="sm">
              Añadir serie
            </span>
          </div>
        </div>
      )}
    </article>
  );
}

export function SessionScreen({ watch }: { watch?: number }) {
  const watched = watch !== undefined;
  // Watched, the screen holds every value it will show; alone, only where it ends.
  const states = watched ? session.watched.map((_, index) => sessionAfter(index)).concat(sessionAfter(session.watched.length)) : [sessionAfter(session.watched.length)];
  const clocks = watched ? Array.from({ length: Math.max(1, watch) }, (_, index) => sessionClock(Math.max(1, watch) - 1 - index)) : [sessionClock(0)];
  const first = states[0] ?? sessionAfter(0);

  return (
    <div className="session">
      <div className="session-page" style={vars({ "session-capture": `url("${captures.session}")` })}>
        <Crop x={86} y={30} width={92} height={56} />
        <Crop x={500} y={30} width={176} height={56} />
        <span className="session-island" />
        <div className="session-content">
          <header className="session-header">
            <span className="session-round">
              <Icon name="expand" size={16} />
            </span>
            <div className="session-heading">
              <p className="session-control" data-size="lg">
                {session.title}
              </p>
              <p className="session-body-text session-muted" data-size="sm">
                {session.muscles}
              </p>
            </div>
            <span className="session-finish session-control" data-size="md">
              Terminar
            </span>
          </header>
          <section className="session-board">
            <div className="session-board-row">
              <div className="session-board-clock">
                <div className="session-board-live">
                  <span className="session-board-dot">
                    <span className="session-board-halo" data-part="halo" />
                  </span>
                  <span className="session-eyebrow session-muted" data-size="xs">
                    EN CURSO
                  </span>
                </div>
                <div className="session-stack session-data" data-turn="step" data-size="3xl">
                  {clocks.map((text, index) => (
                    <span key={index} data-part="clock">
                      {text}
                    </span>
                  ))}
                </div>
              </div>
              <div className="session-board-side">
                <div className="session-board-figure">
                  <div className="session-board-amount">
                    <span className="session-stack session-data" data-turn="roll" data-size="xl">
                      {states.map((state, index) => (
                        <span key={index} data-part="volume">
                          {grouped(state.volumeKg)}
                        </span>
                      ))}
                    </span>
                    <span className="session-control session-muted" data-size="xs">
                      kg
                    </span>
                  </div>
                  <span className="session-eyebrow session-muted" data-size="xs">
                    VOLUMEN
                  </span>
                </div>
                <div className="session-board-figure">
                  <div className="session-board-amount">
                    <span className="session-stack session-data" data-turn="roll" data-size="xl">
                      {states.map((state, index) => (
                        <span key={index} data-part="count">
                          {state.done}
                        </span>
                      ))}
                    </span>
                    <span className="session-control session-muted" data-size="xs">
                      / {session.planned}
                    </span>
                  </div>
                  <span className="session-eyebrow session-muted" data-size="xs">
                    SERIES
                  </span>
                </div>
              </div>
            </div>
            <div className="session-board-track">
              <span className="session-board-fill" data-part="bar" style={watched ? undefined : { width: `${(first.done / session.planned) * 100}%` }} />
            </div>
          </section>
          <div className="session-list">
            <Exercise name={session.open.name} summary={`${session.open.sets} de ${session.open.sets}`} picture={pictures[0] ?? 0} open waiting={watched ? session.watched : []} />
            {session.closed.map((exercise, index) => (
              <Exercise key={exercise.name} name={exercise.name} summary={exercise.summary} picture={pictures[index + 1] ?? 0} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
