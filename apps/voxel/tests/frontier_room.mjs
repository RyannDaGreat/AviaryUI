// Switch room (room1; theory's T37-9 / ROOM1; NOT APPROVED BY THE OWNER; far only): a household has the room of the near's own containers; a maker makes and a buyer takes delivery only while its stock of the good is below that room;
// the refusal is a no_room event; stock inside the room stays giveable.
// Run: node apps/voxel/tests/frontier_room.mjs   (on code before the switch: the baker holding more bread than any larder holds still bakes, and room.js is missing)
import {ID, J, G, Q, applySwitches, DAYS_PER_YEAR} from "../src/game/frontier/v9/data.js";
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {booksOf} from "../src/game/frontier/v9/market.js";
import {moveFood} from "../src/game/frontier/v9/help.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const R = await import("../src/game/frontier/v9/room.js").then(m => m, e => { failed++; console.log("FAIL room.js does not load:", e.message); return null; });
check(ID.v9.room === 0, "room is off by default");

// The world: the busiest bread town, one day.
const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
const WORLD_DAYS = 6 * DAYS_PER_YEAR, FULL_LOAVES = 100000; // far more bread than any household has places for (a house crate holds 1,728)
const oneDay = (on, heap, probe) => { // loaves the busiest bread town made in one day, the bakers' stores holding `heap` loaves each
  applySwitches(switchSpecOf("v9", settings));
  ID.v9.room = on; // set directly: the same line runs on code before the switch (where it does nothing)
  R?.roomReset();
  const sim = createDemoSim("v9", "frontier-3", undefined, settings), w = sim.world;
  for (let d = 0; d < WORLD_DAYS; d++) sim.step(1);
  const bakers = t => w.living.filter(m => m.alive && m.town === t.id && m.job === J.baker);
  const t = w.towns.filter(x => x.alive).sort((a, b) => bakers(b).length - bakers(a).length)[0];
  R?.roomReset();
  for (const m of bakers(t)) m.hold[G.bread] = heap * Q;
  if (probe) probe(w, t);
  const home0 = booksOf(t).bakedHome ?? 0; // loaves baked in kitchens for the day's meals (bakeHome: bounded by need, not a maker's stock) are not the bakers' trade
  sim.step(1);
  return {made: t.madeToday[G.bread] / Q - ((booksOf(t).bakedHome ?? 0) - home0), noRoom: R ? {...R.roomStats.made} : {}};
};
const offClear = oneDay(0, 0), offFull = oneDay(0, FULL_LOAVES), onClear = oneDay(1, 0), onFull = oneDay(1, FULL_LOAVES);
check(offFull.made > 1, "off: bakers holding the heap still bake (no limit: " + offFull.made.toFixed(1) + " loaves; " + offClear.made.toFixed(1) + " with no heap)");
check(onClear.made >= offClear.made * 0.9, "on, stock below room: makes about as today (" + offClear.made.toFixed(1) + " off, " + onClear.made.toFixed(1) + " on)");
check(onFull.made < offFull.made * 0.5, "on, household at room: the bakers make almost no more bread (" + offFull.made.toFixed(1) + " -> " + onFull.made.toFixed(1) + ")");
check((onFull.noRoom.bread ?? 0) > 0 && !(offFull.noRoom.bread > 0), "on, at room: no_room is booked for bread (" + (onFull.noRoom.bread ?? 0) + " events); off: none");
check((onClear.noRoom.bread ?? 0) === 0, "on, below room: no bread no_room event");

// Gifts from stock inside the room still happen under the rule (the gift rule help.js is not limited by room).
applySwitches(switchSpecOf("v9", settings));
ID.v9.room = 1;
const sim = createDemoSim("v9", "frontier-3", undefined, settings), w = sim.world;
for (let d = 0; d < WORLD_DAYS; d++) sim.step(1);
const t = w.towns.filter(x => x.alive)[0], [giver, holder] = w.living.filter(m => m.alive && m.town === t.id);
giver.hold[G.bread] = 10 * Q; holder.hold[G.bread] = 0;
const moved = moveFood(w, t, giver, holder, 5);
check(moved > 0 && holder.hold[G.bread] > 0, "on: a giver below his room still gives bread (" + moved.toFixed(2) + " meals moved)");
ID.v9.room = 0;

if (R) { // pure helpers and the near's own numbers
  const {slotsOf, slotsFilled, freeCenti, stackOf, CRATE_SLOTS, PACK_TOTAL_SLOTS, COIN_SLOTS, roomFree, roomPlan, roomTake, roomStats, roomReset} = R;
  const {CONTAINER_SLOTS} = await import("../src/game/blockwork.js"), {TOTAL_SLOTS} = await import("../src/game/inventory.js"), near = await import("../src/game/frontier/world/stallsale.js");
  check(CRATE_SLOTS === CONTAINER_SLOTS && PACK_TOTAL_SLOTS === TOTAL_SLOTS && COIN_SLOTS === near.COIN_SLOTS, "room's constants equal the near's (crate " + CONTAINER_SLOTS + ", pack " + TOTAL_SLOTS + ", coin " + near.COIN_SLOTS + ")");
  check(stackOf(G.bread) === 64 && stackOf(G.grain) === 64 && stackOf(G.tools) === 1, "stacks come from the game's items: bread 64, grain 64, tool 1");
  check(slotsOf(2) === 93 && slotsOf(0) === 27, "slotsOf(2) = 27 + 2 x 33 = 93");
  check(slotsFilled(6400, 64) === 1 && slotsFilled(6500, 64) === 2 && slotsFilled(0, 64) === 0, "slotsFilled counts whole slots");
  check(freeCenti(93, 3, 64, 0) === 90 * 64 * Q && freeCenti(93, 3, 64, 90 * 64 * Q) === 0 && freeCenti(93, 100, 64, 0) === 0, "freeCenti: free slots x stack less held, never below 0");
  const members = [{id: 1, hold: new Array(10).fill(0)}], pool = {members, adults: members}, tt = {claims: members[0].hold.map(() => [])};
  check(roomFree(tt, pool, G.bread) === 60 * 64 * Q, "an empty adult's room in bread: 60 slots x 64 loaves");
  members[0].hold[G.bread] = 60 * 64 * Q - 3 * Q; // 3 loaves of room left
  roomReset();
  check(roomPlan(tt, pool, G.bread, 10 * Q) === 3 * Q && roomTake(tt, pool, G.bread, 10 * Q) === 3 * Q && Object.keys(roomStats.made).length === 0, "3 loaves of room left: a plan of 10 is cut to 3 and is no event");
  tt.claims[G.bread].push([1, 3 * Q, 1]); // the last 3 are listed on his stall: listed stock counts as his stock
  check(roomPlan(tt, pool, G.bread, 10 * Q) === 0 && roomTake(tt, pool, G.bread, 10 * Q) === 0 && roomStats.made.bread === 1 && roomStats.took.bread === 1, "full (store + stall): plan 0 and take 0, one no_room event each");
}
if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all ok");
