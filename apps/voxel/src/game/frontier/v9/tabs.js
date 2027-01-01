// Frontier v9 tabs (kernel9; spec 7.23, main's ruling; switch ID.v9.tabs, off by default; NOT approved by the owner). A TAB is a debt between two people in centi-copper (1 copper = 100 centi): goods went to A on credit, A owes B for them.
// It is not coin and not goods: no coin or good sits in it (moneyOf and goodsOf are unchanged), it is a signed number per pair: w.tabs["lo>hi"] = {d, since}, lo and hi the two person ids (the player is id -1), d > 0 = lo owes hi, d < 0 = hi owes lo.
// since = the day d first reached 100 centi (one whole copper), -1 below that (the due clock of a whole copper starts only then). The world field is made on first use: a world with no tab has no such field and its hash is unchanged.
// w.tabBook["lo>hi"] = {sale, back, paid, off, in, out} (centi, signed the same way as d) is the pair's own books: d = sale + in - back - paid - off - out. auditTabs (called by ledger.js endOfDay) flags any pair whose d differs from its book.
// Events (sim log rows): tab_entry (goods on credit, ref = the ledger event kind of the REAL goods move), tab_cancelled (goods back: a barter), tab_paid (whole coin paid, a real "repay" payment), tab_default (a write-off: the creditor's loss of goods, no coin moves).
// DEATH (tabsOnDeath, called by sim.js kill): the tab of the dead passes to the first estate heir both ways (what the dead owed and was owed); with no heir, or when the heir is the other party, it is written off.
// Not here: the creditor's willingness to extend credit (spec 7.23 rule, econ9's numbers) and the repay-keep rule; the near side asks for them and calls tab_add. credit.js's IOU list is untouched until that rule replaces it.
import {ID, MIND} from "./data.js";
import {log, nameOf, householdsOf, peopleOf} from "./sim.js";
import {payOut} from "./economy.js";
import {tie} from "./mind.js";
import {stallDeal, playerSell} from "./shopsync.js";
import {blockSale} from "./placed.js";
import {stallClose, stallOf} from "./stallsync.js";

/** The player's id in a tab (the player has no person record: the near side books the player's coin and goods). */
export const PLAYER = -1;
/** Centi-copper in one copper. */
export const CENTI_PER_COPPER = 100;
/** The ledger event kinds of the real goods moves a tab entry may name as its `ref` (TB4 pairs each entry with one such move). */
export const TAB_REFS = ["stall_deal", "player_sells", "player_buys", "pack_give", "block_sale"];

/** Pure function (always throws). An Error naming the offending call. @example fail("bad", {debtor: 1}) // throws "frontier v9 tabs: bad {"debtor":1}" */
const fail = (what, extra) => { throw new Error("frontier v9 tabs: " + what + " " + JSON.stringify(extra)); };

/**
 * Pure function. The key of the pair of two ids: the smaller id first. @example tabKey(9, 4) // "4>9"
 * @example tabKey(-1, 7) // "-1>7"
 */
export const tabKey = (a, b) => (a < b ? a + ">" + b : b + ">" + a);

/** Pure function. +1 when `debtor` is the smaller id of the pair (d > 0 then means the debtor owes), else -1. @example dirOf(4, 9) // 1 @example dirOf(9, 4) // -1 */
const dirOf = (debtor, creditor) => (debtor < creditor ? 1 : -1);

/**
 * Query. What the pair of ids `debtor`, `creditor` (already household heads) owes, in centi-copper (negative: the other side owes). Reads w.tabs only.
 * @example owesKeys({tabs: {"4>9": {d: 250, since: 3}}}, 4, 9) // 250
 * @example owesKeys({tabs: {"4>9": {d: 250, since: 3}}}, 9, 4) // -250
 * @example owesKeys({}, 4, 9) // 0
 */
const owesKeys = (w, debtor, creditor) => (w.tabs?.[tabKey(debtor, creditor)]?.d ?? 0) * dirOf(debtor, creditor) + 0; // + 0: turns -0 into 0

