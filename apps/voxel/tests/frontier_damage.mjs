// Frontier v7 damage hook: {kind: "damage_building", town, id, lost} -> partial damage keeps the building standing and queues a mend; full damage ruins it.
// Run: node tests/frontier_damage.mjs
import {iterations} from "../src/game/frontier/index.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const SEED = "frontier-6", WARMUP_DAYS = 12 * 30, MEND_DAYS = 12 * 40, QUARTER = 0.25;
const sim = iterations.v7.create(SEED);
sim.step(WARMUP_DAYS);
const town = sim.snapshot().towns.find(t => t.buildings.list.some(b => b.kind === "house"));
const house = () => sim.snapshot().towns[town.id].buildings.list.find(b => b.id === houseId);
const houseId = town.buildings.list.find(b => b.kind === "house").id;
const standing = () => sim.snapshot().towns[town.id].buildings.houses;
const mends = () => sim.snapshot().towns[town.id].buildings.progress.filter(p => p.mend === houseId);

const before = standing();
sim.command({kind: "damage_building", town: town.id, id: houseId, lost: QUARTER});
check(standing() === before && house().damage === QUARTER, "a quarter lost: the house still stands and reports damage 0.25");
check(mends().length === 1, "a mend project for exactly that house is queued and shown in the progress list");
sim.command({kind: "damage_building", town: town.id, id: houseId, lost: QUARTER});
check(house().damage === 0.5 && mends().length === 1, "damaging again adds up (0.5) and replaces the mend project instead of stacking");
let years = 0; while (mends().length && years < MEND_DAYS) { sim.step(1); years++; }
check(!mends().length && house().damage === 0, "builders mend it: project gone and damage back to 0 (" + years + " months)");
const standingNow = standing();
sim.command({kind: "damage_building", town: town.id, id: houseId, lost: 1});
check(standing() === standingNow - 1 && !house(), "all blocks lost: the house is ruined (houses " + standingNow + " -> " + standing() + ") and leaves the standing list");
for (const bad of [{id: 999999, lost: 0.5}, {id: houseId, lost: 0.5}, {id: town.buildings.list.find(b => b.kind === "house" && b.id !== houseId)?.id ?? 0, lost: 0}]) {
  let threw = false; try { sim.command({kind: "damage_building", town: town.id, ...bad}); } catch (e) { threw = true; }
  check(threw, "bad damage " + JSON.stringify(bad) + " throws");
}
console.log(failed ? failed + " FAILED" : "all frontier damage checks pass");
process.exit(failed ? 1 : 0);
