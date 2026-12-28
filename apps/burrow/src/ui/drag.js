/**
 * Moving items between slots: pick up, drag, drop, swap, merge, split, quick move, equip. Works on the live player and chest through four slot lists:
 *   "pack"        player.inv.slots, {id, n} or null
 *   "chest"       the open chest's items, {id, n} or null
 *   "armor"       player.armor, an item key or null (3 slots: head, body, legs)
 *   "accessories" player.accessories, an item key or null
 * `app.held` is the stack on the cursor: {id, n, from: {list, index}}.
 */
import {app, live, hud} from "./app.svelte.js";
import {ITEM} from "../game/data/items.js";
import {stackSize} from "../game/core/inventory.js";
import {canPlace, equipTarget} from "./items.js";

const HALF = 2;

/** Query. The slot array behind a list name. */
function arrayOf(list) {
  const game = live.game, p = game.player;
  if (list === "pack") return p.inv.slots;
  if (list === "armor") return p.armor;
  if (list === "accessories") return p.accessories;
  if (list === "chest") return live.chestItems;
  if (list === "trash") return app.trash;
  throw new Error(`unknown slot list "${list}"`);
}

/** Query. The stack {id, n} in a slot (equipment slots hold a key; they read as one item), or null. */
export function slotItem(list, index) {
  const v = arrayOf(list)[index];
  if (v === null || v === undefined) return null;
  return typeof v === "string" ? {id: v, n: 1} : v;
}

/** Command. Write a stack into a slot (equipment slots store the key). */
function setSlot(list, index, stack) {
  const arr = arrayOf(list);
  arr[index] = list === "armor" || list === "accessories" ? (stack ? stack.id : null) : stack;
}

/** Command. Tell panels and the player that items changed. */
function changed() {
  app.rev++;
  live.game.player.statsDirty = true;
}

/** Command. Pick up a whole stack (or half with `half`) from a slot onto the cursor. */
function pickUp(list, index, half) {
  const s = slotItem(list, index);
  if (!s) return;
  const take = half && s.n > 1 ? Math.ceil(s.n / HALF) : s.n;
  app.held = {id: s.id, n: take, from: {list, index}};
  if (take === s.n) setSlot(list, index, null); else setSlot(list, index, {id: s.id, n: s.n - take});
  changed();
}

/** Command. Put the held stack into a slot: empty slot, merge same item, or swap (when the slot accepts it). Returns true when something moved. */
function dropHeld(list, index) {
  const h = app.held;
  if (!h || !canPlace(list, index, ITEM[h.id])) return false;
  const single = list === "armor" || list === "accessories";  // equipment slots hold exactly one item
  const here = slotItem(list, index);
  if (!here) {
    if (single && h.n > 1) { setSlot(list, index, {id: h.id, n: 1}); h.n--; } else { setSlot(list, index, {id: h.id, n: h.n}); app.held = null; }
  } else if (here.id === h.id && !single) {
    const t = Math.min(stackSize(h.id) - here.n, h.n);
    if (t === 0) return false;
    here.n += t; h.n -= t;
    if (h.n === 0) app.held = null;
  } else if (single && h.n > 1) {
    return false;
  } else {
    setSlot(list, index, {id: h.id, n: h.n});
    app.held = {...here, from: {list, index}};
  }
  return finish();
}

/** Command. Common ending of a successful move. */
function finish() { changed(); return true; }

/**
 * Command. Pointer pressed on a slot: with nothing held, pick up (right button: half, shift: quick move); with something held, drop it here.
 *
 * @param {PointerEvent} e
 * @param {"pack"|"chest"|"armor"|"accessories"} list
 * @param {number} index
 */
export function slotDown(e, list, index) {
  e.preventDefault();
  if (app.held) { dropHeld(list, index); return; }
  if (e.shiftKey) { quickMove(list, index); return; }
  pickUp(list, index, e.button === 2);
}

