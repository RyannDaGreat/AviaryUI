// The slow tell (mend4, not approved by the owner): a witness who is not of the household (too old or too young to mend, or a worker) saw a hole in a house and must get the news to the household. Measured in the page's near town 0
// (mend_page_world.mjs): the house's crate holds the block, the witness is forced (the sight rule is tested in frontier_mend.mjs and frontier_mend_page.mjs), the hole is dug at the start of each round; per round it prints when the household
// knew, how many tells were started and failed, and when the hole closed. Rounds start at different times of the day (a household member walks off to work in some of them).
// Run: node tests/frontier_mend_tell.mjs   (a few minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {itemKeyOfBlock} from "../src/game/frontier/world/crewstock.js";
import {cellKey} from "../src/game/frontier/world/mend.js";
import {ofWorkingAge} from "../src/game/frontier/world/tradeerrands.js";
import {ITEM} from "../src/game/items.js";
import {inventoryOver} from "../src/game/inventory.js";
import {SIGHT_RANGE} from "../src/game/frontier/world/sight.js";
import {makePageTown} from "./mend_page_world.mjs";

/**
 * Game hours each round is watched, and game hours between the starts of two rounds. The gap is invented for this measurement. The watch is one game day: a household that knows of a hole at night
 * sleeps through it (about 8 hours, measured tod 0.68 to 0.02) and its adults are at work for about 9 hours after that, so a shorter window fails on a true wait; a round ends early when the hole closes.
 */
const WATCH_HOURS = 24, ROUND_GAP_HOURS = 1, ROUNDS = 16;
const SECONDS_PER_HOUR = 30; // a game day is 720 s (DS)

const {rt, world, houses, play, hours, dig} =await makePageTown(), mends = rt.actors.mends;
const tells = {started: 0, failed: 0};
{ const start = mends.startTell.bind(mends), say = mends.sayTell.bind(mends); mends.startTell = (...a) => { tells.started++; start(...a); }; mends.sayTell = (...a) => { tells.failed++; say(...a); }; }

/** Query. The farthest person within sight of the hole out of doors who is of no household of the house and cannot mend (too young or too old): the witness the page showed carrying news for a day. @returns {object|null} the outdoors() row */
const oldWitness = (s, cell) => rt.mender.outdoors(s.planTown).filter(p => !rt.mender.householdOf(s).some(m => m.id === p.id) && !ofWorkingAge(rt.state.people[s.planTown.id].find(q => q.id === p.id))).filter(p => Math.hypot(p.x - cell[0], p.z - cell[2]) <= SIGHT_RANGE).sort((a, b) => Math.hypot(b.x - cell[0], b.z - cell[2]) - Math.hypot(a.x - cell[0], a.z - cell[2]))[0] ?? null; // the farthest one that still sees it: the slowest tell

const results = [];
for (let round = 0; round < ROUNDS; round++) {
  const s = houses[round], cell = dig(s);
  const item = itemKeyOfBlock(world.getBlock(...cell)), was = world.getBlock(...cell), witness = oldWitness(s, cell);
  if (!witness) { console.log(`round ${round}: nobody out of doors who cannot mend, skipped`); await play(ROUND_GAP_HOURS * SECONDS_PER_HOUR); continue; }
  world.setBlock(...cell, 0); rt.mender.onBlock(...cell, was, 0, true);
  const crate = rt.actors.mends.cratesOf(s).find(c => inventoryOver(rt.g.crateSlots(c.x, c.y, c.z)).add(ITEM[item], 1) === 0), members = rt.mender.householdOf(s), head = members[0].home?.head ?? members[0].id;
  assert.ok(crate, `round ${round}: a crate of the house has a free slot for the block`); /* the find above added the block to the first crate with room (an add into a full larder returns the leftover and puts nothing: since the re-bake the first crate of round 7's house holds 27 full stacks of food, so the block was never in a crate and the mender rightly said "no oak_log"). kernel17: ADD to a free slot; the old `crateSlots(...)[0] = {...}` overwrote slot 0, where stockHouse had put the household's bread, so the share said 1 bread the crate no longer held ("held 0 bread, the share of person 674 says 1") */ rt.packs.playerCrate(crate, head, ITEM[item], 1, true); await rt.packs.settle();
  s.witness = {id: witness.id, name: witness.name, cells: new Set([cellKey(...cell)]), day: Math.floor(rt.clock), clock: rt.clock, where: "a hole in a house"};
  const r = {round, house: `${s.pair.lot.x0},${s.pair.lot.z0}`, witness: witness.name, at: hours(), startedBefore: tells.started, failedBefore: tells.failed, knownAt: null, closedAt: null};
  for (let sec = 0; sec < WATCH_HOURS * SECONDS_PER_HOUR && r.closedAt === null; sec++) {
    await play(1);
    if (r.knownAt === null && s.told.size) r.knownAt = Number(hours()) - Number(r.at);
    if (!s.holes.size) r.closedAt = Number(hours()) - Number(r.at);
  }
  r.started = tells.started - r.startedBefore; r.failed = tells.failed - r.failedBefore;
  results.push(r);
  console.log(`round ${round}: house ${r.house}, witness ${r.witness} (starts at ${r.at} h): household knew after ${r.knownAt?.toFixed(2) ?? "never"} h, tells started ${r.started}, failed ${r.failed}, hole closed after ${r.closedAt?.toFixed(2) ?? "never"} h; card: "${s.mendWhy ?? s.mendWait ?? ""}"`); // the refusal (mendWhy) is the card of a house whose mend was tried and refused: it was missing here, which made round 9's stall look silent
  await play(ROUND_GAP_HOURS * SECONDS_PER_HOUR);
}
assert.ok(results.length > 0, "at least one round had a witness who cannot mend");
for (const r of results) assert.ok(r.knownAt !== null && r.closedAt !== null, `round ${r.round}: the household learns of the hole and mends it within ${WATCH_HOURS} h`);
console.log(`frontier_mend_tell: all checks pass; known after (h): ${results.map(r => r.knownAt.toFixed(2))}`);
process.exit(0);
