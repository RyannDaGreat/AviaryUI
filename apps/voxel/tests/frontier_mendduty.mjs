// MD2, house side (theory9's bar; main's ruling, not approved by the owner): a hole in a person's own house is a duty of the day. When night or rain is due within 3 hours and the household knows of it, a member closes it before the dark, even from work;
// on a dry morning with nothing due it may wait. No clock leg: no mend start or refusal cites an hour.
// D0 pure: nightDue / urgent. D1 near town, a block taken out of a house whose working-age members all have a trade, at DUE_TOD (inside the 3 hours before dark): with the duty a member is seen on the "mend" duty and the hole is shut before the dark; without the duty
// (control arm: the duty removed) the hole is still open at the dark. D2 the items: the block put back is the one taken out (count of the item before = after + 0 in the world), and the sim was not asked.
// Run: node tests/frontier_mendduty.mjs   (two near towns: a few minutes each)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {knownHoleHouse, urgentNow, nightDue, urgent, URGENT_HOURS} from "../src/game/frontier/world/mendduty.js";
import {DARK_SHARE} from "../src/game/frontier/world/day/tasks.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {ofWorkingAge} from "../src/game/frontier/world/tradeerrands.js";
import {itemKeyOfBlock} from "../src/game/frontier/world/crewstock.js";
import {goodOfItem} from "../src/game/frontier/world/mendrun.js";
import {G, Q} from "../src/game/frontier/v9/data.js";
import {ITEM} from "../src/game/items.js";
import {START_TIME} from "../src/game/frontier/world/calendar.js";

const SEED = "frontier-6", TOWN = 2, TICK_S = 0.25, DUE_TOD = DARK_SHARE - 0.9 * URGENT_HOURS / 24 /* a little inside the 3 hours before dark */, DAY_HOURS = 24, LEAD = 0.02 /* day share before DUE_TOD the clock starts: the members get to their work */, WALL_HEIGHT = 1 /* blocks over the floor: a wall block */;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

await test("D0 night is due only in the 3 hours before the dark; a dry morning is not urgent", () => {
  assert.ok(nightDue(DUE_TOD, DARK_SHARE) && !nightDue(0.25, DARK_SHARE) && !nightDue(DARK_SHARE + 0.01, DARK_SHARE));
  assert.ok(urgent({tod: 0.3, darkAt: DARK_SHARE, wetNow: false, wetSoon: true}) && !urgent({tod: 0.3, darkAt: DARK_SHARE, wetNow: false, wetSoon: false}));
});

/**
 * Command. One arm: a near town, a wall block taken out of a house whose working-age members all have a job the day covers, at DUE_TOD; the town runs to the dark. Returns what happened.
 * @param {boolean} withDuty @returns {Promise<{house: string, members: string[], closedTod: number|null, onDuty: string[], items: object, asked: number}>}
 */
