/**
 * Every command of Penguin Vector, registered once (see registry.svelte.js). One entry gives a command its label, icon,
 * shortcut, the condition under which it applies, and the text of its shortcut-bar hint; the keyboard, the palette, the
 * bar, the menus' shortcut text and the Help dialog all read it. The order is the order of the bar's hints and of a blank
 * palette (after the recent commands), so it goes by importance.
 *
 * Spec fields (see aviary/javascript/commands.js): id, label, group, icon, keys, aliases, run, enabled, when, state, hint,
 * palette, typing, native, repeat. Vector adds `release` (a held command ends when its key comes up), `editing` (its bar hint
 * stays while text is being typed; all others go) and `drawing` (the same for a pen path under way).
 */
import {commands} from "./registry.svelte.js";
import {live, cap} from "./commandspec.js";
import {editor, TOOLS} from "./store.svelte.js";
import {prefs, FAMILIES} from "./prefs.svelte.js";
import {dialogs} from "./dialogs.js";
import {DEMOS} from "../demos/index.js";
import {
  attempt, copy, paste, cut, duplicate, deleteSelection, selectAll, nudge, group, ungroup, clip, releaseClipping, combine, outline, simplify,
  attachText, detachText, stack, align, distribute, flip, rotate, setFlag, revealAll, newLayer, addArtboard, removeArtboard, finishPen,
  finishTextEditing, fitAll, fitArtboard, fitSelection, zoomBy, zoomActual, openDemo, DEFAULT_ARTBOARD, ROTATE_STEP,
} from "./actions.js";
import {saveDocument, openDocument, importSvgFile} from "../io/files.js";

const ZOOM_STEP = 2;  // zoom in multiplies the zoom by this, zoom out divides by it
const NUDGE = 1;  // world units per arrow press
const NUDGE_BIG = 10;  // with Shift

// ---- Conditions ---------------------------------------------------------------------------------------------------

const sel = c => c.selected > 0;
const several = c => c.selected > 1;
const three = c => c.selected > 2;
const idle = c => c.tool === "select" && !sel(c) && !c.editingText;  // the select tool with nothing picked: the app at rest

/** Command. Registers specs through `live`. */
const register = specs => commands.register(...specs.map(live));

// ---- What the keyboard and the bar show for a dialog, a pen path, typing and the mouse -----------------------------------

commands.register({id: "dialog-close", label: "Close dialog", keys: ["Escape"], native: true, when: c => c.dialog, hint: "Close"});

register([
  {id: "finish-text", label: "Finish text", group: "Text", icon: "mdi:check", keys: ["Escape"], aliases: [["Mod", "Enter"]], typing: true, editing: true, when: c => c.editingText, hint: "Done", run: () => finishTextEditing()},
  {id: "finish-pen", label: "Finish path", group: "Path", icon: "mdi:check", keys: ["Enter"], aliases: [["Escape"]], drawing: true, when: c => c.pen, hint: "Finish path", run: () => finishPen()},
]);

/** What the mouse does under each tool, named in the bar (the page handles them): tool -> [[gesture, label, extra condition]...]. */
const TOOL_GESTURES = {
  select: [["Click", "Select", c => !sel(c)], ["Drag", "Marquee", c => !sel(c)], ["Drag", "Move", sel]],
  direct: [["Click", "Pick anchor"], ["Drag", "Move anchor"]],
  pen: [["Click", "Corner point"], ["Drag", "Curve"]],
  pencil: [["Drag", "Draw"]], line: [["Drag", "Draw"]], rect: [["Drag", "Draw"]], ellipse: [["Drag", "Draw"]], polygon: [["Drag", "Draw"]], star: [["Drag", "Draw"]],
  text: [["Click", "Place text"]], gradient: [["Drag", "Paint gradient"]], eyedropper: [["Click", "Copy look"]],
  artboard: [["Drag", "Make artboard"]], hand: [["Drag", "Pan"]], zoom: [["Click", "Zoom in"]],
};

