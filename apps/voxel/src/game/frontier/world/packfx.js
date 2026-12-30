/**
 * The packs you can see: one mesh per resident who has a midday pack today, drawn wherever the plan says it is (meals/pack.js): in the hand (the figure's frame, mealfx.js), lying on the ground at the workshop's
 * tool post or in a roofed room, open in a lap. It is its own mesh, never part of the body. The pack is in the larder (not drawn) before it is taken and after it is put back; this class draws it whenever it
 * is anywhere else, from the pure plan, so a jump in time shows the packs where they lie.
 *
 * Glossary: item = the mesh of one resident's pack (keyed by person id); state = `full`, `open` or `empty` (meals/packmodels.js); frame = the draw pass an item was last drawn in.
 */
import * as THREE from "three";
import {boxGroup} from "../../occupations/gear.js";
import {DISH_MODELS} from "./goodsmodels.js";
import {PACK_MODELS, MAT_MODELS, MAT} from "./meals/packmodels.js";

/** Least light a pack is drawn with, so it is never black at night. */
const MIN_LIGHT = 0.15;
/** The states of a pack model, as the keys of PACK_MODELS[kind]. */
const STATES = ["full", "open", "empty"];

export class PackFx {
  /** Command. @param {object} g - the game (g.renderer.scene) */
  constructor(g) { this.g = g; this.group = null; this.items = new Map(); this.frame = 0; this.material = new THREE.MeshBasicMaterial({vertexColors: true}); }

  /** Command. Once per frame before the residents are posed: hides the packs not drawn last frame. */
  next() {
    this.frame++;
    for (const item of this.items.values()) if (item.frame < this.frame - 1) item.node.visible = item.mat.visible = false;
  }

  /** Query. How many packs are drawn this frame (for the checks). @returns {number} */
  visibleCount() { return [...this.items.values()].filter(i => i.node.visible && i.frame === this.frame).length; }

  /**
   * Command. Draws (or hides) one resident's pack.
   * @param {number} key - person id @param {{kind: string, dish: string}} what - `cloth` or `basket`, and the DISH_MODELS key of the food
   * @param {{at: number[], open: boolean, portion: number, visible: boolean}} pack - packPose result `pack` with `at` in world blocks @param {number} light 0..1 @param {number} yaw - radians the pack is turned about the up axis
   */
  draw(key, what, pack, light, yaw) {
    if (!this.group) { this.group = new THREE.Group(); this.g.renderer.scene.add(this.group); }
    let item = this.items.get(key);
    if (!item || item.kind !== what.kind || item.dish !== what.dish) {
      if (item) this.group.remove(item.node);
      const node = new THREE.Group(), parts = Object.fromEntries(STATES.map(s => [s, boxGroup(PACK_MODELS[what.kind][s], this.material)])), food = boxGroup(DISH_MODELS[what.dish], this.material);
      food.position.y = PACK_MODELS[what.kind].foodRest; food.scale.setScalar(PACK_MODELS[what.kind].foodScale);
      node.add(...Object.values(parts), food);
      const mat = boxGroup(MAT_MODELS[what.kind], this.material);
      this.group.add(node, mat); item = {node, mat, parts, food, kind: what.kind, dish: what.dish, frame: 0}; this.items.set(key, item);
    }
    const state = pack.open ? "open" : pack.portion > 0 ? "full" : "empty", model = PACK_MODELS[what.kind];
    this.material.color.setScalar(Math.max(MIN_LIGHT, light));
    for (const s of STATES) item.parts[s].visible = s === state;
    item.food.visible = pack.open && pack.portion > 0; item.food.scale.set(model.foodScale, Math.max(pack.portion, 1e-3) * model.foodScale, model.foodScale);
    item.node.position.set(...pack.at); item.node.rotation.y = yaw; item.node.visible = pack.visible; item.frame = this.frame;
    item.mat.visible = pack.visible && pack.open && pack.floor !== undefined; // an open pack in a lap: the cloth it came in is spread on the ground under the sitter
    item.mat.position.set(pack.at[0], (pack.floor ?? 0) + MAT.size[1] / 2, pack.at[2]); item.mat.rotation.y = yaw;
  }

  /** Command. Removes everything (leaving the world). */
  dispose() { if (this.group) { this.g.renderer.scene.remove(this.group); this.group.clear(); this.group = null; } this.items.clear(); }
}
