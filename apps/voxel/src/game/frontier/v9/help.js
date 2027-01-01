// Frontier v9 help (econ1, change A2; switch ID.v9.feed.on, off by default): a household that cannot feed its members this month is given food by someone who has more than they need and chooses to give it.
// Why: v8's stall quietly fed people with no coin (a give-away nobody decided); v9 removed it, and a third of the starvation deaths in a first v9 run were people whose household held coin and still had no food, or none at all. The owner's own rule for
// someone with no coin is "work for food, credit, or charity as a person's choice by the existing gift rule (kin or kindness)". So this is a person's choice: a named giver gives named food to a named household, as an event "gift". Nothing is fed silently.
// Who gives: any grown person in the town outside the hungry household, whose own household would keep its cover and more after the gift (food in their store plus what they have on the stall). They give by their kindness, the same draw as a gift to poor kin
// (curves.js give_kin, else the old rule: kindness above ID.giveKind), kin first, then those they are close to, then the rest; each gives at most ID.giveShare of what they have over their cover.
// No money moves, so money stays conserved. The numbers are ID.v9.feed (invented, not approved by owner).
import {ID, G, GOODS, GOOD, FOODS, Q, ADULT_AGE, mealCostOf, BREAD_TASTE, mealsPerUnit} from "./data.js";
import {buyNow, mealBid, payOut} from "./economy.js";
import {heldMeals, heldOf} from "./goods.js";
import {noteGave} from "./maketodemand.js";
import {giveGoods, takeGoods} from "./hold.js";
import {eatenNear} from "./packs.js";
import {ageOf} from "./world.js";
import {roomFit} from "./roomplace.js";
import {log, nameOf, bakeLoaves, tripDays, mealsOf} from "./sim.js";
import {isKin} from "./credit.js";
import {curved, curveYes, yearOf} from "./curves.js";
import * as led from "./ledger.js";

const F = () => ID.v9.feed;

/**
 * Pure function. Meals a household still lacks this month: its monthly meals less the food it holds (0 when it holds enough).
 * @example lackMeals({meals: 4}, 1.5) // 2.5
 * @example lackMeals({meals: 4}, 6) // 0
 */
export const lackMeals = (pool, heldMealsNow) => Math.max(0, pool.meals - heldMealsNow);

/**
 * Pure function. Meals a giver may give: `share` of what they have over their cover (stored plus on the stall), 0 when they have no more than their cover.
 * @example giveableMeals(10, 4, 0.5) // 3 (10 meals, cover 4: half of the 6 over)
 * @example giveableMeals(3, 4, 0.5) // 0
 */
export const giveableMeals = (have, cover, share) => Math.max(0, have - cover) * share;

/**
 * Pure function. Whether a household is a recipient of the feed rule today. Off (the old rule): it lacks at least `shortShare` of a month of its meals. With giftPerPerson (HH2 R1, as in the near, where help starts at a person's stop and not at a household larder share): it lacks any meal at all. A member must also be hungry (checked by the caller).
 * @param {number} lack meals the household lacks @param {number} meals its monthly meals @param {number} shortShare F.shortShare @param {boolean} perPerson ID.v9.giftPerPerson
 * @example isRecipient(1.1, 2.2, 0.5, false) // true (it lacks exactly half of its 2.2 meals)
 * @example isRecipient(1.0, 2.2, 0.5, false) // false (the 9-person household that holds 1.2 of 2.2 meals gets no gift)
 * @example isRecipient(1.0, 2.2, 0.5, true) // true (the same household lacks a meal: a member is fed)
 * @example isRecipient(0, 2.2, 0.5, true) // false (it holds all it needs)
 */
export const isRecipient = (lack, meals, shortShare, perPerson) => (perPerson ? lack > 0 : lack >= shortShare * meals);

/**
 * Pure function. The share of its surplus a donor gives: 1 for kin when giftToLack (HH2 R2: kin give up to the lack from everything above their own keepMonths), else `share`.
 * @example donorShare(true, true, 0.5) // 1
 * @example donorShare(false, true, 0.5) // 0.5 (not kin: the old half)
 * @example donorShare(true, false, 0.5) // 0.5 (switch off)
 */
export const donorShare = (kin, toLack, share) => (toLack && kin ? 1 : share);

