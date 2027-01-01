// Kiln ownership in the far (switch wheatKiln; T46-6, theory1; NOT approved by the owner).
// Near is real: wheat is no meal until a kiln bakes it (3 wheat a loaf, near homebake.js, hunger.js), a household bakes only at a kiln it owns, and baking takes the baker's time.
// Far rule: wheat counts as meals only in a household that owns a kiln AND whose value test says "bake" (loafCosts); the bake costs real time (bakeCap, chargeBake);
// a household with no kiln holds wheat as goods; it builds a kiln iff the saving over its life pays the kiln (kilnPays). The two tests are pure so the near can call them.
// Kiln ownership: a household owns the kiln of its house (w.kilnAt: "town:house" -> count, changed only by the build act; a kiln stays with the HOUSE, so heirs and the next household
// of the house have it; a house that is gone takes it with it) or the workshop kiln of a baker among its adults (near homebake.js: a baker bakes at the kiln of his own workplace).
// START: the baked near towns put no kiln in any house (only the baker's workshop), so every house starts with 0 and the first decades show households building a kiln or buying bread.
import {ID, G, GOOD, JOB, J, Q, DAYS_PER_YEAR} from "./data.js";
import {KILN_SECONDS_PER_LOAF, DAY_SECONDS} from "./goods_table.js";
import {deathHazard, ageOf} from "./world.js";
import {dayValue} from "./hire.js";
import {buyNow} from "./economy.js";
import {drawHeld, heldOf} from "./goods.js";

/** Minutes of a game day (720 s). */
export const DAY_MINUTES = DAY_SECONDS / 60;
/** Minutes to bake one loaf: the actor's craft time (CRAFT_SECONDS 4, actor/actor.js:53; a test keeps KILN_SECONDS_PER_LOAF equal to it). */
export const BAKE_MINUTES = KILN_SECONDS_PER_LOAF / 60;
/** Rubble of one kiln: the game's recipe R("kiln", 1, [["rubble", 8]], "bench") (items.js:229). The bench is not charged. Not approved by the owner. */
export const KILN_RUBBLE = 8;
/** Minutes to build the kiln: one craft (the actor's craft time). */
export const KILN_BUILD_MINUTES = BAKE_MINUTES;
/** Walk minutes to buy a loaf in the far: the far has no places, so no walk is counted (goods_table.js: walks are not counted). Not approved by the owner. */
export const FAR_WALK_MINUTES = 0;

/**
 * Pure function. Coin per loaf bought and baked at home (W3).
 * @param {{breadPrice: number, wheatPrice: number, wheatPerLoaf: number, walkMin: number, bakeMin: number, vMin: number}} p vMin = coin value of one minute of the household head
 * @returns {{buy: number, home: number, bakeAtHome: boolean}} bakeAtHome: home < buy
 * @example loafCosts({breadPrice: 3, wheatPrice: 0.5, wheatPerLoaf: 3, walkMin: 1, bakeMin: 0.1, vMin: 1}) // {buy: 4, home: 1.6, bakeAtHome: true} (bread dear: bake)
 * @example loafCosts({breadPrice: 1, wheatPrice: 0.5, wheatPerLoaf: 3, walkMin: 0, bakeMin: 0.1, vMin: 1}) // {buy: 1, home: 1.6, bakeAtHome: false} (bread cheap: buy)
 */
export function loafCosts({breadPrice, wheatPrice, wheatPerLoaf, walkMin, bakeMin, vMin}) {
  const buy = breadPrice + walkMin * vMin, home = wheatPerLoaf * wheatPrice + bakeMin * vMin;
  return {buy, home, bakeAtHome: home < buy};
}

/**
 * Pure function. Coin cost of building a kiln: its rubble at the market price plus the build time at the head's minute value (W3).
 * @example kilnCostOf({rubble: 8, rubblePrice: 2, buildMin: 0.1, vMin: 1}) // 16.1
 */
export const kilnCostOf = ({rubble, rubblePrice, buildMin, vMin}) => rubble * rubblePrice + buildMin * vMin;

/**
 * Pure function. A household builds a kiln iff what it saves per loaf, times the loaves it eats and the days the head has left, covers the kiln (W3).
 * @example kilnPays({saving: 0.5, loavesPerDay: 2, daysLeft: 100, kilnCost: 16}) // true (100 coin saved over 16)
 * @example kilnPays({saving: 0.5, loavesPerDay: 2, daysLeft: 10, kilnCost: 16}) // false
 * @example kilnPays({saving: -1, loavesPerDay: 2, daysLeft: 1000, kilnCost: 16}) // false (baking is dearer than buying)
 */
export const kilnPays = ({saving, loavesPerDay, daysLeft, kilnCost}) => saving * loavesPerDay * daysLeft >= kilnCost;

/**
 * Pure function. Expected remaining sim days of a person of `age` years: the sum of the yearly survival to the end of each year (hazard(age) per year), times DAYS_PER_YEAR.
 * @example daysLeftOf(30, () => 0.5, 12) // 12 (mid-year deaths not modelled: survival 0.5 each year gives 0.5 + 0.25 + ... = 1 year left, 12 days)
 * @example daysLeftOf(30, () => 0, 12) // never finishes (a zero hazard): the sim's own hazard grows with age, so a real call ends
 */
