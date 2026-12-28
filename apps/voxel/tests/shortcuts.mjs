// Contextual shortcuts (node): the resolver (every context x key, priority), the real Input reading R as Sprint, and Take all (stops when the pack is full).
// Run (from apps/voxel): node tests/shortcuts.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {CONTEXTUAL, resolveShortcut, takeAllFrom} from "../src/game/shortcuts.js";
import {ACTIONS, defaultBindings} from "../src/game/input.js";
import {Inventory} from "../src/game/inventory.js";
import {ITEM} from "../src/game/items.js";

let count = 0;
const test = (name, fn) => { fn(); count++; console.log("ok  ", name); };

// every context combination for the one contextual key
const CASES = [
  [{}, null], [{gun: true}, "reload"], [{container: true}, "takeAll"], [{container: true, gun: true}, "takeAll"], [{gun: false, container: false}, null],
];
for (const [ctx, want] of CASES) test(`sprint with ${JSON.stringify(ctx)} -> ${want}`, () => assert.equal(resolveShortcut("sprint", ctx), want));
test("keys without a rule keep their plain action in every context", () => {
  for (const a of ACTIONS) if (!(a.id in CONTEXTUAL)) for (const ctx of [{}, {gun: true}, {container: true}, {container: true, gun: true}]) assert.equal(resolveShortcut(a.id, ctx), null, a.id);
});
test("every rule names an action that exists", () => { for (const id of Object.keys(CONTEXTUAL)) assert.ok(ACTIONS.some(a => a.id === id), id); });
test("R is the default Sprint key (the owner's key)", () => assert.equal(defaultBindings().sprint, "KeyR"));
test("Reload keeps its own key X", () => assert.equal(defaultBindings().reload, "KeyX"));

test("Take all moves every stack into the pack", () => {
  const inv = new Inventory(), slots = [{id: ITEM.torch ?? 1, n: 3}, null, {id: 2, n: 5}];
  assert.deepEqual(takeAllFrom(slots, inv), {moved: 2, full: false});
  assert.ok(slots.every(s => !s)); assert.equal(inv.slots.filter(s => s?.id === 2).reduce((n, s) => n + s.n, 0), 5);
});
test("Take all with the pack full stops and says so (full: true, stacks stay)", () => {
  const inv = new Inventory(), slots = [{id: 2, n: 5}, {id: 3, n: 1}];
  for (let i = 0; i < inv.slots.length; i++) inv.slots[i] = {id: 9, n: 1};
  assert.deepEqual(takeAllFrom(slots, inv), {moved: 0, full: true});
  assert.equal(slots[0].n, 5); assert.equal(slots[1].n, 1);
});
test("Take all stops at the first stack that does not fit, keeping the rest in the chest", () => {
  const inv = new Inventory(), slots = [{id: 2, n: 1}, {id: 3, n: 1}, {id: 4, n: 1}];
  for (let i = 1; i < inv.slots.length; i++) inv.slots[i] = {id: 9, n: 1}; // one free slot
  assert.deepEqual(takeAllFrom(slots, inv), {moved: 1, full: true});
  assert.equal(slots[0], null); assert.equal(slots[1].n, 1); assert.equal(slots[2].n, 1);
});
test("Take all on an empty chest moves nothing", () => assert.deepEqual(takeAllFrom([null, null], new Inventory()), {moved: 0, full: false}));
console.log(`${count} checks passed`);
