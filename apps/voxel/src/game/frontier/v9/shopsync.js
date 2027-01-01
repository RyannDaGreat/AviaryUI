// Frontier v9 shop sync (market3; request of main, job 3; Not approved by the owner). A villager NEAR the player who needs food walks to an open stall and buys from its keeper with their own body and their own coin, by the same act the player uses.
// While they shop, their coin is not in the sim's numbers: it is the coin items of their pack, and the sim holds it as their PURSE (a named pool, custodian and claimant the buyer: `shop_open`). A sale (`stall_deal`) is one deal between two
// people booked at the moment it is made: whole units leave the keeper's stall crate for the buyer's PACK (packs.js: the goods ride in the pack until the buyer puts them in their house crate: pack_down), and the coin goes from the buyer's purse
// to the keeper's stall pack. `shop_close` hands what is left of the purse back to the buyer. The price is the keeper's own ask: the near side computes it (buyCost), the sim only checks that the buyer has the coin and the keeper the goods.
// One purse per person. Needs the packs switch on (the goods bought have to go somewhere the ledger knows). w.purses is made on first use (a world with no purse has no such field and its hash is unchanged).
import {ID, G, GOOD, GOODS, Q, FOODS, mealsPerUnit} from "./data.js";
import * as led from "./ledger.js";
import {recordDeal, setPrices, holderOf, foodNeed, believed, ordersFor} from "./economy.js";
import {openPool, poolDeposit, poolPayOut, poolToOutside, closePool} from "./pools.js";
import {stallOf} from "./stallsync.js";
import {lotUnits, lotTaken} from "./lots.js";
import {poolsOf, log, nameOf} from "./sim.js";
import {mealsHeldPer} from "./goods.js";

/** Centi-copper in one copper (the same as tabs.js CENTI_PER_COPPER; not imported: tabs.js imports this file). */
const CENTI = 100;

/** Pure function (always throws). An Error naming the offending call and record. @example fail("bad", {person: 1}) // throws "frontier v9 shopsync: bad {"person":1}" */
const fail = (what, extra) => { throw new Error("frontier v9 shopsync: " + what + " " + JSON.stringify(extra)); };

/** Pure function. Whether x is a whole number of 0 or more. @example whole(0) // true  @example whole(1.5) // false */
const whole = x => Number.isInteger(x) && x >= 0;

/** Query. The open purse of a person, or undefined. @example purseOf(w, 7) // {person: 7, town: 3, pool: 12} */
export const purseOf = (w, person) => (w.purses ?? []).find(p => p.person === person);

/** Query. The pool of a purse (in w.pools). */
const poolOfPurse = (w, p) => w.pools.find(x => x.id === p.pool);
/** Query. Whose coin a purse holds: the household member who gave it (`donor`, shop_open household), else the shopper. @example donorIdOf({person: 7, town: 3, pool: 12}) // 7  @example donorIdOf({person: 7, town: 3, pool: 12, donor: 4}) // 4 */
const donorIdOf = p => p.donor ?? p.person;

/**
 * Query. The holder of a person's household: the adult with most coin (economy.js holderOf over the household's pool), or the person themself when they have no household pool or are no adult of it.
 * @param {object} w @param {object} n - the living person @returns {object} a living person of the same town
 * @example householdHolder(w, kid) // the parent with the most coin; householdHolder(w, loner) // loner
 */
const householdHolder = (w, n) => { const pool = poolsOf(w, w.living.filter(m => m.alive && m.town === n.town)).of.get(n.id); return (pool && holderOf(pool)) || n; };

/** Query. The switches a shop command needs: stallSync (the stall) and packs (where the goods go). Throws naming the call when one is off. */
function needSwitches(w, cmd) {
  if (!ID.v9.stallSync) fail("switch stallSync is off", cmd);
  if (!ID.v9.packs) fail("switch packs is off: the goods a villager buys have nowhere to be", cmd);
}

