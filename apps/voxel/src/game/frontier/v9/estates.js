// Frontier v9 estate chests (kernel2, main's order after the reviewer's finding; switch ID.v9.estateChest, off by default). Coin cannot leave the world when a person dies: when nobody inherits (no kin heir, no friend heir) it stays
// where it physically is, in the estate's CHEST in the house: a named pool with no custodian (pools.js openChest). CLAIMS are separate from custody: the dead person's open debts (their IOUs) claim first, then their kin (spouse and
// children, or parents for a child); with neither, the coin is nobody's. Custody passes only by a real act: a claimant who is in the town collects their own share; the next household that takes the house (a living adult whose home is
// that house) takes custody of the chest; and a custodian takes what is nobody's (custody without a claim, booked as "estate_taken"). Nothing is booked "outside" at a death. A claimant who died has their share become nobody's.
// What is NOT done: a stranger who opens a chest in a house nobody lives in (no rule for who or when exists in the sim, so no value was invented). GOODS (kernel3): an heirless person's store stays in the same chest, claimed the same way (creditors up to what is still owed, valued at the town's prices; then kin; else nobody), collected, taken and closed the same way; goods in a chest spoil at the stall's rate.
import {ADULT_AGE, GOODS, GOOD, Q, mealsPerUnit} from "./data.js";
import {ageOf} from "./world.js";
import {log, nameOf, houseIds, peopleOf} from "./sim.js";
import {openChest, chestFill, chestPay, chestMoveClaim, handCustody, closePool, claimKey, chestFillGoods, chestPayGoods, chestMoveGoodsClaim, chestSpoil, sharesOf, holdsGoods, chestHold} from "./pools.js";


/**
 * Pure function. How a dead person's purse is claimed: their creditors first (each up to what they were owed, in the order of the debts), then the kin equally (the rounding remainder to the first), or nobody when there is no kin.
 * [[claimant id or null (nobody), coin]], adding up to `coin`.
 * @example claimShares(100, [[4, 30], [5, 50]], [8, 9]) // [[4, 30], [5, 50], [8, 10], [9, 10]]
 * @example claimShares(20, [[4, 30]], [8]) // [[4, 20]] (the creditor takes all there is)
 * @example claimShares(12, [], []) // [[null, 12]] (nobody's)
 */
export function claimShares(coin, debts, kin) {
  const out = [];
  let left = coin;
  for (const [id, owed] of debts) { const c = Math.min(owed, left); if (c > 0) { out.push([id, c]); left -= c; } }
  if (left > 0 && kin.length) { const share = Math.floor(left / kin.length); kin.forEach((id, i) => out.push([id, share + (i === 0 ? left - share * kin.length : 0)])); } else if (left > 0) out.push([null, left]);
  return out.filter(([, c]) => c > 0);
}

/** Query. The living kin a dead person's estate is claimed by: spouse and children of a grown person, the parents of a child (anywhere in the frontier). */
function kinOf(w, n) {
  const ids = ageOf(w, n) >= ADULT_AGE ? [n.spouse, ...n.kids] : [n.mother, n.father];
  return ids.filter(id => id >= 0 && id !== n.id && w.npcs[id].alive);
}

/**
 * Command. A person died with coin and no heir: the purse goes into a new estate chest in their house, claimed by their living creditors and kin (claimShares). Mutates the dead person's coin (to 0), w.pools and the ledger; logs "estate_chest".
 * Returns the chest. Called by sim.js kill with the switch estateChest on.
 */
export function openEstateChest(w, t, n) {
  const ids = houseIds(t), house = n.home >= 0 && n.home < ids.length ? ids[n.home] : null;
  const debts = n.iou.filter(i => w.npcs[i.to].alive).map(i => [i.to, i.coin]);
  const chest = openChest(w, {name: "estate of " + nameOf(n), town: t.id, house, of: n.id});
  chest.chest.debts = debts; // kept for the goods: sim.js kill closes the debts (closeIous) before the goods are bequeathed
  chestFill(w, chest, n, claimShares(n.coin, debts, kinOf(w, n)), "estate");
  log(w, "estate_chest", t.id, [n.id], -1, "The " + chest.coin + " coin of " + nameOf(n) + " stays in the chest of " + (house === null ? "the place they lived" : "their house") + " in " + t.name + ": nobody inherits it", {coin: chest.coin, claims: {...chest.claims}, house});
  return chest;
}

