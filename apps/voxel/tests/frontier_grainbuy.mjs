// Grain has buyers (market10 job 1; not approved by the owner). On the page no farmer stood with grain: a baker's grain demand is an ordersFor order of kind "input", and goodsWantedIn skipped every food good, so it never reached wantsGoods.
// G0 the pure rules (hungerLines, linesFor, takeFor, pickStall): a baker's input line for grain is a want, tested against its bid; a hungry shopper still buys only what he can eat.
// G1 on the page's own switch set (demosim.js SWITCH_BASE v9: bake, kiln, homeBake ...) at year 100 a baker household's grain order is in the people view (wantsGoods kind "input").
// G2 in that near town a farmer with grain stands, a baker walks to him and buys a lot (stall_deal with the baker as buyer and grain), and the grain is put away at home.
// Run: node tests/frontier_grainbuy.mjs   (some minutes: makes a year-100 sim with the page's switches)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf} from "../src/game/frontier/world/demosim.js";
const REAL = demoSettingsOf("v9", "?real=1&tabs=0&hunger=3"); // the page's ?real=1 settings (packs, tabs, near marks): createDemoSim alone makes the plain demo since 0aadad024, which has no packs, so no shop and no marked baker
import {hasPacks} from "../src/game/frontier/world/packdesk.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {linesFor, hungerLines, takeFor, pickStall} from "../src/game/frontier/world/stallbuy.js";

const SEED = "frontier-6", TICK_S = 0.25, PLAYED_SHARE = 0.45 /* of a day */, BAKER_COIN = 60;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

await test("G0 the pure rules", () => {
  const baker = {wantsGoods: [{good: "grain", units: 200, bid: 0.9, kind: "input"}]};
  assert.deepEqual(hungerLines({wants: {meals: 5, bids: {grain: 0}}}, "grain"), [], "a hungry person with no order for grain does not eat it raw");
  assert.deepEqual(hungerLines({wants: {meals: 5, bids: {bread: 2.6}}}, "bread"), [{units: 2, bid: 2.6}]);
  assert.deepEqual(linesFor(baker, "grain"), [{units: 200, bid: 0.9}], "the baker's input order is a want for grain");
  assert.deepEqual(linesFor({...baker, wants: {meals: 5, bids: {grain: 0}}}, "grain"), [{units: 200, bid: 0.9}], "hungry or not, the baker still wants grain to bake");
  assert.deepEqual(linesFor({}, "grain"), []);
  assert.deepEqual(takeFor(linesFor(baker, "grain"), 0.3, 30, false, "grain"), {qty: 30}, "worth more than it costs: the whole stall's worth up to the want");
  assert.match(takeFor(linesFor(baker, "grain"), 1.5, 30, false, "grain").why, /too dear/, "above the baker's bid: refused");
  assert.equal(pickStall([{id: 1, good: "grain", ask: 0.3, stock: 30}], baker).id, 1);
  assert.equal(pickStall([{id: 1, good: "grain", ask: 0.3, stock: 30}], {wants: {meals: 5, bids: {grain: 0}}}), null, "a hungry person who does not bake is not sold grain");
});

const TABS = process.argv[2] === "tabs"; // node tests/frontier_grainbuy.mjs tabs: tabs on, the bakers' households hold NO coin (nothing given by hand): the baker buys the grain on a tab
const SWITCHES = {...NEAR_SWITCHES, ...(TABS ? {tabs: 1} : {})};
Object.assign(ID.v9, SWITCHES); ID.market.on = 1; ID.market.stores = 1; // the near switches first, then the page's set on top (makeNearTown does not set them when given a sim)
const sim = createDemoSim("v9", SEED, undefined, REAL);
if (!hasPacks(sim.capabilities)) throw new Error("this test needs the pack commands: the sim has none (capabilities " + JSON.stringify(sim.capabilities) + "); pass demoSettingsOf(\"v9\", \"?real=1\") to createDemoSim"); // never run empty
Object.assign(ID.v9, SWITCHES);
sim.step(DEMO.years * sim.snapshot().daysPerYear);

/**
 * Query. A town's bakers who want grain (an order of kind "input") and its people who list grain.
 * @param {object[]} views a town's people() views @returns {{bakers: object[], sellers: object[]}}
 * @example grainIn(sim.people(1)) // {bakers: [3 views], sellers: [5 views]}
 */
