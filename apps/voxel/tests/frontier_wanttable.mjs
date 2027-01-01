// The want-moment table (market18, U15b and "why every buyer chooses a door"; a MEASURE, not a pass/fail test). For every person-day on which a villager wants something the shop duty can buy
// (food, a listed non-food good, an errand), at the FIRST moment the duty looks (ShopDesk.shopDuty().wants): F = someone of another household in town lists the good, N = an open stall with its keeper
// standing there lists it (ShopDesk.stallsIn), and what came of it: a trip to a stall, a trip to a door seller, or NO trip with the reason (read from the same checks shopDuty makes, in its order).
// Also sampled every tick: how many stalls are open and selling, and how many people hold the "stall" duty.
// VALIDITY: RIG (the page's sim build: createDemoSim("v9", "frontier-6", undefined, demoSettingsOf("v9", "?sim=v9&real=1&hunger=1")), year 100, hunger rate 1 set before the 100 years, farming on, runNearDays marks: true; the near side is
// the match/neartown.js harness, not the real page, so every number is a SIGN). Town by rule = the RANK-th most populous alive town with a stall listing (rank 0 = Dunrime books-crashes at day 1.38: dead man's share). Nothing granted by hand.
// Run: node tests/frontier_wanttable.mjs [days=3] [rank=1]   (long: a year-100 sim, then one near town)
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {listsOf} from "../src/game/frontier/v9/stallsync.js";
import {ShopDesk, listsOfPerson} from "../src/game/frontier/world/stallbuy.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {DEMO} from "../src/game/frontier/world/age.js";

const SEED = "frontier-6", TICK_S = 0.25, DAYS = Number(process.argv[2] ?? 3), RANK = Number(process.argv[3] ?? 1);
const FOODS = ["grain", "fish", "bread"];

/**
 * Query. The goods a person wants the shop duty to buy now: the foods when the household wants food, each listed non-food good, the errand's good.
 * @param {object} e - the person's entry @param {object|undefined} errand @returns {string[]}
 * @example wantedGoods({person: {wants: {meals: 2}, wantsGoods: [{good: "plank"}]}}, undefined) // ["food", "plank"]
 */
const wantedGoods = (e, errand) => [...(e.person.wants ? ["food"] : []), ...(e.person.wantsGoods ?? []).map(x => x.good), ...(errand ? [errand.good] : [])];

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
Object.assign(ID.v9, NEAR_SWITCHES, {tabs: settings.tabs, tabHouse: settings.tabs, wantsHeld: settings.tabs});
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const w = sim.world;
const townId = sim.snapshot().towns.filter(t => t.alive !== false && sim.people(t.id).some(p => listsOf(w, w.npcs[p.id]).length)).sort((a, b) => b.pop - a.pop)[RANK]?.id;
if (townId === undefined) throw new Error("no town at that rank has a stall listing");

const original = ShopDesk.prototype.shopDuty; // the duty is built while the town is made: patch the prototype first
ShopDesk.prototype.shopDuty = function () { const duty = original.call(this); return {...duty, wants: e => countWant(e, duty.wants)}; };
const head = await makeNearTown({seed: SEED, townId, sim, farming: true}), {rt} = head, shop = rt.shop;
const rows = new Map(), seen = new Set();
const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
const listedBy = (e, good) => [...rt.avatars.entries.values()].some(s => s !== e && s.town.id === e.town.id && rt.stalls.alive(s) && listsOfPerson(s.person).some(l => l.units > 0 && (good === "food" ? FOODS.includes(l.good) : l.good === good)) && !(s.person.id === e.person.id));
/**
 * Command. The shop duty's `wants` for one person, counted: at the first look of each person-day that has a want, one row per wanted good (F, N, and the trip or the reason for none). Mutates rows and seen. Returns what `wants` returned.
 * @param {object} e - the person's entry @param {Function} wants - the duty's own wants
 */