/**
 * Pure function. How a dead person's goods are claimed: each creditor, in the order of the debts, takes goods (in the order of the goods table) worth what they are still owed at `price` (coin per unit), at most what there is;
 * what is left of each good goes to the kin equally (the rounding remainder to the first), or to nobody when there is no kin. [[good index, claimant id or null (nobody), centi-units]].
 * @param {number[]} hold centi-units by good index @param {Array<[number, number]>} owed [creditor id, coin still owed] @param {number[]} kin living kin ids @param {number[]} price coin per unit by good index
 * @example goodsShares([0, 300], [[4, 3]], [8], [1, 2]) // [[1, 4, 150], [1, 8, 150]] (the creditor's 3 coin buy 1.5 units at 2 each)
 * @example goodsShares([100], [], [], [1]) // [[0, null, 100]] (nobody's)
 */
export function goodsShares(hold, owed, kin, price) {
  const left = hold.slice(), out = [];
  for (const [id, coin] of owed) {
    let need = coin;
    for (let g = 0; g < left.length && need > 0; g++) {
      if (!(left[g] > 0) || !(price[g] > 0)) continue;
      const q = Math.min(left[g], need / price[g] * Q);
      out.push([g, id, q]); left[g] -= q; need -= q / Q * price[g];
    }
  }
  left.forEach((q, g) => {
    if (!(q > 0)) return;
    if (!kin.length) { out.push([g, null, q]); return; }
    const share = Math.floor(q / kin.length);
    kin.forEach((id, i) => { const part = share + (i === 0 ? q - share * kin.length : 0); if (part > 0) out.push([g, id, part]); });
  });
  return out;
}

/** Command. The estate chest of dead person n (opened for their coin or goods earlier in the same death), else a new one in their house. Mutates w.pools when it opens one. */
function chestFor(w, t, n) {
  const ids = houseIds(t);
  return (w.pools ?? []).find(p => p.chest?.of === n.id) ?? openChest(w, {name: "estate of " + nameOf(n), town: t.id, house: n.home >= 0 && n.home < ids.length ? ids[n.home] : null, of: n.id});
}

/**
 * Command. A holder died holding goods for others (custody.js): those goods go into the holder's estate chest with the CLAIM still the claimant's (nobody carries them anywhere; the claimant collects them by the real act estatesDay has, or they are taken as nobody's if the
 * claimant dies). Their records are dropped. Called by sim.js kill before the store is bequeathed. Mutates w.held, the holder's store, w.pools and the ledger. No-op when they hold nothing for others.
 * @example estateHeld(w, t, bo) // bo's borrowed hoe lies in bo's chest, still ann's
 */
export function estateHeld(w, t, n) {
  const recs = (w.held ?? []).filter(r => r.holder === n.id);
  if (!recs.length) return;
  const chest = chestFor(w, t, n);
  for (const r of recs) { chestHold(w, chest, n, r.g, r.claimant, r.qty, "estate_held"); w.held.splice(w.held.indexOf(r), 1); }
}

/**
 * Command. A person died with goods and no kin heir in town: their store goes into the estate chest of their house (the coin's chest if they left coin, else a new one), claimed by their living creditors for what the coin chest left them owed, then their kin
 * (goodsShares). Mutates the dead person's store, w.pools and the ledger; logs "estate_goods". Returns the chest, or null when they held nothing. Called by sim.js kill with the switch estateChest on.
 */
export function estateGoods(w, t, n) {
  const held = GOODS.map((_, g) => n.hold[g]);
  if (!held.some(q => q > 0)) return null;
  const chest = chestFor(w, t, n);
  const owed = (chest.chest.debts ?? []).filter(([id]) => w.npcs[id].alive).map(([id, coin]) => [id, Math.max(0, coin - (chest.claims[claimKey(id)] ?? 0))]).filter(([, c]) => c > 0);
  const shares = goodsShares(held, owed, kinOf(w, n), t.price);
  for (let g = 0; g < held.length; g++) { const mine = shares.filter(s => s[0] === g).map(([, id, q]) => [id, q]); if (mine.length) chestFillGoods(w, chest, n, g, mine, "estate_goods"); }
  log(w, "estate_goods", t.id, [n.id], -1, "The goods of " + nameOf(n) + " stay in the chest of " + (chest.chest.house === null ? "the place they lived" : "their house") + " in " + t.name + ": nobody inherits them", {goods: Object.fromEntries(held.map((q, g) => [GOODS[g], q / Q]).filter(x => x[1] > 0))});
  return chest;
}