/** Command. Pointer released on a slot: a drag that ends on another slot drops there; a click (same slot) leaves the stack held. */
export function slotUp(e, list, index) {
  const h = app.held;
  if (!h || (h.from.list === list && h.from.index === index)) return;
  if (h.dragged) dropHeld(list, index);
}

/** Command. Mark the held stack as being dragged once the pointer has moved (so releasing on another slot drops it). */
export function markDragged() { if (app.held) app.held.dragged = true; }

/** Command. Return the held stack to where it came from, or to the pack, or onto the ground when nothing fits. */
export function putBack() {
  const h = app.held;
  if (!h) return;
  const origin = slotItem(h.from.list, h.from.index);
  if (!origin) { setSlot(h.from.list, h.from.index, h.from.list === "armor" || h.from.list === "accessories" ? {id: h.id, n: 1} : {id: h.id, n: h.n}); app.held = null; changed(); return; }
  const left = live.game.player.inv.add(h.id, h.n);
  if (left) throwHeld(left);
  app.held = null;
  changed();
}

/** Command. Throw n of the held item on the ground in front of the player. */
export function throwHeld(n = app.held?.n) {
  const game = live.game, p = game.player, h = app.held;
  if (!h) return;
  game.dropItem(h.id, n, p.x + p.w / 2, p.y, p.facing * 140, -160);
  if (n === h.n) app.held = null; else h.n -= n;
  changed();
}

/** Command. Shift-click: equipment goes to its slot, pack and chest move to the other container (a chest is open) or the hotbar side. */
export function quickMove(list, index) {
  const s = slotItem(list, index);
  if (!s) return;
  const def = ITEM[s.id], p = live.game.player;
  if (list === "armor" || list === "accessories") { setSlot(list, index, null); const left = p.inv.add(s.id, 1); if (left) setSlot(list, index, s); changed(); return; }
  const target = equipTarget(def);
  if (list === "pack" && target) {
    const idx = target.index ?? p.accessories.findIndex(a => a === null);
    if (idx >= 0 && arrayOf(target.list)[idx] === null) { setSlot(list, index, s.n > 1 ? {id: s.id, n: s.n - 1} : null); setSlot(target.list, idx, {id: s.id, n: 1}); changed(); return; }
  }
  if (app.chest && app.panel === "chest") {  // only while the chest panel is on screen: after switching to the inventory the chest is hidden
    if (list === "pack") { const left = addTo(live.chestItems, s.id, s.n); setSlot(list, index, left ? {id: s.id, n: left} : null); changed(); return; }
    if (list === "chest") { const left = p.inv.add(s.id, s.n); setSlot(list, index, left ? {id: s.id, n: left} : null); changed(); }
  }
}

/** Command. Add items to a plain slot array (a chest): fill stacks, then empty slots. Returns how many did not fit. */
export function addTo(slots, id, n) {
  const max = stackSize(id);
  for (const s of slots) if (n > 0 && s && s.id === id && s.n < max) { const t = Math.min(n, max - s.n); s.n += t; n -= t; }
  for (let i = 0; i < slots.length && n > 0; i++) if (slots[i] === null) { const t = Math.min(n, max); slots[i] = {id, n: t}; n -= t; }
  return n;
}

/** Command. Sort the pack (not the hotbar): by kind, then name, stacks merged. */
export function sortPack() {
  const p = live.game.player, HOT = 10;
  const stacks = {};
  for (let i = HOT; i < p.inv.slots.length; i++) { const s = p.inv.slots[i]; if (s) { stacks[s.id] = (stacks[s.id] ?? 0) + s.n; p.inv.slots[i] = null; } }
  const order = Object.keys(stacks).sort((a, b) => ITEM[a].kind.localeCompare(ITEM[b].kind) || ITEM[a].name.localeCompare(ITEM[b].name));
  let at = HOT;
  for (const id of order) { let n = stacks[id]; while (n > 0) { const t = Math.min(n, stackSize(id)); p.inv.slots[at++] = {id, n: t}; n -= t; } }
  changed();
}

export {hud};
