// Frontier v9 estate chain (econ9; switch ID.v9.estateChain, default 0; main's ruling, not approved by the owner). Goods always have an owner and a place: the goods of a person who dies with no heir in town (and a dead trader's cargo) no
// longer fall onto the town's ground stock (t.stock with no claim: a town store, which the owner forbade). They pass by a chain, every step a named booked event:
//   1 creditors (the dead person's open IOUs, each up to what is owed, goods valued at the town's prices);  2 kin in any town (spouse and children of a grown person, the parents of a child; equal shares);
//   3 friends by tie strength (adults of the town whose tie to the dead is at least MIND.friendTie; shares in proportion to the tie);  4 the neighbours who find it: the nearest household takes the rest ("found").
// The COIN of a person with no heir in town follows the same chain (estateCoin; main's ruling): nothing goes to the outside account unless nobody adult lives in the town. Not wired: creditors by open TABS (tabs are off in the far arms); the house number stands for "nearest" because the far sim has no house positions (the
// houses are numbered in the order they were built along the town's streets): |house number of the finder - house number of the dead|, ties to the lower id, a homeless dead person: the lowest id.
import {ID, Q, GOODS, MIND, ADULT_AGE} from "./data.js";
import {ageOf} from "./world.js";
import {goodsShares} from "./estates.js";
import {peopleOf, log, nameOf} from "./sim.js";
import {roomOn} from "./room.js";
import {roomFit, waitIfGoods} from "./roomplace.js";
import {giveGoods, takeGoods} from "./hold.js";
import * as led from "./ledger.js";

/**
 * Pure function. Splits `q` into whole parts in proportion to `weights`; the rounding remainder goes to the first (heaviest listed first).
 * @param {number} q whole centi-units @param {number[]} weights positive weights
 * @returns {number[]} parts that add up to q
 * @example splitBy(10, [3, 1]) // [8, 2]  (7.5 and 2.5 floor to 7 and 2; the remainder 1 goes to the first)
 * @example splitBy(9, [1, 1, 1]) // [3, 3, 3]
 */
export function splitBy(q, weights) {
  const total = weights.reduce((a, b) => a + b, 0), parts = weights.map(x => Math.floor(q * x / total));
  parts[0] += q - parts.reduce((a, b) => a + b, 0);
  return parts;
}

/**
 * Pure function. The chain steps 1 to 3 for a store: [{g, id, q, step}] with id null for what no step placed (it goes to the finders).
 * @param {number[]} hold centi-units by good index @param {Array<[number, number]>} owed [creditor id, coin still owed]
 * @param {number[]} kin living kin ids @param {Array<[number, number]>} friends [friend id, tie] strongest first @param {number[]} price coin per unit by good index
 * @example chainShares([0, 300], [[4, 3]], [8], [], [1, 2]) // [{g: 1, id: 4, q: 150, step: "creditor"}, {g: 1, id: 8, q: 150, step: "kin"}]
 * @example chainShares([100], [], [], [[5, 0.6], [6, 0.4]], [1]) // [{g: 0, id: 5, q: 60, step: "friend"}, {g: 0, id: 6, q: 40, step: "friend"}]
 * @example chainShares([100], [], [], [], [1]) // [{g: 0, id: null, q: 100, step: "found"}]
 */
export function chainShares(hold, owed, kin, friends, price) {
  const out = [];
  for (const [g, id, q] of goodsShares(hold, owed, [], price)) {
    if (id !== null) out.push({g, id, q, step: "creditor"});
    else if (kin.length) splitBy(q, kin.map(() => 1)).forEach((part, i) => part > 0 && out.push({g, id: kin[i], q: part, step: "kin"}));
    else if (friends.length) splitBy(q, friends.map(([, tie]) => tie)).forEach((part, i) => part > 0 && out.push({g, id: friends[i][0], q: part, step: "friend"}));
    else out.push({g, id: null, q, step: "found"});
  }
  return out;
}

/** Query. Living kin anywhere in the frontier: spouse and children of a grown person, the parents of a child. */
function kinAnywhere(w, n) {
  const ids = ageOf(w, n) >= ADULT_AGE ? [n.spouse, ...n.kids] : [n.mother, n.father];
  return ids.filter(id => id >= 0 && id !== n.id && w.npcs[id].alive);
}

/** Query. Adults of the dead person's town whose tie to them is at least MIND.friendTie, [id, tie] strongest first (ties to the lower id). */
function friendsByTie(w, n) {
  if (n.town < 0) return [];
  return peopleOf(w, n.town).filter(p => p.alive && p !== n && ageOf(w, p) >= ADULT_AGE && (p.ties[n.id] || 0) >= MIND.friendTie).map(p => [p.id, p.ties[n.id]]).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
}

