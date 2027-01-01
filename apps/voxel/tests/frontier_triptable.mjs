// The shop-trip table (market18, U15; a MEASURE, not a pass/fail test): on the page's build, per good, how each near shopping trip ended. Why: the far sim clears buy orders at any hour,
// a near buyer needs the seller AT his stall (farm6: 19 of 23 hoe-log buys failed on "nobody is at the stall").
// VALIDITY: BUILD = the page's: createDemoSim("v9", "frontier-6", undefined, demoSettingsOf("v9", "?sim=v9&real=1&hunger=1")), year 100; hunger rate 1 set before the 100 years are stepped; farming on (actor layer),
// runNearDays marks: true; town by rule = the most populous alive town that has a stall listing; DAYS game days; NOTHING granted by hand. A crash of the near code stops the run at the first crash and prints it.
// Trip = one ShopDesk.finish(id, why) (stallbuy.js). Columns: bought | nobody at the stall (the stall was open at the start of the trip: closed: nobody is at the stall / the seller is not about / has died) |
// stall open, not listing it (sold out / nothing listed now) | no coin, tab refused (could not buy, said line mentions coin, tab, afford, dear or owe) | other (pack full, other could-not-buy reasons).
// "no trip" = days a person wanted a good and no stall lists it (the said line "no one sells any"; it names the good only for errands).
// Run: node tests/frontier_triptable.mjs [days=3] [rank=0]   (long: a year-100 sim, then one near town)
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {listsOf} from "../src/game/frontier/v9/stallsync.js";
import {DEMO} from "../src/game/frontier/world/age.js";

const SEED = "frontier-6", TICK_S = 0.25, DAYS = Number(process.argv[2] ?? 3), RANK = Number(process.argv[3] ?? 0) /* 0 = the most populous town that has a stall, 1 = the next ... (a town whose books crash is skipped by the next rank) */;
const ENDS = {bought: /^bought$/, "nobody at the stall": /^closed: (nobody is at the stall|the seller is not about|the seller has died)/, "open, not listing it": /^(sold out|closed: the seller has nothing listed now)/};
const GAME_HOURS_PER_DAY = 24; // the sim day is a 24-hour day (rt.clock is in days)
const NO_COIN =/coin|tab|afford|dear|owe/i;

/**
 * Pure function. The table column a trip's end belongs to.
 * @param {string} why - ShopDesk.finish's why @param {string} said - the "did not buy: ..." words of that trip ("" when none)
 * @returns {string}
 * @example columnOf("could not buy", "went to buy grain from X and did not buy: too dear") // "no coin, tab refused"
 */
function columnOf(why, said) {
  const found = Object.entries(ENDS).find(([, re]) => re.test(why));
  if (found) return found[0];
  return (why === "could not buy" || why === "tab refused") && NO_COIN.test(said) ? "no coin, tab refused" : "other";
}

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
Object.assign(ID.v9, NEAR_SWITCHES, {tabs: settings.tabs, tabHouse: settings.tabs, wantsHeld: settings.tabs});
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const w = sim.world;
const townId = sim.snapshot().towns.filter(t => t.alive !== false && sim.people(t.id).some(p => listsOf(w, w.npcs[p.id]).length)).sort((a, b) => b.pop - a.pop)[RANK]?.id;
if (townId === undefined) throw new Error("no town has a stall listing");

const head = await makeNearTown({seed: SEED, townId, sim, farming: true}), {rt} = head, shop = rt.shop, trips = [], started = new Map() /* person id -> {good, start}: a trip is open from its first target.set (set again every frame) to its finish */;
const setTarget = shop.target.set.bind(shop.target);
shop.target.set = (id, target) => { if (!started.has(id)) started.set(id, {via: typeof target === "object" ? "door" : "stall", good: typeof target === "object" ? target.good : rt.stalls.open.get(target)?.good ?? "?", start: rt.clock}); return setTarget(id, target); };
const finish = shop.finish.bind(shop);
shop.finish = (id, why) => { const said = shop.said.findLast(line => line.includes("did not buy")) ?? "", open = started.get(id); started.delete(id); trips.push({id, via: open?.via, good: open?.good ?? "?", column: columnOf(why, said), why, said, hours: open ? (rt.clock - open.start) * GAME_HOURS_PER_DAY : NaN}); return finish(id, why); };
console.log(`town ${head.town.name} id ${townId} pop ${sim.snapshot().towns.find(t => t.id === townId).pop}, ${DAYS} days`);
let crash = null;
try { await runNearDays(head, DAYS, {tick: TICK_S, marks: true}); } catch (error) { crash = `${error.message.slice(0, 200)} (at clock ${rt.clock.toFixed(2)})`; console.log("CRASH: " + crash); }
const columns = ["bought", "nobody at the stall", "open, not listing it", "no coin, tab refused", "other"], goods = [...new Set(trips.map(t => t.good))].sort();
const median = xs => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)].toFixed(2) : "-"; };
const heads = rt.avatars.entries.size;
console.log(`RIG (the page's sim build, the near harness of match/neartown.js; no real page): ${heads} people in the near town, ${DAYS} game days = ${heads * DAYS} head-days; trips started ${trips.length + started.size} (finished ${trips.length}, still open at the end ${started.size}: "unknown")`);
console.log(["good", ...columns, "all", "median game hours"].join(" | "));
for (const good of [...goods, "ALL"]) {
  const rows = trips.filter(t => good === "ALL" || t.good === good);
  console.log([good, ...columns.map(c => `${rows.filter(t => t.column === c).length} (${median(rows.filter(t => t.column === c).map(t => t.hours))}h)`), rows.length, median(rows.map(t => t.hours))].join(" | "));
}
for (const via of ["stall", "door"]) { const rows = trips.filter(t => t.via === via); console.log(`trips by ${via} (stall = toward a stall that was OPEN when the trip began, so the buyer saw the keeper there; door = following a seller who walks): ${rows.length}, closed (nobody at the stall) ${rows.filter(t => t.column === "nobody at the stall").length}`); }
console.log(`trips per head-day: ${((trips.length + started.size) / (heads * DAYS)).toFixed(3)}; still open at the end by good: ${JSON.stringify([...started.values()].reduce((o, s) => ({...o, [s.good]: (o[s.good] ?? 0) + 1}), {}))}`);
const reasons = {}; for (const t of trips) if ((t.why === "could not buy" || t.why === "tab refused") && t.said) { const r = t.said.replace(/^.*did not buy: /, "").replace(/\d+(\.\d+)?/g, "N").slice(0, 70); reasons[r] = (reasons[r] ?? 0) + 1; }
console.log("did-not-buy reasons (numbers as N):"); for (const [r, n] of Object.entries(reasons).sort((a, b) => b[1] - a[1])) console.log(`  ${n} x ${r}`);
for (const t of trips.filter(t => t.column === "other")) console.log(`other: ${t.good}: ${t.why} / ${t.said.slice(0, 160)}`);
const noTrip = {}; for (const line of shop.said) { const m = line.match(/wants (.+?) and no one sells any|wants food and no one sells any/); if (m) noTrip[m[1] ?? "food"] = (noTrip[m[1] ?? "food"] ?? 0) + 1; }
console.log(`no trip (wanted, no stall lists it): ${JSON.stringify(noTrip)}; crash: ${crash ?? "none"}; clean days ${crash ? "stopped at first crash" : DAYS}`);
