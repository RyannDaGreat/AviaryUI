// Rung K of the unfed ladder (need2 wrote the case, need3 landed it; invented, not approved by the owner): a hungry villager whose household holds wheat in its house crate, who finds no bread to buy and has a kiln on his lot,
// bakes the wheat himself (world/homekiln.js) and eats it. Case K1 (Glenrock, seed frontier-6, nothing sells bread): the kiln is a FIXTURE (the world sets one block on a free cell of the lot's ring: no household builds one yet; the building rungs are not landed).
// PREDICTED: he bites bread made from the household's wheat (pack_down "eaten" of bread; the wheat left the crate booked) within 1 game day of the hunger stop; the card says what he does; no desk fails.
// WRONG: a bite with no wheat taken from the crate. KILN=off runs the same case with the rung switched off (the BEFORE: the code without the kiln step): then he must NOT get bread from his wheat (grain is not food).
// Unit cases (pure helpers) run first, with no town. Run: node tests/frontier_homekiln.mjs   (about 4 minutes: makes a year-100 sim). Log with tee into agents/.scratchpad/logs.
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {stockHouses} from "../src/game/frontier/match/nearwork.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {SPRINT_BLOCKED} from "../src/game/frontier/world/day/hunger.js";
import {batchOf, lotCells, loavesToFill} from "../src/game/frontier/world/homekiln.js";
import {recipes} from "../src/game/items.js";
import {ID} from "../src/game/blocks.js";

assert.deepEqual(batchOf(recipes), {wheat: 3, bakeN: 1}, "a batch of bread: 3 wheat, 1 loaf (the player's recipe)");
assert.equal(lotCells({x0: 0, z0: 0, x1: 1, z1: 0}, 1).length, 12, "a 2 by 1 lot and its ring: 12 cells");
assert.deepEqual(lotCells({x0: 5, z0: 5, x1: 5, z1: 5}, 0), [[5, 5]], "no ring: the lot's cell");
assert.equal(loavesToFill({hunger: 3}), 2, "17 points of room: 2 loaves");
assert.equal(loavesToFill({hunger: 19}), 1, "less room than one loaf: still one");
console.log("unit cases ok");

const SEED = "frontier-6", TOWN = 2, TICK_S = 0.1, MORNING = 0.05, MORNING_END = 0.15, SEARCH_STEP_S = 5, SEARCH_MAX_S = 900, COIN = 100, WHEAT_UNITS = 9, FED_BAR = 18, SAMPLE_S = 0.5, TRACE_EVERY_S = 30;
const KILN_ON = process.env.KILN !== "off";

const head = await makeNearTown({seed: SEED, townId: TOWN, farming: true}), {rt, sim} = head, w = sim.world, DS = rt.g.ages.daySeconds;
console.log(`near town ${head.town.id} ${head.town.name}: ${head.entries.length} people, day = ${DS} s, kiln rung ${KILN_ON ? "ON" : "OFF (the BEFORE)"}`);
if (!KILN_ON) rt.unfed.kiln.applies = () => false;
rt.avatars.emergent.duties.delete("stall"); await Promise.all(rt.stalls.closeAll()); // no stalls: nobody sells bread
const play = seconds => runNearDays(head, seconds / DS, {tick: TICK_S});
const get = (x, y, z) => rt.g.world.getBlock(x, y, z);
const at = e => `${e.mob.body.x.toFixed(0)},${e.mob.body.z.toFixed(0)}`;
const commands = (kind, person, from) => head.commandLog.slice(from).filter(r => r.cmd.kind === kind && [r.cmd.person, r.cmd.buyer, r.cmd.keeper].includes(person));
const atWork = e => e.mob?.body && e.day && !/asleep/.test(e.mob.doing ?? "") && currentOf(e.day)?.kind === "work" && !currentOf(e.day).duty;
const crateWheat = e => rt.packs.houseFood(e.person.id).goods.grain ?? 0;

/**
 * Command. FIXTURE (said so): the household's kiln. Sets ONE kiln block on a free ground cell of the ring round his lot (air above, solid under), at the cell nearest his house crate.
 * @param {object} e @returns {{x: number, y: number, z: number}} the cell
 */
function setKiln(e) {
  const lot = e.places.homeLot, crate = rt.packs.houseFood(e.person.id).cell;
  const free = lotCells(lot, 1).map(([x, z]) => ({x, z, y: rt.ground.heightAt(x, z) + 1})).filter(c => (c.x < lot.x0 || c.x > lot.x1 || c.z < lot.z0 || c.z > lot.z1) && get(c.x, c.y, c.z) === 0 && get(c.x, c.y + 1, c.z) === 0 && get(c.x, c.y - 1, c.z) > 0);
  assert.ok(free.length, "a free cell in the ring of the lot");
  const cell = free.sort((a, b) => Math.hypot(a.x - crate.x, a.z - crate.z) - Math.hypot(b.x - crate.x, b.z - crate.z))[0];
  rt.g.world.setBlock(cell.x, cell.y, cell.z, ID.kiln);
  return cell;
}

