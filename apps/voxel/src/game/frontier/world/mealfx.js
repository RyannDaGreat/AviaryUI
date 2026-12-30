/**
 * The meals you can see: a resident at the table of their house sits on the seat, the hand takes a dish out of the pantry counter, carries it, sets it on the table, eats it down bite by bite with a quiet
 * sound at each, picks it up, carries it back and puts it away. This file draws it from the pure plan (meals/mealpose.js): it poses the figure by the rig's solver, raises it onto its seat, and draws the one dish
 * wherever the plan says it is (in the counter, in the hand, on the table). The dish is its own mesh: while the hand holds it, it is drawn at the hand's grip point, never part of the body.
 *
 * Glossary: frame = the pure result of mealPose for one resident this frame; dish = the plate and food drawn for a resident's meal; attached = the hand holds the dish.
 */
import * as THREE from "three";
import {boxGroup} from "../../occupations/gear.js";
import {settleJoints} from "../../people/joints.js";
import {DISH_MODELS} from "./goodsmodels.js";
import {mealPose, biteBetween, SET_DOWN_AT, BITE_VOLUME} from "./meals/mealpose.js";
import {sinkTo} from "../../occupations/poses.js";
import {homeSite} from "./meals/homesite.js";
import {packPose} from "./meals/packpose.js";
import {PackFx} from "./packfx.js";

/** Least light the dish is drawn with, so it is never black at night. */
const MIN_LIGHT = 0.15;
/** The plate under every dish: a flat disc of boxes, blocks (the food models carry their own vessel as well, but an eaten dish leaves the plate). */
const PLATE = [{size: [0.4, 0.03, 0.4], at: [0, 0.015, 0], hex: "#cfc6b0"}, {size: [0.3, 0.02, 0.3], at: [0, 0.035, 0], hex: "#ddd5c0"}];
/** Volume of one bite (the mixer thins them to one in three: sfx/mix.js eat_soft) and of a dish set down. Quiet on purpose. */
const SET_VOLUME = 0.12;
/** Parts that carry the arms: a carrying walk moves only these (the walk animation keeps the legs and body). */
const ARM_PARTS = /^(arm|fore)[LR]$/;

/** Parts whose meshes are not the torso's hem: the limbs and the head hang from the body node but do not hang below the hips when sitting. */
const NOT_HEM = ["armL", "armR", "foreL", "foreR", "head", "hat", "legL", "legR", "shinL", "shinR"];
const HEMS = new WeakMap();

/**
 * Query. Blocks the lowest point of the torso and its clothes (a long coat, an apron) hangs below the hip pivot, in the model's own units (0 or less), cached per model: when seated on the ground the coat's hem must
 * not sink into it. Reads the parts' local offsets and boxes only (the torso is not rotated at the moment of reading).
 * @param {Record<string, object>} P - model parts @returns {number}
 * @example hemOf(model.parts) // -0.31 (a coat 0.31 below the hips); -0.1 for a bare torso
 */
export function hemOf(P) {
  if (HEMS.has(P.body)) return HEMS.get(P.body);
  const skip = new Set(NOT_HEM.map(n => P[n]).filter(Boolean)), low = (node, y) => {
    let lowest = 0;
    for (const o of node.children) {
      if (skip.has(o)) continue;
      const at = y + o.position.y * o.scale.y;
      if (o.isMesh && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); lowest = Math.min(lowest, at + o.geometry.boundingBox.min.y * o.scale.y); }
      lowest = Math.min(lowest, low(o, at));
    }
    return lowest;
  }, hem = low(P.body, 0);
  HEMS.set(P.body, hem);
  return hem;
}

export class MealFx {
  /** Command. @param {object} g - the game (g.renderer.scene, g.sound) */
  constructor(g) { this.g = g; this.group = null; this.items = new Map(); this.frame = 0; this.material = new THREE.MeshBasicMaterial({vertexColors: true}); this.last = new Map(); this.packs = new PackFx(g); }

  /** Command. Once per frame before the residents are posed: hides the dishes (and packs) of residents not drawn eating last frame. */
  next() {
    this.frame++;
    this.packs.next();
    for (const item of this.items.values()) if (item.frame < this.frame - 1) item.node.visible = false;
  }

