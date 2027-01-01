// Frontier v9 held goods (kernel3, main's job 5; switch ID.v9.lending, off by default; reviewed by theory4; Not approved by the owner). CUSTODY is separate from CLAIM: a person can HOLD goods that another person OWNS. The item is physically in the holder's store
// (n.hold[g], counted ONCE); a record in w.held says whose it is. No quantity is created. Three acts make a record: a LOAN (lendGoods: the owner gives custody, keeps the claim, and the holder promises to return it: a promise on the commitment book),
// and a TAKING without consent (takeGoods: the same record with no promise; this code decides nothing about who takes or when, the caller does). A return (returnGoods) moves custody home.
// COIN has no record: the sim spends coin out of a purse, which would break the claim; a coin loan is an IOU (credit.js: a claim on a person) and coin kept for another is a pool (pools.js).
// DEATH: a claimant who dies passes the claim to the kin heirs in town (custody stays with the holder), or it lapses to the holder when there is none. A holder who dies: the held goods go into the holder's estate chest with the CLAIM still the
// claimant's (estates.js estateHeld; the goods are not carried anywhere: the claimant collects them by the real act estatesDay has). WEAR: a held tool that wears out while held is gone: the claim becomes a claim on the person (an IOU of the item's price,
// source "conversion", the sim's own price). knownTo: who knows who holds the item (a theft the owner has not traced has the claimant out of it); enforcement and reputation read it, not the record's existence.
// WHAT IS NOT DONE (technical reason for LENDABLE): the sim has many exits that would consume or hand on a held item (eating, inputs of a craft, gifts, a sale off a stall); only tool wear is hooked, so only tools can be lent. heldDay throws, naming the record,
// if a holder holds less than the records say (an exit nobody hooked).
import {ID, G, GOODS, Q} from "./data.js";
import * as led from "./ledger.js";
import {giveGoods, takeGoods as takeHold} from "./hold.js"; // the door (takeGoods below is this file's own, different function)
import * as cm from "./commitments.js";
import {estateHeirs, log, nameOf} from "./sim.js";

/** The goods that may be held for another: those whose every exit from a person's store is hooked here (tools: wear, goods.js wearTool). */
export const LENDABLE = [G.tools];

/** Pure function (always throws). An Error naming the offending call and record. @example fail("bad", {from: 1}) // throws "frontier v9 custody: bad {"from":1}" */
const fail = (what, extra) => { throw new Error("frontier v9 custody: " + what + " " + JSON.stringify(extra)); };

/** Query. Centi-units of good g that person n holds for others. @example heldBy({held: [{holder: 3, g: 1, qty: 100}]}, {id: 3}, 1) // 100 */
export const heldBy = (w, n, g) => (w.held ?? []).filter(r => r.holder === n.id && r.g === g).reduce((s, r) => s + r.qty, 0);

/** Query. The records of the goods a person holds for others (any good). */
const recordsOf = (w, n) => (w.held ?? []).filter(r => r.holder === n.id);

/** Command. Adds a record to w.held (made on first use) and returns it. */
function addRecord(w, rec) {
  const list = (w.held ??= []), r = {id: list.reduce((m, x) => Math.max(m, x.id), 0) + 1, since: w.day, ...rec};
  list.push(r);
  return r;
}

/** Command. Removes a record from w.held. */
const dropRecord = (w, r) => w.held.splice(w.held.indexOf(r), 1);

/** Query. Checks a call that moves goods between two living people in one town: the switches, the people, the good, the quantity. Returns the good index. Throws naming the call. */
function checkMove(w, what, a, b, good, qty, extra) {
  if (!ID.v9.lending || !ID.v9.estateChest) fail("switches lending and estateChest must be on", {what});
  const g = G[good], call = {what, a: a?.id, b: b?.id, good, qty, ...extra};
  if (g === undefined || !LENDABLE.includes(g)) fail("only these goods can be held for another (their exits are hooked): " + LENDABLE.map(x => GOODS[x]).join(", "), call);
  if (!a?.alive || !b?.alive || a.id === b.id) fail("two different living people are needed", call);
  if (a.town < 0 || a.town !== b.town) fail("both must be in the same town: an item has no walker here", call);
  if (!(qty > 0) || !Number.isFinite(qty)) fail("the quantity is above 0", call);
  return g;
}

/**
 * Command. A LOAN: `from` gives custody of `qty` centi-units of a lendable good to `to`, and keeps the claim; `to` promises to return it by day `due` (a promise on the commitment book, debtor `to`, creditor `from`). Only the part of the store `from` owns can be lent.
 * Mutates both stores, w.held, the ledger and the book. Returns the record.
 * @param {object} w world @param {{from: object, to: object, good: string, qty: number, due: number, witnesses?: number[]}} spec persons are the sim's people, due is a sim day
 * @example lendGoods(w, {from: ann, to: bo, good: "tools", qty: 100, due: w.day + 30, witnesses: [cy.id]}) // bo holds ann's hoe (100 centi-units = 1 tool)
 */
