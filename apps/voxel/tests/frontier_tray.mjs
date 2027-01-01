// The sim half of the kiln tray books (kernel19, for need8's baking build; not approved by the owner): v9/nearitems.js near_stash, near_fetch, tray_bake, tray_burn, against the REAL v9 sim with the ledger strict.
// T1 dough in the pack goes into a tray and comes back (book unchanged), T2 bake in place: the loader's dough becomes the loader's bread in his store, the holder does not change, T3 a renter's dough is his own: the baker cannot bake or fetch it,
// T4 burn: dough and bread both become burnt_loaf lots of the same holder, the bread leaves at the named sink lost:burnt_loaf, T5 audit and ledger stay clean, death of a loader drops his tray lots with the rest.
// Run: node tests/frontier_tray.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {auditNear, nearHeld} from "../src/game/frontier/v9/nearitems.js";
import {kill, estateHeirs} from "../src/game/frontier/v9/sim.js";
import {ageOf} from "../src/game/frontier/v9/world.js";
import "../src/game/summon/register.js"; // registers the item burnt_loaf (kilns/blockdefs.js registerKilnItems), which NEAR_KEYS names
import {ITEM} from "../src/game/items.js";
import {Inventory} from "../src/game/inventory.js";
import {withPlace} from "../src/game/actor/carry.js";
import {PackDesk} from "../src/game/frontier/world/packdesk.js";

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const CELL = "4,40,9", OTHER_CELL = "8,40,9", DOUGH = 3;

/** A real v9 world (packs on, ledger strict) with two people of town 0: a baker and a renter (both hold dough in their packs, put there as a drop picked up: the dough craft is the desk's, not this test's). */
function scene(seed) {
  ID.v9.ledger.on = 0; ID.v9.packs = 1; ID.v9.estateChest = 1;
  const sim = iterations.v9.create(seed), w = sim.world, [baker, renter] = w.living.filter(p => p.town === 0 && p.alive && p.job >= 0);
  startLedger(w, {strict: true, keepEvents: true});
  for (const p of [baker, renter]) sim.command({kind: "near_up", person: p.id, item: "dough", qty: DOUGH});
  return {sim, w, baker, renter};
}
const breadOf = (w, p) => p.hold[G.bread] / Q;
const clean = w => { assert.deepEqual(auditNear(w), []); assert.equal(ledgerOf(w).mismatches.count, 0); assert.equal(endOfDay(w).length, 0); };