/** Query. The living town and person of a command, or throws. The person must be in the town. */
function livingIn(w, cmd, who) {
  const t = w.towns[cmd.town], n = w.npcs[cmd[who]];
  if (!t?.alive) fail("no living town", cmd);
  if (!n?.alive || n.town !== t.id) fail("the person is not alive in the town", {cmd, who});
  return [t, n];
}

/**
 * Query. The meals of food each household of a town still wants to buy, by its holder (the adult who keeps what the household buys: economy.js holderOf; the same gap its daily market bids for: foodNeed). Only holders with a gap above 0 appear.
 * Empty when the household model is off (ID.goods.on).
 * @param {object} w @param {number} townId @returns {Map<number, {meals: number, bids: Object<string, number>}>} person id -> meals wanted, and the most the household bids a unit of each food (0 when it has no order for it)
 * @example wantsIn(w, 0) // Map {7 => {meals: 11.5, bids: {grain: 0.8, fish: 2.1, bread: 2.6}}}: person 7 keeps the food of a household that holds 11.5 meals less than it wants
 */
export function wantsIn(w, townId) {
  const out = new Map();
  if (!ID.goods.on) return out;
  const t = w.towns[townId], list = w.living.filter(n => n.alive && n.town === townId), pools = poolsOf(w, list), ctx = {list}, orders = FOODS.map(g => [GOODS[g], ordersFor(w, t, list, pools, g, ctx).filter(o => o.kind === "food")]);
  for (const p of pools.all) {
    const holder = holderOf(p), gap = Math.max(0, foodNeed(p) - (ID.v9.wantsHeld ? shelfMeals(w, t, p.members) : 0));
    if (holder && gap > 0) out.set(holder.id, {meals: gap, bids: Object.fromEntries(orders.map(([name, os]) => [name, Math.max(0, ...os.filter(o => o.holder === holder).map(o => +o.bid.toFixed(2)))]))});
  }
  return out;
}

/**
 * Query (reads w and the switches). Meals of food the members have on the stall: their listings on the town's stall (t.claims) and the food in their open stall crates (w.stalls), at the value heldMeals gives a food (a grain at its baked value with homeBake).
 * It is food they own and can eat or take back, so wantsIn (switch wantsHeld) does not count it as missing.
 * @param {object} w @param {object} t - the town @param {object[]} members - people of one household
 * @returns {number} meals
 * @example shelfMeals(w, t, [ann]) // 4.5 (Ann lists 3 grain and has 1.5 grain in her stall crate, a grain worth 1 meal)
 */
export function shelfMeals(w, t, members) {
  const ids = new Set(members.map(m => m.id)), perUnit = g => mealsHeldPer(members, g);
  let meals = 0;
  for (const g of FOODS) {
    for (const c of t.claims[g]) if (ids.has(c[0])) meals += c[1] / Q * perUnit(g);
  }
  for (const s of w.stalls ?? []) if (s.town === t.id && ids.has(s.person) && FOODS.includes(s.g)) meals += s.centi / Q * perUnit(s.g);
  return meals;
}

/**
 * Query. The meals of food the household of a person still wants to buy NOW (the same gap and bids as wantsIn, for one person), or null when it wants none. The desks ask it after a purchase or a meal, so a buyer does not go on
 * "wanting" all day what the day step said at its start. Needs the household model (ID.goods.on). The answer is the one of the household's holder: for a member who is not the holder, null.
 * @param {object} w @param {{person: number}} cmd
 * @returns {{meals: number, bids: Object<string, number>}|null}
 * @example wantsOf(w, {kind: "wants_of", person: 7}) // {meals: 2.5, bids: {grain: 0.8, fish: 2.1, bread: 2.6}} or null (nothing missing)
 */
export function wantsOf(w, cmd) {
  const n = w.npcs[cmd.person];
  if (!n?.alive || n.town < 0) fail("the person is not alive in a town", cmd);
  return wantsIn(w, n.town).get(cmd.person) ?? null;
}

const GOLDEN_FRACTION = 0.6180339887498949; // spreads the persons' upkeep clocks evenly over the days (an arbitrary spread; not approved by the owner)

