/*
  Every action of the app as a command: one list feeds the menus, the keyboard, the command palette (Ctrl/Cmd+K) and the
  shortcut bar. The context is {items, nodes, frames, canUndo, canRedo, drawer, tab, playing, viewed}: what the app is
  doing now, read by each command's `when` / `enabled`.
*/
import {REGISTRY} from "./engine/registry.js";
import {doc, ui, undo, redo, commit, historyState} from "./graph/doc.svelte.js";
import {runtime, markDirty} from "./graph/runtime.svelte.js";
import {RESOLUTIONS} from "./graph/doc.svelte.js";
import {copySelection, cutSelection, pasteClipboard, deleteSelection, duplicateSelection, selectAll, groupSelection, ungroupSelection, addComment, addNodeAt, tidyGraph, nudgeSelection} from "./graph/edit.svelte.js";
import {session, newGraph, openFile, saveFile, openDemo, DEMOS} from "./graph/session.svelte.js";
import {prefs, overlays, cursor, persistPrefs, FAMILIES, MESHES} from "./state.svelte.js";
import {squareUnit} from "./graph/unit.js";

const STAGGER_SQUARES = 0.5;  // nodes added from the palette step down and right so they do not stack exactly
const STAGGER_CYCLE = 6;
const CHANNELS = ["RGB", "Red", "Green", "Blue", "Alpha"];

/**
 * Pure function. The app context for the registry from the live state numbers.
 *
 * @param {{selected: string[], nodeIds: Set<string>, frameIds: Set<string>}} sel
 * @returns {{items: number, nodes: number, frames: number}}
 *
 * @example selectionContext({selected: ["n1", "f1"], nodeIds: new Set(["n1"]), frameIds: new Set(["f1"])}) // {items: 2, nodes: 1, frames: 1}
 */
export function selectionContext({selected, nodeIds, frameIds}) {
  return {items: selected.length, nodes: selected.filter(id => nodeIds.has(id)).length, frames: selected.filter(id => frameIds.has(id)).length};
}

/**
 * Command. Registers every app command. `env.canvas()` returns the graph canvas component (fit, zoom, viewCenter).
 *
 * @param {object} commands - Registry from createRegistry()
 * @param {{canvas: () => object}} env
 * @returns {() => void} Removes the commands again
 */