export function lendGoods(w, {from, to, good, qty, due, witnesses = []}) {
  const g = checkMove(w, "lend", from, to, good, qty, {due});
  if (!Number.isFinite(due)) fail("a loan names the day it is due", {from: from.id, due});
  if (from.hold[g] - heldBy(w, from, g) < qty - led.EPS) fail("the lender owns less of it than they lend", {from: from.id, good, qty, hold: from.hold[g], heldForOthers: heldBy(w, from, g)});
  takeHold(w, undefined, from, g, qty, "lend"); giveGoods(w, undefined, to, g, qty, "lend");
  const r = addRecord(w, {g, qty, holder: to.id, claimant: from.id, how: "lent", due, witnesses: [...witnesses], knownTo: [...new Set([from.id, to.id, ...witnesses])], wornDays: 0});
  led.apply(w, "lent", led.goodQty(g), qty, led.P(from), led.HELD(to.id, from.id));
  cm.record(w, {debtor: to.id, creditor: from.id, give: [{kind: "goods", good: GOODS[g], amount: qty}], due, where: from.town, witnesses, source: "loan", token: r});
  return r;
}

/**
 * Command. A TAKING WITHOUT CONSENT: `thief` now holds `qty` of `owner`'s goods and the claim stays the owner's: the same record as a loan with NO promise and no consent. Nothing here decides who takes or when; `witnesses` are the people the caller says were present,
 * and the owner does not know who has it (knownTo has the thief and the witnesses). Mutates both stores, w.held and the ledger. Returns the record.
 * @example takeGoods(w, {thief: bo, owner: ann, good: "tools", qty: 100, witnesses: []}) // bo holds ann's hoe; ann is not in knownTo
 */
export function takeGoods(w, {thief, owner, good, qty, witnesses = []}) {
  const g = checkMove(w, "take", owner, thief, good, qty, {});
  if (owner.hold[g] - heldBy(w, owner, g) < qty - led.EPS) fail("the owner has less of it than is taken", {owner: owner.id, good, qty, hold: owner.hold[g]});
  takeHold(w, undefined, owner, g, qty, "steal"); giveGoods(w, undefined, thief, g, qty, "steal");
  const r = addRecord(w, {g, qty, holder: thief.id, claimant: owner.id, how: "taken", due: null, witnesses: [...witnesses], knownTo: [...new Set([thief.id, ...witnesses])], wornDays: 0});
  led.apply(w, "taken", led.goodQty(g), qty, led.P(owner), led.HELD(thief.id, owner.id));
  return r;
}

/**
 * Command. The holder gives `qty` (default all) of a record back to its claimant: custody moves home, the claim does not move. Both must be alive and in one town. A loan's promise is paid (done when all is back). Mutates both stores, w.held, the ledger and the book.
 * @example returnGoods(w, rec) // bo gives ann her hoe back; the promise is done
 */
export function returnGoods(w, rec, qty = rec.qty) {
  const holder = w.npcs[rec.holder], owner = w.npcs[rec.claimant];
  if (!w.held?.includes(rec)) fail("no such record", rec);
  if (!holder.alive || !owner.alive || holder.town < 0 || holder.town !== owner.town) fail("holder and owner must both be alive in one town", {rec});
  if (!(qty > 0) || qty > rec.qty + led.EPS) fail("a return is more than 0 and at most what is held", {rec, qty});
  const q = Math.min(qty, rec.qty);
  takeHold(w, undefined, holder, rec.g, q, "return"); giveGoods(w, undefined, owner, rec.g, q, "return"); rec.qty -= q;
  led.apply(w, "returned", led.goodQty(rec.g), q, led.HELD(holder.id, owner.id), led.P(owner));
  if (rec.how === "lent") cm.paid(w, rec, q, ["returned"]);
  if (rec.qty <= led.EPS) dropRecord(w, rec);
}

/**
 * Command. Called by sim.js kill BEFORE the person dies: the claim of everything they own and others hold passes equally to their kin heirs in town (the remainder to the first; custody stays with the holder, a new promise for each heir), or lapses to the holder when there is
 * no heir (or the heir is the holder). The old promise closes by itself (the creditor died). Mutates w.held, the ledger and the book. No-op without records.
 * @example claimsPass(w, ann) // bo still holds the hoe; it is now the claim of ann's daughter
 */
