// The workshop trades' rig plans (src/game/frontier/world/ shopplans.js, shopplaces.js, shopsync.js, smith.js): for four bodies, on every kind of smithy lot of the baked plan and every work place of it, a whole piece of work
// (hammer laid down, ore from the heap to the forge, the hot bar to the anvil plate, struck, the tool to the output heap, hammer taken up again) has every hand on its grip and every foot planted (the plan's `ok`), the
// hammer head touches the bar on every blow and never passes it, the heap slots lie where a hand reaches, and the ledger's amounts add up.
// Run: node tests/rig_shops.mjs
import {designParts} from "../src/game/people/designer.js";
import {makeAppearance} from "../src/game/people/appearance.js";
import {rigOfParts} from "../src/game/people/limbs.js";
import {lineOf, planAt, stateAt, eventsBetween} from "../src/game/frontier/world/rigplan.js";
import {scaledRig} from "../src/game/frontier/world/rigscene.js";
import {headPoints, toRoot} from "../src/game/frontier/world/rigacts.js";
import {MODELS} from "../src/game/frontier/world/rigthings.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {lotFrame} from "../src/game/frontier/world/paint.js";
import {heapOf, slotOf, INPUT_SIDE, OUTPUT_SIDE, heapShown} from "../src/game/frontier/world/shopplaces.js";
import {lotShare, Ledger} from "../src/game/frontier/world/shopsync.js";
import {planChainSeconds} from "../src/game/frontier/world/shopplans.js";
import {TRADES} from "../src/game/frontier/world/shoptrades.js";
import "../src/game/frontier/world/smith.js";
import {logOn} from "../src/game/frontier/world/sawyer.js";

/** Seconds between the frames of the checks (about a game frame at 30 fps). */
const FRAME = 1 / 30;
/** Blocks a landed blow's head may be off the bar's top (float noise); a negative clearance (inside) is never allowed. */
const TOUCH = 1e-3;
/** Bodies checked: [age, build, scale] (the scale of the age class: ages.js AGE_CLASSES). */
const BODIES = [["adult", "average", 1], ["adult", "stout", 1], ["elder", "lean", 0.95], ["adult", "lean", 0.88]];
/** Heap slots checked: the first, and one far out in the lane (the fourth row of a heap). */
const SLOTS = [0, 1, 2, 3, 12, 14, 15];

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const groundAt = () => 0, straight = (a, b) => [b];
/** The trades checked: the pieces that go in and come out (rigthings.js models), the blows of a piece of work, and the tool whose head must touch (the sawyer's blade must also lie over the log). */
const CASES = [
  {job: "smith", inModel: "piece_ore", outModel: "piece_tools", blows: 5, tool: "smithhammer"},
  {job: "sawyer", inModel: "piece_wood", outModel: "piece_plank", blows: 4, tool: "saw", over: "piece_wood"},
];
const slotSt = s => ({x: s.stand[0], z: s.stand[1], yaw: s.yaw});

/**
 * Pure function. Whether a stroke is in the wood: the blade crosses the log at right angles, so ALONG the log (the person's x) every point of the head lies over the log's length, and ACROSS the log (the person's z)
 * the head covers the log's whole thickness (it is longer than the log is thick: it sticks out in front and behind). The log lies on the station's work cell with its length across the person.
 * @param {{objects: object, x: number, z: number, yaw: number}} s - planAt state at a stroke @param {string} tool @param {string} model - the log's rigthings.js model @param {{cell: number[]}} station
 */
const onTheWood = (s, tool, model, station) => {
  const boxes = MODELS[model], ext = axis => Math.max(...boxes.map(b => b.at[axis] + b.size[axis] / 2)) - Math.min(...boxes.map(b => b.at[axis] - b.size[axis] / 2));
  const log = logOn(station.cell, 0, s.yaw).pos, centre = toRoot(s, [log[0], 0, log[2]]), halfAlong = ext(0) / 2, halfAcross = ext(2) / 2;
  const points = headPoints(tool, s.objects.tool.frame), zs = points.map(p => p[2]);
  return points.every(p => Math.abs(p[0] - centre[0]) <= halfAlong + TOUCH) && Math.min(...zs) <= centre[2] - halfAcross + TOUCH && Math.max(...zs) >= centre[2] + halfAcross - TOUCH;
};

