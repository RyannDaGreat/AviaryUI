/** Pure helpers for the command list: the shortcut text of a key list, the spec wrapper, and capitalising a word. No state, no imports of the app. */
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
 * Pure function. Prepares a spec for the registry: the command applies only while no dialog is open, and its bar hint is
 * hidden while text is being typed (unless the spec says `editing`) and while a pen path is under way (unless it says `drawing`),
 * so a context shows only what works there.
 *
 * @param {object} spec - A command spec
 * @returns {object} The spec with `when` and `hint` wrapped
 * @example live({id: "x", label: "X", keys: ["X"], run() {}}).when({dialog: true}) // false
 * @example live({id: "x", label: "X", keys: ["X"], hint: "Ex", run() {}}).hint({editingText: true}) // false
 * @example live({id: "x", label: "X", keys: ["X"], drawing: true, run() {}}).hint({pen: true}) // "X"
 */
export function live(spec) {
  const text = ctx => (typeof spec.hint === "function" ? spec.hint(ctx) : spec.hint ?? spec.label);
  return {
    ...spec,
    when: ctx => !ctx.dialog && (!spec.when || spec.when(ctx)),
    hint: ctx => ((ctx.editingText && !spec.editing) || (ctx.pen && !spec.drawing) ? false : text(ctx)),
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

