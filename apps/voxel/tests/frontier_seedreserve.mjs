// The seed reserve is the household's meals until its earliest crop is ripe at the season's growth speed (farm13, theory35 T35-4, fields.js daysToRipe; not approved by the owner: sowing of next year starts at year phase 0).
// Before: reserve = wheat a day x CROP.daysToRipeDry in every season, so in late fall a farmer took the household's winter food out of the larder as seed.
// Real town, page far spec (?real=1, frontier-6, town 0), the near set as the rigs run it. Same town read at two clocks, no day run: early summer, then late fall.
// For each farmer with a larder: summer and fall reserve and what the larder lends as seed (larderStore.has). Behaviour: a farmer whose larder holds more than the summer reserve and less than the fall one lends seed in summer and none in fall.
// Run: node tests/frontier_seedreserve.mjs   Exit code 1 on a failure.
import "../src/game/summon/register.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {ID as SIM} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {foodCellOf} from "../src/game/frontier/match/nearwork.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const SEED = "frontier-6", TOWN = 0, SUMMER = 0.3, LATE_FALL = 0.7, BODY_DAYS = 0.05, GRAIN = "wheat";

const settings = demoSettingsOf("v9", "?sim=v9&real=1");
setBodySettings("v9", settings);
Object.assign(SIM.v9, {stallSync: 1}); SIM.market.on = 1; SIM.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const head = await makeNearTown({seed: SEED, townId: TOWN, sim, farming: true, errands: settings.actors, switches: {nearSpoil: 1, nearCrate: 1}}), fw = head.rt.fieldwork, {rt} = head;
await runNearDays(head, BODY_DAYS, {marks: true}); // bodies exist only once the town has run
const dpy =rt.state.snap.daysPerYear, at = phase => { rt.clock = Math.floor(rt.clock / dpy) * dpy + phase * dpy; };
const farmers = head.entries.filter(e => e.person.job === "farmer" && e.places?.homeLot);
const rows = farmers.map(e => {
  const actor = fw.actorOfPerson(e), cell = foodCellOf(rt, e.places.homeLot).cell, stock = cell ? actor.countAt(cell, GRAIN) : 0, store = fw.larderStore(e, actor);
  at(SUMMER); const summer = fw.seedReserve(e), lendsSummer = store?.has() ?? 0;
  at(LATE_FALL); const fall = fw.seedReserve(e), lendsFall = store?.has() ?? 0;
  return {name: e.person.name, stock, summer, fall, lendsSummer, lendsFall};
});
for (const r of rows) console.log(r.name, JSON.stringify(r));
check(rows.length > 0 && rows.every(r => r.fall > r.summer), `every farmer's reserve is larger in late fall than in early summer (${rows.filter(r => r.fall > r.summer).length} of ${rows.length})`);
check(rows.every(r => r.summer <= Math.ceil(r.fall / 1.5)), "late fall reserve is at least 1.5 times the early summer one (the days to ripe go from about 3.4 to 6.2)");
const holders = rows.filter(r => r.stock > r.summer);
check(holders.length > 0, `farmers exist whose larder holds more than the summer reserve (${holders.length})`);
check(holders.every(r => r.lendsFall === Math.max(0, r.stock - r.fall) && r.lendsFall < r.lendsSummer), `each lends less seed in late fall than in early summer: the larder keeps the days to the first spring crop (${holders.filter(r => r.lendsFall < r.lendsSummer).length} of ${holders.length})`);
check(rows.every(r => r.stock > r.fall || r.lendsFall === 0), `a farmer whose larder holds no more than the fall reserve lends no seed in late fall`);
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all ok");
process.exit(0);
