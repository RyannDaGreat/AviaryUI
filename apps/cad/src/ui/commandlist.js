/**
 * Every command of Penguin CAD, registered once (see registry.svelte.js). One entry gives a command its label, icon,
 * shortcut, the condition under which it applies and the text of its shortcut-bar hint; the keyboard, the palette, the bar,
 * the shortcut text of menus and tool tips and the shortcuts dialog all read it. The order is the order of the bar's hints
 * and of a blank palette (after the recent commands), so it goes by importance.
 *
 * Spec fields (see aviary/javascript/commands.js): id, label, group, icon, keys, aliases, run, enabled, when, state, hint,
 * palette, typing, native, repeat, keyWhen. Letters mean different things in part mode and in a sketch (S is Sketch, then
 * Spline), so each command says which `cadMode` it applies to; two commands never share a key in one mode.
 */
import {commands} from "./registry.svelte.js";
import {live, cap} from "./commandspec.js";
import {cad} from "./store.svelte.js";
import {ui, DISPLAY_MODES, AXES, VIEWS} from "./ui.svelte.js";
import {theme, FAMILIES} from "./theme.svelte.js";
import {FEATURE_TYPES} from "../cad/features.js";
import {PLANE_NAMES} from "../cad/model.js";
import {DEMOS} from "../cad/demos/index.js";
import {SKETCH_TOOLS, CONSTRAINTS} from "./tools.js";
import {newProject, openProject, saveProject, openDemo, exportModel, exportSketch, exportImage} from "./project.js";
import * as act from "./actions.js";

const FEATURE_KEYS = {sketch: "S", extrude: "E", revolve: "R", fillet: "F", chamfer: "C", shell: "H", pattern: "P", mirror: "M", gear: "G"};
const FEATURE_HINTS = new Set(["sketch", "extrude", "fillet"]);  // the bar names these; the other feature keys are in the palette, the tool tips and the shortcuts dialog
const TOOL_KEYS = {line: ["L"], rect: ["R"], rectCenter: ["Shift", "R"], circle: ["C"], arc: ["A"], arcCenter: ["Shift", "A"], spline: ["S"], point: ["P"], dimension: ["D"]};
const TOOL_HINTS = new Set(["line", "rect", "circle", "dimension"]);
const CONSTRAINT_KEYS = {horizontal: ["H"], vertical: ["V"], coincident: ["O"], tangent: ["T"], equal: ["E"]};
const VIEW_KEYS = {front: "1", back: "2", top: "3", bottom: "4", left: "5", right: "6", iso: "7"};
const BADGE_ACTIVE = "Active";  // the palette badge of the choice in force

// ---- Conditions ---------------------------------------------------------------------------------------------------

const part = c => !c.sketching;  // part mode and plane choosing: the 3D view's bars
const sketch = c => c.sketching;
const selected = c => c.selectedId !== null;

/** Pure function. The palette badge of one choice among several: "Active" when it is the one in force. Examples: >>> active(true) → "Active" */
const active = on => (on ? BADGE_ACTIVE : undefined);

/** Command. Registers specs through `live`. */
const register = specs => commands.register(...specs.map(live));

// ---- What the keyboard and the bar show for a dialog and for the mouse ---------------------------------------------

commands.register({id: "dialog-close", label: "Close dialog", keys: ["Escape"], native: true, when: c => c.dialog || c.palette, hint: "Close"});

// ---- Leaving, finishing, cancelling ---------------------------------------------------------------------------------

register([
  {id: "escape", label: "Leave or clear", group: "Edit", keys: ["Escape"], palette: false, when: part, enabled: () => act.escapeTarget() !== null, hint: () => act.escapeTarget() ?? false, run: act.escapePart},
  {id: "sketch-escape", label: "Leave tool or clear", group: "Sketch", keys: ["Escape"], palette: false, when: sketch, enabled: c => c.canvas,
    hint: c => (c.drafting ? "End shape" : c.sketchTool !== "select" ? "Select tool" : c.sketchSel ? "Clear selection" : false), run: () => act.views.sketchCanvas.cancel()},
  {id: "finish-sketch", label: "Finish sketch", group: "Sketch", icon: "mdi:check", keys: ["Mod", "Enter"], typing: true, when: sketch, hint: "Finish", run: act.finishSketch},
  {id: "cancel-sketch", label: "Cancel sketch", group: "Sketch", icon: "mdi:close", when: sketch, hint: false, run: act.cancelSketch},
  {id: "finish-feature", label: "Finish feature", group: "Feature", icon: "mdi:check", keys: ["Mod", "Enter"], typing: true, when: c => part(c) && c.editing, hint: "Done", run: act.finishFeature},
  {id: "cancel-feature", label: "Cancel feature", group: "Feature", icon: "mdi:close", when: c => part(c) && c.editing, hint: false, run: act.cancelFeature},
  {id: "move-sketch-plane", label: "Move sketch to another plane or face", group: "Sketch", icon: "mdi:layers-edit", when: c => sketch(c) && c.editing, hint: false, run: act.movePlane},
]);