// Household heads (kernel10; switch ID.v9.tabHouse, default 0; NOT approved by the owner; main's ruling: a tab is between two HOUSEHOLDS). With the switch on a tab is keyed by the HEAD of each side's household (sim.js householdsOf: the lower id of a couple, else the person).
// The heads are FIXED FOR THE GAME DAY (HEADS: made when first asked, dropped by rekeyTabs at day end), so a marriage or a death in the middle of a day changes no key; rekeyTabs (sim.js dayOf, before the ledger audit) moves every tab to the new heads.
const HEADS = new WeakMap(); // world -> {day, map: person id -> head id}

/**
 * Query (fills the day's head table of the person's town on first use). The head of a person's household, the key of their tab; the player (-1) is a household of one. With the switch tabHouse off, the person themself. A person who died today keeps today's head (the table is made before the death, see tabsBeforeDeath).
 * @example headOf(w, 9) // 4: person 9 is the child of the couple 4 and 5 (4 the lower id)
 * @example headOf(w, -1) // -1
 */
export function headOf(w, person) {
  if (!ID.v9.tabHouse || person === PLAYER) return person;
  const n = w.npcs[person];
  if (!n) fail("headOf: no such person", {person});
  let c = HEADS.get(w);
  if (!c || c.day !== w.day) HEADS.set(w, c = {day: w.day, map: new Map()});
  if (!c.map.has(person)) for (const f of householdsOf(w, peopleOf(w, n.town))) for (const m of f) if (!c.map.has(m.id)) c.map.set(m.id, f[0].id); // the town's households: the people already in the table keep today's head
  return c.map.get(person) ?? person; // not in the table: a person who died on an earlier day (their tab was passed on then): their own id
}

/** Query. The living members of a person's household today (the person included), in id order. With the switch off: the person alone. @example householdOf(w, ann) // [ann, bo, cy] */
function householdOf(w, person) {
  const h = headOf(w, person), n = w.npcs[person];
  if (!ID.v9.tabHouse || person === PLAYER) return [n];
  return [...HEADS.get(w).map].filter(([, head]) => head === h).map(([id]) => w.npcs[id]).filter(m => m.alive).sort((a, b) => a.id - b.id);
}

/**
 * Query. What `debtor` owes `creditor` in centi-copper (negative: the creditor owes the debtor). Both are persons (or -1, the player): the pair is their two households. Reads w.tabs and the day's heads.
 * @example owes({tabs: {"4>9": {d: 250, since: 3}}}, 4, 9) // 250 (switch tabHouse off)
 * @example owes({tabs: {"4>9": {d: 250, since: 3}}}, 9, 4) // -250
 * @example owes({}, 4, 9) // 0
 */
export const owes = (w, debtor, creditor) => owesKeys(w, headOf(w, debtor), headOf(w, creditor));

/**
 * Query. The living people of a tab command and their town: `debtor` and `creditor` are each the player (-1) or a living person of the town `cmd.town` (with `anywhere`, a living person of any town: tab_settle and tab_default work between two towns); not the same, not both the player. Throws naming the call.
 * @returns {{debtor: object|null, creditor: object|null, t: object}} the person records (null for the player)
 */
function partiesOf(w, cmd, anywhere = false) {
  if (!ID.v9.tabs) fail("switch tabs is off", cmd);
  const t = w.towns[cmd.town];
  if (!t?.alive) fail("no living town", cmd);
  if (cmd.debtor === cmd.creditor) fail("nobody owes themselves", cmd);
  if (cmd.debtor !== PLAYER && cmd.creditor !== PLAYER && w.npcs[cmd.debtor] && w.npcs[cmd.creditor] && headOf(w, cmd.debtor) === headOf(w, cmd.creditor)) fail("one household is one purse: nobody owes their own household", cmd);
  if (cmd.debtor === PLAYER && cmd.creditor === PLAYER) fail("one side of a tab is a villager", cmd);
  const side = id => {
    if (id === PLAYER) return null;
    const n = w.npcs[id];
    if (!n?.alive || (!anywhere && n.town !== t.id)) fail(anywhere ? "the person is not alive" : "the person is not alive in the town", {cmd, id}); // anywhere: a tab is settled or written off wherever its two sides are (a trader of another town)
    return n;
  };
  return {debtor: side(cmd.debtor), creditor: side(cmd.creditor), t};
}

