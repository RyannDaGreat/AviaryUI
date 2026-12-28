/**
 * Design commands for the Design and View tabs, the Format pane's slide section and the master rail: themes, colour
 * variants, theme colours and fonts, slide size, backgrounds, slide master view and its layouts. Each deck change is
 * one undo step (edit). Pure helpers live in theme-ops.js.
 */
import {app, edit, currentSlide, toast} from "../lib/state/app.svelte.js";
import {layoutOf} from "../lib/model/deck.js";
import {themeById, variantsOf, variantOfColors} from "../lib/model/themes.js";
import {ask} from "../aviary/javascript/ask.svelte.js";
import {themedMasters, resizedDeck, duplicateLayout, uniqueName, layoutUse, solidHex} from "./theme-ops.js";
import {panes} from "./view-prefs.svelte.js";
import {canvasActions} from "../canvas/view.svelte.js";
import {tick} from "svelte";

/**
 * Command. Apply a built-in theme (in one of its variants): the deck takes its colours and fonts, and every master and
 * standard layout is redrawn in it. Slides keep their layouts and content.
 *
 * @param {string} id - theme id
 * @param {string} [variantId]
 */
export function applyTheme(id, variantId) {
  const theme = themeById(id, variantId);
  edit(`Theme: ${theme.name}`, deck => {
    deck.masters = themedMasters($state.snapshot(deck.masters), theme, $state.snapshot(deck.size));
    deck.theme = theme;
  });
}

/**
 * Command. Switch the deck's colours to one of its theme's variants (fonts and decorations stay).
 *
 * @param {string} variantId
 */
export function applyVariant(variantId) {
  const variant = variantsOf(app.deck.theme.id).find(v => v.id === variantId);
  if (!variant) throw new Error(`Theme "${app.deck.theme.id}" has no variant "${variantId}"`);
  edit(`Colours: ${variant.name}`, deck => { deck.theme.colors = structuredClone(variant.colors); deck.theme.variant = variant.id; delete deck.theme.baseVariant; });
}

/**
 * Command. Set one theme colour slot. A slot reference ("accent2", "text/40") is resolved to its current hex first,
 * since a slot cannot name itself.
 *
 * @param {string} slot - e.g. "accent1"
 * @param {string} color - "#rrggbb" or a slot reference
 */
export function setThemeColor(slot, color) {
  const hex = solidHex(color, app.deck.theme);
  if (!hex) throw new Error(`A theme colour must be a hex colour, got "${color}"`);
  edit(`Theme colour: ${slot}`, deck => {
    const was = deck.theme.variant;
    deck.theme.colors[slot] = hex;
    deck.theme.variant = variantOfColors(deck.theme.id, deck.theme.colors);
    // (slides qa) remember the variant the edit started from, so "Reset" in the Theme colours dialog goes back to it (it used to jump to the first, light, variant)
    if (deck.theme.variant === "custom" && was !== "custom") deck.theme.baseVariant = was;
  });
}

/**
 * Command. Set the theme's heading and/or body font.
 *
 * @param {{heading?: string, body?: string}} fonts
 */
export function setThemeFonts(fonts) {
  edit("Theme fonts", deck => { deck.theme.fonts = {...deck.theme.fonts, ...fonts}; });
}

/**
 * Command. Change the slide size. When the deck has content, asks whether to scale it to the new size or keep its
 * positions. Masters and layouts always follow the new size.
 *
 * @param {{w: number, h: number}} size - slide units (96 per inch)
 * @returns {Promise<void>}
 */
export async function setSlideSize(size) {
  if (size.w === app.deck.size.w && size.h === app.deck.size.h) return;
  const hasContent = app.deck.slides.some(slide => slide.elements.some(el => el.x !== undefined || el.type === "connector"));
  const mode = hasContent ? await ask("Slide size", "Scale the slides' content to fit the new size, or keep its positions and sizes?",
    [{value: "cancel", label: "Cancel"}, {value: "keep", label: "Keep"}, {value: "scale", label: "Scale"}]) : "scale";
  if (!mode || mode === "cancel") return;
  edit("Slide size", deck => {
    const next = resizedDeck($state.snapshot(deck), size, mode);
    deck.size = next.size;
    deck.masters = next.masters;
    deck.slides = next.slides;
  });
  await tick();
  canvasActions.fit();  // the canvas shows the whole slide at its new shape
  toast(`Slide size ${Math.round(size.w / 0.96) / 100} × ${Math.round(size.h / 0.96) / 100} in`);
}

/**
 * Query. What the background controls edit: the current slide, or in master view the master or layout on the canvas.
 *
 * @returns {{kind: "slide"|"layout"|"master", target: object, master: object, layout: object|null}|null}
 */
export function backgroundTarget() {
  if (app.view === "master" && app.masterTarget) {
    const master = app.deck.masters.find(m => m.id === app.masterTarget.masterId);
    if (!master) return null;
    const layout = master.layouts.find(l => l.id === app.masterTarget.layoutId) ?? null;
    return layout ? {kind: "layout", target: layout, master, layout} : {kind: "master", target: master, master, layout: null};
  }
  const slide = currentSlide();
  if (!slide) return null;
  const {master, layout} = layoutOf(app.deck, slide);
  return {kind: "slide", target: slide, master, layout};
}

