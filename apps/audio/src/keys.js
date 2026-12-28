/**
 * Keyboard shortcut notation: the table in commands.js writes shortcuts as "Ctrl+Shift+Z"; these turn them into what the
 * user sees and what a key event means.
 */

/**
 * Pure function. A shortcut as shown to the user (Ctrl stands for Cmd too: the handler accepts either).
 *
 * @example displayKeys("Ctrl+ArrowLeft") // "Ctrl+←"
 * @example displayKeys("Escape") // "Esc"
 * @example displayKeys("Space") // "Space"
 */
export const displayKeys = keys => keys.replace("ArrowLeft", "←").replace("ArrowRight", "→").replace("Escape", "Esc").replace("Delete", "Del");

/**
 * Pure function. The shortcut string of a keyboard event, in the table's notation.
 *
 * @param {{key: string, ctrlKey?: boolean, metaKey?: boolean, shiftKey?: boolean, altKey?: boolean}} event
 * @example eventKeys({key: "z", ctrlKey: true, shiftKey: true}) // "Ctrl+Shift+Z"
 * @example eventKeys({key: " "}) // "Space"
 * @example eventKeys({key: "?", shiftKey: true}) // "?"
 */
export function eventKeys(event) {
  const key = event.key === " " ? "Space" : event.key.length === 1 ? event.key.toUpperCase() : event.key;
  const symbol = event.key === "?" || event.key === "+";  // the shifted symbol already says Shift
  return [(event.ctrlKey || event.metaKey) && "Ctrl", event.altKey && "Alt", event.shiftKey && !symbol && "Shift", key].filter(Boolean).join("+");
}