export function daysLeftOf(age, hazard, daysPerYear) {
  let alive = 1, years = 0;
  for (let a = age; alive > 1e-9; a++) { alive *= Math.max(0, 1 - hazard(a)); years += alive; } // 1e-9: below this a person adds nothing to a sum of days (a float end for the loop, not a game rule)
  return years * daysPerYear;
}

/**
 * Pure function. Loaves the adults can bake in a step: the time they have left, at KILN_SECONDS_PER_LOAF a loaf (W1). One share = a whole step of one person's work (bakeShare).
 * @param {number[]} spent bakeShare of each adult today @returns {number} loaves (a fraction)
 * @example bakeCapLoaves([0, 0.5], 4, 720) // 270 (1.5 days of work, 180 loaves a day)
 */
export const bakeCapLoaves = (spent, loafSeconds = KILN_SECONDS_PER_LOAF, daySeconds = DAY_SECONDS) => spent.reduce((s, x) => s + Math.max(0, 1 - x), 0) * daySeconds / loafSeconds;

/**
 * Command. Takes the time of `loaves` (centi-units) off the adults' work: fills each adult's bakeShare up to a whole day, in order (the first adult first). Mutates adult.bakeShare.
 */
export function chargeBake(adults, loaves) {
  let left = loaves / Q * KILN_SECONDS_PER_LOAF / DAY_SECONDS;
  for (const a of adults) {
    const room = Math.max(0, 1 - (a.bakeShare ?? 0)), x = Math.min(room, left);
    a.bakeShare = (a.bakeShare ?? 0) + x; left -= x;
  }
  if (left > 1e-9) throw new Error("kilnown: baked more loaves than the adults had time for"); // bakeCap makes this impossible
}

/** Query. The key of a person's house in w.kilnAt, or null when the person has no house. */
export const houseKey = n => (n.home >= 0 && n.homeTown >= 0 ? n.homeTown + ":" + n.home : null);

/** Query. Does this household own a kiln: one in its house (w.kilnAt), or the workshop kiln of a baker among its adults. */
export function ownsKiln(w, members, adults) {
  const key = houseKey(members[0]);
  return adults.some(n => n.job === J.baker) || (key !== null && (w.kilnAt?.[key] ?? 0) > 0);
}

/** Query. The value test of a household at its town's prices (the head = first adult). */
export function householdTest(w, t, adults) {
  const head = adults[0];
  return loafCosts({breadPrice: t.price[G.bread], wheatPrice: t.price[G.grain], wheatPerLoaf: JOB.baker.inputs.grain, walkMin: FAR_WALK_MINUTES, bakeMin: BAKE_MINUTES, vMin: dayValue(head, t) / DAY_MINUTES});
}

/**
 * Command. Sets person.kiln (true = this household's wheat counts as meals) for every member of the pool: it owns a kiln and bakes at home by the value test. Read by goods.js heldMeals, keepOf, economy.js ordersFor.
 */
export function flagKilns(w, t, pool) {
  const adults = pool.adults, on = adults.length > 0 && ownsKiln(w, pool.members, adults) && householdTest(w, t, adults).bakeAtHome;
  for (const n of pool.members) n.kiln = on;
}

/**
 * Command. A household with no kiln builds one iff the value test says so (W3): buys the rubble at the stall (the adults pay), uses it up in work, the kiln joins the house, the head's build time comes off his work.
 * Returns true when a kiln was built. Mutates w.kilnAt, w.kilnsBuilt, the stores, the coin, the ledger.
 */
export function maybeBuildKiln(w, t, pool) {
  const adults = pool.adults, members = pool.members;
  if (!adults.length || ownsKiln(w, members, adults) || houseKey(members[0]) === null) return false;
  const test = householdTest(w, t, adults), head = adults[0], vMin = dayValue(head, t) / DAY_MINUTES;
  const kilnCost = kilnCostOf({rubble: KILN_RUBBLE, rubblePrice: t.price[G.stone], buildMin: KILN_BUILD_MINUTES, vMin});
  const loavesPerDay = pool.meals / GOOD.bread.food, daysLeft = daysLeftOf(ageOf(w, head), deathHazard, DAYS_PER_YEAR);
  if (!kilnPays({saving: test.buy - test.home, loavesPerDay, daysLeft, kilnCost})) return false;
  const need = KILN_RUBBLE * Q - heldOf(members, G.stone);
  if (need > 0) buyNow(w, t, head, G.stone, need, t.price[G.stone], adults, "cargo", false);
  if (heldOf(members, G.stone) < KILN_RUBBLE * Q) return false; // could not buy it all today: the stone it got stays, it tries again
  const used = drawHeld(members, G.stone, KILN_RUBBLE * Q, w, "used_in_work");
  w.ledger.used[G.stone] += used; t.usedToday[G.stone] += used;
  const key = houseKey(members[0]);
  w.kilnAt = w.kilnAt ?? {}; w.kilnAt[key] = (w.kilnAt[key] ?? 0) + 1; w.kilnsBuilt = (w.kilnsBuilt ?? 0) + 1;
  head.bakeShare = (head.bakeShare ?? 0) + KILN_BUILD_MINUTES / DAY_MINUTES;
  return true;
}
