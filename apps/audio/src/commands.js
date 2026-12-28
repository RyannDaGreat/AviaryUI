/**
 * The command table: one row per user action, holding its name, icon, shortcut and what it does. Menus, the transport
 * bars, the shortcut handler and the Shortcuts dialog all read this table, so a shortcut shown is a shortcut bound.
 */
import {session} from "./state.svelte.js";
import * as act from "./actions.js";
import {EFFECTS} from "./audio/dsp/effects.js";
import {GENERATORS} from "./audio/dsp/generators.js";
import {DEMOS} from "./demos/index.js";
import {COLORMAPS} from "./audio/dsp/colormaps.js";
import {setColormap, spectra} from "./ui/spectra.svelte.js";
import {displayKeys, eventKeys} from "./keys.js";

const NUDGE_FAST = 10;  // Shift + arrow moves ten steps; a step is one screen pixel, so at high zoom it is one sample
const SELECTED_VIEW = view => () => session.selection.tracks.forEach(id => act.updateTrack(id, {view}, "Track view"));
const hasTracks = () => session.project.tracks.length > 0;
const hasRange = () => session.hasSelection && session.selection.tracks.length > 0;
const openDialog = (name, extra = {}) => { session.dialog = {name, ...extra}; };
const showPanel = (panel) => { session.panel = panel; };

/** Command. Moves the cursor (or, with extend, the selection's moving end) by `steps` screen pixels, at least one sample each. */
function nudge(steps, extend) {
  const step = Math.max(1, Math.round(1 / session.view.scale)) * steps;
  const {start, end} = session.selection;
  if (extend) {
    const anchor = session.playhead === end ? start : end, head = Math.max(0, (session.playhead === end ? end : start) + step);
    act.setRange(anchor, head);
    session.playhead = head;
  } else {
    const at = Math.max(0, (session.hasSelection ? (steps < 0 ? start : end) : session.playhead) + step);
    session.selection = {...session.selection, start: at, end: at};
    session.playhead = at;
  }
  session.follow(session.playhead);
}

/**
 * Every command. `keys` is the shortcut (Ctrl means Ctrl or Cmd); `also` lists extra keys that run it; `can` says when
 * it is available (menus show it disabled otherwise).
 *
 * @type {{id: string, label: string, icon?: string, keys?: string, also?: string[], group: string, run: () => void, can?: () => boolean}[]}
 */
