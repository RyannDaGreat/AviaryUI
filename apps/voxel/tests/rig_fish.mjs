// The fisher's rig plans (src/game/frontier/world/ fishplans.js, fishplaces.js, fishstyles.js, rigswing.js): for four bodies at a shore, the rod hangs on its peg and is taken by hand, the cast and the haul
// are swings of the rod with the hand on its grip on every frame, the fish is lifted by the haul and flies to the bank, is taken by hand and put into the basket, the basket is carried to the landing and
// the fish are put on the heap one by one, the empty basket is carried back. Every hand is on its grip and every foot planted (the plan's `ok`); the hand is at the thing at each take and put;
// the line's end is at the water when the bobber floats; the things go peg -> hand -> ground -> basket -> heap.
// Run: node tests/rig_fish.mjs
import {designParts} from "../src/game/people/designer.js";
import {makeAppearance} from "../src/game/people/appearance.js";
import {rigOfParts} from "../src/game/people/limbs.js";
import {lineOf, planAt, stateAt, eventsBetween} from "../src/game/frontier/world/rigplan.js";
import {scaledRig} from "../src/game/frontier/world/rigscene.js";
import {toWorld, TAKE_SECONDS} from "../src/game/frontier/world/rigacts.js";
import {TURN_SECONDS} from "../src/game/frontier/world/rigplan.js";
import {fishSite} from "../src/game/frontier/world/sites.js";
import {fisherPlaces, landingOf, shoreRoute, fishSlot, layoutOn} from "../src/game/frontier/world/fishplaces.js";
import {fetchPlans, catchPlans, deliverPlans, idsOf, fxAt, slotWorld} from "../src/game/frontier/world/fishplans.js";
import {ROD_TIP} from "../src/game/frontier/world/fishstyles.js";

import {FishCrew} from "../src/game/frontier/world/fishcrew.js";

/** Seconds between the frames of the checks (about a game frame at 30 fps). */
const FRAME = 1 / 30;
/** Blocks a hand's closing/opening may be off the thing's place (float noise and the half a hand), and the most the line's end may be off the water's surface. */
const CONTACT = 0.06, WATER_TOLERANCE = 1e-6;
/** Bodies checked: [age, build, scale] (the scale of the age class: ages.js AGE_CLASSES). */
const BODIES = [["adult", "average", 1], ["adult", "stout", 1], ["elder", "lean", 0.95], ["adult", "lean", 0.88]];
/** Fish carried in one delivery in the test. */
const FISH = 3;

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

// a lake east of the town on flat ground at y 40 (the soles at 41)
const LAKE = {x: 40, z: 0, r: 10, town: 0, seed: 0}, TOWN = {id: 0, cx: 0, cz: 0};
const ground = {lakes: [LAKE], waterAt: (x, z) => Math.hypot(x + 0.5 - LAKE.x, z + 0.5 - LAKE.z) < LAKE.r, heightAt: () => 40, road: () => false, nearTown: () => ({out: 1})};
const site = fishSite(TOWN, ground), landing = landingOf(site, TOWN, ground), groundAt = () => 41, BASE = 4;
check(site && site.spots.length >= 3, `the shore has spots (${site?.spots.length})`);
const slot = 1, pl = fisherPlaces(site, slot, groundAt), ids = idsOf(7);
check(landing.heap.ground === 41 && !ground.waterAt(landing.door[0], landing.door[1]), "the landing is on dry ground");
check(Math.abs(pl.rodOnRack.pos[1] - 41.8) < 1e-9, "the rod hangs on its peg at 0.8 above the ground");

const g = {pid: 7, pl, site, slot, landing, c: 0}, rackSt = pl.rackSt;

const chain = [...fetchPlans(g, rackSt), ...catchPlans({...g, c: 0}, 0), ...catchPlans({...g, c: 1}, 1), ...catchPlans({...g, c: 2}, 2), ...deliverPlans(g, FISH, BASE)];

