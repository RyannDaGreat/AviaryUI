// The command list of Penguin Motion: one registry (aviary/javascript/commands.js) that feeds the keyboard, the command
// palette, the shortcut bar, the menus' shortcut text and the shortcuts dialog. Every shortcut of the app is declared
// here, once. Components that own state a command needs (the viewer's zoom, the library tabs, the graph's selected keys)
// register their own commands from onMount with the same registry.
//
// Commands read the app through `context` (page, view, tool, selection, transport state). Predicates (`when`, `enabled`,
// `hint`) read it, so the palette and the bar follow the app as it changes.
import {createRegistry, ACTIVATES, keyLabel} from "../aviary/javascript/commands.js";
import {app, undo, redo, canUndo, canRedo, setStatus, loadProject} from "./store.svelte.js";
import {toggle, step, seek, projectEnd} from "./player.svelte.js";
import {theme, FAMILIES, toggleMode} from "./theme.svelte.js";
import {DEMOS} from "./demos/index.js";
import * as actions from "./actions.js";
import * as files from "./io/commands.js";

/** Elements that keep a plain Space for themselves: Space is the transport, even on a focused button. */
const SPACE_KEEPERS = "input, summary, [role=checkbox], [role=radio], [role=switch]";

export const commands = createRegistry({activates: {Space: SPACE_KEEPERS, Enter: ACTIVATES}});

/** What the commands read: the live app state, through getters (so a $derived that reads a predicate reruns on change). */
export const context = {
  get page() { return app.page; },
  get view() { return app.timelineView; },
  get tool() { return app.tool; },
  get playing() { return app.playing; },
  get selected() { return app.selection.length; },
  get clips() { return Object.keys(app.project.clips).length; },
  get canUndo() { return canUndo(); },
  get canRedo() { return canRedo(); },
  get dirty() { return app.dirty; },
  get mode() { return theme.mode; },
  get family() { return theme.family; },
};

/** The dialogs and the demo loader live in App; App fills these in before the first key. */
export const ui = {openExport: null, openRecord: null, openShortcuts: null, openDemos: null, openDemo: null};

/**
 * Command. Runs a command's action, showing an error in the status line and the console instead of losing it.
 *
 * @param {() => (void|Promise<void>)} action
 */
export async function attempt(action) {
  try { await action(); }
  catch (error) { console.error(error); setStatus(error.message); }
}

/**
 * Pure function. A command spec whose action runs through `attempt` and ignores the context the registry passes in.
 *
 * @param {{run: Function}} spec
 * @returns {object} The same spec, with a safe `run`.
 * @example define({id: "x", label: "X", run: () => {}}).run() // runs, never throws
 */
export const define = ({run, ...spec}) => ({...spec, run: () => attempt(run)});

/**
 * Pure function. A shortcut as menu text: "Ctrl+Shift+Z" (or "⌘⇧Z" on a Mac).
 *
 * @param {string[]|undefined} keys
 * @returns {string|undefined}
 * @example shortcutOf(["Mod", "Shift", "Z"]) // "Ctrl+Shift+Z"
 * @example shortcutOf(["Delete"]) // "Del"
 * @example shortcutOf(undefined) // undefined
 */
export function shortcutOf(keys) {
  if (!keys) return undefined;
  return keys.map(key => keyLabel(key)).join(keyLabel("Mod") === "⌘" ? "" : "+");
}

/** Query. The shortcut text of the command with this id, for a menu row. */
export const shortcutText = id => shortcutOf(commands.get(id).keys);

// ---- Predicates ---------------------------------------------------------------------------------------------------

const onCut = ctx => ctx.page === "edit";  // the Cut page: library, timeline
const onTracks = ctx => ctx.page === "edit" && ctx.view === "tracks";
const onGraph = ctx => ctx.page === "edit" && ctx.view === "graph";
const onGrade = ctx => ctx.page === "color";
const hasSelection = ctx => ctx.selected > 0;
const hasNone = ctx => ctx.selected === 0;
const when = (condition, text) => ctx => condition(ctx) ? text : false;  // a hint shown only where `condition` holds

/** Pure function. The hint of a toggle's twin tool: "V" names Select while Blade is on, "B" names Blade while Select is on. */
const otherTool = (tool, text) => ctx => onTracks(ctx) && hasNone(ctx) && ctx.tool !== tool ? text : false;

