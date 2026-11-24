/**
 * The top of the «Progreso» screen of Allfit Space, drawn live so a tool can make it act:
 * the week's volume adds up along a line while the figure over it counts.
 *
 * It is rebuilt from the app's source (`apps/space/app/progress/index.tsx` in the
 * `allfitone` repository) with the app's own layout, type, colours and icons. There is no
 * capture of this screen to lay it over, so it is checked against the source alone. The
 * status bar, which the device draws, is shown through windows on the session capture.
 *
 * Only what stands over the fold is here: the volume card and the three tiles. Under them
 * the app lists the muscles worked, on a figure of the body this kit does not hold, so the
 * screen is for a lens that stays on the chart and never to stand whole.
 *
 * Without `watch` the week is drawn and the figure is its total. With it, the screen is
 * drawn as it was before the line ran, and `data-part` names what a tool moves to play
 * it: `line` (this week's line and what it shades, uncovered from the left), `head` (a
 * sheet the size of the chart that carries the point at the line's end), `figure` (the
 * count, one value per step, stacked), `change` (what the week changed by) and `pulse`
 * (the ring the last point gives off).
 */

import type { CSSProperties } from "react";

import { FoundationIcon } from "../brand.ts";
import { captures } from "./captures.ts";
import { cumulative, kilos, progress, progressChange, progressChart, progressFigures, progressLines, weekdays } from "./progress.ts";
import type { ChartPoint } from "./progress.ts";

type IconName = Parameters<typeof FoundationIcon>[0]["name"];

/** A custom property of the screen's styles. */
function vars(values: Record<string, number | string>): CSSProperties {
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [`--${name}`, value])) as CSSProperties;
}

/** An icon of the app, sized in its points. */
function Icon({ name, size }: { name: IconName; size: number }) {
  return <FoundationIcon name={name} decorative style={vars({ s: size })} />;
}

/** A line through the chart's points, as the app draws it: straight from one day to the next. */
function path(points: readonly ChartPoint[]): string {
  return points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
}

/** «+55 min», «−6 series» or «Igual que antes», as the app tells a tile's change. */
function changeLine(now: number, before: number, unit: string): string {
  const change = Math.round(now - before);
  if (change === 0) return "Igual que antes";
  return `${change > 0 ? "+" : "−"}${Math.abs(change)} ${unit}`;
}