/**
 * Query. The live object the background controls edit, found again inside an edit (the deck may have been replaced).
 *
 * @param {object} deck
 * @returns {object}
 */
function liveTarget(deck) {
  const t = backgroundTarget();
  if (!t) throw new Error("Nothing to set a background on");
  if (t.kind === "slide") return deck.slides[app.slideIndex];
  const master = deck.masters.find(m => m.id === t.master.id);
  return t.kind === "master" ? master : master.layouts.find(l => l.id === t.layout.id);
}

/**
 * Command. Set the background fill of the background target (null: follow the layout or master).
 *
 * @param {object|null} fill
 * @param {string} [label]
 */
export function setBackground(fill, label = "Background") {
  edit(label, deck => { liveTarget(deck).background = fill && $state.snapshot(fill); });  // snapshot: the fill may hold live deck arrays (a stop list being edited)
}

/**
 * Command. Hide or show the master's (and on a slide, the layout's) graphics under the background target.
 *
 * @param {boolean} hide
 */
export function setHideGraphics(hide) {
  edit(hide ? "Hide background graphics" : "Show background graphics", deck => {
    const t = liveTarget(deck);
    const key = backgroundTarget().kind === "slide" ? "hideMasterGraphics" : "hideMaster";
    if (hide) t[key] = true; else delete t[key];
  });
}

/** Command. Give every slide the current slide's background (and its hidden-graphics choice). */
export function applyBackgroundToAll() {
  const slide = currentSlide();
  const fill = $state.snapshot(slide.background), hide = Boolean(slide.hideMasterGraphics);
  edit("Apply background to all", deck => {
    for (const s of deck.slides) {
      s.background = fill && structuredClone(fill);
      if (hide) s.hideMasterGraphics = true; else delete s.hideMasterGraphics;
    }
  });
  toast(`Background applied to ${app.deck.slides.length} slides`);
}

/** Command. Open the Format pane on the slide's background (selection cleared, side pane shown). */
export function formatBackground() {
  app.selection = [];
  app.editingTextId = null;
  app.pane = "format";
  panes.side = true;
}

/* ---------- slide master view ---------- */

/** Command. Enter slide master view on the current slide's layout. */
export function openMasterView() {
  const slide = currentSlide();
  const {master, layout} = layoutOf(app.deck, slide);
  app.selection = [];
  app.editingTextId = null;
  app.masterTarget = {masterId: master.id, layoutId: layout.id};
  app.view = "master";
}

/** Command. Leave slide master view, back to the normal view. */
export function closeMasterView() {
  app.selection = [];
  app.editingTextId = null;
  app.view = "normal";
  app.masterTarget = null;
}

/**
 * Command. Edit a master (layoutId null) or one of its layouts on the canvas.
 *
 * @param {string} masterId
 * @param {string|null} layoutId
 */
export function selectMasterTarget(masterId, layoutId) {
  app.selection = [];
  app.editingTextId = null;
  app.masterTarget = {masterId, layoutId};
}

/** Query. The master shown in master view. @returns {object|undefined} */
export function viewedMaster() {
  return app.deck.masters.find(m => m.id === app.masterTarget?.masterId);
}

/** Command. Insert a copy of the layout being edited (or of the master's first layout) after it, and edit the copy. */
export function insertLayout() {
  const master = viewedMaster();
  if (!master) return;
  const index = Math.max(0, master.layouts.findIndex(l => l.id === app.masterTarget.layoutId));
  const source = $state.snapshot(master.layouts[index]);
  const copy = duplicateLayout(source, uniqueName(source.name, master.layouts.map(l => l.name)));
  edit("Insert layout", deck => { deck.masters.find(m => m.id === master.id).layouts.splice(index + 1, 0, copy); });
  selectMasterTarget(master.id, copy.id);
}

/**
 * Command. Rename a layout (blank names are refused: the layout menus need something to show).
 *
 * @param {string} layoutId
 * @param {string} name
 */
export function renameLayout(layoutId, name) {
  const clean = name.trim();
  if (!clean) { toast("A layout needs a name", "error"); return; }
  edit("Rename layout", deck => { deck.masters.find(m => m.id === app.masterTarget.masterId).layouts.find(l => l.id === layoutId).name = clean; });
}

/**
 * Command. Delete a layout no slide uses (a master keeps at least one layout: new slides need one).
 *
 * @param {string} layoutId
 */
export function deleteLayout(layoutId) {
  const master = viewedMaster();
  const used = layoutUse(app.deck.slides).get(layoutId) ?? 0;
  if (used) { toast(`This layout is used by ${used} slide${used === 1 ? "" : "s"}`, "error"); return; }
  if (master.layouts.length < 2) { toast("A master keeps at least one layout", "error"); return; }
  const index = master.layouts.findIndex(l => l.id === layoutId);
  edit("Delete layout", deck => { const m = deck.masters.find(x => x.id === master.id); m.layouts = m.layouts.filter(l => l.id !== layoutId); });
  selectMasterTarget(master.id, master.layouts[Math.min(index, master.layouts.length - 1)].id);
}
