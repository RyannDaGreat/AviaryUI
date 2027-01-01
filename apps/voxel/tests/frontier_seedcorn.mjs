// Seed corn (farm10; main's ruling, NOT approved by the owner): a farmer's household starving at hunger 0 while he holds wheat is wrong. The home kiln rung (world/homekiln.js) counted only the wheat in the HOUSE crate; a farmer's wheat sits in his
// field chest and his field pack (the seed grain). Now, when the house crate lacks the wheat, he carries wheat home first (field chest share first, the seed grain last; every move booked by the pack desk) and the kiln errand bakes it as always.
// Case S1 (Glenrock, seed frontier-6, a farmer of town 2 with grain in his field pack and none in his house crate, a kiln on his lot (FIXTURE), nobody sells bread): he is unfed at the stop.
// PREDICTED: his field pack loses 3 wheat or more (the house crate gets it), a booked bite of bread follows within 1 game day, the card names where the wheat came from, no desk fails.
// WRONG (the old code): no bite (grain in a field pack is not food and is no kiln rung). Unit cases (carryPlan) run first. Run: node tests/frontier_seedcorn.mjs   Log with tee into agents/.scratchpad/logs.
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {SPRINT_BLOCKED} from "../src/game/frontier/world/day/hunger.js";
import {carryPlan, lotCells} from "../src/game/frontier/world/homekiln.js";
import {cellsNeeded} from "../src/game/farm/land.js";
import {ID} from "../src/game/blocks.js";

assert.deepEqual(carryPlan(5, {chest: 3, pack: 9}), {fromChest: 3, fromPack: 2}, "the field chest first, the seed grain after");
assert.deepEqual(carryPlan(2, {chest: 3, pack: 9}), {fromChest: 2, fromPack: 0}, "the chest holds enough: the seed is not touched");
assert.deepEqual(carryPlan(4, {chest: 0, pack: 1}), {fromChest: 0, fromPack: 1}, "all he has when it is less than wanted");
console.log("unit cases ok");

const OLD = process.env.OLD === "1"; // OLD=1: the same case with seed corn switched off (the BEFORE)
const SEED = "frontier-6", TOWN = 2, TICK_S = 0.1, SAMPLE_S = 0.5, TRACE_EVERY_S = 30, SEARCH_STEP_S = 5, SEARCH_MAX_S = 1800, COIN = 100, FED_BAR = 18, BATCH_WHEAT = 3;

const head = await makeNearTown({seed: SEED, townId: TOWN, farming: true}), {rt, sim} = head, w = sim.world, DS = rt.g.ages.daySeconds, fw = rt.fieldwork;
if (OLD) fw.grainToCarry = () => null; // the BEFORE: the kiln rung and the errand see only the wheat of the house crate, as before seed corn
for (const e of head.entries) if (e.person.job === "farmer") head.sim.command({kind: "founding_grant", person: e.person.id, good: "grain", qty: cellsNeeded()});
rt.avatars.emergent.duties.delete("stall"); await Promise.all(rt.stalls.closeAll()); // no stalls: nobody sells bread
const play = seconds => runNearDays(head, seconds / DS, {tick: TICK_S, marks: true}); // marks: the bodies' marks (near_eat) give the houses their crates
const get = (x, y, z) => rt.g.world.getBlock(x, y, z);
const commands = (kind, person, from) => head.commandLog.slice(from).filter(r => r.cmd.kind === kind && [r.cmd.person, r.cmd.buyer, r.cmd.keeper].includes(person));
const atWork = e => e.mob?.body && e.day && !/asleep/.test(e.mob.doing ?? "") && currentOf(e.day)?.kind === "work" && !currentOf(e.day).duty;
const crateWheat = e => rt.packs.houseFood(e.person.id)?.goods.grain ?? 0, packWheat = e => fw.packs.get(e.person.id)?.count("wheat") ?? 0;

/** Command. FIXTURE (said so): one kiln block on a free ground cell of the ring round his lot, nearest his house crate. @param {object} e @returns {{x: number, y: number, z: number}} */
function setKiln(e) {
  const lot = e.places.homeLot, crate = rt.packs.houseFood(e.person.id).cell;
  const free = lotCells(lot, 1).map(([x, z]) => ({x, z, y: rt.ground.heightAt(x, z) + 1})).filter(c => (c.x < lot.x0 || c.x > lot.x1 || c.z < lot.z0 || c.z > lot.z1) && get(c.x, c.y, c.z) === 0 && get(c.x, c.y + 1, c.z) === 0 && get(c.x, c.y - 1, c.z) > 0);
  assert.ok(free.length, "a free cell in the ring of the lot");
  const cell = free.sort((a, b) => Math.hypot(a.x - crate.x, a.z - crate.z) - Math.hypot(b.x - crate.x, b.z - crate.z))[0];
  rt.g.world.setBlock(cell.x, cell.y, cell.z, ID.kiln);
  return cell;
}