const grainIn = views => ({bakers: views.filter(v => v.job === "baker" && v.wantsGoods.some(x => x.good === "grain" && x.kind === "input")), sellers: views.filter(v => v.forSale?.good === "grain")});
const table = sim.world.towns.map((t, id) => { const {bakers, sellers} = grainIn(sim.people(id)); return {id, name: t.name, bakers: bakers.length, sellers: sellers.length}; });
/** The town this test plays: the first one (by id) of the world with a baker who wants grain and a person who lists it. No name is fixed: the far world decides. */
const TOWN = table.find(row => row.bakers >= 1 && row.sellers >= 1)?.id;

await test("G1 on the page's switch set a baker's grain order is in the people view (in the first town of the world with a baker who wants grain and a grain lister)", () => {
  for (const row of table) console.log(`  town ${row.id} ${row.name}: ${row.bakers} bakers want grain, ${row.sellers} list grain`);
  assert.notEqual(TOWN, undefined, "no town of the world has a baker who wants grain and a person who lists it (a far finding): " + JSON.stringify(table));
  const views = sim.people(TOWN), bakers = views.filter(v => v.job === "baker" && v.wantsGoods.some(x => x.good === "grain" && x.kind === "input")), sellers = views.filter(v => v.forSale?.good === "grain");
  console.log(`  town ${TOWN}: ${bakers.length} bakers want grain (${JSON.stringify(bakers.slice(0, 1).map(v => v.wantsGoods.filter(x => x.good === "grain")))}), ${sellers.length} people list grain`);
  assert.ok(bakers.length >= 1, "a baker wants grain");
  assert.ok(sellers.length >= 1, "a person lists grain");
});

const head = await makeNearTown({seed: SEED, townId: TOWN, sim}), {rt} = head;
const wanting = [...rt.avatars.entries.values()].filter(e => e.person.job === "baker" && e.person.wantsGoods?.some(x => x.good === "grain"));
const householdOf = e => [...rt.avatars.entries.values()].filter(x => x.places?.homeLot === e.places?.homeLot);
if (TABS) for (const e of wanting) for (const m of householdOf(e)) head.sim.world.npcs[m.person.id].coin = 0; // no coin in the household: it can only buy on a tab
else for (const e of wanting) head.sim.world.npcs[e.person.id].coin = BAKER_COIN; // by hand, said so: at year 100 these bakers' households hold no coin ("they have no coin; it costs 1 copper"), and a baker with no coin cannot buy: that is the tab's job (market10 job 3), not this test's
console.log(`  bakers wanting grain, given ${BAKER_COIN} coin each: ${wanting.map(e => e.person.name).join(", ")}`);
await runNearDays(head, PLAYED_SHARE, {tick: TICK_S, marks: true}); // the page's marks (worksBread throws for a baker without rt.nearMarks)

await test("G2 a farmer with grain stands and a baker buys a lot of it at his stall or door", () => {
  const dealOf = r => (r.cmd.kind === "tab_sale" ? r.cmd.deal : r.cmd), deals = head.commandLog.filter(r => ["stall_deal", "tab_sale"].includes(r.cmd.kind) && dealOf(r).good === "grain").map(r => ({...dealOf(r), tab: r.cmd.centi})), job = id => rt.avatars.entries.get(id)?.person.job;
  console.log(`  grain deals: ${JSON.stringify(deals.map(d => ({keeper: job(d.keeper), buyer: job(d.buyer), units: d.units, coin: d.coin, tabCenti: d.tab})))}; stall_open grain ${head.commandLog.filter(r => r.cmd.kind === "stall_open" && r.cmd.good === "grain").length}; said ${JSON.stringify(rt.shop.said.slice(-3))}`);
  assert.ok(deals.length >= 1, "a grain deal was booked");
  assert.ok(deals.some(d => job(d.buyer) === "baker"), "a baker bought the grain");
  if (TABS) assert.ok(deals.some(d => job(d.buyer) === "baker" && d.tab > 0), "the baker's household held no coin: part of the price is on a tab (tab_sale with centi)");
  assert.equal(rt.stalls.failed.size + rt.shop.failed.size, 0, "no desk failed");
});

await test("G3 a baker with coin and no wheat buys wheat before noon and bakes the same day (errands come before the stall)", () => {
  const NOON = 0.5 /* of a day */, bakers = new Set(wanting.map(e => e.person.id)), baked = head.commandLog.filter(r => r.cmd.kind === "pack_make" && r.cmd.out === "bread" && bakers.has(r.cmd.person)), first = baked[0];
  console.log(`  bread baked by the bakers who wanted grain: ${baked.length} crafts, the first at t ${first?.clock.toFixed(3)}`);
  assert.ok(first && first.clock - Math.floor(first.clock) < NOON, "a baker baked before noon of the day he bought");
});

console.log(`${passed} passed`);