/** Command. Plays until someone out at his trade with a home and a house crate holding no food but what the test gives is found; his household gets WHEAT_UNITS of grain (a FIXTURE: a founding grant of the sim, then the crate stocked). @returns {Promise<object>} the entry */
async function candidate() {
  for (const e of rt.avatars.entries.values()) if (e.bar) e.bar = {hunger: FED_BAR, saturation: 0};
  for (let s = 0; s < SEARCH_MAX_S; s += SEARCH_STEP_S) {
    if (rt.clock % 1 >= MORNING && rt.clock % 1 <= MORNING_END) {
      for (const e of rt.avatars.entries.values()) {
        if (!atWork(e) || !e.places?.homeLot || rt.stalls.open.has(e.person.id)) continue;
        await rt.sim.command({kind: "founding_grant", person: e.person.id, good: "grain", qty: WHEAT_UNITS}); await stockHouses(rt, new Set([e.person.id]));
        const food = rt.packs.houseFood(e.person.id);
        if (food && !food.goods.bread && !food.goods.fish) return e; // a household with bread or fish at home eats that: not this case
      }
    }
    await play(SEARCH_STEP_S);
  }
  throw new Error(`no person with a house crate out at his trade within ${SEARCH_MAX_S} s`);
}
/** Command. Makes him hungry at the stop with coin and nothing to eat at home but wheat, and nobody to buy from. @param {object} e */
function makeUnfed(e) {
  for (const other of rt.avatars.entries.values()) { other.person.wants = null; other.person.forSale = null; }
  for (const kind of ["bread", "grain", "fish"]) e.town.stock[kind] = 0;
  rt.shop.cancelErrand(e.person.id); rt.unfed.refused.delete(e.person.id); rt.unfed.kiln.failedOn.delete(e.person.id);
  w.npcs[e.person.id].coin = COIN; e.bar = {hunger: SPRINT_BLOCKED, saturation: 0};
}

const e = await candidate(), id = e.person.id;
const kiln = setKiln(e);
console.log(`  FIXTURE: kiln set at ${kiln.x},${kiln.y},${kiln.z}; ${e.person.name}'s house crate holds ${crateWheat(e)} wheat`);
makeUnfed(e);
const cmd0 = head.commandLog.length, wheat0 = crateWheat(e), words = new Set();
let biteS = null, offDutyS = 0, onDutyOnce = false; // offDutyS: seconds of samples before the bite in which he was not on the unfed duty (need4: the host task's bell cut the walk to the kiln 30 s in)
for (let s = 0; s < DS; s += SAMPLE_S) {
  await play(SAMPLE_S);
  const task = e.day && currentOf(e.day), doing = e.mob.doing ?? "", card = [rt.avatars.emergent.destinationOf(e), task?.place?.doing, doing].find(x => /has no bread to buy|has no food at home/.test(x ?? "")) ?? doing;
  if (/has no bread to buy|has no food at home/.test(card)) words.add(card);
  if (task?.duty === "unfed") onDutyOnce = true; // the duty starts when the day offers it (a man resting at the pit is offered it when the rest ends: 32 s in this town since houseKeep chose another man); from then on the bell must not cut it
  if (onDutyOnce && task?.duty !== "unfed" && !rt.unfed.kiln.log.length) offDutyS += SAMPLE_S; // after the errand ended ("baked") the duty ends with it
  if (s % TRACE_EVERY_S < SAMPLE_S) console.log(`    ${s.toFixed(1)} s: duty ${task?.duty ?? "-"}, "${card}", bar ${e.bar.hunger.toFixed(1)}, at ${at(e)}, crate wheat ${crateWheat(e)}`);
  if (commands("pack_down", id, cmd0).some(r => r.cmd.to === "eaten" && r.cmd.good === "bread")) { biteS = +(s + SAMPLE_S).toFixed(1); break; }
}
const wheat1 = crateWheat(e);
console.log(`  stretches (why a task ended): ${JSON.stringify(e.day.outcome.stretches.map(s => [s.task, s.why, +s.at.toFixed(0)]))}`);
console.log(`  ${e.person.name}: bite of bread after ${biteS} s; wheat in the crate ${wheat0} -> ${wheat1}; baked ${rt.unfed.kiln.baked}; card words ${JSON.stringify([...words])}; kiln log ${JSON.stringify(rt.unfed.kiln.log.filter(l => l.id === id).map(l => l.why))}`);
if (KILN_ON) {
  assert.ok(biteS !== null, "K1 a booked bite of bread (pack_down to eaten)");
  assert.ok(wheat1 <= wheat0 - 3, "K1 the wheat left the house crate (booked take)");
  assert.ok(words.size > 0, "K1 the card said what he does");
  assert.equal(offDutyS, 0, "K1 he stays on the unfed duty from the hunger stop to the bite (the host task's bell does not cut the walk)");
  assert.equal(rt.shop.failed.size + rt.stalls.failed.size, 0, "K1 no desk failed");
  console.log("ok K1 the household has a kiln: he takes wheat from the crate, bakes it and eats");
} else {
  assert.equal(biteS, null, "BEFORE: with the rung off he gets no bread from his wheat");
  console.log(`BEFORE: bread from his wheat in ${DS} s: ${biteS !== null}`);
}
process.exit(0);