/** A share of something as an arc, as the app's tiles ring it. */
function Ring({ share, tone }: { share: number; tone: string }) {
  const size = 32;
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  const filled = Math.max(0, Math.min(1, share)) * length;
  return (
    <svg className="progress-ring" viewBox={`0 0 ${size} ${size}`} style={vars({ s: size })} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} data-ring="track" />
      {filled > 0 && <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${filled} ${length}`} data-tone={tone} />}
    </svg>
  );
}

function Tile({ value, label, detail, share, tone }: { value: string; label: string; detail: string; share: number; tone: string }) {
  return (
    <div className="progress-tile">
      <div className="progress-tile-top">
        <p className="progress-poster" data-size="2xl">
          {value}
        </p>
        <Ring share={share} tone={tone} />
      </div>
      <p className="progress-control" data-size="xs" data-tone={tone}>
        {label}
      </p>
      <p className="progress-body progress-muted" data-size="xs">
        {detail}
      </p>
    </div>
  );
}

export function ProgressScreen({ watch = false }: { watch?: boolean }) {
  const { width, height } = progressChart;
  const lines = progressLines();
  const total = cumulative(progress.days).at(-1) ?? 0;
  const figures = watch ? progressFigures().map((figure) => figure.kilos) : [total];
  const change = progressChange();
  // The point at the line's end stands where the line does: on its first day before it runs, on its last once drawn.
  const end = (watch ? lines.now[0] : lines.now.at(-1)) ?? { x: 0, y: 0 };
  const last = lines.now.at(-1) ?? { x: 0, y: 0 };
  const box = `0 0 ${width} ${height}`;

  return (
    <div className="progress">
      <div className="progress-page" data-watch={watch ? "" : undefined} style={vars({ "progress-status": `url("${captures.session}")` })}>
        <span className="progress-crop" style={vars({ x: 86, y: 30, w: 92, h: 56 })} />
        <span className="progress-crop" style={vars({ x: 500, y: 30, w: 176, h: 56 })} />
        <span className="progress-island" />

        <header className="progress-header">
          <span className="progress-round">
            <Icon name="back" size={16} />
          </span>
          <p className="progress-control progress-title" data-size="xl">
            Progreso
          </p>
          <span className="progress-round">
            <Icon name="share" size={16} />
          </span>
        </header>

        <div className="progress-content">
          <div className="progress-switch">
            <span className="progress-control" data-size="sm" data-chosen="">
              Semana
            </span>
            <span className="progress-control" data-size="sm">
              Mes
            </span>
          </div>

          <div className="progress-period">
            <span className="progress-step">
              <Icon name="back" size={16} />
            </span>
            <div className="progress-period-text">
              <p className="progress-control" data-size="md">
                {progress.period}
              </p>
              <p className="progress-body progress-muted" data-size="xs">
                Frente a {progress.against}
              </p>
            </div>
            <span className="progress-step" data-off="">
              <Icon name="forward" size={16} />
            </span>
          </div>

          <section className="progress-hero">
            <span className="progress-glow" />
            <div className="progress-hero-top">
              <p className="progress-control progress-muted progress-eyebrow" data-size="2xs">
                Volumen levantado
              </p>
              <div className="progress-legend">
                <span className="progress-legend-item">
                  <i data-line="now" />
                  <span className="progress-body progress-secondary" data-size="2xs">
                    Esta
                  </span>
                </span>
                <span className="progress-legend-item">
                  <i data-line="before" />
                  <span className="progress-body progress-secondary" data-size="2xs">
                    Anterior
                  </span>
                </span>
              </div>
            </div>

            <div className="progress-count">
              {figures.map((figure, index) => (
                <span key={index} className="progress-figure" data-part="figure">
                  <b className="progress-display" data-size="6xl">
                    {kilos(figure)}
                  </b>
                  <span className="progress-control progress-secondary" data-size="lg">
                    kg
                  </span>
                </span>
              ))}
            </div>

            <div className="progress-change progress-accent" data-part="change">
              <Icon name="progress" size={16} />
              <span className="progress-control" data-size="xs">
                {`${change > 0 ? "+" : ""}${change} % frente a la semana pasada`}
              </span>
            </div>

            <div>
              <div className="progress-chart">
                <svg viewBox={box} aria-hidden="true">
                  {[0.25, 0.5, 0.75].map((guide) => (
                    <path key={guide} d={`M0 ${height * guide} H${width}`} data-line="guide" />
                  ))}
                  <path d={path(lines.before)} data-line="before" />
                </svg>
                <div className="progress-now" data-part="line">
                  <svg className="progress-area" viewBox={box} aria-hidden="true">
                    <path d={`${path(lines.now)} L${last.x.toFixed(1)} ${height} L0 ${height} Z`} />
                  </svg>
                  <svg viewBox={box} aria-hidden="true">
                    <path d={path(lines.now)} data-line="now" />
                  </svg>
                </div>
                <div className="progress-head" data-part="head" style={vars({ x: end.x, y: end.y })}>
                  <i className="progress-pulse" data-part="pulse" />
                  <i className="progress-halo" />
                  <i className="progress-point" />
                </div>
              </div>
              <div className="progress-axis">
                {weekdays.map((day) => (
                  <span key={day} className="progress-control progress-muted" data-size="2xs">
                    {day}
                  </span>
                ))}
              </div>
            </div>
          </section>

          <div className="progress-tiles">
            <Tile value={String(progress.sessions)} label="Sesiones" detail={`De ${progress.planned} planeadas`} share={progress.sessions / progress.planned} tone="strength" />
            <Tile value={String(progress.minutes)} label="Minutos" detail={changeLine(progress.minutes, progress.minutesBefore, "min")} share={progress.minutes / progress.minutesBefore} tone="high-intensity" />
            <Tile value={String(progress.sets)} label="Series" detail={changeLine(progress.sets, progress.setsBefore, "series")} share={progress.sets / progress.setsBefore} tone="rhythm" />
          </div>
        </div>
      </div>
    </div>
  );
}
