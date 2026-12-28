/**
 * Hot meteorite (Terraria's Meteorite, made gentle): fresh rock from a meteor (the block `mt_hot`, blockdefs.js) glows, smokes, and burns whoever touches it.
 *  - Touching = standing on it or brushing its side. The burn is slow at first (nothing in the first second, one point a second after that) and gets worse the longer the contact
 *    lasts (two points a second), then dies away when you step off. It goes through `hurtPlayer` as the "burn" cause, so heat armour (Ember Coat) takes its share off.
 *  - Water puts it out at once (a swim, a puddle at the feet). Asteroid Boots (`hotfoot`) make the ground safe, but not a wall beside you.
 *  - The rock cools into an ordinary Asteroid Chunk after a few minutes, or at once beside water (sim.js `cool`).
 * The warning is a pill with a fire icon (Hud.svelte `hud.heat`) when you are near it or aiming at it, and louder when you burn.
 *
 * Which blocks are hot is a small Map (`hotBlocks`): sim.js adds a cell when a hot block is set and when a saved world loads, and this file forgets it once the block is no longer hot.
 * Nothing is saved: the block itself is the state.
 */
import {blocks} from "../blocks.js";

/** Spread of the cooling time: 0.8 .. 1.2 of the base time, so the rocks of one crater do not all cool in the same frame. */
const COOL_JITTER = 0.4;
/** Contact: how far (blocks) under the feet and beside the body a hot block still counts as touching (a hair, not a leap away), and the share of half the body width where the feet corners are read. */
const FOOT_REACH = 0.1, SIDE_REACH = 0.12, FOOT_CORNER = 0.8;
/** Seconds of contact between two burn ticks (and so before the first), the seconds of contact after which a tick doubles, and the points of a tick before and after that. */
export const BURN = {tickS: 1, ramp: 3, low: 1, high: 2};
/** Seconds of contact the heat in the body loses per second off the rock (it fades slowly, so a quick hop back on keeps the worse burn). */
const HEAT_FADE = 0.5;
/** Most seconds of contact the body remembers: twice the ramp, so even after a long stand the burn is gone within 12 s of stepping off (a rule of the feel: you hurt and heal, you are not marked for a minute). */
const HEAT_MEMORY_S = 2 * BURN.ramp;
/** Blocks within which the warning pill shows, and the distance (blocks) of an aimed block that shows it. */
export const WARN_REACH = 5;
/** Particles: blocks of the player within which hot rocks smoke, seconds between puffs of one rock, share of puffs that are dark smoke (the rest are embers), and the numbers of each. */
const SMOKE_REACH = 40, PUFF_EVERY_S = 0.18, SMOKE_SHARE = 0.4;
const EMBER = {rgb: [1, 0.55, 0.15], size: 0.09, life: 1.1, rise: 1.6, gravity: -0.6}, SMOKE = {rgb: [0.2, 0.18, 0.18], size: 0.35, life: 1.8, rise: 1.1, gravity: -0.3};
/** Volume of the sizzle that plays with each burn tick. */
const SIZZLE_VOLUME = 0.5;

/** @type {Map<string, number[]>} "x,y,z" -> [x, y, z] of every cell known to hold a hot block. */
export const hotBlocks = new Map();
/** Command. Forgets every hot cell (a new world). */
export const forgetHot = () => hotBlocks.clear();
/** Command. Remembers a hot cell (called by sim.js when a hot block is set). @param {number} x @param {number} y @param {number} z */
export const trackHot = (x, y, z) => hotBlocks.set(`${x},${y},${z}`, [x, y, z]);

/**
 * Pure function. Seconds until a hot block cools, jittered.
 *
 * @param {number} base - seconds
 * @param {number} r - a random number in [0, 1)
 * @returns {number}
 * @example coolDelay(300, 0.5) // 300
 * @example coolDelay(300, 0) // 240
 */
export const coolDelay = (base, r) => base * (1 - COOL_JITTER / 2 + COOL_JITTER * r);

/**
 * Query (reads the world). What of a body touches hot blocks.
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world
 * @param {{x: number, y: number, z: number, w: number, h: number}} body - x, z the centre, y the feet
 * @returns {{under: boolean, beside: boolean}} under: a hot block under the feet; beside: a hot block touching the body's side or inside it
 */
export function contactOf(world, body) {
  const hot = (x, y, z) => { const id = world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)); return id > 0 && blocks[id].hot === true; };
  const half = body.w / 2, c = half * FOOT_CORNER, out = half + SIDE_REACH;
  let under = false, beside = false;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) under ||= hot(body.x + sx * c, body.y - FOOT_REACH, body.z + sz * c);
  for (const y of [body.y + FOOT_REACH, body.y + body.h * 0.5]) {
    beside ||= hot(body.x, y, body.z);
    for (const [dx, dz] of [[out, 0], [-out, 0], [0, out], [0, -out]]) beside ||= hot(body.x + dx, y, body.z + dz);
  }
  return {under, beside};
}

/**
 * Pure function. One step of the burn of a player on hot rock: how long they have touched it, how hot they are, and the points to take now.
 *
 * @param {{heat: number, acc: number}} s - heat: seconds of contact (fades off the rock); acc: seconds since the last tick
 * @param {number} dt - seconds
 * @param {{touching: boolean, wet: boolean}} c - touching: contact that is not made safe by boots; wet: in water
 * @returns {{heat: number, acc: number, damage: number}} damage 0 when nothing is due
 * @example burnStep({heat: 0, acc: 0}, 0.5, {touching: true, wet: false}) // {heat: 0.5, acc: 0.5, damage: 0}
 * @example burnStep({heat: 0.9, acc: 0.9}, 0.2, {touching: true, wet: false}).damage // 1 (the first second is up)
 * @example burnStep({heat: 5, acc: 0.9}, 0.2, {touching: true, wet: false}).damage // 2 (long contact burns harder)
 * @example burnStep({heat: 5, acc: 0.9}, 0.2, {touching: true, wet: true}) // {heat: 0, acc: 0, damage: 0} (water puts it out)
 * @example burnStep({heat: 2, acc: 0.5}, 1, {touching: false, wet: false}) // {heat: 1.5, acc: 0, damage: 0}
 */
