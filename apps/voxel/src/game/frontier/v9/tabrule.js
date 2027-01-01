// econ9 (spec 7.23 THE RULE; not approved by the owner; every constant invented): when does a creditor B put a sale to A on the tab? Pure rule plus the one query that reads the people.
// Used by kernel9's tab_ask (near side asks the sim) and, behind a switch, by the far market. Nothing here changes coin or goods: it only answers yes or no with its numbers.
import {ID} from "./data.js";
import {isKin} from "./credit.js";
import {owes, PLAYER} from "./tabs.js";

/** Prior weight of a tie in the belief that the debtor repays: a0 = 1 + TIE_WEIGHT x max(0, tie) + kin, b0 = 1 + TIE_WEIGHT x max(0, -tie) (spec 7.23: 2). Invented. */
export const TIE_WEIGHT = 2;
/** Prior added to the repay belief when the two are close kin (spec 7.23: [kin] = 1). Invented. */
export const KIN_WEIGHT = 1;
/** Friendship (the creditor's tie to the debtor, 0..1) from which a hungry debtor is no stranger: a close friend gets food on the tab whatever he owes (main's ruling 12-31). Invented, not approved by the owner. */
export const CLOSE_TIE = 0.5;
/** Weight of what others told the creditor about the debtor against the creditor's own record (spec 7.23: h = gossipWeight x the creditor's tie to the teller; no gossip is kept yet, so told counts are 0). */
export const NO_GOSSIP = {kept: 0, broken: 0};

/**
 * Pure function. B's belief p that A repays (a Beta mean) and B's friendship f for A.
 * p = (a0 + kept + told.kept) / (a0 + b0 + kept + broken + told.kept + told.broken), a0 = 1 + TIE_WEIGHT max(0, tie) + KIN_WEIGHT [kin], b0 = 1 + TIE_WEIGHT max(0, -tie); f = max(0, tie).
 * @param {{tie: number, kin: boolean, kept: number, broken: number, told?: {kept: number, broken: number}}} x - B's tie to A (-1..1), kin, B's own record with A, what others told B
 * @returns {{p: number, f: number}}
 * @example beliefOf({tie: 0, kin: false, kept: 0, broken: 0}) // {p: 0.5, f: 0}  (a stranger: coin flip)
 * @example beliefOf({tie: 0.5, kin: false, kept: 3, broken: 0}) // {p: 0.8333, f: 0.5} (a friend who repaid 3 times)
 * @example beliefOf({tie: -0.4, kin: false, kept: 0, broken: 2}) // {p: 0.2083, f: 0}
 */
export function beliefOf({tie, kin, kept, broken, told = NO_GOSSIP}) {
  const a0 = 1 + TIE_WEIGHT * Math.max(0, tie) + (kin ? KIN_WEIGHT : 0), b0 = 1 + TIE_WEIGHT * Math.max(0, -tie);
  return {p: (a0 + kept + told.kept) / (a0 + b0 + kept + broken + told.kept + told.broken), f: Math.max(0, tie)};
}

/**
 * Pure function. Whether B puts the next entry v on A's tab: (1 - p - f) x (D + v) <= s. s = what B gains from the sale beyond his own floor (v - floor value of the goods). Units: centi-copper for D, v and s.
 * Surplus goods (floor 0, s = v) go to any stranger with p >= .5 up to D about v; a friend with p + f >= 1 gets any tab; food B needs (s about 0) goes only to a near-certain repayer or a friend.
 * @param {{p: number, f: number, owed: number, v: number, s: number}} x - belief, what A owes B now, the entry, B's gain
 * @returns {{extend: boolean, risk: number}} risk = (1 - p - f) x (owed + v): the loss B expects, in centi-copper (negative: B expects no loss)
 * @example willExtend({p: 0.5, f: 0, owed: 0, v: 30, s: 30}) // {extend: true, risk: 15}
 * @example willExtend({p: 0.5, f: 0, owed: 100, v: 30, s: 30}) // {extend: false, risk: 65}
 * @example willExtend({p: 0.5, f: 0.5, owed: 900, v: 30, s: 0}) // {extend: true, risk: 0} (a friend: any tab)
 * @example willExtend({p: 0.67, f: 0, owed: 958, v: 100, s: 100, kin: true, need: true}).extend // true (hungry kin: the old debt of 958 does not send him away; without `need` the risk 349 exceeds the gain 100)
 * @example willExtend({p: 0.5, f: 0, owed: 958, v: 100, s: 100, kin: false, need: true}).extend // false (a stranger who is hungry is still refused)
 */
export function willExtend({p, f, owed, v, s, kin = false, need = false}) {
  const risk = (1 - p - f) * (owed + v);
  return {extend: risk <= s || (need && (kin || f >= CLOSE_TIE)), risk}; // need: the debtor is hungry and the goods are food he can eat (main's ruling 12-31, not approved by the owner): no old debt sends hungry kin or a close friend away, the tab grows; a stranger is still judged by the risk
}