register(Object.entries(TOOL_GESTURES).flatMap(([tool, gestures]) => gestures.map(([gesture, label, extra = () => true], i) =>
  ({id: `${tool}-${gesture.toLowerCase()}-${i}`, label, keys: [gesture], native: true, drawing: true, when: c => c.tool === tool && extra(c)}))));

// ---- Tools --------------------------------------------------------------------------------------------------------

const IDLE_TOOL_HINTS = new Set(["pen", "rect", "text"]);  // the tools the bar offers while nothing is selected

/** Command. Arms a tool, finishing an unfinished pen path first. */
function chooseTool(id) { finishPen(); editor.tool = id; }

register(TOOLS.map(tool => ({
  id: `tool-${tool.id}`, label: tool.label, group: "Tool", icon: tool.icon, keys: [tool.key.toUpperCase()], state: c => (c.tool === tool.id ? "Active" : undefined),
  hint: c => (tool.id === "select" ? c.tool !== "select" && !c.pen : IDLE_TOOL_HINTS.has(tool.id) && idle(c)) && tool.label,
  run: () => chooseTool(tool.id),
})));

// ---- Edit ---------------------------------------------------------------------------------------------------------

/** Arrow keys that nudge: [direction, key, dx, dy, icon, icon for the Shift (big) step]. Icon names are literal so the build bundles them. */
const NUDGES = [
  ["left", "ArrowLeft", -1, 0, "mdi:arrow-left", "mdi:arrow-left-bold"], ["right", "ArrowRight", 1, 0, "mdi:arrow-right", "mdi:arrow-right-bold"],
  ["up", "ArrowUp", 0, -1, "mdi:arrow-up", "mdi:arrow-up-bold"], ["down", "ArrowDown", 0, 1, "mdi:arrow-down", "mdi:arrow-down-bold"],
];

register([
  {id: "delete", label: "Delete", group: "Edit", icon: "mdi:delete-outline", keys: ["Delete"], aliases: [["Backspace"]], enabled: c => sel(c) || c.anchors > 0, hint: c => (c.tool === "direct" && c.anchors > 0 ? "Delete anchor" : "Delete"), run: () => deleteSelection()},
  {id: "duplicate", label: "Duplicate", group: "Edit", icon: "mdi:content-duplicate", keys: ["Mod", "D"], enabled: sel, run: () => duplicate()},
  {id: "copy", label: "Copy", group: "Edit", icon: "mdi:content-copy", keys: ["Mod", "C"], enabled: sel, run: () => copy()},
  {id: "paste", label: "Paste", group: "Edit", icon: "mdi:content-paste", keys: ["Mod", "V"], hint: c => c.copied > 0 && "Paste", run: () => paste(false)},
  {id: "paste-in-place", label: "Paste in place", group: "Edit", icon: "mdi:content-paste", keys: ["Mod", "Shift", "V"], hint: false, run: () => paste(true)},
  {id: "cut", label: "Cut", group: "Edit", icon: "mdi:content-cut", keys: ["Mod", "X"], enabled: sel, hint: false, run: () => cut()},
  {id: "select-all", label: "Select all", group: "Edit", icon: "mdi:select-all", keys: ["Mod", "A"], hint: c => idle(c) && "Select all", run: () => selectAll()},
  {id: "deselect", label: "Deselect", group: "Edit", icon: "mdi:select-off", keys: ["Escape"], enabled: c => !c.pen && !c.editingText && (sel(c) || c.inGroup), hint: c => (c.inGroup ? "Leave group" : "Deselect"), run: () => { editor.scope = null; editor.select([]); }},  // also leaves a group entered by double-click
  {id: "group", label: "Group", group: "Object", icon: "mdi:group", keys: ["Mod", "G"], enabled: several, run: () => group()},
  {id: "ungroup", label: "Ungroup", group: "Object", icon: "mdi:ungroup", keys: ["Mod", "Shift", "G"], enabled: c => c.hasGroup, run: () => ungroup()},
  {id: "nudge-hint", label: "Nudge", keys: ["Arrows"], native: true, when: sel},
  ...NUDGES.flatMap(([name, key, dx, dy, icon, bigIcon]) => [
    {id: `nudge-${name}`, label: cap(name), group: "Nudge", icon, keys: [key], repeat: true, enabled: sel, hint: false, run: () => nudge(dx * NUDGE, dy * NUDGE)},
    {id: `nudge-${name}-big`, label: `${cap(name)} by ${NUDGE_BIG}`, group: "Nudge", icon: bigIcon, keys: ["Shift", key], repeat: true, enabled: sel, hint: false, run: () => nudge(dx * NUDGE_BIG, dy * NUDGE_BIG)},
  ]),
  {id: "undo", label: "Undo", group: "Edit", icon: "mdi:undo", keys: ["Mod", "Z"], repeat: true, drawing: true, enabled: c => c.canUndo, run: () => editor.undo()},
  {id: "redo", label: "Redo", group: "Edit", icon: "mdi:redo", keys: ["Mod", "Shift", "Z"], repeat: true, enabled: c => c.canRedo, run: () => editor.redo()},
]);

