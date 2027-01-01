// market24 (theory31's floorSeen, not approved by the owner): switch floorSeen. A seller's keep-value floor is the lower of his long-run belief (starts at the good's invented seed) and his price belief (the tape he saw).
// Run: node apps/voxel/tests/frontier_floorseen.mjs   (fails on the code before the switch: floorOf ignores pb)
// Off must stay bit-for-bit the same as the switch absent (10 years, seeds floorseen1-3, keepValue 1): two runs per world, hash against hash (a hash pinned at the code before the switch, bf3a7b5e6, was moved by later intended changes).
import {iterations} from "../src/game/frontier/index.js";
import {ID, G} from "../src/game/frontier/v9/data.js";
import {floorOf} from "../src/game/frontier/v9/economy.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const SEED_BELIEF = 5, TAPE = 0.78, ERODED = 0.2; // plank: seed 5 coin (world.js), what the town paid, a long-run belief eroded by unsold days
const YEARS = 10, MONTHS = 12;
const seller = (lr, pb) => ({lr: {[G.plank]: lr}, pb: {[G.plank]: pb}});
const floor = n => floorOf(null, null, n, G.plank);

check(ID.v9.floorSeen === 0, "floorSeen is off by default");
ID.v9.keepValue = 1; ID.v9.salvage = 0;
ID.v9.floorSeen = 0; check(floor(seller(SEED_BELIEF, TAPE)) === SEED_BELIEF, "off: the floor is the long-run belief, the seed (" + floor(seller(SEED_BELIEF, TAPE)) + ")");
ID.v9.floorSeen = 1;
check(Math.abs(floor(seller(SEED_BELIEF, TAPE)) - TAPE) < 1e-9, "on: a long-run belief above the tape floors at the tape he saw (" + floor(seller(SEED_BELIEF, TAPE)) + ")");
check(floor(seller(ERODED, TAPE)) === ERODED, "on: a long-run belief eroded under the tape stays the floor (patience channel)");
for (const lr of [0, 0.5, TAPE, 3, SEED_BELIEF]) { ID.v9.floorSeen = 0; const off = floor(seller(lr, TAPE)); ID.v9.floorSeen = 1; check(floor(seller(lr, TAPE)) <= off, "on never raises a floor (lr " + lr + ")"); }

/** Command. Sets the switch (undefined = the key absent from ID.v9: the code before the switch) and runs a world for YEARS years. Returns its hash. @param {number} salvage @param {number} seed @param {0|undefined} floorSeen */
const hashWith = (salvage, seed, floorSeen) => {
  ID.v9.keepValue = 1; ID.v9.salvage = salvage;
  if (floorSeen === undefined) delete ID.v9.floorSeen; else ID.v9.floorSeen = floorSeen;
  const sim = iterations.v9.create("floorseen" + seed); sim.step(YEARS * MONTHS);
  return sim.hash();
};
for (const salvage of [0, 1]) for (const seed of [1, 2, 3]) {
  const off = hashWith(salvage, seed, 0), absent = hashWith(salvage, seed, undefined);
  check(off === absent, "off bit-for-bit the same as the switch absent: salvage " + salvage + " seed " + seed + " hash " + off + " vs " + absent);
}
ID.v9.floorSeen = 0;
ID.v9.floorSeen = 0; ID.v9.salvage = 0; ID.v9.keepValue = 0;
if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all ok");