/** Query. Throws unless `centi` is a whole number of centi-copper, 1 or more. @example wholeCenti({centi: 40}) // returns, no error */
function wholeCenti(cmd) { if (!Number.isInteger(cmd.centi) || cmd.centi < 1) fail("centi is a whole number of centi-copper, 1 or more", cmd); }

/** Query. Throws unless `ref` names a real goods move (TAB_REFS): a tab entry or a cancel must have one. */
function needRef(cmd) { if (!TAB_REFS.includes(cmd.ref)) fail("ref is the ledger event kind of the real goods move: " + TAB_REFS.join(", "), cmd); }

/**
 * Command. Changes the pair's tab by `centi` in the books' field `field`: raising what `debtor` owes `creditor` for "sale" and "in", lowering it for "back", "paid", "off" and "out". Keeps d, the pair's book and the due clock. Mutates w.tabs, w.tabBook.
 * @param {object} w @param {number} debtor @param {number} creditor @param {"sale"|"in"|"back"|"paid"|"off"|"out"} field @param {number} centi - 1 or more
 * @returns {number} what the debtor owes the creditor now
 * @example bookKeys({day: 5}, 4, 9, "sale", 250) // 250: w.tabs["4>9"] = {d: 250, since: 5}
 */
function bookKeys(w, debtor, creditor, field, centi) {
  const key = tabKey(debtor, creditor), s = dirOf(debtor, creditor), raise = field === "sale" || field === "in";
  const tab = ((w.tabs ??= {})[key] ??= {d: 0, since: -1}), books = ((w.tabBook ??= {})[key] ??= {sale: 0, back: 0, paid: 0, off: 0, in: 0, out: 0});
  tab.d += s * (raise ? centi : -centi); books[field] += s * centi;
  tab.since = Math.abs(tab.d) >= CENTI_PER_COPPER ? (tab.since < 0 ? w.day : tab.since) : -1;
  return owesKeys(w, debtor, creditor);
}
/** Command. bookKeys for two PERSONS (or the player): the tab of their two households. Mutates w.tabs, w.tabBook. @example book(w, ann, bo, "sale", 250) // 250 (the pair of their household heads) */
const book = (w, debtor, creditor, field, centi) => bookKeys(w, headOf(w, debtor), headOf(w, creditor), field, centi);

/** Query. The ids of a tab as the sim log's actors (the player has no record). @example actorsOf(4, -1) // [4] */
const actorsOf = (...ids) => ids.filter(id => id !== PLAYER);

/** Query. A name for the log: the person's, or "the traveller" for the player. */
const nameFor = n => (n ? nameOf(n) : "the traveller");

/**
 * Command. tab_add: goods went from `creditor` to `debtor` on credit: the debtor owes `centi` more. `ref` is the ledger event kind of the REAL goods move this books (TAB_REFS). Mutates w.tabs, w.tabBook. Event row "tab_entry".
 * @param {object} cmd {kind: "tab_add", town, debtor, creditor (a person id, or -1 for the player), centi (1 or more), ref}
 * @returns {{balance: number, since: number}} what the debtor owes the creditor now (centi-copper), and the day it reached a whole copper (-1: below)
 * @example tabAdd(w, {kind: "tab_add", town: 0, debtor: 9, creditor: 4, centi: 250, ref: "stall_deal"}) // {balance: 250, since: 5}
 */
export function tabAdd(w, cmd) {
  const {debtor, creditor, t} = partiesOf(w, cmd);
  wholeCenti(cmd); needRef(cmd);
  const balance = book(w, cmd.debtor, cmd.creditor, "sale", cmd.centi);
  log(w, "tab_entry", t.id, actorsOf(cmd.debtor, cmd.creditor), -1, nameFor(debtor) + " took goods on the tab of " + nameFor(creditor) + ": " + cmd.centi + " centi-copper more, " + balance + " in all", {debtor: cmd.debtor, creditor: cmd.creditor, centi: cmd.centi, ref: cmd.ref, balance});
  return {balance, since: w.tabs[tabKey(headOf(w, cmd.debtor), headOf(w, cmd.creditor))].since};
}

