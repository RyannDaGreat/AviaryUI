/**
 * Goods you can see: every good the Frontier sim stocks stands on the market square as pixel-voxel models (goodsmodels.js) piled on a plinth, as many as the
 * town's stock says (stackLayout, log scale), so paper is a pile of sheets and fish is a pile of fish, not a number on a sign. The sim is the only source of the
 * amounts: this file only draws them. Models are three.js groups (like the angler's catch), drawn near the player only.
 *
 * Glossary: plinth = the one plank block (paint.js paintPile) the models stand on; layer = one 2x2 course of models; slot = one model place (LAYER_SLOTS per layer).
 */
import * as THREE from "three";
import {boxGroup} from "../../occupations/gear.js";
import {GOOD_MODELS, stackLayout, heightOf} from "./goodsmodels.js";
import {squareSpots, yardCell, levelOf, WORKSHOP, GROUND_Y} from "./paint.js";
import {JOB_GOOD} from "./goods.js";
import {TRADES} from "./shoptrades.js"; // a trade moved onto the rig draws its own heaps (shopcrew.js): no second pile at its yard

/** Models one pile can show at most: three courses of four (a pile this tall is still within reach; the cap is the shape of the pile, not a rule on the sim). */
export const PILE_SLOTS = 12;
/** Models per course, and where they stand on the plinth top, in blocks from its centre (a 2x2 grid; models are at most 0.44 wide). */
const LAYER_SLOTS = 4, SLOT_AT = [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]];
/** The plinth is one block tall, so models start this many blocks above GROUND_Y (the top block of the ground). */
const PLINTH_TOP = 2;
/** Seconds between looks at the player's surroundings, and how near (blocks) a square must be to be drawn. */
const LOOK_EVERY = 1, SHOW_NEAR = 80;
/** Least light a pile is drawn with, so it is never black at night (as the catch). */
const MIN_LIGHT = 0.15;

/**
 * Pure function. Where the models of a pile stand: one entry per model, offsets in blocks from the centre of the plinth top (x, z) and above it (y), course by course.
 *
 * @param {string} good - a sim good with a model (goodsmodels.js GOOD_MODELS)
 * @param {number} units - the town's stock of it
 * @returns {Array<{x: number, y: number, z: number}>}
 * @example pileSlots("paper", 0) // []
 * @example pileSlots("paper", 10).length // 3
 * @example pileSlots("paper", 100000).length // 12
 */
export function pileSlots(good, units) {
  const model = GOOD_MODELS[good];
  if (!model) throw new Error(`goodsshow: no model for good "${good}"`);
  const n = stackLayout(units, PILE_SLOTS), course = heightOf(model);
  return Array.from({length: n}, (_, i) => ({x: SLOT_AT[i % LAYER_SLOTS][0], z: SLOT_AT[i % LAYER_SLOTS][1], y: Math.floor(i / LAYER_SLOTS) * course}));
}

/**
 * Pure function. The yard piles of a town: each built workplace of a job that makes a good (not a field: it has no yard) shows that good on its yard plinth, and the town's
 * stock of the good is shared out evenly between the workplaces making it.
 *
 * @param {{lots: Array<{kind: string, face: string, x0: number, z0: number, x1: number, z1: number}>, stock: Object<string, number>}} town @param {(job: string) => boolean} [onRig] - a job that draws its own heap on the rig (fishcrew.js: the fish landing), so no pile at its yard
 * @returns {Array<{id: string, good: string, at: number[], level: number, units: number}>} at = [x, z] of the plinth; level = the lot's ground y
 * @example yardPiles({lots: [], stock: {}}) // []
 */
export function yardPiles(town, onRig = () => false) {
  const lots = town.lots.filter(l => l.kind.startsWith("workplace:") && !TRADES.has(l.kind.slice("workplace:".length)) && !onRig(l.kind.slice("workplace:".length)) && JOB_GOOD[l.kind.slice("workplace:".length)] && WORKSHOP[l.kind.slice("workplace:".length)]?.kind !== "field");
  const makers = {};
  for (const l of lots) { const good = JOB_GOOD[l.kind.slice("workplace:".length)]; makers[good] = (makers[good] ?? 0) + 1; }
  return lots.map(l => { const good = JOB_GOOD[l.kind.slice("workplace:".length)]; return {id: `yard:${l.x0},${l.z0}`, good, at: yardCell(l), level: levelOf(l), units: (town.stock[good] ?? 0) / makers[good]}; });
}

