// What the Frontier sims (v7, v8) write into the events the 3D demo acts out as scenes: a zombie night names who was struck, for how much and how many came; a death carries the
// person's job and age; a robbery on the road carries the caravan, the goods taken and the bandits. Run: node tests/frontier_scene_records.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ZOMBIE_PACK, ZOMBIE_HURT} from "../src/game/frontier/v8/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const YEARS = 120, SEEDS = ["frontier-6", "frontier-7", "frontier-8"];

for (const id of ["v7", "v8"]) {
  const zombies = [], deaths = [], raids = [];
  for (const seed of SEEDS) {
    const sim = iterations[id].create(seed), dpy = sim.snapshot().daysPerYear;
    sim.step(YEARS * dpy);
    const events = sim.events(0);
    for (const e of events) {
      if (e.kind === "hazard" && e.data.hazard === "zombies") zombies.push({e, events});
      if (e.kind === "died") deaths.push(e);
      if (e.kind === "raid") raids.push(e);
    }
  }
  check(zombies.length > 0, `${id}: ${zombies.length} zombie nights in ${SEEDS.length} worlds of ${YEARS} years`);
  check(zombies.every(({e}) => Number.isInteger(e.data.victim) && e.data.hurt === ZOMBIE_HURT && Number.isInteger(e.data.zombies) && e.data.zombies >= 1 && e.data.zombies <= ZOMBIE_PACK), `${id}: every zombie night names its victim, the harm (${ZOMBIE_HURT}) and 1 to ${ZOMBIE_PACK} zombies`);
  const spread = new Set(zombies.map(({e}) => e.data.zombies));
  check(spread.size === ZOMBIE_PACK, `${id}: the pack size varies over 1..${ZOMBIE_PACK} (seen ${[...spread].sort().join(",")})`);
  const killed = zombies.flatMap(({e, events}) => events.filter(d => d.kind === "died" && d.cause === e.index));
  check(deaths.every(d => typeof d.data.job === "string" && Number.isInteger(d.data.age) && d.data.age >= 0), `${id}: all ${deaths.length} deaths carry job and age`);
  check(killed.every(d => d.data.cause === "zombies"), `${id}: a death caused by a zombie night says so (${killed.length} of ${zombies.length} nights killed)`);
  check(raids.length > 0 || id === "v7", `${id}: ${raids.length} robberies on the road`);
  check(raids.every(r => Number.isInteger(r.data.caravan) && typeof r.data.good === "string" && r.data.taken > 0 && r.data.carried >= r.data.taken && Array.isArray(r.data.bandits) && r.data.bandits.length > 0 && typeof r.data.escorted === "boolean"), `${id}: every robbery names the caravan, the good, what was taken of what was carried, and the bandits`);
}
if (failed) { console.log(failed + " FAILED"); process.exit(1); }