function countWant(e, wants) {
  const id = e.person.id, day = shop.day(), errand = shop.activeErrand(id), goods = wantedGoods(e, errand);
  const out = wants(e);
  if (!goods.length) return out;
  const open = shop.stallsIn(e.town.id, e), target = shop.target.get(id), door = typeof target === "object", tripGood = out ? (door ? target.good : open.find(s => s.id === target)?.good) : null;
  const lists = (good, s) => (good === "food" ? FOODS.includes(s.good) : s.good === good);
  for (const good of goods) {
    const row = rows.get(good) ?? rows.set(good, {looks: 0, looksN: 0, wants: 0, F: 0, N: 0, stall: 0, door: 0, none: new Map()}).get(good);
    row.looks++; row.looksN += open.some(s => lists(good, s)) ? 1 : 0; // every look (every frame the duty is asked): the share with an open stall that lists it
    const key = `${id}:${day}:${good}`;
    if (seen.has(key)) continue;
    seen.add(key); // the first look of the person-day for this good is the want moment
    row.wants++; row.F += listedBy(e, good) ? 1 : 0; row.N += open.some(s => lists(good, s)) ? 1 : 0;
    if (tripGood && lists(good, {good: tripGood})) row[door ? "door" : "stall"]++;
    else bump(row.none, out ? "a trip was made for another good" : !listedBy(e, good) ? "nobody lists it" : shop.failed.has(id) ? "failed earlier" : shop.carrying.has(id) ? "carrying goods home" : shop.hungryWithFoodAtHome(e) ? "eats at home (hungry, meal at home)" : shop.tried.get(id) !== undefined && day - shop.tried.get(id) < 1 ? "tried within a day" : "other");
  }
  return out;
}
let sample = {ticks: 0, openSum: 0, anyOpen: 0, dutySum: 0, dutyMax: 0};
const sellerTicks = new Map(); // "good | stall place | hour valued | what he does" -> person-ticks: why a seller of a good does not stand (probe, market19 job 3)
/**
 * Command. One tick of the sellers' census: every person of the town who lists a good with units gets one count under his good and his state (stall place yes/no, dayValue set/unset, his duty or doing, dark). Mutates sellerTicks.
 * @param {object[]} entries - the town's people entries
 */
function countSellers(entries) {
  for (const e of entries) for (const l of listsOfPerson(e.person)) {
    if (!(l.units > 0)) continue;
    const doing = e.day && currentOf(e.day), state = `${l.good} | place ${e.places?.stall ? "yes" : "no"} | dayValue ${e.person.dayValue === undefined ? "unset" : "set"} | ${doing?.duty ?? doing?.kind ?? doing?.name ?? "idle"}${e.bd?.dim ? " (dim)" : ""}`;
    bump(sellerTicks, state);
  }
}
const onTick = h => { countSellers(h.entries); const open = [...rt.stalls.open.values()].filter(r => r.entry && r.entry.mob?.body && r.entry.mob.doing && !r.door).length, duty = h.entries.filter(e => e.day && currentOf(e.day)?.duty === "stall").length; sample = {ticks: sample.ticks + 1, openSum: sample.openSum + open, anyOpen: sample.anyOpen + (open > 0), dutySum: sample.dutySum + duty, dutyMax: Math.max(sample.dutyMax, duty)}; };
console.log(`town ${head.town.name} id ${townId} pop ${sim.snapshot().towns.find(t => t.id === townId).pop}, ${DAYS} days, RIG; people with a stall place: ${head.entries.filter(e => e.places?.stall).length} of ${head.entries.length}`);
let crash = null;
try { await runNearDays(head, DAYS, {tick: TICK_S, marks: true, onTick}); } catch (error) { crash = `${error.message.slice(0, 200)} (at clock ${rt.clock.toFixed(2)})`; console.log("CRASH: " + crash); }
console.log("want | want moments | F (someone lists it) | N (open stall with keeper lists it) | trip to a stall | trip to a door seller | no trip");
for (const [good, r] of [...rows].sort()) console.log(`${good} | ${r.wants} | ${r.F} | ${r.N} (of ${r.looks} looks, ${r.looksN} with an open stall that lists it) | ${r.stall} | ${r.door} | ${[...r.none].map(([why, n]) => `${n} ${why}`).join("; ") || 0}`);
const deals = head.commandLog.filter(r => ["stall_deal", "tab_sale"].includes(r.cmd.kind)).map(r => ({keeper: (r.cmd.deal ?? r.cmd).keeper})), place = r => !!rt.avatars.entries.get(r.keeper)?.places?.stall;
console.log(`per tick (${sample.ticks} ticks): open selling stalls avg ${(sample.openSum / sample.ticks).toFixed(2)}, share of ticks with any open stall ${(sample.anyOpen / sample.ticks).toFixed(3)}; people on the stall duty avg ${(sample.dutySum / sample.ticks).toFixed(2)}, max ${sample.dutyMax}; stall_open commands ${head.commandLog.filter(r => r.cmd.kind === "stall_open").length}; stall_deal ${deals.length} (keeper has a stall place ${deals.filter(place).length}, not ${deals.filter(r => !place(r)).length}) (stall_deal + tab_sale); crash: ${crash ?? "none"}`);
console.log("sellers' census (person-ticks of people who list units): good | stall place | dayValue | what he does");
for (const [state, n] of [...sellerTicks].sort()) console.log(`${state} | ${n}`);
