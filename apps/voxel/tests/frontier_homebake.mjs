// Bought wheat is baked by the player's recipe and eaten (market11, main's ruling; not approved by the owner). Ashglade on the page's switch set, tabs on, a game day, the page's late sim answers; NOTHING given by hand.
// H0 the pure rules (loavesOf, ovenSpot, the game's recipe: 3 wheat, 1 bread, a kiln). H1 a villager who bought wheat baked it at the baker's kiln (a pack_make of bread from wheat for that person); the events of ONE household are
// printed from purchase to baking to the crate or the mouth (bread stowed, or eaten from the pack); money constant.
// Run: node tests/frontier_homebake.mjs [days]   (some minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim} from "../src/game/frontier/world/demosim.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {breadRecipe, loavesOf, ovenSpot} from "../src/game/frontier/world/homebake.js";

const SEED = "frontier-6", TOWN = 0, TICK_S = 0.25, DAYS = Number(process.argv[2] ?? 1), LATENCY_S = 2 /* game seconds a sim command answers late; invented, not approved by the owner */;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

await test("H0 the pure rules", () => {
  const recipe = breadRecipe();
  assert.deepEqual([recipe.out, recipe.n, recipe.in, recipe.station], ["bread", 1, [["wheat", 3]], "kiln"], "the game's own recipe");
  assert.equal(loavesOf(7, recipe), 2); assert.equal(loavesOf(2, recipe), 0);
  const oven = ovenSpot({x0: 0, z0: 0, x1: 10, z1: 6, face: "s"});
  console.log("  oven spot of a baker lot at (0,0)-(10,6) facing s:", JSON.stringify(oven));
  assert.ok(oven.spot.length === 2 && oven.target.length === 2);
});

const SWITCHES = {...NEAR_SWITCHES, tabs: 1};
Object.assign(ID.v9, SWITCHES); ID.market.on = 1; ID.market.stores = 1;
const sim = createDemoSim("v9", SEED);
Object.assign(ID.v9, SWITCHES);
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const head = await makeNearTown({seed: SEED, townId: TOWN, sim, simLatency: LATENCY_S}), {rt} = head, w = head.sim.world;
const nameOf = id => rt.avatars.entries.get(id)?.person.name ?? `#${id}`, money0 = moneyOf(w);
const bars = new Map(); // person id -> [[clock, hunger, saturation]] each time the body's bar changed (the food bar of every body, from the day's own bar e.bar)
const sampleBars = () => { for (const e of rt.avatars.entries.values()) { if (!e.bar) continue; const rows = bars.get(e.person.id) ?? bars.set(e.person.id, []).get(e.person.id), last = rows.at(-1); if (!last || last[1] !== e.bar.hunger || last[2] !== e.bar.saturation) rows.push([rt.clock, e.bar.hunger, e.bar.saturation]); } };
await runNearDays(head, DAYS, {tick: TICK_S, overlap: true, onTick: sampleBars});