/**
 * Command. tab_cancel: goods of `centi` centi-copper went from `debtor` to `creditor` (a barter): the debtor owes `centi` less. Needs a real goods move (`ref`). The tab may pass zero and flip (then the creditor owes the debtor). Mutates w.tabs, w.tabBook. Event row "tab_cancelled".
 * @param {object} cmd {kind: "tab_cancel", town, debtor, creditor, centi, ref}
 * @returns {{balance: number}} what the debtor owes the creditor now
 * @example tabCancel(w, {kind: "tab_cancel", town: 0, debtor: 9, creditor: 4, centi: 100, ref: "pack_give"}) // {balance: 150}
 */
export function tabCancel(w, cmd) {
  const {debtor, creditor, t} = partiesOf(w, cmd);
  wholeCenti(cmd); needRef(cmd);
  const balance = book(w, cmd.debtor, cmd.creditor, "back", cmd.centi);
  log(w, "tab_cancelled", t.id, actorsOf(cmd.debtor, cmd.creditor), -1, nameFor(debtor) + " gave goods back to " + nameFor(creditor) + " against the tab: " + cmd.centi + " centi-copper, " + balance + " left", {debtor: cmd.debtor, creditor: cmd.creditor, centi: cmd.centi, ref: cmd.ref, balance});
  return {balance};
}

/** Query. The coin of a villager's household: the sum over its living members (a household has one purse). With the switch tabHouse off: the person's own coin. @example householdCoin(w, ann) // 7: ann holds 7 and her husband 0 */
const householdCoin = (w, n) => householdOf(w, n.id).reduce((s, m) => s + m.coin, 0);

/**
 * Command. `debtor`'s household pays `coin` to `creditor`: the debtor's own coin first, then the other members' in id order, each a real "repay" payment (payOut). Throws when the household holds less (the caller checked). Mutates the members' and the creditor's coin.
 * @example payFromHousehold(w, ann, bo, 5, 0) // ann holds 2, her husband 9: ann pays 2, he pays 3
 */
function payFromHousehold(w, debtor, creditor, coin, town) {
  let left = coin;
  for (const m of [debtor, ...householdOf(w, debtor.id).filter(m => m !== debtor)]) {
    const take = Math.min(m.coin, left);
    if (take > 0) { payOut(w, m, creditor, take, "repay", town); left -= take; }
  }
  if (left) fail("the household does not hold the coin", {debtor: debtor.id, coin});
}

/** Command. The villager's record of the player: one kept or broken promise and the tie change dt (n.cr[-1], n.ties[-1], the keys tab_ask reads). Mutates n. @example noteOfPlayer(n, "broken", -0.1) // n.cr[-1].broken++ */
function noteOfPlayer(n, which, dt) {
  const r = n.cr[PLAYER] || (n.cr[PLAYER] = {kept: 0, broken: 0});
  r[which]++; tie(n, PLAYER, dt);
}

/**
 * Command. tab_settle: the debtor pays whole coin against what they owe. `coin` whole copper (default: every whole copper of the tab, floor(d / 100)); the fraction stays. Two villagers: a real payment ("repay": coin moves, ledger event "repay"), the debtor must hold `coin + keep`;
 * when they do not, or the tab is below a whole copper, NOTHING moves and {paid: 0} comes back (a decision, not an error). The creditor's record of kept promises and their tie to the debtor rise (as credit.js repayment). The player on one side: the near side moves the coin (the existing player_buys / player_sells coin
 * events); send `viaPlayerCoin` = the whole copper the player handed over or took, the command only lowers the tab by that. Mutates the tab and both purses.
 * @param {object} cmd {kind: "tab_settle", town, debtor, creditor, coin?, keep? (coin the debtor must keep: econ9's repay rule, default 0), viaPlayerCoin?}
 * @returns {{paid: number, balance: number}} whole copper paid (0: nothing), what the debtor owes now (centi)
 * @example tabSettle(w, {kind: "tab_settle", town: 0, debtor: 9, creditor: 4}) // {paid: 2, balance: 50}: 250 centi owed, 2 copper paid
 */
