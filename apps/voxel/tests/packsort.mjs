// Organising the pack (owner msg 295): merge partial stacks, sort by name, group by type (src/game/packsort.js, Inventory.arrange).
//   1. stacks merge (a tool never does), a merge moves nothing else;
//   2. sort lists the pack by name from the first slot, group starts each type on a row when it fits;
//   3. over random packs: every item is conserved, the hotbar and the selected slot stay put (except "merge"), no stack exceeds its limit, the result has the same length.
// Run: node tests/packsort.mjs     Exit code 1 on a failure.
import {items, ITEM} from "../src/game/items.js";
import {Inventory, HOTBAR_SLOTS, TOTAL_SLOTS} from "../src/game/inventory.js";
import {mergeStacks, orderStacks, layoutGroups, typeRank, typeLabel, TYPES} from "../src/game/packsort.js";

let failed = 0;
const check = (ok, label, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label, info); };
const counts = slots => { const m = new Map(); for (const s of slots) if (s) m.set(s.id, (m.get(s.id) ?? 0) + s.n); return m; };
const same = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);

/* 1. merge */
const stone = ITEM.stone, torch = ITEM.torch, pick = ITEM.wood_pickaxe, apple = ITEM.berries;
const m1 = mergeStacks([{id: stone, n: 40}, null, {id: stone, n: 40}, {id: torch, n: 3}], items);
check(m1[0].n === 64 && m1[2].n === 16 && m1[1] === null && m1[3].n === 3, "merge: 40 + 40 stone is 64 + 16, the other slots stay", JSON.stringify(m1));
const m2 = mergeStacks([{id: pick, n: 1, dur: 10}, {id: pick, n: 1, dur: 20}], items);
check(m2[0].dur === 10 && m2[1].dur === 20 && m2.every(Boolean), "merge: tools never merge");
const m3 = mergeStacks([{id: stone, n: 64}, {id: stone, n: 1}], items);
check(m3[0].n === 64 && m3[1].n === 1, "merge: a full stack takes nothing");
const orig = [{id: stone, n: 5}, {id: stone, n: 5}];
mergeStacks(orig, items);
check(orig[0].n === 5 && orig[1].n === 5, "merge: the input is not changed");

/* 2. sort and group on a real inventory */
const inv = new Inventory();
inv.slots[0] = {id: pick, n: 1, dur: 30}; inv.selected = 0;
inv.slots[3] = {id: ITEM.coal, n: 7};
const pack = [[stone, 10], [ITEM.coal, 9], [apple, 4], [stone, 60], [ITEM.copper_ingot, 3], [ITEM.stick, 2]];
pack.forEach(([id, n], i) => { inv.slots[HOTBAR_SLOTS + i * 2] = {id, n}; });
const hotbarBefore = JSON.stringify(inv.slots.slice(0, HOTBAR_SLOTS)), before = counts(inv.slots);
inv.arrange("sort");
const sorted = inv.slots.slice(HOTBAR_SLOTS), names = sorted.filter(Boolean).map(s => items[s.id].name);
check(names.every((n, i) => i === 0 || names[i - 1].localeCompare(n) <= 0), "sort: A to Z", names.join(", "));
check(sorted.findIndex(s => !s) === names.length || names.length === sorted.length, "sort: no gaps, packed to the first slot");
check(JSON.stringify(inv.slots.slice(0, HOTBAR_SLOTS)) === hotbarBefore && inv.selected === 0, "sort: the hotbar and the selected slot stay");
check(same(before, counts(inv.slots)), "sort: every item is still there");
check(counts(inv.slots.slice(HOTBAR_SLOTS)).get(stone) === 70 && sorted.filter(s => s && s.id === stone).length === 2, "sort: 10 + 60 stone merged into 64 + 6");

inv.arrange("group");
const grouped = inv.slots.slice(HOTBAR_SLOTS), rowTypes = Array.from({length: 3}, (_, r) => new Set(grouped.slice(r * 9, r * 9 + 9).filter(Boolean).map(s => typeRank(items[s.id]))));
check(rowTypes.every(t => t.size <= 1), "group: every row holds one type", rowTypes.map(t => [...t].map(typeLabel).join("/")).join(" | "));
check(rowTypes.filter(t => t.size).length >= 2, "group: this pack uses more than one row");
check(same(before, counts(inv.slots)) && JSON.stringify(inv.slots.slice(0, HOTBAR_SLOTS)) === hotbarBefore, "group: every item is still there, the hotbar stays");

const hb = new Inventory();
hb.slots[0] = {id: stone, n: 20}; hb.slots[HOTBAR_SLOTS + 4] = {id: stone, n: 30};
hb.arrange("merge");
check(hb.slots[0].n === 50 && hb.slots[HOTBAR_SLOTS + 4] === null, "merge: the hotbar stack is topped up from the pack, nothing else moves");

/* the layout rules on their own */
const defs = [null, {kind: "tool"}, {kind: "food"}, {kind: "food"}];
const lay = layoutGroups([{id: 1, n: 1}, {id: 2, n: 1}, {id: 3, n: 1}], 9, 3, defs).map(s => s && s.id);
check(lay.join() === [1, null, null, 2, 3, null, null, null, null].join(), "layout: a new type starts a row, the same type goes on", lay.join());
check(layoutGroups([{id: 1, n: 1}, {id: 2, n: 1}], 2, 1, defs).every(Boolean), "layout: no gap when the slots are needed");
check(typeRank({kind: "mystery"}) === TYPES.length && typeLabel(TYPES.length) === "Other", "an unknown kind is listed last as Other");
check(items.slice(1).filter(Boolean).every(d => typeRank(d) < TYPES.length), "every item of the game has a type");

/* 3. random packs */
let seed = 12345;
const rand = n => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % n; };
const real = items.filter(Boolean).slice(1);
let bad = 0;
for (let t = 0; t < 300; t++) {
  const r = new Inventory();
  for (let i = 0; i < TOTAL_SLOTS; i++) if (rand(3)) { const d = real[rand(real.length)]; r.slots[i] = {id: d.id, n: 1 + rand(d.stack), ...(d.dur ? {dur: 1 + rand(d.dur)} : {})}; }
  r.selected = rand(HOTBAR_SLOTS);
  const was = counts(r.slots), sel = r.selected;
  let hot = JSON.stringify(r.slots.slice(0, HOTBAR_SLOTS)); // after a merge the hotbar is the new reference
  for (const mode of ["sort", "group", "merge", "sort"]) {
    r.arrange(mode);
    const problems = [!same(was, counts(r.slots)) && "items not conserved", r.slots.length !== TOTAL_SLOTS && "length", r.selected !== sel && "selection",
      !r.slots.every(s => !s || (s.n >= 1 && s.n <= items[s.id].stack)) && "stack limit", mode !== "merge" && JSON.stringify(r.slots.slice(0, HOTBAR_SLOTS)) !== hot && "hotbar moved"].filter(Boolean);
    if (problems.length) { bad++; console.log("random pack", t, mode, "broke:", problems.join(", ")); break; }
    hot = JSON.stringify(r.slots.slice(0, HOTBAR_SLOTS));
  }
}
check(bad === 0, "300 random packs: items conserved, limits kept, hotbar and selection stay");

/* the pure function does not touch its input */
const probe = [{id: stone, n: 3}, null, {id: apple, n: 2}], copy = JSON.stringify(probe);
orderStacks(probe.filter(Boolean), "type", items);
check(JSON.stringify(probe) === copy, "orderStacks leaves its input alone");

console.log(failed ? `${failed} failed` : "packsort: ok");
process.exit(failed ? 1 : 0);
