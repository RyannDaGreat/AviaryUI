// Bar PR1 (need19, not approved by the owner). A LOOK (unfed.js offersFor: "is there a seller I could buy food from?") must make no errand.
// WHY: the look made a probe errand per food good (shop.errand + cancelErrand), and shop.errand() clears the person's once-a-day `tried` gate ("a new errand is a new need"): every look re-armed a trip that had ended today = a repeat loop.
// PR1a the door answer is the same through the old path (a real errand, then taken away) and the new path (a plain probe object), on 3 fixtures.
// PR1b a look does not clear the `tried` gate, makes no errand (shop.errand is never called), and does not throw when the person is already on an errand (the old probe threw: "already on an errand").
// Setup (said so): a real near town; fixture sellers are real entries of the same town given a body, an "awake" card and goods listed (person.forSale / lists); the real shop desk, the real unfed desk.
// Run: node tests/frontier_probe.mjs
import assert from "node:assert/strict";
import {makeNearTown} from "../src/game/frontier/match/neartown.js";
import {SPRINT_BLOCKED} from "../src/game/frontier/world/day/hunger.js";
import {FOOD_GOODS, signature, tabKey} from "../src/game/frontier/world/day/unfed.js";
import {sameHousehold} from "../src/game/frontier/world/stallbuy.js";

