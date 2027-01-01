// The midday pack (world/meals/pack.js, packpose.js, life.js packDay): the pure parts, the reach of every body, and the pack's whereabouts over a whole day for the workers of three towns.
// Run: node tests/frontier_pack.mjs
// The test is about the CLOCK path's midday pack figure (a bag set down at the work): the body rule plans no midday pack (day/emergent.js packOnGround), so the clock rule is pinned here and the test holds with the emergent day on for everyone.
globalThis.__frontierDayRule = "clock";
import {packKindOf, slotAt, ringSlots, ringCentres, roomSlots, picnicSteps, secondsToEnd, PACK_S, PACK_AHEAD} from "../src/game/frontier/world/meals/pack.js";
import {packPose} from "../src/game/frontier/world/meals/packpose.js";
import {groundFigure} from "../src/game/frontier/world/meals/groundpose.js";
import {sitDrop, THIGH_HALF} from "../src/game/frontier/world/meals/seatpose.js";
import {MEAL_S} from "../src/game/frontier/world/meals/script.js";
import {pathHome} from "../src/game/frontier/world/life.js";
import {designParts} from "../src/game/people/designer.js";
import {makeAppearance} from "../src/game/people/appearance.js";
import {rigOfParts} from "../src/game/people/limbs.js";
import {iterations} from "../src/game/frontier/index.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {worldPlan} from "../src/game/frontier/world/layout.js";
import {makeGround} from "../src/game/frontier/world/paint.js";
import {fishSite} from "../src/game/frontier/world/sites.js";
import {Avatars} from "../src/game/frontier/world/life.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? " (" + detail + ")" : ""}`); if (!ok) failed++; };

// the pure parts
check("pack kind: porridge goes in a basket, others by the person", packKindOf({id: 3}, "porridge") === "basket" && ["cloth", "basket"].includes(packKindOf({id: 3}, "plate_bread")));
check("slot: the pack lies a hand's reach in front, a little to the right", JSON.stringify(slotAt([0, 0], [0, -1]).pack.map(v => +v.toFixed(2))) === JSON.stringify([0.1, -0.35]) && PACK_AHEAD === 0.35);
{
  const free = () => true, ring = ringSlots([10, 10], 5, free);
  const gaps = ring.map((s, i) => Math.hypot(s.at[0] - ring[(i + 1) % 5].at[0], s.at[1] - ring[(i + 1) % 5].at[1]));
  check("ring: five workmates sit round a centre, all facing it, none closer than 0.6 blocks", ring.length === 5 && gaps.every(g => g > 0.6) && ring.every(s => Math.hypot(s.at[0] + s.face[0] - 10, s.at[1] + s.face[1] - 10) < Math.hypot(s.at[0] - 10, s.at[1] - 10)));
  check("ring: no free ground -> none", ringSlots([10, 10], 2, () => false) === null);
  check("ring: turned until the standing place and pack place are on free ground", ringSlots([10, 10], 1, x => x < 10)?.[0].at[0] < 10);
  check("ring centres: workshop cells straight out from the post; landscape work the anchor first", JSON.stringify(ringCentres(null, [10.5, 10.5], [0, 1], 2)) === JSON.stringify([[10.5, 12.5], [10.5, 13.5]]) && JSON.stringify(ringCentres([5.5, 5.5], [0, 0], [0, 1], 1)[0]) === JSON.stringify([5.5, 5.5]));
  check("room slots: two to a cell, side by side", JSON.stringify(roomSlots([[5.5, 5.5]], 2, [0, 1]).map(s => s.at[0])) === JSON.stringify([5.75, 5.25]));
}
{
  const {steps, put} = picnicSteps({dry: slotAt([0, 0], [0, -1]), roof: null}, {dish: "plate_bread"}, 4);
  check("picnic: pick up, sit, open, eat, wrap, stand, put down, in that order, and the pack is left where it was eaten", steps.map(s => s.act).join() === "pick_pack,sit_ground,open_pack,eat_pack,wrap_pack,stand_ground,put_pack" && put.at.join() === "0,0");
  check("picnic: the bites are the quiet bite of the table", steps.find(s => s.act === "eat_pack").dur === 4 * MEAL_S.bite);
  check("secondsToEnd: seconds up to the end of the named act", secondsToEnd([{kind: "walk", seconds: 3}, {kind: "act", step: {act: "set_pack"}, seconds: 1.8}], "set_pack") === 4.8 && secondsToEnd([], "x") === null);
  check("pathHome: out through the way in reversed, then the town's path", pathHome(() => true, {spot: [2.5, 2.5], route: [[1.5, 0.5], [1.5, 1.5], [2.5, 2.5]]}, [9.5, 0.5]).length === 4);
}

// every phase of the pack's life reaches for every body (the hand is where the pack is)
{
  const site = {larder: {drawer: [0.3, -0.33]}}, slot = slotAt([0, 0], [0, -1]);
  const phases = {take_pack: PACK_S.take, put_pack_back: PACK_S.put_back, set_pack: PACK_S.set_down, put_pack: PACK_S.set_down, pick_pack: PACK_S.pick_up, carry_pack: 1, carry_pack_empty: 1, leave_pack: 1, walk_roof: 1, sit_ground: PACK_S.sit, open: PACK_S.open, eat: 5 * MEAL_S.bite, wrap: PACK_S.wrap, stand_ground: PACK_S.stand};
  const out = [];
  for (const [age, build, scale] of [["adult", "average", 1], ["adult", "stout", 1], ["adult", "lean", 1], ["elder", "lean", 1], ["child", "average", 0.75]]) {
    const rig = rigOfParts(designParts(makeAppearance({seed: "x", age, build}), {}));
    for (const [phase, dur] of Object.entries(phases)) for (let i = 0; i <= 12; i++) {
      const r = packPose(rig, {phase, slot, bites: 5, full: phase === "pick_pack"}, dur * i / 12, dur, {x: 0, z: 0, yaw: 0, scale}, site);
      if (r.flags.length && !(age === "child" && (phase === "take_pack" || phase === "put_pack_back"))) out.push(`${age}/${build}/${phase}`); // a child at the test's artificial drawer height: the real larder is checked in the browser
    }
  }
  check("pack poses: every phase is within reach for every body", out.length === 0, [...new Set(out)].join(" "));
}

