// Switch farmSale2 (with hire1 + farmSale): the food work for sale is worth the MARGINAL yield, and the hands at it crowd each other. NOT APPROVED BY THE OWNER (theory seat T45-10 / T45-11).
// Run: node apps/voxel/tests/frontier_hire1_sale2.mjs   (TREE=<abs dir of another worktree> runs the same checks on that tree's code: red on f401dfaa9 on BEHAVIOUR)
//   k1 for-sale hands enter output's H: the grain n hands make for sale in one day is output(H + n) - output(H) (x season x speed), not n x the average
//   k2 a hand in a town with no field site and no fish site has a sale worth 0: his food work no longer beats a hire offer and he makes nothing
import path from "node:path";
const SRC = path.resolve(process.env.TREE ?? new URL("../../..", import.meta.url).pathname, "apps/voxel/src/game/frontier");
const {ID, J, G, Q, FARM_SEASON, DAYS_PER_YEAR, ADULT_AGE, applySwitches} = await import(SRC + "/v9/data.js");
const {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} = await import(SRC + "/world/demosim.js");
const {handSpeed, mainLabor, seasonOf, peopleOf, householdsOf} = await import(SRC + "/v9/sim.js");
const {output, richness} = await import(SRC + "/v9/econ.js");
const {ageOf} = await import(SRC + "/v9/world.js");
const hire1 = await import(SRC + "/v9/hire1.js");
const {mealFloor} = await import(SRC + "/v9/hire.js");

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
const WARM_DAYS = 3.5 * DAYS_PER_YEAR, // half a year past the warm-up: a growing season (FARM_SEASON)
  BELIEF_OVER_FLOOR = 2, RICH = 5000, SALE_HANDS = 4, GRAIN_PRICE = 1e4, HIRE_WAGE = 1; // the posted grain price is far above any day's value: every hand's food work for sale is taken

/**
 * Command. A warmed-up world, hire1 + farmSale + farmSale2 on; SALE_HANDS adults of the largest town who are not farmers, each a builder with no offer, a fed household and a day belief over the meal floor; grain posts GRAIN_PRICE, fish 0.
 */
function scene() {
  applySwitches(switchSpecOf("v9", settings));
  ID.v9.hire1 = 1; ID.v9.farmSale = 1; ID.v9.farmSale2 = 1;
  const sim = createDemoSim("v9", "frontier-3", undefined, settings), w = sim.world;
  for (let d = 0; d < WARM_DAYS; d++) sim.step(1);
  const t = w.towns.filter(x => x.alive).sort((a, b) => peopleOf(w, b.id).length - peopleOf(w, a.id).length)[0];
  const hands = [], fams = new Map();
  for (const fam of householdsOf(w, peopleOf(w, t.id))) {
    for (const m of fam) { m.hold = m.hold.map(() => 0); m.coin = RICH; }
    for (const n of fam) if (hands.length < SALE_HANDS && n.away < 0 && ageOf(w, n) >= ADULT_AGE && n.job !== J.farmer) { hands.push(n); fams.set(n, fam); }
  }
  for (const n of hands) { n.job = J.builder; n.bp[J.builder] = BELIEF_OVER_FLOOR * mealFloor(t); n.timeShare = 1; n.fireDay = -1; }
  t.price[G.grain] = GRAIN_PRICE; t.price[G.fish] = 0;
  return {w, t, hands, fams};
}

// k1: n hands make grain for sale in the same day.
{
  const {w, t, hands, fams} = scene(), season = FARM_SEASON[seasonOf(w.day)], h0 = w.living.reduce((s, m) => s + (m.alive && m.town === t.id && m.job === J.farmer ? mainLabor(m) : 0), 0);
  check(hands.length === SALE_HANDS && richness(t, J.farmer) > 0 && h0 > 0, "k1 setup: " + hands.length + " hands, a field site, " + h0 + " job farmers");
  const g0 = w.ledger.produced[G.grain];
  hands.forEach(n => hire1.ownWork(w, t, n, 1, () => { throw new Error("k1: a hand with a high grain price grew for his household, not for sale"); }, fams.get(n)));
  const made = w.ledger.produced[G.grain] - g0;
  const expected = hands.reduce((s, n, k) => s + Math.floor((output(t, J.farmer, h0 + k + 1) - output(t, J.farmer, h0 + k)) * season * handSpeed(n, J.farmer) * Q), 0);
  const average = hands.reduce((s, n) => s + Math.floor(output(t, J.farmer, h0) / h0 * season * handSpeed(n, J.farmer) * Q), 0);
  check(Math.abs(made - expected) <= hands.length, "k1: the grain " + hands.length + " for-sale hands make is output(H + n) - output(H) (" + made + " vs " + expected + " centi-units)");
  check(Math.abs(made - average) > hands.length, "k1: it is not n x the average yield at H (" + made + " vs " + average + " centi-units)");
  check(hire1.saleLabor?.(w, t, J.farmer) === SALE_HANDS, "k1: the day's for-sale time is in H' (" + hire1.saleLabor?.(w, t, J.farmer) + " days)"); // BASE has no saleLabor: reports a failure
}

// k2: no field site and no fish site: the sale is worth 0, he takes the hire offer and makes nothing.
{
  const {w, t, hands, fams} = scene(), hand = hands[0];
  t.res = {...t.res, fertile: ID.siteMin / 2, fish: ID.siteMin / 2};
  check(richness(t, J.farmer) === 0 && richness(t, J.fisher) === 0, "k2 setup: the town has no field site and no fish site");
  const sale = hire1.saleOffer(w, t, hand, 1);
  check(sale.worth === 0 && sale.noSite === true, "k2: his food work for sale is worth 0 (" + sale.worth + ")");
  check(hire1.saleBeats(w, t, hand, 1, HIRE_WAGE) === false, "k2: it does not beat a hire offer of " + HIRE_WAGE + " coin, so he takes the offer");
  const g0 = w.ledger.produced[G.grain], took = hire1.ownWork(w, t, hand, 1, () => { throw new Error("k2: grew for his household though fed"); }, fams.get(hand));
  check(took === false && w.ledger.produced[G.grain] === g0, "k2: with no offer he idles and makes no grain");
}

console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);
