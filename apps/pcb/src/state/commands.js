/**
 * The one command registry. Global commands are registered in App.svelte; each view registers its own while it is shown.
 * Keys, the palette rows and the shortcut bar all read from here, so they never disagree.
 */
import {createRegistry} from "../aviary/javascript/commands.js";

export const commands = createRegistry();

/**
 * Pure function. Menu items for the registry's commands in the current context.
 * @param {string[]} ids command ids (null entries are skipped)
 * @param {object} context
 * @returns {{value: string, label: string, keys?: string[], disabled: boolean}[]}
 * @example menuItems(['x'], {}).length // 1 (when a command "x" is registered)
 */
export function menuItems(ids, context) {
  return ids.filter(Boolean).map(id => {
    const command = commands.get(id);
    return {value: id, label: command.label, keys: command.keys, disabled: !commands.available(id, context)};
  });
}
