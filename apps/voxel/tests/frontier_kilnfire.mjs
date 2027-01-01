// Switch kilnFire (need11, L2a; invented numbers, not approved by the owner): the home kiln burns wood. A hungry villager whose house crate holds wheat and whose pack holds logs, with a kiln on his lot (same fixture as frontier_homekiln), lights it,
// waits for the heat, loads the loaf, shuts the door, tends the fire, takes the bread out and eats it. PREDICTED: card words in that order; the kiln block goes kiln -> kiln_lit -> kiln (cold again once the logs are burnt and the heat is gone);
// the 2 logs are booked out (pack_down to used, good wood); the bread appears only after heat-up plus bake time (booked pack_make); a load into the cold kiln is refused ("cold"); no desk fails.
// WRONG: bread before the kiln was hot, a loaf with no logs burnt, a kiln that stays lit with nobody feeding it. Unit cases first (no town). Run: node tests/frontier_kilnfire.mjs   (about 4 minutes: makes a year-100 sim). Log with tee into agents/.scratchpad/logs.
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {stockHouses} from "../src/game/frontier/match/nearwork.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {SPRINT_BLOCKED} from "../src/game/frontier/world/day/hunger.js";
import {lotCells} from "../src/game/frontier/world/homekiln.js";
import {waitStep, whileStep} from "../src/game/frontier/world/homekiln.js";
import {kilnFire} from "../src/game/actor/kilnfire.js";
import {GAME_HOUR_S, KILN_SPECS} from "../src/game/actor/kilnheat.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {withPlace} from "../src/game/actor/carry.js";

assert.equal(waitStep("w", 2).job().seconds, 2);
assert.deepEqual(whileStep("w", () => true, () => []).steps({}), []);
assert.equal(whileStep("w", () => false, () => []).steps({}).length, 1, "a loop that is not done expands to itself");
console.log("unit cases ok");

const SEED = "frontier-6", TOWN = 2, TICK_S = 0.1, MORNING = 0.05, MORNING_END = 0.15, SEARCH_STEP_S = 5, SEARCH_MAX_S = 900, COIN = 100, WHEAT_UNITS = 9, FED_BAR = 18, SAMPLE_S = 0.5, TRACE_EVERY_S = 30, LOGS = 4, COOL_MAX_S = 600;
const SPEC = KILN_SPECS.kiln, LOGS_TO_LIGHT = SPEC.logsToLight;

const head = await makeNearTown({seed: SEED, townId: TOWN, farming: true, switches: {kilnFire: 1}}), {rt, sim} = head, w = sim.world, DS = rt.g.ages.daySeconds;
assert.equal(kilnFire.enabled, true, "the switch kilnFire is on");
console.log(`near town ${head.town.id} ${head.town.name}: ${head.entries.length} people, day = ${DS} s, kilnFire ON`);
rt.avatars.emergent.duties.delete("stall"); await Promise.all(rt.stalls.closeAll()); // no stalls: nobody sells bread
const play = seconds => runNearDays(head, seconds / DS, {tick: TICK_S});
const get = (x, y, z) => rt.g.world.getBlock(x, y, z);
const commands = (kind, person, from) => head.commandLog.slice(from).filter(r => r.cmd.kind === kind && [r.cmd.person, r.cmd.buyer, r.cmd.keeper].includes(person));
const atWork = e => e.mob?.body && e.day && !/asleep/.test(e.mob.doing ?? "") && currentOf(e.day)?.kind === "work" && !currentOf(e.day).duty;
const crateWheat = e => rt.packs.houseFood(e.person.id).goods.grain ?? 0;

/** Command. FIXTURE (said so): the household's kiln: one kiln block on a free ground cell of the ring round his lot, nearest his house crate. @param {object} e @returns {{x: number, y: number, z: number}} */
function setKiln(e) {
  const lot = e.places.homeLot, crate = rt.packs.houseFood(e.person.id).cell;
  const free = lotCells(lot, 1).map(([x, z]) => ({x, z, y: rt.ground.heightAt(x, z) + 1})).filter(c => (c.x < lot.x0 || c.x > lot.x1 || c.z < lot.z0 || c.z > lot.z1) && get(c.x, c.y, c.z) === 0 && get(c.x, c.y + 1, c.z) === 0 && get(c.x, c.y - 1, c.z) > 0);
  assert.ok(free.length, "a free cell in the ring of the lot");
  const cell = free.sort((a, b) => Math.hypot(a.x - crate.x, a.z - crate.z) - Math.hypot(b.x - crate.x, b.z - crate.z))[0];
  rt.g.world.setBlock(cell.x, cell.y, cell.z, ID.kiln);
  return cell;
}

