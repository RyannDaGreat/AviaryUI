/**
 * What an angler's catch looks like in the world, drawn from the clock of the cast alone (no state): a fish swims in under the water toward the bobber, takes the bait
 * (a splash and the bobber's twitch), is hauled up on the line to the angler's hand and dropped into the basket at their feet; the basket shows one fish more for every
 * catch. Fish and basket are little box models in world space (like the goods of occupations/gear.js), shown only while someone is casting.
 * Every timing, distance and shape here is invented and not approved by owner.
 *
 * Glossary: cast = the game's fishing act of CAST_SECONDS (occupations/poses.js `cast`): the line lands at CAST_LANDS, the fish bites at the middle (BITE_AT), the reel starts
 * REEL_SECONDS before the end; basket = the wicker basket on the ground beside the angler; lap = one finished cast.
 */
import * as THREE from "three";
import {boxGroup} from "../../occupations/gear.js";
import {CAST_LANDS, REEL_SECONDS} from "../../occupations/poses.js";

/** Share of the cast at which the fish takes the bait; seconds the fish swims in before that; blocks it starts from (to the side of and behind the bobber, under the water). */
export const BITE_SHARE = 0.5, SWIM_IN_SECONDS = 3, SWIM_FROM = 3.2;
/** Seconds the fish takes to be hauled from the water to the hand once the reel starts, and to fly from the hand into the basket at the end. */
export const HAUL_SECONDS = 1.6, DROP_SECONDS = 0.7;
/** Blocks the fish swims under the surface, and its arc's height over the angler's head when it is hauled. */
export const FISH_DEPTH = 0.3, HAUL_ARC = 0.6;
/** Where things are relative to the angler's feet and facing: the bobber (blocks ahead; the angler's own line has the same reach), the hand that holds the fish (ahead, up), the basket (to the right, ahead). */
export const BOBBER_AHEAD = 2.2, HAND_AT = {ahead: 0.55, up: 1.05}, BASKET_AT = {right: 0.75, ahead: 0.15};
/** Fish a basket shows at most: its physical room (a basket holds six). */
export const BASKET_SLOTS = 6;
/** A fish model in the water or in the air: unlit colours, lying along its x axis. */
const FISH_BOXES = [{size: [0.3, 0.1, 0.1], at: [0, 0, 0], hex: "#e8782a"}, {size: [0.24, 0.035, 0.09], at: [0.01, -0.05, 0], hex: "#fff0d0"}, {size: [0.08, 0.15, 0.03], at: [-0.19, 0, 0], hex: "#c8501c"}, {size: [0.035, 0.035, 0.11], at: [0.11, 0.02, 0], hex: "#202830"}];
/** How much bigger the fish in the water and in the air is drawn than the ones in the basket, so it reads from 8 blocks away (not approved by owner). */
const FISH_SCALE = 2.4;
/** Splash of the haul: colour, particle count, speed, size, life, gravity (game particles.burst), and the sounds (sfx/town.js) the haul and the drop play. */
const SPLASH = {rgb: [0.85, 0.93, 1], count: 14, speed: 1.6, size: 0.07, life: 0.7, gravity: 6};
const HAUL_SOUND = ["town_reel", 1], DROP_SOUND = ["town_fish_flop", 1];
/** The basket: a wicker box with the fish lying in two rows of three. */
const BASKET_BOXES = [{size: [0.5, 0.05, 0.36], at: [0, 0.025, 0], hex: "#8a6a3a"}, {size: [0.5, 0.2, 0.035], at: [0, 0.12, 0.165], hex: "#b8945a"}, {size: [0.5, 0.2, 0.035], at: [0, 0.12, -0.165], hex: "#b8945a"}, {size: [0.035, 0.2, 0.36], at: [0.235, 0.12, 0], hex: "#a8844a"}, {size: [0.035, 0.2, 0.36], at: [-0.235, 0.12, 0], hex: "#a8844a"}];
const BASKET_FISH_AT = i => [-0.13 + (i % 3) * 0.13, 0.17, i < 3 ? -0.07 : 0.07];

