/**
 * Deck rules and deck files: the checks the deck builder and the tests share. No state here, so Node can import it.
 */
import {CARD} from '../engine/registry.js';

export const DECK_FORMAT = 'penguin-summoner-deck';
export const DECK_RULES = {minMain: 40, maxVault: 15, maxCopies: 3};  // the deck rules in RULES.md; the engine itself accepts any list

/** Pure function. A new unused id for a player's deck. @example freshId(['mine-1'], 'mine') // 'mine-2' */
export function freshId(taken, base = 'mine') {
  let n = 1;
  while (taken.includes(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/**
 * Pure function. Number of cards in a counts map. @example total({a: 2, b: 1}) // 3
 */
export const total = counts => Object.values(counts ?? {}).reduce((a, b) => a + b, 0);

/**
 * Query. The problems that make a deck illegal (empty when it is legal). `limits` maps card id to the number of copies allowed.
 * @param {{main: Object, vault: Object}} deck
 * @param {Object<string, number>} limits
 * @returns {string[]}
 * @example problems({main: {a: 40}, vault: {}}, {}) // ['a: 40 copies (the most is 3)']
 */
export function problems(deck, limits) {
  const out = [];
  if (total(deck.main) < DECK_RULES.minMain) out.push(`The deck has ${total(deck.main)} cards; it needs at least ${DECK_RULES.minMain}.`);
  if (total(deck.vault) > DECK_RULES.maxVault) out.push(`The vault has ${total(deck.vault)} cards; the most is ${DECK_RULES.maxVault}.`);
  const copies = {};
  for (const part of [deck.main, deck.vault]) for (const [id, n] of Object.entries(part)) copies[id] = (copies[id] ?? 0) + n;
  for (const [id, n] of Object.entries(copies)) {
    const card = CARD(id), most = Math.min(DECK_RULES.maxCopies, limits[id] ?? DECK_RULES.maxCopies);
    if (n > most) out.push(`${card.name}: ${n} copies (the most is ${most})`);
  }
  for (const id of Object.keys(deck.main)) if (CARD(id).vault) out.push(`${CARD(id).name} belongs in the vault.`);
  for (const id of Object.keys(deck.vault)) if (!CARD(id).vault) out.push(`${CARD(id).name} cannot go in the vault.`);
  return out;
}

/** Pure function. The deck as a plain object for a file. */
export const deckToFile = deck => ({format: DECK_FORMAT, version: 1, deck: {id: deck.id, name: deck.name, main: deck.main, vault: deck.vault}});

/**
 * Query. A deck from parsed file data. Throws a readable error for the wrong kind of file or unknown cards.
 * @param {any} data
 * @param {string[]} takenIds ids the new deck must not use
 */
export function deckFromFile(data, takenIds = []) {
  if (data?.format !== DECK_FORMAT) throw new Error('This file is not a saved Penguin Summoner deck.');
  const {deck} = data;
  if (typeof deck?.main !== 'object' || deck.main === null) throw new Error('This deck file has no main deck list.');
  for (const id of [...Object.keys(deck.main), ...Object.keys(deck.vault ?? {})]) CARD(id);  // throws for an unknown card
  return {id: freshId(takenIds), name: deck.name, main: deck.main, vault: deck.vault ?? {}};
}