/**
 * Query. B's decision on putting a sale of value v (centi-copper) to A on the tab, with the numbers it rests on (for the event's reason). Reads B's tie, kin and record with A (B.ties, B.cr, isKin) and the tab D.
 * @param {object} B creditor person @param {object} A debtor person (both with ties, cr, mother, father, spouse, id)
 * @param {number} owed what A owes B now (centi-copper, tabs.js owes; 0 when none) @param {number} v the entry (centi-copper) @param {number} floorValue B's own floor value of the goods (centi-copper; 0 for surplus)
 * @returns {{extend: boolean, p: number, f: number, s: number, risk: number, owed: number, v: number}}
 * @example askTab(B, A, 0, 30, 0) // {extend: true, p: 0.5, f: 0, s: 30, risk: 15, owed: 0, v: 30} (a stranger buying a surplus stone worth .3 copper)
 */
export function askTab(B, A, owed, v, floorValue, need = false) {
  const rec = B.cr[A.id] ?? {kept: 0, broken: 0}, told = ID.v9.gossipDefault ? (B.told?.[A.id] ?? NO_GOSSIP) : NO_GOSSIP, kin = isKin(B, A), b = beliefOf({tie: B.ties[A.id] ?? 0, kin, kept: rec.kept, broken: rec.broken + (ID.v9.gossipAge ? (rec.aged ?? 0) : 0), told}), s = v - floorValue; // gossipDefault: what others told B (gossip.js)
  return {...willExtend({...b, owed, v, s, kin, need}), ...b, s, owed, v, heard: told.broken, need};
}

/**
 * Pure function. The creditor's words when he says no (a template, not a model's text: market9 may replace it). Chosen by why: he is owed already, or he does not know the debtor well enough.
 * @example wordsNo({owed: 250, p: 0.5, f: 0}) // "You still owe me 250 centi-copper. Settle that first."
 * @example wordsNo({owed: 0, p: 0.2, f: 0}) // "I do not know you well enough to let you take it on credit. Pay now."
 */
export function wordsNo({owed, p, f}) {
  return owed > 0 && p + f >= 0.5 ? "You still owe me " + owed + " centi-copper. Settle that first." : "I do not know you well enough to let you take it on credit. Pay now.";
}

/**
 * Query. tab_ask: would villager creditor B put an entry of `centi` on the tab of debtor A (a villager, or the player, id -1)? Changes nothing. The player has no record: B's tie to him and B's record with him are read as B.ties[-1] and B.cr[-1] and are unset unless the near side writes them, so the traveller is a stranger (tie 0, kept 0, broken 0, p 0.5).
 * @param {object} w @param {{kind: "tab_ask", town: number, debtor: number, creditor: number, centi: number, floorCenti: number}} cmd - floorCenti = B's own floor value of the goods (0 for surplus); optional need = true when the debtor is hungry and the goods are food he can eat (kin or a close friend of the creditor then get it on the tab whatever they owe: willExtend), optional pending = centi the debtor has bought at an open stall that the sim has not booked yet (added to what he owes)
 * @returns {{ok: boolean, why: {numbers: object}, words: string}} words only when ok is false
 * @example tabAsk(w, {kind: "tab_ask", town: 0, debtor: -1, creditor: 4, centi: 30, floorCenti: 0}) // {ok: true, why: {numbers: {p: 0.5, f: 0, s: 30, owed: 0, v: 30, risk: 15}}, words: ""}
 */
export function tabAsk(w, cmd) {
  if (!ID.v9.tabs) throw new Error("frontier v9 tab_ask: switch tabs is off " + JSON.stringify(cmd));
  const t = w.towns[cmd.town], B = w.npcs[cmd.creditor], A = cmd.debtor === PLAYER ? {id: PLAYER, mother: -2, father: -2, spouse: -2} : w.npcs[cmd.debtor];
  if (!t?.alive || !B?.alive || B.town !== t.id || cmd.creditor === PLAYER) throw new Error("frontier v9 tab_ask: the creditor is a living villager of the town " + JSON.stringify(cmd));
  if (!A || (cmd.debtor !== PLAYER && (!A.alive || A.town !== t.id)) || cmd.debtor === cmd.creditor) throw new Error("frontier v9 tab_ask: the debtor is the player or another living villager of the town " + JSON.stringify(cmd));
  if (cmd.need !== undefined && typeof cmd.need !== "boolean") throw new Error("frontier v9 tab_ask: need is true or false " + JSON.stringify(cmd));
  if (cmd.pending !== undefined && (!Number.isInteger(cmd.pending) || cmd.pending < 0)) throw new Error("frontier v9 tab_ask: pending is 0 or more, whole centi-copper " + JSON.stringify(cmd));
  if (!Number.isInteger(cmd.centi) || cmd.centi < 1 || !Number.isInteger(cmd.floorCenti) || cmd.floorCenti < 0) throw new Error("frontier v9 tab_ask: centi is 1 or more, floorCenti 0 or more, whole centi-copper " + JSON.stringify(cmd));
  const r = askTab(B, A, Math.max(0, owes(w, cmd.debtor, cmd.creditor)) + (cmd.pending ?? 0), cmd.centi, cmd.floorCenti, cmd.need === true), {extend, ...numbers} = r;
  return {ok: extend, why: {numbers}, words: extend ? "" : wordsNo(numbers)};
}
