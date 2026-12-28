/**
 * Item tooltips and the recipe lookup state. One tooltip for the whole app (ItemTip.svelte, in App.svelte); anything that shows an
 * item puts `use:itemtip={itemId}` on its element. While the pointer is over such an element, R opens "how it is made" and U opens
 * "what it is used in" (Lookup.svelte).
 */

/** The tooltip: the item id under the pointer (0 for none) and the element it hangs from. */
export const tip = $state({id: 0, anchor: null});

/** The recipe lookup: the item id shown (0 for closed), "make" (how it is made) or "use" (what it is used in), and the items visited before. */
export const lookup = $state({id: 0, mode: "make", history: []});

/**
 * Command. Svelte action: show the item tooltip while the pointer is over (or the keyboard focus is on) the element.
 * The argument is an item id; a falsy id (an empty slot) shows nothing.
 *
 * Hiding happens a microtask later: removing a row from a list makes the browser blur it inside Svelte's block effect, and changing `tip` there throws state_unsafe_mutation.
 *
 * @param {HTMLElement} node
 * @param {number} id
 */
export function itemtip(node, id) {
  let current = id;
  const set = () => { if (current) { tip.id = current; tip.anchor = node; } };
  const show = () => queueMicrotask(set);  // in the same order as hide, so a leave and an enter on one element cannot undo each other
  const clear = () => { if (tip.anchor === node) { tip.id = 0; tip.anchor = null; } };
  const hide = () => queueMicrotask(clear);  // later, never inline: see above
  node.addEventListener("pointerenter", show);
  node.addEventListener("pointerleave", hide);
  node.addEventListener("focus", show);
  node.addEventListener("blur", hide);
  return {
    update(next) { current = next; if (tip.anchor === node) { if (next) tip.id = next; else clear(); } },
    destroy() { hide(); node.removeEventListener("pointerenter", show); node.removeEventListener("pointerleave", hide); node.removeEventListener("focus", show); node.removeEventListener("blur", hide); },
  };
}

/**
 * Command. Opens the recipe lookup on an item. Keeps the item shown before, so Back returns to it.
 *
 * @param {number} id - item id
 * @param {"make"|"use"} mode
 * @param {boolean} [drill] - true when coming from a click inside the lookup (keeps the history)
 */
export function openLookup(id, mode, drill = false) {
  if (!id) return;
  if (drill && lookup.id) lookup.history.push({id: lookup.id, mode: lookup.mode}); else lookup.history = [];
  lookup.id = id; lookup.mode = mode;
}

/** Command. Goes back to the item shown before, if any. */
export function lookupBack() {
  const last = lookup.history.pop();
  if (last) { lookup.id = last.id; lookup.mode = last.mode; }
}

/** Command. Closes the lookup. */
export function closeLookup() { lookup.id = 0; lookup.history = []; }