/**
 * Pure function. The whole units of a used-up upkeep (a little of a unit every day) that fall due on a day: the count of whole units the running total crosses between yesterday and today.
 * The running total is the day number times the daily rate (plus a per-person offset so people are not due on the same day): the fraction carried from day to day is kept in the day number itself, no state.
 * @param {number} perDay - units used a day (0.04 plank) @param {number} day - the sim's day @param {number} person - person id (offsets the clock) @returns {number} units due today
 * @example upkeepUnitsDue(0.04, 7, 3) // 0 (a plank every 25th day)
 * @example Array.from({length: 100}, (_, d) => upkeepUnitsDue(0.04, d, 3)).reduce((a, b) => a + b) // 4 (4 planks in 100 days)
 * @example upkeepUnitsDue(2.5, 0, 0) // 2 or 3 (two or three units a day: 2.5 on average)
 */
export const upkeepUnitsDue = (perDay, day, person) => { const phase = (person * GOLDEN_FRACTION) % 1; return Math.floor(perDay * (day + 1) + phase) - Math.floor(perDay * day + phase); };

/** Order kinds that are a flat rate of use, not a use a body shows: household upkeep, comfort spending, a works' wear (economy.js ordersFor, commons.js). */
const FLAT_KINDS = ["upkeep", "comfort", "upkeep_works"];
/** Goods whose flat lines the near drops under mendUpkeep (theory31's U1 NEAR-HALF BAR: plank, stone, tools, paper; invented, not approved by the owner). */
const FLAT_GOODS = ["plank", "stone", "tools", "paper"];

/**
 * Pure function. Whether a want line is a flat upkeep / comfort line the near does not carry (U1 near half): kind upkeep, comfort or upkeep_works, for plank, stone, tools or paper, with mendUpkeep on.
 * Hearth wood, a maker's input and a project's materials (a use a body shows) are never flat.
 * @param {boolean} mendUpkeep @param {string} good @param {string} kind
 * @example isFlatLine(true, "plank", "comfort") // true
 * @example isFlatLine(true, "wood", "hearth") // false (a household burns it)
 * @example isFlatLine(false, "plank", "upkeep") // false (switch off: the line stays, bit-for-bit)
 */
export const isFlatLine = (mendUpkeep, good, kind) => !!mendUpkeep && FLAT_KINDS.includes(kind) && FLAT_GOODS.includes(good);

/**
 * Query. The goods other than food that the households of a town want to buy today: the sim's own buy orders (economy.js ordersFor: hearth wood, makers' inputs, upkeep and comfort goods, project materials) of every good
 * that is not a food, plus a food a maker uses as an input (a baker's grain: kind "input"; not approved by the owner), by holder, as `{good, units (whole, rounded up), bid (coin per unit at most), kind}`. Empty when the household model is off. Does not change the world (ordersFor is a query).
 * @param {object} w @param {number} townId @returns {Map<number, {good: string, units: number, bid: number, kind: string}[]>} person id -> what they want
 * @example goodsWantedIn(w, 0) // Map {7 => [{good: "plank", units: 2, bid: 3.1, kind: "upkeep"}]}
 */
export function goodsWantedIn(w, townId) {
  const out = new Map();
  if (!ID.goods.on) return out;
  if (!w.towns[townId]) throw new Error("frontier v9: goodsWantedIn: the sim has no town " + townId + " (it has " + w.towns.length + ")");
  const t = w.towns[townId], list = w.living.filter(n => n.alive && n.town === townId), pools = poolsOf(w, list), ctx = {list};
  GOODS.forEach((name, g) => {
    const food = FOODS.includes(g); // a food is wanted here only as an input (a baker buys grain to bake): the meal gap of a food is wantsIn's
    for (const o of ordersFor(w, t, list, pools, g, ctx)) {
      if (!(o.q > 0 && (!food || o.kind === "input")) || isFlatLine(ID.v9.mendUpkeep, name, o.kind)) continue;
      const upkeep = o.kind === "upkeep", due = upkeep ? upkeepUnitsDue(o.q / Q, w.day, o.holder.id) : Math.ceil(o.q / Q); // upkeep is used up at purchase: a whole unit is a trip only on the day one falls due (market21, main's ruling)
      if (due < 1) continue;
      const who = o.kind === "input" ? o.person.id : o.holder.id; // an input is the MAKER's want (the baker's wheat), not his household holder's: the holder is the head of the house, who may be a farmer (bread1 D4: Ashglade bakers 1056 and 1067 had no wheat line, their heads 1050 and 1039 had it)
      out.set(who, [...(out.get(who) ?? []), {good: name, units: due, bid: +o.bid.toFixed(2), kind: o.kind}]);
    }
  });
  return out;
}

