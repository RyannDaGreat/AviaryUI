/**
 * The command registry: every keyboard shortcut, palette row and shortcut hint comes from this one list, so a key, its
 * palette row and its tooltip never disagree.
 */
import {createRegistry} from "../aviary/javascript/commands.js";
import {BRUSHES} from "../engine/brushes.js";
import {DEMOS} from "../geometry/demos.js";
import {FAMILIES, look, selectBrush, settings, ui} from "./state.svelte.js";

const RADIUS_STEP = 1.15;  // [ and ] scale the brush radius by this factor
const STRENGTH_STEP = 0.05;
const MIN_RADIUS_PX = 1;  // [ stops where the Radius field does: a radius of 0 divides by zero in the falloff
const SHAPES = ["sphere", "cube", "cylinder", "torus", "plane"];
const MASK_OPS = [["clear", "Clear mask", ["Alt", "M"]], ["invert", "Invert mask", ["Shift", "M"]], ["fill", "Fill mask", null], ["grow", "Grow mask", null],
  ["shrink", "Shrink mask", null], ["smooth", "Smooth mask", null], ["sharpen", "Sharpen mask", null]];

/**
 * Pure function. Tooltip text for a command: its label and first shortcut.
 *
 * @param {object} command - {label, keys?}
 * @returns {string}
 *
 * @example tip({label: "Undo", keys: ["Mod", "Z"]}) // "Undo (Ctrl Z)"
 * @example tip({label: "Frame"}) // "Frame"
 */
export function tip({label, keys}) {
  return keys ? `${label} (${keys.map(k => (k === "Mod" ? "Ctrl" : k)).join(" ")})` : label;
}

/**
 * Command. Create the registry and register every command.
 *
 * @param {object} deps
 * @param {import('./editor.js').Editor} deps.editor
 * @param {Record<string, Function>} deps.actions - From createActions
 * @param {{help: Function, palette: Function}} deps.openers - Dialog openers
 * @returns {ReturnType<typeof createRegistry>}
 */
