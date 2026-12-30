// Frontier v9 credit: a seller may let a buyer take goods against an IOU (a debt between two named people: day, amount, promised day), repaid from the buyer's later coin.
// The seller decides by its own trust (its tie to the buyer, kin, the buyer's record of kept and broken promises) and by what it can carry (a share of its coin, less what it already lets out). No interest.
// A default is the seller's loss and a mark on the debtor's record with that seller. Every constant is ID.v9.credit (invented, not approved by owner); ID.v9.credit.on = 0 turns the channel off.
// A credit deal is an automated policy decision: its event carries the reason and the numbers (possess.js style).
import {ID, Q, MIND} from "./data.js";
import {GOODS} from "./data.js";
import {log, nameOf} from "./sim.js";
import {tie} from "./mind.js";
import {payOut, coinFor, deliver, recordDeal} from "./economy.js";

const C = () => ID.v9.credit;

/** Query. What a debtor owes in all to person `who` (coin of the open IOUs). */
export const owedTo = (debtor, who) => debtor.iou.filter(i => i.to === who.id).reduce((s, i) => s + i.coin, 0);

/** Query. What person `who` has let out in all, over the living and the dead debtors alike (w.credit.out[who.id], kept by tryCredit / settleCredit). */
export const lentOut = (w, who) => (w.credit.out[who.id] || 0);

/**
 * Pure function. A seller's trust in a buyer: their tie, plus kinTrust when they are close kin, plus keptTrust per promise kept, minus brokenTrust per promise broken.
 * @example trustOf({tie: 0.1, kin: true, kept: 2, broken: 0}, {kinTrust: 0.3, keptTrust: 0.1, brokenTrust: 0.3}) // 0.6
 */
export const trustOf = ({tie: ty, kin, kept, broken}, c) => ty + (kin ? c.kinTrust : 0) + kept * c.keptTrust - broken * c.brokenTrust;

/** Query. Whether two people are close kin (parent, child, spouse). */
export const isKin = (a, b) => a.mother === b.id || a.father === b.id || b.mother === a.id || b.father === a.id || a.spouse === b.id;


/**
 * Command. The credit hook of runMarket (economy.js fill): the buyer cannot pay for a deal the seller's ask allows, and the seller may carry it. Moves up to maxQty centi-units against an IOU (never more than the seller's room to carry),
 * settles the deal itself (stall, goods, price books) and returns the centi-units moved (0: the seller said no). Mutates the buyer's IOU list and the books; the event holds the seller's reason and numbers.
 * @param {object} o the order (payers, holder, g, kind) @param {object} s the listing {c, who, ask}
 */
export function tryCredit(w, t, o, s, price, maxQty) {
  const c = C();
  if (!c.on || price <= 0 || o.consume === true) return 0;
  const buyer = o.payers[0], seller = s.who;
  if (!buyer || buyer === seller || !seller.alive) return 0;
  const rec = seller.cr[buyer.id] || {kept: 0, broken: 0}, kin = isKin(seller, buyer), ty = seller.ties[buyer.id] || 0;
  const trust = trustOf({tie: ty, kin, kept: rec.kept, broken: rec.broken}, c);
  const room = Math.floor(c.carryShare * seller.coin) - lentOut(w, seller);
  const open = owedTo(buyer, seller);
  const why = {numbers: {trust: +trust.toFixed(2), trustMin: c.trustMin, tie: +ty.toFixed(2), kin, kept: rec.kept, broken: rec.broken, sellerCoin: seller.coin, lentOut: lentOut(w, seller), room, price}};
  if (trust < c.trustMin || room <= 0 || open > 0 && rec.broken > rec.kept) return 0;
  let qty = maxQty;
  if (coinFor(qty, price) > room) qty = Math.floor(room / price * Q);
  const coin = coinFor(qty, price);
  if (qty <= 0 || coin <= 0) return 0;
  const by = w.day + c.creditDays;
  s.c[1] -= qty; t.stock[o.g] -= qty; deliver(w, t, o, qty); recordDeal(w, t, o.g, price, qty, 0, o.holder, seller);
  buyer.iou.push({to: seller.id, coin, day: w.day, by, what: GOODS[o.g]});
  w.credit.out[seller.id] = lentOut(w, seller) + coin; w.credit.made++; w.credit.coin += coin;
  const pair = seller.id + ">" + buyer.id; w.credit.byPair[pair] = (w.credit.byPair[pair] || 0) + coin;
  log(w, "iou", t.id, [seller.id, buyer.id], -1, nameOf(seller) + " let " + nameOf(buyer) + " take " + (qty / Q) + " " + GOODS[o.g] + " for " + coin + " coin on an IOU (trust " + trust.toFixed(2) + ", can carry " + room + " more), due day " + by,
    {seller: seller.id, buyer: buyer.id, good: GOODS[o.g], units: qty / Q, coin, by, decision: "automated policy: the seller lends when trust >= trustMin and its open loans stay within carryShare of its coin", ...why});
  return qty;
}

