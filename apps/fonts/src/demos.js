/**
 * The built-in demos, listed in the Demos menu (and reachable by `?demo=<id>`). Each one opens a view in a prepared state.
 */
import {app, preview} from "./state.svelte.js";
import {loadEditorDemo} from "./editor/api.js";

export const DEMOS = [
  {id: "magazine", label: "Magazine pairing board"},
  {id: "poster", label: "Specimen poster"},
  {id: "edited-variant", label: "Edited font: custom alternates"},
  {id: "from-scratch", label: "New font from scratch"},
  {id: "waterfall", label: "Waterfall of a classic"},
];

/** Command. Runs a demo by id: switches the view and sets the state it needs. Throws on an unknown id. */
export async function runDemo(id) {
  if (id === "magazine") { Object.assign(app.pairing, {heading: "playfair-display", body: "source-sans-3", mode: "board"}); app.view = "pairings"; }
  else if (id === "poster") { Object.assign(app.poster, {id: "abril-fatface", layout: "swiss", palette: "ink", text: ""}); app.view = "poster"; }
  else if (id === "edited-variant" || id === "from-scratch") { app.view = "editor"; await loadEditorDemo(id); }
  else if (id === "waterfall") { app.detailId = "playfair-display"; app.detailTab = "waterfall"; }
  else throw new Error(`unknown demo: ${id}`);
}
