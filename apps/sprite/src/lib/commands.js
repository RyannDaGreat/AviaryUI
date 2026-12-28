/**
 * The command registry: every action the user can run, once, with its label, icon, shortcut keys and what it does.
 * Menus, buttons, the shortcut list and the keyboard handler all read it, so a key, a label and a hint never disagree.
 *
 * A command is {id, label, icon, keys: string[] (first is shown), enabled?: () => boolean, run: () => void}.
 */
import {ed, ui, refs} from "./app.svelte.js";
import {TOOLS} from "./editor.svelte.js";
import {matchesKeys} from "./keys.js";
import {saveProject, openProject, openDemo, importImage} from "./project_io.js";
import {DEMOS} from "../demos/index.js";

const MAX_BRUSH_SIZE = 64;  // the brush is one stamp per pixel of its square: a larger one makes strokes visibly slow
const ZOOM_100 = 1;  // one screen pixel per sprite pixel
const NUDGE_FAST = 10;  // Shift+arrow moves the pixels this far
const SIZE_STEPS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 24, 32, MAX_BRUSH_SIZE];

/** Command. Open a dialog by name. */
const dialog = name => () => refs.dialogs[name].open();
/** Query. Whether the document has a tileset. */
const hasTiles = () => !!ed.doc.tileset;
/** Command. Switch a boolean option and say so. */
const toggleOption = (key, label) => () => { ed.options[key] = !ed.options[key]; ed.say(`${label} ${ed.options[key] ? "on" : "off"}`); };

/** Command. Step the brush size through SIZE_STEPS. */
function stepSize(direction) {
  const at = SIZE_STEPS.findIndex(size => size >= ed.options.size);
  const next = SIZE_STEPS[Math.max(0, Math.min(SIZE_STEPS.length - 1, at + direction))];
  ed.options.size = next;
}

/** Command. Remove the current frame (frames stay at one at least). */
function deleteFrame() {
  const range = ed.frameRange ?? [ed.frame, ed.frame];
  ed.commitFloating();
  ed.doc.removeFrames(Array.from({length: range[1] - range[0] + 1}, (_, i) => range[0] + i));
  ed.clamp();
  ed.frameRange = null;
}

/** Command. Step the active frame by a direction, wrapping around. */
function stepFrame(direction) {
  const count = ed.doc.frames.length;
  ed.frame = (ed.frame + direction + count) % count;
}

/** Command. Crop the canvas to the selection's bounds. */
function cropToSelection() {
  const box = ed.selection?.bounds;
  if (!box) return ed.say("Select an area to crop to");
  const {width, height} = ed.doc;
  const anchor = [width === box.w ? 0 : box.x / (width - box.w), height === box.h ? 0 : box.y / (height - box.h)];  // resize() places old pixels at round(sizeChange * anchor)
  ed.deselect();
  ed.doc.resize(box.w, box.h, {mode: "crop", anchor});
}

/** Command. Nudge the moved pixels (lifting the selection, or the layer, first) by one pixel; Shift moves ten. */
const nudge = (dx, dy) => event => {
  if (!ed.lift()) return;
  const step = event?.shiftKey ? NUDGE_FAST : 1;
  ed.moveFloating(ed.floating.dx + dx * step, ed.floating.dy + dy * step);
};

/** Command. Swap the primary and secondary colours. */
function swapColors() {
  [ed.primary, ed.secondary] = [ed.secondary, ed.primary];
}

