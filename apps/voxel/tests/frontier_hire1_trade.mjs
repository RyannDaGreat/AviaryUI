// Switch hire1, h6 (trade meals): a hand may take the job trader only if his coin covers the trade stake AND the meals of his own round trip on the shortest road (2 x trip days x the cheapest meal posted in his town). NOT APPROVED BY THE OWNER (theory42 T42-1).
// Run: node apps/voxel/tests/frontier_hire1_trade.mjs   (fails on beff475d1 on behaviour: an idle hand with the stake but not the road meals takes trader on his first morning)
import {ID, J, DAYS_PER_YEAR, FOODS, MIND, mealCostOf, applySwitches} from "../src/game/frontier/v9/data.js";
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {JOBS} from "../src/game/frontier/v9/data.js";
import {peopleOf, edgesOf, tripDays} from "../src/game/frontier/v9/sim.js";
import {chooseJob} from "../src/game/frontier/v9/mind.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
const WARM_DAYS = 3.5 * DAYS_PER_YEAR, ADULT_YEARS = 18, HIGH_BELIEF = 1000, RICH = 5000;

/**
 * Command. A warmed-up world with hire1 on; an adult at home of the largest town is idle, believes only trader pays (HIGH_BELIEF, full confidence), and holds `coin`. Returns the world, town, hand and the coin his own round trip needs (2 x shortest trip days x cheapest meal).
 */
function scene(coin) {
  applySwitches(switchSpecOf("v9", settings));
  ID.v9.hire1 = 1;
  const sim = createDemoSim("v9", "frontier-3", undefined, settings), w = sim.world;
  for (let d = 0; d < WARM_DAYS; d++) sim.step(1);
  const t = w.towns.filter(x => x.alive).sort((a, b) => peopleOf(w, b.id).length - peopleOf(w, a.id).length)[0];
  const hand = peopleOf(w, t.id).find(n => n.away < 0 && n.job !== J.trader && (w.day - n.born) / DAYS_PER_YEAR >= ADULT_YEARS);
  const days = Math.min(...edgesOf(w, t.id).map(tripDays)), meal = Math.min(...FOODS.map(g => mealCostOf(t.price[g], g, false)));
  hand.job = J.idle; hand.coin = coin(2 * days * meal); hand.timeShare = 1; hand.fireDay = -1;
  for (let j = 0; j < hand.bp.length; j++) { hand.bp[j] = 0; hand.conf[j] = 1; }
  hand.bp[J.trader] = HIGH_BELIEF;
  return {sim, w, t, hand, trip: 2 * days * meal};
}

// World: the day he is idle with the stake and one coin short of the road meals he does not become a trader; with the road meals in his purse he does.
const poor = scene(trip => MIND.tradeStake + Math.ceil(trip) - 1), rich = scene(trip => MIND.tradeStake + Math.ceil(trip));
check(poor.trip > 1, "setup: the round trip costs more than one coin (" + poor.trip.toFixed(2) + ")");
const pick = s => chooseJob(s.w, s.t, s.hand, JOBS.map(() => 0), peopleOf(s.w, s.t.id))?.j; // the hand's own decision this morning (idle people take the best job they may take)
check(pick(poor) !== J.trader, "world: an idle hand with " + poor.hand.coin + " coin (the stake " + MIND.tradeStake + " and less than the road meals " + poor.trip.toFixed(2) + ") does not choose trader (chose job " + pick(poor) + ")");
check(pick(rich) === J.trader, "world: the same hand with " + rich.hand.coin + " coin (stake and road meals) chooses trader (chose job " + pick(rich) + ")");

// Unit: mayTrade (a dynamic import, so the base fails on behaviour above before it fails on a missing export).
const {mayTrade} = await import("../src/game/frontier/v9/hire1.js");
check(mayTrade(100, 30, 4, 2) === true, "unit: 100 coin covers 30 + 2 x 4 x 2");
check(mayTrade(40, 30, 4, 2) === false, "unit: 40 coin has the stake, not the road meals");
check(mayTrade(500, 30, Infinity, 2) === false, "unit: a town with no road has no trip");

console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);
