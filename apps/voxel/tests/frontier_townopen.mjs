// schedule.js townOpen answers from a set built once per plan (number cell keys, every cell of a lot in it): the same answer as the old closure (a string key per call, then a loop over every non-plot lot)
// on every cell of the box of 3 towns (their lots and wall, plus a margin), with and without a road test, and it is faster. The old closure is kept here as the reference.
// Run: node tests/frontier_townopen.mjs
import {townOpen} from "../src/game/frontier/world/schedule.js";
import {squareSpots} from "../src/game/frontier/world/paint.js";
import {PLANS} from "../src/game/frontier/world/plan.js";

const TOWNS = 3, MARGIN = 4, SIM = "v9", SPEED_PASSES = 3;
const MIN_SPEEDUP = 2; // measured 4 times (99 ms to 24 ms); a loose bar so noise on a loaded machine does not fail it. Not an owner number.
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

/** Pure function. The townOpen of before this change, kept as the reference answer. */
function oldTownOpen(town, goods, isRoad) {
  const solid = new Set(), key = (x, z) => x + "," + z;
  const spots = squareSpots(town, goods);
  for (const p of spots.piles) { solid.add(key(...p.at)); solid.add(key(...p.sign)); }
  solid.add(key(...spots.sign)); solid.add(key(...spots.board)); solid.add(key(...spots.fire));
  for (const l of spots.lamps) solid.add(key(...l));
  for (const s of spots.stalls) for (const c of s.counter) solid.add(key(...c));
  const lots = town.lots.filter(l => l.kind !== "plot");
  const W = town.wall, gate = v => v === -2 || v === -1;
  return (x, z) => {
    if (solid.has(key(x, z))) return false;
    for (const l of lots) if (x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1) return false;
    if (W) {
      const loX = town.cx - W, hiX = town.cx + W - 1, loZ = town.cz - W, hiZ = town.cz + W - 1;
      const onX = x === loX || x === hiX, onZ = z === loZ || z === hiZ;
      if ((onX && z >= loZ && z <= hiZ && !gate(z - town.cz) && !isRoad(x, z)) || (onZ && x >= loX && x <= hiX && !gate(x - town.cx) && !isRoad(x, z))) return false;
    }
    return true;
  };
}

const roadA = () => false, roadB = (x, z) => ((x * 7 + z * 13) % 5 + 5) % 5 === 0;
const towns = PLANS[SIM].towns.slice(0, TOWNS), goods = Object.keys(towns[0].stock);
let cells = 0, differ = 0, example = "", tOld = 0, tNew = 0;
for (const town of towns) for (const isRoad of [roadA, roadB]) {
  const reach = Math.max(town.wall ?? 0, ...town.lots.flatMap(l => [Math.abs(l.x0 - town.cx), Math.abs(l.x1 - town.cx), Math.abs(l.z0 - town.cz), Math.abs(l.z1 - town.cz)])) + MARGIN;
  const was = oldTownOpen(town, goods, isRoad), now = townOpen(town, goods, isRoad);
  for (let x = town.cx - reach; x <= town.cx + reach; x++) for (let z = town.cz - reach; z <= town.cz + reach; z++) {
    cells++;
    if (was(x, z) !== now(x, z)) { differ++; example ||= `${town.name} (${x}, ${z}) old ${was(x, z)}`; }
  }
  for (let pass = 0; pass < SPEED_PASSES; pass++) {
    let t = performance.now();
    for (let x = town.cx - reach; x <= town.cx + reach; x++) for (let z = town.cz - reach; z <= town.cz + reach; z++) was(x, z);
    tOld += performance.now() - t; t = performance.now();
    for (let x = town.cx - reach; x <= town.cx + reach; x++) for (let z = town.cz - reach; z <= town.cz + reach; z++) now(x, z);
    tNew += performance.now() - t;
  }
}
check(differ === 0, `townOpen answers as before on ${cells} cells of ${TOWNS} towns (${differ} differ${example ? ", e.g. " + example : ""})`);
check(tNew * MIN_SPEEDUP < tOld, `...and at least ${MIN_SPEEDUP} times faster: ${tNew.toFixed(0)} ms against ${tOld.toFixed(0)} ms for the same cells`);
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