// ---- Commands, in the order the shortcut bar shows them -----------------------------------------------------------

const stepBy = frames => () => step(frames);

const PLAYBACK = [
  {id: "play-pause", label: "Play or pause", icon: "mdi:play-pause", keys: ["Space"], hint: ctx => ctx.playing ? "Pause" : "Play", run: () => toggle()},
  {id: "pause", label: "Pause", icon: "mdi:pause", keys: ["K"], palette: false, hint: false, enabled: ctx => ctx.playing, run: () => toggle()},
  {id: "step-back", label: "Back one frame", icon: "mdi:step-backward", keys: ["ArrowLeft"], hint: "Step", run: stepBy(-1)},
  {id: "step-forward", label: "Forward one frame", icon: "mdi:step-forward", keys: ["ArrowRight"], hint: false, run: stepBy(1)},
  {id: "step-back-10", label: "Back ten frames", icon: "mdi:step-backward-2", keys: ["Shift", "ArrowLeft"], hint: false, run: stepBy(-10)},
  {id: "step-forward-10", label: "Forward ten frames", icon: "mdi:step-forward-2", keys: ["Shift", "ArrowRight"], hint: false, run: stepBy(10)},
  {id: "go-start", label: "Go to start", icon: "mdi:skip-previous", keys: ["Home"], hint: false, run: () => seek(0)},
  {id: "go-end", label: "Go to end", icon: "mdi:skip-next", keys: ["End"], hint: false, run: () => seek(projectEnd())},
  {id: "previous-edit", label: "Previous edit", icon: "mdi:arrow-collapse-left", keys: ["ArrowUp"], hint: false, run: () => actions.jumpToEdit(-1)},
  {id: "next-edit", label: "Next edit", icon: "mdi:arrow-collapse-right", keys: ["ArrowDown"], hint: false, run: () => actions.jumpToEdit(1)},
  {id: "loop", label: "Loop playback", icon: "mdi:repeat", keys: ["Mod", "L"], hint: false, state: () => app.loop, run: () => { app.loop = !app.loop; }},
];

const EDIT = [
  {id: "split", label: "Split at playhead", icon: "mdi:scissors-cutting", keys: ["S"], hint: when(onCut, "Split"), run: actions.splitAtPlayhead},
  {id: "delete", label: "Delete", icon: "mdi:delete-outline", keys: ["Delete"], aliases: [["Backspace"]], enabled: hasSelection, hint: ctx => hasSelection(ctx) && !onGraph(ctx) && "Delete", run: actions.deleteSelection},
  {id: "ripple-delete", label: "Ripple delete", icon: "mdi:delete-sweep-outline", keys: ["Shift", "Delete"], aliases: [["Shift", "Backspace"]], enabled: hasSelection, hint: ctx => hasSelection(ctx) && onTracks(ctx) && "Ripple delete", run: actions.rippleDeleteSelection},
  {id: "duplicate", label: "Duplicate", icon: "mdi:content-duplicate", keys: ["Mod", "D"], enabled: hasSelection, hint: ctx => hasSelection(ctx) && onTracks(ctx) && "Duplicate", run: actions.duplicateSelection},
  {id: "copy", label: "Copy", icon: "mdi:content-copy", keys: ["Mod", "C"], enabled: hasSelection, hint: ctx => hasSelection(ctx) && onTracks(ctx) && "Copy", run: actions.copySelection},
  {id: "cut", label: "Cut", icon: "mdi:content-cut", keys: ["Mod", "X"], enabled: hasSelection, hint: false, run: actions.cutSelection},
  {id: "paste", label: "Paste", icon: "mdi:content-paste", keys: ["Mod", "V"], hint: false, run: actions.paste},
  {id: "select-all", label: "Select all", icon: "mdi:select-all", keys: ["Mod", "A"], hint: ctx => onTracks(ctx) && hasNone(ctx) && ctx.clips > 0 && "Select all", run: actions.selectAll},
  {id: "nudge-earlier", label: "Nudge one frame earlier", icon: "mdi:arrow-left", keys: ["Alt", "ArrowLeft"], enabled: hasSelection, hint: ctx => hasSelection(ctx) && onTracks(ctx) && "Nudge", run: () => actions.nudgeSelection(-1)},
  {id: "nudge-later", label: "Nudge one frame later", icon: "mdi:arrow-right", keys: ["Alt", "ArrowRight"], enabled: hasSelection, hint: false, run: () => actions.nudgeSelection(1)},
  {id: "add-marker", label: "Add marker at playhead", icon: "mdi:bookmark-outline", keys: ["M"], when: onCut, hint: when(onTracks, "Marker"), run: actions.addMarker},
  {id: "undo", label: "Undo", icon: "mdi:undo", keys: ["Mod", "Z"], enabled: ctx => ctx.canUndo, hint: "Undo", run: undo},
  {id: "redo", label: "Redo", icon: "mdi:redo", keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], enabled: ctx => ctx.canRedo, hint: "Redo", run: redo},
];

