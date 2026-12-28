// The kit's command registry, filled from the app's command table (commands/index.js), the tool column and a few
// key-only commands. One list feeds the keyboard, the Ctrl/Cmd+K palette, the menus and the bottom shortcut bar.
import {createRegistry, keyLabel} from "../aviary/javascript/commands.js";
import {COMMANDS} from "./index.js";
import {TOOLS, TRANSFORM_TOOL, selectTool, toolById} from "../tools/registry.js";
import {app, activeEditor, notify, swapColors} from "../state/app.svelte.js";

export const registry = createRegistry();

/** Prefix of a command id → the group shown in the palette ("Group: Label"). */
const GROUPS = {file: "File", edit: "Edit", image: "Image", layer: "Layer", adjust: "Adjustment", select: "Select", filter: "Filter", view: "View", tool: "Tool", demo: "Demo"};

/**
 * Pure function. A shortcut string of the command table as the registry's key list.
 *
 * @example parseShortcut("Shift+Mod+Z") // ["Shift", "Mod", "Z"]
 * @example parseShortcut("Mod++") // ["Mod", "+"]
 * @example parseShortcut("Alt+Backspace") // ["Alt", "Backspace"]
 */
export function parseShortcut(shortcut) {
  return shortcut.endsWith("++") ? [...shortcut.slice(0, -2).split("+"), "+"] : shortcut.split("+");
}

/**
 * Pure function. Key tokens as the text of a menu row's shortcut column.
 *
 * @example shortcutText(["Mod", "Z"], false) // "Ctrl+Z"
 * @example shortcutText(["Shift", "Mod", "Z"], true) // "⇧⌘Z"
 */
export function shortcutText(keys, mac = undefined) {
  if (!keys) return "";
  const labels = keys.map(key => keyLabel(key, mac));
  const isMac = mac ?? /Mac|iPhone|iPad/.test(navigator.platform);
  return isMac ? labels.join("") : labels.join("+");
}

/** Command. Run a table command with the active editor; failures show in the status line and are thrown again. */
function runTable(command) {
  return context => {
    let result;
    try { result = command.run(context.editor); } catch (error) { notify(`${command.label} failed: ${error.message}`, "error"); throw error; }
    return Promise.resolve(result).catch(error => { notify(`${command.label} failed: ${error.message}`, "error"); throw error; });
  };
}

/** Pure function. The registry's enabled test for a table command: needs a document unless it says it does not. */
function tableEnabled(command) {
  return context => (command.noDocument || Boolean(context.editor)) && (!command.enabled || !context.editor || Boolean(command.enabled(context.editor)));
}

/** Command. Register every table command. */
function registerTable() {
  for (const [id, command] of Object.entries(COMMANDS)) {
    registry.register({
      id, label: command.label, icon: command.icon, group: GROUPS[id.split(".")[0]],
      keys: command.shortcut && parseShortcut(command.shortcut), displayKeys: command.displayKeys, aliases: command.alsoShortcuts?.map(parseShortcut),
      hint: command.bar ?? false, enabled: tableEnabled(command), when: command.when,
      state: command.checked ? context => command.checked(context.editor) : undefined, run: runTable(command),
    });
  }
}

/** Query. The tools that share a shortcut key, in column order. */
const keyGroup = key => TOOLS.filter(tool => tool.key === key);

/** Command. Press a tool key: the first tool of the key's group, or the next one when one of the group is already current. */
function pressToolKey(key) {
  const group = keyGroup(key), at = group.findIndex(tool => tool.id === app.tool);
  selectTool(group[(at + 1) % group.length].id);
}

/** Command. Register the tool commands: one per tool for the palette, one per shortcut key. */
function registerTools() {
  for (const tool of [...TOOLS, TRANSFORM_TOOL]) {
    registry.register({id: `tool.${tool.id}`, label: `${tool.label} tool`, icon: tool.icon, group: "Tool", hint: false, enabled: context => Boolean(context.editor), state: () => app.tool === tool.id, run: () => selectTool(tool.id)});
  }
  for (const key of new Set(TOOLS.map(tool => tool.key))) {
    registry.register({id: `tool.key.${key}`, label: `Tool key ${key.toUpperCase()}`, keys: [key.toUpperCase()], palette: false, hint: false, enabled: context => Boolean(context.editor), run: () => pressToolKey(key)});
  }
}

