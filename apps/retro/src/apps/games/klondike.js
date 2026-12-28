/*
  Klondike patience rules (pure; Patience.svelte draws them).

  Cards are numbers 0..51: suit = floor(id / 13) (0 clubs, 1 diamonds, 2 hearts, 3 spades), rank = id % 13 + 1
  (1 ace .. 13 king). A pile's top card is its last element.

  game = {stock: id[] (face down), waste: id[], foundations: id[][4], tableau: {id, up}[][7],
          draw: 1 | 3, scoring: "standard" | "none", score, passes (times the waste went back to the stock)}

  A move is {from: {pile, index, at}, to: {pile, index}}: pile is "waste" | "tableau" | "foundation", index the
  pile number, at (tableau only) the position of the first card moved.
*/
import {seededRandom, shuffled} from "./random.js";

export const SUITS = ["clubs", "diamonds", "hearts", "spades"];
const POINTS = {wasteToTableau: 5, toFoundation: 10, turnOver: 5, fromFoundation: -15, recycleOne: -100, recycleThree: -20};
const FREE_PASSES_THREE = 3;  // Draw Three: going through the deck is free this many times, then it costs
const TIME_BONUS = 700000, TIME_BONUS_MIN = 30;  // bonus = TIME_BONUS / seconds, for wins slower than TIME_BONUS_MIN s

/** Pure function. The rank 1..13. Example: rankOf(12) // 13 */
export function rankOf(id) { return id % 13 + 1; }

/** Pure function. The suit 0..3. Example: suitOf(13) // 1 */
export function suitOf(id) { return Math.floor(id / 13); }

/** Pure function. True for diamonds and hearts. Examples: isRed(13) // true */
export function isRed(id) { const s = suitOf(id); return s === 1 || s === 2; }

/** Pure function. The card of a suit and rank. Example: cardOf(3, 1) // 39 */
export function cardOf(suit, rank) { return suit * 13 + rank - 1; }

/**
 * Pure function. A new deal from a seed: seven tableau piles of 1..7 cards with the top one face up, the rest of
 * the deck in the stock.
 *
 * Examples:
 *   deal(1).tableau.map(p => p.length) // [1, 2, 3, 4, 5, 6, 7]
 *   deal(1).stock.length // 24
 *   deal(1).tableau[6].filter(c => c.up).length // 1
 */
export function deal(seed, {draw = 1, scoring = "standard"} = {}) {
  const deck = shuffled(Array.from({length: 52}, (_, i) => i), seededRandom(seed));
  const tableau = Array.from({length: 7}, (_, i) => deck.splice(0, i + 1).map((id, j) => ({id, up: j === i})));
  return {stock: deck, waste: [], foundations: [[], [], [], []], tableau, draw, scoring, score: 0, passes: 0};
}

/**
 * Pure function. True if `id` may go on a tableau pile whose top card is `onto` (undefined: an empty pile, kings only).
 *
 * Examples:
 *   canStack(cardOf(1, 6), {id: cardOf(3, 7), up: true}) // true
 *   canStack(cardOf(1, 6), {id: cardOf(2, 7), up: true}) // false
 *   canStack(cardOf(0, 13), undefined) // true
 */
export function canStack(id, onto) {
  if (!onto) return rankOf(id) === 13;
  return onto.up && rankOf(onto.id) === rankOf(id) + 1 && isRed(onto.id) !== isRed(id);
}

/**
 * Pure function. True if `id` may go on a foundation pile.
 *
 * Examples:
 *   canFound(cardOf(2, 1), []) // true
 *   canFound(cardOf(2, 2), [cardOf(2, 1)]) // true
 *   canFound(cardOf(3, 2), [cardOf(2, 1)]) // false
 */
export function canFound(id, foundation) {
  const top = foundation.at(-1);
  return top === undefined ? rankOf(id) === 1 : suitOf(top) === suitOf(id) && rankOf(id) === rankOf(top) + 1;
}

/**
 * Pure function. The cards a move would pick up (bottom first), or [] if nothing can be picked up there: the waste's
 * top card, a foundation's top card, or a face-up run of a tableau pile.
 *
 * Examples:
 *   pickUp(deal(1), {pile: "tableau", index: 2, at: 2}).length // 1
 *   pickUp(deal(1), {pile: "tableau", index: 2, at: 1}) // []
 *   pickUp(deal(1), {pile: "waste", index: 0}) // []
 */