export function burnStep(s, dt, c) {
  if (c.wet) return {heat: 0, acc: 0, damage: 0};
  if (!c.touching) return {heat: Math.max(0, s.heat - HEAT_FADE * dt), acc: 0, damage: 0};
  const heat = Math.min(s.heat + dt, HEAT_MEMORY_S);
  let acc = s.acc + dt, damage = 0;
  if (acc >= BURN.tickS) { acc -= BURN.tickS; damage = heat > BURN.ramp ? BURN.high : BURN.low; }
  return {heat, acc, damage};
}

/**
 * Pure function. The pill text and level of the heat warning, or null.
 *
 * @param {number} heat - seconds of contact now
 * @param {boolean} near - a hot block within WARN_REACH, or aimed at
 * @param {boolean} boots - hot-footed boots are worn
 * @returns {{text: string, burning: boolean}|null}
 * @example heatWarning(0, true, false) // {text: "Hot rock! Do not touch. Water cools it.", burning: false}
 * @example heatWarning(2, true, false).text // "Burning! Step away or jump in water."
 * @example heatWarning(0, false, false) // null
 */
export function heatWarning(heat, near, boots) {
  if (heat > 0) return {text: "Burning! Step away or jump in water.", burning: true};
  if (!near) return null;
  return {text: boots ? "Hot rock. Your boots keep your feet safe." : "Hot rock! Do not touch. Water cools it.", burning: false};
}

export class HotOre {
  /** @param {import("../game.js").Game} game */
  constructor(game, itemTable) { this.g = game; this.items = itemTable; this.reset(); }

  /** Command. Forgets the burn (a new world). The hot cells are forgotten by `forgetHot`, which sim.js calls when it is made (it fills them in again from the saved edits). */
  reset() { this.state = {heat: 0, acc: 0}; this.puffAcc = 0; this.nearHot = false; this.boots = false; this.touching = false; }

  /** Query. Whether the worn boots make hot ground safe (an item with `hotfoot`). */
  bootsSafe() {
    const s = this.g.inventory.armor.feet;
    return !!(s && this.items[s.id]?.hotfoot);
  }

  /** Query. Whether the body is in water at the feet or the chest. */
  wet() {
    const g = this.g, b = g.player.body, water = y => { const id = g.world.getBlock(Math.floor(b.x), Math.floor(y), Math.floor(b.z)); return id > 0 && blocks[id].liquid === "water"; };
    return water(b.y + FOOT_REACH) || water(b.y + b.h * 0.5);
  }

  /** Command. One frame: the burn of the player, the glow and smoke of the hot rocks near them, and the warning. @param {number} dt - seconds */
  update(dt) {
    if (hotBlocks.size === 0) { this.nearHot = false; this.touching = false; this.state.heat = Math.max(0, this.state.heat - HEAT_FADE * dt); return; }
    const g = this.g, p = g.player, b = p.body, world = g.world;
    this.boots = this.bootsSafe();
    let near = false;
    this.puffAcc += dt;
    const puff = this.puffAcc >= PUFF_EVERY_S;
    if (puff) this.puffAcc = 0;
    for (const [key, cell] of hotBlocks) {
      const [x, y, z] = cell, id = world.getBlock(x, y, z);
      if (id >= 0 && !(id > 0 && blocks[id].hot === true)) { hotBlocks.delete(key); continue; } // cooled, mined or blown up (an unloaded column, id -1, is kept)
      const dx = x + 0.5 - b.x, dy = y + 0.5 - b.y, dz = z + 0.5 - b.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 <= WARN_REACH * WARN_REACH) near = true;
      if (puff && d2 <= SMOKE_REACH * SMOKE_REACH) this.emit(x, y, z);
    }
    const aimed = g.interact?.target;
    this.nearHot = near || (!!aimed && blocks[aimed.id]?.hot === true);
    if (p.mode !== "survival" || p.dead) { this.state = {heat: 0, acc: 0}; this.touching = false; return; }
    const {under, beside} = contactOf(world, b), touching = beside || (under && !this.boots);
    this.touching = touching;
    const step = burnStep(this.state, dt, {touching, wet: this.wet()});
    this.state = {heat: step.heat, acc: step.acc};
    if (step.damage > 0) {
      g.hurtPlayer(step.damage, b.x, b.z, 0, "burn"); // heat armour takes its share off (armor/wear.js HEAT_CAUSES); no knock: the point is to step off, not to be thrown
      g.sound("steam_hiss", b.x, b.y, b.z, {volume: SIZZLE_VOLUME});
    }
  }

  /** Command. One ember, and sometimes a puff of smoke, over the top of a hot rock. */
  emit(x, y, z) {
    const g = this.g, smoke = Math.random() < SMOKE_SHARE, k = smoke ? SMOKE : EMBER;
    g.particles.add([x + Math.random(), y + 1.05, z + Math.random()], [(Math.random() - 0.5) * 0.4, k.rise * (0.6 + Math.random() * 0.8), (Math.random() - 0.5) * 0.4], k.rgb, k.size * (0.7 + Math.random() * 0.6), k.life, k.gravity);
  }

  /** Query. The heat warning for the HUD, or null. */
  hud() { return heatWarning(this.touching ? this.state.heat : 0, this.nearHot, this.boots); }
}
