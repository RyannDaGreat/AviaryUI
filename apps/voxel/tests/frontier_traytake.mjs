// A near item in a shared crate or tray is the lot of whoever put it there (kernel25; the coal tray throw "near_fetch coal tray 57,41,387: the register holds less", need14 rigs, towns 0, 2 and 9). Several bodies share one crate (a woodcutter's lot chest, a kiln tray): one burns coal and stashes it,
// another planned a take of the crate's coal (Actor.countAt counted it all: takeAllowance limited only the sim GOODS of a shared HOUSE crate) and the sim's register, which keeps the lots per holder, refused the fetch. Now takeAllowance gives a body only the near lots he put in himself (PackDesk.nearShares).
// T1 each holder may take exactly his own coal, a stranger none; T2 the take the allowance permits goes through the sim and leaves the other's lots; T3 a tray bake and burn move the dough and burnt loaves in the books of the desk too.
// Run: node tests/frontier_traytake.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {startLedger} from "../src/game/frontier/v9/ledger.js";
import {nearHeld, auditNear} from "../src/game/frontier/v9/nearitems.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import "../src/game/summon/register.js"; // registers the item burnt_loaf, which NEAR_KEYS names
import {ITEM} from "../src/game/items.js";
import {Inventory} from "../src/game/inventory.js";
import {withPlace} from "../src/game/actor/carry.js";
import {PackDesk} from "../src/game/frontier/world/packdesk.js";

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const cell = {x: 57, y: 41, z: 387}, KEY = "57,41,387", body = {x: 1, y: 0, z: 1};

/** A real v9 world (packs on, ledger strict) and a desk over it with three people of town 0 who each hold `coal` coal in their packs (a drop picked up), and a registered shared crate at `cell`. */
async function scene(seed, coal) {
  ID.v9.ledger.on = 0; ID.v9.packs = 1;
  const sim = iterations.v9.create(seed), w = sim.world, people = w.living.filter(p => p.town === 0 && p.alive && p.job >= 0).slice(0, 3);
  startLedger(w, {strict: true, keepEvents: true});
  const desk = new PackDesk({sim, packsOn: true}), actors = people.map(p => ({p, actor: {inv: new Inventory(), body}}));
  actors.forEach(({p, actor}) => { desk.watch(actor, p.id); withPlace([actor.inv], "work", () => actor.inv.add(ITEM.coal, coal)); });
  await desk.settle();
  desk.registerSharedCrate(cell);
  return {sim, w, desk, actors};
}
const stash = async (desk, {p, actor}, item, n) => { withPlace([actor.inv], {shared: KEY}, () => actor.inv.remove(item, n)); await desk.settle(); };

await test("T1: coal in the crate: each holder may take his own, a stranger none (old code: all three may take all)", async () => {
  const {desk, actors} = await scene("t-take1", 4), [a, b, c] = actors, crate = new Inventory();
  await stash(desk, a, "coal", 3); await stash(desk, b, "coal", 1);
  crate.add(ITEM.coal, 4); // what lies in the real crate: the 3 and the 1
  assert.equal(desk.takeAllowance(cell, a.p.id, "coal", crate.slots), 3, "a may take his 3");
  assert.equal(desk.takeAllowance(cell, b.p.id, "coal", crate.slots), 1, "b may take his 1");
  assert.equal(desk.takeAllowance(cell, c.p.id, "coal", crate.slots), 0, "c put none in");
  assert.equal(desk.takeAllowance(cell, c.p.id, "#log", crate.slots), 0, "a spec that matches no item of the crate: nothing");
});

await test("T2: the take the allowance permits goes through the sim; the other's lots stay", async () => {
  const {w, desk, actors} = await scene("t-take2", 4), [a, b] = actors;
  await stash(desk, a, "coal", 3); await stash(desk, b, "coal", 1);
  withPlace([b.actor.inv], {shared: KEY}, () => b.actor.inv.add(ITEM.coal, 1)); await desk.settle();
  assert.equal(nearHeld(w, b.p.id, "coal"), 4, "b has his 4 again");
  assert.equal(nearHeld(w, a.p.id, "coal", KEY), 3, "a's 3 still lie in the crate");
  assert.equal(desk.takeAllowance(cell, b.p.id, "coal", new Inventory().slots), 0);
  assert.throws(() => withPlace([b.actor.inv], {shared: KEY}, () => b.actor.inv.add(ITEM.coal, 1)), /holds less of coal in the tray/, "a body that goes past the allowance is refused, loudly, by the sim");
});