// ---- Features and sketch planes (part mode) --------------------------------------------------------------------------

register([
  ...Object.entries(FEATURE_TYPES).map(([type, info]) => ({
    id: `feature-${type}`, label: info.label, group: "Feature", icon: info.icon, keys: [FEATURE_KEYS[type]], when: part,
    enabled: c => c.canAdd(type), hint: FEATURE_HINTS.has(type) ? info.label : false, run: () => act.startFeature(type),
  })),
  ...Object.entries(PLANE_NAMES).map(([plane, name]) => ({
    id: `sketch-on-${plane}`, label: `Sketch on ${name.toLowerCase()} plane`, group: "Feature", icon: "mdi:square-outline", when: part, hint: false, run: () => act.sketchOnBasePlane(plane),
  })),
]);

// ---- The sketch editor: tools, constraints, editing ------------------------------------------------------------------

register([
  ...SKETCH_TOOLS.map(tool => ({
    id: `sketch-tool-${tool.id}`, label: `${tool.label}${tool.id === "select" ? " tool" : ""}`, group: "Sketch", icon: tool.icon, keys: TOOL_KEYS[tool.id], when: sketch,
    state: c => active(c.sketchTool === tool.id), hint: TOOL_HINTS.has(tool.id) ? tool.label : false, run: () => { ui.tool = tool.id; },
  })),
  ...CONSTRAINTS.map(constraint => ({
    id: `constraint-${constraint.type}`, label: constraint.label, group: "Constraint", icon: constraint.icon, keys: CONSTRAINT_KEYS[constraint.type], when: sketch,
    enabled: c => c.canvas, hint: c => (c.sketchSel ? constraint.label : false), run: () => act.constrain(constraint.type),
  })),
  {id: "sketch-construction", label: "Toggle construction", group: "Sketch", icon: "cad:construction", keys: ["X"], when: sketch, enabled: c => c.canvas, hint: c => (c.sketchSel ? "Construction" : false), run: () => act.views.sketchCanvas.toggleConstruction()},
  {id: "sketch-delete", label: "Delete selection", group: "Sketch", icon: "mdi:trash-can-outline", keys: ["Delete"], when: sketch, enabled: c => c.canvas && c.sketchSel > 0, hint: "Delete", run: () => act.views.sketchCanvas.deleteSelection()},
  {id: "sketch-back", label: "Take back the last point", group: "Sketch", keys: ["Backspace"], palette: false, when: sketch, enabled: c => c.canvas, hint: c => (c.drafting ? "Undo point" : false), run: () => act.views.sketchCanvas.back()},
  {id: "sketch-select-all", label: "Select all", group: "Sketch", icon: "mdi:select-all", keys: ["Mod", "A"], when: sketch, enabled: c => c.canvas, hint: false, run: () => act.views.sketchCanvas.selectAll()},
  {id: "sketch-place-dimension", label: "Place dimension", group: "Sketch", keys: ["Enter"], palette: false, when: sketch, enabled: c => c.picking, hint: "Place dimension", run: () => act.views.sketchCanvas.confirmDimension()},
  {id: "sketch-fit", label: "Fit sketch", group: "View", icon: "mdi:fit-to-screen-outline", when: sketch, enabled: c => c.canvas, hint: false, run: () => act.views.sketchCanvas.fit()},
  {id: "sketch-click", label: "Select", keys: ["Click"], native: true, when: c => sketch(c) && c.sketchTool === "select", hint: "Select"},
  {id: "sketch-draw", label: "Draw", keys: ["Click"], native: true, when: c => sketch(c) && c.sketchTool !== "select", hint: "Draw"},
  {id: "sketch-pan", label: "Pan (hold, drag)", keys: ["Space"], native: true, when: sketch},
  {id: "sketch-zoom", label: "Zoom", keys: ["Wheel"], native: true, when: sketch},
]);