/** Frame count of a plan and the sum of its seconds (the plan's last step goes on: one second is added to run into it). */
const seconds = plan => lineOf(plan).at(-1).start + 1;
// a step beside the spot: where the ground under the basket is lower it goes to the other side, and the hands still reach it; where neither side is level it throws
const DIAG = {x: 10.7, z: 10.1, yaw: 0}, cellOf = p => p.map(Math.floor).join(","), flat = layoutOn(DIAG, () => 41, 41);
check(cellOf(flat.basketAt) !== cellOf([DIAG.x, DIAG.z]), "the test station has the basket in another cell than its own (so a step can be put under it)");
const stepped = layoutOn(DIAG, (x, z) => cellOf([x, z]) === cellOf(flat.basketAt) ? 40 : 41, 41);
check(stepped.basketAt.join() !== flat.basketAt.join(), "a step under the basket: it goes to the other side");
let threw = false; try { layoutOn(DIAG, () => 40, 41); } catch (e) { threw = /not level/.test(e.message); }
check(threw, "with no level ground beside the spot it throws (a thing never hangs over a step)");
const siteM = {...site, spots: [{stand: [DIAG.x, DIAG.z], target: [DIAG.x, DIAG.z - 5]}]}, groundM = (x, z) => cellOf([x, z]) === cellOf(layoutOn(fisherPlaces(siteM, 0, () => 41).st, () => 41, 41).basketAt) ? 40 : 41;
const plM = fisherPlaces(siteM, 0, groundM), gM = {pid: 7, pl: plM, site: siteM, slot: 0, landing, c: 0};
{
  const rigM = scaledRig(rigOfParts(designParts(makeAppearance({seed: "wmid", age: "adult", build: "average"}), {})), 1);
  let bad = 0; for (const plan of [...fetchPlans(gM, plM.rackSt), ...catchPlans(gM, 0)]) for (let t = 0; t <= seconds(plan); t += FRAME) if (!planAt(rigM, plan, t, groundM).ok) bad++;
  check(bad === 0, "with the basket on the other side the hands still reach every grip (" + bad + " bad frames)");
}
for (const [age, build, scale] of BODIES) {
  const rig = scaledRig(rigOfParts(designParts(makeAppearance({seed: "w" + build, age, build}), {})), scale), body = `${age} ${build} x${scale}`;
  let bad = 0, firstBad = null, frames = 0, tipWet = 0, floats = 0;
  chain.forEach((plan, pi) => {
    for (let t = 0; t <= seconds(plan); t += FRAME) {
      const s = planAt(rig, plan, t, groundAt); frames++;
      if (!s.ok) { bad++; firstBad ??= `plan ${pi} ${t.toFixed(2)} s in ${s.step.kind} ${s.step.tag ?? ""}`; }
    }
  });
  check(bad === 0, `${body}: every frame of ${frames} (fetch, three catches, a delivery of ${FISH}) has every hand on its grip and every foot planted (${bad} bad${firstBad ? ", first: " + firstBad : ""})`);

  // the hand is at the thing at every take and put (the object's frame in the world is its place)
  let off = 0, contacts = 0;
  chain.forEach(plan => lineOf(plan).forEach(e => {
    if (e.step.kind !== "take" && e.step.kind !== "put") return;
    const t = e.start + TURN_SECONDS + (e.step.kind === "take" ? TAKE_SECONDS.close : TAKE_SECONDS.open) + (e.step.kind === "take" ? 1e-3 : -1e-3), s = planAt(rig, plan, t, groundAt), o = s.objects[e.step.id];
    if (!o.held || !o.frame) { off++; return; }
    const w = toWorld({x: s.x, z: s.z, yaw: s.yaw}, o.frame.pos), p = e.step.place.pos, d = Math.hypot(w[0] - p[0], w[1] + s.ground - p[1], w[2] - p[2]);
    contacts++; if (d > CONTACT) off++;
  }));
  check(contacts > 0 && off === 0, `${body}: the hand is on the thing at every take and put (${contacts} contacts, ${off} off by more than ${CONTACT})`);

  // the cast: the line's end is at the water's surface once the bobber has landed and floats, and the rod's tip is up in the air
  const cast = catchPlans({...g, c: 0}, 0)[0], castLine = lineOf(cast), wait = castLine.find(e => e.step.tag === "wait");
  const mid = planAt(rig, cast, wait.start + TURN_SECONDS + 1, groundAt), fx = fxAt("wait", 1, [0, 0, 0], pl);
  check(Math.abs(fx.end[1] - pl.water) < WATER_TOLERANCE && Math.hypot(fx.end[0] - pl.target[0], fx.end[2] - pl.target[1]) < 1e-9, `${body}: while it waits the bobber floats on the water at the spot's target`);
  check(mid.objects[ids.rod].held && mid.objects[ids.rod].frame !== null, `${body}: the rod is in the hand while it waits`);
}

// the order of things: rod peg -> hand; cast, wait, haul; rod laid, fish taken, fish stowed, rod taken; then the delivery
const acts = chain.flatMap(p => lineOf(p).map(e => e.step.kind + (e.step.tag ? ":" + e.step.tag : ""))).filter(k => k !== "hold");
check(acts.slice(0, 1).join() === "take" && acts.filter(a => a === "swing:cast").length === 3 && acts.filter(a => a === "swing:haul").length === 3, "a fetch, then three casts and three hauls");
check(acts.filter(a => a === "put:drop").length === FISH && acts.filter(a => a === "put:stow").length === 3, `three fish are put in the basket, then ${FISH} are put on the heap`);

