/**
 * Organising a list of slots (owner msg 295: "more organizing inventory options, like sorting and grouping things together"): merge partial stacks, sort by name,
 * group by type. Every function takes and returns plain arrays of stacks ({id, n, dur?} or null), so the pack, a crate and the tests use the same code.
 * `defs` is the items table (items.js): defs[id] = {key, name, kind, cat?, stack}.
 */

/** The types of items in the order a grouped pack lists them: [label, test of an item def]. The first test that fits names the type. */
export const TYPES = [
  ["Tools", d => d.kind === "tool"], ["Weapons", d => d.kind === "weapon" || d.kind === "gun"], ["Ammo", d => d.kind === "ammo"], ["Armor", d => d.kind === "armor"],
  ["Food", d => d.kind === "food"], ["Gadgets", d => d.kind === "gadget"], ["Books", d => d.kind === "book"], ["Materials", d => d.kind === "material"],
  ["Ores and stone", d => d.kind === "block" && (d.cat === "ores" || d.cat === "stone")], ["Wood and nature", d => d.kind === "block" && (d.cat === "wood" || d.cat === "nature")],
  ["Plants", d => d.kind === "block" && d.cat === "plants"], ["Lights and signals", d => d.kind === "block" && (d.cat === "light" || d.cat === "signal")],
  ["Furniture", d => d.kind === "block" && d.cat === "furniture"], ["Colour blocks", d => d.kind === "block" && d.cat === "color"],
  ["Machines", d => d.kind === "block" && d.cat === "function"], ["Building blocks", d => d.kind === "block"],
];
/** Rank of the catch-all type: an item that fits no test above (a new kind of item) is listed last and named "Other". */
const OTHER_RANK = TYPES.length;

/**
 * Pure function. The rank of an item's type in TYPES (its place in a grouped pack).
 *
 * @param {{kind: string, cat?: string}} def
 * @returns {number}
 * @example typeRank({kind: "tool"}) // 0
 * @example typeRank({kind: "block", cat: "plants"}) // 10
 * @example typeRank({kind: "mystery"}) // 16
 */
export const typeRank = def => { const i = TYPES.findIndex(([, test]) => test(def)); return i < 0 ? OTHER_RANK : i; };

/** Pure function. The label of a type rank. @example typeLabel(4) // "Food" */
export const typeLabel = rank => TYPES[rank]?.[0] ?? "Other";

/**
 * Pure function. Merges partial stacks of the same item (same id, same durability, and a stack limit above 1) into full ones. A stack keeps its place: the earliest
 * stack of an item takes from the later ones, and the slots it emptied become null.
 *
 * @param {Array<{id: number, n: number, dur?: number}|null>} slots
 * @param {Array<{stack: number}>} defs
 * @returns {Array<{id: number, n: number, dur?: number}|null>} a new array of the same length (the stacks are copied)
 * @example mergeStacks([{id: 1, n: 40}, null, {id: 1, n: 40}], [null, {stack: 64}]) // [{id: 1, n: 64}, null, {id: 1, n: 16}]
 * @example mergeStacks([{id: 1, n: 1, dur: 5}, {id: 1, n: 1, dur: 9}], [null, {stack: 1}]) // unchanged: tools never merge
 */
export function mergeStacks(slots, defs) {
  const out = slots.map(s => s && {...s});
  for (let i = 0; i < out.length; i++) {
    const a = out[i];
    if (!a || defs[a.id].stack <= 1) continue;
    for (let j = i + 1; j < out.length && a.n < defs[a.id].stack; j++) {
      const b = out[j];
      if (!b || b.id !== a.id || b.dur !== a.dur) continue;
      const put = Math.min(defs[a.id].stack - a.n, b.n);
      a.n += put; b.n -= put;
      if (b.n === 0) out[j] = null;
    }
  }
  return out;
}