/** Command. Plays until someone out at his trade with a home and a house crate holding no food but what the test gives is found; his household gets WHEAT_UNITS of grain (FIXTURE). @returns {Promise<object>} the entry */
async function candidate() {
  for (const e of rt.avatars.entries.values()) if (e.bar) e.bar = {hunger: FED_BAR, saturation: 0};
  for (let s = 0; s < SEARCH_MAX_S; s += SEARCH_STEP_S) {
    if (rt.clock % 1 >= MORNING && rt.clock % 1 <= MORNING_END) {
      for (const e of rt.avatars.entries.values()) {
        if (!atWork(e) || !e.places?.homeLot || rt.stalls.open.has(e.person.id)) continue;
        await rt.sim.command({kind: "founding_grant", person: e.person.id, good: "grain", qty: WHEAT_UNITS}); await stockHouses(rt, new Set([e.person.id]));
        const food = rt.packs.houseFood(e.person.id);
        if (food && !food.goods.bread && !food.goods.fish) return e;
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

const e = await candidate(), id = e.person.id, actor = rt.actors.actorOfPerson(e);
const kiln = setKiln(e);
withPlace([actor.inv], "work", () => actor.inv.add(ITEM.oak_log, LOGS)); // FIXTURE: he carries logs (a drop picked up: booked pack_up from work)
console.log(`  FIXTURE: kiln at ${kiln.x},${kiln.y},${kiln.z}; ${e.person.name} carries ${LOGS} logs; his house crate holds ${crateWheat(e)} wheat`);
makeUnfed(e);
const cmd0 = head.commandLog.length, wheat0 = crateWheat(e), words = [], notes = [], blocks = [], made = [];
let biteS = null, coldS = null;
for (let s = 0; s < COOL_MAX_S; s += SAMPLE_S) {
  await play(SAMPLE_S);
  const said = e.mob.doing ?? "", noted = rt.avatars.notes?.get(id), b = get(kiln.x, kiln.y, kiln.z);
  if (words.at(-1)?.[1] !== said) words.push([+s.toFixed(1), said]);
  if (noted && notes.at(-1)?.[1] !== noted) notes.push([+s.toFixed(1), noted]);
  if (blocks.at(-1)?.[1] !== b) blocks.push([+s.toFixed(1), b]);
  if (s % TRACE_EVERY_S < SAMPLE_S) console.log(`    ${s.toFixed(1)} s: "${said}", kiln block ${b === ID.kiln ? "kiln" : b === ID.kiln_lit ? "kiln_lit" : b}, bar ${e.bar.hunger.toFixed(1)}`);
  for (const r of commands("pack_make", id, cmd0)) if (!made.includes(r)) { made.push(r); r.at = +s.toFixed(1); }
  if (biteS === null && commands("pack_down", id, cmd0).some(r => r.cmd.to === "eaten" && r.cmd.good === "bread")) biteS = +s.toFixed(1);
  if (blocks.some(([, x]) => x === ID.kiln_lit) && b === ID.kiln) { coldS = +s.toFixed(1); break; }
}
console.log(`  kilns states ${JSON.stringify([...actor.realm.kilns.states])}; block ${get(kiln.x, kiln.y, kiln.z)} kiln ${ID.kiln} lit ${ID.kiln_lit}; errand log ${JSON.stringify(rt.unfed.kiln.running.get(id)?.errand.log.slice(0, 12).map(l => l.label))}`);
console.log(`  notes over time: ${JSON.stringify(notes)}`);
const said = [...words, ...notes].sort((a, b) => a[0] - b[0]).map(([, t]) => t), run = rt.unfed.kiln.running.get(id);
console.log(`  kiln desk log ${JSON.stringify(rt.unfed.kiln.log.filter(l => l.id === id))}; running ${run ? JSON.stringify({now: run.errand.now, failed: run.errand.failed, i: run.errand.index, log: run.errand.log.slice(-4)}) : "no"}`);
console.log(`  card words over time: ${JSON.stringify(words)}\n  kiln blocks over time: ${JSON.stringify(blocks)}\n  bite at ${biteS} s, cold again at ${coldS} s; wheat in the crate ${wheat0} -> ${crateWheat(e)}; made ${JSON.stringify(made.map(r => [r.at, r.cmd.kind, r.cmd.out ?? r.cmd.good]))}`);

const first = re => said.findIndex(t => re.test(t));
const order = [/lights the kiln with 2 logs/, /waits for the kiln to heat/, /loads \d loaves/, /shuts the kiln door/, /tends the fire/, /takes the loaves out/].map(first);
assert.ok(order.every(i => i >= 0), `every step of the firing was on the card: ${JSON.stringify(order)}`);
assert.deepEqual(order, [...order].sort((a, b) => a - b), "the card steps came in order: light, heat, load, shut, tend, take");
const litS = blocks.find(([, x]) => x === ID.kiln_lit)?.[0];
assert.ok(litS !== undefined, "the block became kiln_lit");
assert.ok(coldS !== null && coldS > litS, "the kiln went cold again (block kiln) with nobody feeding it");
const logsUsed = commands("pack_down", id, cmd0).filter(r => r.cmd.to === "used" && r.cmd.good === "wood").reduce((n, r) => n + r.cmd.qty, 0);
assert.equal(logsUsed, LOGS_TO_LIGHT, "the logs burnt are booked out (pack_down to used, wood)");
const breadMade = made.filter(r => r.cmd.kind === "pack_make" && (r.cmd.outGood === "bread" || r.cmd.out === "bread"));
assert.ok(breadMade.length >= 1, "the bread was booked as a made good (pack_make)");
assert.ok(breadMade[0].at >= litS + SPEC.heatUpH * GAME_HOUR_S + SPEC.bakeH * GAME_HOUR_S - 2 * SAMPLE_S, `no bread before heat-up plus bake time (lit ${litS} s, bread ${breadMade[0].at} s)`);
assert.ok(crateWheat(e) <= wheat0 - 3, "the wheat left the house crate");
assert.ok(biteS !== null, "he ate the bread (booked bite)");
assert.equal(rt.shop.failed.size + rt.stalls.failed.size, 0, "no desk failed");

// A load into the cold kiln is refused with its words: put his body beside the kiln (FIXTURE: the test moves him; it is the verb under test, not the walk).
const b = e.mob.body; b.x = kiln.x + 0.5; b.z = kiln.z + 1.5; b.y = kiln.y;
assert.throws(() => actor.loadKilnJob(kiln, 1), /cold: cannot load/, "a cold kiln is refused");
assert.throws(() => actor.craftJob("bread"), /hot kiln/, "bread needs a hot kiln");
console.log("ok kilnFire: light, heat, load, bake, take; logs booked; cold again; cold load refused");
process.exit(0);