/**
 * Query. The adult of town `townId` who finds goods left at house number `home`: the nearest house number, ties to the lower id; null when no adult lives there.
 * @example finderOf(w, 2, 7) // person with home number 6 or 8 (a household's adult), or null in an empty town
 */
export function finderOf(w, townId, home, except = -1) {
  let best = null, bestD = Infinity;
  for (const p of peopleOf(w, townId)) {
    if (!p.alive || p.id === except || ageOf(w, p) < ADULT_AGE) continue;
    const d = home >= 0 && p.home >= 0 ? Math.abs(p.home - home) : p.id;
    if (d < bestD || (d === bestD && p.id < best.id)) { best = p; bestD = d; }
  }
  return best;
}

/**
 * Command. Moves the placed shares of one store: each recipient's store gains, `give(share, person)` takes it from the dead person's side (the caller's ledger line). Returns the centi-units still unplaced.
 * @param {Array} shares chainShares result @param {(g: number, q: number, step: string, p: object) => void} give
 */
function hand(w, shares, finder, give) {
  let unplaced = 0;
  for (const s of shares) {
    const p = s.id === null ? finder : w.npcs[s.id];
    if (!p) { unplaced += s.q; continue; }
    give(s.g, s.q, s.id === null ? "found" : s.step, p);
  }
  return unplaced;
}

/**
 * Command. A person died with goods and no heir in town (sim.js kill, switch estateChain): their store passes by the chain. Mutates the dead person's store, the recipients' stores and the ledger (kinds estate_creditor, estate_kin,
 * estate_friend, estate_found); logs "estate_chain". Anything with no finder (nobody adult lives in the town) stays in the store, and kill then books it lost (estateLost below). Returns the centi-units passed on.
 * @param {Array<[number, number]>} owed [creditor id, coin still owed], taken in kill before closeIous
 */
export function estateChain(w, t, n, owed) {
  const hold = GOODS.map((_, g) => n.hold[g]);
  if (!hold.some(q => q > 0)) return 0;
  const shares = chainShares(hold, owed.filter(([id]) => w.npcs[id].alive), kinAnywhere(w, n), friendsByTie(w, n), t.price), finder = finderOf(w, n.town, n.home, n.id), steps = {};
  const to = {}; // kernel18: who got what, kept for the near side (estate_of): person id -> good name -> centi-units
  hand(w, shares, finder, (g, q0, step, p) => { const q = roomFit(w, p, g, q0, "estate"); if (!(q > 0)) return; takeGoods(w, t, n, g, q, "estate"); giveGoods(w, t, p, g, q, "estate"); led.handOver(w, "estate_" + step, g, q, n, p); steps[step] = (steps[step] ?? 0) + q; ((to[p.id] ??= {})[GOODS[g]] ??= 0); to[p.id][GOODS[g]] += q; });
  const passed = Object.values(steps).reduce((a, b) => a + b, 0);
  const waits = roomOn() && !!finder; // room (roomplace.js): goods that fit nobody stay in the dead person's house and are offered again every day, not lost
  if (waits) waitIfGoods(w, n);
  const lost = ID.v9.estateChest || waits ? {} : Object.fromEntries(GOODS.map((name, g) => [name, n.hold[g]]).filter(([, q]) => q > 0)); // what no step placed: kill books it lost next (estateLost) unless the estate chest takes it
  (w.chained ??= {})[n.id] = {to, lost}; // made on first use: a world with no chained death has no such field
  if (passed) log(w, "estate_chain", t.id, [n.id], -1, "The goods of " + nameOf(n) + " in " + t.name + " passed to " + Object.keys(steps).join(", "), {steps: Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, v / Q]))});
  return passed;
}

/**
 * Command (switch estateChain; sim.js kill, right after estateChain). What the chain left in the dead person's store (no adult lives in the town to find it) is LOST, never put on the ground: nobody would own it and the town's
 * foodRatio would count it. It leaves the world's books as spoiled (like a dead trader's cargo that no step placed), the ledger books store -> sink "lost" (event kind "lost"), and the town logs "estate_lost" naming the person and the goods.
 * Mutates the dead person's store (to 0), w.ledger.spoiled and the ledger. Returns the centi-units lost in all.
 * @example estateLost(w, t, n) // n.hold = [0, 250] (grain 2.5 units, no finder): n.hold -> [0, 0], w.ledger.spoiled[1] += 250, event "estate_lost" {goods: {grain: 2.5}}
 */
