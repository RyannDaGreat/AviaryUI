// Switch farmSale (with hire1): food work for sale is an offer a hand weighs beside his hire offers: his yield per day x the price posted in his town, taken by the same value test (wage >= dayValue). NOT APPROVED BY THE OWNER (theory seat T43-5 cause).
// Run: node apps/voxel/tests/frontier_hire1_sale.mjs   (fails on BASE with hire1 on: a builder with no offer, a fed household and a day belief above the meal floor idles whatever grain sells for)
import {ID, J, G, DAYS_PER_YEAR, applySwitches} from "../src/game/frontier/v9/data.js";
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {householdsOf, peopleOf, handGrow, handUnits} from "../src/game/frontier/v9/sim.js";
import * as hire1 from "../src/game/frontier/v9/hire1.js";
import {dayValue, mealFloor} from "../src/game/frontier/v9/hire.js";

const {ownWork} = hire1, saleBeats = (...a) => { if (!hire1.saleBeats) return null; return hire1.saleBeats(...a); }; // BASE has no saleBeats: that check then reports a failure instead of the whole file dying on an import
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
const WARM_DAYS = 3.5 * DAYS_PER_YEAR, // half a year past the warm-up: a growing season (FARM_SEASON), a hand grows grain only then
 BELIEF_OVER_FLOOR = 2, RICH = 5000, ADULT_YEARS = 18, PRICE_OVER_DAY = 20; // the posted grain price is PRICE_OVER_DAY times what makes his yield worth his day

/**
 * Command. A warmed-up world with hire1 on and farmSale `sale`; the hand (an adult at home of the largest household) is a builder whose day belief is BELIEF_OVER_FLOOR meal floors; his household holds no food and RICH coin, so it is fed and he has no offer.
 * The town posts grain at `grainPrice(ask, units)` and fish at 0.
 */
function scene(sale, grainPrice) {
  applySwitches(switchSpecOf("v9", settings));
  ID.v9.hire1 = 1; ID.v9.farmSale = sale;
  const sim = createDemoSim("v9", "frontier-3", undefined, settings), w = sim.world;
  for (let d = 0; d < WARM_DAYS; d++) sim.step(1);
  const t = w.towns.filter(x => x.alive).sort((a, b) => peopleOf(w, b.id).length - peopleOf(w, a.id).length)[0];
  const fam = householdsOf(w, peopleOf(w, t.id)).filter(f => f.some(n => n.away < 0 && (w.day - n.born) / DAYS_PER_YEAR >= ADULT_YEARS)).sort((a, b) => b.length - a.length)[0];
  const hand = fam.find(n => n.away < 0 && (w.day - n.born) / DAYS_PER_YEAR >= ADULT_YEARS);
  for (const m of fam) { m.hold = m.hold.map(() => 0); m.coin = RICH; }
  hand.job = J.builder; hand.bp[J.builder] = BELIEF_OVER_FLOOR * mealFloor(t); hand.timeShare = 1; hand.fireDay = -1;
  const units = handUnits(w, t, hand, "farmer");
  t.price[G.grain] = grainPrice(dayValue(hand, t), units); t.price[G.fish] = 0;
  return {sim, w, t, fam, hand, units};
}
const high = (ask, units) => PRICE_OVER_DAY * ask / units, none = () => 0;

// Unit: ownWork itself.
for (const [name, sale, price, makes] of [["a posted grain price above his day value per unit", 1, high, true], ["a posted grain price of 0", 1, none, false], ["a high grain price but the switch off", 0, high, false]]) {
  const s = scene(sale, price), g0 = s.w.ledger.produced[G.grain], h0 = s.hand.hold[G.grain];
  check(s.units > 0, "setup (" + name + "): the hand has a field to farm (" + s.units.toFixed(2) + " units a day)");
  const took = ownWork(s.w, s.t, s.hand, 1, handGrow, s.fam);
  check(took === makes, "unit: with " + name + " a fed idle builder " + (makes ? "farms for sale" : "idles") + " (ownWork returned " + took + ")");
  check((s.w.ledger.produced[G.grain] > g0) === makes && (s.hand.hold[G.grain] > h0) === makes, "unit: with " + name + " what he made is " + (makes ? "booked and in his store" : "nothing") + " (" + (s.w.ledger.produced[G.grain] - g0) + " centi-units)");
}

// Unit: a hire offer that pays less than his food work is declined, one that pays more is not.
{
  const s = scene(1, high), ask = dayValue(s.hand, s.t);
  check(saleBeats(s.w, s.t, s.hand, 1, ask) === true && saleBeats(s.w, s.t, s.hand, 1, 1e9) === false, "unit: saleBeats is true for an offer at his day value and false for an offer above his food work's worth");
}

// World: the town makes more grain in the day when grain sells high than when it posts 0 (the market may move the price in the day, so the price is far above the line).
{
  const run = (price) => { const s = scene(1, price), g0 = s.w.ledger.produced[G.grain]; s.sim.step(1); return s.w.ledger.produced[G.grain] - g0; };
  const hi = run(high), lo = run(none);
  check(hi > lo, "world: the town makes more grain in the day a builder with no offer can sell it high than when grain posts 0 (" + hi + " vs " + lo + " centi-units)");
}

console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);