/** Draws the goods piles of the towns near the player. */
export class GoodsShow {
  /** Command. @param {object} rt - FrontierRuntime (plan, avatars.acts.lightAt, g) */
  constructor(rt) {
    this.rt = rt; this.g = rt.g; this.group = null; this.t = 0;
    this.material = new THREE.MeshBasicMaterial({vertexColors: true});
    this.piles = new Map(); // "town:good" -> {count, node, spot, units}
    this.lent = new Map(); // "town:good" -> models taken off the stack by builders carrying a block (lend)
  }

  /** Command. Every LOOK_EVERY seconds: piles of towns near the player show their stock, far ones are removed. @param {number} dt real seconds */
  update(dt) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = LOOK_EVERY;
    const b = this.g.player.body, wanted = new Set();
    for (const town of this.rt.plan.towns) {
      if (Math.hypot(b.x - town.cx, b.z - town.cz) > SHOW_NEAR + town.reach) continue;
      for (const p of squareSpots(town, Object.keys(town.stock)).piles) {
        const key = `${town.id}:${p.good}`, units = this.rt.stallsOn ? this.rt.stalls.shownUnits(town.id, p.good) : town.stock[p.good] ?? 0; // a sim with stalls: what the keepers' packs hold (stallsale.js shownUnits), not the town's number
        wanted.add(key);
        this.show(key, {...p, level: levelOf(town)}, units);
      }
      for (const y of yardPiles(town, job => job === "fisher" && this.rt.sitesOf(town).fisher.view.has(town.id))) { const key = `${town.id}:${y.id}`; wanted.add(key); this.show(key, {good: y.good, at: y.at, level: y.level}, y.units); }
    }
    for (const [key, pile] of this.piles) if (!wanted.has(key)) { this.group.remove(pile.node); this.piles.delete(key); }
    const light = Math.min(1, Math.max(MIN_LIGHT, this.rt.avatars.acts.lightAt(b.x, b.y, b.z)));
    this.material.color.setScalar(light);
  }

  /** Command. Draws or redraws one pile when its shown count changed. @param {string} key @param {{good: string, at: number[]}} spot @param {number} units */
  show(key, spot, units) {
    if (!this.group) { this.group = new THREE.Group(); this.g.renderer.scene.add(this.group); }
    const slots = pileSlots(spot.good, units).slice(0, Math.max(0, pileSlots(spot.good, units).length - (this.lent.get(key) ?? 0))), have = this.piles.get(key);
    if (have?.count === slots.length) { have.spot = spot; have.units = units; return; }
    if (have) this.group.remove(have.node);
    const node = new THREE.Group();
    for (const s of slots) { const m = boxGroup(GOOD_MODELS[spot.good], this.material); m.position.set(s.x, s.y, s.z); node.add(m); }
    node.position.set(spot.at[0] + 0.5, (spot.level ?? GROUND_Y) + PLINTH_TOP, spot.at[1] + 0.5);
    this.group.add(node); this.piles.set(key, {count: slots.length, node, spot, units});
  }

  /**
   * Command. A builder lifts a block off a stack (n = 1) or has set it (n = -1): while it is in the arms the stack shows one model fewer, so the block has a place it came from. Redraws that stack at once.
   * @param {number} townId @param {string} good @param {number} n
   */
  lend(townId, good, n) {
    const key = `${townId}:${good}`, held = Math.max(0, (this.lent.get(key) ?? 0) + n), have = this.piles.get(key);
    this.lent.set(key, held);
    if (have) this.show(key, have.spot, have.units);
  }

  /** Command. Removes everything (leaving the world). */
  clear() { if (this.group) { this.g.renderer.scene.remove(this.group); this.group.clear(); this.group = null; } this.piles.clear(); }
}
