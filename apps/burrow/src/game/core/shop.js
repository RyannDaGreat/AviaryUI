/**
 * Shops: what an NPC sells, buying, selling to any NPC, and the Nurse's healing. Coins are `player.coins`.
 *
 * Every function throws on bad input (unknown NPC, item not in stock, bad slot). A refusal that a player can cause in normal play (not enough coins, pack full, locked row,
 * nothing to sell) returns `{ok: false, message}` instead. Success returns `{ok: true, message, line}`; `line` is what the NPC says (a "bought" mood line).
 */
import {SHOPS} from "../data/shops.js";
import {ITEM} from "../data/items.js";
import {NPCS} from "../data/npcs.js";

const BUY_PRICE_FACTOR = 4;  // default buy price = item value * 4 (data/shops.js)
const HEAL_COINS_PER_HP = 0.5;  // the Nurse charges this many coins per missing hit point, so a full heal from empty costs about 50 at 100 health
const COUNT_FLAG = /^npc_count_(\d+)$/;  // needs.flag values that mean "this many townspeople live here"

/** Pure function. "1 coin", "5 coins". @example coinsText(5) // "5 coins" */
const coinsText = n => `${n} coin${n === 1 ? "" : "s"}`;

/** Query. The item row for a key; throws for an unknown item. */
function itemOf(key) {
  const it = ITEM[key];
  if (!it) throw new Error(`unknown item "${key}"`);
  return it;
}

/** Query. The shop record for an NPC entity; throws if the NPC has none. */
function shopOf(npc) {
  const shop = SHOPS[npc?.key];
  if (!shop) throw new Error(`npc "${npc?.key}" has no shop`);
  return shop;
}

/**
 * Pure function. Buy price of a stock row: the row's own price, else item value * BUY_PRICE_FACTOR.
 *
 * @param {{item: string, price?: number}} row
 * @param {number} value the item's base value
 * @returns {number}
 * @example rowPrice({item: "torch"}, 2) // 8
 * @example rowPrice({item: "bomb", price: 30}, 2) // 30
 */
export const rowPrice = (row, value) => row.price ?? value * BUY_PRICE_FACTOR;

/**
 * Query. Why a stock row is locked right now, or null when it can be bought. Checks `needs.tier` (game tier), `needs.flag`: `npc_count_N` (N townspeople alive) or a game flag.
 *
 * @example lockReason(game, {item: "ferrite_pick", needs: {flag: "npc_count_2"}}) // "Needs 2 townspeople" (with one in town)
 */
export function lockReason(game, row) {
  const need = row.needs;
  if (!need) return null;
  if (need.tier !== undefined && game.tier() < need.tier) return `Needs tier ${need.tier}`;
  if (!need.flag) return null;
  const count = COUNT_FLAG.exec(need.flag);
  if (count) return game.npcs.filter(n => !n.dead).length >= Number(count[1]) ? null : `Needs ${count[1]} townspeople`;
  return game.flags[need.flag] ? null : `Needs ${need.flag.replace(/^beat_/, "defeat ").replace(/_/g, " ")}`;
}

/**
 * Query. The rows an NPC sells: `{item, name, price, locked}`; `locked` is null when buyable, else the reason in words. Empty for the Nurse.
 *
 * @returns {{item: string, name: string, price: number, locked: string|null}[]}
 */
export function shopStock(game, npc) {
  return shopOf(npc).stock.map(row => {
    const it = itemOf(row.item);
    return {item: row.item, name: it.name, price: rowPrice(row, it.value), locked: lockReason(game, row)};
  });
}

/** Query. What the NPC says for a mood ("bought", "broke"), through the NPC manager so lines rotate. */
const lineFor = (game, npc, mood) => game.npcManager.talk(npc, mood).text;

/**
 * Command. Buy n of an item: takes coins, adds items to the pack.
 *
 * @returns {{ok: boolean, message: string, line?: string}}
 */
export function buy(game, npc, itemKey, n = 1) {
  if (!Number.isInteger(n) || n < 1) throw new Error(`buy: bad count ${n}`);
  const row = shopOf(npc).stock.find(r => r.item === itemKey);
  if (!row) throw new Error(`${npc.key} does not sell "${itemKey}"`);
  const it = itemOf(itemKey), p = game.player, locked = lockReason(game, row), total = rowPrice(row, it.value) * n;
  if (locked) return {ok: false, message: locked};
  if (p.coins < total) return {ok: false, message: `Needs ${coinsText(total)}`, line: lineFor(game, npc, "broke")};
  if (!p.inv.canFit(itemKey, n)) return {ok: false, message: "Pack is full"};
  p.coins -= total;
  p.inv.add(itemKey, n);
  game.emit("sfx", {key: "coin", x: npc.x, y: npc.y, vol: 0.5});
  return {ok: true, message: `Bought ${n} ${it.name} for ${coinsText(total)}`, line: lineFor(game, npc, "bought")};
}

/**
 * Command. Sell one item from a pack slot for its value in coins. Any NPC with a shop buys anything with a value.
 *
 * @param {number} slotIndex index into `player.inv.slots`; the slot must hold `itemKey`
 * @returns {{ok: boolean, message: string}}
 */
export function sell(game, itemKey, slotIndex) {
  const it = itemOf(itemKey), p = game.player, slot = p.inv.slots[slotIndex];
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= p.inv.slots.length) throw new Error(`sell: bad slot ${slotIndex}`);
  if (!slot || slot.id !== itemKey) throw new Error(`sell: slot ${slotIndex} does not hold "${itemKey}"`);
  if (!(it.value > 0)) return {ok: false, message: `${it.name} is worth nothing`};
  p.inv.takeOne(slotIndex);
  p.coins += it.value;
  game.emit("sfx", {key: "coin", x: p.x, y: p.y, vol: 0.5});
  return {ok: true, message: `Sold ${it.name} for ${coinsText(it.value)}`};
}

/**
 * Pure function. The Nurse's price for healing `missing` hit points.
 *
 * @example healCost(80) // 40
 * @example healCost(1) // 1
 */
export const healCost = missing => Math.max(1, Math.ceil(missing * HEAL_COINS_PER_HP));

/**
 * Command. The Nurse heals the player to full for coins, in proportion to missing health.
 *
 * @returns {{ok: boolean, message: string, cost: number}}
 */
export function heal(game, npc) {
  if (NPCS[npc?.key]?.service !== "heal") throw new Error(`npc "${npc?.key}" does not heal`);
  const p = game.player, missing = p.stats.maxHpTotal - p.hp;
  if (missing <= 0) return {ok: false, message: "Already at full health", cost: 0};
  const cost = healCost(missing);
  if (p.coins < cost) return {ok: false, message: `Needs ${coinsText(cost)}`, cost, line: lineFor(game, npc, "broke")};
  p.coins -= cost;
  game.healPlayer(missing);
  return {ok: true, message: `Healed ${missing} for ${coinsText(cost)}`, cost, line: lineFor(game, npc, "bought")};
}