export function estateLost(w, t, n) {
  if (roomOn() && finderOf(w, n.town, n.home, n.id)) return 0; // room (roomplace.js): an adult lives there: the goods wait in the dead person's house (estateChain registered them)
  const lost = {};
  let total = 0;
  for (let g = 0; g < GOODS.length; g++) {
    const q = n.hold[g];
    if (!(q > 0)) continue;
    takeGoods(w, t, n, g, q, "estate"); w.ledger.spoiled[g] += q; led.storeOut(w, "lost", g, q, n);
    lost[GOODS[g]] = q / Q; total += q;
  }
  if (total > 0) log(w, "estate_lost", t.id, [n.id], -1, "The goods of " + nameOf(n) + " in " + t.name + " were lost: no adult lived there to find them", {goods: lost});
  return total;
}

/**
 * Command. A trader died on the road with cargo (sim.js kill, switch estateChain): the cargo passes by the same chain, with the finders in the trader's home town (the far sim has no road positions). Mutates the caravan's cargo (to 0),
 * the recipients' stores and the ledger (kinds estate_cargo_*). Returns the centi-units passed on; what no step placed stays in c.q (kill books it lost as before).
 */
export function cargoChain(w, c, n, owed) {
  const hold = GOODS.map((_, g) => (g === c.good ? c.q : 0)), home = w.towns[c.home];
  const shares = chainShares(hold, owed.filter(([id]) => w.npcs[id].alive), kinAnywhere(w, n), friendsByTie(w, n), home.price), finder = finderOf(w, c.home, n.home, n.id);
  hand(w, shares, finder, (g, q, step, p) => { c.q -= q; giveGoods(w, home, p, g, q, "estate"); led.cargoToPerson(w, "estate_cargo_" + step, c, q, p); });
  return hold[c.good] - c.q;
}

/**
 * Pure function. The chain for a purse: [{id, coin, step}] with id null for what no step placed (it goes to the finder). Creditors first (each up to what is owed), then kin equally, then friends in proportion to the tie.
 * @param {number} coin whole coin @param {Array<[number, number]>} owed [creditor id, coin owed] @param {number[]} kin living kin ids @param {Array<[number, number]>} friends [friend id, tie] strongest first
 * @example coinShares(100, [[4, 30]], [8, 9], []) // [{id: 4, coin: 30, step: "creditor"}, {id: 8, coin: 35, step: "kin"}, {id: 9, coin: 35, step: "kin"}]
 * @example coinShares(10, [], [], [[5, 3], [6, 1]]) // [{id: 5, coin: 8, step: "friend"}, {id: 6, coin: 2, step: "friend"}]
 * @example coinShares(7, [], [], []) // [{id: null, coin: 7, step: "found"}]
 */
export function coinShares(coin, owed, kin, friends) {
  const out = [];
  let left = coin;
  for (const [id, o] of owed) { const c = Math.min(o, left); if (c > 0) { out.push({id, coin: c, step: "creditor"}); left -= c; } }
  if (left > 0 && kin.length) splitBy(left, kin.map(() => 1)).forEach((part, i) => part > 0 && out.push({id: kin[i], coin: part, step: "kin"}));
  else if (left > 0 && friends.length) splitBy(left, friends.map(([, tie]) => tie)).forEach((part, i) => part > 0 && out.push({id: friends[i][0], coin: part, step: "friend"}));
  else if (left > 0) out.push({id: null, coin: left, step: "found"});
  return out;
}

/**
 * Command. A person died with coin and no heir in town (sim.js kill, switch estateChain): the purse passes by the chain (coinShares); the nearest household finds what no step placed. Mutates the coin of the dead and the recipients and the ledger
 * (kinds estate_creditor, estate_kin, estate_friend, estate_found); logs "estate_coin_chain". What has no finder (nobody adult lives in the town) stays in n.coin for kill to send outside as before. Returns the coin passed on.
 * @param {Array<[number, number]>} owed [creditor id, coin still owed], read in kill before closeIous
 */
export function estateCoin(w, t, n, owed) {
  if (!(n.coin > 0)) return 0;
  const shares = coinShares(n.coin, owed.filter(([id]) => w.npcs[id].alive), kinAnywhere(w, n), friendsByTie(w, n)), finder = finderOf(w, n.town, n.home, n.id), steps = {};
  for (const s of shares) {
    const p = s.id === null ? finder : w.npcs[s.id];
    if (!p) continue;
    const step = s.id === null ? "found" : s.step;
    n.coin -= s.coin; p.coin += s.coin; led.pay(w, "estate_" + step, s.coin, n, p); steps[step] = (steps[step] ?? 0) + s.coin;
  }
  const passed = Object.values(steps).reduce((a, b) => a + b, 0);
  if (passed) log(w, "estate_coin_chain", t.id, [n.id], -1, "The " + passed + " coin of " + nameOf(n) + " in " + t.name + " passed to " + Object.keys(steps).join(", "), {steps});
  return passed;
}
