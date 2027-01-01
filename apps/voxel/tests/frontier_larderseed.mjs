// Seed comes from the household's own larder before it is bought (farm12, theory34 T34-9, not approved by the owner: reserve = household wheat a day x CROP.daysToRipeDry).
// Before: fieldwork.houseStore read the TOOL cell, the household's grain lies in the LARDER cell (nearwork.js foodCellOf), so a farmer with 44 to 1600 own grain at home was sent to buy seed.
// Real town, page far spec (?real=1, frontier-6, town 0), the near set as the rigs run it (nearSpoil/nearCrate 1), one game day: no farmer whose own larder holds the seed for his bare cells plus the reserve may start a buy errand,
// and at least one such farmer must exist (else the test proves nothing) and must carry grain from the larder into his pack.
// Run: node tests/frontier_larderseed.mjs   Exit code 1 on a failure (about 3 minutes).
import "../src/game/summon/register.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {ID as SIM} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {CROP} from "../src/game/farm/numbers.js";
import {foodCellOf} from "../src/game/frontier/match/nearwork.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const SEED = "frontier-6", TOWN = 0, GAME_DAYS = 1, GRAIN = "wheat";

const settings = demoSettingsOf("v9", "?sim=v9&real=1");
setBodySettings("v9", settings);
Object.assign(SIM.v9, {stallSync: 1}); SIM.market.on = 1; SIM.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const head = await makeNearTown({seed: SEED, townId: TOWN, sim, farming: true, errands: settings.actors, switches: {nearSpoil: 1, nearCrate: 1}}), fw = head.rt.fieldwork, {rt} = head;
const reserveOf = e => Math.ceil(fw.wheatDay(e) * CROP.daysToRipeDry); // as fieldwork.seedReserve, restated so the test runs on code without it
const farmers = head.entries.filter(e => e.person.job === "farmer"), ownLarder = e => { const cell = foodCellOf(rt, e.places.homeLot).cell; return cell ? fw.actorOfPerson(e).countAt(cell, GRAIN) : 0; };
const rich = new Set(), buyers = [], violations = [], carried = new Set(), orig = fw.buySeed.bind(fw);
fw.buySeed = (e, holder, field, units) => {
  const fresh = !rt.shop.activeErrand(e.person.id), out = orig(e, holder, field, units);
  if (fresh && rt.shop.activeErrand(e.person.id)) { buyers.push(e.person.name); if (ownLarder(e) >= units + reserveOf(e)) violations.push(`${e.person.name}: bought ${units} with ${ownLarder(e)} own wheat in his larder`); }
  return out;
};
const larderOf = e => rt.packs.houseFood(e.person.id)?.goods.grain ?? 0; // the pack desk's own share of the larder (stocked at the run's start)
await runNearDays(head, GAME_DAYS, {marks: true, onDay: () => { for (const e of farmers) if (larderOf(e) > reserveOf(e)) { rich.add(e.person.name); if ((fw.packs.get(e.person.id)?.count(GRAIN) ?? 0) + (fw.packs.get(e.person.id)?.count("wheat_seeds") ?? 0) > 0) carried.add(e.person.name); } }});
check(rich.size > 0, `farmers with own larder grain above the reserve exist (${rich.size})`);
check(violations.length === 0, `no buy errand from a household whose own larder holds the seed plus the reserve (${violations.length}: ${violations.join("; ")})`);
check(carried.size > 0, `a farmer with own larder grain carries seed from it into his pack (${[...carried].join(", ")})`);
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all ok");
process.exit(0);
