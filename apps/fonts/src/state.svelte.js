/**
 * Global app state (Svelte 5 runes). One shared object each view reads and writes.
 * URL params (`?view=library|compare|pairings|poster|editor`, `?theme=`, `?family=`, `?demo=<id>`) set the first state, so every view can be reached directly.
 */
import {readStored, writeStored} from "./lib/storage.js";

export const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
export const VIEWS = [
  {id: "library", label: "Library"}, {id: "compare", label: "Compare"}, {id: "pairings", label: "Pairings"},
  {id: "poster", label: "Poster"}, {id: "editor", label: "Editor"},
];
const params = new URLSearchParams(location.search);
const paramOr = (name, allowed, fallback) => allowed.includes(params.get(name)) ? params.get(name) : fallback;

export const app = $state({
  view: paramOr("view", VIEWS.map(view => view.id), readStored("view", "library")),
  theme: paramOr("theme", ["light", "dark"], readStored("theme", "dark")),
  family: paramOr("family", FAMILIES, readStored("family", FAMILIES[0])),
  catalogue: null,        // loaded by App: {families, byId, designers, scripts, generated}
  error: null,            // a load failure, shown in place of the views
  favourites: readStored("favourites", []),  // catalogue ids
  detailId: null,         // catalogue id shown in the detail dialog
  compareIds: readStored("compare", []),     // catalogue ids shown side by side
  pairing: {heading: "playfair-display", body: "source-sans-3", mode: "board"},  // mode: board (magazine layout) | list (suggestions)
  detailTab: ["glyphs", "waterfall", "paragraph", "features", "styles"].includes(params.get("tab")) ? params.get("tab") : "glyphs",    // the detail dialog's open tab
  poster: {id: "abril-fatface", layout: "swiss", palette: "ink", text: ""},       // the Poster view's font, layout and custom headline
  status: "",             // a one-line message shown at the right of the status area (saved, loaded, error)
});

/** The Library's search, sort, layout and filters (kept when the user visits another view). */
export const library = $state({
  query: "", sort: "pop", layout: "grid", preset: "sentence",
  filters: {categories: [], script: "", designer: "", minStyles: 0, variableOnly: false, favouritesOnly: false},
});

/** The preview text controls the Library, Compare and Pairings views share. */
export const preview = $state({text: "", size: 40, weight: 400, lineHeight: 1.2, italic: false});

/**
 * Ends of the preview sliders (Library, Compare, the detail dialog's Paragraph tab). The bottoms and the weight range are the
 * technical ones: CSS font-weight takes 1..1000, a 0 px font draws nothing, and a negative line-height is invalid CSS. The size
 * and leading tops are only where the slider stops (a range needs two ends); there is no typed entry yet (see the limits report).
 */
export const PREVIEW_SIZE = {min: 1, max: 200}, PREVIEW_WEIGHT = {min: 1, max: 1000}, PREVIEW_LEADING = {min: 0, max: 2.2, step: 0.05};

$effect.root(() => {
  $effect(() => writeStored("view", app.view));
  $effect(() => writeStored("theme", app.theme));
  $effect(() => writeStored("family", app.family));
  $effect(() => writeStored("favourites", app.favourites));
  $effect(() => writeStored("compare", app.compareIds));
  $effect(() => Object.assign(document.documentElement.dataset, {theme: app.theme, family: app.family}));
});

/** Command. Adds the id to the list if absent, else removes it. Returns the new list (a new array, so state updates). */
export const toggled = (list, id) => list.includes(id) ? list.filter(each => each !== id) : [...list, id];

/** Command. Shows a one-line message in the status area. */
export const say = message => { app.status = message; };

export const urlDemo = params.get("demo");
export const urlDetail = params.get("detail");  // ?detail=<family id> opens that family's detail dialog