export function tabSettle(w, cmd) {
  const {debtor, creditor, t} = partiesOf(w, cmd, true), owed = owes(w, cmd.debtor, cmd.creditor), wholes = Math.floor(owed / CENTI_PER_COPPER);
  const viaPlayer = cmd.viaPlayerCoin !== undefined, coin = viaPlayer ? cmd.viaPlayerCoin : cmd.coin ?? wholes;
  if (viaPlayer !== (!debtor || !creditor)) fail("viaPlayerCoin is sent when, and only when, the player is a side of the tab", cmd);
  if (!Number.isInteger(coin) || coin < 0 || coin > wholes) fail("coin is a whole number of copper, at most the whole copper the tab holds (" + wholes + ")", cmd);
  if (coin === 0 || (!viaPlayer && householdCoin(w, debtor) < coin + (cmd.keep ?? 0))) return {paid: 0, balance: owed};
  if (!viaPlayer) payFromHousehold(w, debtor, creditor, coin, t.id);
  const balance = book(w, cmd.debtor, cmd.creditor, "paid", coin * CENTI_PER_COPPER);
  if (!viaPlayer) { const r = creditor.cr[debtor.id] || (creditor.cr[debtor.id] = {kept: 0, broken: 0}); r.kept++; tie(creditor, debtor.id, MIND.apprenticeTie); tie(debtor, creditor.id, MIND.apprenticeTie); }
  else if (ID.v9.tabHouse && creditor) noteOfPlayer(creditor, "kept", MIND.apprenticeTie); // the player paid a villager: the villager's record of the player (tab_ask reads cr[-1], ties[-1])
  log(w, "tab_paid", t.id, actorsOf(cmd.debtor, cmd.creditor), -1, nameFor(debtor) + " paid " + nameFor(creditor) + " " + coin + " coin of the tab, " + balance + " centi-copper left", {debtor: cmd.debtor, creditor: cmd.creditor, coppers: coin, balance});
  return {paid: coin, balance};
}

/**
 * Command. tab_default: the creditor writes off what the debtor owes (all of it, or `centi` of it): the creditor's loss of the goods they let go. No coin moves. A villager creditor marks the debtor's record broken and their tie falls (as credit.js). Mutates the tab. Event row "tab_default".
 * @param {object} cmd {kind: "tab_default", town, debtor, creditor, centi? (default all)}
 * @returns {{lost: number, balance: number}} the centi-copper written off, what is still owed
 * @example tabDefault(w, {kind: "tab_default", town: 0, debtor: 9, creditor: 4}) // {lost: 250, balance: 0}
 */
export function tabDefault(w, cmd) {
  const {debtor, creditor, t} = partiesOf(w, cmd, true), owed = owes(w, cmd.debtor, cmd.creditor), lost = cmd.centi ?? owed;
  if (!Number.isInteger(lost) || lost < 1 || lost > owed) fail("centi is a whole number of centi-copper, at most what is owed (" + owed + ")", cmd);
  const balance = book(w, cmd.debtor, cmd.creditor, "off", lost);
  if (creditor && debtor) { const r = creditor.cr[debtor.id] || (creditor.cr[debtor.id] = {kept: 0, broken: 0}); r.broken++; tie(creditor, debtor.id, -MIND.apprenticeTie); }
  else if (ID.v9.tabHouse && creditor) noteOfPlayer(creditor, "broken", -MIND.apprenticeTie); // the player did not pay a villager
  log(w, "tab_default", t.id, actorsOf(cmd.debtor, cmd.creditor), -1, nameFor(debtor) + " did not pay " + nameFor(creditor) + " the " + lost + " centi-copper of the tab (the creditor's loss of goods; no coin moves)", {debtor: cmd.debtor, creditor: cmd.creditor, lost, balance});
  return {lost, balance};
}