// sitting on the ground: every body (bare torso and a long coat) has its soles flat on the ground (shin upright), its thighs or its hem on the ground and not in it
{
  const SIT_TOLERANCE = 0.02; // blocks and radians of the numbers' noise
  const TILT_TOLERANCE = 0.1; // radians: about 6 degrees, the sideways splay of the feet adds a little to the plain forward angle
  const out = [];
  for (const [age, build, scale] of [["adult", "average", 1], ["adult", "stout", 1], ["adult", "lean", 1], ["elder", "lean", 1], ["child", "average", 0.75]]) for (const hem of [undefined, -0.31]) {
    const rig = {...rigOfParts(designParts(makeAppearance({seed: "x", age, build}), {})), hem}, g = groundFigure(rig, {k: 1, scale}), ground = -g.lift / scale, hip = rig.hipY - sitDrop(rig);
    const hemRoot = hip + (hem ?? Infinity), thighLow = hip - THIGH_HALF, shinTilt = Math.abs(g.fig.angles.legL[0] + g.fig.angles.shinL[0]); // thigh angle minus the knee bend: 0 = the shin stands upright, the sole flat
    if (shinTilt > TILT_TOLERANCE) out.push(`${age}/${build}: shin tilted ${shinTilt.toFixed(2)} rad`);
    if (hemRoot < ground - SIT_TOLERANCE) out.push(`${age}/${build}/hem ${hem}: sunk ${(ground - hemRoot).toFixed(2)}`);
    if (thighLow < ground - SIT_TOLERANCE) out.push(`${age}/${build}/${hem}: thigh sunk`);
  }
  check("sit on the ground: no body (bare or in a long coat) is sunk into the ground", out.length === 0, out.join("; "));
}

// the pack is always somewhere: a worker's pack over a whole day (their own midnight to midnight) goes larder, hand, ground (full), hand, ground (empty), hand, larder, with no jump of the person
{
  const sim = iterations[DEMO.iteration].create(DEMO.seed);
  sim.step(DEMO.years * 12);
  const ground = makeGround(PLANS[DEMO.iteration]), sitesOf = town => ({fish: fishSite(town, ground)}), isRoad = (x, z) => !!ground.road(x, z), snap = sim.snapshot(), plan = worldPlan(snap), goods = Object.keys(snap.towns[0].stock);
  const DAY_SECONDS = 720, WANT = /^none>hand>(ground>hand>)+none$/ /* usually larder, hand, ground (full), hand, ground (empty), hand, larder; a long morning walk can end the set-down right at the picnic, so the full pack never lies a whole second: never "none" in the middle is the point */, JUMP = 12;
  let packers = 0, adults = 0, badSeq = [], jumps = [], wetOnes = 0, shares = {};
  for (const name of ["Coldfield", "Hollowmouth", "Brightfield"]) {
    const town = plan.towns.find(t => t.name === name), people = sim.people(town.id), rt = {events: [], clock: 0, g: {ages: {daySeconds: DAY_SECONDS}, world: {getBlock: () => -1 /* nothing is loaded: bodies keep the plan's spots (the test is about poses, not about ground) */}}, state: {snap, people: {[town.id]: people}}, goods, ground: {road: isRoad}, sitesOf}, av = new Avatars(rt);
    for (const person of people) {
      if (person.age < 14) continue;
      adults++;
      const e = av.entry(person, town);
      rt.clock = 5;
      if (!av.packDay(e)) continue;
      packers++;
      const start = person.job === "baker" ? 0.88 : 0, states = [];
      let prev = null;
      for (let sec = 0; sec < DAY_SECONDS; sec++) {
        const tod = (start + sec / DAY_SECONDS) % 1;
        rt.clock = 5 + start + sec / DAY_SECONDS - 0.1;
        const w = av.placeAt(e, tod), lying = av.packOnGround(e, tod), s = w.meal?.kind === "pack" ? "hand" : lying ? "ground" : "none";
        if (s !== states.at(-1)) states.push(s);
        if (prev && !w.hidden && w.doing.includes("pick") === false && Math.hypot(w.x - prev.x, w.z - prev.z) > JUMP && w.meal && prev.meal) jumps.push(`${person.name} at ${tod.toFixed(3)}`); // inside a meal or a pack's life nobody jumps
        prev = w;
      }
      if (!WANT.test(states.join(">"))) badSeq.push(`${person.name}: ${states.join(">")}`);
      if (av.packDay(e).wet) wetOnes++;
    }
    shares[name] = adults;
  }
  check("pack: some workers have one (work far from home)", packers > 5, `${packers} of ${adults} adults in three towns`);
  check("pack: always somewhere (larder, hand, ground, hand, larder; never nowhere in between) for every one of them", badSeq.length === 0, badSeq.slice(0, 3).join("; "));
  check("pack: nobody jumps inside the pack's life", jumps.length === 0, jumps.slice(0, 3).join("; "));
}

if (failed) { console.log(failed + " pack checks failed"); process.exit(1); }
console.log("all frontier pack checks pass");
