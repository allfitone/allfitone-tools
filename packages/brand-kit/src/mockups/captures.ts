/**
 * The pictures the Allfit Space phone shows: real captures of the app.
 *
 * They are the captures the Space landing shows (`apps/space-web/public/images/screens` in
 * the `allfitone` repository), copied here so a piece shows the same product the landings
 * do. A capture is the Spanish app with its own sample person and data, whatever language
 * the piece is written in; nothing in it is drawn or rewritten here.
 *
 * Each is read as a data URL: a video is composed into one standing HTML file, and a
 * picture that travels inside the markup needs no file beside it. That takes the bundler,
 * so only code that runs in the browser imports this module.
 */

import food from "./captures/food.webp?inline";
import history from "./captures/history.webp?inline";
import session from "./captures/session.webp?inline";
import today from "./captures/today.webp?inline";
import type { SpaceScreen } from "./screens.ts";

export const captures: Record<SpaceScreen, string> = { session, today, history, food };
