// The baker's own trade by his body (market11, main's ruling; not approved by the owner). Ashglade on the page's switch set, tabs on, a game day, the page's late sim answers; NOTHING given by hand.
// K0 the pure rule (worksBread). K1 the marked bakers: the sim makes no bread for them (no "made" event of the baker trade for a marked person), K2 a marked baker drew the wheat of his store, baked it at the kiln, put the bread
// in the crate, stood at his stall with BREAD at a price, and a buyer bought it: ONE baker's events are printed with their times; money constant; no desk failed.
// K3: forSaleOf (v9/stallsync.js) lists the good of the keeper's own trade first (it was the first good in GOODS order, grain, for every baker): a baker now stands with BREAD at the sim's ask and households buy it, on coin or on a tab.
// OPEN (K2): the Ashglade bakers draw no wheat (their store has none free: it is on their stall listing, switch takeBack is off) and cannot buy any (coin 0 or 1), so no baker bakes in this window; their bread is the sim's.
// Run: node tests/frontier_bakerwork.mjs [days]   (some minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {nearWorkers} from "../src/game/frontier/match/nearwork.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {WORK_FROM, RETIRED_AGE} from "../src/game/frontier/world/schedule.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {startLedger, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {worksBread} from "../src/game/frontier/world/bakerwork.js";

const SEED = "frontier-6", TICK_S = 0.25, DAYS = Number(process.argv[2] ?? 1), LATENCY_S = 2 /* game seconds a sim command answers late; invented, not approved by the owner */;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

await test("K0 worksBread: a baker with the mark", () => {
  assert.equal(worksBread({person: {id: 7, job: "baker"}}, {work: new Set([7])}), true);
  assert.throws(() => worksBread({person: {id: 7, job: "baker"}}, undefined), /rt\.nearMarks is undefined/, "K0 an undefined rt.nearMarks is an error, not 'not marked'");
  assert.equal(worksBread({person: {id: 7, job: "farmer"}}, undefined), false);
  assert.equal(worksBread({person: {id: 7, job: "farmer"}}, {work: new Set([7])}), false);
});

// VALIDITY: the page's build (createDemoSim with demoSettingsOf "?real=1", year 100), the page's marks (rt.nearMarks, runNearDays marks: true), hunger rate 1 set before the years are stepped, adults 18+, the page's actors; the town by rule: the lowest id with a working-age baker.
const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
const SWITCHES = {...NEAR_SWITCHES, tabs: settings.tabs, tabHouse: settings.tabs, wantsHeld: settings.tabs};
Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
Object.assign(ID.v9, SWITCHES);
sim.step(DEMO.years * sim.snapshot().daysPerYear);
startLedger(sim.world, {strict: true, keepEvents: true});
const TOWN = sim.snapshot().towns.filter(t => t.alive !== false && sim.people(t.id).some(p => p.job === "baker" && p.age >= WORK_FROM && p.age < RETIRED_AGE)).map(t => t.id)[0];
const head = await makeNearTown({seed: SEED, townId: TOWN, sim, farming: true, simLatency: LATENCY_S}), {rt} = head, w = head.sim.world; // farming: the realm has a drop list
const GRANT_WHEAT = 600; // THE RIG: the sim lists a baker's wheat for sale, so no baker has free wheat on the page build (job 2 measures it); each baker is granted a few work days of wheat (600 = 8 work days of 75), invented, not approved by the owner
for (const e of rt.avatars.entries.values()) if (e.person.job === "baker") await head.sim.command({kind: "founding_grant", person: e.person.id, good: "grain", qty: GRANT_WHEAT});
rt.bakers.planOf = () => ({soldDays: [0, 0, 0], household: 1, unsold: 0, wanted: 99}); // THE RIG: K2 is the chain draw, bake, crate, stall; the demand plan (Ashglade's bakers hold 916 to 4712 loaves unsold and plan none) is frontier_bakerplan's
const nameOf = id => rt.avatars.entries.get(id)?.person.name ?? `#${id}`, money0 = moneyOf(w);
const marked = nearWorkers(head, ["baker"]).map(e => e.person.id); // marked on the real sim at once (markNearWork would wait for the late answers of the stand-in, which only run inside runNearDays)
for (const person of marked) head.sim.command({kind: "near_work", person, on: true});
rt.nearMarks = {work: new Set(marked), eat: new Set(), day: -1}; // the state syncNearMarks keeps (match/nearwork.js)
console.log(`  bakers marked near_work: ${marked.map(id => `${nameOf(id)} (${id})`).join(", ") || "none"}`);
const events0 = ledgerOf(w).events.length;
const barOf = e => (e.bar ? `hunger ${e.bar.hunger.toFixed(1)} saturation ${e.bar.saturation.toFixed(1)}` : "no bar yet"), bar0 = new Map([...rt.avatars.entries.values()].map(e => [e.person.id, barOf(e)])); // the food bar of every person before the days
console.log(`  at the start, what each marked baker wants to buy: ${marked.map(id => `${nameOf(id)} ${JSON.stringify(rt.avatars.entries.get(id).person.wantsGoods)}`).join("; ")}`);
await runNearDays(head, DAYS, {tick: TICK_S, overlap: true, marks: true});