/** Command. Each claimant of goods in the chest who lives in its town collects their share of every good; a claimant who is dead gives theirs up to nobody. Mutates the chest, the people's stores, the ledger; logs "estate_claimed". */
function collectGoods(w, chest, t) {
  for (let g = 0; g < GOODS.length; g++) {
    for (const [key, q] of sharesOf(chest, g)) {
      if (key === "-") continue;
      const p = w.npcs[+key];
      if (!p.alive) chestMoveGoodsClaim(w, chest, g, +key, null, "claimant_died");
      else if (p.town === t.id) { chestPayGoods(w, chest, g, +key, p, "estate_claimed_goods"); log(w, "estate_claimed", t.id, [p.id], -1, nameOf(p) + " collected " + (q / Q).toFixed(1) + " " + GOODS[g] + " from " + chest.name, {good: GOODS[g], qty: q / Q}); }
    }
  }
}

/** Command. The custodian of the chest (a person who took the house) takes the goods that are nobody's: custody without a claim, booked "estate_taken_goods". No-op without a custodian. */
function takeNobodysGoods(w, chest) {
  if (chest.custodian === null) return;
  for (let g = 0; g < GOODS.length; g++) if (sharesOf(chest, g).some(([key]) => key === "-")) chestPayGoods(w, chest, g, null, w.npcs[chest.custodian], "estate_taken_goods");
}

/** Command. The goods in a chest rot at the rate the town's stall has (GOOD spoil rate; food: x the town's spoilMult). Mutates the chest and the ledger. */
function spoilGoods(w, chest, t) {
  for (let g = 0; g < GOODS.length; g++) if (chest.gclaims?.[g]) chestSpoil(w, chest, g, GOOD[GOODS[g]].spoil * (mealsPerUnit(g) > 0 ? t.spoilMult : 1));
}

/**
 * Command. One day of the estate chests (called by sim.js dayOf before the ledger's day-end audit): each claimant who lives in the chest's town collects their share; a claimant who is dead gives theirs up to nobody;
 * with no custodian, a living adult whose home is the chest's house takes custody (the next household takes the house); a custodian takes what is nobody's; an empty chest is closed.
 * Mutates the chests, the people's coin, w.pools and the ledger; logs "estate_claimed" and "estate_custody".
 */
export function estatesDay(w) {
  for (const chest of [...(w.pools ?? [])]) {
    if (!chest.chest) continue;
    const t = w.towns[chest.chest.town], names = Object.keys(chest.claims);
    for (const key of names) {
      const amount = chest.claims[key];
      if (!(amount > 0) || key === "-") continue;
      const p = w.npcs[+key];
      if (!p.alive) chestMoveClaim(w, chest, +key, null, amount, "claimant_died");
      else if (p.town === t.id) { chestPay(w, chest, +key, p, amount, "estate_claimed"); log(w, "estate_claimed", t.id, [p.id], -1, nameOf(p) + " collected " + amount + " coin from " + chest.name, {coin: amount}); }
    }
    collectGoods(w, chest, t);
    if (chest.custodian !== null && !w.npcs[chest.custodian].alive) chest.custodian = null; // the holder died: the chest lies in the house again, held by nobody
    const taker = chest.custodian === null && chest.chest.house !== null ? peopleOf(w, t.id).find(p => p.alive && ageOf(w, p) >= ADULT_AGE && p.away < 0 && houseIds(t)[p.home] === chest.chest.house) : null;
    if (taker) { handCustody(w, chest, taker.id); log(w, "estate_custody", t.id, [taker.id], -1, nameOf(taker) + "'s household took the house and holds the chest of " + chest.name + " (" + chest.coin + " coin)", {coin: chest.coin}); }
    const nobodys = chest.claims[claimKey(null)] ?? 0;
    if (chest.custodian !== null && nobodys > 0) chestPay(w, chest, null, w.npcs[chest.custodian], nobodys, "estate_taken");
    takeNobodysGoods(w, chest);
    spoilGoods(w, chest, t);
    if (chest.coin === 0 && !holdsGoods(chest)) closePool(w, chest);
  }
}
