/**
 * A meal you can see: while a resident eats, a little table stands in front of them with the dish on it, and the dish is eaten down as the meal goes. What is served
 * comes from the sim: bread when the town has bread, fish when it has fish, porridge from grain; with none of the three in stock the table stays bare (nothing to eat).
 * The portion is a pure function of the act's clock: it shrinks over MEAL_CYCLES passes of the eating act and is then served again.
 *
 * Glossary: portion = how much of the dish is left, 1 (full) to LEAST_PORTION (a scrap); pass = one cycle of the eat act (activities.js CYCLE.eat, one bite each).
 */
import * as THREE from "three";
import {boxGroup} from "../../occupations/gear.js";
import {DISH_MODELS} from "./goodsmodels.js";
import {hash01} from "./schedule.js";

/** Foods in order of preference: [sim good, dish model]. */
export const MEALS = [["bread", "plate_bread"], ["fish", "roast_fish"], ["grain", "porridge"]];
/** Passes of the eating act a dish lasts, and the smallest portion drawn (a scrap is left, never nothing, until the dish is served again). Not approved by owner. */
export const MEAL_CYCLES = 4, LEAST_PORTION = 0.15;
/** Where the table stands in front of the eater (blocks ahead of their feet), its size and the height of its top (blocks). */
const TABLE_AHEAD = 0.8, TABLE_TOP = 0.4;
/** The little table: a plank top on four legs, standing on the ground. */
const TABLE_BOXES = [{size: [0.7, 0.06, 0.5], at: [0, TABLE_TOP - 0.03, 0], hex: "#a07a44"},
  ...[[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]].map(([x, z]) => ({size: [0.06, TABLE_TOP - 0.06, 0.06], at: [x, (TABLE_TOP - 0.06) / 2, z], hex: "#6a4a2a"}))];
/** Least light the table is drawn with, so it is never black at night. */
const MIN_LIGHT = 0.15;

/**
 * Pure function. The dish a resident is served, from what the town has in stock; null when it has none of the foods.
 *
 * @param {{id: number}} person @param {Object<string, number>} stock - the town's sim stock by good
 * @returns {string|null} a DISH_MODELS key
 * @example dishFor({id: 1}, {bread: 5, fish: 0, grain: 0}) // "plate_bread"
 * @example dishFor({id: 1}, {bread: 0, fish: 0, grain: 0}) // null
 */
export function dishFor(person, stock) {
  const have = MEALS.filter(([good]) => (stock[good] ?? 0) > 0);
  return have.length ? have[Math.floor(hash01(person.id, 41) * have.length)][1] : null;
}

/**
 * Pure function. How much of the dish is left `t` seconds into the eating act, `now` seconds on the clock.
 *
 * @param {number} now - activity clock (seconds) @param {number} t - seconds into the current pass @param {number} cycle - seconds of one pass
 * @returns {number} LEAST_PORTION..1
 * @example portionAt(0, 0, 3.5) // 1
 * @example portionAt(7, 0, 3.5) // 0.5 (two bites of four eaten)
 */
export function portionAt(now, t, cycle) {
  const eaten = ((Math.floor(now / cycle) % MEAL_CYCLES) + t / cycle) / MEAL_CYCLES;
  return Math.max(LEAST_PORTION, 1 - eaten);
}

/** Draws the table and dish of the residents who are eating. */
export class DishFx {
  /** Command. @param {object} g - the game (g.renderer.scene) */
  constructor(g) { this.g = g; this.group = null; this.items = new Map(); this.frame = 0; this.material = new THREE.MeshBasicMaterial({vertexColors: true}); }

  /** Command. Call once per frame before the residents are posed: hides the tables of residents who were not drawn eating last frame. */
  next() {
    this.frame++;
    for (const item of this.items.values()) if (item.frame < this.frame - 1) item.node.visible = false;
  }

  /**
   * Command. Draws the table and dish of one eater for this frame.
   * @param {string|number} key - the eater @param {{x: number, y: number, z: number, yaw: number}} at - feet and facing @param {string} dish - DISH_MODELS key @param {number} portion @param {number} light 0..1
   */
  show(key, at, dish, portion, light) {
    if (!this.group) { this.group = new THREE.Group(); this.g.renderer.scene.add(this.group); }
    let item = this.items.get(key);
    if (!item || item.dish !== dish) {
      if (item) this.group.remove(item.node);
      const node = new THREE.Group(), food = boxGroup(DISH_MODELS[dish], this.material);
      food.position.y = TABLE_TOP; node.add(boxGroup(TABLE_BOXES, this.material), food);
      this.group.add(node); item = {node, food, dish, frame: 0}; this.items.set(key, item);
    }
    this.material.color.setScalar(Math.max(MIN_LIGHT, light));
    item.food.scale.y = portion;
    item.node.position.set(at.x - Math.sin(at.yaw) * TABLE_AHEAD, at.y, at.z - Math.cos(at.yaw) * TABLE_AHEAD);
    item.node.rotation.y = at.yaw; item.node.visible = true; item.frame = this.frame;
  }

  /** Command. Removes everything (leaving the world). */
  dispose() { if (this.group) { this.g.renderer.scene.remove(this.group); this.group.clear(); this.group = null; } this.items.clear(); }
}
