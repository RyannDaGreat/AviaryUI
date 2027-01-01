// The evening at home on the rig (src/game/frontier/world/ homekit.js, eveningplans.js): for four bodies and the four faces of a house, every frame of the keeper's evening (lantern from the peg to the
// lamp cell, a stretch on the bench, the lantern back to its peg) has the hands on the grips and the feet planted, the lantern is at a place or in a hand at every moment (never nowhere), the bench seats are
// real furniture cells and the kit's cells are distinct and inside the lot's strip.
// Run: node tests/evening_plans.mjs
import {designParts} from "../src/game/people/designer.js";
import {makeAppearance} from "../src/game/people/appearance.js";
import {rigOfParts} from "../src/game/people/limbs.js";
import {lineOf, planAt, stateAt, eventsBetween} from "../src/game/frontier/world/rigplan.js";
import {scaledRig} from "../src/game/frontier/world/rigscene.js";
import {keeperPlan, benchPlan, lanternId, handAt, plannedSeconds, pegOf} from "../src/game/frontier/world/eveningplans.js";
import {housePlaces} from "../src/game/frontier/world/places.js";

/** Seconds between the frames of the checks (about a game frame at 30 fps). */
const FRAME = 1 / 30;
/** Bodies checked: [age, build, scale] (the scale of the age class: ages.js AGE_CLASSES). */
const BODIES = [["adult", "average", 1], ["adult", "stout", 1], ["elder", "lean", 0.95], ["adult", "lean", 0.88]];
const SIT_SECONDS = 12;

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const groundAt = () => 41;

for (const face of ["s", "n", "e", "w"]) {
  const lot = {x0: 100, z0: 200, x1: 108, z1: 208, face, kind: "house", home: {people: [{id: 1, age: 30, slot: 0, partner: null}], tier: 1}}, places = housePlaces(lot), {kit} = places;
  const cells = [kit.lantern, kit.bench, kit.block, kit.pile].map(p => `${Math.floor(p.x)},${Math.floor(p.z)}`);
  check(new Set(cells).size === 4 && !cells.includes(`${Math.floor(places.tool.x)},${Math.floor(places.tool.z)}`), `${face}: the four kit cells and the tool post are five different cells`);
  check(kit.bench.seats.length === 2 && kit.bench.seats[0].top === 41 + kit.bench.top, `${face}: the bench has two seats at the bench's top`);
  const home = [kit.lantern.stand.x + 0.3, kit.lantern.stand.z + 0.3];
  for (const [age, build, scale] of BODIES) {
    const rig = scaledRig(rigOfParts(designParts(makeAppearance({seed: "e" + build, age, build}), {})), scale), body = `${face} ${age} ${build} x${scale}`;
    const plan = keeperPlan({start: {x: home[0], z: home[1], yaw: 0}, key: "t", kit, post: places.tool, face, ground: 41, home, seat: 0, sit: SIT_SECONDS}), id = lanternId("t"), end = plannedSeconds(plan);
    let bad = 0, nowhere = 0;
    for (let t = 0; t <= end + 1; t += FRAME) {
      const s = planAt(rig, plan, t, groundAt);
      if (!s.ok) bad++;
      for (const o of Object.values(s.objects)) if (!o.held && !o.place) nowhere++;
    }
    check(bad === 0, `${body}: every frame has the hands on the grips and the feet planted (${bad} bad)`);
    check(nowhere === 0, `${body}: the lantern is in a hand or at a place at every frame`);
    const at = s => stateAt(plan, s).objects[id], back = s => stateAt(plan, s).objects[id + ":back"], peg = pegOf(places.tool, face, 41);
    check(!at(0).held && Math.hypot(at(0).place.pos[0] - places.tool.x, at(0).place.pos[2] - places.tool.z) < 1e-9, `${body}: it lies inside the crate at the start`);
    const set = at(handAt(plan, "set_lantern") + 0.2);
    check(Math.hypot(set.place.pos[0] - kit.lantern.x, set.place.pos[2] - kit.lantern.z) <= 0.31 && !set.held && set.model === "nothing", `${body}: after it is set down it lies within the lamp cell and is not drawn (the real block takes over)`);
    check(back(handAt(plan, "take_lamp") + 0.2).held, `${body}: it is in the hand after it is taken up`);
    check(!back(end + 1).held && back(end + 1).model === "nothing" && at(end + 1).model === "nothing", `${body}: it is in the crate again at the end (not drawn)`);
    check(handAt(plan, "set_lantern") < handAt(plan, "take_lamp"), `${body}: the lantern is set down before it is taken up (lit for ${(handAt(plan, "take_lamp") - handAt(plan, "set_lantern")).toFixed(1)} s)`);
    const events = eventsBetween(plan, 0, end + 5).map(e => e.type + ":" + (e.step.tag ?? ""));
    check(events.join() === "close:take_lantern,open:set_lantern,close:take_lamp,open:hang_lantern", `${body}: the hand closes and opens four times, in order (${events.join()})`);
    const b = benchPlan({start: {x: home[0], z: home[1], yaw: 0}, kit, home, seat: 1, sit: SIT_SECONDS}), bs = [];
    for (let t = 0; t <= plannedSeconds(b) + 1; t += FRAME) bs.push(planAt(rig, b, t, groundAt));
    check(bs.every(s => s.ok), `${body}: the bench plan is ok at every frame`);
    const sitting = lineOf(b).find(e => e.step.tag === "sit");
    check(sitting && Math.hypot(stateAt(b, sitting.start + 2).x - kit.bench.seats[1].x, stateAt(b, sitting.start + 2).z - kit.bench.seats[1].z) < 1e-9, `${body}: the sitter is on the seat's spot while sitting`);
  }
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