export function pickUp(game, from) {
  if (from.pile === "waste") return game.waste.length ? [game.waste.at(-1)] : [];
  if (from.pile === "foundation") { const f = game.foundations[from.index]; return f.length ? [f.at(-1)] : []; }
  const pile = game.tableau[from.index];
  if (from.at < 0 || from.at >= pile.length || !pile[from.at].up) return [];
  return pile.slice(from.at).map(c => c.id);
}

/**
 * Pure function. True if a move is allowed.
 *
 * Examples:
 *   legal(deal(1), {from: {pile: "waste", index: 0}, to: {pile: "foundation", index: 0}}) // false
 */
export function legal(game, {from, to}) {
  const cards = pickUp(game, from);
  if (!cards.length || (from.pile === to.pile && from.index === to.index)) return false;
  if (to.pile === "foundation") return cards.length === 1 && canFound(cards[0], game.foundations[to.index]);
  if (to.pile === "tableau") return canStack(cards[0], game.tableau[to.index].at(-1));
  return false;
}

/**
 * Pure function. Adds points (standard scoring only), never below zero.
 *
 * Examples:
 *   addPoints({scoring: "standard", score: 10}, -15).score // 0
 *   addPoints({scoring: "none", score: 0}, 10).score // 0
 */
export function addPoints(game, points) {
  return game.scoring === "standard" ? {...game, score: Math.max(0, game.score + points)} : game;
}

/**
 * Pure function. Makes a legal move (check with `legal` first): moves the cards, turns over the tableau card it
 * uncovers, and scores it.
 *
 * Examples:
 *   const g = {...deal(1), waste: [cardOf(2, 1)]};
 *   move(g, {from: {pile: "waste", index: 0}, to: {pile: "foundation", index: 3}}).foundations[3] // [cardOf(2, 1)]
 *   move(g, {from: {pile: "waste", index: 0}, to: {pile: "foundation", index: 3}}).score // 10
 */
export function move(game, {from, to}) {
  const cards = pickUp(game, from);
  let g = {...game, waste: [...game.waste], foundations: game.foundations.map(f => [...f]), tableau: game.tableau.map(p => [...p])};
  if (from.pile === "waste") g.waste.pop();
  if (from.pile === "foundation") g.foundations[from.index].pop();
  if (from.pile === "tableau") {
    const pile = g.tableau[from.index];
    pile.splice(from.at);
    if (pile.length && !pile.at(-1).up) { pile[pile.length - 1] = {...pile.at(-1), up: true}; g = addPoints(g, POINTS.turnOver); }
  }
  if (to.pile === "foundation") g.foundations[to.index].push(...cards);
  else g.tableau[to.index].push(...cards.map(id => ({id, up: true})));
  if (to.pile === "foundation" && from.pile !== "foundation") g = addPoints(g, POINTS.toFoundation);
  if (from.pile === "waste" && to.pile === "tableau") g = addPoints(g, POINTS.wasteToTableau);
  if (from.pile === "foundation" && to.pile === "tableau") g = addPoints(g, POINTS.fromFoundation);
  return g;
}

/**
 * Pure function. A click on the stock: turns over one or three cards onto the waste, or, when the stock is empty,
 * turns the waste back over into the stock (which costs points in standard scoring).
 *
 * Examples:
 *   drawCards(deal(1)).waste.length // 1
 *   drawCards(deal(1, {draw: 3})).waste.length // 3
 *   drawCards(deal(1, {draw: 3})).waste.at(-1) === deal(1).stock.at(-3) // true
 *   drawCards({...deal(1), stock: [], waste: [1, 2], score: 150}).stock // [2, 1]
 *   drawCards({...deal(1), stock: [], waste: [1, 2], score: 150}).score // 50
 */
export function drawCards(game) {
  if (game.stock.length) {
    const n = Math.min(game.draw, game.stock.length), packet = game.stock.slice(-n);
    return {...game, stock: game.stock.slice(0, -n), waste: [...game.waste, ...packet.reverse()]};
  }
  if (!game.waste.length) return game;
  const passes = game.passes + 1;
  const cost = game.draw === 1 ? POINTS.recycleOne : passes > FREE_PASSES_THREE ? POINTS.recycleThree : 0;
  return addPoints({...game, stock: [...game.waste].reverse(), waste: [], passes}, cost);
}