/**
 * Command. Once a day, after the market: every debtor in the town who holds the coin (their debt plus repayKeep) repays their oldest IOU first (an event "paid", what "repay", and a thanks that raises trust and the kept-record); an IOU past its day is a default
 * (an event "iou_default": the lender's loss, a mark on the debtor's record, trust falls); an IOU to a dead lender is forgiven, one of a dead debtor is a default. Mutates coin, IOUs, ties and the books.
 */
export function settleCredit(w, t, list) {
  const c = C();
  if (!c.on) return;
  for (const n of list) {
    for (const i of n.iou.slice()) {
      const lender = w.npcs[i.to];
      if (!lender.alive) { n.iou.splice(n.iou.indexOf(i), 1); continue; }
      if (n.coin >= i.coin + c.repayKeep) {
        n.iou.splice(n.iou.indexOf(i), 1);
        payOut(w, n, lender, i.coin, "repay", t.id);
        w.credit.out[lender.id] -= i.coin; w.credit.repaid += i.coin;
        const r = lender.cr[n.id] || (lender.cr[n.id] = {kept: 0, broken: 0}); r.kept++;
        tie(lender, n.id, MIND.apprenticeTie); tie(n, lender.id, MIND.apprenticeTie);
        log(w, "iou_repaid", t.id, [n.id, lender.id], -1, nameOf(n) + " repaid " + nameOf(lender) + " " + i.coin + " coin of an IOU from day " + i.day, {debtor: n.id, lender: lender.id, coin: i.coin, day: i.day, what: i.what});
      } else if (w.day > i.by) {
        n.iou.splice(n.iou.indexOf(i), 1);
        w.credit.out[lender.id] -= i.coin; w.credit.defaulted++; w.credit.defaultedCoin += i.coin;
        const r = lender.cr[n.id] || (lender.cr[n.id] = {kept: 0, broken: 0}); r.broken++;
        tie(lender, n.id, -MIND.apprenticeTie);
        log(w, "iou_default", t.id, [n.id, lender.id], -1, nameOf(n) + " did not repay " + nameOf(lender) + " the " + i.coin + " coin of an IOU from day " + i.day + " by day " + i.by + " (the lender's loss)", {debtor: n.id, lender: lender.id, coin: i.coin, day: i.day, by: i.by, what: i.what, held: n.coin});
      }
    }
  }
}

/** Command. A person dies: their IOUs are defaults to their lenders (the lenders' loss); what they were owed is forgiven. Mutates the credit books and the lenders' records. */
export function closeIous(w, n) {
  for (const i of n.iou) {
    const lender = w.npcs[i.to];
    w.credit.out[lender.id] -= i.coin; w.credit.defaulted++; w.credit.defaultedCoin += i.coin;
  }
  n.iou = [];
}