/**
 * Query. The orders of a household for a non-food good today (goodsWantedIn, over its members): whole units and the most each unit is bid. @param {object} w @param {{members: object[]}} pool @param {string} good @returns {{units: number, bid: number}[]}
 * @example wantLines(w, pool, "stone") // [{units: 1, bid: 0.3}, {units: 1, bid: 0.12}] when two members each want one stone
 */
function wantLines(w, pool, good) {
  const wants = goodsWantedIn(w, pool.members[0].town);
  return pool.members.flatMap(m => wants.get(m.id) ?? []).filter(x => x.good === good).map(({units, bid}) => ({units, bid}));
}

/**
 * Command. shop_open: all the coin of the person leaves their purse for a pool, their PURSE, to be carried as real coin items. With `household` the coin is the HOLDER'S of the person's household (the adult with most coin: a member sent to buy carries the household's coin; coin sits with the holder, main's ruling, not approved by the owner), not the shopper's own pocket. Mutates the donor (coin to 0), w.purses, w.pools and the ledger.
 * @param {object} cmd {kind: "shop_open", town, person, household? (true: draw the household holder's coin)}
 * @returns {{coin: number, from?: number}} whole coin now in the purse, and whose it is when not the shopper's
 * @example shopOpen(w, {kind: "shop_open", town: 0, person: 7}) // {coin: 12}
 */
export function shopOpen(w, cmd) {
  needSwitches(w, cmd);
  const [t, n] = livingIn(w, cmd, "person");
  if (purseOf(w, n.id)) fail("the person already has a purse open", cmd);
  const donor = cmd.household ? householdHolder(w, n) : n, coin = donor.coin, pool = openPool(w, {name: "purse of " + nameOf(n) + " shopping in " + t.name, custodian: n.id});
  (w.purses ??= []).push({person: n.id, town: t.id, pool: pool.id, ...(donor.id !== n.id ? {donor: donor.id} : {})});
  if (coin > 0) poolDeposit(w, pool, donor, coin, "shop_open");
  return donor.id !== n.id ? {coin, from: donor.id} : {coin};
}

/**
 * Command. stall_deal: one sale at an open stall between two people: `units` whole units of `good` leave the keeper's stall crate for the buyer's pack, `coin` goes from the buyer's purse to the keeper's stall pack. The near side must lower the keeper's
 * `from` ({units, coin}) by the same so stall_close does not book it as a sale to the player. Mutates the stall, the purse, w.packs, the books and the ledger.
 * @param {object} cmd {kind: "stall_deal", town, keeper, buyer, good, units (whole, 1 or more), coin (whole, 0 or more: the coin handed over now), price? (the whole price in centi-copper, coin and tab together; default coin x 100: only a tab_sale sends it)}
 * @returns {{units: number, coin: number}}
 * @example stallDeal(w, {kind: "stall_deal", town: 0, keeper: 7, buyer: 9, good: "bread", units: 2, coin: 7}) // {units: 2, coin: 7}
 */
