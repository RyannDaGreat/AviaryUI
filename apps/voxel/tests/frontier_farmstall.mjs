// A near town WITH farming (match/neartown.js farming: true: farmers work real fields, their day is a farm round): a seller stands at the stall and sales happen, and there are no market hours (main's ruling, not approved by the owner).
// The owner asked "are there no storekeepers?": on the real page nobody stood at a stall all day. This is the node side of that check.
// F1 a farmer with a stall place takes the "stall" duty (the first 0.4 of the day, bodies from the dawn); F2 a stall opened in the sim and a deal was booked; F3 a body made at 0.3 of the day (past the old market leg, which ended at 0.28)
// stands at its stall and sells; F4 deals whose keeper has no stall place (a door sale: the shopper walks up to the seller where they are) are counted and said.
// Run: node tests/frontier_farmstall.mjs   (a few minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {ID} from "../src/game/frontier/v9/data.js";
ID.v9.keeper1 = 1; // market19: stall duty counts a want for any good the seller lists only with this switch (off, it counts meals only and no seller of this town stands: first bad 4eeac3d5a)

const SEED = "frontier-6", TOWN = 2, TICK_S = 0.25, PLAYED_SHARE = 0.4 /* of a day */, LATE_START = 0.3 /* of a day: after the old market leg (0.2 to 0.28); the later it is, the less the walk home before the sunset (0.5) leaves for a duty */, LATE_PLAYED_SHARE = 0.15;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

/** Command. Plays `share` of a day and returns what stood: person name -> run.now (seconds into the day) when first seen on the stall duty, and the sim commands counted by kind. @param {object} head @param {number} share */
async function play(head, share) {
  const stood = new Map();
  await runNearDays(head, share, {tick: TICK_S, onTick: h => { for (const e of h.entries) { const t = e.day && currentOf(e.day); if (t?.duty === "stall" && !stood.has(e.person.name)) stood.set(e.person.name, e.day.now); } }});
  const count = {}; for (const row of head.commandLog) count[row.cmd.kind] = (count[row.cmd.kind] ?? 0) + 1;
  return {stood, count};
}
/** Query. The stall_deal rows whose keeper has a stall place (the stall) and those that has none (the door). @param {object} head */
const dealsBy = head => { const rows = head.commandLog.filter(r => r.cmd.kind === "stall_deal"), keeperHasPlace = r => !!head.rt.avatars.entries.get(r.cmd.keeper)?.places?.stall; return {stall: rows.filter(keeperHasPlace).length, door: rows.filter(r => !keeperHasPlace(r)).length}; };

const head = await makeNearTown({seed: SEED, townId: TOWN, farming: true}), {rt} = head;
const first = await play(head, PLAYED_SHARE), deals = dealsBy(head);
console.log(`  from the dawn: stall duty first at (s into the day) ${JSON.stringify([...first.stood])}; commands ${JSON.stringify(first.count)}; deals at a stall ${deals.stall}, at a door ${deals.door}; people with a stall place: ${head.entries.filter(e => e.places?.stall).map(e => `${e.person.name} (${e.person.job})`).join(", ")}`);

await test("F1 a farmer with a stall place takes the stall duty", () => {
  assert.ok(head.entries.some(e => e.places?.stall && e.person.job === "farmer"), "the town has a farmer with a stall place");
  assert.ok(first.stood.size > 0, "a seller took the stall duty");
});

await test("F2 a stall opened in the sim and a sale was booked", () => {
  assert.ok((first.count.stall_open ?? 0) >= 1 && (first.count.stall_deal ?? 0) >= 1, "a stall opened and a deal was booked");
  assert.ok(deals.stall >= 1, "a deal whose keeper has a stall place was booked (market19: with stall duty counting every good a seller lists, sellers stand; a door sale is counted and said below, no longer required: the owner asked for a manned stall, not for door sales)");
  assert.equal(rt.stalls.failed.size + rt.shop.failed.size, 0, "no desk failed");
});

const late = await makeNearTown({seed: SEED, townId: TOWN, farming: true});
late.rt.clock += LATE_START; // every body is made at LATE_START of the day (a fresh sim: the dawn run sold the sellers' goods): the day of each begins there
const lateRun = await play(late, LATE_PLAYED_SHARE);
console.log(`  bodies made at ${LATE_START} of the day: stall duty first at ${JSON.stringify([...lateRun.stood])}; commands ${JSON.stringify(lateRun.count)}`);

await test("F3 a body made at 0.3 of the day (after the old market leg) still takes the stall duty and opens a stall", () => {
  assert.ok(lateRun.stood.size > 0, "a seller took the stall duty with no market hours");
  assert.ok((lateRun.count.stall_open ?? 0) >= 1, "a stall opened");
});

console.log(`${passed} passed; deals at a door (no stall place): ${deals.door} + ${dealsBy(late).door}`);