/**
 * Pure function. The foundation a card can go to, or -1.
 *
 * Examples:
 *   foundationFor({...deal(1), foundations: [[], [cardOf(1, 1)], [], []]}, cardOf(1, 2)) // 1
 *   foundationFor(deal(1), cardOf(1, 2)) // -1
 */
export function foundationFor(game, id) {
  const exact = game.foundations.findIndex(f => f.length && canFound(id, f));
  return exact >= 0 ? exact : game.foundations.findIndex(f => canFound(id, f));
}

/**
 * Pure function. The move that sends the top card at `from` to a foundation (a double click), or null.
 *
 * Examples:
 *   toFoundation({...deal(1), waste: [cardOf(0, 1)]}, {pile: "waste", index: 0}).to // {pile: "foundation", index: 0}
 */
export function toFoundation(game, from) {
  const cards = pickUp(game, from.pile === "tableau" ? {...from, at: game.tableau[from.index].length - 1} : from);
  if (cards.length !== 1 || from.pile === "foundation") return null;
  const index = foundationFor(game, cards[0]);
  if (index < 0) return null;
  return {from: from.pile === "tableau" ? {...from, at: game.tableau[from.index].length - 1} : from, to: {pile: "foundation", index}};
}

/**
 * Pure function. True when every card is on a foundation.
 *
 * Examples:
 *   isWon({foundations: [0, 1, 2, 3].map(s => Array.from({length: 13}, (_, r) => cardOf(s, r + 1)))}) // true
 *   isWon(deal(1)) // false
 */
export function isWon(game) {
  return game.foundations.every(f => f.length === 13);
}

/**
 * Pure function. True when the game can finish itself: stock and waste empty and every tableau card face up.
 *
 * Examples:
 *   canAutoFinish(deal(1)) // false
 *   canAutoFinish({...deal(1), stock: [], tableau: [[{id: 0, up: true}], [], [], [], [], [], []]}) // true
 */
export function canAutoFinish(game) {
  return !game.stock.length && !game.waste.length && game.tableau.every(p => p.every(c => c.up)) && !isWon(game);
}

/**
 * Pure function. The next move of an auto-finish: the lowest card that can go to a foundation, or null.
 *
 * Examples:
 *   nextFinishMove({...deal(1), stock: [], tableau: [[{id: cardOf(3, 1), up: true}], [], [], [], [], [], []]}).from // {pile: "tableau", index: 0, at: 0}
 */
export function nextFinishMove(game) {
  const options = [{pile: "waste", index: 0}, ...game.tableau.map((p, index) => ({pile: "tableau", index}))]
    .map(from => toFoundation(game, from)).filter(Boolean);
  if (!options.length) return null;
  const rank = m => rankOf(pickUp(game, m.from)[0]);
  return options.reduce((best, m) => (rank(m) < rank(best) ? m : best));
}

/**
 * Pure function. The bonus for winning a timed standard game in `seconds`.
 *
 * Examples:
 *   timeBonus(100) // 7000
 *   timeBonus(20) // 0
 */
export function timeBonus(seconds) {
  return seconds >= TIME_BONUS_MIN ? Math.round(TIME_BONUS / seconds) : 0;
}

/**
 * Pure function. A game one step from winning (for tests and the victory demo): everything on the foundations but
 * the four kings, which wait on the tableau.
 *
 * Examples:
 *   nearlyWon().foundations.map(f => f.length) // [12, 12, 12, 12]
 *   canAutoFinish(nearlyWon()) // true
 */
export function nearlyWon(options = {}) {
  const foundations = [0, 1, 2, 3].map(s => Array.from({length: 12}, (_, r) => cardOf(s, r + 1)));
  const tableau = [[], [], [], [], [], [], []];
  [0, 1, 2, 3].forEach(s => { tableau[s + 1] = [{id: cardOf(s, 13), up: true}]; });
  return {...deal(0, options), stock: [], waste: [], foundations, tableau};
}