const list = [
  // File
  {id: "new", label: "New sprite", icon: "mdi:file-outline", keys: ["Alt+N"], run: dialog("new")},
  {id: "open", label: "Open project", icon: "mdi:folder-open-outline", keys: ["Ctrl+O"], run: () => openProject()},
  {id: "save", label: "Save project", icon: "mdi:content-save-outline", keys: ["Ctrl+S"], run: () => saveProject(false)},
  {id: "saveAs", label: "Save project as", icon: "mdi:content-save-edit-outline", keys: ["Ctrl+Shift+S"], run: () => saveProject(true)},
  {id: "importImage", label: "Import image", icon: "mdi:image-plus-outline", keys: ["Ctrl+I"], run: () => importImage()},
  {id: "export", label: "Export", icon: "mdi:export", keys: ["Ctrl+E"], run: dialog("export")},
  // Edit
  {id: "undo", label: "Undo", icon: "mdi:undo", keys: ["Ctrl+Z"], enabled: () => ed.doc.undoStack.length > 0 || !!ed.floating, run: () => ed.undo()},
  {id: "redo", label: "Redo", icon: "mdi:redo", keys: ["Ctrl+Shift+Z", "Ctrl+Y"], enabled: () => ed.doc.redoStack.length > 0, run: () => ed.redo()},
  {id: "cut", label: "Cut", icon: "mdi:content-cut", keys: ["Ctrl+X"], run: () => ed.cut()},
  {id: "copy", label: "Copy", icon: "mdi:content-copy", keys: ["Ctrl+C"], run: () => ed.copy()},
  {id: "paste", label: "Paste", icon: "mdi:content-paste", keys: ["Ctrl+V"], enabled: () => !!ed.clipboard, run: () => ed.paste()},
  {id: "clear", label: "Clear", icon: "mdi:eraser-variant", keys: ["Delete", "Backspace"], run: () => ed.clearSelected()},
  {id: "selectAll", label: "Select all", icon: "mdi:select-all", keys: ["Ctrl+A"], run: () => ed.selectAll()},
  {id: "deselect", label: "Deselect", icon: "mdi:select-off", keys: ["Ctrl+D"], enabled: () => !!ed.selection, run: () => ed.deselect()},
  {id: "invertSelection", label: "Invert selection", icon: "mdi:select-inverse", keys: ["Alt+I"], run: () => ed.invertSelection()},
  {id: "flipX", label: "Flip horizontal", icon: "mdi:flip-horizontal", keys: ["Shift+H"], run: () => ed.transform("flipX")},
  {id: "flipY", label: "Flip vertical", icon: "mdi:flip-vertical", keys: ["Shift+V"], run: () => ed.transform("flipY")},
  {id: "rotateCW", label: "Rotate clockwise", icon: "mdi:rotate-right", keys: ["Shift+R"], run: () => ed.transform("rotateCW")},
  {id: "rotateCCW", label: "Rotate counter-clockwise", icon: "mdi:rotate-left", keys: ["Shift+E"], run: () => ed.transform("rotateCCW")},
  // Sprite
  {id: "canvasSize", label: "Canvas size", icon: "mdi:resize", keys: ["Alt+C"], run: dialog("canvas")},
  {id: "cropToSelection", label: "Crop to selection", icon: "mdi:crop", keys: [], enabled: () => !!ed.selection, run: cropToSelection},
  {id: "tileset", label: "Tileset", icon: "mdi:view-grid", keys: [], run: dialog("tileset")},
  {id: "palette", label: "Palette", icon: "mdi:palette-outline", keys: [], run: dialog("palette")},
  {id: "ramp", label: "Colour ramp", icon: "mdi:gradient-horizontal", keys: ["Ctrl+R"], run: dialog("ramp")},
  // Layers and frames
  {id: "newLayer", label: "New layer", icon: "mdi:layers-plus", keys: ["Alt+L"], run: () => { ed.layerId = ed.doc.addLayer("pixels", ed.doc.layers.findIndex(l => l.id === ed.layer.id)); }},
  {id: "newTilemapLayer", label: "New tilemap layer", icon: "mdi:view-grid-plus", keys: [], enabled: hasTiles, run: () => { ed.layerId = ed.doc.addLayer("tiles", ed.doc.layers.findIndex(l => l.id === ed.layer.id)); }},
  {id: "newFrame", label: "New frame", icon: "mdi:plus-box-outline", keys: ["N"], run: () => { ed.commitFloating(); ed.frame = ed.doc.addFrame(ed.frame, false); }},
  {id: "duplicateFrame", label: "Duplicate frame", icon: "mdi:content-duplicate", keys: ["Shift+N"], run: () => { ed.commitFloating(); ed.frame = ed.doc.addFrame(ed.frame, true); }},
  {id: "deleteFrame", label: "Delete frame", icon: "mdi:delete-outline", keys: [], enabled: () => ed.doc.frames.length > 1, run: deleteFrame},
  {id: "prevFrame", label: "Previous frame", icon: "mdi:skip-previous", keys: [","], run: () => stepFrame(-1)},
  {id: "nextFrame", label: "Next frame", icon: "mdi:skip-next", keys: ["."], run: () => stepFrame(1)},
  {id: "play", label: "Play or pause", icon: "mdi:play", keys: ["P"], run: () => { ed.commitFloating(); ed.playing = !ed.playing; }},
  {id: "onion", label: "Onion skin", icon: "mdi:layers-triple-outline", keys: ["Shift+O"], run: () => { ed.onion.enabled = !ed.onion.enabled; }},
  // View
  {id: "zoomIn", label: "Zoom in", icon: "mdi:magnify-plus-outline", keys: ["=", "Plus"], run: () => refs.canvas?.zoomStep(1)},
  {id: "zoomOut", label: "Zoom out", icon: "mdi:magnify-minus-outline", keys: ["-"], run: () => refs.canvas?.zoomStep(-1)},
  {id: "zoomFit", label: "Fit to window", icon: "mdi:fit-to-screen-outline", keys: ["0"], run: () => refs.canvas?.fit()},
  {id: "zoom100", label: "Actual size", icon: "mdi:numeric-1-box-outline", keys: ["1"], run: () => refs.canvas?.zoomTo(ZOOM_100)},
  {id: "grid", label: "Pixel grid", icon: "mdi:grid", keys: ["#"], run: () => { ed.grid = !ed.grid; }},
  {id: "shortcuts", label: "Keyboard shortcuts", icon: "mdi:keyboard-outline", keys: ["?"], run: dialog("shortcuts")},
  // Options and colours
  {id: "swapColors", label: "Swap colours", icon: "mdi:swap-horizontal", keys: ["X"], run: swapColors},
  {id: "sizeUp", label: "Bigger brush", icon: "mdi:plus", keys: ["]"], run: () => stepSize(1)},
  {id: "sizeDown", label: "Smaller brush", icon: "mdi:minus", keys: ["["], run: () => stepSize(-1)},
  {id: "mirrorX", label: "Mirror left-right", icon: "mdi:reflect-vertical", keys: ["Alt+H"], run: toggleOption("mirrorX", "Mirror left-right")},
  {id: "mirrorY", label: "Mirror up-down", icon: "mdi:reflect-horizontal", keys: ["Alt+V"], run: toggleOption("mirrorY", "Mirror up-down")},
  {id: "pixelPerfect", label: "Pixel-perfect strokes", icon: "mdi:vector-polyline", keys: ["Alt+P"], run: toggleOption("pixelPerfect", "Pixel-perfect")},
  {id: "tileMode", label: "Tilemap: place tiles or draw pixels", icon: "mdi:view-grid", keys: ["T"], enabled: () => ed.layer.kind === "tiles", run: () => { ed.tileMode = ed.tileMode === "map" ? "pixels" : "map"; }},
  ...[["Left", -1, 0, "mdi:arrow-left"], ["Right", 1, 0, "mdi:arrow-right"], ["Up", 0, -1, "mdi:arrow-up"], ["Down", 0, 1, "mdi:arrow-down"]].map(([name, dx, dy, icon]) => ({id: `nudge${name}`, label: `Nudge ${name.toLowerCase()}`, icon,
    keys: [`Arrow${name}`, `Shift+Arrow${name}`], enabled: () => ed.tool === "move" || !!ed.floating, run: nudge(dx, dy)})),
  {id: "commit", label: "Drop moved pixels", icon: "mdi:check", keys: ["Enter"], enabled: () => !!ed.floating, run: () => ed.commitFloating()},
  {id: "cancel", label: "Cancel move or selection", icon: "mdi:close", keys: ["Escape"], run: () => (ed.floating ? ed.cancelFloating() : ed.deselect())},
  ...TOOLS.map(tool => ({id: `tool:${tool.id}`, label: tool.name, icon: tool.icon, keys: [tool.key.toUpperCase()], run: () => { ed.tool = tool.id; }})),
  ...DEMOS.map(demo => ({id: `demo:${demo.id}`, label: demo.name, icon: "mdi:penguin", keys: [], run: () => openDemo(demo.id)})),
];