await test("T3: bake and burn change the desk's lots as they change the sim's", async () => {
  const {w, desk, actors} = await scene("t-take3", 0), [a] = actors;
  withPlace([a.actor.inv], "work", () => a.actor.inv.add(ITEM.dough, 3)); await desk.settle();
  await stash(desk, a, "dough", 3);
  desk.trayBurn(cell, a.p.id, "dough", 1); await desk.settle();
  assert.equal(desk.nearShareOf(KEY, a.p.id).get("dough"), 2); assert.equal(desk.nearShareOf(KEY, a.p.id).get("burnt_loaf"), 1);
  desk.trayBake(cell, a.p.id, 2); await desk.settle();
  assert.equal(desk.nearShareOf(KEY, a.p.id).get("dough"), 0);
  assert.equal(nearHeld(w, a.p.id, "burnt_loaf", KEY), 1);
  const crate = new Inventory(); crate.add(ITEM.burnt_loaf, 1);
  assert.equal(desk.takeAllowance(cell, a.p.id, "burnt_loaf", crate.slots), 1, "he may take his burnt loaf");
});

/** Command. Makes `p` a person whose only heir is `heir` (the estate rule of frontier_tray.mjs D1: a minor's heirs are his parents, an adult's his spouse and kids; both are set). */
const kinOnly = (p, heir) => { Object.assign(p, {spouse: -1, mother: heir.id, father: -1, kids: [heir.id], iou: []}); };

await test("T4: a body who dies: his lots in the crate pass to his heir, the heir may take them by body (old code: the allowance stays 0)", async () => {
  const {sim, w, desk, actors} = await scene("t-take4", 4), [a, b, c] = actors, crate = new Inventory();
  kinOnly(a.p, b.p);
  await stash(desk, a, "coal", 3); await stash(desk, b, "coal", 1);
  crate.add(ITEM.coal, 4);
  kill(w, a.p, "test");
  assert.equal(nearHeld(w, b.p.id, "coal", KEY), 4, "the sim passed the dead's tray lots to the heir");
  await desk.passCrates(0); // the desk asks the sim who is dead and learns where the lots went
  assert.equal(desk.takeAllowance(cell, b.p.id, "coal", crate.slots), 4, "the heir may take his 1 and the 3 he inherited");
  assert.equal(desk.takeAllowance(cell, c.p.id, "coal", crate.slots), 0, "a stranger none");
  withPlace([b.actor.inv], {shared: KEY}, () => b.actor.inv.add(ITEM.coal, 4)); await desk.settle(); // the body's take, booked by the sim's strict register
  assert.equal(nearHeld(w, b.p.id, "coal", KEY), 0);
  assert.equal(nearHeld(w, b.p.id, "coal"), 7, "the 3 left in his pack and the 4 taken");
  assert.deepEqual(auditNear(w), []);
});

await test("T5: a dead body with no heir and no finder: his lots are lost, nobody may take them; the desk and the books agree", async () => {
  const {sim, w, desk, actors} = await scene("t-take5", 4), [a, b] = actors, crate = new Inventory();
  const was = ID.v9.estateChain; ID.v9.estateChain = 0;
  try {
    kinOnly(a.p, b.p); a.p.mother = -1; a.p.kids = [];
    await stash(desk, a, "coal", 3); crate.add(ITEM.coal, 3);
    kill(w, a.p, "test");
    await desk.passCrates(0);
    assert.equal(desk.takeAllowance(cell, b.p.id, "coal", crate.slots), 0, "lost lots are nobody's");
    assert.equal(desk.nearShares.get(KEY).has(a.p.id), false);
  } finally { ID.v9.estateChain = was; }
});

console.log(passed + " ok");