// ---- The feature tree: its keys work while it has the focus ----------------------------------------------------------

const TREE = {group: "Feature tree", when: part, enabled: selected, hint: false};
register([
  {...TREE, id: "tree-edit", label: "Edit selected feature", icon: "mdi:pencil-outline", keys: ["Enter"], keyWhen: c => c.inTree, run: () => cad.editExisting(cad.selected)},
  {...TREE, id: "tree-rename", label: "Rename selected feature", icon: "mdi:form-textbox", keys: ["F2"], keyWhen: c => c.inTree, run: () => { ui.renaming = cad.selected; }},
  {...TREE, id: "tree-delete", label: "Delete selected feature", icon: "mdi:trash-can-outline", keys: ["Delete"], aliases: [["Backspace"]], keyWhen: c => c.inTree, run: () => act.removeFeature(cad.selected)},
  {...TREE, id: "tree-suppress", label: "Suppress selected feature", icon: "mdi:eye-off-outline", state: c => Boolean(c.selectedFeature?.suppressed), run: () => cad.toggleSuppressed(cad.selected)},
  {...TREE, id: "tree-earlier", label: "Move selected feature earlier", icon: "mdi:arrow-up", keys: ["Alt", "ArrowUp"], keyWhen: c => c.inTree, enabled: c => selected(c) && c.selectedIndex > 0, run: () => cad.moveFeature(cad.selected, -1)},
  {...TREE, id: "tree-later", label: "Move selected feature later", icon: "mdi:arrow-down", keys: ["Alt", "ArrowDown"], keyWhen: c => c.inTree, enabled: c => selected(c) && c.selectedIndex < c.featureCount - 1, run: () => cad.moveFeature(cad.selected, 1)},
  {...TREE, id: "tree-roll-here", label: "Roll back to selected feature", icon: "mdi:arrow-collapse-up", run: () => cad.rollTo(cad.doc.features.findIndex(feature => feature.id === cad.selected))},
  {...TREE, id: "tree-roll-end", label: "Roll to end", icon: "mdi:arrow-collapse-down", enabled: c => c.rolledBack, run: () => cad.rollTo(null)},
  {id: "parameter-add", label: "Add parameter", group: "Parameter", icon: "mdi:plus", hint: false, run: act.addParameter},
]);

// ---- The 3D view -----------------------------------------------------------------------------------------------------

register([
  {id: "view-fit", label: "Fit to view", group: "View", icon: "mdi:fit-to-screen-outline", keys: ["0"], when: part, hint: "Fit", run: () => act.views.viewport.fit()},
  ...VIEWS.map(view => ({id: `view-${view.value}`, label: `${view.label} view`, group: "View", icon: "mdi:cube-scan", keys: [VIEW_KEYS[view.value]], when: part, hint: false, run: () => act.views.viewport.setView(view.value)})),
  {id: "views-hint", label: "Standard views", keys: ["1"], native: true, when: part, hint: "Views (1-7)"},
  {id: "measure", label: "Measure", group: "View", icon: "mdi:ruler", keys: ["I"], when: part, state: c => c.measuring, hint: "Measure", run: act.toggleMeasure},
  {id: "projection", label: "Orthographic projection", group: "View", icon: "mdi:perspective-less", when: part, state: c => c.projection === "orthographic", hint: false,
    run: () => { ui.projection = ui.projection === "perspective" ? "orthographic" : "perspective"; }},
  ...DISPLAY_MODES.map(mode => ({id: `display-${mode.value}`, label: `Display: ${mode.label}`, group: "View", icon: "mdi:cube-outline", when: part, state: c => active(c.displayMode === mode.value), hint: false, run: () => { ui.displayMode = mode.value; }})),
  {id: "grid", label: "Grid", group: "View", icon: "mdi:grid", when: part, state: c => c.grid, hint: false, run: () => { ui.showGrid = !ui.showGrid; }},
  {id: "all-sketches", label: "Show all sketches", group: "View", icon: "mdi:draw", when: part, state: c => c.allSketches, hint: false, run: () => { ui.showAllSketches = !ui.showAllSketches; }},
  {id: "section", label: "Section plane", group: "View", icon: "mdi:content-cut", when: part, state: c => c.section, hint: false, run: () => { ui.section.enabled = !ui.section.enabled; }},
  ...AXES.map(axis => ({id: `section-axis-${axis.value}`, label: `Section axis ${axis.label}`, group: "View", icon: "mdi:axis-arrow", when: part, state: c => active(c.sectionAxis === axis.value), hint: false, run: () => { ui.section.axis = axis.value; }})),
  {id: "section-flip", label: "Flip section", group: "View", icon: "mdi:flip-horizontal", when: part, state: c => c.sectionFlip, hint: false, run: () => { ui.section.flip = !ui.section.flip; }},
  {id: "part-orbit", label: "Orbit", keys: ["Drag"], native: true, when: part, hint: "Orbit"},
  {id: "part-pan", label: "Pan", keys: ["Shift", "Drag"], native: true, when: part, hint: "Pan"},
  {id: "part-zoom", label: "Zoom", keys: ["Wheel"], native: true, when: part, hint: "Zoom"},
]);

