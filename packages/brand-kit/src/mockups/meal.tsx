/**
 * The meal screen of Allfit Space, drawn live so a tool can make it act: a photo of a plate
 * becomes the foods on it, each with its energy.
 *
 * It is rebuilt from the app's source (`apps/space/app/nutrition/capture.tsx` in the
 * `allfitone` repository) with the app's own layout, type, colours and icons, in its three
 * moments laid one over the other: the camera, the wait while the photo is recognised, and
 * the review. There is no capture of this screen to lay it over, so unlike the session
 * screen it is checked against the source alone. The status bar, which the device draws, is
 * shown through windows on the session capture; at another hour than the capture's, its
 * clock is set in type.
 *
 * The screen stands on the camera. `data-part` names what a tool moves to play it: `feed`
 * (what the camera sees, then the photo), `camera` (what leaves at the shot), `shutter`,
 * `looking` (what stands while the photo is recognised), `sweep`, `spinner`, `open` and
 * `found` (what the answer takes away and brings), `label` (one per food), `card` and
 * `rows` (the card's list, which scrolls when the card cannot hold it).
 */

import type { CSSProperties } from "react";

import { FoundationIcon } from "../brand.ts";
import { captures } from "./captures.ts";
import { labelArea, macroNames, mealHour, mealLabels, mealMoment, mealMotion, mealTotals } from "./meal.ts";
import type { Meal, MealFood } from "./meal.ts";

type IconName = Parameters<typeof FoundationIcon>[0]["name"];

/** A custom property of the screen's styles. */
function vars(values: Record<string, number | string>): CSSProperties {
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [`--${name}`, value])) as CSSProperties;
}

/** An icon of the app, sized in its points. */
function Icon({ name, size }: { name: IconName; size: number }) {
  return <FoundationIcon name={name} decorative style={vars({ s: size })} />;
}

/** A food's icon on its tile. A food the catalogue does not hold wears the quiet tint. */
function Tile({ food, size }: { food: MealFood; size: number }) {
  return (
    <span className="meal-tile" style={vars({ tile: size })}>
      <Icon name={food.icon} size={size * 0.5} />
    </span>
  );
}

function Label({ food, spot }: { food: MealFood; spot: { left: number; top: number } }) {
  return (
    <div className="meal-label" data-part="label" style={vars({ x: spot.left, y: spot.top })}>
      <div className="meal-chip meal-label-chip">
        <Tile food={food} size={26} />
        <div className="meal-label-text">
          <p className="meal-control meal-line" data-size="sm">
            {food.name}
          </p>
          <p className="meal-body meal-secondary" data-size="2xs">
            {Math.round(food.energy)} kcal
          </p>
        </div>
      </div>
    </div>
  );
}

function Row({ food }: { food: MealFood }) {
  return (
    <div className="meal-row">
      <Tile food={food} size={40} />
      <div className="meal-row-text">
        <p className="meal-control meal-line" data-size="md">
          {food.name}
        </p>
        <div className="meal-row-chips">
          <span className="meal-portion">
            <span className="meal-body meal-secondary" data-size="xs">
              {food.portion}
            </span>
            <Icon name="expand" size={12} />
          </span>
          <span className="meal-portion meal-badge">
            <span className="meal-control" data-size="xs">
              IA
            </span>
          </span>
        </div>
      </div>
      <p className="meal-poster" data-size="xl">
        {Math.round(food.energy)}
        <span className="meal-body meal-muted" data-size="xs">
          {" kcal"}
        </span>
      </p>
    </div>
  );
}