export function stallDeal(w, cmd) {
  needSwitches(w, cmd);
  const [t, keeper] = livingIn(w, cmd, "keeper"), [, buyer] = livingIn(w, cmd, "buyer"), g = G[cmd.good];
  if (g === undefined) fail("unknown good", cmd);
  if (keeper.id === buyer.id) fail("nobody buys from themselves", cmd);
  if (!Number.isInteger(cmd.units) || cmd.units < 1 || !whole(cmd.coin)) fail("units are whole and 1 or more, coin is whole and 0 or more", cmd);
  const s = stallOf(w, keeper.id), purse = purseOf(w, buyer.id);
  if (!s || s.town !== t.id || s.g !== g) fail("the keeper has no such stall open", cmd);
  if (!purse) fail("the buyer has no purse open", cmd);
  const q = cmd.units * Q, pool = poolOfPurse(w, purse), pack = w.pools.find(p => p.id === s.pool);
  if (s.centi < q - led.EPS) fail("the stall holds less than that", {cmd, crate: s.centi / Q});
  const owner = donorIdOf(purse); // whose coin the purse holds (the shopper's own, or the household holder's)
  if ((pool.claims[owner] ?? 0) < cmd.coin) fail("the purse holds less coin than that", {cmd, purse: pool.claims[owner] ?? 0});
  s.centi -= q;
  const bag = ((w.packs ??= {})[buyer.id] ??= {});
  bag[g] = (bag[g] ?? 0) + q;
  pool.claims[owner] = (pool.claims[owner] ?? 0) - cmd.coin; pool.coin -= cmd.coin; pack.coin += cmd.coin; pack.claims[keeper.id] = (pack.claims[keeper.id] ?? 0) + cmd.coin; // (?? 0: a household with no coin opens a purse with no claim; a sale wholly on a tab, coin 0, must not make it NaN)
  led.stallDealt(w, g, q, t, keeper.id, buyer.id, pool, pack, cmd.coin, owner);
  const price = (cmd.price ?? cmd.coin * CENTI) / CENTI; // a sale on a tab (tabs.js tab_sale) pays only part now: the market learns the WHOLE price, not the coin handed over
  recordDeal(w, t, g, price / cmd.units, q, price, buyer, keeper);
  setPrices(t);
  log(w, "stall_deal", t.id, [keeper.id, buyer.id], -1, nameOf(buyer) + " bought " + cmd.units + " " + cmd.good + " from " + nameOf(keeper) + " at the stall of " + t.name + " for " + cmd.coin + " coin", {good: g, qty: cmd.units, coin: cmd.coin});
  return {units: cmd.units, coin: cmd.coin};
}

/**
 * Command. shop_close: the person's purse is closed; `coin` (what their pack holds now) must be exactly what the sim holds for them, and goes back to their own coin. For a buyer the sim already closed because they died it returns {closedByDeath: true}.
 * @param {object} cmd {kind: "shop_close", town, person, coin}
 * @returns {{coin: number}|{closedByDeath: true}}
 * @example shopClose(w, {kind: "shop_close", town: 0, person: 7, coin: 5}) // {coin: 5}: the purse held 5 after the deals
 */
export function shopClose(w, cmd) {
  if (!ID.v9.stallSync) fail("switch stallSync is off", cmd);
  const purse = purseOf(w, cmd.person);
  const gone = (w.purseGone ?? []).indexOf(cmd.person); // the household holder whose coin it was died while the shopper was out: the sim closed the purse (closeShopOf)
  if (!purse && gone >= 0) { w.purseGone.splice(gone, 1); return {closedByDeath: true}; }
  if (!purse && w.npcs[cmd.person] && !w.npcs[cmd.person].alive) return {closedByDeath: true};
  const [, n] = livingIn(w, cmd, "person");
  if (!purse) fail("no purse is open", cmd);
  const pool = poolOfPurse(w, purse), held = pool.claims[donorIdOf(purse)] ?? 0;
  if (cmd.coin !== held) fail("the pack's coin is not what the sim holds for the purse: coin cannot be made or lost by a shopper", {cmd, held});
  closePurse(w, purse, pool);
  return {coin: held};
}

/** Command. Pays the purse's coin back to its person and removes the purse and its pool. Mutates the person, w.purses, w.pools and the ledger. */
function closePurse(w, purse, pool) {
  const donor = w.npcs[donorIdOf(purse)], held = pool.claims[donor.id] ?? 0;
  if (held > 0) poolPayOut(w, pool, donor, donor, held, "shop_close");
  closePool(w, pool);
  w.purses.splice(w.purses.indexOf(purse), 1);
}