export function claimsPass(w, n) {
  for (const r of (w.held ?? []).filter(x => x.claimant === n.id)) {
    const holder = w.npcs[r.holder], heirs = estateHeirs(w, n).filter(h => h.id !== holder.id);
    dropRecord(w, r);
    if (!heirs.length) { led.apply(w, "claim_lapsed", led.goodQty(r.g), r.qty, led.HELD(holder.id, n.id), led.P(holder)); continue; }
    const share = Math.floor(r.qty / heirs.length);
    heirs.forEach((h, i) => {
      const q = share + (i === 0 ? r.qty - share * heirs.length : 0);
      if (!(q > 0)) return;
      const nr = addRecord(w, {g: r.g, qty: q, holder: r.holder, claimant: h.id, how: r.how, due: r.due, since: r.since, witnesses: [...r.witnesses], knownTo: [...r.knownTo], wornDays: r.wornDays});
      led.apply(w, "claim_passed", led.goodQty(r.g), q, led.HELD(holder.id, n.id), led.HELD(holder.id, h.id));
      if (r.how === "lent") cm.record(w, {debtor: holder.id, creditor: h.id, give: [{kind: "goods", good: GOODS[r.g], amount: q}], due: r.due, where: holder.town, source: "loan_inherited", token: nr});
    });
  }
}

/**
 * Query. The price of a held good that is gone, a price someone actually paid (no formula): the last deal on the stall of the holder's town (t.trade, the sim's own record of the last clearing price), else what the claimant's own unit of it cost them.
 * Throws when neither exists. Returns {price (coin per unit), from (the source, named in the event)}.
 * @example priceOfGone(w, bo, rec) // {price: 12, from: "the last deal in Elm Ford on day 840"}
 */
function priceOfGone(w, n, r) {
  const t = w.towns[n.town], deal = t.trade[r.g], cost = w.npcs[r.claimant].cost[r.g];
  if (deal) return {price: deal.price, from: "the last deal in " + t.name + " on day " + deal.day};
  if (cost !== null && cost !== undefined) return {price: cost, from: "what " + nameOf(w.npcs[r.claimant]) + " paid or made it for"};
  return fail("no price was ever paid for this good here and the owner has no cost for it", {record: r, town: t.name});
}

/**
 * Command. Called before a holder's store of good g loses `q` centi-units (a tool wears out, goods.js wearTool): when the loss reaches into what they hold for others, that part is gone and the claim becomes a claim on the person: the record shrinks, an IOU of
 * the item's price in their town (the sim's own price) is added to their debts (source "conversion"), the old promise is released. The sim's own exit then books the loss from the holder's own claim. Returns the centi-units converted.
 * @example heldGone(w, bo, G.tools, 100) // bo's borrowed hoe wore out: bo now owes ann 1 hoe's price in coin
 */
export function heldGone(w, n, g, q) {
  const L = heldBy(w, n, g);
  let gone = Math.min(L, Math.max(0, q - (n.hold[g] - L)));
  const total = gone;
  for (const r of (w.held ?? []).filter(x => x.holder === n.id && x.g === g)) {
    if (!(gone > led.EPS)) break;
    const y = Math.min(r.qty, gone), by = w.day + ID.v9.credit.creditDays, {price, from} = priceOfGone(w, n, r), coin = Math.max(1, Math.ceil(y / Q * price));
    gone -= y; r.qty -= y;
    led.apply(w, "claim_converted", led.goodQty(g), y, led.HELD(n.id, r.claimant), led.P(n));
    const iou = {to: r.claimant, coin, day: w.day, by, what: GOODS[g]}; n.iou.push(iou);
    log(w, "claim_converted", n.town, [n.id, r.claimant], -1, "The " + GOODS[g] + " " + nameOf(n) + " held for " + nameOf(w.npcs[r.claimant]) + " wore out: " + nameOf(n) + " now owes " + coin + " coin (" + price + " a unit, " + from + ")", {good: GOODS[g], qty: y / Q, coin, price, priceFrom: from});
    cm.record(w, {debtor: n.id, creditor: r.claimant, give: [{kind: "coin", amount: coin}], ask: [{kind: "goods", good: GOODS[g], amount: y, done: y}], due: by, where: n.town, source: "conversion", token: iou});
    if (r.qty <= led.EPS) { if (r.how === "lent" && cm.bookOn(w)) cm.releaseIt(w, cm.forToken(w, r), "the item wore out: the claim became an IOU"); dropRecord(w, r); }
  }
  return total;
}

/** Command. Called by goods.js wearTool each day a held tool is in use: counts the day on the records of tools the person holds for others (a later rule can price the wear). No-op without records. */
export function heldWear(w, n) { for (const r of recordsOf(w, n)) if (r.g === G.tools) r.wornDays++; }

/**
 * Command. The daily check (sim.js dayOf, before the ledger audit): every holder holds at least what the records say, and is alive. Throws naming the record when not (an exit nobody hooked, or a death nobody handled).
 * @example heldDay(w) // throws "frontier v9 custody: a holder holds less than the records say {...}"
 */
export function heldDay(w) {
  for (const r of w.held ?? []) {
    const n = w.npcs[r.holder];
    if (!n.alive) fail("a dead person still holds goods for another", r);
    if (n.hold[r.g] < heldBy(w, n, r.g) - led.EPS) fail("a holder holds less than the records say", {record: r, hold: n.hold[r.g], heldForOthers: heldBy(w, n, r.g)});
  }
}
