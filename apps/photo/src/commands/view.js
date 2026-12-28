// View commands: zoom, fit, pixel grid, quick mask, theme and colour family.
import {app} from "../state/app.svelte.js";
import {zoomAbout} from "../tools/basic.svelte.js";

const ZOOM_STEP = 1.25;  // a menu zoom step
const FIT_MARGIN = 0.92;  // fit leaves a little pasteboard round the image so its edges stay visible

/** Every colour family the kit ships; each has a light and a dark mode. */
export const FAMILIES = ["graphite", "nocturne", "whiteboard", "tide", "sandstone", "loam"];

/**
 * Pure function. The view that centres a w×h document in a free area of the viewport at a zoom.
 *
 * @param {number} w - Document width
 * @param {number} h - Document height
 * @param {{x:number,y:number,w:number,h:number}} area - The free rectangle of the viewport, CSS pixels
 * @param {number} zoom
 * @returns {{zoom:number, panX:number, panY:number}}
 *
 * @example centredView(100, 50, {x: 0, y: 0, w: 400, h: 300}, 2) // {zoom: 2, panX: 100, panY: 100}
 * @example centredView(100, 50, {x: 100, y: 0, w: 400, h: 300}, 2) // {zoom: 2, panX: 200, panY: 100}
 */
export function centredView(w, h, area, zoom) {
  return {zoom, panX: area.x + (area.w - w * zoom) / 2, panY: area.y + (area.h - h * zoom) / 2};
}

/** Query. The part of the viewport not covered by docked clusters or the open drawer. */
export function freeArea() {
  const {w, h} = app.viewportSize, {top, right, bottom, left} = app.insets;
  return {x: left, y: top, w: Math.max(1, w - left - right), h: Math.max(1, h - top - bottom)};
}

/** Command. Fit the whole document in the free area. */
export function fitView(editor) {
  const area = freeArea();
  if (app.viewportSize.w === 0) return;
  const zoom = Math.min(area.w / editor.doc.width, area.h / editor.doc.height) * FIT_MARGIN;
  Object.assign(editor.view, centredView(editor.doc.width, editor.doc.height, area, zoom));
}

/** Command. Zoom about the free area's centre. */
function zoomBy(editor, factor) {
  const area = freeArea();
  Object.assign(editor.view, zoomAbout(editor.view, factor, area.x + area.w / 2, area.y + area.h / 2));
}

/** Command. Set the zoom (1 = 100%) about the free area's centre. */
export function zoomTo(editor, zoom) {
  zoomBy(editor, zoom / editor.view.zoom);
}

const colourFamily = family => ({label: `Colours: ${family}`, icon: "mdi:palette-outline", noDocument: true, checked: () => app.family === family, run: () => { app.family = family; }});

export const VIEW_COMMANDS = {
  "view.zoomIn": {label: "Zoom in", shortcut: "Mod+=", alsoShortcuts: ["Mod++"], icon: "mdi:magnify-plus-outline", run: editor => zoomBy(editor, ZOOM_STEP)},
  "view.zoomOut": {label: "Zoom out", shortcut: "Mod+-", icon: "mdi:magnify-minus-outline", run: editor => zoomBy(editor, 1 / ZOOM_STEP)},
  "view.fit": {label: "Fit on screen", shortcut: "Mod+0", icon: "mdi:fit-to-screen-outline", run: fitView},
  "view.actual": {label: "Actual pixels", shortcut: "Mod+1", icon: "mdi:numeric-1-box-outline", run: editor => zoomTo(editor, 1)},
  "view.double": {label: "Zoom 200%", shortcut: "Mod+2", icon: "mdi:numeric-2-box-outline", run: editor => zoomTo(editor, 2)},
  "view.half": {label: "Zoom 50%", shortcut: "Mod+3", icon: "mdi:numeric-3-box-outline", run: editor => zoomTo(editor, 0.5)},
  "view.grid": {label: "Pixel grid", shortcut: "Mod+'", icon: "mdi:grid", noDocument: true, checked: () => app.grid, run: () => { app.grid = !app.grid; }},
  "view.quickMask": {label: "Quick mask", shortcut: "Q", icon: "mdi:circle-opacity", noDocument: true, checked: () => app.quickMask, run: () => { app.quickMask = !app.quickMask; }},
  "view.theme": {label: "Dark mode", shortcut: "Shift+Mod+L", icon: "mdi:theme-light-dark", noDocument: true, checked: () => app.theme === "dark", run: () => { app.theme = app.theme === "dark" ? "light" : "dark"; }},
  ...Object.fromEntries(FAMILIES.map(family => [`view.family.${family}`, colourFamily(family)])),
  "view.panel.layers": {label: "Layers panel", shortcut: "F7", icon: "mdi:layers-outline", noDocument: true, checked: () => app.panel === "layers", run: () => { app.panel = app.panel === "layers" ? null : "layers"; }},
  "view.panel.adjust": {label: "Properties panel", shortcut: "F8", icon: "mdi:tune-variant", noDocument: true, checked: () => app.panel === "adjust", run: () => { app.panel = app.panel === "adjust" ? null : "adjust"; }},
  "view.panel.history": {label: "History panel", shortcut: "F9", icon: "mdi:history", noDocument: true, checked: () => app.panel === "history", run: () => { app.panel = app.panel === "history" ? null : "history"; }},
  "view.panel.navigator": {label: "Navigator panel", shortcut: "F10", icon: "mdi:map-outline", noDocument: true, checked: () => app.panel === "navigator", run: () => { app.panel = app.panel === "navigator" ? null : "navigator"; }},
};