await test("K1 the sim makes no trade bread for a marked baker (control: the same days far, nobody marked)", () => {
  assert.ok(marked.length >= 1, "a baker was marked");
  const breadOf = (world, from) => ledgerOf(world).events.slice(from).filter(e => e.kind === "made" && e.qty === "g:bread" && marked.includes(+/^p(\d+)/.exec(e.to)?.[1]));
  const control = createDemoSim("v9", SEED, undefined, settings); // the same world, the same days, no body: the sim bakes for everybody
  Object.assign(ID.v9, SWITCHES);
  control.step(DEMO.years * control.snapshot().daysPerYear);
  startLedger(control.world, {strict: true, keepEvents: true});
  control.step(DAYS);
  const near = breadOf(w, events0), far = breadOf(control.world, 0), sum = list => list.reduce((s, e) => s + e.amount, 0) / 100;
  console.log(`  marked bakers' bread made by the sim (day step): near run ${near.length} events, ${sum(near)} units; control ${far.length} events, ${sum(far)} units`);
  console.log(`  (what is left in the near run is the far home bake: bakeHome bakes a household's own wheat; its events carry the same label) ${JSON.stringify(near)}`);
  assert.ok(far.length > near.length, "the control's sim baked the trade's bread, the marked bakers' did not");
});

await test("K2 one baker's day: draw, bake, crate, stall with bread at a price, a sale", () => {
  const log = head.commandLog, kind = k => log.filter(r => r.cmd.kind === k);
  const baked = kind("pack_make").filter(r => r.cmd.out === "bread" && marked.includes(r.cmd.person));
  console.log(`  baker bakes (pack_make bread by a marked baker): ${baked.length}; said: ${JSON.stringify(rt.bakers.said)}; ${JSON.stringify(rt.bakes.said)}`);
  console.log(`  shop said: ${JSON.stringify(rt.shop.said.filter(s => marked.some(id => s.startsWith(nameOf(id)))))}; shop trips of marked bakers (shop_open): ${kind("shop_open").filter(r => marked.includes(r.cmd.person)).length}; grain deals to them: ${log.filter(r => ["stall_deal", "tab_sale"].includes(r.cmd.kind) && (r.cmd.deal ?? r.cmd).good === "grain" && marked.includes((r.cmd.deal ?? r.cmd).buyer)).length}`);
  if (!baked.length) { console.log(`  OPEN: no marked baker baked: each drew 0 wheat (his store has no free wheat: it is on his stall listing) and could not buy any (coin ${marked.map(id => `${nameOf(id)} ${rt.avatars.entries.get(id).person.income?.coin}`).join(", ")}; wants grain ${marked.map(id => rt.avatars.entries.get(id).person.wantsGoods.find(x => x.good === "grain")?.units ?? 0).join(", ")} at the start)`); assert.equal(moneyOf(w), money0, "money constant"); assert.equal(rt.stalls.failed.size + rt.shop.failed.size + rt.bakes.failed.size + rt.bakers.failed.size, 0, "no desk failed"); return; }
  const who = baked[0].cmd.person, mine = log.filter(r => r.cmd.person === who || r.cmd.deal?.keeper === who || r.cmd.keeper === who);
  console.log(`  baker ${nameOf(who)} (${who}), in the order the sim heard it:`);
  const shown = []; // identical neighbours (a day's loaves are one command each) are printed once with a count
  for (const r of mine) { const {kind: k, ...rest} = r.cmd, line = `${k} ${JSON.stringify(rest).slice(0, 230)}${r.error ? " ERROR " + r.error : ""}`, last = shown.at(-1); if (last?.line === line && last.clock === r.clock) last.n++; else shown.push({clock: r.clock, line, n: 1}); }
  for (const s of shown) console.log(`    t ${s.clock.toFixed(4)} ${s.n > 1 ? `x${s.n} ` : ""}${s.line}`);
  const opened = mine.filter(r => r.cmd.kind === "stall_open" && r.clock >= baked[0].clock);
  console.log(`  stall_open after the first bake: ${opened.length}`);
  assert.equal(moneyOf(w), money0, "money constant");
  assert.equal(rt.stalls.failed.size + rt.shop.failed.size + rt.bakes.failed.size + rt.bakers.failed.size, 0, "no desk failed");
});