const PAINT_TOOLS = new Set(["brush", "eraser", "clone", "heal"]);
const SELECT_TOOLS = new Set(["marquee", "ellipse", "lasso", "polygon", "wand"]);
const BRUSH_STEP = 1.25;  // [ and ] scale the brush size by this much, so small brushes change by a few pixels and large ones by tens
const BRUSH_MIN_STEP = 1;  // a small brush still changes by at least one pixel

/** Command. Scale the size of the current paint tool. */
function resizeBrush(factor) {
  const options = app.options[app.tool];
  if (!options?.size) return;
  const next = options.size * factor;
  options.size = Math.max(1, Math.round(factor > 1 ? Math.max(next, options.size + BRUSH_MIN_STEP) : Math.min(next, options.size - BRUSH_MIN_STEP)));
}

/** Command. Register commands that only have keys or hints: colours, brush size, the pan and zoom gestures. */
function registerExtras() {
  const painting = context => PAINT_TOOLS.has(context.tool);
  registry.register(
    {id: "color.swap", label: "Swap foreground and background", group: "Tool", icon: "mdi:swap-horizontal", keys: ["X"], hint: "Swap colours", enabled: context => Boolean(context.editor), when: painting, run: swapColors},
    {id: "color.reset", label: "Default colours", group: "Tool", icon: "mdi:invert-colors", keys: ["D"], hint: false, enabled: context => Boolean(context.editor), run: () => { app.fg = "#000000"; app.bg = "#ffffff"; }},
    {id: "brush.smaller", label: "Smaller brush", group: "Tool", icon: "mdi:minus-circle-outline", keys: ["["], hint: "Smaller", enabled: context => Boolean(context.editor), when: painting, run: () => resizeBrush(1 / BRUSH_STEP)},
    {id: "brush.larger", label: "Larger brush", group: "Tool", icon: "mdi:plus-circle-outline", keys: ["]"], hint: "Larger", enabled: context => Boolean(context.editor), when: painting, run: () => resizeBrush(BRUSH_STEP)},
    {id: "pan", label: "Pan while held", keys: ["Space"], native: true, hint: "Pan", when: context => Boolean(context.editor)},
    {id: "zoom.wheel", label: "Zoom at the pointer", keys: ["Wheel"], native: true, hint: "Zoom", when: context => Boolean(context.editor)},
    {id: "pick.color", label: "Sample a colour", keys: ["Alt", "Click"], native: true, hint: "Pick colour", when: context => context.tool === "brush" || context.tool === "gradient" || context.tool === "bucket"},
    {id: "clone.source", label: "Set the clone source", keys: ["Alt", "Click"], native: true, hint: "Set source", when: context => context.tool === "clone" || context.tool === "heal"},
    {id: "select.add", label: "Add to the selection", keys: ["Shift", "Drag"], native: true, hint: "Add", when: context => SELECT_TOOLS.has(context.tool)},
    {id: "select.subtract", label: "Subtract from the selection", keys: ["Alt", "Drag"], native: true, hint: "Subtract", when: context => SELECT_TOOLS.has(context.tool)},
    {id: "transform.keepRatio", label: "Keep proportions", keys: ["Shift", "Drag"], native: true, hint: "Keep shape", when: context => context.tool === "transform" || context.tool === "crop"},
    {id: "tool.apply", label: "Apply the transform or crop", group: "Tool", keys: ["Enter"], hint: "Apply", palette: false, when: context => context.tool === "transform" || context.tool === "crop", run: context => toolById(context.tool).impl.commit(context.editor)},
    {id: "tool.cancel", label: "Cancel the transform or crop", group: "Tool", keys: ["Escape"], hint: "Cancel", palette: false, when: context => context.tool === "transform" || context.tool === "crop", run: context => toolById(context.tool).impl.cancel(context.editor)},
  );
}

registerTable();
registerTools();
registerExtras();

/** Query. The context every command predicate reads: the active editor and the current tool id. Reactive (reads app state). */
export function currentContext() {
  return {editor: activeEditor(), tool: app.tool};
}

/** Command. Run a command by id in the current context (for buttons and menus); false when it is not available. */
export function runCommand(id) {
  return registry.run(id, currentContext());
}

/** Query. Whether a command can run now (for a button's disabled state). */
export function canRun(id) {
  return registry.available(id, currentContext());
}