// ---- Files --------------------------------------------------------------------------------------------------------

register([
  {id: "save", label: "Save", group: "File", icon: "mdi:content-save-outline", keys: ["Mod", "S"], hint: c => c.dirty && "Save", run: () => attempt(() => saveDocument({saveAs: false}))},
  {id: "open", label: "Open…", group: "File", icon: "mdi:folder-open-outline", keys: ["Mod", "O"], hint: c => idle(c) && "Open", run: () => attempt(() => openDocument())},
  {id: "export", label: "Export…", group: "File", icon: "mdi:file-export-outline", keys: ["Mod", "Shift", "E"], hint: c => idle(c) && "Export", run: () => dialogs.export.open()},
  {id: "new-doc", label: "New…", group: "File", icon: "mdi:file-plus-outline", keys: ["Mod", "N"], hint: false, run: () => dialogs.newDoc.open()},
  {id: "save-as", label: "Save as…", group: "File", icon: "mdi:content-save-edit-outline", keys: ["Mod", "Shift", "S"], hint: false, run: () => attempt(() => saveDocument({saveAs: true}))},
  {id: "import-svg", label: "Import SVG…", group: "File", icon: "mdi:file-import-outline", keys: ["Mod", "Shift", "I"], hint: false, run: () => attempt(() => importSvgFile())},
]);

// ---- View ---------------------------------------------------------------------------------------------------------

/** The View toggles: [id, label, key in editor.settings, shortcut]. */
const TOGGLES = [
  ["snap", "Snapping", "snap", ["Mod", ";"]],
  ["guides", "Smart guides", "smartGuides"],
  ["grid", "Grid", "grid", ["Mod", "'"]],
  ["outline", "Outline mode", "outline", ["Mod", "Y"]],
  ["clip", "Clip to artboards", "clipArtboards"],
  ["minimap", "Minimap", "minimap"],
];

register([
  {id: "pan-hold", label: "Pan with Space", group: "View", icon: "mdi:hand-back-right-outline", keys: ["Space"], aliases: [["Shift", "Space"]], repeat: true, drawing: true, palette: false, hint: "Pan (hold, drag)", run: () => { editor.ui.spacePan = true; }, release: () => { editor.ui.spacePan = false; }},
  {id: "zoom-wheel", label: "Zoom", keys: ["Ctrl", "Wheel"], native: true, drawing: true},
  {id: "fit-all", label: "Fit all artboards", group: "View", icon: "mdi:fit-to-screen-outline", keys: ["Mod", "0"], hint: c => idle(c) && "Fit all", run: () => fitAll()},
  {id: "zoom-in", label: "Zoom in", group: "View", icon: "mdi:magnify-plus-outline", keys: ["Mod", "="], aliases: [["Mod", "Shift", "="]], repeat: true, hint: false, run: () => zoomBy(ZOOM_STEP)},
  {id: "zoom-out", label: "Zoom out", group: "View", icon: "mdi:magnify-minus-outline", keys: ["Mod", "-"], repeat: true, hint: false, run: () => zoomBy(1 / ZOOM_STEP)},
  {id: "zoom-actual", label: "Actual size", group: "View", icon: "mdi:magnify", keys: ["Mod", "1"], hint: false, run: () => zoomActual()},
  {id: "fit-artboard", label: "Fit artboard", group: "View", icon: "mdi:artboard", keys: ["Mod", "Alt", "0"], hint: false, run: () => fitArtboard()},
  {id: "fit-selection", label: "Zoom to selection", group: "View", icon: "mdi:crop-free", enabled: sel, run: () => fitSelection()},
  ...TOGGLES.map(([id, label, setting, keys]) => ({id: `toggle-${id}`, label, group: "View", icon: "mdi:toggle-switch-outline", keys, state: () => editor.settings[setting], hint: false,
    run: () => { editor.settings[setting] = !editor.settings[setting]; }})),
]);

