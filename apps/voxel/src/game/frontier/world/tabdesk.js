/**
 * The tab, near side (market9, job 2; main's ruling, spec 7.23; not approved by the owner). A sale for less than a copper cannot be paid in a coin, so the price goes on a TAB between the two people: what one owes the other, in hundredths of a copper
 * (centi-copper, whole numbers: the sim's tab is whole centi, v9/tabs.js). A sale adds its price to the buyer's tab; whenever the tab reaches a whole copper the buyer hands over that many coins in the same exchange and keeps the fraction on the tab; goods
 * going the other way lower it. The sim keeps the tab (commands tab_sale, tab_owes); this file holds the plain rules the desks share and the words. Nothing here moves anything.
 *
 * Glossary: tab = what A owes B, centi-copper (100 = 1 copper); price = the whole price of a sale, centi; pay now = the whole coppers handed over with the sale.
 */

/** Centi-copper in one copper (the sim's v9/tabs.js CENTI_PER_COPPER: a tab is a whole number of hundredths of a copper). */
export const CENTI_PER_COPPER = 100;
/** The player's id on a tab (the sim's: v9/tabs.js PLAYER). */
export const PLAYER = -1;
/** The sim commands a sale on the tab needs (v9/tabs.js, listed in `capabilities` when the switch tabs is on). */
export const TAB_COMMANDS = ["tab_sale", "tab_owes"];

/**
 * Pure function. Whether a sim lists the tab commands.
 * @param {string[]|undefined} capabilities
 * @example hasTabs(["tab_sale", "tab_owes", "tab_add"]) // true
 * @example hasTabs(["player_sell"]) // false
 */
export const hasTabs = capabilities => TAB_COMMANDS.every(c => (capabilities ?? []).includes(c));

/**
 * Pure function. Whether a sim also says when a villager lends on a tab (the command tab_ask, v9/tabrule.js): without it a villager keeper sells only whole coppers, as before the tab.
 * @example hasTabAsk(["tab_sale", "tab_owes", "tab_ask"]) // true
 * @example hasTabAsk(["tab_sale", "tab_owes"]) // false
 */
export const hasTabAsk = capabilities => hasTabs(capabilities) && (capabilities ?? []).includes("tab_ask");

/**
 * Pure function. The credit a sale adds to the buyer's tab: what they owe after it, less what they owed (a buyer owed money starts from 0, the part that only cancels what the seller owed them is no credit). 0 means the sale is paid in coin and cancelling: the seller lends nothing.
 * @param {number} owed centi the buyer owes the seller now @param {number} price centi @param {number} paid whole copper handed over with the sale
 * @example creditOf(0, 30, 0) // 30
 * @example creditOf(80, 30, 1) // 0 (they owed 80 and now owe 10: the tab fell, the seller lends nothing new)
 * @example creditOf(0, 250, 2) // 50
 * @example creditOf(-50, 30, 0) // 0 (the seller owed them 50 and still does)
 */
export const creditOf = (owed, price, paid) => Math.max(0, tabAfter(owed, price, paid) - Math.max(0, owed));

/**
 * Pure function. A price in copper (a number, as a player types it) as whole centi-copper, or null when it is not a whole number of hundredths (the sim keeps whole centi: 0.005 of a copper cannot be on a tab).
 * @example centiOf(0.3) // 30
 * @example centiOf(2) // 200
 * @example centiOf(0.005) // null
 * @example centiOf(-1) // null
 */
export function centiOf(copper) {
  const centi = Math.round(copper * CENTI_PER_COPPER);
  return Number.isFinite(copper) && copper >= 0 && Math.abs(centi - copper * CENTI_PER_COPPER) < 1e-6 ? centi : null;
}

/**
 * Pure function. An amount of centi-copper in words a stranger understands.
 * @example copperWords(30) // "0.3 of a copper"
 * @example copperWords(5) // "0.05 of a copper"
 * @example copperWords(100) // "1 copper"
 * @example copperWords(150) // "1.5 copper"
 * @example copperWords(0) // "nothing"
 */
export function copperWords(centi) {
  if (centi === 0) return "nothing";
  const copper = +(centi / CENTI_PER_COPPER).toFixed(2);
  return copper < 1 ? `${copper} of a copper` : `${copper} copper`;
}