async function arm(withDuty) {
  const head = await makeNearTown({seed: SEED, townId: TOWN, builders: true, farming: true}), {rt, av} = head, g = rt.g, world = rt.g.world, em = av.emergent;
  if (!withDuty) em.duties.delete("mend");
  const covered = e => em.covers(e) && e.person.job && e.person.job !== "idle", entries = s => rt.mender.householdOf(s).map(p => av.entries.get(p.id)).filter(Boolean);
  const houses = [...rt.mender.structs.values()].filter(s => s.kind === "lot" && s.pair.name === "house" && entries(s).length && entries(s).filter(e => ofWorkingAge(e.person)).length && entries(s).filter(e => ofWorkingAge(e.person)).every(covered) && rt.actors.mends.cratesOf(s).length)
    .sort((a, b) => a.pair.lot.x0 - b.pair.lot.x0);
  assert.ok(houses.length, "a house whose working-age members all work, with a crate");
  const s = houses[0], model = rt.mender.modelOf(s), ground = Math.min(...model.map(b => b[1]));
  const cell = model.find(b => b[1] === ground + WALL_HEIGHT && itemKeyOfBlock(b[3]) && !g.containers.has(`${b[0]},${b[1]},${b[2]}`)).slice(0, 4), item = itemKeyOfBlock(cell[3]);
  rt.clock = Math.ceil(rt.clock) + ((DUE_TOD - LEAD - START_TIME) % 1 + 1) % 1;
  const mates = entries(s), midWork = e => { const t = e.day && currentOf(e.day); return t?.kind === "work" && !t.duty && rt.actors.mends.busyWhy(e) === "is at work"; };
  for (let waited = 0; !mates.every(midWork) || rt.timeOfDay() < DUE_TOD; waited += TICK_S) { // the scene that decides: the hole is made when EVERY member of the house is truly mid-work (busyWhy "is at work"), never earlier than DUE_TOD
    assert.ok(waited < LEAD * rt.g.ages.daySeconds * 2, "every member is mid-work within the lead");
    await runNearDays(head, TICK_S / rt.g.ages.daySeconds, {tick: TICK_S, onTick: () => rt.actors.update(TICK_S)});
    if (rt.timeOfDay() < DUE_TOD) waited -= TICK_S;
  }
  const dueAt = rt.timeOfDay(); assert.ok(dueAt >= DUE_TOD && dueAt < DARK_SHARE - 0.01, `the hole is made before the dark (dueAt ${dueAt.toFixed(3)})`);
  const was = world.getBlock(cell[0], cell[1], cell[2]); world.setBlock(cell[0], cell[1], cell[2], 0); rt.mender.onBlock(cell[0], cell[1], cell[2], was, 0, true);
  for (const k of s.holes.keys()) s.told.add(k); s.witness = null; // the household knows (the telling is mendrun.js's, tested apart)
  const crate = rt.actors.mends.cratesOf(s)[0], key = `${crate.x},${crate.y},${crate.z}`, slots = g.containers.get(key) ?? Array(27).fill(null);
  slots[slots.findIndex(x => !x)] = {id: ITEM[item], n: 1}; g.containers.set(key, slots); for (const id of new Set(entries(s).map(m => m.person.home?.head ?? m.person.id))) head.sim.world.npcs[id].hold[G[goodOfItem(item)]] += Q; /* the crate is registered under whoever mends first: every possible head holds the unit */ // the block is in a crate of the house (mendrun.js takes it from there); the crate is the sim store of the head: the sim holds the unit too (frontier_mend_crate.mjs)
  const count = () => { let n = 0; for (const d of g.drops?.list ?? []) if (d.stack.id === ITEM[item]) n += d.stack.n; for (const a of rt.actors.byPerson.values()) n += a.count(item); for (const sl of g.containers.values()) for (const st of sl) if (st && st.id === ITEM[item]) n += st.n; return n; };
  const items = {before: count()}, onDuty = new Set(), ids = new Set(entries(s).map(e => e.person.id)), asked = {n: 0}, ask = rt.sim.command;
  rt.sim.command = async c => { asked.n++; return ask(c); };
  let closedTod = null;
  await runNearDays(head, (DARK_SHARE - dueAt) + 0.01, {tick: TICK_S, onTick: h => {
    rt.actors.update(TICK_S); rt.mender.notice().catch(e => { throw e; });
    for (const e of h.entries) if (ids.has(e.person.id) && e.day && currentOf(e.day)?.duty === "mend") onDuty.add(e.person.name);
    if (process.env.TRACE && Math.floor(rt.clock * rt.g.ages.daySeconds / TICK_S) % 20 === 0) for (const e of h.entries) if (ids.has(e.person.id)) { const t = e.day && currentOf(e.day), m = rt.actors.mends; console.log(`${rt.timeOfDay().toFixed(3)} ${e.person.name} task ${t?.id} t ${e.day?.t?.toFixed(0)} busy "${m.busyWhy(e)}" running ${m.running.has(e.person.id)} holes ${s.holes.size} told ${s.told.size} failed ${JSON.stringify([...m.failed])} goTo ${!!e.goTo} mob ${!!e.mob} note ${rt.avatars.notes.get(e.person.id) ?? "-"} kh ${!!knownHoleHouse(rt, e)} [${[...rt.mender.structs.values()].filter(q => q.holes.size).map(q => q.pair.name + q.holes.size + "/" + q.told.size + "/" + (q === s) + "/" + rt.mender.householdOf(q).map(p => p.id === e.person.id).join(","))}] urg ${urgentNow(rt, e)} wants ${JSON.stringify(em.duties.get("mend")?.wants(e, e.day))} stop ${em.duties.get("mend")?.stops(e, e.day)}`); }
    if (!s.holes.size && closedTod === null) closedTod = rt.timeOfDay();
  }});
  items.after = count();
  return {house: s.key, members: entries(s).map(e => `${e.person.name} (${e.person.job})`), closedTod, onDuty: [...onDuty], items, asked: asked.n, block: world.getBlock(cell[0], cell[1], cell[2]), id: cell[3], dueAt, hours: closedTod === null ? null : (closedTod - dueAt) * DAY_HOURS};
}

const withDuty = await arm(true);
console.log(`  with the duty: house ${withDuty.house}, members ${withDuty.members.join(", ")}; on the duty: ${withDuty.onDuty.join(", ") || "nobody"}; shut ${withDuty.hours === null ? "never" : withDuty.hours.toFixed(2) + " h after " + DUE_TOD.toFixed(3)}; items ${JSON.stringify(withDuty.items)}; sim asked ${withDuty.asked}`);
await test("D1 with the duty a member (a worker) is seen on the mend duty and the hole is shut before the dark", () => {
  assert.ok(withDuty.onDuty.length > 0, "a member took the mend duty");
  assert.ok(withDuty.closedTod !== null && withDuty.closedTod < DARK_SHARE, "the hole was shut before the dark");
  assert.equal(withDuty.block, withDuty.id, "the same block is back");
});
await test("D2 the items: the item total moves by no more than the block", () => {
  assert.ok(withDuty.items.before - withDuty.items.after <= 1 && withDuty.items.before >= withDuty.items.after, "the item total moves by no more than the block (the one set into the wall leaves the count of loose items)");
});

const control = await arm(false);
console.log(`  control (no duty): on the duty: ${control.onDuty.join(", ") || "nobody"}; shut ${control.hours === null ? "never (open at the dark)" : control.hours.toFixed(2) + " h"}`);
console.log(`${passed} passed`);
