/*
  Patience table geometry and the victory bounce (pure; Patience.svelte draws them). The rules are klondike.js.

  Layout: stock, waste, a gap, then four foundations along the top row; seven tableau piles below. Face-down cards
  fan by DOWN_STEP, face-up ones by UP_STEP (enough to show a card's index), squeezed when a pile would run off the
  bottom of the table.
*/
import {CARD_W, CARD_H} from "./cardArt.js";
import {pickUp, legal} from "./klondike.js";

export const PAD = 8, ROW_GAP = 14, MIN_GAP = 4, DOWN_STEP = 3, UP_STEP = 18, WASTE_FAN = 14;
const GRAVITY = 1500;      // px/s² for the bouncing victory cards
const RESTITUTION = 0.72;  // share of speed kept by a bounce off the bottom

/**
 * Pure function. Column positions for a table w px wide: the gap between columns and each column's left edge.
 *
 * Examples:
 *   columns(600).gap // 12
 *   columns(600).x[1] // 95
 */
export function columns(w) {
  const gap = Math.max(MIN_GAP, Math.floor((w - 7 * CARD_W) / 8));
  return {gap, x: Array.from({length: 7}, (_, i) => gap + i * (CARD_W + gap))};
}

/**
 * Pure function. Vertical offsets of a tableau pile's cards from the pile's top, squeezed to fit `room` px
 * (the space below the pile's first card).
 *
 * Examples:
 *   fanOffsets([{up: false}, {up: true}, {up: true}], 400) // [0, 3, 21]
 *   fanOffsets([{up: true}, {up: true}, {up: true}], 20) // [0, 10, 20]
 */
export function fanOffsets(pile, room) {
  const steps = pile.slice(0, -1).map(c => (c.up ? UP_STEP : DOWN_STEP));
  const total = steps.reduce((a, b) => a + b, 0), scale = total > room ? room / total : 1;
  let y = 0;
  return pile.map((c, i) => { const at = Math.round(y); y += (steps[i] ?? 0) * scale; return at; });
}

/**
 * Pure function. Where everything on the table is, in paint order:
 * {cards: [{id, up, x, y, from}], slots: [{pile, index, x, y}]}. `from` says where a card can be picked up
 * (null for cards that only show). Slots are the piles' places, drawn when empty and used as drop targets.
 *
 * Examples:
 *   placeCards({...dealStub()}, 600, 400).slots.length // 13
 *   placeCards({...dealStub()}, 600, 400).cards.at(-1).y // 118 + 3 * 6
 */
export function placeCards(game, w, h) {
  const {x} = columns(w), top = PAD, tabY = PAD + CARD_H + ROW_GAP;
  const slots = [{pile: "stock", index: 0, x: x[0], y: top}, {pile: "waste", index: 0, x: x[1], y: top},
    ...[0, 1, 2, 3].map(i => ({pile: "foundation", index: i, x: x[3 + i], y: top})),
    ...x.map((cx, i) => ({pile: "tableau", index: i, x: cx, y: tabY}))];
  const cards = [];
  if (game.stock.length) cards.push({id: game.stock.at(-1), up: false, x: x[0], y: top, from: null});
  const shown = game.draw === 3 ? game.waste.slice(-3) : game.waste.slice(-2);
  shown.forEach((id, i) => {
    const fan = game.draw === 3 ? i * WASTE_FAN : 0, isTop = i === shown.length - 1;
    cards.push({id, up: true, x: x[1] + fan, y: top, from: isTop ? {pile: "waste", index: 0} : null});
  });
  game.foundations.forEach((f, i) => f.slice(-2).forEach((id, j, a) =>
    cards.push({id, up: true, x: x[3 + i], y: top, from: j === a.length - 1 ? {pile: "foundation", index: i} : null})));
  game.tableau.forEach((pile, i) => {
    const offsets = fanOffsets(pile, h - tabY - CARD_H - PAD);
    pile.forEach((c, at) => cards.push({id: c.id, up: c.up, x: x[i], y: tabY + offsets[at], from: c.up ? {pile: "tableau", index: i, at} : null}));
  });
  return {cards, slots};
}

/** Pure function. A minimal one-pile game for the examples above. Example: dealStub().tableau[6].length // 7 */
export function dealStub() {
  const pile = Array.from({length: 7}, (_, i) => ({id: i, up: i === 6}));
  return {stock: [40], waste: [], foundations: [[], [], [], []], tableau: [[], [], [], [], [], [], pile], draw: 1};
}

