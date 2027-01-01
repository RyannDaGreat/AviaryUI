/**
 * Plan cards: the plain data of a natural structure plan. A plan also holds the functions that draw it (`draw`) and sometimes class instances, so it cannot be sent
 * between threads; a card is what is left when the `draw` functions are cut away. A runtime that only reads a plan's numbers (where a park stands, a wild place's rectangle)
 * can take the card from the planner worker (planner.js) instead of planning on the page's thread.
 */
import {planAt} from "../structures.js";

/** The property that holds the function drawing a part of a plan: the only function a card leaves out (any other function in a plan has no card, so it is never lost quietly). */
const DRAW = "draw";

/**
 * Pure function. A copy of a value made of plain objects, arrays and primitives, without the `draw` functions of a plan's parts.
 *
 * @param {*} value
 * @param {string} [path] - where the value sits in the plan, for the error text
 * @returns {*} the copy (typed arrays are kept as they are)
 * @throws {Error} for a class instance, a Map or Set, or any function but a `draw`: that plan has no card
 *
 * @example planCard({rect: [0, 0, 9, 9], parts: [{rect: [0, 0, 4, 4], draw: () => 1}], park: {origin: [3, 4, 5]}}) // {rect: [0, 0, 9, 9], parts: [{rect: [0, 0, 4, 4]}], park: {origin: [3, 4, 5]}}
 * @example planCard([{draw() {}, n: 1}]) // [{n: 1}]
 */
export function planCard(value, path = "plan") {
  if (typeof value === "function") throw new Error(`planCard: ${path} is a function`);
  if (Array.isArray(value)) return value.map((v, i) => planCard(v, `${path}[${i}]`));
  if (value === null || typeof value !== "object" || ArrayBuffer.isView(value)) return value;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) throw new Error(`planCard: ${path} is a ${proto.constructor.name}, not plain data`);
  return Object.fromEntries(Object.entries(value).filter(([k, v]) => !(k === DRAW && typeof v === "function")).map(([k, v]) => [k, planCard(v, `${path}.${k}`)]));
}

/** Seconds a card may take to come from the planner worker (invented, not approved by the owner: the worst answer seen in headless runs at world start was 7.9 s, rounded up). */
export const CARD_SECONDS = 10;

/**
 * Pure function. How far ahead of a runtime's own reach the cards are asked for, so that a card is there before the player has come within that reach.
 *
 * @param {number} topSpeed - fastest the player can go now, blocks per second (world.js topSpeed)
 * @returns {number} blocks
 * @example cardLead(6.6) // 66 (a walker asks 66 blocks early)
 * @example cardLead(0) // 0
 */
export const cardLead = topSpeed => topSpeed * CARD_SECONDS;

/**
 * Query (plans are cached on the generator). The cards of one natural kind in a list of cells.
 *
 * @param {object} gen - terrain generator
 * @param {string} kindName - "themepark", "wild", ...
 * @param {number[][]} cells - [[ix, iz], ...]
 * @returns {Array<[number, number, object|null]>} [ix, iz, card] with null for a cell that holds no plan
 */
export function cardsOf(gen, kindName, cells) {
  return cells.map(([ix, iz]) => { const plan = planAt(gen, kindName, ix, iz); return [ix, iz, plan && planCard(plan, `${kindName} ${ix},${iz}`)]; });
}
