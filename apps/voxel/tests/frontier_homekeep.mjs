// kernel28 (switch homeKeep, not approved by the owner): one person has ONE home house until he moves by a booked event (moved_house). Before, households that shared another household's house
// (more households than houses) swapped houses day by day: 35 of 83 people of town 0 (frontier-6) had a different house within 5 days.
// Run: node apps/voxel/tests/frontier_homekeep.mjs   (fails on the old code: homeKeep does nothing, so people change house with no event)
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {ID, HOUSE_BEDS} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import * as SIMMOD from "../src/game/frontier/v9/sim.js"; // a namespace: the old code has no keptHouses, and the behaviour checks below must still run and fail on it

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const SEED = "frontier-6", TOWN = 0, DAYS = 6;

/** Command (sets ID.v9.homeKeep, builds and steps a sim). For each living person of town 0 on every one of DAYS days: the house number; and the moved_house events booked. @returns {{changed: number, unbooked: number, events: number}} people whose house differs on some day; changes of house with no moved_house row of that person */
function run(keep) {
  const settings = demoSettingsOf("v9", "?sim=v9&real=1");
  setBodySettings("v9", settings);
  ID.v9.homeKeep = keep;
  const sim = createDemoSim("v9", SEED, undefined, settings);
  sim.step(DEMO.years * sim.snapshot().daysPerYear);
  const w = sim.world, seen = new Map(), booked = new Set(), first = w.events.length;
  let changes = 0, unbooked = 0, sameHead = 0, causeless = 0;
  const causeless_why = [];
  for (let d = 0; d < DAYS; d++) {
    const mark = w.events.length;
    sim.step(1);
    const moved = new Map(w.events.slice(mark).filter(e => e.kind === "moved_house").map(e => [e.actors[0], e]));
    const sleepers = w.living.filter(n => n.alive && n.town === TOWN && n.homeTown === TOWN);
    for (const n of sleepers) {
      const was = seen.get(n.id);
      if (was !== undefined && was.home !== n.home && was.home >= 0 && n.home >= 0) {
        changes++; if (!moved.has(n.id)) unbooked++; booked.add(n.id);
        if (was.head === n.head) { // the household head did not change: the change needs a named cause that is TRUE
          sameHead++;
          const cause = moved.get(n.id)?.data?.cause;
          if (!causeTrue(w, sleepers, was, n, cause)) { causeless++; causeless_why.push(`day ${d} ${n.name} ${n.fam}: house ${was.home}/bed ${was.bed} -> ${n.home}, cause ${cause}`); }
        }
      }
      seen.set(n.id, {home: n.home, bed: n.bed, head: n.head});
    }
  }
  for (const line of causeless_why.slice(0, 8)) console.log("  causeless:", line);
  return {changed: booked.size, changes, unbooked, sameHead, causeless, events: w.events.slice(first).filter(e => e.kind === "moved_house").length};
}

const CAUSES = ["bed_taken", "house_gone", "household_moved"];
/** Query (reads the world after the day). True when `cause` is a named cause and the world agrees with it: bed_taken = somebody else sleeps at last night's bed or the old house has all HOUSE_BEDS beds slept in; house_gone = the old house number no longer exists; household_moved = he sleeps with his household, in the house his head sleeps in. */
function causeTrue(w, sleepers, was, n, cause) {
  if (!CAUSES.includes(cause)) return false;
  const inOld = sleepers.filter(m => m.home === was.home && m.bed >= 0);
  if (cause === "bed_taken") return inOld.some(m => m.id !== n.id && m.bed === was.bed) || inOld.length >= HOUSE_BEDS;
  if (cause === "house_gone") return was.home >= w.towns[TOWN].houses;
  return n.bed >= 0 && sleepers.find(m => m.id === n.head)?.home === n.home;
}

const off = run(0), on = run(1);
console.log("homeKeep 0:", JSON.stringify(off), " homeKeep 1:", JSON.stringify(on));
check(off.changed >= 5, `setup: with homeKeep 0 the bug shows (${off.changed} people changed house in ${DAYS} days)`);
check(on.unbooked === 0, `homeKeep 1: every change of house is a booked moved_house event (${on.unbooked} unbooked of ${on.changes})`);
check(on.changed * 3 <= off.changed, `homeKeep 1: far fewer people change house (${on.changed} against ${off.changed})`);
check(on.causeless === 0, `homeKeep 1: every change of house of a person whose household head did not change has a named, true cause (${on.causeless} causeless of ${on.sameHead})`);
check(off.events === 0, "homeKeep 0: the far sim books no moved_house row (as before)");
check(typeof SIMMOD.keptHouses === "function", "sim.js exports keptHouses");
const kept = (fams, houses, town) => JSON.stringify(SIMMOD.keptHouses(fams, houses, town));
check(kept([[{home: 2, homeTown: 0, bed: 1}], [{home: 2, homeTown: 0, bed: 0}]], 3, 0) === "[-1,2]", "keptHouses: the one who sleeps in a house as its owner keeps it, whatever his id");
check(kept([[{home: 1, homeTown: 0, bed: 2}]], 3, 0) === "[1]", "keptHouses: a house nobody owns is taken over by the household living in it");
check(kept([[{home: 1, homeTown: 4, bed: 0}]], 3, 0) === "[-1]", "keptHouses: a house of another town is not kept");
process.exit(failed ? 1 : 0);