const TIMELINE = [
  {id: "tool-select", label: "Select tool", icon: "mdi:cursor-default", keys: ["V"], hint: otherTool("select", "Select tool"), state: ctx => ctx.tool === "select" ? "Active" : undefined, run: () => { app.tool = "select"; }},
  {id: "tool-blade", label: "Blade tool", icon: "mdi:box-cutter", keys: ["B"], hint: otherTool("blade", "Blade tool"), state: ctx => ctx.tool === "blade" ? "Active" : undefined, run: () => { app.tool = "blade"; }},
  {id: "snapping", label: "Snapping", icon: "mdi:magnet", keys: ["N"], hint: false, state: () => app.snapping, run: () => { app.snapping = !app.snapping; }},
  {id: "zoom-in", label: "Zoom in", icon: "mdi:magnify-plus-outline", keys: ["="], aliases: [["+"]], when: onTracks, hint: false, run: () => actions.zoomTimeline(2)},
  {id: "zoom-out", label: "Zoom out", icon: "mdi:magnify-minus-outline", keys: ["-"], when: onTracks, hint: false, run: () => actions.zoomTimeline(0.5)},
  {id: "zoom-fit", label: "Zoom to fit", icon: "mdi:arrow-expand-horizontal", keys: ["\\"], when: onTracks, hint: false, run: () => actions.zoomTimeline(0)},
  {id: "add-video-track", label: "Add video track", icon: "mdi:video-plus-outline", when: onTracks, run: () => actions.addTrack("video")},
  {id: "add-audio-track", label: "Add audio track", icon: "mdi:music-note-plus", when: onTracks, run: () => actions.addTrack("audio")},
  {id: "view-tracks", label: "Show tracks", icon: "mdi:view-sequential-outline", when: onCut, state: ctx => ctx.view === "tracks" ? "Active" : undefined, run: () => { app.timelineView = "tracks"; }},
  {id: "view-graph", label: "Show keyframe graph", icon: "mdi:chart-bell-curve-cumulative", when: onCut, state: ctx => ctx.view === "graph" ? "Active" : undefined, run: () => { app.timelineView = "graph"; }},
  // Mouse gestures: named in the bar for the context, never run from it (`native`).
  {id: "gesture-edit", label: "Move or trim a clip", keys: ["Drag"], native: true, when: ctx => onTracks(ctx) && ctx.tool === "select", hint: "Move or trim"},
  {id: "gesture-blade", label: "Cut where the line shows", keys: ["Click"], native: true, when: ctx => onTracks(ctx) && ctx.tool === "blade", hint: "Cut here"},
  {id: "gesture-zoom", label: "Zoom about the pointer", keys: ["Ctrl", "Wheel"], native: true, when: onTracks, hint: "Zoom"},
  {id: "gesture-scroll", label: "Scroll sideways", keys: ["Shift", "Wheel"], native: true, when: onTracks, hint: false},
  {id: "gesture-volume", label: "Double-click a volume line: add a key", keys: ["Click"], native: true, when: onTracks, hint: false},
  {id: "gesture-volume-remove", label: "Double-click a volume key: remove it", keys: ["Click"], native: true, when: onTracks, hint: false},
  {id: "gesture-graph", label: "Move keys", keys: ["Drag"], native: true, when: onGraph, hint: "Move keys"},
  {id: "gesture-add-key", label: "Double-click the plot: add a key", keys: ["Click"], native: true, when: onGraph, hint: false},
  {id: "gesture-grade", label: "Adjust a wheel or curve", keys: ["Drag"], native: true, when: onGrade, hint: "Adjust"},
];

