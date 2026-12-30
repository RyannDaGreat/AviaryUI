// The farmers carry sheaves from the field stack to the town's grain pile (farmround.js fitCarry/byDay, farmplans.js stackCountAt, marketcarry.js pileSpot): over a harvest day what is cut is what is carried plus what
// still stands on the field stack, the walk fits the leg's seconds, nothing is half-carried when a leg ends, and every hand is on its grip and every foot planted on the way to the plinth.
// Run: node tests/frontier_farmcarry.mjs
import {designParts} from "../src/game/people/designer.js";
import {makeAppearance} from "../src/game/people/appearance.js";
import {rigOfParts} from "../src/game/people/limbs.js";
import {planAt, stateAt} from "../src/game/frontier/world/rigplan.js";
import {squareSpots} from "../src/game/frontier/world/paint.js";
import {scaledRig} from "../src/game/frontier/world/rigscene.js";
import {roundTimeline, ROUND_WALK_SPEED} from "../src/game/frontier/world/rounds.js";
import {farmerRound, secondsOf} from "../src/game/frontier/world/farmround.js";
import {planOfTimeline, stackCountAt, stacked, soilY, rackStation, pegOf, OP_TOOL} from "../src/game/frontier/world/farmplans.js";
import {pileSpot} from "../src/game/frontier/world/marketcarry.js";

/** Seconds between the frames of the checks (about a game frame at 30 fps). */
const FRAME = 1 / 30;
/** Seconds so long that no task is left out; and a leg that is short (the carry has to leave sheaves on the field). */
const ROOMY = 1e6, SHORT = 40;
/** Bodies checked: [age, build, scale]. */
const BODIES = [["adult", "average", 1], ["adult", "stout", 1], ["elder", "lean", 0.95], ["adult", "lean", 0.88]];
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const lot = {x0: 10, z0: 20, x1: 18, z1: 28, face: "s", y: 40}, home = [4.5, 31.5], straight = (a, b) => [b];
const town = {cx: 100, cz: 200, stock: {grain: 5}, y: 40}, spot = pileSpot(town, "grain"), farmers = 2;
const count = (half, act) => half.pre.filter(s => s.act === act).length;
const LEGS = ["morning", "market", "afternoon"];

check(spot && spot.place.pos[1] > soilY(lot) && pileSpot(town, "wine") === null, "the grain pile has a place on the square and a good with no pile has none");

// amounts: over every day, cut = carried + still on the stack, and the stack is never negative
let sums = true, carriedAny = 0, cutAny = 0, leftAny = 0;
for (const budget of [ROOMY, SHORT]) for (let day = 0; day < 24; day++) for (let turn = 0; turn < farmers; turn++) {
  const legs = farmerRound(lot, turn, farmers, spot).byDay(day, {budgets: [budget, budget, budget], froms: [home, undefined, undefined]});
  let onStack = 0, cut = 0, carried = 0;
  for (const name of LEGS) {
    const half = legs[name], reaps = count(half, "reap"), before = onStack;
    onStack = stacked(lot, turn, farmers, onStack + reaps) - count(half, "deliver");
    cut += reaps; carried += count(half, "deliver");
    const tl = roundTimeline(half, home, straight, ROUND_WALK_SPEED), plan = planOfTimeline({...tl, who: half.who, base: half.base}), end = stackCountAt({...plan, base: before}, tl.preSeconds + 1);
    if (onStack < 0 || count(half, "unstack") !== count(half, "deliver") || end !== onStack) sums = false;
  }
  if (cut - carried > stacked(lot, turn, farmers, cut)) sums = false;
  carriedAny += carried; cutAny += cut; leftAny += onStack;
}
check(sums && carriedAny > 0 && cutAny > 0, `the stack holds what was cut minus what was carried at the end of every leg (${cutAny} cut, ${carriedAny} carried, ${leftAny} left on the field over 24 days)`);
check(leftAny > 0, "a short leg leaves sheaves on the field stack, where they are drawn");

