/**
 * Facts about a deck (a list of card ids): the cost curve, the mix of card types, colours, and whether it is legal.
 * Deck rules are game rules (see RULES.md, "Building a deck"), not interface limits.
 */
import {cardDef} from '../engine/cards.js';
import {COLORS} from '../engine/mana.js';

/** A deck needs at least this many cards: with fewer, a normal game runs out of cards too soon. Game rule. */
export const MIN_DECK = 40;
/** Most copies of one card that is not a basic spring. Game rule. */
export const MAX_COPIES = 4;
/** The curve chart groups every cost from this one up into its last column. */
export const CURVE_COLUMNS = 8;

/**
 * Pure function. A count with its noun, in the right number.
 *
 * @param {number} n
 * @param {string} noun - singular
 * @returns {string}
 *
 * @example plural(1, 'card') // '1 card'
 * @example plural(40, 'card') // '40 cards'
 */
export const plural = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;

/**
 * Pure function. Counts of each card id.
 *
 * @param {string[]} cards
 * @returns {Map<string, number>} in first-seen order
 *
 * @example [...countCards(['a', 'b', 'a'])] // [['a', 2], ['b', 1]]
 */
export function countCards(cards) {
  const counts = new Map();
  for (const id of cards) counts.set(id, (counts.get(id) || 0) + 1);
  return counts;
}

/**
 * Query. Summary numbers for a deck.
 *
 * @param {string[]} cards - card ids with repeats
 * @returns {{total: number, springs: number, curve: number[], types: Object<string, number>, colors: Object<string, number>, averageCost: number}}
 *   `curve[i]` counts non-spring cards of cost i (the last column is `CURVE_COLUMNS - 1` and up); `colors` counts coloured symbols in costs
 */
export function deckStats(cards) {
  const curve = Array(CURVE_COLUMNS).fill(0);
  const types = {};
  const colors = Object.fromEntries(COLORS.map((c) => [c, 0]));
  let springs = 0;
  let costSum = 0;
  let spells = 0;
  for (const id of cards) {
    const def = cardDef(id);
    types[def.type] = (types[def.type] || 0) + 1;
    if (def.type === 'spring') {
      springs++;
      continue;
    }
    spells++;
    costSum += def.cmc;
    curve[Math.min(def.cmc, CURVE_COLUMNS - 1)]++;
    for (const c of COLORS) colors[c] += def.costP.pips[c] || 0;
  }
  return {total: cards.length, springs, curve, types, colors, averageCost: spells ? costSum / spells : 0};
}

/**
 * Query. Rule problems of a deck, as sentences. An empty list means the deck is legal.
 *
 * @param {string[]} cards
 * @returns {string[]}
 *
 * @example deckProblems(['spring_F']) // ['The deck needs at least 40 cards.']
 */
export function deckProblems(cards) {
  const problems = [];
  if (cards.length < MIN_DECK) problems.push(`The deck needs at least ${MIN_DECK} cards.`);
  for (const [id, n] of countCards(cards)) {
    const def = cardDef(id);
    if (!def.basic && n > MAX_COPIES) problems.push(`${def.name}: ${n} copies; the limit is ${MAX_COPIES}.`);
  }
  const stats = deckStats(cards);
  if (stats.total >= MIN_DECK && stats.springs < 1) problems.push('The deck has no springs.');
  return problems;
}

/**
 * Pure function. Colours a deck uses, most symbols first.
 *
 * @example colourOrder({F: 3, T: 7, A: 0, E: 0, K: 1}) // ['T', 'F', 'K']
 */
export function colourOrder(colors) {
  return Object.entries(colors).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([c]) => c);
}
