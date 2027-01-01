// Frontier v9 credit: a seller may let a buyer take goods against an IOU (a debt between two named people: day, amount, promised day), repaid from the buyer's later coin.
// The seller decides by its own trust (its tie to the buyer, kin, the buyer's record of kept and broken promises) and by what it can carry (a share of its coin, less what it already lets out). No interest.
// A default is the seller's loss and a mark on the debtor's record with that seller. Every constant is ID.v9.credit (invented, not approved by owner); ID.v9.credit.on = 0 turns the channel off.
// A credit deal is an automated policy decision: its event carries the reason and the numbers (possess.js style).
import {ID, Q, MIND, FOODS} from "./data.js";
import {GOODS} from "./data.js";
import {log, nameOf} from "./sim.js";
import {tie} from "./mind.js";
import {payOut, coinFor, deliver, recordDeal, floorOf} from "./economy.js";
import {askTab} from "./tabrule.js";
import {spreadDefault, tellAlong} from "./gossip.js";
import {CENTI_PER_COPPER} from "./tabs.js";
import * as led from "./ledger.js";
import * as cm from "./commitments.js";

const C = () => ID.v9.credit;

/** Query. What a debtor owes in all to person `who` (coin of the open IOUs). */
export const owedTo = (debtor, who) => debtor.iou.filter(i => i.to === who.id).reduce((s, i) => s + i.coin, 0);

/**
 * Query. What the household of `buyer` (the living people of his town under the same head, he himself when he has none) owes in all to `seller`, coin of the open IOUs: the near tab is between two households, so the far tab rule reads the household and not the person.
 * @example householdOwed(w, buyer, seller) // 12 when the buyer owes the seller 7 and his wife 5
 */
export const householdOwed = (w, buyer, seller) => (buyer.head >= 0 ? w.living.filter(m => m.alive && m.town === buyer.town && m.head === buyer.head) : [buyer]).reduce((s, m) => s + owedTo(m, seller), 0);

/** Query. What person `who` has let out in all, over the living and the dead debtors alike (w.credit.out[who.id], kept by tryCredit / settleCredit). */
export const lentOut = (w, who) => (w.credit.out[who.id] || 0);

/**
 * Pure function. A seller's trust in a buyer: their tie, plus kinTrust when they are close kin, plus keptTrust per promise kept, minus brokenTrust per promise broken.
 * @example trustOf({tie: 0.1, kin: true, kept: 2, broken: 0}, {kinTrust: 0.3, keptTrust: 0.1, brokenTrust: 0.3}) // 0.6
 */
export const trustOf = ({tie: ty, kin, kept, broken}, c) => ty + (kin ? c.kinTrust : 0) + kept * c.keptTrust - broken * c.brokenTrust;

/** Query. Whether two people are close kin (parent, child, spouse). @example isKin({id: 1, mother: -1, father: -1, spouse: -1}, {id: -1}) // false (the player is no one's kin: -1 is also the "no mother" mark) */
export const isKin = (a, b) => (b.id >= 0 && (a.mother === b.id || a.father === b.id || a.spouse === b.id)) || (a.id >= 0 && (b.mother === a.id || b.father === a.id)); // ids below 0 are "none" and the player (-1): a founder whose mother is -1 is no kin of the player


/**
 * Command (appends an event). A keeper said no to a tab: for a food, an event "tab_refused" names the keeper, the buyer, the good and the reason with the numbers, so refusals can be counted (econ12). Returns 0 (centi-units moved: none), what tryCredit returns for a no.
 * @example refuseTab(w, t, {g: G.bread}, keeper, buyer, "the keeper has no room to lend", {}) // 0, and w.events gains {kind: "tab_refused", actors: [keeper.id, buyer.id]}; for a good that is not food nothing is logged
 */