/** Query. Meals of food person n has on the stall (their listings of food in town t). @example listedMeals(t, ann) // 2 (Ann lists 2 grain, 1 meal each) */
export function listedMeals(t, n) {
  let m = 0;
  for (const g of FOODS) { const c = t.claims[g].find(x => x[0] === n.id); if (c) m += c[1] / Q * GOOD[GOODS[g]].food; }
  return m;
}

/**
 * Command. Moves up to `meals` of food (wheat too when `wheat` is true: counted at mealsPerUnit) from giver to the household's holder: first from the giver's own store, then from their listing on the stall (the goods leave the town's store). Returns the meals moved. Mutates the giver's store and listing, the town's stock and the holder's store.
 * `only` limits the goods moved (default every food; workfood.js moves grain only) and `kind` names the ledger book of a hand-over from the giver's store ("gift"; workfood.js: "work_pay").
 */
export function moveFood(w, t, giver, holder, meals, wheat = false, only = FOODS, kind = "gift") {
  if (eatenNear(w, giver)) { // kernel14 (main's ruling, not approved by the owner: near is real): a near_eat giver gives nothing through the far, neither from his store (its items are crate items that stay where they lie: mind15, Dunfell, 991's far "gift" of 1 bread left the crate item and the share held 1 more than the store) nor from his listing; the receiver gets nothing; he gives by his own body (the gift rung, the near pay and provision paths)
    if (only.some(g => giver.hold[g] > 0 || t.claims[g].some(x => x[0] === giver.id))) log(w, "gift_skipped_near", t.id, [giver.id, holder.id], -1, nameOf(giver) + " is fed and gives by his body: the far's gift of food to " + nameOf(holder) + " is not made");
    return 0;
  }
  let left = meals;
  for (const g of only) {
    if (left <= 0) break;
    const per = wheat ? mealsPerUnit(g) : GOOD[GOODS[g]].food; // giftWheat: wheat counts at the bread it will bake (a recipient bakes held wheat at home before eating)
    if (per <= 0) continue; // wheat is not eaten raw (kiln): a gift of it is no meal
    const own = roomFit(w, holder, g, Math.min(giver.hold[g], Math.ceil(left / per * Q)), "gift", giver); // room (roomplace.js): the receiver's household takes only what fits; the rest stays with the giver
    if (own > 0) { takeGoods(w, t, giver, g, own, "gift"); giveGoods(w, t, holder, g, own, "gift"); led.handOver(w, kind, g, own, giver, holder); left -= own / Q * per; if (ID.v9.makeToDemandDrew && kind === "gift") noteGave(w, giver.id, g, own); }
    const c = t.claims[g].find(x => x[0] === giver.id);
    if (left > 0 && c && c[1] > 0) { const q = roomFit(w, holder, g, Math.min(c[1], Math.ceil(left / per * Q)), "gift", giver); if (q > 0) { c[1] -= q; t.stock[g] -= q; giveGoods(w, t, holder, g, q, "gift"); led.listingGift(w, g, q, t, giver, holder); left -= q / Q * per; if (ID.v9.makeToDemandDrew && kind === "gift") noteGave(w, giver.id, g, q); } }
    if (c && c[1] <= 0) t.claims[g] = t.claims[g].filter(x => x !== c);
  }
  return meals - Math.max(0, left);
}

/**
 * Command (switch giftFromLarder, HH2 R3). Moves up to `meals` of food to the holder from a donor household's whole larder: from the giver first, then from each other member of his household (moveFood takes from one person's store and listing only, but feedHungry counts the whole household's food as what it may give). Returns the meals moved. Mutates the stores, listings and stock moveFood mutates.
 * @param {object} giver the donor who gave his word @param {object[]} members his household's people at home (includes him)
 */
export function moveFromHousehold(w, t, giver, members, holder, meals, wheat = false) {
  let left = meals;
  for (const m of [giver, ...members.filter(x => x !== giver)]) { if (left <= 0) break; left -= moveFood(w, t, m, holder, left, wheat); }
  return meals - Math.max(0, left);
}

/**
 * Command (switch provisions). A trader about to take the road packs the meals the leg needs, from their own store first and then from their household's (the living people of their town under the same head), as gifts: the food moves into the trader's store (ledger "gift"). Returns the meals the trader carries after packing.
 * Why: a trader who spends their coin on cargo has none for food on the road and starved beside a household store of hundreds of meals (econ4, 85% of starved deaths in the items base).
 * @param {number} meals meals the leg needs  @example packProvisions(w, t, trader, 3) // 3 when the household holds 3 meals of edible food
 */
