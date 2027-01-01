// wheat1 (T46-6, switch wheatKiln, not approved by the owner): wheat is meals only in a household that owns a kiln and bakes by the value test; baking takes adult time; kilns are built by the value test.
// Run: node tests/frontier_wheat1.mjs   (RED on master: the switch and kilnown.js do not exist there)
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {SWITCH_BASE} from "../src/game/frontier/world/demosettings.js";
import {ID, G, Q, DAYS_PER_YEAR, applySwitches, mealsPerUnit, ADULT_AGE} from "../src/game/frontier/v9/data.js";
import {KILN_SECONDS_PER_LOAF} from "../src/game/frontier/v9/goods_table.js";
import {CRAFT_SECONDS} from "../src/game/actor/actor.js";
import {loafCosts, kilnPays, kilnCostOf, bakeCapLoaves, daysLeftOf, BAKE_MINUTES} from "../src/game/frontier/v9/kilnown.js";
import {deathHazard, ageOf} from "../src/game/frontier/v9/world.js";
import {householdsOf} from "../src/game/frontier/v9/sim.js";
import {heldMeals, heldOf} from "../src/game/frontier/v9/goods.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const sum = xs => xs.reduce((s, x) => s + x, 0);

check(KILN_SECONDS_PER_LOAF === CRAFT_SECONDS, "one source: the far's bake seconds per loaf equal the near actor's craft seconds (" + CRAFT_SECONDS + ")");
const costs = {wheatPrice: 0.5, wheatPerLoaf: 3, walkMin: 0, bakeMin: BAKE_MINUTES, vMin: 1};
check(loafCosts({...costs, breadPrice: 5}).bakeAtHome === true, "value test: bread dear (5 v 1.6): bake");
check(loafCosts({...costs, breadPrice: 1}).bakeAtHome === false, "value test: bread cheap (1 v 1.6): buy");
const K = kilnCostOf({rubble: 8, rubblePrice: 2, buildMin: BAKE_MINUTES, vMin: 1});
check(kilnPays({saving: 0.5, loavesPerDay: 2, daysLeft: 100, kilnCost: K}) && !kilnPays({saving: 0.5, loavesPerDay: 2, daysLeft: 10, kilnCost: K}) && !kilnPays({saving: -1, loavesPerDay: 2, daysLeft: 1e6, kilnCost: K}), "kiln built only when saving x loaves x days covers the cost");
check(bakeCapLoaves([0, 0.5]) === 1.5 * 720 / KILN_SECONDS_PER_LOAF && bakeCapLoaves([1, 1]) === 0, "bake cap: the adults' time left at 4 s a loaf; a spent day bakes nothing");
check(daysLeftOf(20, deathHazard, DAYS_PER_YEAR) > daysLeftOf(60, deathHazard, DAYS_PER_YEAR), "days left falls with age");

const settings = demoSettingsOf("v9", "?real=1");
setBodySettings("v9", {...settings, actors: null});
SWITCH_BASE.v9 += ",wheatKiln=1,ledger=1";
applySwitches(switchSpecOf("v9", settings));
check(ID.v9.wheatKiln === 1, "switch wheatKiln=1 is effective");
const sim = createDemoSim("v9", "frontier-1", undefined, settings), w = sim.world;
const coin0 = sum(w.npcs.map(n => n.coin)), out0 = w.outside;
let bad3 = 0, overTime = 0, kilnHouseholdDays = 0, noKilnWheatDays = 0, bakedLoaves = 0;
for (let d = 0; d < 20 * DAYS_PER_YEAR; d++) {
  const made0 = w.ledger.produced[G.bread];
  sim.step(1);
  bakedLoaves += w.ledger.produced[G.bread] - made0;
  const people = w.living.filter(n => n.alive);
  for (const n of people) if ((n.bakeShare ?? 0) > 1 + 1e-9) overTime++; // baking never takes more than the adults' whole day
  for (const fam of householdsOf(w, people)) {
    const edible = heldOf(fam, G.bread) / Q * mealsPerUnit(G.bread) + heldOf(fam, G.fish) / Q * mealsPerUnit(G.fish);
    if (fam.some(n => n.kiln)) kilnHouseholdDays++;
    else { if (heldOf(fam, G.grain) > 0) noKilnWheatDays++; if (Math.abs(heldMeals(fam) - edible) > 1e-6) bad3++; }
  }
}
check(bad3 === 0 && noKilnWheatDays > 0, "f3: wheat counted as meals in a household with no kiln = 0 on every day (" + noKilnWheatDays + " household-days held wheat with no kiln)");
check(overTime === 0, "a household's bake time never exceeds its adults' day");
check((w.kilnsBuilt ?? 0) > 0 && sum(Object.values(w.kilnAt)) === w.kilnsBuilt, "kilns were built by the value test: " + w.kilnsBuilt + ", all in w.kilnAt");
check(kilnHouseholdDays > 0 && bakedLoaves > 0, "kiln households baked loaves (" + (bakedLoaves / Q).toFixed(0) + ")");
const total = sum(w.npcs.map(n => n.coin)) + sum((w.pools ?? []).map(p => p.coin)) + sum(w.towns.map(t => (t.coinGround || 0) + (t.treasury || 0) + sum(t.bounties.map(b => b.escrow || 0)) + sum(t.projects.map(p => p.coin || 0))));
const residual = total - coin0 - (w.minted ?? 0) + (w.outside - out0);
check(Math.abs(residual) < 1e-6, "coin residual 0 (" + residual + ")");
process.exit(failed ? 1 : 0);