// the walk fits the leg
let fits = true;
for (const budget of [SHORT, 80, ROOMY]) for (let day = 0; day < 24; day++) {
  const legs = farmerRound(lot, 0, farmers, spot).byDay(day, {budgets: [budget, budget, budget], froms: [home, undefined, undefined]});
  for (const [i, name] of LEGS.entries()) { const rackAt = rackStation(pegOf(lot, 0, OP_TOOL.reap).rack); if (legs[name].pre.length && secondsOf(legs[name].pre, [rackAt.x, rackAt.z], i ? undefined : home) > budget + 1e-6) fits = false; }
}
check(fits, "every leg's work and carrying, with the walk back to the rack, fits the leg's seconds");

// no spot, no carry
const none = farmerRound(lot, 0, farmers, null).byDay(3, {budgets: [ROOMY, ROOMY, ROOMY], froms: [home, undefined, undefined]});
check(LEGS.every(n => count(none[n], "deliver") === 0), "a town with no grain pile is not carried to");

// the rig: every hand on its grip and every foot planted through a whole market leg that carries
const ctxOf = budget => ({budgets: [budget, budget, budget], froms: [home, undefined, undefined]});
const found = [ROOMY, SHORT].flatMap(budget => [...Array(24).keys()].flatMap(d => LEGS.map(name => ({d, name, half: farmerRound(lot, 0, farmers, spot).byDay(d, ctxOf(budget))[name]})))).find(x => count(x.half, "deliver") > 0);
const leg = found.half, tl = roundTimeline(leg, home, straight, ROUND_WALK_SPEED), plan = planOfTimeline({...tl, who: leg.who, base: leg.base});
check(count(leg, "deliver") > 0, `a leg with sheaves to carry exists (day ${found.d}, ${found.name}: ${count(leg, "deliver")} carried)`);
for (const [age, build, scale] of BODIES) {
  const rig = scaledRig(rigOfParts(designParts(makeAppearance({seed: "c" + build, age, build}), {})), scale);
  let bad = 0, first = null;
  for (let t = 0; t <= tl.preSeconds + 0.5; t += FRAME) { const s = planAt(rig, plan, t, () => soilY(lot)); if (!s.ok) { bad++; first ??= `${t.toFixed(2)} s in ${s.step.kind} ${s.step.tag ?? ""}`; } }
  check(bad === 0, `${age} ${build} x${scale}: every frame of the carrying leg has every hand on its grip and every foot planted (${bad} bad${first ? ", first: " + first : ""})`);
}

// the receiving step: its cell and the feet's cell are free of every other thing of the square, on every pile
{
  const goods = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"], sq = squareSpots({cx: 100, cz: 200}, goods), key = ([x, z]) => `${Math.floor(x)},${Math.floor(z)}`;
  const taken = new Set([sq.sign, sq.board, sq.fire, ...sq.lamps, ...sq.piles.flatMap(p => [p.at, p.sign]), ...sq.stalls.flatMap(s => [...s.counter, ...s.stand]), ...sq.benches.map(b => b.at)].map(key));
  const tn = {cx: 100, cz: 200, stock: Object.fromEntries(goods.map(g => [g, 1])), y: 40};
  const bad = goods.filter(g => { const p = pileSpot(tn, g); return !p || taken.has(key(p.step)) || taken.has(key(p.stand)) || !sq.piles.some(q => q.good === g && Math.abs(q.at[0] - p.step[0]) + Math.abs(q.at[1] - p.step[1]) === 1); });
  check(bad.length === 0, `every pile's receiving step and the cell the feet stand in are free of the square's other things (${bad.length} of ${goods.length} piles bad)`);
}
{ // the sheaf lies on the step after the put and is gone at the next take
  const sheafPlan = planOfTimeline({...tl, who: leg.who, base: leg.base}), at = [...Array(Math.ceil(tl.preSeconds * 10)).keys()].map(i => i / 10);
  const lying = at.filter(t => Object.values(stateAt(sheafPlan, t).objects).some(o => o.model === "sheaf" && o.place && o.visible && !o.held && o.place.pos[1] > 41.6 && o.place.pos[1] < 41.7));
  check(lying.length > 0, `after a put the sheaf lies on the receiving step (${lying.length} tenths of a second of the leg)`);
}

console.log(failed ?`${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