/**
 * Pure function. The whole coppers handed over with a sale on the tab: every whole copper of the new balance (what was owed plus this price), never below 0 (a buyer who is owed money pays nothing); the fraction stays on the tab.
 * The buyer pays only when they hold those coppers and `keep` more (spec 7.23 SETTLE: the debtor keeps repayKeep coin, v9 data credit.repayKeep); a buyer with less keeps the tab open past a copper and pays a later sale.
 * @param {number} owed centi the buyer owes the seller now (negative: the seller owes the buyer) @param {number} price centi of this sale
 * @param {number} [held] whole copper the buyer holds (default: as many as it takes) @param {number} [keep] whole copper the buyer keeps back (default 0)
 * @returns {number} whole copper
 * @example payNow(0, 30) // 0 (0.3 of a copper: nothing is handed over)
 * @example payNow(80, 30) // 1 (the tab reaches 1.1 copper: 1 is paid, 0.1 stays)
 * @example payNow(80, 30, 5, 5) // 0 (they hold 5, and must keep 5 beyond the 1 they would pay: the tab stays open)
 * @example payNow(80, 30, 6, 5) // 1
 * @example payNow(-50, 30) // 0
 * @example payNow(0, 450) // 4
 */
export function payNow(owed, price, held = Infinity, keep = 0) {
  const coppers = Math.max(0, Math.floor((owed + price) / CENTI_PER_COPPER));
  return held >= coppers + keep ? coppers : 0;
}

/**
 * Pure function. The tab after a sale: what was owed plus the price, less the coppers paid now.
 * @example tabAfter(80, 30, 1) // 10
 * @example tabAfter(0, 30, 0) // 30
 */
export const tabAfter = (owed, price, paid) => owed + price - paid * CENTI_PER_COPPER;

/**
 * Pure function. What a person's tab with the player is, in words, from the player's side: `tab` = what the person owes the player (centi; negative: the player owes them).
 * @param {string} name @param {number} tab
 * @returns {string|null} null when the tab is clear
 * @example tabLine("Ivo", 30) // "Ivo owes you 0.3 of a copper."
 * @example tabLine("Ivo", -150) // "You owe Ivo 1.5 copper."
 * @example tabLine("Ivo", 0) // null
 */
export const tabLine = (name, tab) => (tab > 0 ? `${name} owes you ${copperWords(tab)}.` : tab < 0 ? `You owe ${name} ${copperWords(-tab)}.` : null);

/**
 * Pure function. What a seller says when he will not keep a tab for the player, from the numbers of his answer (sim tab_ask why.numbers: owed = what the player owes him in centi-copper, p = his belief that the player repays, f = his friendship): he is owed already, or he does not know the player well enough.
 * Same cases as the sim's wordsNo (v9/tabrule.js); the words are the near side's, in coppers a person can say.
 * @param {string} name @param {{owed: number, p: number, f: number}} numbers
 * @example noTabWords("Ulf Yarrow", {owed: 300, p: 0.5, f: 0}) // "Ulf Yarrow will not keep a tab for you: you still owe them 3 copper. Pay that first."
 * @example noTabWords("Ulf Yarrow", {owed: 0, p: 0.3, f: 0}) // "Ulf Yarrow will not keep a tab for you: they do not know you well enough. Pay now."
 */
export const noTabWords = (name, {owed, p, f}) => (owed > 0 && p + f >= 0.5
  ? `${name} will not keep a tab for you: you still owe them ${copperWords(owed)}. Pay that first.`
  : `${name} will not keep a tab for you: they do not know you well enough. Pay now.`);

/**
 * Pure function. How a player pays a price when buying on a tab: the whole coppers of the price now (as many as the player holds), the rest owed to the seller (a part under a copper, or what the player cannot pay). Not approved by the owner (the owner has not said how a player splits a price).
 * @param {number} price - centi-copper @param {number} heldCoppers - the player's coin in copper (valueOf of the purse)
 * @returns {{paid: number, owed: number}} paid = whole coppers handed over now; owed = centi-copper left on the tab
 * @example playerSplit(250, 5) // {paid: 2, owed: 50}
 * @example playerSplit(250, 1) // {paid: 1, owed: 150}
 * @example playerSplit(30, 5) // {paid: 0, owed: 30}
 */
export const playerSplit = (price, heldCoppers) => {
  const paid = Math.min(Math.floor(price / CENTI_PER_COPPER), Math.floor(heldCoppers));
  return {paid, owed: price - paid * CENTI_PER_COPPER};
};