export const COMMANDS = [
  // File
  {id: "new", label: "New project", icon: "mdi:file-outline", group: "File", run: act.newProject},
  {id: "open", label: "Open project or audio…", icon: "mdi:folder-open-outline", keys: "Ctrl+O", group: "File", run: () => act.openProjectFile()},
  {id: "save", label: "Save project…", icon: "mdi:content-save-outline", keys: "Ctrl+S", group: "File", run: act.saveProjectFile, can: hasTracks},
  {id: "import", label: "Import audio…", icon: "mdi:file-music-outline", keys: "Ctrl+I", group: "File", run: () => act.importAudio()},
  {id: "export", label: "Export audio…", icon: "mdi:export", keys: "Ctrl+E", group: "File", run: () => openDialog("export"), can: hasTracks},
  {id: "exportLabels", label: "Export labels…", icon: "mdi:label-multiple-outline", group: "File", run: act.exportLabels, can: () => session.project.labels.length > 0},
  {id: "importLabels", label: "Import labels…", icon: "mdi:label-multiple-outline", group: "File", run: act.importLabels},
  // Edit
  {id: "undo", label: "Undo", icon: "mdi:undo", keys: "Ctrl+Z", group: "Edit", run: () => session.undo(), can: () => session.past.length > 0},
  {id: "redo", label: "Redo", icon: "mdi:redo", keys: "Ctrl+Shift+Z", also: ["Ctrl+Y"], group: "Edit", run: () => session.redo(), can: () => session.future.length > 0},
  {id: "cut", label: "Cut", icon: "mdi:content-cut", keys: "Ctrl+X", group: "Edit", run: act.cut, can: hasRange},
  {id: "copy", label: "Copy", icon: "mdi:content-copy", keys: "Ctrl+C", group: "Edit", run: act.copy, can: hasRange},
  {id: "paste", label: "Paste", icon: "mdi:content-paste", keys: "Ctrl+V", group: "Edit", run: act.paste, can: () => Boolean(session.clipboard)},
  {id: "delete", label: "Delete", icon: "mdi:delete-outline", keys: "Delete", also: ["Backspace"], group: "Edit", run: () => act.remove(), can: hasRange},
  {id: "silence", label: "Silence selection", icon: "mdi:volume-off", keys: "Shift+Delete", group: "Edit", run: act.silence, can: hasRange},
  {id: "trim", label: "Trim to selection", icon: "mdi:crop", keys: "T", group: "Edit", run: act.trim, can: hasRange},
  {id: "split", label: "Split at cursor", icon: "mdi:content-cut", keys: "S", group: "Edit", run: act.split, can: hasTracks},
  {id: "duplicate", label: "Duplicate to new track", icon: "mdi:content-duplicate", keys: "Ctrl+D", group: "Edit", run: act.duplicate, can: hasRange},
  {id: "selectAll", label: "Select all", icon: "mdi:select-all", keys: "Ctrl+A", group: "Edit", run: act.selectAll, can: hasTracks},
  {id: "selectNone", label: "Select none", icon: "mdi:select-off", keys: "Escape", group: "Edit", run: act.selectNone},
  {id: "selectToStart", label: "Select to start", icon: "mdi:format-horizontal-align-left", keys: "Shift+Home", group: "Edit", run: act.selectToStart, can: hasTracks},
  {id: "selectToEnd", label: "Select to end", icon: "mdi:format-horizontal-align-right", keys: "Shift+End", group: "Edit", run: act.selectToEnd, can: hasTracks},
  // Transport
  {id: "play", label: "Play / stop", icon: "mdi:play", keys: "Space", group: "Transport", run: act.togglePlay, can: hasTracks},
  {id: "stop", label: "Stop", icon: "mdi:stop", keys: "Enter", group: "Transport", run: act.stop},
  {id: "record", label: "Record", icon: "mdi:record", keys: "R", group: "Transport", run: () => act.record(session.deviceId)},
  {id: "loop", label: "Loop", icon: "mdi:repeat", keys: "L", group: "Transport", run: () => { session.loop = !session.loop; }},
  {id: "toStart", label: "Go to start", icon: "mdi:skip-previous", keys: "Home", group: "Transport", run: act.toStart},
  {id: "toEnd", label: "Go to end", icon: "mdi:skip-next", keys: "End", group: "Transport", run: act.toEnd},
  {id: "left", label: "Cursor left", keys: "ArrowLeft", group: "Transport", run: () => nudge(-1, false)},
  {id: "right", label: "Cursor right", keys: "ArrowRight", group: "Transport", run: () => nudge(1, false)},
  {id: "leftFast", label: "Cursor left, 10 steps", keys: "Ctrl+ArrowLeft", group: "Transport", run: () => nudge(-NUDGE_FAST, false)},
  {id: "rightFast", label: "Cursor right, 10 steps", keys: "Ctrl+ArrowRight", group: "Transport", run: () => nudge(NUDGE_FAST, false)},
  {id: "extendLeft", label: "Extend selection left", keys: "Shift+ArrowLeft", group: "Transport", run: () => nudge(-1, true)},
  {id: "extendRight", label: "Extend selection right", keys: "Shift+ArrowRight", group: "Transport", run: () => nudge(1, true)},
  // View
  {id: "zoomIn", label: "Zoom in", icon: "mdi:magnify-plus-outline", keys: "=", also: ["+"], group: "View", run: () => session.zoomIn()},
  {id: "zoomOut", label: "Zoom out", icon: "mdi:magnify-minus-outline", keys: "-", group: "View", run: () => session.zoomOut()},
  {id: "zoomFit", label: "Fit project", icon: "mdi:fit-to-screen-outline", keys: "F", group: "View", run: () => session.fit()},
  {id: "zoomSel", label: "Zoom to selection", icon: "mdi:arrow-expand-horizontal", keys: "E", group: "View", run: () => session.zoomTo(session.selection.start, session.selection.end), can: () => session.hasSelection},
  {id: "viewWave", label: "Waveform", icon: "mdi:waveform", group: "View", run: SELECTED_VIEW("wave")},
  {id: "viewSpectrum", label: "Spectrogram", icon: "mdi:chart-bar-stacked", group: "View", run: SELECTED_VIEW("spectrum")},
  {id: "viewBoth", label: "Waveform and spectrogram", icon: "mdi:view-split-horizontal", keys: "V", group: "View", run: SELECTED_VIEW("both")},
  {id: "follow", label: "Follow playhead", icon: "mdi:target", group: "View", run: () => { session.followPlayhead = !session.followPlayhead; }},
  {id: "toolSelect", label: "Selection tool", icon: "mdi:cursor-text", keys: "1", group: "View", run: () => { session.tool = "select"; }},
  {id: "toolShift", label: "Time-shift tool", icon: "mdi:arrow-left-right", keys: "2", group: "View", run: () => { session.tool = "shift"; }},
  {id: "toolEnvelope", label: "Envelope tool", icon: "mdi:vector-polyline", keys: "3", group: "View", run: () => { session.tool = "envelope"; }},
  // Tracks and labels
  {id: "newTrack", label: "New track", icon: "mdi:plus", keys: "Ctrl+Shift+A", group: "Tracks", run: () => act.newTrack()},
  {id: "removeTracks", label: "Remove selected tracks", icon: "mdi:delete-outline", group: "Tracks", run: () => session.selection.tracks.forEach(act.removeTrack), can: () => session.selection.tracks.length > 0},
  {id: "label", label: "Add label", icon: "mdi:label-outline", keys: "B", group: "Tracks", run: () => { const label = act.addLabel(); session.editLabel = label.id; }, can: hasTracks},
  {id: "applyLast", label: "Apply effect", icon: "mdi:auto-fix", keys: "Ctrl+Enter", group: "Effects", run: () => document.querySelector("[data-apply-effect]")?.click()},
  {id: "previewLast", label: "Preview effect", icon: "mdi:play-circle-outline", keys: "Shift+Enter", group: "Effects", run: () => document.querySelector("[data-preview-effect]")?.click()},
  // Help
  {id: "help", label: "Keyboard shortcuts", icon: "mdi:keyboard-outline", keys: "?", group: "Help", run: () => openDialog("help")},
  {id: "about", label: "About Penguin Audio", icon: "mdi:information-outline", group: "Help", run: () => openDialog("about")},
];