/**
 * Command. tab_sale: ONE command for a sale on the tab: the real goods move (`deal`, a stall_deal or a player_sell command) and the tab entry together, so they cannot be out of step; optionally part of the deal's coin pays what the buyer owed already.
 * stall_deal: the buyer owes the keeper (ref "stall_deal"). player_sell: the villager owes the player (ref "player_sells"); a refused deal (its {refused} answer) adds nothing. `centi` = the part of the price left owing (1 or more); the deal's own `coin` is what changed hands now
 * (0 or more). `settle` whole copper of that coin are applied to the tab (the coin already moved with the deal): the tab falls by 100 x settle after the entry; at most the deal's coin and at most what is owed. Mutates what the deal and tab_add mutate.
 * @param {object} cmd {kind: "tab_sale", deal: {kind: "stall_deal"|"player_sell"|"block_sale", town, ...}, centi, settle?}
 * @returns {{deal: object, balance: number}|{refused: string}}
 * @example tabSale(w, {kind: "tab_sale", deal: {kind: "stall_deal", town: 0, keeper: 4, buyer: 9, good: "bread", units: 2, coin: 0}, centi: 250}) // {deal: {units: 2, coin: 0}, balance: 250}
 */
export function tabSale(w, cmd) {
  const deal = cmd.deal;
  const sides = {stall_deal: {debtor: deal?.buyer, creditor: deal?.keeper, ref: "stall_deal", run: stallDeal}, player_sell: {debtor: deal?.person, creditor: PLAYER, ref: "player_sells", run: playerSell}, block_sale: {debtor: deal?.buyer, creditor: deal?.owner, ref: "block_sale", run: blockSale}}[deal?.kind];
  if (!sides) fail("deal is a stall_deal, a player_sell or a block_sale command", cmd);
  const add = {kind: "tab_add", town: deal.town, debtor: sides.debtor, creditor: sides.creditor, centi: cmd.centi, ref: sides.ref};
  partiesOf(w, add); wholeCenti(add); // everything the entry needs is checked BEFORE the goods move
  const asked = cmd.settle ?? 0;
  if (!Number.isInteger(asked) || asked < 0 || asked > (deal.coin ?? 0)) fail("settle is whole copper and at most the deal's coin", cmd);
  const settle = Math.min(asked, Math.max(0, Math.floor((owes(w, add.debtor, add.creditor) + add.centi) / CENTI_PER_COPPER))); // decided HERE from what is owed at this moment, never from the number the caller read earlier (the page's answers are late: the keeper may have bought from the buyer on a tab in between, market12; the coin above it stays with the keeper as the sale's coin)
  const done = sides.run(w, deal);
  if (done.refused) return done;
  tabAdd(w, add);
  if (settle) { const balance = book(w, add.debtor, add.creditor, "paid", settle * CENTI_PER_COPPER); log(w, "tab_paid", w.towns[deal.town].id, actorsOf(add.debtor, add.creditor), -1, "part of the coin of the sale paid the tab: " + settle + " copper, " + balance + " centi-copper left", {debtor: add.debtor, creditor: add.creditor, coppers: settle, balance}); }
  return {deal: done, balance: owes(w, add.debtor, add.creditor)};
}

/**
 * Command. stall_close with a tab (market10): the traveller (the player) bought goods at the stall and left part of the price owing. ONE command: the stall closes (stallsync.js, the goods sold to the player, the coin earned) and ONE tab entry is booked (debtor the player, creditor the person who lists the stall, ref "player_buys"), everything checked BEFORE anything closes.
 * `cmd.tab` = {centi (1 or more: the part of the price left owing), price? (centi-copper, the WHOLE price of the sale: must equal earned coin x 100 + centi; the market learns it), settle? (whole copper of the coin earned that pay the player's older tab with the lister: the tab falls by 100 x settle after the entry)}. The sale needs at least one unit sold. Mutates what stall_close and tab_add mutate.
 * @param {object} cmd {kind: "stall_close", town, person, good, units, coin, from: {units, coin}, tab: {centi, price?, settle?}}
 * @returns {{sold: number, earned: number, balance: number}} the stall_close answer and what the player owes the lister now (centi-copper)
 * @example tabStallClose(w, {kind: "stall_close", town: 0, person: 7, good: "stone", units: 1, coin: 12, from: {units: 4, coin: 12}, tab: {centi: 250}}) // {sold: 3, earned: 0, balance: 250}
 */
