// Switch noRawNear (farm11, theory32 S3a ruling, NEAR only, not approved by the owner): the raw-wheat stand-in (fieldwork.js eatDays) skips a household member who is near_eat.
// Before: his wheat left the crate and was credited to nobody (packDown "eaten" credits a near_eat eater nothing), beside a body that starved on its own hunger bar.
// Unit, no town: eatDays runs on a FieldWork whose runtime is a stub (two members of one household, 3 days owed, 2 wheat a day each, a crate with 20 wheat, one member near_eat).
// Run: node tests/frontier_noraw.mjs   Exit code 1 on a failure.
import "../src/game/summon/register.js";
import {ITEM} from "../src/game/items.js";
import {inventoryOver} from "../src/game/inventory.js";
import {FieldWork} from "../src/game/frontier/world/fieldwork.js";
import {ID as SIM} from "../src/game/frontier/v9/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const NEAR = 1, OTHER = 2, DAYS_OWED = 3, WHEAT_A_DAY = 2, CRATE_WHEAT = 20, CRATE = {x: 5, y: 5, z: 5};

/** Command. Runs eatDays once for a household of NEAR (marked near_eat) and OTHER (not); returns what each member's wheat did. Mutates SIM.v9.noRawNear. @param {number} on @returns {{eaten: number, crateLeft: number, owed: Map}} */
function runOnce(on) {
  SIM.v9.noRawNear = on;
  const slots = Array(27).fill(null); inventoryOver(slots).add(ITEM.wheat, CRATE_WHEAT);
  const members = [NEAR, OTHER].map(id => ({person: {id, age: 30}}));
  const fw = Object.create(FieldWork.prototype);
  Object.assign(fw, {
    rt: {clock: 3.2, nearMarks: {eat: new Set([NEAR])}, packs: null, actors: {realm: {containers: new Map([[`${CRATE.x},${CRATE.y},${CRATE.z}`, slots]])}}},
    ateDay: new Map([[NEAR, 1]]), growWhenPays: true, // keeps the pack seed out of it: the crate is the only source
    packOf: () => null, householdOf: () => members, wheatOfAge: () => WHEAT_A_DAY, canBuyFood: () => true, sayOnce: () => {},
  });
  const field = {crate: CRATE};
  fw.eatDays({person: {id: NEAR}}, "holder", field);
  return {eaten: field.eaten, crateLeft: inventoryOver(slots).count("wheat"), owed: field.owed};
}

const off = runOnce(0), on = runOnce(1);
check(off.eaten === 2 * DAYS_OWED * WHEAT_A_DAY && off.crateLeft === CRATE_WHEAT - off.eaten, `switch off: both members eat raw, as before (eaten ${off.eaten}, crate left ${off.crateLeft})`);
check(on.eaten === DAYS_OWED * WHEAT_A_DAY && on.crateLeft === CRATE_WHEAT - on.eaten, `switch on: only the member who is not near_eat eats raw wheat (eaten ${on.eaten}, crate left ${on.crateLeft}: the near_eat member's ${DAYS_OWED * WHEAT_A_DAY} stay in the crate)`);
check(!on.owed.has(NEAR) && on.owed.has(OTHER), "switch on: nothing is owed on for the near_eat member, the other member's account is kept");
SIM.v9.noRawNear = 0;
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all ok");