const byId = new Map(COMMANDS.map(command => [command.id, command]));

/**
 * Query. The command with that id; throws for an unknown id so a typo in a menu fails loudly.
 *
 * @param {string} id
 * @example command("undo").label // "Undo"
 */
export function command(id) {
  const found = byId.get(id);
  if (!found) throw new Error(`Unknown command "${id}"`);
  return found;
}

/**
 * Query. A menu row for a command (reads the session for the disabled state, so call it inside a $derived).
 *
 * @param {string} id
 * @param {object} [extra] - fields to override or add: group (separator above), label, icon
 * @example menuRow("undo") // {value: "undo", label: "Undo", keys: "Ctrl+Z", disabled: true, run}
 */
export function menuRow(id, extra = {}) {
  const c = command(id);
  return {value: c.id, label: c.label, icon: c.icon, keys: c.keys && displayKeys(c.keys), disabled: c.can ? !c.can() : false, run: c.run, ...extra};
}

const KEYMAP = new Map(COMMANDS.flatMap(c => [c.keys, ...(c.also ?? [])].filter(Boolean).map(keys => [keys, c])));
const TYPING = "input, textarea, select, [contenteditable]";
const SLIDER = "[role=slider]";  // a focused slider owns the arrow keys, Home and End (they move its value, not the cursor)
const SLIDER_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];

/**
 * Command. The window's key handler: runs the command bound to the key, unless the user is typing, a dialog or menu is
 * open, or the command is unavailable.
 *
 * @param {KeyboardEvent} event
 */
export function handleKey(event) {
  if (event.target.closest?.(TYPING) && event.key !== "Escape") return;
  if (event.target.closest?.(SLIDER) && SLIDER_KEYS.includes(event.key)) return;
  if (document.querySelector("dialog[open], .dd-open")) return;
  const c = KEYMAP.get(eventKeys(event));
  if (!c || (c.can && !c.can())) return;
  event.preventDefault();
  event.stopPropagation();  // before the focused control (a menu trigger opens on Space) sees it
  c.run();
}

/**
 * Query. Effects grouped for the Effect menu: one row per effect, a separator above each group's first row.
 *
 * @example effectMenu()[0] // {value: "amplify", label: "Amplify…", icon: "mdi:volume-plus", group: false, run}
 */
export function effectMenu() {
  return EFFECTS.map((effect, i) => ({value: effect.id, label: `${effect.name}…`, icon: effect.icon, group: i > 0 && EFFECTS[i - 1].group !== effect.group,
    run: () => { session.effectId = effect.id; showPanel("effects"); }}));
}

/** Query. Generators for the Generate menu. */
export function generatorMenu() {
  return GENERATORS.map(generator => ({value: generator.id, label: `${generator.name}…`, icon: generator.icon, run: () => { session.effectId = generator.id; showPanel("effects"); }}));
}

/** Query. Demos for the Demos menu. */
export function demoMenu() {
  return DEMOS.map(demo => ({value: demo.id, label: demo.name, icon: demo.icon, run: () => act.openDemo(demo.id)}));
}

/** Query. Colour maps for the spectrogram, in the View menu. */
export function colormapMenu() {
  return Object.keys(COLORMAPS).map(name => ({value: name, label: `Spectrogram: ${name}`, icon: spectra.colormap === name ? "mdi:check" : undefined, run: () => setColormap(name)}));
}