const PAGES = [
  {id: "page-cut", label: "Cut page", icon: "mdi:content-cut", keys: ["1"], hint: when(ctx => ctx.page !== "edit", "Cut page"), state: ctx => ctx.page === "edit" ? "Active" : undefined, run: () => { app.page = "edit"; }},
  {id: "page-grade", label: "Grade page", icon: "mdi:palette-outline", keys: ["2"], hint: when(ctx => ctx.page !== "color", "Grade page"), state: ctx => ctx.page === "color" ? "Active" : undefined, run: () => { app.page = "color"; }},
];

const FILE = [
  {id: "save", label: "Save", icon: "mdi:content-save-outline", keys: ["Mod", "S"], hint: when(ctx => ctx.dirty, "Save"), run: () => files.saveProjectCommand(false)},
  {id: "save-as", label: "Save as…", icon: "mdi:content-save-edit-outline", keys: ["Mod", "Shift", "S"], hint: false, run: () => files.saveProjectCommand(true)},
  {id: "open", label: "Open…", icon: "mdi:folder-open-outline", keys: ["Mod", "O"], hint: false, run: () => files.openProjectCommand()},
  {id: "new-project", label: "New project", icon: "mdi:file-outline", keys: ["Mod", "Alt", "N"], hint: false, run: () => files.newProjectCommand()},
  {id: "import", label: "Import media…", icon: "mdi:import", keys: ["Mod", "I"], hint: ctx => onCut(ctx) && hasNone(ctx) && "Import", run: () => files.importMediaCommand()},
  {id: "record", label: "Record webcam…", icon: "mdi:webcam", run: () => ui.openRecord()},
  {id: "export", label: "Export video…", icon: "mdi:export", keys: ["Mod", "E"], hint: "Export", run: () => ui.openExport()},
];

const HELP = [
  {id: "shortcuts", label: "Keyboard shortcuts", icon: "mdi:keyboard-outline", keys: ["?"], hint: "Help", run: () => ui.openShortcuts()},
  {id: "all-demos", label: "All demos…", icon: "mdi:view-grid-outline", run: () => ui.openDemos()},
];

const DEMO_COMMANDS = DEMOS.map(demo => ({id: `demo-${demo.id}`, label: demo.name, icon: demo.icon, run: () => ui.openDemo(demo)}));

const THEME_COMMANDS = [
  {id: "theme-mode", label: "Switch light or dark", icon: "mdi:theme-light-dark", state: ctx => ctx.mode === "dark" ? "Dark" : "Light", run: toggleMode},
  ...FAMILIES.map(({value, label}) => ({id: `theme-${value}`, label: `${label} colours`, icon: "mdi:palette-swatch-outline", state: ctx => ctx.family === value ? "Active" : undefined, run: () => { theme.family = value; }})),
];

/** The groups, in menu order: each is [palette group name, command specs]. */
const GROUPS = [["Playback", PLAYBACK], ["Edit", EDIT], ["Timeline", TIMELINE], ["View", PAGES], ["File", FILE], ["Help", HELP], ["Demo", DEMO_COMMANDS], ["Theme", THEME_COMMANDS]];

/** Every command declared here, with its group: the shortcuts dialog lists these (and the components' own commands). */
export const declared = GROUPS.flatMap(([group, specs]) => specs.map(spec => ({...spec, group})));
commands.register(...declared.map(spec => spec.native ? spec : define(spec)));

/**
 * Command. Registers commands that a component owns (they need its local state). Call from onMount and return the result,
 * so they go away with the component.
 *
 * @param {string} group - Palette group name, e.g. "Viewer"
 * @param {object[]} specs - Command specs, as above
 * @returns {() => void} Removes them again.
 * @example onMount(() => registerGroup("Viewer", [{id: "safe-areas", label: "Safe areas", run: () => {}}]))
 */
export function registerGroup(group, specs) {
  return commands.register(...specs.map(spec => spec.native ? {group, ...spec} : define({group, ...spec})));
}