/**
 * Pure function. The price of one unit in the words the window uses when the stall sells one unit at a time (tabs on: a price under a copper goes on a tab, so there are no lots): the real price a unit, never a rounded lot ("8 for a copper" cost 1.04: playtest8).
 * @param {number} ask - copper a unit
 * @example priceWords(0.13) // "0.13 of a copper each"
 * @example priceWords(1.2704) // "1.27 copper each"
 * @example priceWords(2) // "2 copper each"
 */
export const priceWords = ask => `${copperWords(Math.round(ask * CENTI_PER_COPPER))} each`;

/**
 * Pure function. What the buy window says of what the player already owes a seller, and what can be done about it: nothing when owed nothing; under a copper it cannot be paid in coin; with no coin there is nothing to pay it with; else it can be paid (the Pay button follows).
 * @param {string} name - the seller @param {number} owed - centi-copper @param {number} heldCoppers - whole coppers in the player's purse
 * @example debtWords("Wim Reed", 2037, 0) // "You owe Wim Reed 20.37 copper already, and you carry no coin to pay it with."
 * @example debtWords("Wim Reed", 4, 9) // "You owe Wim Reed 0.04 of a copper already. That is under a copper: it stays on your tab until it is a coin you can hand over."
 * @example debtWords("Wim Reed", 2037, 30) // "You owe Wim Reed 20.37 copper already."
 * @example debtWords("Wim Reed", 0, 30) // ""
 */
export function debtWords(name, owed, heldCoppers) {
  if (owed <= 0) return "";
  const already = `You owe ${name} ${copperWords(owed)} already`;
  if (owed < CENTI_PER_COPPER) return `${already}. That is under a copper: it stays on your tab until it is a coin you can hand over.`;
  return heldCoppers < 1 ? `${already}, and you carry no coin to pay it with.` : `${already}.`;
}

/**
 * Pure function. The note of a buy on a tab: what it is worth, what is handed over, what goes on the tab; a price under the smallest coin (a copper) says why nothing is handed over.
 * @param {string} name - the seller @param {{total: number, centi: number}} tab - centi-copper: the price and the part owed @param {string} handed - what is handed over now ("no coin", "2 copper coin") @param {string} back - what comes back ("" for nothing)
 * @example tabNote("Wim Reed", {total: 13, centi: 13}, "no coin", "") // "It is worth 0.13 of a copper: less than the smallest coin (a copper), so it goes on your tab, which you settle with a whole copper once it reaches one. You hand over no coin, and owe Wim Reed 0.13 of a copper: they will keep a tab for you."
 * @example tabNote("Wim Reed", {total: 104, centi: 4}, "1 copper coin", "") // "It is worth 1.04 copper. You hand over 1 copper coin, and owe Wim Reed 0.04 of a copper: they will keep a tab for you."
 */
export const tabNote = (name, {total, centi}, handed, back) => `It is worth ${copperWords(total)}${total < CENTI_PER_COPPER ? ": less than the smallest coin (a copper), so it goes on your tab, which you settle with a whole copper once it reaches one" : ""}. You hand over ${handed}${back ? ` and get ${back} back` : ""}, and owe ${name} ${copperWords(centi)}: they will keep a tab for you.`;

/**
 * Pure function. The words after a buy on a tab: what came, what was handed over, what THIS purchase put on the tab and what the player owes the seller in all (the sim's tab and the stall's pending part, so the whole debt, not just this purchase).
 * @param {string} name @param {number} qty @param {string} good @param {string} hand - "you hand over ..." @param {number} added - centi this purchase put on the tab (0 for none) @param {number} owedAll - centi owed in all now
 * @example boughtWords("Wim Reed", 150, "grain", "you hand over no coin", 1947, 2037) // "Bought 150 grain from Wim Reed: you hand over no coin. This purchase put 19.47 copper on your tab; you owe Wim Reed 20.37 copper in all (it is written down when they close the stall)."
 * @example boughtWords("Wim Reed", 8, "grain", "you hand over 1 copper coin", 0, 0) // "Bought 8 grain from Wim Reed: you hand over 1 copper coin."
 */
export const boughtWords = (name, qty, good, hand, added, owedAll) => `Bought ${qty} ${good} from ${name}: ${hand}${added ? `. This purchase put ${copperWords(added)} on your tab; you owe ${name} ${copperWords(owedAll)} in all (it is written down when they close the stall)` : ""}.`;
