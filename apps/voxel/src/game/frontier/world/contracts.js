/**
 * What a town offers the player to do, from a snapshot alone: deliver goods the town is short of, bring planks or paper for an open repair
 * or book bounty of the sim, clear the bandit camp on a road. Plus the player's standing in a town and the price quotes of the town store.
 * Pure: every offer is built from numbers in the snapshot, and what a player is paid goes through the sim (adapter commands, v3/player.js);
 * nothing here pays anyone. Every number and wording here is invented, not approved by owner.
 *
 * Glossary: offer = a job a board shows; contract = an offer the player took (kept with its terms at the time it was taken); premium = coin
 * a town adds on top of the market price for goods it asked for; standing = the points the player earned in one town; level = a named
 * step of standing.
 */
import {priceRatios, DEAR} from "./diagnose.js";
import {townOf} from "./townof.js";

/** Planks a repair bounty asks for, and paper a book bounty asks for (the sim's own bounties name no amounts). */
export const REPAIR_PLANKS = 8, BOOK_PAPER = 4;
/** A delivery asks for a fifth of the town's people in units of the short good, and the town adds this share of the goods' market value as premium. */
export const DELIVER_PER_PEOPLE = 5, PREMIUM_SHARE = 0.3;
/** Standing levels: points needed, name, and the share added to every premium and bounty reward at that level (the town trusts a friend with more). */
export const LEVELS = [{from: 0, name: "Stranger", bonus: 0}, {from: 5, name: "Known", bonus: 0.1}, {from: 15, name: "Trusted", bonus: 0.2}, {from: 40, name: "Friend", bonus: 0.3}];
/** Standing points earned: one for any finished job, plus one per this many coin of reward. */
export const COIN_PER_POINT = 10;

/** Pure function. The standing level of a number of points. @example levelOf(0).name // "Stranger" @example levelOf(15).name // "Trusted" @example levelOf(99).name // "Friend" */
export const levelOf = points => [...LEVELS].reverse().find(l => points >= l.from);

/** Pure function. The next level above a number of points, or null at the top. @example nextLevel(3).name // "Known" @example nextLevel(40) // null */
export const nextLevel = points => LEVELS.find(l => l.from > points) ?? null;

/**
 * Pure function. Standing points a finished job of `reward` coin earns.
 * @example pointsFor(25) // 3
 * @example pointsFor(0) // 1
 */
export const pointsFor = reward => 1 + Math.floor(reward / COIN_PER_POINT);

/**
 * Pure function. Coin a buyer pays for `units` at a unit price (whole units, rounded up): the same rounding the sim uses (v3/player.js).
 * @example buyCost(5, 1.2) // 6
 * @example buyCost(1, 0.62) // 1
 */
export const buyCost = (units, price) => Math.ceil(units * price);

/** The smallest coin there is (a copper coin): no sale at a stall is for less (invented, not approved by the owner; a glut price that rounds to 0 is not a price). */
export const SMALLEST_COIN = 1;

/**
 * Pure function. Coin a buyer pays at a stall for `units` at the keeper's ask per unit: as buyCost (whole coin, rounded up), but a sale of one or more units is never for less than the smallest coin,
 * so a keeper whose ask has fallen to 0 sells for 1 copper (and sells several units for that 1 copper while the ask is under a copper over them). No units, no coin.
 * @example stallCost(4, 0) // 1
 * @example stallCost(5, 0.1) // 1 (5 units for 1 copper)
 * @example stallCost(5, 1.2) // 6
 * @example stallCost(17, 0.06) // 1 (a lot of 17 at 0.06 is 1.02 copper: under a copper a unit the whole coins the units reach are paid, rounded DOWN, so a lot costs 1 and not 2; invented, not approved by the owner)
 * @example stallCost(34, 0.06) // 2
 * @example stallCost(0, 0) // 0
 */
export const stallCost = (units, ask) => (units > 0 ? Math.max(SMALLEST_COIN, ask < SMALLEST_COIN ? Math.floor(units * ask + ROUND_SLACK) : buyCost(units, ask)) : 0);

/** Slack for float error in units x ask (0.1 x 10 is 1). A tolerance, not a price. */
const ROUND_SLACK = 1e-9;

/**
 * Pure function. Coin a seller gets for `units` at a unit price (rounded down), as the sim pays it.
 * @example sellGain(5, 1.2) // 6
 * @example sellGain(1, 0.62) // 0 (a single cheap unit is worth less than a coin: sell several)
 */
export const sellGain = (units, price) => Math.floor(units * price);

