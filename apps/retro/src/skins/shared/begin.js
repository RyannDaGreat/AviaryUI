/*
  Helpers shared by the Begin menus (Floe classic and Floe XB): mnemonic labels, keyboard stepping and closing on a
  press elsewhere.
*/

/**
 * Pure function. Splits a label at its "&" mnemonic.
 *
 * Examples:
 *   mnemonic("&Programs")    // {before: "", key: "P", after: "rograms"}
 *   mnemonic("Sh&ut Down...") // {before: "Sh", key: "u", after: "t Down..."}
 *   mnemonic("Help")          // {before: "Help", key: "", after: ""}
 */
export function mnemonic(label) {
  const at = label.indexOf("&");
  if (at < 0) return {before: label, key: "", after: ""};
  return {before: label.slice(0, at), key: label[at + 1] ?? "", after: label.slice(at + 2)};
}

/**
 * Pure function. The next selectable item index from `from` going `step` (+1 / -1), wrapping; -1 if none.
 * Separators and disabled items are skipped.
 *
 * Examples:
 *   nextItem([{label: "a"}, {sep: true}, {label: "b"}], 0, 1)  // 2
 *   nextItem([{label: "a"}, {sep: true}, {label: "b"}], 0, -1) // 2
 *   nextItem([{label: "a"}, {label: "b"}], -1, 1)              // 0
 */
export function nextItem(items, from, step) {
  for (let n = 1; n <= items.length; n++) {
    const i = ((from + step * n) % items.length + items.length) % items.length;
    if (!items[i].sep && !items[i].disabled) return i;
  }
  return -1;
}

/**
 * Pure function. Index of the item whose mnemonic is `key` (case-insensitive), or -1.
 *
 * Examples:
 *   mnemonicIndex([{label: "&Run..."}, {label: "Sh&ut Down..."}], "U") // 1
 */
export function mnemonicIndex(items, key) {
  return items.findIndex(item => !item.sep && mnemonic(item.label).key.toLowerCase() === key.toLowerCase());
}

/**
 * Command. Calls onclose when the pointer is pressed on the screen outside `keep()` elements. Returns the remover
 * (use as an $effect cleanup).
 */
export function closeOnOutsidePress(os, keep, onclose) {
  const press = event => { if (!keep().some(element => element?.contains(event.target))) onclose(); };
  os.screenEl.addEventListener("pointerdown", press, true);
  return () => os.screenEl.removeEventListener("pointerdown", press, true);
}
