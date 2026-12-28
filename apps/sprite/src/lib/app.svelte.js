/**
 * The one editor for the page, the interface state around it (theme, dialogs, status), and the URL parameters that open
 * specific views for checks and links.
 *
 * URL parameters: ?demo=<id> opens a demo, ?theme=light|dark, ?family=<family>, ?dialog=<name> opens a dialog
 * (new, canvas, color, export, palette, ramp, shortcuts, tags, tileset), ?blank=WxH starts an empty sprite, ?tool=<id>, ?frame=<n>, ?zoom=<n> (screen pixels per sprite pixel).
 */
import {Editor} from "./editor.svelte.js";

export const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
const STORAGE_KEY = "penguin-sprite-look";

export const ed = new Editor();

/** Command (reads storage). The saved look {family, mode}, or {} when nothing is saved or the browser blocks storage (reported in the console). */
function savedLook() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch (error) {
    console.warn("Penguin Sprite cannot read its saved look (storage is blocked or damaged):", error);
    return {};
  }
}

const params = new URLSearchParams(location.search);
const saved = savedLook();

/** Interface state. `handle` is the file the project was last saved to or opened from (File System Access), or null. */
export const ui = $state({
  family: params.get("family") ?? saved.family ?? FAMILIES[0],
  mode: params.get("theme") ?? saved.mode ?? "dark",
  hover: null,  // {x, y, color} under the pointer, or null
  handle: null,
  zoom: 1,
  previewScale: 1,
  playbackFps: null,  // measured playback rate while playing
  recent: [],  // recently used colours (pixels), newest first
});

/** Non-reactive references set by the page's components: the canvas view and the dialogs. */
export const refs = {canvas: null, dialogs: {}};

/** Command. Apply the family and mode to the page and remember them. */
export function applyLook() {
  Object.assign(document.documentElement.dataset, {family: ui.family, theme: ui.mode});
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({family: ui.family, mode: ui.mode}));
  } catch (error) {
    console.warn("Penguin Sprite cannot save its look (storage is blocked):", error);
  }
}

/** Query. A URL parameter, or null. */
export const param = name => params.get(name);