export function packProvisions(w, t, n, meals) {
  const kin = w.living.filter(m => m.alive && m !== n && m.town === n.town && m.head === n.head);
  let held = edibleMeals([n]);
  for (const m of kin) { if (held >= meals) break; held += moveFood(w, t, m, n, meals - held); }
  if (ID.v9.homeBake && held < meals) { // kiln: the household's wheat is no food on the road; the first grown person at home bakes it into the loaves the leg lacks
    const baker = kin.find(m => ageOf(w, m) >= ADULT_AGE) ?? n;
    bakeLoaves(w, t, [n, ...kin], baker, meals - held);
    held = edibleMeals([n]);
    for (const m of kin) { if (held >= meals) break; held += moveFood(w, t, m, n, meals - held); }
  }
  if (ID.v9.provisionsBuy && held < meals) held += buyProvisions(w, t, n, [n, ...kin.filter(m => m.town === t.id && m.away < 0)].filter(m => ageOf(w, m) >= ADULT_AGE), meals - held); // only people standing at this stall pay for it (a trader far from home has only their own coin)
  return held;
}

/**
 * Command (switch roadCover; econ12, not approved by the owner). A person about to leave town t for `days` days leaves, for the people of his household who stay (same head, at home), the cover the house already asks of itself: their meals for the days away, less what they hold (heldMeals).
 * It comes from HIS OWN goods only: first his food beyond his own leg (`days` of his own meals; wheat too where homeBake is on), then his own coin at the cheapest meal on the stall, to the richest adult at home (a gift inside the house; no town payer, no free food).
 * Returns {meals (moved), coin (paid), lack (meals still short)}. Mutates the traveller's and the holder's stores and coin, the ledger.
 * @example leaveCover(w, t, trader, 3) // {meals: 0, coin: 12, lack: 0} when the house at home needs 3 days of meals, holds none and the trader holds no spare food and 12 coin
 */
export function leaveCover(w, t, n, days) {
  const home = w.living.filter(m => m.alive && m !== n && m.town === n.town && m.head === n.head && m.away < 0);
  if (!home.length) return {meals: 0, coin: 0, lack: 0};
  const holder = home.filter(m => ageOf(w, m) >= ADULT_AGE).reduce((a, b) => (!a || b.coin > a.coin ? b : a), null) ?? home[0];
  const need = days * home.reduce((s, m) => s + mealsOf(ageOf(w, m)), 0), lack = Math.max(0, need - heldMeals(home)), spare = Math.max(0, heldMeals([n]) - days * mealsOf(ageOf(w, n)));
  const meals = lack > 0 && spare > 0 ? moveFood(w, t, n, holder, Math.min(lack, spare), !!ID.v9.homeBake) : 0, left = lack - meals, cheapest = Math.min(...FOODS.map(g => mealCostOf(t.price[g], g)));
  const coin = left > 0 ? Math.min(n.coin, Math.ceil(left * cheapest)) : 0;
  if (coin > 0) payOut(w, n, holder, coin, "gift", t.id);
  if (meals > 0 || coin > 0) log(w, "road_cover", t.id, [n.id, holder.id], -1, nameOf(n) + " left " + nameOf(holder) + "'s house " + meals.toFixed(1) + " meals and " + coin + " coin for the " + days + " days " + (n.sex === "f" ? "she" : "he") + " is away", {days, meals: +meals.toFixed(2), coin, lack: +Math.max(0, left - coin / cheapest).toFixed(2)});
  return {meals, coin, lack: left};
}

/**
 * Command (switch provisionsBuy). The adults of the trader's household buy up to `meals` meals of food at the town's stall and the food goes into the trader's store: cheapest meal first, each deal at the midpoint of the household's empty-larder bid
 * (mealBid with emptiness 1, hunger 0: the rule a household with no food already follows) and the seller's ask; the adults pay richest first (payFromAdults). Returns the meals bought. Mutates the sellers' listings and coin, the payers' coin, the town's stock, the trader's store and the ledger.
 * Why: the household buys its food day to day and keeps none, so packing finds nothing, and the cargo then takes the trader's coin (econ4: 5 of 8 traced starvation deaths).
 * @param {object[]} payers adults of the household (coin comes from them) @param {number} meals meals wanted
 * @example buyProvisions(w, t, trader, [trader, wife], 3) // 3 when the stall has 3 meals within the bid and they hold the coin
 */
