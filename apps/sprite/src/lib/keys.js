/**
 * Keyboard shortcuts: the text form ("Ctrl+Shift+Z"), matching it against a key event, and showing it for the platform.
 */

/**
 * Pure function. Split a shortcut into its modifiers and key.
 *
 * @param {string} keys - like "Ctrl+Shift+Z", "Alt+Enter" or "[" (a lone "+" is written "Plus")
 * @returns {{ctrl: boolean, shift: boolean, alt: boolean, key: string}} key is lower case
 *
 * @example parseKeys("Ctrl+Shift+Z") // {ctrl: true, shift: true, alt: false, key: "z"}
 * @example parseKeys("[") // {ctrl: false, shift: false, alt: false, key: "["}
 */
export function parseKeys(keys) {
  const parts = keys.split("+");
  const key = parts.pop().toLowerCase();
  return {ctrl: parts.includes("Ctrl"), shift: parts.includes("Shift"), alt: parts.includes("Alt"), key: key === "plus" ? "+" : key};
}

/**
 * Pure function. Whether a key event is this shortcut. Ctrl also means the Command key. Shift is compared exactly for
 * letters; for symbols (like "+") the shifted character is already the key, so Shift is ignored.
 *
 * @param {string} keys - see parseKeys
 * @param {{key: string, ctrlKey: boolean, metaKey: boolean, shiftKey: boolean, altKey: boolean}} event
 * @returns {boolean}
 *
 * @example matchesKeys("Ctrl+Z", {key: "z", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false}) // true
 * @example matchesKeys("Ctrl+Z", {key: "Z", ctrlKey: true, metaKey: false, shiftKey: true, altKey: false}) // false (that is Ctrl+Shift+Z)
 * @example matchesKeys("B", {key: "b", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false}) // true
 */
export function matchesKeys(keys, event) {
  const want = parseKeys(keys);
  const isLetter = /^[a-z]$/.test(want.key);
  if (want.ctrl !== (event.ctrlKey || event.metaKey) || want.alt !== event.altKey) return false;
  if ((isLetter || want.shift) && want.shift !== event.shiftKey) return false;
  return event.key.toLowerCase() === want.key;
}

/**
 * Pure function. A shortcut as shown to the user: "Ctrl+Shift+Z" stays, a lone key is upper case.
 *
 * @param {string} keys
 * @returns {string}
 *
 * @example showKeys("Ctrl+Z") // "Ctrl+Z"
 * @example showKeys("[") // "["
 * @example showKeys("Plus") // "+"
 */
export function showKeys(keys) {
  return keys.replace(/Plus$/, "+");
}