/**
 * Command. Called by sim.js kill before the person dies: their open purse, and any purse that holds THEIR coin for a household member out shopping, is closed at the sim's record, so the estate rule sees their coin. No-op without such a purse.
 * @example closeShopOf(w, buyer) // buyer.coin += what the purse held
 */
export function closeShopOf(w, n) {
  for (const purse of (w.purses ?? []).filter(p => p.person === n.id || p.donor === n.id)) {
    if (purse.person !== n.id) (w.purseGone ??= []).push(purse.person); // a shopper is out with the dying person's coin: their shop_close will be told
    closePurse(w, purse, poolOfPurse(w, purse));
  }
}

/**
 * Pure function. What `units` of a good are worth to a person, in centi-copper, by the bids of their orders: the best bid first, each line taking up to its units; units past all lines are valued at the lowest bid. One value of a good: the bid and the answer to a seller are this one number.
 * @param {{units: number, bid: number}[]} lines the person's orders for the good (bid in coin a unit, two decimals) @param {number} units
 * @example linesValue([{units: 1, bid: 0.3}, {units: 1, bid: 0.12}], 2) // 42
 * @example linesValue([{units: 1, bid: 0.07}], 1) // 7 (a bid of .07 accepts an offer of .07)
 * @example linesValue([{units: 2, bid: 0.5}], 3) // 150
 */
export function linesValue(lines, units) {
  const sorted = lines.slice().sort((a, b) => b.bid - a.bid);
  let left = units, centi = 0;
  for (const {units: u, bid} of sorted) { const take = Math.min(left, u); centi += take * Math.round(bid * CENTI); left -= take; }
  return centi + (left > 0 && sorted.length ? left * Math.round(sorted[sorted.length - 1].bid * CENTI) : 0);
}

/**
 * Query. What a villager answers to the player's offer of `units` of `good` for `coin` (whole): their household takes up to the units its food gap needs (foodNeed over the meals one unit gives), at most what they
 * believe the good is worth (believed price x units, rounded down) and what their purse holds. An adult of the household buys for it (not only the holder: the holder is the adult with most coin, and a purse open takes their coin out of the sim's count). Returns {ok: true, units, coin} or {ok: false, words}:
 * words are the villager's own, with the counter-offer when the price is the trouble.
 * @param {object} w @param {object} n the villager @param {string} good @param {number} units whole, 1 or more @param {number} coin whole, 0 or more: what the player asks in all
 * @returns {{ok: true, units: number, coin: number}|{ok: false, words: string}}
 * @example appraise(w, ann, "bread", 2, 4) // {ok: true, units: 2, coin: 4}
 * @example appraise(w, ann, "bread", 9, 4) // {ok: false, words: "I only need 2 bread."}
 * @example appraise(w, ann, "bread", 2, 40) // {ok: false, words: "That is too dear: I would give 6 coin for 2 bread."}
 */