// ---- Arrange, align, path operations -------------------------------------------------------------------------------

const BOOLEANS = [["unite", "Unite", "mdi:vector-union"], ["subtract", "Subtract", "mdi:vector-difference"], ["intersect", "Intersect", "mdi:vector-intersection"], ["exclude", "Exclude", "mdi:vector-difference-ab"]];
const ALIGNS = [["left", "Align left", "mdi:align-horizontal-left"], ["hcenter", "Align centre horizontally", "mdi:align-horizontal-center"], ["right", "Align right", "mdi:align-horizontal-right"],
  ["top", "Align top", "mdi:align-vertical-top"], ["vcenter", "Align centre vertically", "mdi:align-vertical-center"], ["bottom", "Align bottom", "mdi:align-vertical-bottom"]];
const DISTRIBUTES = [["hspace", "Distribute horizontally", "mdi:distribute-horizontal-center"], ["vspace", "Distribute vertically", "mdi:distribute-vertical-center"],
  ["hcenter", "Space centres horizontally", "mdi:align-horizontal-distribute"], ["vcenter", "Space centres vertically", "mdi:align-vertical-distribute"]];

register([
  {id: "front", label: "Bring to front", group: "Arrange", icon: "mdi:arrange-bring-to-front", keys: ["Mod", "Shift", "]"], enabled: sel, hint: false, run: () => stack("front")},
  {id: "forward", label: "Bring forward", group: "Arrange", icon: "mdi:arrange-bring-forward", keys: ["Mod", "]"], enabled: sel, hint: false, run: () => stack("forward")},
  {id: "backward", label: "Send backward", group: "Arrange", icon: "mdi:arrange-send-backward", keys: ["Mod", "["], enabled: sel, hint: false, run: () => stack("backward")},
  {id: "back", label: "Send to back", group: "Arrange", icon: "mdi:arrange-send-to-back", keys: ["Mod", "Shift", "["], enabled: sel, hint: false, run: () => stack("back")},
  {id: "flip-h", label: "Flip horizontally", group: "Arrange", icon: "mdi:flip-horizontal", enabled: sel, run: () => flip("x")},
  {id: "flip-v", label: "Flip vertically", group: "Arrange", icon: "mdi:flip-vertical", enabled: sel, run: () => flip("y")},
  {id: "rotate-cw", label: "Rotate 90° clockwise", group: "Arrange", icon: "mdi:rotate-right", enabled: sel, run: () => rotate(ROTATE_STEP)},
  {id: "rotate-ccw", label: "Rotate 90° counter-clockwise", group: "Arrange", icon: "mdi:rotate-left", enabled: sel, run: () => rotate(-ROTATE_STEP)},
  {id: "lock", label: "Lock", group: "Arrange", icon: "mdi:lock-outline", keys: ["Mod", "2"], enabled: sel, hint: false, run: () => { setFlag("locked", true); editor.select([]); }},
  {id: "hide", label: "Hide", group: "Arrange", icon: "mdi:eye-off-outline", keys: ["Mod", "3"], enabled: sel, hint: false, run: () => { setFlag("visible", false); editor.select([]); }},
  {id: "unlock-all", label: "Unlock and show all", group: "Arrange", icon: "mdi:lock-open-variant-outline", keys: ["Mod", "Alt", "2"], hint: false, run: () => revealAll()},
  ...ALIGNS.map(([mode, label, icon]) => ({id: `align-${mode}`, label, group: "Arrange", icon, enabled: sel, run: () => align(mode)})),
  ...DISTRIBUTES.map(([mode, label, icon]) => ({id: `distribute-${mode}`, label, group: "Arrange", icon, enabled: three, run: () => distribute(mode)})),
  {id: "clip", label: "Make clipping mask", group: "Object", icon: "mdi:vector-intersection", keys: ["Mod", "7"], enabled: several, hint: false, run: () => clip()},
  {id: "release-clip", label: "Release clipping mask", group: "Object", icon: "mdi:vector-intersection", keys: ["Mod", "Alt", "7"], enabled: c => c.hasClip, hint: false, run: () => releaseClipping()},
  {id: "outline", label: "Convert to path", group: "Path", icon: "mdi:vector-curve", keys: ["Mod", "Shift", "O"], enabled: sel, hint: false, run: () => outline()},
  {id: "simplify", label: "Simplify path", group: "Path", icon: "mdi:vector-polyline-minus", enabled: c => c.hasPath, run: () => simplify()},
  {id: "text-on-path", label: "Text on path", group: "Path", icon: "mdi:format-text-wrapping-wrap", enabled: several, run: () => attachText()},
  {id: "text-off-path", label: "Text off path", group: "Path", icon: "mdi:format-text", enabled: c => c.hasPathText, run: () => detachText()},
  ...BOOLEANS.map(([op, label, icon]) => ({id: op, label, group: "Path", icon, enabled: several, run: () => combine(op)})),
]);