const SEED = "frontier-6", TOWN = 2, SELLERS = 3, FAR = 40 /* blocks: a seller far from the shopper */, NEAR = 5;
const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt} = head, shop = rt.shop;
const shopper = [...rt.avatars.entries.values()].find(e => e.person.age >= 18 && e.town.id === TOWN);
assert.ok(shopper, "an adult");
const id = shopper.person.id, at = shopper.mob?.body ?? {x: 0, y: 0, z: 0};
shopper.bar = {hunger: SPRINT_BLOCKED, saturation: 0};
const others = [...rt.avatars.entries.values()].filter(e => e !== shopper && e.town.id === TOWN && !sameHousehold(e.person, shopper.person) && e.places?.homeLot !== shopper.places?.homeLot).slice(0, SELLERS);
assert.equal(others.length, SELLERS, "three sellers from other households");
const saved = others.map(s => ({s, mob: s.mob, forSale: s.person.forSale, lists: s.person.lists}));
/** Command (mutates the fixture sellers). Gives each seller a body at a distance, an awake card and a list of goods: [{good, units, dist}] or null for no goods. */
const dress = specs => others.forEach((s, i) => {
  const spec = specs[i];
  s.mob = {doing: "walks the road", body: {x: at.x + (spec?.dist ?? NEAR), y: at.y, z: at.z, h: 1}};
  s.person.forSale = spec ? {good: spec.goods[0].good, units: spec.goods[0].units} : null;
  s.person.lists = spec ? spec.goods : [];
});
const FIXTURES = {
  "one baker, bread 3": [{dist: NEAR, goods: [{good: "bread", units: 3}]}],
  "bread far, fish near, a stone seller": [{dist: FAR, goods: [{good: "bread", units: 2}]}, {dist: NEAR, goods: [{good: "fish", units: 4}]}, {dist: NEAR, goods: [{good: "stone", units: 9}]}],
  "nothing for sale (bread at 0 units)": [{dist: NEAR, goods: [{good: "bread", units: 0}]}],
};
/** Query-ish (makes and takes away an errand, as the old look did). The answer of the door with a real errand for 1 of `good`. */
const oldWay = good => { shop.errand(id, good, 1); try { return shop.doorSeller(shopper); } finally { shop.cancelErrand(id); } };
const newWay = good => shop.doorSeller(shopper, {good, units: 1, state: "waiting", bought: 0}), PROBE_BREAD = {good: "bread", units: 1, state: "waiting", bought: 0};
const brief = a => (a ? `${a.entry.person.id}:${a.good}:${a.units}` : null);
try {
  for (const [name, specs] of Object.entries(FIXTURES)) {
    dress(specs);
    for (const good of FOOD_GOODS) {
      const a = brief(oldWay(good)), b = brief(newWay(good));
      console.log(`  ${name} / ${good}: old ${a}, new ${b}`);
      assert.equal(b, a, `${name} / ${good}: the same seller answer through both paths`);
    }
  }
  dress(FIXTURES["one baker, bread 3"]);
  assert.ok(newWay("bread"), "fixture sanity: the baker is found");

  { // PR1c a seller who refused him is not the door seller again: the shop duty picks its seller by itself, and went back to the refuser (need19 rig: one buyer refused 21 times a day by one stall, each time with a new errand for another offer)
    const baker = shop.doorSeller(shopper, PROBE_BREAD).entry.person.id, offer = {id: baker, good: "bread", ask: null}, memo = rt.unfed.refused;
    memo.set(id, new Map([[signature(offer), "could not buy"]]));
    assert.equal(shop.doorSeller(shopper, PROBE_BREAD), null, "refused by signature: not found again");
    memo.set(id, new Map([[tabKey(offer, rt.state.snap.day), "tab refused"]]));
    assert.equal(shop.doorSeller(shopper, PROBE_BREAD), null, "refused on a tab today: not found again");
    memo.delete(id);
    assert.equal(shop.doorSeller(shopper, PROBE_BREAD).entry.person.id, baker, "no memory: found");
  }
  { // PR1d the stall picker (shopDuty wants) never returns to a stall whose refusal of this buyer holds; control: with no memory it goes there
    const STALL_ID = 987654, entry = {person: {id: STALL_ID, name: "Test Keeper"}, places: {stall: {target: [0, 0, 0], spot: [0, 0, 0]}}, mob: {body: {x: 0, y: 0, z: 0}}}, stall = {id: STALL_ID, good: "bread", ask: 5, stock: 9}, open0 = rt.stalls.open, stallsIn0 = shop.stallsIn, noPlace0 = shop.noPlaceAt, duty = shop.shopDuty();
    rt.stalls.open = new Map([[STALL_ID, {entry, good: "bread"}]]); shop.stallsIn = () => [stall]; shop.noPlaceAt = () => false; shop.errand(id, "bread", 1); shop.tried.delete(id);
    try {
      shop.target.delete(id); duty.wants(shopper);
      assert.equal(shop.target.get(id), STALL_ID, "control: no memory, he goes to the stall");
      rt.unfed.refused.set(id, new Map([[tabKey(stall, rt.state.snap.day), "tab refused"]]));
      shop.target.delete(id); duty.wants(shopper);
      assert.notEqual(shop.target.get(id), STALL_ID, "refused on a tab today: the picker does not return to that stall");
    } finally { rt.stalls.open = open0; shop.stallsIn = stallsIn0; shop.noPlaceAt = noPlace0; rt.unfed.refused.delete(id); shop.cancelErrand(id); shop.target.delete(id); shop.tried.delete(id); }
  }
  const day = shop.day(); shop.tried.set(id, day); // a trip that ended today
  let errandCalls = 0; const errand0 = shop.errand.bind(shop); shop.errand = (...args) => { errandCalls++; return errand0(...args); };
  try {
    rt.unfed.offersFor(shopper);
    assert.equal(errandCalls, 0, "a look makes no errand");
    assert.equal(shop.tried.get(id), day, "a look does not clear the tried gate");
    assert.equal(shop.activeErrand(id), undefined, "a look leaves no errand");
    errand0(id, "stone", 2); shop.tried.set(id, day); // he is on an errand already (a stock trip under way)
    rt.unfed.offersFor(shopper);
    assert.deepEqual([shop.errandOf(id).good, shop.errandOf(id).units], ["stone", 2], "a look does not touch an errand under way, and does not throw");
    assert.equal(shop.tried.get(id), day, "tried is still set");
  } finally { shop.errand = errand0; shop.cancelErrand(id); shop.tried.delete(id); }
} finally { for (const {s, mob, forSale, lists} of saved) { s.mob = mob; s.person.forSale = forSale; s.person.lists = lists; } }
console.log("ok frontier_probe");
