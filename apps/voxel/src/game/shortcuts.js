/**
 * Contextual shortcuts: one key, several meanings, chosen by what the player is doing. The rules sit here, in one table, so the game loop and the windows agree.
 * A rule list is in priority order: the first rule whose context is on wins. Order of contexts: an open container window, then the item in hand, then the world.
 * The key is named by its ACTION id (the player may rebind it): "sprint" is R by default, so R is Sprint in the world, Reload with a gun in hand, Take all with a chest open.
 */

/** Action id -> rules [{when: context name, do: shortcut name}], highest priority first. A key with no rule for the current context keeps its own plain action. */
export const CONTEXTUAL = {
  sprint: [{when: "container", do: "takeAll"}, {when: "gun", do: "reload"}, {when: "focusLight", do: "focus"}, {when: "focus", do: "nextSpell"}], // R with a wand or staff in hand picks the next spell (magic/runtime.js; sneaking picks the previous one); sprinting still works. // R with a Prism Spotlight in hand steps its focus (flashlights/); sprinting still works, as with a gun
  lamp: [{when: "heldLight", do: "toggleLight"}], // the Hand light key switches the flashlight or lamp in hand, else the Hand Lantern's own light
};

/** What the open windows say about themselves (a window sets it on open and clears it on close); read by the windows that must not swallow the key (ItemTip). */
export const shortcutContext = {container: false, takeAllCode: null};

/**
 * Pure function. The contextual shortcut a key (named by its action id) means right now, or null when the key keeps its plain action.
 *
 * @param {string} action - action id the key is bound to, e.g. "sprint"
 * @param {{container?: boolean, gun?: boolean, focusLight?: boolean, focus?: boolean, heldLight?: boolean}} ctx - which contexts are on
 * @returns {string|null}
 *
 * @example resolveShortcut("sprint", {gun: true}) // "reload"
 * @example resolveShortcut("sprint", {container: true, gun: true}) // "takeAll" (the open window wins over the gun)
 * @example resolveShortcut("sprint", {}) // null (plain Sprint)
 * @example resolveShortcut("sprint", {focusLight: true}) // "focus" (a Prism Spotlight in hand)
 * @example resolveShortcut("sprint", {gun: true, focusLight: true}) // "reload" (a gun in hand wins; a hand holds only one thing, so this only reads the rule order)
 * @example resolveShortcut("sprint", {focus: true}) // "nextSpell" (a wand or staff in hand)
 * @example resolveShortcut("sprint", {container: true, focus: true}) // "takeAll"
 * @example resolveShortcut("lamp", {heldLight: true}) // "toggleLight"
 * @example resolveShortcut("jump", {gun: true}) // null (no rule for this key)
 */
export const resolveShortcut = (action, ctx) => CONTEXTUAL[action]?.find(rule => ctx[rule.when])?.do ?? null;

/**
 * Command. Take all: moves every stack of `slots` (a crate's slots) into `inventory`, in slot order, and stops at the first stack that does not fit completely (the pack is full).
 * Empties the slots that moved whole, leaves the remainder in the slot that did not fit. Returns {moved: stacks moved even partly, full: whether the pack ran out of room}.
 *
 * @param {Array<{id: number, n: number, dur?: number}|null>} slots
 * @param {{add: (id: number, n: number, dur?: number) => number}} inventory - add() returns how many did not fit
 * @returns {{moved: number, full: boolean}}
 *
 * @example takeAllFrom([{id: 2, n: 5}, null], inv) // {moved: 1, full: false}; the crate slots are now [null, null]
 * @example takeAllFrom([{id: 2, n: 5}], fullInv) // {moved: 0, full: true}; the slot still holds 5
 */
export function takeAllFrom(slots, inventory) {
  let moved = 0, full = false;
  for (let i = 0; i < slots.length && !full; i++) {
    const s = slots[i];
    if (!s) continue;
    const was = s.n;
    s.n = inventory.add(s.id, s.n, s.dur);
    if (s.n <= 0) slots[i] = null; else full = true;
    if (s.n < was) moved++;
  }
  return {moved, full};
}