function refuseTab(w, t, o, seller, buyer, reason, numbers) {
  if (FOODS.includes(o.g)) log(w, "tab_refused", t.id, [seller.id, buyer.id], -1, nameOf(seller) + " would not let " + nameOf(buyer) + " take " + GOODS[o.g] + " on a tab: " + reason, {seller: seller.id, buyer: buyer.id, good: GOODS[o.g], reason, numbers});
  return 0;
}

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
  const tabOn = !!ID.v9.tabCredit; // tabCredit: the near tab rule (tabrule.js askTab) decides, not trust and trustMin
  if (room <= 0) return refuseTab(w, t, o, seller, buyer, "the keeper has no room to lend (his coin share for loans is out)", why.numbers);
  if (!tabOn && trust < c.trustMin) return refuseTab(w, t, o, seller, buyer, "trust " + trust.toFixed(2) + " is under trustMin " + c.trustMin, why.numbers);
  if (!tabOn && open > 0 && rec.broken > rec.kept) return refuseTab(w, t, o, seller, buyer, "the buyer owes him already and broke more promises than he kept", why.numbers);
  let qty = maxQty;
  if (coinFor(qty, price) > room) qty = Math.floor(room / price * Q);
  const coin = coinFor(qty, price);
  if (qty <= 0 || coin <= 0) return refuseTab(w, t, o, seller, buyer, "the part he could carry is under one unit", why.numbers);
  if (tabOn) {
    const v = coin * CENTI_PER_COPPER, floorValue = Math.round(floorOf(w, t, seller, o.g) * qty / Q * CENTI_PER_COPPER), tab = askTab(seller, buyer, (householdOwed(w, buyer, seller) + (ID.v9.gossipOwes ? (seller.told?.[buyer.id]?.owes ?? 0) : 0)) * CENTI_PER_COPPER, v, floorValue); // gossipOwes: plus the coin the household was told to have out on tabs elsewhere (gossip.js)
    Object.assign(why.numbers, {p: +tab.p.toFixed(3), f: +tab.f.toFixed(3), s: tab.s, owed: tab.owed, v: tab.v, risk: +tab.risk.toFixed(1)}, ID.v9.gossipDefault ? {heard: +tab.heard.toFixed(3)} : {}, ID.v9.gossipOwes ? {heardOwes: +(seller.told?.[buyer.id]?.owes ?? 0).toFixed(2)} : {});
    if (!tab.extend) return refuseTab(w, t, o, seller, buyer, "the near tab rule: risk " + tab.risk.toFixed(1) + " is above what he can bear (p " + tab.p.toFixed(2) + ", friendship " + tab.f.toFixed(2) + ", s " + tab.s + ")", why.numbers);
  }
  const by = w.day + c.creditDays;
  s.c[1] -= qty; t.stock[o.g] -= qty; deliver(w, t, o, qty); led.sale(w, "sale_on_credit", t, o, seller, qty); recordDeal(w, t, o.g, price, qty, 0, o.holder, seller);
  const iou = {to: seller.id, coin, day: w.day, by, what: GOODS[o.g]}; buyer.iou.push(iou);
  cm.record(w, {debtor: buyer.id, creditor: seller.id, give: [{kind: "coin", amount: coin}], ask: [{kind: "goods", good: GOODS[o.g], amount: qty, done: qty}], due: by, where: t.id, source: "credit", token: iou}); // commitments.js: the goods are handed over, the coin is owed
  w.credit.out[seller.id] = lentOut(w, seller) + coin; w.credit.made++; w.credit.coin += coin;
  const pair = seller.id + ">" + buyer.id; w.credit.byPair[pair] = (w.credit.byPair[pair] || 0) + coin;
  if (ID.v9.gossipOwes) tellAlong(w, seller, buyer, coin, "owes"); // gossip.js: the lender tells his kin and friends the household has this tab out
  log(w, "iou", t.id, [seller.id, buyer.id], -1, nameOf(seller) + " let " + nameOf(buyer) + " take " + (qty / Q) + " " + GOODS[o.g] + " for " + coin + " coin on an IOU (trust " + trust.toFixed(2) + ", can carry " + room + " more), due day " + by,
    {seller: seller.id, buyer: buyer.id, good: GOODS[o.g], units: qty / Q, coin, by, decision: tabOn ? "automated policy: the near tab rule (tabrule.js askTab): the seller lends when (1 - p - f) x (owed + v) <= s" : "automated policy: the seller lends when trust >= trustMin and its open loans stay within carryShare of its coin", ...why});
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
      if (!lender.alive) { n.iou.splice(n.iou.indexOf(i), 1); if (ID.v9.gossipOwes) tellAlong(w, lender, n, -i.coin, "owes"); continue; }
      if (n.coin >= i.coin + c.repayKeep) {
        n.iou.splice(n.iou.indexOf(i), 1);
        payOut(w, n, lender, i.coin, "repay", t.id); cm.paid(w, i, i.coin, ["repay"]);
        w.credit.out[lender.id] -= i.coin; w.credit.repaid += i.coin;
        const r = lender.cr[n.id] || (lender.cr[n.id] = {kept: 0, broken: 0}); r.kept++; if (ID.v9.gossipAge) r.aged = Math.max(0, (r.aged ?? 0) - (i.aged ?? 0)); if (ID.v9.gossipOwes) tellAlong(w, lender, n, -i.coin, "owes"); // gossip.js: a repaid tab takes back the suspicion and the word that it was out
        tie(lender, n.id, MIND.apprenticeTie); tie(n, lender.id, MIND.apprenticeTie);
        log(w, "iou_repaid", t.id, [n.id, lender.id], -1, nameOf(n) + " repaid " + nameOf(lender) + " " + i.coin + " coin of an IOU from day " + i.day, {debtor: n.id, lender: lender.id, coin: i.coin, day: i.day, what: i.what});
      } else if (ID.v9.gossipAge ? ageIou(w, lender, n, i, c) : w.day > i.by) {
        n.iou.splice(n.iou.indexOf(i), 1);
        cm.broke(w, i, "lapsed"); w.credit.out[lender.id] -= i.coin; w.credit.defaulted++; w.credit.defaultedCoin += i.coin;
        const r = lender.cr[n.id] || (lender.cr[n.id] = {kept: 0, broken: 0}); r.broken++; if (ID.v9.gossipAge) r.aged = Math.max(0, (r.aged ?? 0) - (i.aged ?? 0)); if (ID.v9.gossipOwes) tellAlong(w, lender, n, -i.coin, "owes"); // the aged part of the suspicion becomes the broken count
        tie(lender, n.id, -MIND.apprenticeTie);
        if (ID.v9.gossipDefault && !ID.v9.gossipAge) spreadDefault(w, lender, n); // gossip.js: the lender tells his kin and friends, who tell theirs (with gossipAge they were told month by month as the tab aged)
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

const FULLY_AGED = 1 - 1e-9; // months of 1/creditDays add up to 1 only up to float rounding (24 x 1/24 may come to 0.9999999999999999)

/**
 * Command (switch gossipAge). One month passes on an unpaid IOU: the lender's own suspicion of the household grows by 1/creditDays of a default (his record `aged`, which tabrule.js askTab adds to the broken count), the
 * IOU's own `aged` grows with it, and he tells his kin and friends that part (gossip.js tellAlong). There is no due day: the lender writes the IOU off himself when the suspicion reaches a whole default (same time as the old
 * creditDays term, 24 months, but his trust and the town's fall month by month before it). Returns whether the IOU is fully aged (the lender writes it off now). Mutates i.aged, the lender's record and the hearers' books.
 * @example ageIou(w, lender, debtor, {aged: 0.5}, {creditDays: 24}) // false; the IOU is 0.5417 aged after it
 */
function ageIou(w, lender, debtor, i, c) {
  const step = Math.min(1 / c.creditDays, 1 - (i.aged ?? 0)), r = lender.cr[debtor.id] || (lender.cr[debtor.id] = {kept: 0, broken: 0});
  i.aged = (i.aged ?? 0) + step; r.aged = (r.aged ?? 0) + step;
  tellAlong(w, lender, debtor, step, "broken");
  return i.aged >= FULLY_AGED;
}
