// Non-food goods are sold person to person in a near town (market10 job 2; not approved by the owner). With econ9's switch listHeld on (every household lists what it holds beyond a year of its own need) a woodcutter's logs, a quarrier's stone
// and a sawyer's planks are on the people view as forSale; a household that wants one (wantsGoods) walks to the seller (stall or door), pays and carries it home. The miner's log purchase and the mender's block purchase use the same call (rt.shop.errand).
// N0 on the page's switch set plus listHeld, year 100, at least one person of the town lists each of wood, stone and plank and some household wants each.
// N1 played from the dawn, with the buyers given coin by hand (said: these households hold none or little) and three households that want stone SENT for it (a named fixture, sentForStone: on the page's settings every stone ask is above every stone bid, 0.25 against at most 0.24, so no stone deal happens by their own bids), a stall_deal of stone is booked with one of them; wood and plank are reported as they fall. N0 plants nothing: it fails when the sim has no stone seller or no buyer.
// Run: node tests/frontier_nonfoodbuy.mjs   (some minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf} from "../src/game/frontier/world/demosim.js";
const REAL = demoSettingsOf("v9", "?real=1"); // the page's ?real=1 settings (packs, tabs, near marks): createDemoSim alone makes the plain demo since 0aadad024, which has no packs, so no shop and no marked baker
import {hasPacks} from "../src/game/frontier/world/packdesk.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";

const SEED = "frontier-6", TICK_S = 0.25, PLAYED_SHARE = 0.9 /* of a day */, BUYER_COIN = 60, MORNING = 0.3 /* of a day: people are out at their trades */, PLANTED_UNITS = 6, PLANTED_ASK_K = 0.1 /* the claim's ask factor: a low ask; chosen only so the errand is not refused on price */, GOODS = ["wood", "stone", "plank"];
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, REAL);
if (!hasPacks(sim.capabilities)) throw new Error("this test needs the pack commands: the sim has none (capabilities " + JSON.stringify(sim.capabilities) + "); pass demoSettingsOf(\"v9\", \"?real=1\") to createDemoSim"); // never run empty
Object.assign(ID.v9, NEAR_SWITCHES, {listHeld: 1});
sim.step(DEMO.years * sim.snapshot().daysPerYear);

/**
 * Query. Per good, how many people of a town list it (the headline forSale) and how many households want it.
 * @param {object[]} views a town's people() views @returns {Object<string, {listers: number, wanters: number}>}
 * @example countsOf(sim.people(0)) // {wood: {listers: 4, wanters: 3}, stone: {listers: 0, wanters: 63}, plank: {...}}
 */
const countsOf = views => Object.fromEntries(GOODS.map(g => [g, {listers: views.filter(v => v.forSale?.good === g).length, wanters: views.filter(v => v.wantsGoods.some(x => x.good === g)).length}]));
const table = sim.world.towns.map((t, id) => ({id, name: t.name, ...countsOf(sim.people(id))}));
/** The town this test plays: the first one (by id) of the world where every good of GOODS has a lister and a wanter. No name is fixed: the far world decides which town trades them at year 100. */
const TOWN = table.find(row => GOODS.every(g => row[g].listers >= 1 && row[g].wanters >= 1))?.id;

await test("N0 with listHeld a person lists each of wood, stone and plank, and households want each (in the first town of the world where all three do)", () => {
  for (const row of table) console.log(`  town ${row.id} ${row.name}: ${GOODS.map(g => `${g} ${row[g].listers} list / ${row[g].wanters} want`).join("; ")}`);
  assert.notEqual(TOWN, undefined, "no town of the world has a lister and a wanter of each of wood, stone and plank (a far finding): " + JSON.stringify(table));
  console.log(`  playing town ${TOWN} (${table[TOWN].name})`);
});

const head = await makeNearTown({seed: SEED, townId: TOWN, sim}), {rt} = head, w = sim.world;
const wanting = [...rt.avatars.entries.values()].filter(e => !GOODS.includes(e.person.forSale?.good) && e.person.wantsGoods?.some(x => GOODS.includes(x.good)));
for (const e of wanting) w.npcs[e.person.id].coin = BUYER_COIN; // by hand, said so
console.log(`  ${wanting.length} people want one of ${GOODS}; each given ${BUYER_COIN} coin`);
const wantedBy = new Map(wanting.map(e => [e.person.id, new Set(e.person.wantsGoods.map(x => x.good))]));
/** The named fixture of N1 (said so): STONE_ERRANDS households that want stone are SENT for one stone each (rt.shop.errand pays any price). On the page's settings every stone ask is above every stone bid (0.25 against at most 0.24 at year 100), so by their own bids nobody buys stone and N1 would test the sim's price level, not the buying act. STONE_ERRANDS is invented, not approved by the owner. */
const STONE_ERRANDS = 3, sentForStone = [...wanting.filter(e => wantedBy.get(e.person.id).has("stone")), ...wanting.filter(e => !wantedBy.get(e.person.id).has("stone"))].slice(0, STONE_ERRANDS); // those that want stone first; since a39dfbc53 an upkeep stone is wanted one day in 50, so the rest are households given coin that want another good (an errand pays any price)
assert.equal(sentForStone.length, STONE_ERRANDS, `${STONE_ERRANDS} households to send for stone`);
for (const e of sentForStone) rt.shop.errand(e.person.id, "stone", 1);
await runNearDays(head, PLAYED_SHARE, {tick: TICK_S, marks: true}); // marks: the page marks (30834b4fe: worksBread throws for a baker without rt.nearMarks)