export const COMMANDS = Object.fromEntries(list.map(command => [command.id, command]));

/** Query. A command by id; throws for an unknown id so a typo in a menu is reported at once. */
export function command(id) {
  const found = COMMANDS[id];
  if (!found) throw new Error(`No command "${id}"`);
  return found;
}

/** Query. Whether a command can run now. */
export const isEnabled = id => command(id).enabled?.() ?? true;

/** Command. Run a command by id (nothing when it is disabled); `event` is the key event that triggered it, if any. */
export function run(id, event) {
  const found = command(id);
  if (isEnabled(id)) found.run(event);
}

/** Query. The first shortcut of a command as text, or "". */
export const shortcut = id => command(id).keys[0] ?? "";

/**
 * Query. The command whose shortcut a key event is, or null. Typing in a text field and key combinations with the
 * browser's own meaning (Ctrl+R reloads, which is why Ramp uses it only when the page has focus) are the caller's concern.
 */
export function commandForEvent(event) {
  return list.find(entry => entry.keys.some(keys => matchesKeys(keys, event))) ?? null;
}

/** Menu structure: a menu's name and the command ids in it, "-" lines being group breaks. */
export const MENUS = [
  {name: "File", items: ["new", "open", "save", "saveAs", "importImage", "export"]},
  {name: "Edit", items: ["undo", "redo", "cut", "copy", "paste", "clear", "selectAll", "deselect", "invertSelection", "flipX", "flipY", "rotateCW", "rotateCCW"]},
  {name: "Sprite", items: ["canvasSize", "cropToSelection", "palette", "ramp", "tileset", "newLayer", "newTilemapLayer", "newFrame", "duplicateFrame", "deleteFrame"]},
  {name: "View", items: ["zoomIn", "zoomOut", "zoomFit", "zoom100", "grid", "onion", "play", "shortcuts"]},
];