export function buyProvisions(w, t, n, payers, meals) {
  const cheapest = Math.min(...FOODS.map(g => mealCostOf(t.price[g], g))), bid = mealBid(cheapest, 1, 0);
  let left = meals;
  for (const g of FOODS.filter(k => GOOD[GOODS[k]].food > 0).sort((a, b) => mealCostOf(t.price[a], a) - mealCostOf(t.price[b], b))) {
    if (left <= 0) break;
    const food = GOOD[GOODS[g]].food, unitBid = bid * food * (g === G.bread ? BREAD_TASTE : 1), got = buyNow(w, t, n, g, Math.ceil(left / food * Q), unitBid, payers, "provisions").q;
    left -= got / Q * food;
  }
  return meals - Math.max(0, left);
}

/**
 * Query (switch tripMeals). What the trader's round trip along edge e costs to eat and whether it can be provisioned: {meals (2 legs of the trader's daily meals), cost (coin at the cheapest meal on the home stall), reserve (coin the trader must keep back: the cost that the food already held by them and their household at home, and the coin of the other adults at home, do not cover), ok (food held plus coin of the adults at home covers the meals)}.
 * Prices a meal at the cheapest meal listed on the stall (not the empty-larder bid the purchase pays, which is higher: a trip that is only just provisioned can come out a little short).
 * @example tripCover(w, t, trader, edge) // {meals: 12.4, cost: 49.6, reserve: 0, ok: true} when the household holds the food
 */
export function tripCover(w, t, n, e) {
  const meals = 2 * tripDays(e) * mealsOf(ageOf(w, n)), cheapest = Math.min(...FOODS.map(g => mealCostOf(t.price[g], g))), cost = meals * cheapest;
  const home = w.living.filter(m => m.alive && m.town === t.id && m.head === n.head && m.away < 0), foodMeals = edibleMeals(home), kinCoin = home.filter(m => m !== n && ageOf(w, m) >= ADULT_AGE).reduce((s, m) => s + m.coin, 0);
  const lack = Math.max(0, meals - foodMeals) * cheapest;
  return {meals, cost, reserve: Math.max(0, lack - kinCoin), ok: n.coin + kinCoin >= lack};
}

/** Query. Meals the members could eat as they are now (food with meals > 0; wheat is no food under the kiln, so it does not count). @example edibleMeals([{hold: [0, 0, 100]}]) // 2.5 (a loaf, old table) */
export function edibleMeals(members) { let m = 0; for (const g of FOODS) m += heldOf(members, g) / Q * GOOD[GOODS[g]].food; return m; }

/** Query. Whether giver n chooses to give to person `to` this year (their kindness: the curve of giving to kin, else the old rule). */
export function kindEnough(w, n, to) { return curved("give_kin") ? curveYes(w.seed, "give_kin", n, to.id, yearOf(w)).yes : n.tr.kind > ID.giveKind; }

/**
 * Command. Once a day, after the market and before eating: every household short of food (it holds less than F.shortShare of a month of its meals and a member is hungrier than F.hungerMin) is offered food by the town's grown people who can spare it and choose to.
 * Every gift is an event "gift" (giver, receiver, meals, what bond). Returns the meals given.
 * @param {object} w world @param {object} t the town @param {object[]} list the town's residents @param {object} pools the day's household pools
 */
