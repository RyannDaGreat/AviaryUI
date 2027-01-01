// Switch hire1, h5 (own work): a hand with no offer grows food for his household when the household cannot pay for tomorrow's meals, whatever he believes his day is worth. NOT APPROVED BY THE OWNER (theory41 T41-5).
// Run: node apps/voxel/tests/frontier_hire1_own.mjs   (fails on beff475d1 on behaviour: a hand with no offer and a high day belief grows no food, however hungry his household is)
import {ID, J, G, DAYS_PER_YEAR, applySwitches} from "../src/game/frontier/v9/data.js";
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {householdsOf, peopleOf} from "../src/game/frontier/v9/sim.js";
import {ownWork} from "../src/game/frontier/v9/hire1.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
const WARM_DAYS = 3.5 * DAYS_PER_YEAR, // half a year past the warm-up: a growing season (FARM_SEASON), a hand grows grain only then
 HIGH_BELIEF = 1000, RICH = 5000, ADULT_YEARS = 18;

/**
 * Command. A warmed-up world with hire1 on; the hand (an adult at home of the largest household) has job `job`, a day belief of HIGH_BELIEF, and his household holds no food and no coin but `coin` in his purse. No project is ready, so no one offers him a day.
 */
function scene(job, coin) {
  applySwitches(switchSpecOf("v9", settings));
  ID.v9.hire1 = 1;
  const sim = createDemoSim("v9", "frontier-3", undefined, settings), w = sim.world;
  for (let d = 0; d < WARM_DAYS; d++) sim.step(1);
  const t = w.towns.filter(x => x.alive).sort((a, b) => peopleOf(w, b.id).length - peopleOf(w, a.id).length)[0];
  const fam = householdsOf(w, peopleOf(w, t.id)).filter(f => f.some(n => n.away < 0 && (w.day - n.born) / DAYS_PER_YEAR >= ADULT_YEARS)).sort((a, b) => b.length - a.length)[0];
  const hand = fam.find(n => n.away < 0 && (w.day - n.born) / DAYS_PER_YEAR >= ADULT_YEARS);
  for (const m of fam) { m.hold = m.hold.map(() => 0); m.coin = 0; }
  hand.coin = coin; hand.job = job; hand.bp[job] = HIGH_BELIEF; hand.timeShare = 1; hand.fireDay = -1;
  return {sim, w, t, fam, hand};
}

// Unit: ownWork itself, with a recording grow.
for (const [job, name] of [[J.builder, "builder"], [J.trader, "trader"]]) {
  for (const [coin, grows] of [[0, true], [RICH, false]]) {
    const s = scene(job, coin); let calls = 0;
    ownWork(s.w, s.t, s.hand, 1, () => { calls++; return 0; }, s.fam);
    check((calls === 1) === grows, "unit: a " + name + " with a day belief of " + HIGH_BELIEF + " and a household with no meals and " + coin + " coin " + (grows ? "grows food" : "idles (his belief rule stands)") + " (grow calls " + calls + ")");
  }
}

// World: the sim calls ownWork for a builder with no offer; the town makes more grain in a day when the household is short than when it is not. (Not for a trader: a coinless trader at home leaves the same morning on a scouting trip, sim.js scoutGo, and a man on the road does no own work; the trader branch is checked by the unit case above.)
for (const [job, name] of [[J.builder, "builder"]]) {
  const run = coin => { const s = scene(job, coin), g0 = s.w.ledger.produced[G.grain]; s.sim.step(1); return {made: s.w.ledger.produced[G.grain] - g0, job: s.hand.job}; };
  const hungry = run(0), fed = run(RICH);
  check(hungry.job === job && fed.job === job, "setup: the " + name + " keeps his job through the day");
  check(hungry.made > fed.made, "world: the town makes more grain in the day the " + name + "'s household is short than when it holds " + RICH + " coin (" + hungry.made + " vs " + fed.made + " centi-units)");
}

console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);