/**
 * Pure function. The stacks in order: by name (A to Z), or by type and then name. The biggest stack of an item comes first; ties keep their order.
 *
 * @param {Array<{id: number, n: number}>} stacks - no nulls
 * @param {"name"|"type"} by
 * @param {Array<{name: string, kind: string, cat?: string}>} defs
 * @returns {Array<{id: number, n: number}>} a new array
 * @example orderStacks([{id: 1, n: 1}, {id: 2, n: 1}], "name", [null, {name: "Stone", kind: "block"}, {name: "Apple", kind: "food"}]).map(s => s.id) // [2, 1]
 * @example orderStacks([{id: 1, n: 1}, {id: 2, n: 1}], "type", [null, {name: "Apple", kind: "food"}, {name: "Axe", kind: "tool"}]).map(s => s.id) // [2, 1] (tools before food)
 */
export function orderStacks(stacks, by, defs) {
  const key = s => [by === "type" ? typeRank(defs[s.id]) : 0, defs[s.id].name];
  return stacks.map((s, i) => [s, i, key(s)]).sort(([a, i, [ra, na]], [b, j, [rb, nb]]) => ra - rb || na.localeCompare(nb) || b.n - a.n || i - j).map(([s]) => s);
}

/**
 * Pure function. Lays stacks out in slots for a grouped pack: a new type starts on a new row when the rest still fits, so the rows read as groups. When it would not
 * fit (the slots are limited), the groups run on without a gap.
 *
 * @param {Array<{id: number, n: number}>} ordered - stacks ordered by type (orderStacks "type")
 * @param {number} size - number of slots
 * @param {number} columns - slots per row
 * @param {Array<{kind: string, cat?: string}>} defs
 * @returns {Array<{id: number, n: number}|null>} `size` slots
 * @example layoutGroups([{id: 1, n: 1}, {id: 2, n: 1}], 6, 3, [null, {kind: "tool"}, {kind: "food"}]).map(s => s && s.id) // [1, null, null, 2, null, null]
 * @example layoutGroups([{id: 1, n: 1}, {id: 2, n: 1}], 2, 2, [null, {kind: "tool"}, {kind: "food"}]).map(s => s && s.id) // [1, 2] (no room for a gap)
 */
export function layoutGroups(ordered, size, columns, defs) {
  const out = Array(size).fill(null);
  let pos = 0;
  ordered.forEach((s, i) => {
    const newType = i > 0 && typeRank(defs[s.id]) !== typeRank(defs[ordered[i - 1].id]);
    const rowStart = Math.ceil(pos / columns) * columns;
    if (newType && pos % columns !== 0 && rowStart + (ordered.length - i) <= size) pos = rowStart;
    out[pos++] = s;
  });
  return out;
}

/**
 * Pure function. Organises slots: merge partial stacks, then sort or group. "merge" only merges (stacks stay where they are).
 *
 * @param {Array<{id: number, n: number, dur?: number}|null>} slots
 * @param {"merge"|"sort"|"group"} mode - merge: partial stacks only; sort: by name, packed to the front; group: by type then name, one type per row where it fits
 * @param {Array} defs - the items table
 * @param {number} columns - slots per row (for "group")
 * @returns {Array<{id: number, n: number, dur?: number}|null>} a new array of the same length
 * @example arrangeSlots([{id: 2, n: 3}, null, {id: 1, n: 1}], "sort", [null, {name: "Apple", kind: "food", stack: 64}, {name: "Zinc", kind: "material", stack: 64}], 3).map(s => s && s.id) // [1, 2, null]
 */
export function arrangeSlots(slots, mode, defs, columns) {
  const merged = mergeStacks(slots, defs);
  if (mode === "merge") return merged;
  const stacks = merged.filter(Boolean);
  if (mode === "group") return layoutGroups(orderStacks(stacks, "type", defs), slots.length, columns, defs);
  return orderStacks(stacks, "name", defs).concat(Array(slots.length - stacks.length).fill(null));
}