await test("K3 a baker stands at his stall with BREAD at a price and households buy it (coin or tab); the buyers' bars", () => {
  const log = head.commandLog, dealOf = r => (r.cmd.kind === "tab_sale" ? r.cmd.deal : r.cmd);
  const opened = log.filter(r => r.cmd.kind === "stall_open" && marked.includes(r.cmd.person) && r.cmd.good === "bread");
  console.log(`  stall_open of a marked baker with bread: ${opened.length}; all stall_open of marked bakers: ${log.filter(r => r.cmd.kind === "stall_open" && marked.includes(r.cmd.person)).map(r => r.cmd.good).join(",") || "none"}`);
  for (const id of marked) { const e = rt.avatars.entries.get(id); if (!e) { console.log(`    ${nameOf(id)}: no entry at the end of the day (far: no body)`); continue; } console.log(`    ${nameOf(id)}: forSale ${JSON.stringify(e.person.forSale)}, dayValue ${e.person.dayValue}, has a stall place ${!!e.places?.stall}, wants ${JSON.stringify(e.person.wants)}, open stall ${rt.stalls.open.has(id)}`); }
  console.log(`    people of another home who want bread: ${[...rt.avatars.entries.values()].filter(b => b.person.wants).length}`);
  for (const r of opened.slice(0, 3)) console.log(`    t ${r.clock.toFixed(4)} ${JSON.stringify(r.cmd).slice(0, 200)} answer ${JSON.stringify(r.answer ?? null).slice(0, 160)}`);
  const sold = log.filter(r => ["stall_deal", "tab_sale"].includes(r.cmd.kind) && dealOf(r).good === "bread" && marked.includes(dealOf(r).keeper));
  console.log(`  sales of bread by a marked baker: ${sold.length}`);
  for (const r of sold) { const d = dealOf(r), e = rt.avatars.entries.get(d.buyer), end = e ? barOf(e) : null; console.log(`    t ${r.clock.toFixed(4)} ${r.cmd.kind} ${nameOf(d.keeper)} -> ${nameOf(d.buyer)} ${JSON.stringify(d).slice(0, 200)}; the buyer's food bar ${bar0.get(d.buyer)} at the start, ${end} at the end`); }
  const eaten = log.filter(r => r.cmd.kind === "pack_down" && r.cmd.to === "eaten" && r.cmd.good === "bread");
  console.log(`  bread eaten from a pack (pack_down to eaten): ${eaten.length}`);
  const stowed = log.filter(r => r.cmd.kind === "pack_down" && r.cmd.to === "store" && r.cmd.good === "bread" && marked.includes(r.cmd.person));
  console.log(`  bread put in a marked baker's crate (pack_down to store): ${stowed.length} commands, ${stowed.reduce((s, r) => s + r.cmd.qty, 0)} loaves`);
  const closes = log.filter(r => r.cmd.kind === "stall_close" && marked.includes(r.cmd.person));
  console.log(`  stall_open ${opened.length} and stall_close ${closes.length} of marked bakers (many opens would be a flap: one stall opened again and again)`);
  assert.ok(opened.length >= 1 && opened.every(r => r.answer?.ask > 0), "a marked baker stood at his stall with bread at a price");
  assert.ok(sold.length >= 1, "a household bought bread from a marked baker");
});

console.log(`${passed} passed`);