export function feedHungry(w, t, list, pools) {
  if (!F().on) return 0;
  if (ID.v9.giftWheat && !ID.v9.homeBake && !w.giftWheatIdleLogged) { // no silent path: giftWheat is a default, homeBake is not, and without it wheat is no meal, so no wheat gift can happen; say so once
    w.giftWheatIdleLogged = true;
    log(w, "gift_wheat_idle", t.id, [], -1, "giftWheat is on but homeBake is off: wheat is no meal here, so no wheat is given to a hungry household", {giftWheat: ID.v9.giftWheat, homeBake: ID.v9.homeBake});
  }
  let given = 0;
  const adults = list.filter(n => ageOf(w, n) >= ADULT_AGE && n.alive && n.away < 0);
  for (const p of pools.all) {
    const holder = p.adults.length ? p.adults.reduce((a, b) => (b.coin > a.coin ? b : a)) : p.members[0];
    let lack = lackMeals(p, heldMeals(p.members, p.packs));
    if (!isRecipient(lack, p.meals, F().shortShare, !!ID.v9.giftPerPerson) || !p.members.some(m => m.hunger >= F().hungerMin)) continue; // giftPerPerson (HH2 R1): any lack with a hungry member qualifies
    const donors = adults.filter(n => !p.members.includes(n)).map(n => ({n, pool: pools.of.get(n.id)})).filter(d => d.pool)
      .map(d => ({...d, kin: p.members.some(m => isKin(d.n, m)), tie: Math.max(...p.members.map(m => d.n.ties[m.id] || 0))}))
      .sort((a, b) => (b.kin - a.kin) || (b.tie - a.tie) || (a.n.id - b.n.id));
    for (const d of donors) {
      if (lack <= 0) break;
      const have = heldMeals(d.pool.members, d.pool.packs) + d.pool.members.reduce((s, m) => s + listedMeals(t, m), 0), may = giveableMeals(have, F().keepMonths * d.pool.meals, donorShare(d.kin, !!ID.v9.giftToLack, F().share)); // giftToLack (HH2 R2): kin give up to the lack from all above their own cover
      if (may <= 0 || !kindEnough(w, d.n, holder)) continue;
      const wasHeld = heldMeals(p.members), wasWheat = heldOf(p.members, G.grain), meals = (ID.v9.giftFromLarder ? moveFromHousehold(w, t, d.n, d.pool.members, holder, Math.min(lack, may), !!(ID.v9.giftWheat && ID.v9.homeBake)) : moveFood(w, t, d.n, holder, Math.min(lack, may), !!(ID.v9.giftWheat && ID.v9.homeBake))), got = heldMeals(p.members) - wasHeld;
      if (got <= 0) continue;
      lack -= got; given += got;
      log(w, "gift", t.id, [d.n.id, holder.id], -1, nameOf(d.n) + " gave " + got.toFixed(1) + " meals of food to " + nameOf(holder) + "'s household, who were hungry" + (d.kin ? " (kin)" : ""), {meals: +got.toFixed(2), wheatMeals: +((heldOf(p.members, G.grain) - wasWheat) / Q * mealsPerUnit(G.grain)).toFixed(2), kin: d.kin, tie: +d.tie.toFixed(2), what: "food", giverCoin: d.n.coin});
    }
  }
  return given;
}

/**
 * Command (mutates the stall's claims and stock, the members' stores, the ledger). A household takes up to q centi-units of its own listed good g back off the stall into the stores of the members who listed it (switch takeBack: the
 * home kiln bakes only wheat in the store, so wheat on the stall cannot feed the household). Returns the centi-units taken back.
 * @example takeBackListed(w, t, [ann], G.grain, 300) // 300 (ann listed 500 wheat: 200 stay listed, ann's store gains 300)
 */
export function takeBackListed(w, t, members, g, q) {
  let left = q;
  for (const m of members) {
    const c = t.claims[g].find(x => x[0] === m.id);
    if (!c || c[1] <= 0 || left <= 0) continue;
    const take = Math.min(c[1], left);
    c[1] -= take; t.stock[g] -= take; giveGoods(w, t, m, g, take, "unlist"); left -= take; led.fromListing(w, "withdraw", g, take, t, m);
    if (c[1] <= 0) t.claims[g] = t.claims[g].filter(x => x !== c);
  }
  return q - left;
}

/**
 * Command (mutates the stall's claims and stock, the ledger). A household eats what it has put up for sale itself before it goes short: up to q centi-units of food g from its members' own listings (a farmer who lists the harvest and sits hungry beside it
 * is the bug this fixes; a person does not buy back their own grain). Returns the centi-units eaten. Not approved by owner as a rule; it follows "why pay someone else to do something you can do yourself".
 * @example eatListed(w, t, [ann], G.bread, 200) // 200 (ann listed 500 bread: 300 stay listed, 200 are eaten)
 */
export function eatListed(w, t, members, g, q) {
  let left = q;
  for (const m of members) {
    const c = t.claims[g].find(x => x[0] === m.id);
    if (!c || c[1] <= 0 || left <= 0) continue;
    const take = Math.min(c[1], left);
    c[1] -= take; t.stock[g] -= take; left -= take; led.fromListingTo(w, "eaten", g, take, t, m.id);
    if (c[1] <= 0) t.claims[g] = t.claims[g].filter(x => x !== c);
  }
  w.ledger.used[g] += q - left; t.usedToday[g] += q - left;
  return q - left;
}