/**
 * Pure function. The phase of a cast at `t` seconds of `dur`: what the fish is doing.
 *
 * @param {number} t @param {number} dur
 * @returns {{phase: "none"|"swim"|"hooked"|"haul"|"drop", k: number}} k = progress 0..1 within the phase
 * @example castPhase(2, 22).phase // "none"
 * @example castPhase(9, 22).phase // "swim"
 * @example castPhase(14, 22).phase // "hooked"
 * @example castPhase(20, 22).phase // "haul"
 * @example castPhase(21.6, 22).phase // "drop"
 */
export function castPhase(t, dur) {
  const bite = dur * BITE_SHARE, reel = dur - REEL_SECONDS, dropAt = dur - DROP_SECONDS;
  if (t < bite - SWIM_IN_SECONDS || t < CAST_LANDS) return {phase: "none", k: 0};
  if (t < bite) return {phase: "swim", k: (t - (bite - SWIM_IN_SECONDS)) / SWIM_IN_SECONDS};
  if (t < reel) return {phase: "hooked", k: (t - bite) / (reel - bite)};
  if (t < dropAt) return {phase: "haul", k: Math.min(1, (t - reel) / HAUL_SECONDS)};
  return {phase: "drop", k: (t - dropAt) / DROP_SECONDS};
}

/**
 * Pure function. Where the fish is, in blocks from the angler's feet in the angler's frame (x right, y up, z ahead), and which way it faces, for a cast phase.
 *
 * @param {{phase: string, k: number}} p - castPhase result @param {number} depth - blocks the water surface is below the feet (1 on the Frontier shore) @param {number} side - -1 or 1, which side the fish comes from
 * @param {number} clock - seconds (a thrash while hooked)
 * @returns {{x: number, y: number, z: number, dir: number[]}|null} dir = [right, ahead] the way the fish's head points in the frame, null when no fish is out
 * @example fishAt({phase: "none", k: 0}, 1, 1, 0) // null
 * @example fishAt({phase: "swim", k: 1}, 1, 1, 0).z // 2.2 (arrived under the bobber)
 */
export function fishAt(p, depth, side, clock) {
  const bx = 0, bz = BOBBER_AHEAD, under = -depth - FISH_DEPTH;
  switch (p.phase) {
    case "swim": { const e = 1 - (1 - p.k) ** 2; return {x: bx + side * SWIM_FROM * (1 - e), y: under, z: bz + 1.2 * (1 - e), dir: [-side * SWIM_FROM, -1.2]}; }
    case "hooked": return {x: bx + 0.35 * Math.sin(clock * 5), y: under + 0.12 * Math.sin(clock * 7), z: bz + 0.35 * Math.cos(clock * 4), dir: [Math.cos(clock * 3), Math.sin(clock * 3)]};
    case "haul": { const e = p.k * p.k * (3 - 2 * p.k); return {x: bx * (1 - e), y: under + (HAND_AT.up + depth + FISH_DEPTH) * e + HAUL_ARC * Math.sin(Math.PI * e), z: bz + (HAND_AT.ahead - bz) * e, dir: [0, -1]}; }
    case "drop": { const e = p.k; return {x: BASKET_AT.right * e, y: HAND_AT.up * (1 - e * e) + 0.2 * e * e, z: HAND_AT.ahead + (BASKET_AT.ahead - HAND_AT.ahead) * e, dir: [Math.cos(e * 2), -Math.sin(e * 2)]}; }
    default: return null;
  }
}

export class CatchFx {
  /** @param {object} g - the game (renderer.scene) */
  constructor(g) {
    this.g = g; this.group = null; // made when the first fish is drawn (a world with no anglers draws nothing)
    this.material = new THREE.MeshBasicMaterial({vertexColors: true});
    this.items = new Map(); // key -> {fish, basket, count}
  }

