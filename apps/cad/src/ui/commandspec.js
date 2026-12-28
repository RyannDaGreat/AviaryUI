/** Pure helpers for the command list: the shortcut text of a key list and the spec wrapper. No state, no imports of the app. */
import {keyLabel} from "../aviary/javascript/commands.js";

/**
 * Near-pure function (reads the platform once). A shortcut as menu and tool tip text: "Ctrl+Shift+Z" (or "⌘⇧Z" on a Mac).
 *
 * @param {string[]|undefined} keys
 * @returns {string}
 * @example keysText(["Mod", "Shift", "Z"]) // "Ctrl+Shift+Z"
 * @example keysText(["Delete"]) // "Del"
 * @example keysText(undefined) // ""
 */
export function keysText(keys) {
  if (!keys) return "";
  return keys.map(key => keyLabel(key)).join(keyLabel("Mod") === "⌘" ? "" : "+");
}

/**
 * Pure function. A name with its shortcut for a tool tip.
 *
 * @param {string} label
 * @param {string[]|undefined} keys
 * @returns {string}
 * @example withKeys("Undo", ["Mod", "Z"]) // "Undo (Ctrl+Z)"
 * @example withKeys("Parallel", undefined) // "Parallel"
 */
export function withKeys(label, keys) {
  return keys ? `${label} (${keysText(keys)})` : label;
}

/**
 * Pure function. Prepares a spec for the registry: the command applies only while no dialog is open, and its bar hint is
 * hidden while the focus is in a text field (unless its keys work there: `typing`) and while the palette is open, so a context
 * shows only what works there.
 *
 * @param {object} spec - A command spec
 * @returns {object} The spec with `when` and `hint` wrapped
 * @example live({id: "x", label: "X", keys: ["X"], run() {}}).when({dialog: true}) // false
 * @example live({id: "x", label: "X", keys: ["X"], hint: "Ex", run() {}}).hint({typing: true}) // false
 * @example live({id: "x", label: "X", keys: ["X"], hint: "Ex", run() {}}).hint({}) // "Ex"
 * @example live({id: "x", label: "X", keys: ["Mod", "S"], typing: true, run() {}}).hint({typing: true}) // "X"
 * @example live({id: "x", label: "X", keys: ["Mod", "S"], typing: true, run() {}}).hint({palette: true}) // false
 */
export function live(spec) {
  const text = ctx => (typeof spec.hint === "function" ? spec.hint(ctx) : spec.hint ?? spec.label);
  return {
    ...spec,
    when: ctx => !ctx.dialog && (!spec.when || spec.when(ctx)),
    hint: ctx => (ctx.palette || (ctx.typing && !spec.typing) ? false : text(ctx)),
  };
}

/**
 * Pure function. Capitalises the first letter.
 *
 * @param {string} text
 * @returns {string}
 * @example cap("tide") // "Tide"
 */
export const cap = text => text[0].toUpperCase() + text.slice(1);