export function buildCommands({editor, actions, openers}) {
  const commands = createRegistry();
  const toggle = (id, label, keys, group, icon, get, set) => ({id, label, keys, group, icon, state: get, run: () => set(!get())});
  const view = () => editor.viewport;

  commands.register(
    ...BRUSHES.map(b => ({id: `brush-${b.id}`, label: b.name, keys: [b.key], group: "Brush", icon: b.icon, hint: false, state: () => settings.brush === b.id, run: () => selectBrush(b.id)})),
    {id: "undo", label: "Undo", keys: ["Mod", "Z"], group: "Edit", icon: "mdi:undo", enabled: () => ui.canUndo, run: () => editor.undo()},
    {id: "redo", label: "Redo", keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], group: "Edit", icon: "mdi:redo", enabled: () => ui.canRedo, run: () => editor.redo()},
    {id: "radius-down", label: "Smaller brush", keys: ["["], group: "Brush", icon: "mdi:minus", hint: false, run: () => { settings.radius = Math.max(MIN_RADIUS_PX, settings.radius / RADIUS_STEP); }},
    {id: "radius-up", label: "Larger brush", keys: ["]"], group: "Brush", icon: "mdi:plus", hint: false, run: () => { settings.radius *= RADIUS_STEP; }},
    {id: "strength-down", label: "Weaker brush", keys: ["Mod", "["], group: "Brush", icon: "mdi:minus", hint: false, run: () => { settings.strength = Math.max(0, settings.strength - STRENGTH_STEP); }},
    {id: "strength-up", label: "Stronger brush", keys: ["Mod", "]"], group: "Brush", icon: "mdi:plus", hint: false, run: () => { settings.strength += STRENGTH_STEP; }},
    toggle("invert", "Subtract", ["-"], "Brush", "mdi:minus-circle-outline", () => settings.invert, v => { settings.invert = v; }),
    toggle("sym-x", "Mirror X", ["X"], "Brush", "mdi:flip-horizontal", () => settings.symmetry.x, v => { settings.symmetry.x = v; }),
    toggle("sym-y", "Mirror Y", ["Y"], "Brush", "mdi:flip-vertical", () => settings.symmetry.y, v => { settings.symmetry.y = v; }),
    toggle("sym-z", "Mirror Z", ["Z"], "Brush", "mdi:swap-horizontal", () => settings.symmetry.z, v => { settings.symmetry.z = v; }),
    toggle("dyntopo", "Dynamic detail", ["N"], "Brush", "mdi:grid", () => settings.dyntopo, v => { settings.dyntopo = v; }),
    {id: "subdivide", label: "Subdivide (smooth)", keys: ["Mod", "D"], group: "Mesh", icon: "mdi:set-split", run: () => actions.subdivide(true)},
    {id: "subdivide-simple", label: "Subdivide (keep shape)", group: "Mesh", icon: "mdi:set-split", run: () => actions.subdivide(false)},
    ...MASK_OPS.map(([op, label, keys]) => ({id: `mask-${op}`, label, keys, group: "Mask", icon: "mdi:select-inverse", hint: false, run: () => actions.maskOp(op)})),
    {id: "fill-color", label: "Fill with colour", group: "Paint", icon: "mdi:format-color-fill", run: () => actions.fillColor([...settings.color])},
    toggle("wireframe", "Wireframe", ["W"], "View", "mdi:grid-large", () => look.wireframe, v => { look.wireframe = v; }),
    toggle("floor", "Floor shadow", null, "View", "mdi:box-shadow", () => look.floor, v => { look.floor = v; }),
    toggle("turntable", "Turntable", ["R"], "View", "mdi:rotate-3d-variant", () => look.turntable, v => { look.turntable = v; }),
    toggle("flat", "Flat shading", null, "View", "mdi:hexagon-outline", () => look.flatShading, v => { look.flatShading = v; }),
    {id: "frame", label: "Frame model", keys: ["Home"], group: "View", icon: "mdi:fit-to-screen-outline", run: () => view().frame()},
    ...["front", "back", "left", "right", "top", "bottom"].map((name, i) => ({id: `view-${name}`, label: `${name[0].toUpperCase()}${name.slice(1)} view`, keys: ["Alt", String(i + 1)], group: "View", icon: "mdi:cube-outline", hint: false, run: () => view().axisView(name)})),
    {id: "mode", label: "Light or dark", keys: ["Mod", "Shift", "L"], group: "View", icon: "mdi:theme-light-dark", hint: false, state: () => (ui.mode === "dark" ? "Dark" : "Light"), run: () => { ui.mode = ui.mode === "dark" ? "light" : "dark"; }},
    ...FAMILIES.map(f => ({id: `family-${f}`, label: `Colours: ${f}`, group: "View", icon: "mdi:palette-swatch-outline", state: () => ui.family === f, run: () => { ui.family = f; }})),
    toggle("inspector", "Side panel", ["Q"], "View", "mdi:dock-right", () => ui.panelOpen, v => { ui.panelOpen = v; }),
    {id: "save", label: "Save session", keys: ["Mod", "S"], group: "File", icon: "mdi:content-save-outline", run: () => actions.saveSession()},
    {id: "open", label: "Open file", keys: ["Mod", "O"], group: "File", icon: "mdi:folder-open-outline", run: () => actions.open()},
    {id: "export-obj", label: "Export OBJ", keys: ["Mod", "E"], group: "File", icon: "mdi:export", run: () => actions.exportAs("obj")},
    {id: "export-stl", label: "Export STL", group: "File", icon: "mdi:export", run: () => actions.exportAs("stl")},
    {id: "export-glb", label: "Export GLB", group: "File", icon: "mdi:export", run: () => actions.exportAs("glb")},
    {id: "save-image", label: "Save image", group: "File", icon: "mdi:camera-outline", run: () => actions.saveImage()},
    ...SHAPES.map(shape => ({id: `new-${shape}`, label: `New ${shape}`, group: "File", icon: "mdi:shape-outline", run: () => actions.newShape(shape)})),
    ...DEMOS.map(demo => ({id: `demo-${demo.id}`, label: `Demo: ${demo.name}`, group: "Demos", icon: "mdi:cube-scan", run: () => actions.demo(demo.id)})),
    {id: "help", label: "Help", keys: ["?"], group: "Help", icon: "mdi:help-circle-outline", run: () => openers.help()},
    {id: "orbit", label: "Orbit", keys: ["Drag"], native: true},
    {id: "pan", label: "Pan", keys: ["Shift", "Drag"], native: true},
    {id: "zoom", label: "Zoom", keys: ["Wheel"], native: true},
  );
  return commands;
}
