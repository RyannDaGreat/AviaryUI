// A woodcutter's first fell in the near town's headless game (makeNearTown with farming: the field head's game stand-in) under the real actor layer, towns 0 and 4 of the v9 demo seed.
// Before: the stand-in game had no felling system, and the woodcutter's first errand died with "Cannot read properties of undefined (reading 'stops')" (tradeerrands.js fellNear, through bestFall and tipLimit)
// at the first morning, killing the whole run. F0 the stand-in has a felling system; F1 the woodcutter's first fell goes through: a tree is cut and its logs are in his pack.
// The run stops there (a thrown FELLED): what the books do with the logs at the crate is another test's subject (frontier_woodwork, frontier_nearwork).
// Run: node tests/frontier_fellrealm.mjs   (minutes: each town's sim is run to the demo year)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {markNearWork, markNearEat} from "../src/game/frontier/match/nearwork.js";
import {ITEM} from "../src/game/items.js";
import {WOODCUTTER_AXE} from "../src/game/frontier/world/tradeerrands.js";

const TOWNS = [4]; // the plan's town with a woodcutter (probe: the most populous town, 2, has none: it has sawyers; the old town 0 is gone)
/** Ticks between two markings of the near workers (the same as frontier_nearwork's CHECK_EVERY_TICKS). */
const MARK_EVERY_TICKS = 50;
/** Thrown by the test itself to end the run at the first logs picked up (an expected end, not a failure). */
class Felled extends Error {}
for (const wanted of TOWNS) {
  const head = await makeNearTown({townId: wanted, farming: true, errands: ["woodcutter"]});
  const townId = head.entries[0].town.id;
  assert.ok(head.entries.some(e => e.person.job === "woodcutter"), `F00 town ${townId} has a woodcutter (the plan changes: edit TOWNS)`);
  assert.ok(head.rt.actors.realm.felling, `F0 town ${townId}: the game stand-in has a felling system`);
  const given = new Set(); // NAMED FIXTURE: this test is about the fell planner, not about where the axe comes from (his store holds none in the demo towns: 529 failed errands "has no Rubble Axe" in town 0 in one day)
  let ticks = 0, logsOf = null; // the books need the woodcutters marked near_work and their households near_eat before a body puts anything in a crate (frontier_nearwork does the same)
  const onTick = async h => {
    if (ticks++ % MARK_EVERY_TICKS === 0) { await markNearWork(h, ["woodcutter", "farmer"]); await markNearEat(h, h.entries.filter(e => e.mob).map(e => e.person.id)); } // people get bodies as the day goes on: marked again every MARK_EVERY_TICKS (frontier_nearwork's CHECK_EVERY_TICKS)
    for (const e of h.entries) {
      if (e.person.job !== "woodcutter" || !e.mob) continue;
      if (!given.has(e.person.id)) { given.add(e.person.id); h.rt.actors.actorOfPerson(e, []).inv.addQuietly(ITEM[WOODCUTTER_AXE], 1); console.log(`FIXTURE woodcutter ${e.person.id}: ${WOODCUTTER_AXE} (the fell planner is the test's subject)`); }
      const logs = h.rt.actors.byPerson.get(e.person.id)?.count("#log") ?? 0;
      if (logs > 0) { logsOf = {person: e.person.id, logs}; throw new Felled(); }
    }
  };
  try { await runNearDays(head, 1, {onTick}); } catch (error) { if (!(error instanceof Felled)) throw error; }
  assert.ok(logsOf, `F1 town ${townId}: a woodcutter felled a tree and held its logs within a day`);
  console.log(`town ${townId}: woodcutter ${logsOf.person} holds ${logsOf.logs} logs from his first fell`);
}
console.log("fellrealm ok");
process.exit(0);