export function MealScreen({ meal, hour = mealHour }: { meal: Meal; hour?: string | undefined }) {
  const { foods } = meal;
  const moment = mealMoment(hour);
  const totals = mealTotals(foods);
  const spots = mealLabels(foods);
  const grams = macroNames.map(({ code }) => totals[code]);
  const sum = Math.max(
    1,
    grams.reduce((total, value) => total + value, 0),
  );

  return (
    <div className="meal">
      <div className="meal-page" style={vars({ "meal-status": `url("${captures.session}")` })}>
        <div className="meal-feed" data-part="feed">
          <img src={meal.photo} alt="" />
        </div>
        <span className="meal-scrim" data-part="found" />
        {hour === mealHour ? (
          <span className="meal-crop" style={vars({ x: 86, y: 30, w: 92, h: 56 })} />
        ) : (
          <span className="meal-clock" style={vars({ x: 86, y: 30, w: 92, h: 56 })}>
            {moment.bar}
          </span>
        )}
        <span className="meal-crop" style={vars({ x: 500, y: 30, w: 176, h: 56 })} />
        <span className="meal-island" />

        <header className="meal-header">
          <span className="meal-round">
            <span data-part="open">
              <Icon name="close" size={16} />
            </span>
            <span data-part="found">
              <Icon name="back" size={16} />
            </span>
          </span>
          <span className="meal-chip meal-pill">
            <Icon name={moment.icon} size={12} />
            <span className="meal-control" data-size="md">
              {moment.name} · {moment.clock}
            </span>
            <Icon name="expand" size={12} />
          </span>
          <span className="meal-header-space" />
        </header>

        <div className="meal-layer" data-part="camera">
          <span className="meal-chip meal-hint meal-control" data-size="sm">
            Encuadra todo el plato
          </span>
          <div className="meal-corners">
            <i data-corner="top-left" />
            <i data-corner="top-right" />
            <i data-corner="bottom-left" />
            <i data-corner="bottom-right" />
          </div>
          <div className="meal-bottom">
            <div className="meal-shutter-row">
              <span className="meal-round">
                <Icon name="image" size={16} />
              </span>
              <span className="meal-shutter">
                <span className="meal-shutter-core" data-part="shutter" />
              </span>
              <span className="meal-header-space" />
            </div>
            <div className="meal-tabs">
              <span className="meal-tab" data-active="">
                <span className="meal-control" data-size="md">
                  Foto
                </span>
                <i />
              </span>
              <span className="meal-tab">
                <span className="meal-control" data-size="md">
                  Alimentos
                </span>
                <i />
              </span>
            </div>
          </div>
        </div>

        <div className="meal-layer" data-part="looking">
          <div className="meal-sweep" data-part="sweep">
            <i />
          </div>
          <div className="meal-foot">
            <span className="meal-chip meal-wait">
              <span className="meal-spinner" data-part="spinner">
                {Array.from({ length: mealMotion.spinner.spokes }, (_, index) => (
                  <i key={index} style={{ transform: `rotate(${(index * 360) / mealMotion.spinner.spokes}deg)`, opacity: 0.2 + (0.8 * (index + 1)) / mealMotion.spinner.spokes }} />
                ))}
              </span>
              <span className="meal-control" data-size="md">
                Reconociendo alimentos…
              </span>
            </span>
            <span className="meal-control meal-secondary" data-size="md">
              Cancelar
            </span>
          </div>
        </div>

        <div className="meal-labels" style={vars({ x: labelArea.left, y: labelArea.top, w: labelArea.width, h: labelArea.height })}>
          {foods.map((food, index) => (
            <Label key={index} food={food} spot={spots[index] ?? { left: 0, top: 0 }} />
          ))}
        </div>

        <section className="meal-card" data-part="card">
          <span className="meal-grabber" />
          <div className="meal-total">
            <p className="meal-display" data-size="5xl">
              {Math.round(totals.energy)}
            </p>
            <div className="meal-total-unit">
              <p className="meal-control meal-secondary" data-size="md">
                kcal
              </p>
              {/* The app's line says the brand short; material that leaves the team says it whole. */}
              <p className="meal-control meal-accent" data-size="xs">
                Calculado por Allfit One con IA
              </p>
            </div>
          </div>
          <div className="meal-bar">
            {macroNames.map(({ code }, index) => (
              <i key={code} data-macro={code} style={{ flexGrow: Math.max(0.02, (grams[index] ?? 0) / sum) }} />
            ))}
          </div>
          <div className="meal-legend">
            {macroNames.map(({ code, name }, index) => (
              <span key={code} className="meal-legend-item">
                <i data-macro={code} />
                <span className="meal-control" data-size="sm">
                  {Math.round(grams[index] ?? 0)} g
                </span>
                <span className="meal-body meal-muted" data-size="sm">
                  {name}
                </span>
              </span>
            ))}
          </div>
          <div className="meal-list">
            <div data-part="rows">
              {foods.map((food, index) => (
                <Row key={index} food={food} />
              ))}
              <div className="meal-add meal-accent">
                <Icon name="add" size={12} />
                <span className="meal-control" data-size="md">
                  Agregar ingrediente
                </span>
              </div>
            </div>
          </div>
          <div className="meal-save">
            <Icon name="check" size={16} />
            <span className="meal-control" data-size="md">
              Guardar {moment.name.toLocaleLowerCase("es-CO")}
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