  /**
   * Query. The pure plan of a resident's meal for this frame, with the body's lift: what `placeAt` gave plus `frame` (mealPose result) and the lift of the seat.
   * @param {{mob: object}} e - Avatars entry @param {{x: number, z: number, dx: number, dz: number, actT: number, meal: object}} w - a place with a meal record (life.js) @returns {object} w with `lift` and `frame`
   */
  frameOf(e, w, floorY) {
    const m = e.mob, rig = m.model.rig;
    if (!rig) throw new Error(`mealfx: the figure of ${e.person.name} has no rig (people/limbs.js rigOfParts)`);
    const body = {x: w.x, z: w.z, yaw: Math.atan2(-w.dx, -w.dz), scale: m.model.group.scale.x};
    if (w.meal.kind === "pack") { // the midday pack (meals/packpose.js): at the larder, on the ground at work, in the lap
      const frame = packPose({...rig, hem: hemOf(m.model.parts)}, w.meal, w.actT ?? 0, w.meal.dur, body, w.meal.lot ? homeSite(w.meal.lot) : null);
      return {...w, lift: frame.lift, frame: {...frame, floorY}};
    }
    const site = homeSite(w.meal.lot), seat = site.seats[w.meal.seat];
    const frame = mealPose(rig, w.meal, w.actT ?? 0, w.meal.dur, body, site, seat.top);
    return {...w, lift: frame.lift, frame};
  }

  /**
   * Command. Draws one resident's meal for this frame: the figure's limbs (all of them, or the arms alone while they walk carrying a dish), the dish, and the sounds. The pose is applied by `pose`.
   * @param {object} e - Avatars entry @param {object} w - frameOf result @param {number} light 0..1 @param {(mob: object) => void} unpose - Activities.unpose
   * @returns {boolean} true: the figure was posed here (false: the phase leaves the figure to the ordinary acts: stirring, waiting, leaving)
   */
  show(e, w, light, unpose) {
    const m = e.mob, P = m.model.parts, {frame} = w, key = e.person.id;
    if (frame.pack) this.packs.draw(key, {kind: w.meal.packKind, dish: w.meal.dish}, {...frame.pack, floor: frame.floorY, at: [frame.pack.at[0], frame.pack.at[1] + frame.floorY, frame.pack.at[2]]}, light, m.yaw);
    else this.dish(key, w.meal.dish, frame.dish, light, m.yaw);
    this.sound(e, w);
    if (!frame.fig) return false;
    if (m.posedAct && m.posedAct !== "meal") unpose(m);
    for (const [name, r] of Object.entries(frame.fig.angles)) if (P[name] && (!frame.armsOnly || ARM_PARTS.test(name))) P[name].rotation.set(...r);
    if (!frame.armsOnly) sinkTo(P, frame.fig.drop);
    settleJoints(P);
    m.posedAct = "meal";
    return true;
  }

  /** Command. Draws the dish of a resident (or hides it). @param {number} key @param {string} kind - DISH_MODELS key @param {{at: number[], portion: number, scale: number, visible: boolean}} dish @param {number} light @param {number} yaw */
  dish(key, kind, dish, light, yaw) {
    if (!this.group) { this.group = new THREE.Group(); this.g.renderer.scene.add(this.group); }
    let item = this.items.get(key);
    if (!item || item.kind !== kind) {
      if (item) this.group.remove(item.node);
      const node = new THREE.Group(), food = boxGroup(DISH_MODELS[kind], this.material), plate = boxGroup(PLATE, this.material);
      food.position.y = PLATE[1].at[1] + PLATE[1].size[1] / 2; node.add(plate, food);
      this.group.add(node); item = {node, food, kind, frame: 0}; this.items.set(key, item);
    }
    this.material.color.setScalar(Math.max(MIN_LIGHT, light));
    item.food.visible = dish.portion > 0; item.food.scale.y = Math.max(dish.portion, 1e-3);
    item.node.position.set(...dish.at); item.node.scale.setScalar(dish.scale); item.node.rotation.y = yaw;
    item.node.visible = dish.visible; item.frame = this.frame;
  }

  /** Command. The sounds of this frame: a bite at the mouth (quiet), a dish set down on the table. Mutates `this.last` (the seconds into the step at the last frame, per resident). */
  sound(e, w) {
    const m = e.mob, meal = w.meal, t = w.actT ?? 0, key = e.person.id, was = this.last.get(key);
    this.last.set(key, {phase: meal.phase, t});
    if (!was || was.phase !== meal.phase || t < was.t) return; // first frame of a step: no sound is due yet
    if (meal.phase === "eat" && biteBetween(was.t, t, meal.bites)) this.g.sound("eat_soft", m.body.x, m.body.y + 1, m.body.z, {volume: BITE_VOLUME});
    if ((meal.phase === "set_down" || (meal.kind === "pack" && /^(set|put)_pack/.test(meal.phase))) && was.t < SET_DOWN_AT && t >= SET_DOWN_AT) this.g.sound("cup_set_down", m.body.x, m.body.y + 1, m.body.z, {volume: SET_VOLUME});
  }

  /** Command. Removes everything (leaving the world). */
  dispose() { this.packs.dispose(); if (this.group) { this.g.renderer.scene.remove(this.group); this.group.clear(); this.group = null; } this.items.clear(); this.last.clear(); }
}