export function tabStallClose(w, cmd) {
  const {tab, ...close} = cmd, s = stallOf(w, cmd.person);
  if (!s) fail("tab on a stall_close needs a stall that is open (a stall closed by its keeper's death cannot take a tab)", cmd);
  const add = {kind: "tab_add", town: cmd.town, debtor: PLAYER, creditor: s.person, centi: tab?.centi, ref: "player_buys"}, settle = tab.settle ?? 0, sold = cmd.from?.units - cmd.units, earned = cmd.coin - cmd.from?.coin;
  partiesOf(w, add); wholeCenti(add);
  if (!(sold >= 1)) fail("a tab needs at least one unit sold", cmd);
  if (tab.price !== undefined && tab.price !== earned * CENTI_PER_COPPER + tab.centi) fail("price is the whole price in centi-copper: earned coin x 100 + centi (" + (earned * CENTI_PER_COPPER + tab.centi) + ")", cmd);
  if (!Number.isInteger(settle) || settle < 0 || settle > earned || (settle > 0 && settle * CENTI_PER_COPPER > owes(w, add.debtor, add.creditor) + add.centi)) fail("settle is whole copper, at most the coin earned and at most what is owed after the entry", cmd);
  const done = stallClose(w, {...close, price: earned * CENTI_PER_COPPER + tab.centi});
  tabAdd(w, add);
  if (settle) { const balance = book(w, add.debtor, add.creditor, "paid", settle * CENTI_PER_COPPER); log(w, "tab_paid", w.towns[cmd.town].id, actorsOf(add.debtor, add.creditor), -1, "part of the coin of the sale paid the tab: " + settle + " copper, " + balance + " centi-copper left", {debtor: add.debtor, creditor: add.creditor, coppers: settle, balance}); }
  return {...done, balance: owes(w, add.debtor, add.creditor)};
}

/**
 * Command. Called by sim.js kill when person n dies (after estateHeirs): every tab of theirs goes to the first heir, both ways (what they owed and what they were owed); with no heir, or when the heir is the other party, it is written off (what they owed: a default, the creditor's
 * loss; what they were owed: forgiven). Booked in the pairs' books ("out" from the dead's pair, "in" into the heir's). Mutates w.tabs, w.tabBook. No-op for a world with no tabs.
 * @param {object} w @param {object} n - the dying person @param {object[]} heirs - estateHeirs(w, n)
 * @example tabsOnDeath(w, n, [heir]) // the tab of n with person 4 is now the tab of the heir with person 4
 */
export function tabsOnDeath(w, n, heirs) {
  if (ID.v9.tabHouse && [...HEADS.get(w).map].some(([id, head]) => head === n.id && id !== n.id && w.npcs[id].alive)) return; // the household lives on: its tab stays under the old head's key today, rekeyTabs gives it the new head at day end. Only the LAST member's death passes the tab on.
  for (const key of Object.keys(w.tabs ?? {})) {
    const [lo, hi] = key.split(">").map(Number);
    if (lo !== n.id && hi !== n.id) continue;
    const other = lo === n.id ? hi : lo, d = owesKeys(w, n.id, other); // d > 0: n owed `other`; d < 0: `other` owed n
    if (d === 0) continue;
    const heir = heirs[0], heirKey = heir ? headOf(w, heir.id) : null; // the heir's household takes the tab
    const debtor = d > 0 ? n.id : other, creditor = d > 0 ? other : n.id, amount = Math.abs(d);
    if (!heir || heirKey === other) { bookKeys(w, debtor, creditor, "off", amount); log(w, "tab_default", n.town, actorsOf(n.id, other), -1, "the tab of " + nameOf(n) + " with " + nameFor(w.npcs[other]) + " (" + amount + " centi-copper) was written off at the death", {debtor, creditor, lost: amount, death: true}); continue; }
    bookKeys(w, debtor, creditor, "out", amount);
    bookKeys(w, d > 0 ? heirKey : other, d > 0 ? other : heirKey, "in", amount);
    log(w, "tab_passed", n.town, actorsOf(n.id, other, heir.id), -1, "the tab of " + nameOf(n) + " with " + nameFor(w.npcs[other]) + " (" + amount + " centi-copper) passed to " + nameOf(heir), {from: n.id, heir: heir.id, other, amount});
  }
}

/**
 * Command. Called by sim.js kill BEFORE the person dies (switch tabHouse): makes today's head table of their town, so a death changes no head today (tabsOnDeath and the household's other members read the table). No-op with the switch off.
 * @example tabsBeforeDeath(w, n) // headOf(w, n.id) is now fixed for the day
 */