  /** Command. Draws the fish and the basket of an angler for one frame while they cast. @param {string|number} key - the angler @param {{x: number, y: number, z: number, yaw: number}} at - feet and facing @param {number} t - seconds into the cast @param {number} dur @param {number} laps - fish already in the basket @param {number} depth @param {number} light - 0..1 */
  cast(key, at, t, dur, laps, depth, light) {
    if (!this.group) { this.group = new THREE.Group(); this.g.renderer.scene.add(this.group); }
    const item = this.item(key);
    this.material.color.setScalar(light);
    const fx = -Math.sin(at.yaw), fz = -Math.cos(at.yaw), rx = -fz, rz = fx; // the angler's forward and right on the ground (yaw 0 faces -z)
    const local = (right, ahead) => [at.x + rx * right + fx * ahead, at.z + rz * right + fz * ahead];
    if (item.count !== laps) { this.setBasket(item, laps); }
    const [bx, bz] = local(BASKET_AT.right, BASKET_AT.ahead);
    item.basket.position.set(bx, at.y, bz); item.basket.visible = true; item.basket.rotation.y = Math.atan2(-fx, -fz);
    const phase = castPhase(t, dur), p = fishAt(phase, depth, item.side, t);
    if (phase.phase !== item.phase) { this.onPhase(item, phase.phase, at, local, depth); item.phase = phase.phase; }
    if (!p) { item.fish.visible = false; return; }
    const [x, z] = local(p.x, p.z);
    const [hx, hz] = [rx * p.dir[0] + fx * p.dir[1], rz * p.dir[0] + fz * p.dir[1]]; // the head's direction on the ground
    item.fish.position.set(x, at.y + p.y, z); item.fish.rotation.set(0, Math.atan2(-hz, hx), 0); item.fish.visible = true;
  }

  /**
   * Command. The cue frames of a catch: the haul starts (the fish leaves the water: splash and the reel) and the drop (the fish flaps into the basket). Plays sounds and particles.
   * @param {object} item @param {string} phase - the phase just entered @param {{x: number, y: number, z: number}} at - angler's feet @param {(right: number, ahead: number) => number[]} local @param {number} depth
   */
  onPhase(item, phase, at, local, depth) {
    if (phase === "haul") {
      const [x, z] = local(0, BOBBER_AHEAD), y = at.y - depth, s = SPLASH;
      this.g.particles.burst([x, y, z], s.rgb, s.count, s.speed, s.size, s.life, s.gravity);
      this.g.sound(HAUL_SOUND[0], x, y, z, {volume: HAUL_SOUND[1]});
    }
    if (phase === "drop") { const [x, z] = local(BASKET_AT.right, BASKET_AT.ahead); this.g.sound(DROP_SOUND[0], x, at.y, z, {volume: DROP_SOUND[1]}); }
  }

  /** Command. Hides an angler's fish and basket (they stopped casting). */
  hide(key) { const item = this.items.get(key); if (item) { item.fish.visible = false; item.basket.visible = false; } }

  /** Command. Removes everything (leaving the world). */
  dispose() { if (this.group) { this.g.renderer.scene.remove(this.group); this.group.clear(); this.group = null; } this.items.clear(); }

  /** Command. The record of an angler, made on first need. */
  item(key) {
    let item = this.items.get(key);
    if (!item) {
      item = {fish: boxGroup(FISH_BOXES, this.material), basket: new THREE.Group(), count: -1, side: this.items.size % 2 ? 1 : -1};
      item.fish.scale.setScalar(FISH_SCALE); item.phase = "none";
      item.fish.visible = item.basket.visible = false;
      this.group.add(item.fish, item.basket); this.items.set(key, item);
    }
    return item;
  }

  /** Command. Rebuilds an angler's basket with `n` fish in it (up to BASKET_SLOTS). */
  setBasket(item, n) {
    item.basket.clear(); item.basket.add(boxGroup(BASKET_BOXES, this.material));
    for (let i = 0; i < Math.min(n, BASKET_SLOTS); i++) { const f = boxGroup(FISH_BOXES, this.material); f.position.set(...BASKET_FISH_AT(i)); f.rotation.y = i % 2 ? 0.5 : -0.4; item.basket.add(f); }
    item.count = n;
  }
}
