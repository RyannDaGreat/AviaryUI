/**
 * The books of the Mine Shaft Colony: who holds what and who pays whom. Pure logic on one plain record per site (the ledger); colony.js moves the gnomes and calls these when
 * a step ends. The loop: miners dig ore at the faces and carry it to the dock bin of their level; the hoist lifts the docks' ore to the surface bin; the carter takes it
 * to the smelter's hopper; the smelter makes ingots (two ore each); the carter takes ingots to the buyer at the scales, who pays the company's till; on payday the foreman
 * pays the wages out of the till and the workers spend them at the company store (the keeper's takings). The player trades with the keeper: ore sold to the store goes to the
 * surface bin (the carter takes it on), the store sells light and bread.
 *
 * The ledger is kept for the session, like a village stall's stock (occupations/economy.js).
 */
import {LEVELS} from "./layout.js";

/** Coins the foundry pays per ingot, ore per ingot at the forge, the wage per worker per payday, ore a hand carries at once, and ore the hoist leaves at a dock below this (the skip comes for any ore after IDLE_SECONDS). */
export const PRICE = {ingot: 3, wage: 2, orePerIngot: 2, carry: 4, hoistLeast: 3};
/** What the company store sells ([item, pack]: light, bread and a pick for the miners) and buys (ore and ingots). Data, so tests/trade_rules.mjs can read it without the 3D parts of colony.js. */
export const STORE_SELLS = [["torch", 12], ["trail_loaf", 3], ["lantern", 1], ["rope", 6], ["copper_pickaxe", 1]], STORE_BUYS = ["coal", "copper_lump", "iron_lump", "iron_ingot", "copper_ingot", "sunstone"];
/** Workers on the payroll (miners, hoistman, carter, smelter, buyer, keeper). */
export const WORKERS = LEVELS.count + 5;

/**
 * Pure function. A new ledger for a site.
 *
 * @param {string} key - "cx,cz"
 * @example newLedger("0,0").dock // [0, 0, 0]
 */
export const newLedger = key => ({key, dock: Array(LEVELS.count).fill(0), bin: 0, hopper: 0, shelf: 0, shipped: 0, till: 0, store: 0, mined: 0, smelted: 0, wagesPaid: 0, payDay: -1});

/**
 * Command. Ore reaches a level's dock bin.
 * @example const l = newLedger("a"); toDock(l, 2, 3); l.dock[1] // 3
 */
export const toDock = (l, level, n) => { l.dock[level - 1] += n; l.mined += n; };

/**
 * Pure function. The level the skip should serve: the dock with the most ore when it holds at least `least`, else any dock with ore when `idle` (nothing else to do). 0 for none.
 *
 * @param {number[]} dock @param {boolean} idle
 * @example whichDock([0, 4, 1], false) // 2
 * @example whichDock([0, 1, 0], false) // 0
 * @example whichDock([0, 1, 0], true) // 2
 */
export function whichDock(dock, idle) {
  const most = Math.max(...dock);
  return most >= (idle ? 1 : PRICE.hoistLeast) ? dock.indexOf(most) + 1 : 0;
}

/**
 * Command. The skip loaded at a level goes up and tips into the surface bin. Returns the ore moved.
 * @example const l = newLedger("a"); toDock(l, 1, 5); hoist(l, 1) // 5
 */
export function hoist(l, level) { const n = l.dock[level - 1]; l.dock[level - 1] = 0; l.bin += n; return n; }

/**
 * Command. The carter takes up to PRICE.carry ore from the surface bin; returns how many.
 * @example const l = newLedger("a"); l.bin = 6; takeBin(l) // 4
 */
export function takeBin(l) { const n = Math.min(PRICE.carry, l.bin); l.bin -= n; return n; }

/** Command. The carter puts ore in the hopper. @example const l = newLedger("a"); toHopper(l, 4); l.hopper // 4 */
export const toHopper = (l, n) => { l.hopper += n; };

/**
 * Command. The smelter makes one ingot from the hopper when it holds enough ore. Returns whether it did.
 * @example const l = newLedger("a"); toHopper(l, 2); smelt(l) // true
 * @example smelt(newLedger("a")) // false
 */
export function smelt(l) {
  if (l.hopper < PRICE.orePerIngot) return false;
  l.hopper -= PRICE.orePerIngot; l.shelf++; l.smelted++;
  return true;
}

/** Command. The carter takes the ingots off the shelf (up to PRICE.carry); returns how many. @example const l = newLedger("a"); l.shelf = 2; takeShelf(l) // 2 */
export function takeShelf(l) { const n = Math.min(PRICE.carry, l.shelf); l.shelf -= n; return n; }

/** Command. The buyer weighs n ingots and pays the company's till. Returns the coins. @example const l = newLedger("a"); sellIngots(l, 3) // 9 */
export function sellIngots(l, n) { const coins = n * PRICE.ingot; l.till += coins; l.shipped += n; return coins; }

/**
 * Command. Payday: the foreman pays every worker's wage out of the till as far as it goes; the workers' wages end up at the company store (they spend them there). Returns the coins paid.
 *
 * @param {object} l @param {number} day - the world's day count
 * @example const l = newLedger("a"); l.till = 100; payDay(l, 4) // 16
 * @example const l = newLedger("a"); l.till = 5; payDay(l, 4) // 5
 */
export function payDay(l, day) {
  const paid = Math.min(l.till, PRICE.wage * WORKERS);
  l.till -= paid; l.store += paid; l.wagesPaid += paid; l.payDay = day;
  return paid;
}
