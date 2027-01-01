// wheat2 (T46-6, switch wheatKiln, not approved by the owner): BEHAVIOUR test through the public sim API only. It imports nothing from kilnown.js, so it runs on master too.
// Rule: a household that owns no kiln (no baker among its adults, none in its house) counts NO wheat as meals (f3), and baking never takes more than the adults' whole day.
// Run: node tests/frontier_wheat2.mjs   RED on master (the switch does nothing there, heldMeals counts the wheat of a kiln-less household), GREEN with the rule.
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {SWITCH_BASE} from "../src/game/frontier/world/demosettings.js";
import {ID, G, Q, J, DAYS_PER_YEAR, applySwitches, mealsPerUnit, ADULT_AGE} from "../src/game/frontier/v9/data.js";
import {ageOf} from "../src/game/frontier/v9/world.js";
import {householdsOf, poolsOf} from "../src/game/frontier/v9/sim.js";
import {heldMeals, heldOf} from "../src/game/frontier/v9/goods.js";

const YEARS = 10, SEED = "frontier-1";
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const settings = demoSettingsOf("v9", "?real=1");
setBodySettings("v9", {...settings, actors: null});
SWITCH_BASE.v9 += ",ledger=1";
applySwitches(switchSpecOf("v9", settings));
ID.v9.wheatKiln = 1; // set directly: on master the name is unknown to applySwitches and the flag is never read; with the rule it is the switch itself
const sim = createDemoSim("v9", SEED, undefined, settings), w = sim.world;

/** Query. Does this household own a kiln, from game facts only: a baker among its adults, or a kiln in its house (w.kilnAt, absent on master = none). */
const ownsKiln = (fam, w) => {
  const n = fam[0], key = n.home >= 0 && n.homeTown >= 0 ? n.homeTown + ":" + n.home : null;
  return fam.some(m => m.job === J.baker && ageOf(w, m) >= ADULT_AGE) || (key !== null && (w.kilnAt?.[key] ?? 0) > 0);
};

let noKilnWheatDays = 0, wheatAsMeals = 0, overTime = 0;
for (let d = 0; d < YEARS * DAYS_PER_YEAR; d++) {
  sim.step(1);
  const people = w.living.filter(n => n.alive);
  for (const n of people) if ((n.bakeShare ?? 0) > 1 + 1e-9) overTime++;
  for (const t of w.towns) if (t.alive) poolsOf(w, people.filter(n => n.town === t.id)); // the day's pools are built (with the rule: each household's kiln flag is set) from the state after the step, as the next day's meals see it
  for (const fam of householdsOf(w, people)) {
    if (ownsKiln(fam, w) || heldOf(fam, G.grain) <= 0) continue;
    noKilnWheatDays++;
    const edible = heldOf(fam, G.bread) / Q * mealsPerUnit(G.bread) + heldOf(fam, G.fish) / Q * mealsPerUnit(G.fish);
    if (Math.abs(heldMeals(fam) - edible) > 1e-6) {
      if (++wheatAsMeals <= 3) console.log("  offender day", d, fam.map(m => ({age: ageOf(w, m), job: m.job, kiln: m.kiln, home: m.homeTown + ":" + m.home})), "kilnAt", JSON.stringify(w.kilnAt ?? null));
    }
  }
}
check(noKilnWheatDays > 0, "households with no kiln did hold wheat (" + noKilnWheatDays + " household-days)");
check(wheatAsMeals === 0, "f3: wheat of a household with no kiln counted as meals on " + wheatAsMeals + " household-days (must be 0)");
check(overTime === 0, "baking never takes more than the adults' whole day (" + overTime + " person-days over)");
process.exit(failed ? 1 : 0);