// ---- Layers and artboards -----------------------------------------------------------------------------------------

register([
  {id: "new-layer", label: "New layer", group: "Layer", icon: "mdi:layers-plus", run: () => newLayer()},
  {id: "show-layers", label: "Show layers", group: "Layer", icon: "mdi:layers-outline", state: c => (c.dockTab === "layers" ? "Active" : undefined), run: () => { editor.ui.dockTab = "layers"; }},
  {id: "show-artboards", label: "Show artboards", group: "Artboard", icon: "mdi:artboard", state: c => (c.dockTab === "boards" ? "Active" : undefined), run: () => { editor.ui.dockTab = "boards"; }},
  {id: "new-artboard", label: "New artboard", group: "Artboard", icon: "mdi:plus", run: () => addArtboard(undefined, DEFAULT_ARTBOARD.w, DEFAULT_ARTBOARD.h)},
  {id: "delete-artboard", label: "Delete artboard", group: "Artboard", icon: "mdi:delete-outline", enabled: c => c.boardSelected && c.boards > 1, run: () => removeArtboard(editor.doc.artboards.find(a => a.id === editor.artboardId))},
]);

// ---- Demos, look, help ---------------------------------------------------------------------------------------------

register([
  ...DEMOS.map(demo => ({id: `demo-${demo.id}`, label: demo.name, group: "Demo", icon: "mdi:image-multiple-outline", run: () => openDemo(demo.id)})),
  {id: "mode-light", label: "Light mode", group: "Theme", icon: "mdi:weather-sunny", state: c => (c.mode === "light" ? "Active" : undefined), run: () => { prefs.theme = "light"; }},
  {id: "mode-dark", label: "Dark mode", group: "Theme", icon: "mdi:weather-night", state: c => (c.mode === "dark" ? "Active" : undefined), run: () => { prefs.theme = "dark"; }},
  ...FAMILIES.map(family => ({id: `family-${family}`, label: `Colour family: ${cap(family)}`, group: "Theme", icon: "mdi:palette-outline", state: c => (c.family === family ? "Active" : undefined), run: () => { prefs.family = family; }})),
  {id: "help", label: "Shortcuts and help", group: "Help", icon: "mdi:help-circle-outline", keys: ["?"], hint: "Help", run: () => dialogs.help.open()},
]);