await test("T1: dough goes into the tray and comes back; the book does not change", () => {
  const {sim, w, baker} = scene("t-tray1"), book = JSON.stringify(w.nearBook);
  assert.equal(sim.command({kind: "near_stash", person: baker.id, item: "dough", qty: 2, cell: CELL}).units, 2);
  assert.equal(nearHeld(w, baker.id, "dough"), 1, "one dough is left in the pack");
  assert.equal(nearHeld(w, baker.id, "dough", CELL), 2, "two lie in the tray");
  assert.equal(JSON.stringify(w.nearBook), book, "a stash moves a lot between two places and changes no book line");
  assert.equal(sim.command({kind: "near_fetch", person: baker.id, item: "dough", qty: 1, cell: CELL}).units, 2);
  assert.equal(nearHeld(w, baker.id, "dough", CELL), 1);
  assert.throws(() => sim.command({kind: "near_fetch", person: baker.id, item: "dough", qty: 2, cell: CELL}), /holds less of dough in the tray/);
  assert.throws(() => sim.command({kind: "near_stash", person: baker.id, item: "dough", qty: 9, cell: CELL}), /holds less of dough/);
  assert.throws(() => sim.command({kind: "near_stash", person: baker.id, item: "dough", qty: 1, cell: "tray"}), /cell is the tray's cell key/);
  clean(w);
});

await test("T2: bake in place: dough is bread of the same holder, the pack is untouched", () => {
  const {sim, w, baker} = scene("t-tray2"), bread0 = breadOf(w, baker);
  sim.command({kind: "near_stash", person: baker.id, item: "dough", qty: DOUGH, cell: CELL});
  assert.equal(sim.command({kind: "tray_bake", person: baker.id, qty: 2, cell: CELL}).units, bread0 + 2);
  assert.equal(nearHeld(w, baker.id, "dough", CELL), 1, "one dough is still raw");
  assert.equal(breadOf(w, baker), bread0 + 2, "the loaves are in the baker's own store (the share of the tray)");
  assert.equal(w.packs?.[baker.id]?.[G.bread] ?? 0, 0, "the pack holds none: they were never taken out");
  const made = ledgerOf(w).events.filter(e => e.kind === "made" && /near/.test(e.from));
  assert.ok(made.some(e => e.to === `p${baker.id}/p${baker.id}`), "booked as made into the baker's own store: " + JSON.stringify(made));
  assert.throws(() => sim.command({kind: "tray_bake", person: baker.id, qty: 2, cell: CELL}), /holds less of dough in the tray/);
  assert.throws(() => sim.command({kind: "tray_bake", person: baker.id, qty: 1, cell: OTHER_CELL}), /holds less of dough in the tray/);
  clean(w);
});

await test("T3: a renter's dough is the renter's: the baker bakes, burns and fetches only his own", () => {
  const {sim, w, baker, renter} = scene("t-tray3"), bread0 = breadOf(w, baker), renterBread0 = breadOf(w, renter);
  for (const p of [baker, renter]) sim.command({kind: "near_stash", person: p.id, item: "dough", qty: DOUGH, cell: CELL});
  sim.command({kind: "tray_bake", person: renter.id, qty: DOUGH, cell: CELL});
  assert.equal(breadOf(w, renter), renterBread0 + DOUGH, "the renter's loaves are the renter's");
  assert.equal(breadOf(w, baker), bread0, "the baker's store did not change");
  assert.equal(nearHeld(w, baker.id, "dough", CELL), DOUGH, "the baker's dough still lies raw");
  assert.throws(() => sim.command({kind: "tray_bake", person: renter.id, qty: 1, cell: CELL}), /holds less of dough in the tray/);
  clean(w);
});

await test("T4: a burnt batch is named: dough and bread become burnt_loaf of the same holder", () => {
  const {sim, w, baker} = scene("t-tray4");
  sim.command({kind: "near_stash", person: baker.id, item: "dough", qty: DOUGH, cell: CELL});
  sim.command({kind: "tray_bake", person: baker.id, qty: 2, cell: CELL});
  const bread1 = breadOf(w, baker);
  assert.equal(sim.command({kind: "tray_burn", person: baker.id, item: "dough", qty: 1, cell: CELL}).units, 1);
  assert.equal(sim.command({kind: "tray_burn", person: baker.id, item: "bread", qty: 2, cell: CELL}).units, 3);
  assert.equal(breadOf(w, baker), bread1 - 2, "burnt bread left the store");
  assert.equal(nearHeld(w, baker.id, "dough", CELL), 0);
  assert.equal(nearHeld(w, baker.id, "burnt_loaf", CELL), 3, "the burnt loaves lie in the tray, the baker's");
  const lost = ledgerOf(w).events.filter(e => e.kind === "tray_burn");
  assert.equal(lost.length, 1); assert.match(lost[0].to, /snk:lost:burnt_loaf|lost/, "the loss has its name: " + JSON.stringify(lost));
  assert.throws(() => sim.command({kind: "tray_burn", person: baker.id, item: "bread", qty: 999, cell: CELL}), /holds less bread/);
  assert.throws(() => sim.command({kind: "tray_burn", person: baker.id, item: "flour", qty: 1, cell: CELL}), /item is dough or bread/);
  assert.equal(sim.command({kind: "near_fetch", person: baker.id, item: "burnt_loaf", qty: 3, cell: CELL}).units, 3, "he can fetch the burnt loaves");
  clean(w);
});

/** Command. Makes the baker a person with no kin but the given heirs, so the estate rule is the one the test names. */
const kinOnly = (baker, heirs) => { Object.assign(baker, {spouse: -1, mother: heirs[0]?.id ?? -1, father: -1, kids: heirs.map(p => p.id), iou: []}); }; // the scene's baker is 17: a minor's heirs are his parents (estateHeirs); an adult's are his spouse and kids: both are set

await test("D1: a loader who dies: his tray lots (dough, burnt loaves) pass to his heir in the same tray, never to the ground", () => {
  const {sim, w, baker, renter} = scene("t-tray5");
  kinOnly(baker, [renter]);
  assert.deepEqual(estateHeirs(w, baker).map(p => p.id), [renter.id], `the renter is the baker's heir (adult, same town): fix.estate ${ID.fix.estate}, kids ${baker.kids}, renter alive ${renter.alive} town ${renter.town}/${baker.town} age ${ageOf(w, renter)}/${ageOf(w, baker)}`);
  sim.command({kind: "near_stash", person: baker.id, item: "dough", qty: 2, cell: CELL}); // 1 dough stays in his pack: it lies at the body as before
  sim.command({kind: "tray_burn", person: baker.id, item: "dough", qty: 1, cell: CELL});
  kill(w, baker, "test");
  assert.equal(w.nearItems?.[baker.id], undefined, "no lot of the dead is left in the register");
  assert.equal(nearHeld(w, renter.id, "dough", CELL), 1, JSON.stringify(w.events.filter(e => /tray/.test(e.kind))) + " the heir holds the dead's dough in that tray"); assert.equal(nearHeld(w, renter.id, "burnt_loaf", CELL), 1);
  assert.equal(nearHeld(w, renter.id, "dough"), DOUGH, "his own pack dough is untouched, the dead's pack dough was dropped as before");
  assert.ok(w.events.some(e => e.kind === "tray_estate"), "named in the log");
  assert.deepEqual(auditNear(w), []);
});

await test("D2: no heir, switch estateChain on: the chain's finder takes the tray lots; chain off: they are LOST, named, the book balances", () => {
  for (const chain of [1, 0]) {
    const was = ID.v9.estateChain; ID.v9.estateChain = chain;
    try {
      const {sim, w, baker} = scene("t-tray6" + chain);
      kinOnly(baker, []); sim.command({kind: "near_stash", person: baker.id, item: "dough", qty: 2, cell: CELL});
      kill(w, baker, "test");
      assert.equal(w.nearItems?.[baker.id], undefined);
      const row = w.events.find(e => e.kind === "tray_estate" || e.kind === "tray_lost");
      assert.equal(row.kind, chain ? "tray_estate" : "tray_lost", JSON.stringify(row));
      const held = Object.entries(w.nearItems ?? {}).reduce((s, [, lots]) => s + lots.filter(l => l.at === CELL).reduce((a, l) => a + l.qty, 0), 0);
      assert.equal(held, chain ? 2 : 0, "the lots lie with the finder, or are gone");
      assert.deepEqual(auditNear(w), []);
    } finally { ID.v9.estateChain = was; }
  }
});

await test("T6: the pack desk over a registered tray: dough in, bake, burn, burnt out; a bread share; a stranger cannot take the baker's dough", async () => {
  const {sim, w, baker, renter} = scene("t-tray6"), desk = new PackDesk({sim, packsOn: true}), cell = {x: 4, y: 40, z: 9}, key = "4,40,9", body = {x: 1, y: 0, z: 1};
  const bodies = [baker, renter].map(p => ({p, actor: {inv: new Inventory(), body}}));
  bodies.forEach(({p, actor}) => desk.watch(actor, p.id));
  // the desk is told by pack changes only: the scene's register dough is cleared and the packs are filled through the tap
  for (const {p, actor} of bodies) { sim.command({kind: "near_down", person: p.id, item: "dough", qty: DOUGH, to: "used"}); withPlace([actor.inv], "work", () => actor.inv.add(ITEM.dough, DOUGH)); }
  await desk.settle();
  desk.registerSharedCrate(cell);
  const [bk, rn] = bodies;
  withPlace([bk.actor.inv], {shared: key}, () => bk.actor.inv.remove("dough", 2)); await desk.settle();
  assert.equal(nearHeld(w, baker.id, "dough", key), 2); assert.equal(nearHeld(w, baker.id, "dough"), DOUGH - 2);
  desk.trayBake(cell, baker.id, 2); await desk.settle();
  assert.equal(desk.shareOf(cell, baker.id, "bread"), 2, "the loaves are the baker's share of the tray");
  desk.trayBurn(cell, baker.id, "bread", 1); await desk.settle();
  assert.equal(desk.shareOf(cell, baker.id, "bread"), 1); assert.equal(nearHeld(w, baker.id, "burnt_loaf", key), 1);
  assert.throws(() => desk.trayBurn(cell, baker.id, "bread", 5), /burns 5 bread but his share/);
  assert.throws(() => desk.trayBake({x: 0, y: 0, z: 0}, baker.id, 1), /no registered shared crate/);
  withPlace([bk.actor.inv], {shared: key}, () => bk.actor.inv.add(ITEM.burnt_loaf, 1)); await desk.settle();
  assert.equal(nearHeld(w, baker.id, "burnt_loaf"), 1, "the burnt loaf is in his pack again"); assert.equal(nearHeld(w, baker.id, "burnt_loaf", key), 0);
  assert.throws(() => withPlace([rn.actor.inv], {shared: key}, () => rn.actor.inv.add(ITEM.dough, 1)), /holds less of dough in the tray/); // a renter takes dough that is not his: the sim refuses, loudly
});

console.log(passed + " ok");