/**
 * Pure function. The topmost placed card under a point, or null.
 *
 * Examples:
 *   hitCard([{id: 1, x: 0, y: 0}, {id: 2, x: 0, y: 18}], 10, 30).id // 2
 *   hitCard([{id: 1, x: 0, y: 0}], 100, 30) // null
 */
export function hitCard(cards, px, py) {
  for (let i = cards.length - 1; i >= 0; i--) {
    const c = cards[i];
    if (px >= c.x && px < c.x + CARD_W && py >= c.y && py < c.y + CARD_H) return c;
  }
  return null;
}

/**
 * Pure function. The slot under a point, or null.
 *
 * Examples:
 *   hitSlot([{pile: "stock", index: 0, x: 10, y: 8}], 20, 20).pile // "stock"
 */
export function hitSlot(slots, px, py) {
  return slots.find(s => px >= s.x && px < s.x + CARD_W && py >= s.y && py < s.y + CARD_H) ?? null;
}

/**
 * Pure function. Area shared by two rectangles {x, y, w, h}.
 *
 * Examples:
 *   overlap({x: 0, y: 0, w: 10, h: 10}, {x: 5, y: 5, w: 10, h: 10}) // 25
 *   overlap({x: 0, y: 0, w: 10, h: 10}, {x: 20, y: 0, w: 10, h: 10}) // 0
 */
export function overlap(a, b) {
  return Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
}

/**
 * Pure function. Where dropping the cards picked up at `from` with their top-left card at (x, y) would put them:
 * the legal pile whose top card (or empty place) the dragged card overlaps most, or null.
 *
 * Examples:
 *   dropTarget(dealStub(), {cards: [], slots: []}, {pile: "waste", index: 0}, 0, 0) // null
 */
export function dropTarget(game, placed, from, x, y) {
  if (!pickUp(game, from).length) return null;
  const dragged = {x, y, w: CARD_W, h: CARD_H};
  let best = null, bestArea = 0;
  for (const slot of placed.slots) {
    if (slot.pile !== "tableau" && slot.pile !== "foundation") continue;
    const to = {pile: slot.pile, index: slot.index};
    if (!legal(game, {from, to})) continue;
    const pileCards = placed.cards.filter(c => c.from?.pile === slot.pile && c.from.index === slot.index && !(from.pile === slot.pile && from.index === slot.index));
    const topCard = pileCards.at(-1) ?? slot;
    const area = overlap(dragged, {x: topCard.x, y: topCard.y, w: CARD_W, h: CARD_H});
    if (area > bestArea) { best = to; bestArea = area; }
  }
  return best;
}

/**
 * Pure function. A victory card leaving its foundation: a random sideways speed (either way) and a small hop.
 * `r1`, `r2` are random numbers in [0, 1).
 *
 * Examples:
 *   launch(10, 20, 0.9, 0.5).vx > 0 // true
 *   launch(10, 20, 0.1, 0.5).vx < 0 // true
 */
export function launch(x, y, r1, r2) {
  const speed = 120 + Math.abs(r1 - 0.5) * 2 * 280;
  return {x, y, vx: r1 < 0.5 ? -speed : speed, vy: -r2 * 500};
}

/**
 * Pure function. A victory card after dt seconds: falls, bounces off the table's bottom edge (`floor` is the
 * highest y its top-left corner may reach), slides sideways.
 *
 * Examples:
 *   bounce({x: 0, y: 0, vx: 100, vy: 0}, 0.1, 1000).x // 10
 *   bounce({x: 0, y: 99, vx: 0, vy: 400}, 0.01, 100).vy < 0 // true
 */
export function bounce(card, dt, floor) {
  let vy = card.vy + GRAVITY * dt, y = card.y + vy * dt;
  if (y > floor) { y = floor; vy = -Math.abs(vy) * RESTITUTION; }
  return {...card, x: card.x + card.vx * dt, y, vy};
}

/**
 * Pure function. The victory order: the foundations' cards from the kings down, one foundation after the other.
 *
 * Examples:
 *   victoryOrder([[0, 1], [13, 14]]) // [{id: 1, pile: 0}, {id: 14, pile: 1}, {id: 0, pile: 0}, {id: 13, pile: 1}]
 */
export function victoryOrder(foundations) {
  const out = [], longest = Math.max(...foundations.map(f => f.length));
  for (let depth = 1; depth <= longest; depth++)
    foundations.forEach((f, pile) => { if (f.length >= depth) out.push({id: f[f.length - depth], pile}); });
  return out;
}
