// econ28C switch askFalls (theory34 T34-11, not approved by the owner; ID.v9.askFalls, default 0, off = bit-for-bit). A seller whose listed stock of a good is above his target stock (maketodemand.js: disposal rate x restock interval) and went unsold today
// lowers his ask toward the best price there is evidence for (the highest bid refused at his ask today, or the town's last deal price); the share of the gap he closes is the share of his stock that is surplus, (held - target) / held. A floor never stops
// the fall for a good he cannot eat (floor 0); for food it is his input cost, never above his keep value. When he sells out the ask rises again by askRise (the existing ask rise). The ask is remembered on the person (n.fallAsk[g]), so withdrawing and relisting does not reset it.
import {ID, DAYS_PER_YEAR, Q, mealsPerUnit} from "./data.js";
import {floorOf, refCost, priceOf} from "./economy.js";
import {mtdTargetStock} from "./maketodemand.js";

const CENT = 100; // asks are whole cents (economy.js askPrice)
const toCent = x => Math.round(x * CENT) / CENT;

/**
 * Pure function. The price a seller has evidence a unit sells at, below his ask: the highest of the bids refused today and the last deal price, ignoring any at or above his ask; null when there is no such evidence.
 * @example evidencePrice([5, 3.2], 9.2, 6.4) // 6.4 (the last deal price beats the best refused bid)
 * @example evidencePrice([7.5, 3.2], 9.2, null) // 7.5 (no deal yet: the best refused bid)
 * @example evidencePrice([], 9.2, 9.2) // null (nothing sold below the ask: the ask stays)
 */
export function evidencePrice(refusedBids, ask, lastPrice) {
  const below = refusedBids.concat(lastPrice === null ? [] : [lastPrice]).filter(p => p < ask);
  return below.length ? Math.max(...below) : null;
}

/**
 * Pure function. The ask after one unsold day: it closes the share of the gap to max(target, floor) that his stock is above its target, (held - stock) / held (a heap of 2,900 against a target of 20 closes 99 percent of it, a stock a little above target a little). `held` and `stock` in the same unit.
 * @example fallenAsk(9.2, 6.4, 0, 2900, 20) // 6.42 (2,880 of 2,900 is surplus: 99.3 percent of the gap in one day, the cent left goes the next)
 * @example fallenAsk(9.2, 6.4, 0, 30, 20) // 8.27 (a third of the gap)
 * @example fallenAsk(9.2, 6.4, 7, 2900, 20) // 7.02 (toward his floor 7, which stops it the day after)
 * @example fallenAsk(9.2, 6.4, 0, 20, 20) // 9.2 (no surplus: no fall)
 */
export function fallenAsk(ask, target, floor, held, stock) {
  const to = Math.max(target, floor);
  if (held <= stock || ask <= to) return ask;
  return Math.max(to, toCent(ask - (ask - to) * (held - stock) / held));
}

/**
 * Pure function. What a seller will not sell below: 0 for a good he cannot eat himself; for food his input cost, never above his keep value (a floor above what the unit is worth to him is not a floor).
 * @example ownUseFloor(false, 4, 3) // 0 (plank: he cannot use it, so the keep-value floor does not bind)
 * @example ownUseFloor(true, 9, 5) // 5 (bread: his input cost, under his keep value)
 * @example ownUseFloor(true, 2, 5) // 2 (his keep value is lower than the cost)
 */
export const ownUseFloor = (canEat, keepFloor, cost) => (canEat ? Math.min(keepFloor, cost) : 0);

/** Pure function. The remembered ask after a sell-out. @example soldOutAsk(6.4, 0.15) // 7.36 */
export const soldOutAsk = (ask, rise) => toCent(ask * (1 + rise));

/** Query. His floor for good g under askFalls (ownUseFloor with his keep-value floor floorOf and his input cost refCost). */
const floorFor = (w, t, n, g) => ownUseFloor(mealsPerUnit(g) > 0, floorOf(w, t, n, g), refCost(n, g));

/** Query (reads n.fallAsk). The listed ask of person n for good g: the cost-and-floor ask `base`, or the lower remembered ask if he has one (never under his floorFor). */
export function askWithMemo(w, t, n, g, base) {
  const memo = n.fallAsk && n.fallAsk[g];
  return memo === undefined ? base : Math.min(base, Math.max(memo, floorFor(w, t, n, g)));
}

/**
 * Command. One seller's day end under askFalls (call once per listing after the auction): sold out -> his remembered ask rises (and is dropped when it reaches the base ask); nothing sold and stock above target -> the remembered ask falls
 * (fallenAsk); part sold -> unchanged. Mutates n.fallAsk[g]. `s` = {c: claim [id, centi, askK], who, ask, base}, `was` = the claim's centi before the auction, `refusedBids` = the bids left unmet today.
 */
export function askFallsDay(w, t, g, s, was, refusedBids) {
  const n = s.who, memo = n.fallAsk || (n.fallAsk = {});
  if (s.c[1] <= 0) { if (memo[g] !== undefined) { memo[g] = soldOutAsk(s.ask, ID.v9.askRise); if (memo[g] >= s.base) delete memo[g]; } return; }
  if (s.c[1] !== was) return;
  const target = evidencePrice(refusedBids, s.ask, priceOf(t, g));
  if (target === null) return;
  const stock = mtdTargetStock(n, n.job, DAYS_PER_YEAR) ?? 0; // not his trade (he lists a good he does not make): no target stock, all his listed stock is surplus. (askFalls with makeToDemand off throws at start, data.js applySwitches.)
  memo[g] = fallenAsk(s.ask, target, floorFor(w, t, n, g), s.c[1] / Q, stock);
}