/** Command. Plays until a farmer is out at his field with a house crate that holds no wheat, bread or fish and wheat in his field pack. @returns {Promise<object>} his entry */
async function candidate() {
  for (const e of rt.avatars.entries.values()) if (e.bar) e.bar = {hunger: FED_BAR, saturation: 0};
  for (let s = 0; s < SEARCH_MAX_S; s += SEARCH_STEP_S) {
    for (const e of rt.avatars.entries.values()) {
      if (e.person.job !== "farmer" || !atWork(e) || !e.places?.homeLot || !fw.works(e) || rt.stalls.open.has(e.person.id)) continue;
      const food = rt.packs.houseFood(e.person.id);
      if (food && !food.goods.grain && !food.goods.bread && !food.goods.fish && packWheat(e) >= BATCH_WHEAT) return e;
    }
    await play(SEARCH_STEP_S);
  }
  throw new Error(`no farmer at his field with an empty house crate and wheat in his pack within ${SEARCH_MAX_S} s`);
}

const e = await candidate(), id = e.person.id, kiln = setKiln(e);
console.log(`  FIXTURE: kiln set at ${kiln.x},${kiln.y},${kiln.z}; ${e.person.name}: house crate ${crateWheat(e)} wheat, field pack ${packWheat(e)} wheat`);
for (const other of rt.avatars.entries.values()) { other.person.wants = null; other.person.forSale = null; }
for (const kind of ["bread", "grain", "fish"]) e.town.stock[kind] = 0;
rt.shop.cancelErrand(id); rt.unfed.refused.delete(id); rt.unfed.kiln.failedOn.delete(id);
w.npcs[id].coin = COIN; e.bar = {hunger: SPRINT_BLOCKED, saturation: 0};
const cmd0 = head.commandLog.length, pack0 = packWheat(e), words = new Set();
let biteS = null, crateMax = 0; const seen = new Set();
for (let s = 0; s < DS; s += SAMPLE_S) {
  await play(SAMPLE_S);
  const card = rt.avatars.notes?.get(id) ?? e.mob.doing ?? "";
  seen.add(`${card} | ${rt.unfed.kiln.running.get(id)?.bring ? "bring" : "-"}`);
  if (/nothing else to eat/.test(card)) words.add(card);
  crateMax = Math.max(crateMax, crateWheat(e));
  if (s % TRACE_EVERY_S < SAMPLE_S) console.log(`    ${s.toFixed(1)} s: duty ${(e.day && currentOf(e.day))?.duty ?? "-"}, "${card}", bar ${e.bar.hunger.toFixed(1)}, crate wheat ${crateWheat(e)}, pack wheat ${packWheat(e)}`);
  if (commands("pack_down", id, cmd0).some(r => r.cmd.to === "eaten" && r.cmd.good === "bread")) { biteS = +(s + SAMPLE_S).toFixed(1); break; }
}
console.log(`  cards seen: ${JSON.stringify([...seen])}`);
console.log(`  ${e.person.name}: bite of bread after ${biteS} s; field pack wheat ${pack0} -> ${packWheat(e)}; house crate wheat peak ${crateMax}; baked ${rt.unfed.kiln.baked}; card words ${JSON.stringify([...words])}; kiln log ${JSON.stringify(rt.unfed.kiln.log.filter(l => l.id === id).map(l => l.why))}`);
if (OLD) { assert.equal(biteS, null, "BEFORE: with no wheat carried home he gets no bread (grain in a field pack is no kiln rung)"); console.log("BEFORE: no bread, as the old code"); process.exit(0); }
assert.ok(biteS !== null, "S1 a booked bite of bread (pack_down to eaten) from wheat he carried home");
assert.ok(crateMax >= BATCH_WHEAT, "S1 the wheat reached the house crate");
assert.ok(words.size > 0, "S1 the card said where the wheat came from");
assert.equal(rt.shop.failed.size + rt.stalls.failed.size, 0, "S1 no desk failed");
console.log("ok S1 a farmer with wheat in his field pack and an empty house crate takes it home, bakes it and eats");
process.exit(0);
