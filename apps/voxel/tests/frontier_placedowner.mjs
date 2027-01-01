// Owned placed blocks (kernel11, main ruling, not approved by the owner; for the miner's heap, walls, fences, the headstone; switch placedOwner):
// PO1 a placed block has an owner (the placer; his household owns it too); PO2 a break by a stranger with no sale is a booked block_theft (ledger event and log), never blocked, the unit comes to his pack; a break by the owner's household is free;
// PO3 block_sale: the buyer pays coin from his open purse to the owner, the block becomes his and his break is free; PO4 tab_sale with deal block_sale books a tab and moves the block; PO5 block_unbooked names an item the sim cannot book; PO6 switch off: no owner, a break is free.
// Run: node tests/frontier_placedowner.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {ownsBlock} from "../src/game/frontier/v9/placed.js";

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const BUYER_COIN = 5;

/** A real v9 world (packs, stallSync, tabs, placedOwner on, strict ledger): a (placer) married to b, c a stranger with BUYER_COIN coin. a carries 4 stone. */
function scene(on = 1) {
  Object.assign(ID.v9, {packs: 1, stallSync: 1, tabs: 1, placedOwner: on}); ID.v9.ledger.on = 0;
  const sim = iterations.v9.create("t-placedowner"), w = sim.world, town = w.living.find(p => p.alive && p.town >= 0).town, [a, b, c] = w.living.filter(p => p.alive && p.town === town && p.job >= 0);
  for (const n of [a, b, c]) { n.spouse = -1; n.kids = []; n.mother = n.father = -1; n.iou = []; n.coin = 0; n.hold.fill(0); }
  a.spouse = b.id; b.spouse = a.id; c.coin = BUYER_COIN;
  (w.packs ??= {})[a.id] = {[G.stone]: 4 * Q};
  startLedger(w, {strict: true, keepEvents: true});
  const cmd = x => sim.command({town, ...x}), at = i => [i, 0, 0];
  cmd({kind: "block_place", person: a.id, at: at(1), good: "stone"}); cmd({kind: "block_place", person: a.id, at: at(2), good: "stone"});
  return {sim, w, a, b, c, cmd, at, town};
}
const eventsOf = (w, kind) => ledgerOf(w).events.filter(e => e.kind === kind);
const clean = w => { assert.equal(endOfDay(w).length, 0); assert.equal(ledgerOf(w).violations.count, 0); };

await test("PO1: the placer owns the block, his household too, a stranger does not", () => {
  const m = scene(), rec = m.w.placed["1,0,0"];
  assert.equal(rec.owner, m.a.id); assert.ok(ownsBlock(m.w, m.b.id, rec)); assert.ok(!ownsBlock(m.w, m.c.id, rec));
});

await test("PO2: a stranger breaks it with no sale: booked block_theft, never blocked; the household breaks free", () => {
  const m = scene();
  assert.deepEqual(m.cmd({kind: "block_break", person: m.b.id, at: m.at(1)}), {good: "stone"});
  assert.equal(eventsOf(m.w, "block_theft").length, 0, "the household's break is free");
  assert.deepEqual(m.cmd({kind: "block_break", person: m.c.id, at: m.at(2)}), {good: "stone", theft: true});
  assert.equal(eventsOf(m.w, "block_theft").length, 1, "one block_theft event"); assert.equal(m.w.packs[m.c.id][G.stone], Q, "the unit is in his pack");
  assert.ok(m.w.events.some(e => e.kind === "block_theft"), "and a log row"); assert.equal(m.w.placed, undefined); clean(m.w);
});

await test("PO3: block_sale: the buyer pays from his purse, the block is his, his break is free", () => {
  const m = scene();
  m.cmd({kind: "shop_open", person: m.c.id});
  assert.deepEqual(m.cmd({kind: "block_sale", owner: m.a.id, buyer: m.c.id, at: m.at(1), coin: 2}), {at: m.at(1), coin: 2});
  assert.equal(m.a.coin, 2, "the owner was paid"); assert.equal(m.w.placed["1,0,0"].owner, m.c.id);
  m.cmd({kind: "block_break", person: m.c.id, at: m.at(1)}); assert.equal(eventsOf(m.w, "block_theft").length, 0, "his own block: free");
  m.cmd({kind: "shop_close", person: m.c.id, coin: BUYER_COIN - 2});
  assert.equal(m.c.coin, BUYER_COIN - 2); clean(m.w);
  assert.throws(() => m.cmd({kind: "block_sale", owner: m.c.id, buyer: m.a.id, at: m.at(2), coin: 0}), /does not own/);
});

await test("PO4: tab_sale with deal block_sale: the block moves, the buyer owes the owner", () => {
  const m = scene();
  const r = m.cmd({kind: "tab_sale", deal: {kind: "block_sale", town: m.town, owner: m.a.id, buyer: m.c.id, at: m.at(1), coin: 0}, centi: 250});
  assert.equal(r.balance, 250); assert.equal(m.w.placed["1,0,0"].owner, m.c.id); clean(m.w);
});

await test("PO5: block_unbooked names the item; with the switch off it throws", () => {
  const m = scene();
  assert.deepEqual(m.cmd({kind: "block_unbooked", person: m.a.id, at: m.at(5), item: "dirt"}), {item: "dirt"});
  assert.ok(m.w.events.some(e => e.kind === "block_unbooked" && /dirt/.test(e.text)));
  ID.v9.placedOwner = 0; assert.throws(() => m.cmd({kind: "block_unbooked", person: m.a.id, at: m.at(5), item: "dirt"}), /placedOwner is off/);
});

await test("PO6: switch off: no owner and a break by a stranger is free", () => {
  const m = scene(0);
  assert.equal(m.w.placed["1,0,0"].owner, undefined);
  assert.deepEqual(m.cmd({kind: "block_break", person: m.c.id, at: m.at(1)}), {good: "stone"}); assert.equal(eventsOf(m.w, "block_theft").length, 0);
});

ID.v9.placedOwner = 0;
console.log(passed + " ok");
process.exit(0);