/**
 * Pure function. The offers a town's board shows: deliveries, repair and book bounties, guard bounties with the camp to clear.
 *
 * @param {object} town - snapshot town @param {object} snap - snapshot @param {number} standing - the player's points in this town
 * @returns {Array<{id: string, kind: "deliver"|"repair"|"book"|"guard", town: number, good?: string, qty?: number, reward: number, text: string, edge?: number, hint?: string}>}
 * @example offersOf({id: 0, name: "A", pop: 20, alive: true, stock: {grain: 1}, price: {grain: 9}, bounties: [{id: 7, kind: "repair", text: "Builders wanted in A", reward: 20}]}, {towns: [{pop: 20, stock: {grain: 50}, price: {grain: 3}, name: "B"}, {pop: 20, price: {grain: 9}}], edges: [], camps: []}, 0).map(o => o.id)
 *   // ["deliver:0:grain", "bounty:7"]
 */
export function offersOf(town, snap, standing) {
  const bonus = levelOf(standing).bonus, out = [], ratio = priceRatios(town, snap.towns);
  for (const [good, r] of Object.entries(ratio)) {
    if (r < DEAR || town.stock[good] >= town.pop) continue;
    const qty = Math.max(1, Math.ceil(town.pop / DELIVER_PER_PEOPLE)), premium = Math.ceil(qty * town.price[good] * PREMIUM_SHARE * (1 + bonus));
    const cheap = snap.towns.filter(t => t.id !== town.id && t.pop > 0 && t.stock[good] >= qty).sort((a, b) => a.price[good] - b.price[good])[0];
    out.push({id: `deliver:${town.id}:${good}`, kind: "deliver", town: town.id, good, qty, reward: premium,
      text: `${town.name} is short of ${good}: bring ${qty}`, hint: cheap ? `${good[0].toUpperCase()}${good.slice(1)} is ${cheap.price[good].toFixed(2)} coin in ${cheap.name}.` : undefined});
  }
  for (const b of town.bounties) {
    const reward = Math.ceil(b.reward * (1 + bonus));
    if (b.kind === "repair") out.push({id: `bounty:${b.id}`, kind: "repair", town: town.id, good: "plank", qty: REPAIR_PLANKS, reward, bounty: b.id, text: `${b.text}: bring ${REPAIR_PLANKS} planks`});
    else if (b.kind === "book") out.push({id: `bounty:${b.id}`, kind: "book", town: town.id, good: "paper", qty: BOOK_PAPER, reward, bounty: b.id, text: `${b.text}: bring ${BOOK_PAPER} paper`});
    else if (b.kind === "guard") {
      const camp = (snap.camps ?? []).find(c => { const e = snap.edges.find(x => x.id === c.edge); return e && (e.a === town.id || e.b === town.id); });
      if (camp) out.push({id: `bounty:${b.id}`, kind: "guard", town: town.id, edge: camp.edge, bounty: b.id, reward, text: `${b.text}: clear the bandit camp on the road`});
    }
  }
  return out;
}

/**
 * Pure function. How a taken contract stands: whether it can be handed in, what is missing, whether it can no longer be done.
 *
 * @param {object} c - the contract (an offer kept when it was taken) @param {object} snap - snapshot @param {(good: string) => number} have - units of a good the player carries
 * @returns {{ready: boolean, progress: string, dead: string|null}} dead = the reason it cannot be finished (null when it can)
 * @example contractState({kind: "deliver", good: "grain", qty: 6, town: 0}, {towns: [], edges: [], camps: []}, () => 4) // {ready: false, progress: "4 of 6 grain", dead: null}
 * @example contractState({kind: "guard", edge: 2, town: 0}, {towns: [], edges: [], camps: []}, () => 0).dead // "someone cleared the camp first" (clearing it yourself pays and ends the contract at once)
 */
export function contractState(c, snap, have) {
  if (c.kind === "guard") {
    const camp = (snap.camps ?? []).some(x => x.edge === c.edge);
    return {ready: false, progress: camp ? "the camp still stands" : "the camp is gone", dead: camp ? null : "someone cleared the camp first"};
  }
  const n = have(c.good);
  if (c.kind !== "deliver") {
    const open = townOf(snap, c.town).bounties.some(b => b.id === c.bounty);
    if (!open) return {ready: false, progress: `${Math.min(n, c.qty)} of ${c.qty} ${c.good}`, dead: "someone else filled it"};
  }
  return {ready: n >= c.qty, progress: `${Math.min(n, c.qty)} of ${c.qty} ${c.good}`, dead: null};
}
