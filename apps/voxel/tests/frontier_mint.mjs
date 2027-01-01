// near_mint (frontier/v9/nearitems.js, kernel9; acts12's strike inputs, invented, not approved by the owner): a near body strikes coins from real inputs; the coin enters the purse from the ledger source "mint".
// MT1 a copper strike: 1 copper_ingot (near item) -> 10 copper coin = 10 copper, source mint, audit clean, money constant, MT2 silver (4 coins = 400 copper) with the near coal, MT3 a sim good input leaves the pack at the sink made_into (detail "coin"),
// MT4 bad calls throw and consume nothing (input missing, unknown metal, no coin, switch off, dead person).
// Run: node tests/frontier_mint.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {copperOfStrike, nearHeld, auditNear} from "../src/game/frontier/v9/nearitems.js";

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

/** A real v9 world (packs on, ledger strict) with one living person with a job. */
function scene(seed) {
  ID.v9.ledger.on = 0; ID.v9.packs = 1;
  const sim = iterations.v9.create(seed), w = sim.world, [n] = w.living.filter(p => p.alive && p.town >= 0 && p.job >= 0);
  startLedger(w, {strict: true, keepEvents: true});
  return {sim, w, n};
}
const up = (m, item, qty) => m.sim.command({kind: "near_up", person: m.n.id, item, qty});

await test("copperOfStrike: coins to copper (pure)", () => {
  assert.equal(copperOfStrike({silver: 4}), 400); assert.equal(copperOfStrike({copper: 10, gold: 2}), 20010);
  assert.throws(() => copperOfStrike({}), /not empty/); assert.throws(() => copperOfStrike({tin: 1}), /copper\|silver\|gold/); assert.throws(() => copperOfStrike({copper: 0}), /whole number/);
});

await test("MT1: 1 copper ingot is struck into 10 copper coin: the coin comes from the source mint, the ingot leaves the register, audit clean, money constant", () => {
  const m = scene("t-mint1"), {n, w} = m, coin0 = n.coin, money0 = moneyOf(w);
  up(m, "copper_ingot", 1);
  const r = m.sim.command({kind: "near_mint", person: n.id, inputs: [["copper_ingot", 1]], goods: [], near: [["copper_ingot", 1]], coin: {copper: 10}});
  assert.equal(r.coin, coin0 + 10); assert.equal(n.coin, coin0 + 10); assert.equal(nearHeld(w, n.id, "copper_ingot"), 0);
  const led = ledgerOf(w); assert.deepEqual(led.byKind.get("near_mint"), {n: 1, sum: 10});
  assert.ok(led.events.some(e => e.kind === "near_mint" && e.from === "src:mint:copper/src:mint:copper" && e.to === "p" + n.id + "/p" + n.id), "the event names the source mint");
  assert.equal(moneyOf(w), money0, "money is constant: the minted coin is matched by w.minted");
  assert.equal(endOfDay(w).length, 0); assert.equal(led.violations.count, 0); assert.equal(auditNear(w).length, 0);
  assert.ok(w.events.some(e => e.kind === "near_mint"), "a log row");
});

await test("MT2: silver: 1 silver lump + 1 coal -> 4 silver coin = 400 copper; one command may strike two metals", () => {
  const m = scene("t-mint2"), {n, w} = m, coin0 = n.coin;
  up(m, "silver_lump", 1); up(m, "coal", 1);
  m.sim.command({kind: "near_mint", person: n.id, inputs: [["silver_lump", 1], ["coal", 1]], goods: [], near: [["silver_lump", 1], ["coal", 1]], coin: {silver: 4}});
  assert.equal(n.coin, coin0 + 400); assert.equal(ledgerOf(w).byKind.get("near_mint").sum, 400);
  up(m, "gold_nugget", 1); up(m, "coal", 1);
  m.sim.command({kind: "near_mint", person: n.id, inputs: [["gold_nugget", 1], ["coal", 1]], goods: [], near: [["gold_nugget", 1], ["coal", 1]], coin: {gold: 2}});
  assert.equal(n.coin, coin0 + 400 + 20000); assert.equal(endOfDay(w).length, 0);
});

await test("MT3: a sim good input leaves the pack at the sink made_into (detail coin), one ledger move", () => {
  const m = scene("t-mint3"), {n, w} = m, coin0 = n.coin;
  m.sim.command({kind: "founding_grant", person: n.id, good: "wood", qty: 1}); m.sim.command({kind: "pack_up", person: n.id, good: "wood", qty: 1, from: "store"});
  m.sim.command({kind: "near_mint", person: n.id, inputs: [["oak_log", 1]], goods: [["wood", 1]], near: [], coin: {copper: 1}});
  assert.equal(w.packs?.[n.id]?.[G.wood] ?? 0, 0); assert.equal(n.coin, coin0 + 1);
  assert.ok(ledgerOf(w).events.some(e => e.kind === "pack_make" && e.to === "snk:made_into:coin/snk:made_into:coin"), "the wood went to the sink made_into, detail coin");
  assert.equal(endOfDay(w).length, 0);
});

await test("MT4: bad calls throw and consume nothing", () => {
  const m = scene("t-mint4"), {n, w} = m, coin0 = n.coin;
  up(m, "copper_ingot", 1);
  const mint = over => m.sim.command({kind: "near_mint", person: n.id, inputs: [["copper_ingot", 1]], goods: [], near: [["copper_ingot", 1]], coin: {copper: 10}, ...over});
  assert.throws(() => mint({near: [["copper_ingot", 2]]}), /register holds less/);
  assert.throws(() => mint({coin: {tin: 3}}), /copper\|silver\|gold/); assert.throws(() => mint({coin: undefined}), /not empty/); assert.throws(() => mint({inputs: []}), /inputs is the recipe/);
  assert.throws(() => mint({person: 99999}), /not alive/);
  assert.equal(n.coin, coin0); assert.equal(nearHeld(w, n.id, "copper_ingot"), 1, "nothing was consumed"); assert.equal(w.minted, undefined);
  ID.v9.packs = 0; assert.throws(() => mint({}), /switch packs is off/); ID.v9.packs = 1;
});
console.log(passed + " ok");
process.exit(0);