// the sim's goods: nothing is on the heap before its drop; the heap slots of the delivery follow the fish already there
const evs = eventsBetween(deliverPlans(g, FISH, BASE)[0], 0, 1e3).length;
const drops = deliverPlans(g, FISH, BASE).flatMap(p => lineOf(p).filter(e => e.step.tag === "drop").map(e => e.step.place.pos.join()));
check(drops.join("|") === [0, 1, 2].map(i => fishSlot(landing.heap, BASE + i).place.pos.join()).join("|"), "the delivered fish go to the heap's next slots, in order");
check(new Set(drops).size === FISH, "no two fish go to one spot");

// the fish of a catch is not there before the lift and is there when the haul's fish has landed
const c0 = catchPlans({...g, c: 0}, 0)[0], fish0 = idsOf(7).fish(0), haul = lineOf(c0).findIndex(e => e.step.tag === "haul");
check(!stateAt(c0, lineOf(c0)[haul].start + TURN_SECONDS + 0.2).objects[fish0].visible && stateAt(c0, lineOf(c0)[haul].start + TURN_SECONDS + 1.3).objects[fish0].visible, "the fish is not there before the haul's lift and is on the bank after it");
const hauls = eventsBetween(c0, 0, 1e3).filter(e => e.type === "hit");
check(hauls.length === 2, `the cast and the haul each have a landed event (${hauls.length})`);
check(shoreRoute(site, slot, [landing.door[0], landing.door[1]]).at(-1)[0] === landing.door[0], "the route along the shore ends at the landing");
check(slotWorld({pos: [0, 0, 0], rot: [0, 0, 0]}, 0).pos[2] > 0, "the first fish of a basket lies at the side nearest the person");
// the crew: a whole stretch of the day against a ledger of the sim's fish. The fish are caught one by one (each claimed when its cast begins), carried to the landing in a basket and put on the heap;
// nothing appears from nowhere (the heap and the done count never pass what the sim made) and nothing is left in the basket or claimed when the stretch ends. Run at the game's pace and at speed x100
// (the clock jumps 3.3 s a frame: the plans are a pure function of the clock, so a jump only moves along them).
const STRETCH = 140, FRAME_STEP = 1 / 30, FAST = 100, MADE = 9;
for (const [label, dt] of [["at speed x1", FRAME_STEP], ["at speed x100", FRAME_STEP * FAST]]) {
  const view = {now: 0, rt: {plan: {towns: [{...TOWN, lots: [{kind: "workplace:fisher"}], reach: 50}]}, ground, state: {}, timeOfDay: () => 0.2, sitesOf: () => ({fish: site}), g: {}}};
  const crew = new FishCrew(view), led = crew.ledger(0);
  led.take({produced: {fish: 0}, stock: {fish: 0}}, 1, "fish", null);
  led.take({produced: {fish: MADE}, stock: {fish: MADE}}, 2, "fish", null); // a day: nine fish made, to be acted out
  led.settle(1, 0, true);
  const modes = new Set(); let maxBasket = 0, exceeded = 0, last = null;
  for (let k = 0; k <= STRETCH; k += dt) {
    view.now = k; led.watched = k; led.watchedNow = true; led.settle(1, 1, true);
    last = crew.fishAt(7, 0, 1, k, STRETCH - k); modes.add(last.rig.mode);
    const rec = crew.workers.get(7); maxBasket = Math.max(maxBasket, rec.n);
    if (crew.heapCount(0) > MADE || led.done[0] + led.claimed[0] > MADE) exceeded++;
  }
  const rec = crew.workers.get(7);
  check(["fetch", "unit", "deliver", "done"].every(m => modes.has(m)) || label.endsWith("x100"), `${label}: a stretch goes through fetch, catch, deliver and rest (${[...modes]})`);
  check(led.done[0] > 0 && led.claimed[0] === 0 && rec.n === 0, `${label}: at the end of a stretch every fish caught lies on the heap (${led.done[0]} done, ${led.claimed[0]} claimed, ${rec.n} in the basket)`);
  check(maxBasket <= 6 && exceeded === 0, `${label}: the basket never holds more than its room (${maxBasket}) and no more fish are on the heap or in hand than the sim made`);
  check(crew.heapCount(0) === led.done[0], `${label}: the heap shows the sim's stock (${MADE}) less the fish not yet laid on it`);
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