for (const {job, inModel, outModel, blows, tool, over} of CASES) {
const trade = TRADES.get(job);
/** The lots of the trade in the baked plan, one of each size and facing. */
const lots = [...new Map(PLANS.v7.towns.flatMap(t => t.lots).filter(l => l.kind === "workplace:" + job).map(l => [`${lotFrame(l).w}x${lotFrame(l).d}${l.face}`, l])).values()];
check(lots.length > 0, `${job}: the baked plan has ${lots.length} kinds of lot`);

/** One body per station: every turn with a station has its own, and the turn after the last has none (the worker waits at the post). */
for (const lot of lots) {
  const stands = [0, 1, 2, 3, 4, 5, 6, 7].map(turn => trade.station(lot, turn)).filter(Boolean).map(s => s.stand.join());
  check(new Set(stands).size === stands.length && stands.length >= 1, `${job} lot ${lot.x0},${lot.z0}: ${stands.length} stations, no two at one spot`);
  check(trade.station(lot, stands.length) === null, `${job} lot ${lot.x0},${lot.z0}: the turn after the last station has none`);
}

for (const [age, build, scale] of BODIES) {
  const rig = scaledRig(rigOfParts(designParts(makeAppearance({seed: "w" + build, age, build}), {})), scale), body = `${age} ${build} x${scale}`;
  for (const lot of lots) for (let turn = 0; turn < 5; turn++) for (const n of SLOTS) {
    const station = trade.station(lot, turn), ground = 0, inHeap = heapOf(lot, INPUT_SIDE, ground), outHeap = heapOf(lot, OUTPUT_SIDE, ground);
    const inSlot = slotOf(inHeap, n, {model: inModel, height: 0.3}), outSlot = slotOf(outHeap, n, {model: outModel, height: 0.3}), label = `${job} ${body} lot ${lotFrame(lot).w}x${lotFrame(lot).d}${lot.face} turn ${turn} slot ${n}`;
    const plans = trade.unit({station, ground, lot, toolId: "tool", inId: "in", outId: "out", inModel, outModel, inSlot, outSlot, route: straight, id: "w"});
    let bad = 0, inside = 0, offBar = 0, offWood = 0, hits = 0; const badSteps = new Set();
    const events = [];
    plans.forEach((plan, i) => {
      const seconds = lineOf(plan).at(-1).start + 0.5;
      for (let t = 0; t <= seconds; t += FRAME) {
        const s = planAt(rig, plan, t, groundAt);
        if (!s.ok) { bad++; badSteps.add(`${s.step.kind}${s.step.tag ? ":" + s.step.tag : ""}`); }
        if (s.clear !== null && s.clear < -TOUCH) inside++;
        if (s.hit) { hits++; if (Math.abs(s.clear) > TOUCH) offBar++; if (over && !onTheWood(s, tool, over, station)) offWood++; }
      }
      events.push(...eventsBetween(plan, 0, seconds + 1));
    });
    const last = stateAt(plans.at(-1), lineOf(plans.at(-1)).at(-1).start + 1).objects;
    check(bad === 0 && inside === 0 && offBar === 0 && offWood === 0, `${label}: every frame ok (${bad} bad${bad ? " in " + [...badSteps] : ""}), the head never inside the work (${inside}), touches on each blow (${offBar} off of ${hits}), on the wood at each stroke (${offWood} off)`);
    check(last.tool?.held && last.out?.place && events.filter(e => e.type === "hit").length === blows && events.filter(e => e.type === "open" && e.step.tag === "drop").length === 1 && events.filter(e => e.type === "close" && e.step.tag === "pick").length === 1,
      `${label}: ends with the tool in hand and the product laid, ${blows} blows, one pick, one drop`);
    if (n === 0 && turn === 0) check(planChainSeconds(plans) > 0 && plans.length > 1, `${label}: the chain has phases (${plans.length}) and lasts ${planChainSeconds(plans).toFixed(1)} s`);
  }
}
}

// ledger: the shares add up and a heap shows what the amounts say
check([0, 1, 2].reduce((n, k) => n + lotShare(7, k, 3), 0) === 7, "lotShare: the shares of 7 over 3 lots add up to 7");
{
  const led = new Ledger();
  led.take({produced: {tools: 10}, stock: {tools: 9, ore: 4}}, 0, "tools", "ore");
  led.settle(2, 1, false);
  check(led.outHeld(0) + led.outHeld(1) === 9 && led.inHeld(0, 1) + led.inHeld(1, 1) === 4, "ledger: the heaps hold the town's stock (no piece is on a hand)");
  check(heapShown(led.outHeld(0)) === led.outHeld(0), "heapShown: nothing capped");
  const slotN = slotOf(heapOf(PLANS.v7.towns.flatMap(t => t.lots).find(l => l.kind === "workplace:smith"), OUTPUT_SIDE, 0), 4000, {model: "piece_tools", height: 0.3});
  check(Number.isFinite(slotN.stand[0]), "slotOf: a heap of 4000 pieces has a slot (no cap)");
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