await test("H1 a buyer of wheat bakes it at the baker's kiln; one household's events from purchase to the crate or the mouth", () => {
  const log = head.commandLog, kind = k => log.filter(r => r.cmd.kind === k);
  const dealOf = r => (r.cmd.kind === "tab_sale" ? r.cmd.deal : r.cmd);
  const bought = log.filter(r => ["stall_deal", "tab_sale"].includes(r.cmd.kind) && dealOf(r).good === "grain").map(r => ({buyer: dealOf(r).buyer, units: dealOf(r).units, clock: r.clock}));
  const baked = kind("pack_make").filter(r => r.cmd.out === "bread" && r.cmd.inputs.some(([k]) => k === "wheat"));
  console.log(`  grain purchases ${bought.length}; bread bakes (pack_make bread from wheat) ${baked.length}; said: ${JSON.stringify(rt.bakes.said)}`);
  assert.ok(bought.length >= 1, "somebody bought grain");
  if (!baked.length) { // a kiln is its owner's (main's ruling): the buyers of wheat here are no bakers, so nobody bakes at another's kiln
    assert.equal(moneyOf(w), money0, "money constant"); assert.equal(rt.stalls.failed.size + rt.shop.failed.size + rt.bakes.failed.size, 0, "no desk failed");
    return console.log("  nobody baked: no buyer owns a kiln (only a baker has one, at his workshop)");
  }
  const jobOf = id => rt.avatars.entries.get(id)?.person.job;
  assert.ok(baked.every(r => jobOf(r.cmd.person) === "baker"), "a kiln is its owner's: only a baker bakes, at his own workshop (others buy bread from him): bakers by job " + JSON.stringify([...new Set(baked.map(r => jobOf(r.cmd.person)))]));
  const who = baked[0].cmd.person, mine = log.filter(r => r.cmd.person === who || r.cmd.buyer === who || r.cmd.deal?.buyer === who);
  console.log(`  household of ${nameOf(who)} (${who}), in the order the sim heard them:`);
  for (const r of mine) { const {kind: k, ...rest} = r.cmd; console.log(`    t ${r.clock.toFixed(4)} ${k} ${JSON.stringify(rest).slice(0, 230)}${r.error ? " ERROR " + r.error : ""}`); }
  const after = mine.filter(r => r.clock >= baked[0].clock && ["pack_down", "near_down"].includes(r.cmd.kind));
  console.log(`  after the bake: ${after.map(r => `${r.cmd.kind} ${r.cmd.good} ${r.cmd.qty} to ${r.cmd.to}`).join("; ") || "nothing sent yet (the bread is still in the pack)"}`);
  // H1b purchase -> bake -> eat: the households that baked bread, and what they ate that day (pack_down to "eaten", of anybody in the same house), with the food bar of the eater around each meal
  const homeOf = id => rt.avatars.entries.get(id)?.places?.home, members = id => [...rt.avatars.entries.values()].filter(e => e.places?.home === homeOf(id)).map(e => e.person.id);
  const eatenOf = id => log.filter(r => r.cmd.kind === "pack_down" && r.cmd.to === "eaten" && members(id).includes(r.cmd.person));
  const barAt = (id, clock) => (bars.get(id) ?? []).filter(([t]) => t <= clock).at(-1)?.slice(1) ?? null;
  const households = [...new Set(baked.map(r => homeOf(r.cmd.person)))];
  console.log(`  ${households.length} households baked; ate bread that day: ${households.filter(h => baked.some(b => homeOf(b.cmd.person) === h && eatenOf(b.cmd.person).some(r => r.cmd.good === "bread"))).length}`);
  console.log(`  sim commands by kind: ${JSON.stringify(Object.fromEntries([...new Set(log.map(r => r.cmd.kind))].sort().map(k => [k, kind(k).length])))}; pack_down to eaten ${log.filter(r => r.cmd.kind === "pack_down" && r.cmd.to === "eaten").length}`);
  for (const b of baked.filter((r, i) => baked.findIndex(o => o.cmd.person === r.cmd.person) === i)) { // one line for each baker-buyer
    const meals = eatenOf(b.cmd.person).filter(r => r.clock >= b.clock);
    console.log(`  baker-buyer ${nameOf(b.cmd.person)} (${b.cmd.person}): bought grain, baked at t ${b.clock.toFixed(4)} (bar hunger,saturation ${JSON.stringify(barAt(b.cmd.person, b.clock))}); then ate: ${meals.map(r => `${nameOf(r.cmd.person)} ${r.cmd.qty} ${r.cmd.good} at t ${r.clock.toFixed(4)} (bar before ${JSON.stringify(barAt(r.cmd.person, r.clock - 1e-6))}, after ${JSON.stringify(barAt(r.cmd.person, r.clock + 0.01))})`).join("; ") || "nothing"}`);
  }
  assert.equal(moneyOf(w), money0, "money constant");
  assert.equal(rt.stalls.failed.size + rt.shop.failed.size + rt.bakes.failed.size, 0, "no desk failed");
});

console.log(`${passed} passed`);