export function registerAppCommands(commands, env) {
  const hasItems = ctx => ctx.items > 0, hasNodes = ctx => ctx.nodes > 0;
  const setPref = (key, value) => { prefs[key] = value; persistPrefs(); };
  const togglePref = key => () => setPref(key, !prefs[key]);
  const openDrawer = tab => () => { prefs.drawer = true; if (tab) prefs.tab = tab; persistPrefs(); };
  let added = 0;
  const here = () => { const centre = env.canvas().viewCenter(), step = (added++ % STAGGER_CYCLE) * STAGGER_SQUARES * squareUnit(); return {x: centre.x + step, y: centre.y + step}; };

  const list = [
    // Gestures the page handles (named in the shortcut bar only)
    {id: "g-zoom", label: "Zoom", keys: ["Wheel"], native: true},
    {id: "g-pan", label: "Pan", keys: ["Alt", "Drag"], native: true},
    {id: "g-select", label: "Select several", keys: ["Drag"], native: true},
    // File
    {id: "new", label: "New graph", group: "File", icon: "mdi:file-outline", run: newGraph},
    {id: "open", hint: false, label: "Open graph…", group: "File", keys: ["Mod", "O"], icon: "mdi:folder-open-outline", run: openFile},
    {id: "save", hint: false, label: "Save graph", group: "File", keys: ["Mod", "S"], icon: "mdi:content-save-outline", run: saveFile},
    {id: "export", hint: false, label: "Export maps…", group: "File", keys: ["Mod", "E"], icon: "mdi:export", run: () => { overlays.exportDialog = true; }},
    {id: "export-viewed", label: "Export viewed node as PNG", group: "File", icon: "mdi:image-outline", enabled: () => Boolean(ui.viewed), run: () => { overlays.exportDialog = true; overlays.exportViewed = true; }},
    // Edit
    {id: "undo", label: "Undo", group: "Edit", keys: ["Mod", "Z"], icon: "mdi:undo", enabled: () => historyState.canUndo, run: undo},
    {id: "redo", hint: false, label: "Redo", group: "Edit", keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], icon: "mdi:redo", enabled: () => historyState.canRedo, run: redo},
    {id: "cut", hint: false, label: "Cut", group: "Edit", keys: ["Mod", "X"], icon: "mdi:content-cut", enabled: hasItems, run: cutSelection},
    {id: "copy", hint: false, label: "Copy", group: "Edit", keys: ["Mod", "C"], icon: "mdi:content-copy", enabled: hasItems, run: copySelection},
    {id: "paste", hint: false, label: "Paste", group: "Edit", keys: ["Mod", "V"], icon: "mdi:content-paste", run: () => pasteClipboard(cursor.x, cursor.y)},
    {id: "duplicate", label: "Duplicate", group: "Edit", keys: ["Mod", "D"], icon: "mdi:content-duplicate", enabled: hasItems, run: duplicateSelection},
    {id: "delete", label: "Delete", group: "Edit", keys: ["Delete"], aliases: [["Backspace"]], icon: "mdi:delete-outline", enabled: hasItems, run: deleteSelection},
    {id: "select-all", hint: false, label: "Select all", group: "Edit", keys: ["Mod", "A"], icon: "mdi:select-all", run: selectAll},
    {id: "deselect", label: "Clear selection", group: "Edit", keys: ["Escape"], icon: "mdi:select-off", hint: false, enabled: hasItems, run: () => { ui.selected = []; }},
    {id: "group", label: "Group in a frame", group: "Edit", keys: ["Mod", "G"], icon: "mdi:vector-rectangle", enabled: hasNodes, run: () => groupSelection()},
    {id: "ungroup", label: "Remove frame", group: "Edit", keys: ["Mod", "Shift", "G"], icon: "mdi:vector-rectangle", enabled: ctx => ctx.frames > 0, run: ungroupSelection},
    {id: "comment", hint: false, label: "Add comment", group: "Edit", keys: ["C"], icon: "mdi:comment-plus-outline", run: () => { const at = here(); addComment(at.x, at.y); }},
    {id: "tidy", hint: false, label: "Tidy graph layout", group: "Edit", keys: ["Mod", "Shift", "L"], icon: "mdi:auto-fix", enabled: () => doc.nodes.length > 0, run: tidyGraph},
    ...[["left", "ArrowLeft", -1, 0], ["right", "ArrowRight", 1, 0], ["up", "ArrowUp", 0, -1], ["down", "ArrowDown", 0, 1]].flatMap(([name, key, dx, dy]) => [
      {id: `nudge-${name}`, label: `Move selection ${name}`, group: "Edit", keys: [key], icon: "mdi:arrow-all", hint: false, enabled: hasItems, run: () => nudgeSelection(dx / 2, dy / 2)},
      {id: `nudge-${name}-far`, label: `Move selection ${name} one square`, group: "Edit", keys: ["Shift", key], icon: "mdi:arrow-all", hint: false, enabled: hasItems, palette: false, run: () => nudgeSelection(dx, dy)},
    ]),
    // Add
    {id: "add-node", label: "Add node…", group: "Add", keys: ["Shift", "A"], icon: "mdi:plus-box-outline", run: () => { overlays.pickerAt = here(); overlays.pickerLink = null; overlays.picker = true; }},
    ...[...REGISTRY.values()].map(def => ({id: `add:${def.type}`, label: def.name, group: "Add", icon: def.icon, run: () => { const at = here(); addNodeAt(def.type, at.x, at.y); }})),
    // View
    {id: "fit", label: "Fit graph in window", group: "View", keys: ["F"], icon: "mdi:fit-to-screen-outline", run: () => env.canvas().fit()},
    {id: "fit-selection", hint: false, label: "Zoom to selection", group: "View", keys: ["Z"], icon: "mdi:magnify-scan", enabled: hasItems, run: () => env.canvas().fit(true)},
    {id: "zoom-in", label: "Zoom in", group: "View", keys: ["="], aliases: [["+"]], icon: "mdi:magnify-plus-outline", hint: false, run: () => env.canvas().zoomBy(1.25)},
    {id: "zoom-out", label: "Zoom out", group: "View", keys: ["-"], icon: "mdi:magnify-minus-outline", hint: false, run: () => env.canvas().zoomBy(1 / 1.25)},
    {id: "zoom-100", label: "Zoom to 100%", group: "View", keys: ["Mod", "0"], icon: "mdi:magnify", hint: false, run: () => env.canvas().zoomTo(1)},
    {id: "minimap", label: "Overview map", group: "View", keys: ["M"], icon: "mdi:map-outline", hint: false, state: () => prefs.minimap, run: togglePref("minimap")},
    {id: "drawer", label: "Viewer and inspector", group: "View", keys: ["V"], icon: "mdi:dock-right", state: () => prefs.drawer, run: togglePref("drawer")},
    {id: "view-2d", hint: false, label: "Show 2D view", group: "View", keys: ["2"], icon: "mdi:image-outline", run: openDrawer("2d")},
    {id: "view-3d", hint: false, label: "Show 3D view", group: "View", keys: ["3"], icon: "mdi:cube-outline", run: openDrawer("3d")},
    {id: "view-node", hint: false, label: "View selected node", group: "View", keys: ["E"], icon: "mdi:eye-outline", enabled: hasNodes, run: () => { const id = ui.selected.find(i => doc.nodes.some(n => n.id === i)); ui.viewed = id; ui.viewedPort = null; openDrawer()(); }},
    {id: "tile", label: "Repeat 2D view 3 x 3", group: "View", keys: ["T"], icon: "mdi:grid", hint: false, state: () => prefs.tile, run: togglePref("tile")},
    ...CHANNELS.map((name, index) => ({id: `channel-${index}`, label: `2D channel: ${name}`, group: "View", icon: "mdi:palette-outline", state: () => prefs.channel === index, run: () => setPref("channel", index)})),
    ...MESHES.map(mesh => ({id: `mesh-${mesh}`, label: `3D shape: ${mesh[0].toUpperCase()}${mesh.slice(1)}`, group: "View", icon: {sphere: "mdi:sphere", cube: "mdi:cube-outline", plane: "mdi:square-outline"}[mesh], state: () => prefs.mesh === mesh, run: () => { setPref("mesh", mesh); openDrawer("3d")(); }})),
    {id: "spin", label: "Spin 3D model", group: "View", keys: ["S"], icon: "mdi:rotate-3d-variant", hint: false, state: () => prefs.autoSpin, run: togglePref("autoSpin")},
    // Render
    {id: "play", label: "Play animation", group: "Render", keys: ["P"], icon: "mdi:play-pause", state: () => runtime.playing, run: () => { runtime.playing = !runtime.playing; markDirty(); }},
    {id: "rewind", label: "Rewind animation to 0", group: "Render", keys: ["Shift", "P"], icon: "mdi:skip-backward", hint: false, run: () => { runtime.time = 0; markDirty(); }},
    ...RESOLUTIONS.map(size => ({id: `res-${size}`, label: `Working resolution ${size}`, group: "Render", icon: "mdi:image-size-select-large", state: () => doc.settings.resolution === size, run: () => { doc.settings.resolution = size; commit("Resolution"); }})),
    // Look
    {id: "mode", label: "Switch light and dark", group: "Look", keys: ["Mod", "Shift", "M"], icon: "mdi:theme-light-dark", hint: false, state: () => prefs.mode === "dark" ? "Dark" : "Light", run: () => setPref("mode", prefs.mode === "dark" ? "light" : "dark")},
    ...FAMILIES.map(name => ({id: `family-${name}`, label: `Colours: ${name[0].toUpperCase()}${name.slice(1)}`, group: "Look", icon: "mdi:palette-swatch-outline", state: () => prefs.family === name, run: () => setPref("family", name)})),
    // Help and gestures
    {id: "help", label: "Keyboard and mouse help", group: "Help", keys: ["?"], icon: "mdi:keyboard-outline", hint: false, run: () => { overlays.help = true; }},
    ...DEMOS.map(demo => ({id: `demo:${demo.id}`, label: demo.name, group: "Demo", icon: "mdi:flask-outline", run: () => openDemo(demo.id)})),
  ];
  return commands.register(...list);
}

export {session};