// ---- Edit, file, export ------------------------------------------------------------------------------------------------

register([
  {id: "undo", label: "Undo", group: "Edit", icon: "mdi:undo", keys: ["Mod", "Z"], repeat: true, enabled: c => c.canUndo, hint: "Undo", run: () => cad.undo()},
  {id: "redo", label: "Redo", group: "Edit", icon: "mdi:redo", keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], repeat: true, enabled: c => c.canRedo, hint: "Redo", run: () => cad.redo()},
  {id: "save", label: "Save", group: "File", icon: "mdi:content-save-outline", keys: ["Mod", "S"], typing: true, hint: c => (c.dirty ? "Save" : false), run: () => saveProject(false)},
  {id: "open", label: "Open…", group: "File", icon: "mdi:folder-open-outline", keys: ["Mod", "O"], typing: true, hint: "Open", run: openProject},
  {id: "save-as", label: "Save as…", group: "File", icon: "mdi:content-save-edit-outline", keys: ["Mod", "Shift", "S"], typing: true, hint: false, run: () => saveProject(true)},
  {id: "new", label: "New project", group: "File", icon: "mdi:file-plus-outline", keys: ["Mod", "N"], typing: true, hint: false, run: newProject},
  {id: "rename-project", label: "Rename project", group: "File", icon: "mdi:form-textbox", hint: false, run: act.focusProjectName},
  {id: "export-stl", label: "STL mesh", group: "Export", icon: "mdi:export", enabled: c => c.canExportModel, hint: false, run: () => exportModel("stl")},
  {id: "export-step", label: "STEP solid", group: "Export", icon: "mdi:export", enabled: c => c.canExportModel, hint: false, run: () => exportModel("step")},
  {id: "export-obj", label: "OBJ mesh", group: "Export", icon: "mdi:export", enabled: c => c.canExportModel, hint: false, run: () => exportModel("obj")},
  {id: "export-svg", label: "Sketch as SVG", group: "Export", icon: "mdi:export", enabled: c => c.canExportSketch, hint: false, run: () => exportSketch("svg")},
  {id: "export-dxf", label: "Sketch as DXF", group: "Export", icon: "mdi:export", enabled: c => c.canExportSketch, hint: false, run: () => exportSketch("dxf")},
  {id: "export-png", label: "View as PNG", group: "Export", icon: "mdi:image-outline", hint: false, run: () => exportImage(() => act.views.viewport.screenshot())},
]);

// ---- Demos, themes, help ------------------------------------------------------------------------------------------------

register([
  ...DEMOS.map(demo => ({id: `demo-${demo.id}`, label: demo.name, group: "Demo", icon: "mdi:cube-outline", hint: false, run: () => openDemo(demo.id)})),
  {id: "theme-light", label: "Light mode", group: "Theme", icon: "mdi:weather-sunny", state: c => active(c.theme === "light"), hint: false, run: () => { theme.mode = "light"; }},
  {id: "theme-dark", label: "Dark mode", group: "Theme", icon: "mdi:weather-night", state: c => active(c.theme === "dark"), hint: false, run: () => { theme.mode = "dark"; }},
  ...FAMILIES.map(family => ({id: `family-${family.value}`, label: `Colour family: ${cap(family.label)}`, group: "Theme", icon: "mdi:palette-outline", state: c => active(c.family === family.value), hint: false, run: () => { theme.family = family.value; }})),
  {id: "help", label: "Keyboard shortcuts", group: "Help", icon: "mdi:keyboard-outline", keys: ["?"], hint: "Help", run: () => { ui.dialog = "shortcuts"; }},
]);
