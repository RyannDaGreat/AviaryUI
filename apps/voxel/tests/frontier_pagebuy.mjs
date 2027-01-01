// Villagers buy on the page's own path (market11 job 1; not approved by the owner). v9page's day run (tabs OFF, nothing given by hand, town 0 Ashglade, hunger 3, packs 1, emergent all, nearWork, nearEat):
// every shopping trip ended "could not buy" ("the stall closed (holds no coin)", "holds 5 copper coin"). This test plays that day and prints every trip's end and the reason.
// P0 (arg "tabs" or "notabs", default tabs): one game day of town 0 on the page's switch set, tabs on or off. With tabs on, at least one shopping trip ends in a purchase (stall_deal or tab_sale with a villager buyer).
// Run: node tests/frontier_pagebuy.mjs [tabs|notabs] [days]   (some minutes: makes a year-100 sim with the page's switches)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf} from "../src/game/frontier/world/demosim.js";
const REAL = demoSettingsOf("v9", "?real=1"); // the page's ?real=1 settings (packs, tabs, near marks): createDemoSim alone makes the plain demo since 0aadad024, which has no packs, so no shop and no marked baker
import {hasPacks} from "../src/game/frontier/world/packdesk.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {SPRINT_BLOCKED} from "../src/game/frontier/world/day/hunger.js";

const SEED = "frontier-6", TOWN = 0 /* Ashglade, the page's town */, TICK_S = 0.25;
const MODE = process.argv[2] ?? "tabs", DAYS = Number(process.argv[3] ?? 1), LATENCY_S = Number(process.argv[4] ?? 2) /* game seconds a sim command answers late: the page's worker round trip; invented, not approved by the owner; 0 = the old synchronous harness */;
const SWITCHES = {...NEAR_SWITCHES, ...(MODE === "tabs" ? {tabs: 1} : {})};
Object.assign(ID.v9, SWITCHES); ID.market.on = 1; ID.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, REAL);
if (!hasPacks(sim.capabilities)) throw new Error("this test needs the pack commands: the sim has none (capabilities " + JSON.stringify(sim.capabilities) + "); pass demoSettingsOf(\"v9\", \"?real=1\") to createDemoSim"); // never run empty
Object.assign(ID.v9, SWITCHES);
sim.step(DEMO.years * sim.snapshot().daysPerYear);

const head = await makeNearTown({seed: SEED, townId: TOWN, sim, simLatency: LATENCY_S}), {rt} = head;
const nameOf = id => rt.avatars.entries.get(id)?.person.name ?? `#${id}`;
const people = () => [...rt.avatars.entries.values()], hungry = () => people().filter(e => e.bar && e.bar.hunger <= SPRINT_BLOCKED).length, wantFood = () => people().filter(e => e.person.wants).length, bakers = () => people().filter(e => e.person.job === "baker").map(e => `${e.person.name} (lists ${JSON.stringify(e.person.forSale)}, coin ${head.sim.world.npcs[e.person.id].coin}, doing ${e.mob?.doing})`);
console.log(`mode ${MODE}, ${DAYS} day(s), town ${TOWN}: ${rt.avatars.entries.size} people, hungry (bar at or under ${SPRINT_BLOCKED}) ${hungry()}, households wanting food ${wantFood()}; bakers: ${JSON.stringify(bakers())}`);
const COIN_FOR_A_DAY = 1 /* copper: a day's grain at the page's asks costs less than this; theory12 PB1 split C (can pay) / Z (cannot); invented, not approved by the owner */, holderCoin = e => head.sim.world.npcs[e.person.id].coin, hungryHouseholds = people().filter(e => e.person.wants).map(e => ({id: e.person.id, name: e.person.name, coin: holderCoin(e)}));
await runNearDays(head, DAYS, {tick: TICK_S, overlap: LATENCY_S > 0, marks: true /* the page marks (30834b4fe: worksBread throws for a baker without rt.nearMarks) */});

const dealOf = r => (r.cmd.kind === "tab_sale" ? r.cmd.deal : r.cmd);
const deals = head.commandLog.filter(r => ["stall_deal", "tab_sale"].includes(r.cmd.kind)).map(r => ({...dealOf(r), tab: r.cmd.centi}));
const ends = {}; for (const why of rt.shop.over.values()) ends[why] = (ends[why] ?? 0) + 1;
console.log(`at the end: hungry ${hungry()}, households wanting food ${wantFood()}; bakers: ${JSON.stringify(bakers())}`);
console.log(`trip ends: ${JSON.stringify(ends)}`);
console.log(`stall_open ${head.commandLog.filter(r => r.cmd.kind === "stall_open").length}; deals ${deals.length}: ${JSON.stringify(deals.map(d => ({keeper: nameOf(d.keeper), buyer: nameOf(d.buyer), good: d.good, units: d.units, coin: d.coin, tabCenti: d.tab})))}`);
const foodDeals = deals.filter(d => ["grain", "bread", "fish"].includes(d.good)), stillWanting = new Set(people().filter(e => e.person.wants).map(e => e.person.id));
for (const [group, test] of [["C (coin for a day of grain)", h => h.coin >= COIN_FOR_A_DAY], ["Z (less)", h => h.coin < COIN_FOR_A_DAY]]) {
  const members = hungryHouseholds.filter(test), bought = members.filter(h => foodDeals.some(d => d.buyer === h.id)), left = members.filter(h => stillWanting.has(h.id));
  console.log(`${group}: ${members.length} households wanted food at the start; ${bought.length} bought; ${left.length} still want food at the end: ${JSON.stringify(left.map(h => ({name: h.name, coin: h.coin, job: rt.avatars.entries.get(h.id).person.job, listsOwn: JSON.stringify(rt.avatars.entries.get(h.id).person.forSale), carryingHome: rt.shop.carrying.has(h.id), bought: foodDeals.filter(d => d.buyer === h.id).map(d => d.units), doing: rt.avatars.entries.get(h.id).mob?.doing, said: rt.shop.said.filter(s => s.startsWith(h.name)).map(s => s.replace(h.name, ""))})))}`);
}
for (const line of rt.shop.said) console.log(`  said: ${line}`);
if (MODE === "tabs") assert.ok(deals.some(d => d.buyer !== d.keeper), "a villager bought: a shopping trip ended in a purchase");
assert.equal(rt.stalls.failed.size + rt.shop.failed.size, 0, "no desk failed");
console.log("1 passed");