export function tabsBeforeDeath(w, n) { headOf(w, n.id); }

/**
 * Command. Day end (sim.js dayOf, before the ledger audit; switch tabHouse): moves every tab to the households' new heads. A pair whose key changes is booked out of the old pair and in to the new one ("out"/"in": the tab is the same debt, no coin or good moves); a pair whose two sides became ONE household (a marriage) is closed the same way ("tab_merged": one purse owes nothing to itself).
 * A tab under a dead head goes to the head of the first living member of that household. Throws when a tab sits under a dead head with no living member (tabsOnDeath should have passed it). Mutates w.tabs, w.tabBook; drops the head table.
 * @example rekeyTabs(w) // Ann (id 4) married Bo (id 2): the tab "4>9" is now "2>9"
 */
export function rekeyTabs(w) {
  if (!w.tabs) return;
  const old = HEADS.get(w)?.map; HEADS.delete(w);
  const newHead = id => {
    if (id === PLAYER) return PLAYER;
    if (w.npcs[id].alive) return headOf(w, id);
    const heir = [...(old ?? [])].map(([m]) => m).filter(m => old.get(m) === id && w.npcs[m].alive).sort((a, b) => a - b)[0];
    if (heir === undefined) fail("a tab sits under a dead head with no living household member", {id});
    return headOf(w, heir);
  };
  for (const key of Object.keys(w.tabs)) {
    const [lo, hi] = key.split(">").map(Number), d = w.tabs[key].d;
    if (d === 0) continue;
    const nlo = newHead(lo), nhi = newHead(hi);
    if (tabKey(nlo, nhi) === key) continue;
    const debtor = d > 0 ? lo : hi, creditor = d > 0 ? hi : lo, amount = Math.abs(d), nd = debtor === lo ? nlo : nhi, nc = debtor === lo ? nhi : nlo;
    bookKeys(w, debtor, creditor, "out", amount);
    if (nd === nc) { log(w, "tab_merged", w.npcs[lo]?.town ?? w.npcs[hi].town, actorsOf(nd), -1, "the tab of " + nameFor(w.npcs[debtor]) + " with " + nameFor(w.npcs[creditor]) + " (" + amount + " centi-copper) is one household's now: closed", {debtor, creditor, amount}); continue; }
    bookKeys(w, nd, nc, "in", amount);
    log(w, "tab_rekeyed", (w.npcs[nd] ?? w.npcs[nc]).town, actorsOf(nd, nc), -1, "the tab of two households is now under the heads " + nameFor(w.npcs[nd]) + " and " + nameFor(w.npcs[nc]) + " (" + amount + " centi-copper)", {debtor: nd, creditor: nc, amount});
  }
}

/**
 * Query. The audit of the tabs, in the shape of ledger.js endOfDay mismatches [{key, book, world, which: "tab"}] (empty when clean): each pair's d must equal its book, the ids must be people who are alive or the player, and no tab may sit between two ids
 * that are not people of the world. Reads w only.
 * @example auditTabs({tabs: {"4>9": {d: 100, since: 1}}, tabBook: {"4>9": {sale: 100, back: 0, paid: 0, off: 0, in: 0, out: 0}}, npcs: [], day: 2}).length // 2: neither person is alive
 */
export function auditTabs(w) {
  const bad = [], flag = (what, book, world) => bad.push({key: "tab|" + what, book, world, which: "tab"});
  for (const [key, tab] of Object.entries(w.tabs ?? {})) {
    const b = w.tabBook?.[key];
    if (!b) { flag(key + " no book", 0, tab.d); continue; }
    const booked = b.sale + b.in - b.back - b.paid - b.off - b.out;
    if (booked !== tab.d) flag(key + " d", booked, tab.d);
    for (const id of key.split(">").map(Number)) if (tab.d !== 0 && id !== PLAYER && !w.npcs[id]?.alive) flag(key + " person " + id + " not alive", 0, tab.d);
    if (!Number.isInteger(tab.d)) flag(key + " fraction of a centi", Math.round(tab.d), tab.d);
  }
  return bad;
}