export function appraise(w, n, good, units, coin, price = coin * CENTI) {
  const g = G[good], purse = purseOf(w, n.id), pool = poolsOf(w, w.living.filter(m => m.alive && m.town === n.town)).of.get(n.id), tabs = !!ID.v9.tabs; // tabs: a price under a copper is paid on a tab (tabs.js), so no lots
  if (g === undefined) fail("unknown good", {good});
  const food = FOODS.includes(g), lines = !pool?.adults.includes(n) || food ? [] : wantLines(w, pool, good), wanted = !pool?.adults.includes(n) ? 0 : food ? Math.ceil(foodNeed(pool) / mealsPerUnit(g)) : lines.reduce((sum, x) => sum + x.units, 0);
  const valueLines = food ? [{units: wanted, bid: wantsIn(w, n.town).get(pool && holderOf(pool)?.id)?.bids[good] || believed(n, g)}] : lines, best = Math.max(0, ...valueLines.map(x => x.bid)); // ONE value of a good: the bid of the order the person has (ordersFor), the same number the market uses; food with no order of its own keeps the believed price
  const offerCenti = Math.floor(linesValue(valueLines, units) + led.EPS), offer = Math.floor(offerCenti / CENTI + led.EPS), held = purse ? (poolOfPurse(w, purse).claims[donorIdOf(purse)] ?? 0) : 0, lot = lotUnits(best), lotSale = !tabs && !food && coin > 0 && units >= lot; // a good worth under a copper a unit is sold in lots (lots.js) when there are no tabs; food keeps the whole-copper floor above
  if (wanted <= 0) return {ok: false, words: "I have no use for " + good + " now."};
  if (!tabs && !food && coin > 0 && units < lot) return {ok: false, words: "I would not give a copper for " + units + " " + good + ": it takes " + lot + " for a copper."};
  if (lotSale && !lotTaken(lines, units)) return {ok: false, words: "I would not give a copper for " + good + "."};
  if (units > wanted && !lotSale) return {ok: false, words: "I only need " + wanted + " " + good + "."};
  if (tabs ? price > offerCenti : coin > offer) return {ok: false, words: "That is too dear: I would give " + (tabs ? offerCenti / CENTI : offer) + " coin for " + units + " " + good + "."};
  if (coin > held) return {ok: false, words: "I only have " + held + " coin on me."};
  return {ok: true, units, coin};
}

/**
 * Command. player_sell: the player sells `units` whole units of `good` to a villager for `coin`, at the villager's stall or door. The villager must have a purse open (shop_open: their coin is the pay side). If appraise says no, NOTHING moves and
 * the villager's words come back; otherwise the goods enter the villager's pack from the world beyond the frontier (source "player") and the coin leaves their purse for the player's account (w.outside, w.ext.player rise by it).
 * The near side takes the goods from the player's pack and gives them the villager's coin items by the same act, and tells the pack desk (stallGain). Mutates the purse, w.packs, w.outside, w.ext.player, the books and the ledger.
 * @param {object} cmd {kind: "player_sell", town, person, good, units (whole, 1 or more), coin (whole, 0 or more: paid now), price? (the whole price in centi-copper: only a tab_sale sends it; default coin x 100)}
 * @returns {{units: number, coin: number}|{refused: string}}
 * @example playerSell(w, {kind: "player_sell", town: 0, person: 7, good: "bread", units: 2, coin: 4}) // {units: 2, coin: 4}
 */
export function playerSell(w, cmd) {
  needSwitches(w, cmd);
  const [t, n] = livingIn(w, cmd, "person"), g = G[cmd.good];
  if (g === undefined) fail("unknown good", cmd);
  if (!Number.isInteger(cmd.units) || cmd.units < 1 || !whole(cmd.coin)) fail("units are whole and 1 or more, coin is whole and 0 or more", cmd);
  if (!purseOf(w, n.id)) fail("the villager has no purse open", cmd);
  const a = appraise(w, n, cmd.good, cmd.units, cmd.coin, cmd.price);
  if (!a.ok) return {refused: a.words};
  const q = cmd.units * Q, pool = poolOfPurse(w, purseOf(w, n.id)), bag = ((w.packs ??= {})[n.id] ??= {});
  bag[g] = (bag[g] ?? 0) + q;
  led.playerSold(w, g, q, n.id);
  if (cmd.coin > 0) { poolToOutside(w, pool, w.npcs[donorIdOf(purseOf(w, n.id))], cmd.coin); w.ext.player = (w.ext.player || 0) + cmd.coin; }
  const wholePrice = (cmd.price ?? cmd.coin * CENTI) / CENTI; // the whole price, coin and tab together (the market learns it, not only the coin)
  recordDeal(w, t, g, wholePrice / cmd.units, q, wholePrice, n, null);
  log(w, "player_sell", t.id, [n.id], -1, "The traveller sold " + cmd.units + " " + cmd.good + " to " + nameOf(n) + " in " + t.name + " for " + wholePrice + " coin (" + cmd.coin + " paid now)", {good: g, qty: cmd.units, coin: cmd.coin});
  return {units: cmd.units, coin: cmd.coin};
}