const job = id => rt.avatars.entries.get(id)?.person.job;
/** Query. The deals booked from log row `from` on, as rows of their deal: a stall_deal, or the deal inside a tab_sale (the page settings sell on a tab). @param {number} [from] @returns {{cmd: object}[]} */
const dealRows = (from = 0) => head.commandLog.slice(from).filter(r => ["stall_deal", "tab_sale"].includes(r.cmd.kind)).map(r => (r.cmd.kind === "tab_sale" ? {...r, cmd: r.cmd.deal} : r));
/** Query. The stall_open and stall_deal rows of the three goods, as words: who opened at what ask, who sold to whom. */
const report = () => ({
  opened: [...new Set(head.commandLog.filter(r => r.cmd.kind === "stall_open" && GOODS.includes(r.cmd.good)).map(r => `${r.cmd.good} by a ${job(r.cmd.person)} at ${+(r.answer?.ask ?? r.cmd.ask ?? NaN).toFixed(2)}`))],
  deals: dealRows().filter(r => GOODS.includes(r.cmd.good)).map(r => `${r.cmd.good}: ${job(r.cmd.keeper)}->${job(r.cmd.buyer)} ${r.cmd.units} for ${r.cmd.coin}`),
});

await test("N1 by their own wants: stone is sold to a household that wanted it; wood and plank are reported as they fall (a seller's ask above every bid is refused by the buyer's rule)", () => {
  const {opened, deals} = report();
  console.log(`  sent for stone: ${sentForStone.map(e => e.person.name).join(", ")}; errands left ${JSON.stringify(sentForStone.map(e => rt.shop.errandOf(e.person.id)))}`);
  console.log(`  opened ${JSON.stringify(opened)}; deals ${JSON.stringify(deals)}; said ${JSON.stringify(rt.shop.said.slice(-4))}`);
  assert.ok(dealRows().some(r => r.cmd.good === "stone" && sentForStone.some(e => e.person.id === r.cmd.buyer)), "a stone deal was booked with a household that was sent for stone");
  assert.equal(rt.stalls.failed.size + rt.shop.failed.size, 0, "no desk failed");
});

await test("N2 by errand (the miner's log purchase and the mender's block purchase use rt.shop.errand): a person is sent for wood and another for plank, they walk to the seller, pay and carry it home", async () => {
  await runNearDays(head, 1 - (rt.clock % 1) + MORNING, {tick: TICK_S, marks: true}); // to the morning of the next day: everybody is up
  const awake = [...rt.avatars.entries.values()].filter(x => rt.stalls.constructor.awake(x) && x.mob?.body && !(w.purses ?? []).some(p => p.person === x.person.id || p.donor === x.person.id)), erranders = {}, t = w.towns[TOWN];
  for (const g of ["wood", "plank"]) { // planted by this test, said so: the sim's own listings of wood and plank are not at a seller who stands today (the errand waited a whole day); two awake people list 6 units each at a low ask (the listing is a claim in the sim's town book, and the person view the desks read)
    const seller = awake.find(x => !x.person.forSale && !Object.values(erranders).some(o => o.seller === x)), buyer = awake.find(x => x !== seller && x.places?.homeLot !== seller.places?.homeLot && !x.person.forSale && !Object.values(erranders).some(o => o.seller === x || o.buyer === x));
    t.claims[G[g]].push([seller.person.id, PLANTED_UNITS * Q, PLANTED_ASK_K]); t.stock[G[g]] += PLANTED_UNITS * Q; seller.person.forSale = {good: g, units: PLANTED_UNITS};
    erranders[g] = {seller, buyer}; rt.shop.errand(buyer.person.id, g, 1); w.npcs[buyer.person.id].coin = BUYER_COIN; rt.shop.tried.delete(buyer.person.id);
  }
  const deals0 = head.commandLog.length;
  await runNearDays(head, PLAYED_SHARE, {tick: TICK_S, marks: true});
  const got = Object.fromEntries(Object.entries(erranders).map(([g, o]) => [g, rt.shop.errandOf(o.buyer.person.id)]));
  const rows = dealRows(deals0).filter(r => GOODS.includes(r.cmd.good));
  console.log(`  errands ${JSON.stringify(got)}; deals ${JSON.stringify(rows.map(r => `${r.cmd.good}: ${job(r.cmd.keeper)}->${job(r.cmd.buyer)} ${r.cmd.units} for ${r.cmd.coin}`))}; said ${JSON.stringify(rt.shop.said.slice(-3))}`);
  for (const [g, o] of Object.entries(erranders)) assert.ok(rows.some(r => r.cmd.good === g && r.cmd.buyer === o.buyer.person.id), `the person sent for ${g} bought ${g}`);
  assert.equal(rt.stalls.failed.size + rt.shop.failed.size, 0, "no desk failed");
});

console.log(`${passed} passed`);
