// MEASURE (need4; main's order; invented, not approved by the owner): a whole near town, its natural days 1 to DAYS, the gift rung (world/giftbytie.js) ON against OFF (GIFT=off), nobody set up by hand: the households are marked as the real caller marks them (syncNearMarks).
// Per day: adults hungry at dusk (bar at the sprint level: hunger.js SPRINT_BLOCKED, read at the day's dusk), hungry spells begun and the spells that ended in a rise of the bar (a bite), gifts booked (by the tie of giver to receiver, units, pack_give counted from the command log), refusals with their reasons.
// WRONG (the only asserts): a gifted unit with no booked pack_give, a gift from someone who is no kin or friend (rel must be a tie), a giver below one day of his need is NOT asserted here (frontier_gift does it).
// Run: TOWN=2 SEED=frontier-6 node tests/frontier_giftdays.mjs (Glenrock) ; TOWN=4 node tests/frontier_giftdays.mjs (Dunfell, the default seed); GIFT=off for the BEFORE; RATE=3 for the hunger rate (default 1); DAYS=5. About 30 minutes a run: log with tee into agents/.scratchpad/logs.
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {syncNearMarks} from "../src/game/frontier/match/nearwork.js";
import {SPRINT_BLOCKED} from "../src/game/frontier/world/day/hunger.js";
import {ADULT_AGE} from "../src/game/frontier/world/homes.js";

const TOWN = Number(process.env.TOWN ?? 2), SEED = process.env.SEED, DAYS = Number(process.env.DAYS ?? 5), RATE = Number(process.env.RATE ?? 1), GIFT_ON = process.env.GIFT !== "off", TICK_S = 0.1, STEP_S = 5;
globalThis.__frontierHungerRate = RATE;

const head = await makeNearTown({seed: SEED, townId: TOWN, farming: true}), {rt} = head, DS = rt.g.ages.daySeconds, em = rt.avatars.emergent;
console.log(`near town ${head.town.id} ${head.town.name}: ${head.entries.length} people, day = ${DS} s, hunger rate ${RATE}, gift rung ${GIFT_ON ? "ON" : "OFF"}, ${DAYS} days`);
if (!GIFT_ON) rt.unfed.gift.place = () => null;
const marks = {work: new Set(), eat: new Set(), day: -1}, clock0 = rt.clock, adults = () => [...rt.avatars.entries.values()].filter(e => e.bar && e.person.age >= ADULT_AGE);
const days = Array.from({length: DAYS}, () => ({dusk: new Set(), began: 0, ended: 0, hungryNow: new Set()}));
const dayOf = () => Math.min(DAYS - 1, Math.floor(rt.clock - clock0 + 1e-9));
const cmd0 = head.commandLog.length, day0 = rt.state.snap.day;

for (let s = 0; s < DAYS * DS; s += STEP_S) {
  await runNearDays(head, STEP_S / DS, {tick: TICK_S}); await syncNearMarks(rt, marks);
  const d = days[dayOf()], share = (rt.clock - clock0) % 1;
  for (const e of adults()) {
    const id = e.person.id, hungry = e.bar.hunger <= SPRINT_BLOCKED;
    if (hungry && !d.hungryNow.has(id)) { d.hungryNow.add(id); d.began++; }
    if (!hungry && d.hungryNow.has(id)) { d.hungryNow.delete(id); d.ended++; }
    if (hungry && share >= em.duskAt && share < em.duskAt + STEP_S / DS) d.dusk.add(id); // the first sample of the day at or after dusk
  }
}

const gifts = rt.unfed.gift.gifts, refusals = rt.unfed.gift.refusals, gives = head.commandLog.slice(cmd0).filter(r => r.cmd.kind === "pack_give");
const by = (list, key) => list.reduce((o, x) => ({...o, [key(x)]: (o[key(x)] ?? 0) + (x.units ?? 1)}), {});
days.forEach((d, i) => console.log(`  day ${i + 1}: adults hungry at dusk ${d.dusk.size}; hungry spells begun ${d.began}, ended with a rise of the bar ${d.ended}; gifts ${JSON.stringify(by(gifts.filter(g => g.day - day0 === i), g => g.rel))}; refusals ${JSON.stringify(by(refusals.filter(x => x.day - day0 === i), x => x.why))}`));
console.log(`TOTAL ${head.town.name} rate ${RATE} gift ${GIFT_ON ? "on" : "off"}: adults hungry at dusk per day ${JSON.stringify(days.map(d => d.dusk.size))}; spells begun ${days.reduce((n, d) => n + d.began, 0)}, ended ${days.reduce((n, d) => n + d.ended, 0)}; gifts ${gifts.length} (${gifts.reduce((n, g) => n + g.units, 0)} units) by tie ${JSON.stringify(by(gifts, g => g.rel))}; pack_give booked ${gives.reduce((n, g) => n + g.cmd.qty, 0)} units; refusals ${JSON.stringify(by(refusals, x => x.why))}`);
console.log(`REFUSALS ${JSON.stringify(refusals)}`);
assert.equal(gives.reduce((n, g) => n + g.cmd.qty, 0), gifts.reduce((n, g) => n + g.units, 0), "every gifted unit is booked (pack_give)");
assert.ok(gifts.every(g => g.rel), "every gift is from a tie (kin or friend)");
if (!GIFT_ON) assert.equal(gifts.length, 0, "BEFORE: no gifts");
process.exit(0);
