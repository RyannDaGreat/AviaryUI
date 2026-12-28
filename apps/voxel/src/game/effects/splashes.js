/**
 * Splashes: whatever goes into water makes a sound and a picture that fit its size and speed. The player walking in makes a plop, a long
 * fall a big splash; creatures and dropped items splash too, smaller. A body that climbs out of water drips for a while.
 *
 * The player reports its own entry and exit (player.js `trackWater`: the "splash" and "leave_water" events, which game.js hands to
 * `playerEnters` and `playerLeaves`). Creatures and items are watched here: `watch` looks at the ones near the player ten times a second.
 * The sounds are `splash_plop`, `splash`, `splash_big` and `water_drip` (sfx/water.js); the picture is `WaterFx.splash` (water.js).
 */

import {wantGroup} from "../sfx/samples.js";

/** Speed (blocks per second) of a full splash: a fall of about 8 blocks (gravity 30). Anything faster is still a full splash. */
const FULL_SPEED = 22;
/** How much of the horizontal speed counts: a sprint into water makes a bigger splash than a walk. */
const HORIZONTAL_WEIGHT = 0.7;
/** Splash sounds by strength (0..1): each tier is used below its `below`; the volume rises from `volume[0]` to `volume[1]` across the tier. */
const TIERS = [
  {below: 0.32, sound: "splash_plop", volume: [0.55, 0.95]},
  {below: 0.6, sound: "splash", volume: [0.6, 1]},
  {below: Infinity, sound: "splash_big", volume: [0.8, 1.15]},
];
/** Creatures and items are watched within this distance (blocks) of the player, every WATCH_PERIOD seconds. */
const WATCH_RADIUS = 24, WATCH_PERIOD = 0.1;
/** Seconds before the same creature or item may splash again (a creature at the waterline would stutter). */
const ENTITY_COOLDOWN = 1;
/** Item drops splash at this share of the strength of a body moving as fast; creatures at their size (clamped to these). */
const ITEM_SIZE = 0.3, MIN_MOB_SIZE = 0.25;
/** Drips of a wet body: the rate (drips per second) at the start and at the end of the dripping, and the size and look of a drop. */
const DRIP_RATE = [9, 1.5], DRIP_SOUND_RATE = [4, 0.8], DROP_SIZE = 0.045, DROP_LIFE = [0.5, 0.9], DROP_RGB = [0.82, 0.92, 1];
/** Heights (relative to the point) at which `surfaceAt` looks for a water cell: the point's own cell, then what a body that stands in the water reaches. */
const PROBE_HEIGHTS = [0.1, -0.2, -0.7];
/** Volume of the water that runs off a body climbing out (a quiet small splash), and of one drip sound. */
const LEAVE_VOLUME = 0.4, DRIP_VOLUME = 0.7;
/** A body that was wet this long (seconds) pours more than one that only waded. */
const SOAKED = 2;
/**
 * A creature or item that moves faster than WADE_SPEED (blocks per second) in water pushes a ring out on the surface every WADE_EVERY seconds
 * (only within WADE_RADIUS blocks of the player: the ring slots are few and the far ones are not seen); the ring is WADE_STRENGTH plus its size
 * share of WADE_SIZE_STRENGTH strong, and WADE_RADIUS_BASE plus its size share of WADE_RADIUS_SIZE blocks wide.
 */
const WADE_SPEED = 0.6, WADE_EVERY = 0.5, WADE_NEAR = 12, WADE_STRENGTH = 0.25, WADE_SIZE_STRENGTH = 0.3, WADE_RING_BASE = 0.6, WADE_RING_SIZE = 0.9, WADE_LIFE = 1;

/**
 * Footsteps in a puddle or in shallow water: the strength of the splash of a walking step and of a sprinting one (sneaking is a share of walking),
 * the size of its ring and droplets (a share of a body falling in), and the sound volume of a step in a puddle.
 */
const FOOT_STRENGTH = {walk: 0.16, sprint: 0.3}, SNEAK_SHARE = 0.5, FOOT_SIZE = 0.45, PUDDLE_STEP_VOLUME = 0.55;
/** A creature that walks in a puddle splashes at this speed (blocks per second) and above, at most every PUDDLE_MOB_EVERY seconds, only within PUDDLE_MOB_NEAR blocks of the player (ring slots are few). */
const PUDDLE_MOB_SPEED = 0.8, PUDDLE_MOB_EVERY = 0.4, PUDDLE_MOB_NEAR = 14;
/** Seconds the feet stay wet after a step in a puddle (the next steps on dry floor leave wet prints). */
const WET_FEET = 4;
/** Seconds a sprint through a puddle keeps the player dripping. */
const SPLASH_DRIP = 1.2;

const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);

/**
 * Pure function. How strong a splash is, 0..1, from the velocity of the body as it enters the water.
 *
 * @param {number} vy - vertical velocity, negative falling (blocks per second)
 * @param {number} hSpeed - horizontal speed (blocks per second)
 * @returns {number}
 *
 * @example splashStrength(-1, 4.4) // 0.19: walking in
 * @example splashStrength(-17, 0) // 0.77: a fall of about five blocks
 * @example splashStrength(-40, 0) // 1: never more than a full splash
 */
export function splashStrength(vy, hSpeed) { return Math.min(1, (Math.max(0, -vy) + HORIZONTAL_WEIGHT * hSpeed) / FULL_SPEED); }

/**
 * Pure function. Which sound a splash makes and how loud.
 *
 * @param {number} strength - 0..1
 * @returns {{sound: string, volume: number}}
 *
 * @example splashPlan(0.16) // {sound: "splash_plop", volume: 0.75}: a plop
 * @example splashPlan(0.4).sound // "splash"
 * @example splashPlan(1).sound // "splash_big"
 */
export function splashPlan(strength) {
  let low = 0;
  for (const {below, sound, volume} of TIERS) {
    if (strength < below) return {sound, volume: lerp(volume[0], volume[1], Math.min(1, (strength - low) / ((Number.isFinite(below) ? below : 1) - low)))};
    low = below;
  }
  throw new Error("splashPlan: the last tier takes every strength");
}

/**
 * Pure function. How many drips a wet body lets fall in a time step, and how many drip sounds, at a moment of the dripping.
 *
 * @param {number} left - seconds of dripping left
 * @param {number} total - seconds of dripping it started with
 * @returns {{drops: number, sounds: number}} expected counts per second
 *
 * @example dripRates(3, 3) // {drops: 9, sounds: 4}: just out of the water
 * @example dripRates(0, 3) // {drops: 1.5, sounds: 0.8}: nearly dry
 */
export function dripRates(left, total) {
  const k = total > 0 ? Math.min(1, Math.max(0, left / total)) : 0;
  return {drops: lerp(DRIP_RATE[1], DRIP_RATE[0], k), sounds: lerp(DRIP_SOUND_RATE[1], DRIP_SOUND_RATE[0], k)};
}

/**
 * Pure function. How strong the splash of a footstep is, 0..1.
 *
 * @example footStrength({sprint: false, sneak: false}) // 0.16
 * @example footStrength({sprint: true, sneak: false}) // 0.3
 * @example footStrength({sprint: false, sneak: true}) // 0.08
 */
export function footStrength({sprint, sneak}) { return (sprint ? FOOT_STRENGTH.sprint : FOOT_STRENGTH.walk) * (sneak ? SNEAK_SHARE : 1); }

/** Pure function. A whole number of events for an expected count (the fraction is a chance). @example spawnCount(2.5) // 2 or 3 */
const spawnCount = expected => Math.floor(expected) + (Math.random() < expected % 1 ? 1 : 0);

export class Splashes {
  /**
   * @param {import("../game.js").Game} game
   * @param {import("./water.js").WaterFx} water - draws the splash (crown of droplets, ring, mist) and finds water surfaces
   * @param {import("./sprites.js").Sprites} sprites - the drops of a dripping body
   */
  constructor(game, water, sprites) {
    this.g = game; this.water = water; this.sprites = sprites;
    this.timer = 0; this.decoding = null;
  }

  /**
   * Command. A splash at a point: its sound, and (when the settings allow) its picture.
   *
   * @param {number} x @param {number} y @param {number} z - a point at or just under the water (y is looked up to the surface)
   * @param {number} strength - 0..1 (`splashStrength`)
   * @returns {boolean} whether there was water to splash in
   */
  at(x, y, z, strength) {
    const surface = this.surfaceAt(x, y, z);
    if (surface === null) return false;
    const {sound, volume} = splashPlan(strength);
    this.g.sound(sound, x, surface, z, {volume});
    if (this.g.settings.fxSplash) this.water.splash(x, surface, z, strength);
    return true;
  }

  /** Query. The height of the water surface at a point, found from the cell of the point or the ones just under it (feet that touch the water are just under its top). Null: no water there. */
  surfaceAt(x, y, z) {
    for (const dy of PROBE_HEIGHTS) { const surface = this.water.surfaceAbove(Math.floor(x), Math.floor(y + dy), Math.floor(z)); if (surface !== null) return surface; }
    return null;
  }

  /** Command. The player went into water (game.js, the "splash" event). Bubbles follow the splash of a fall. */
  playerEnters({vy, speed, x, y, z}) {
    const strength = splashStrength(vy, speed);
    if (this.at(x, y, z, strength) && this.g.settings.fxBubbles) this.water.entryBubbles(x, y, z, strength);
  }

  /** Command. The player climbed out of water (game.js, the "leave_water" event): the water pours off. */
  playerLeaves({wet, x, y, z}) {
    this.g.sound("splash", x, y, z, {volume: LEAVE_VOLUME * Math.min(1, wet / SOAKED), pitch: 0.85});
  }

  /**
   * Command. A footstep of the player in a rain puddle or in shallow water: droplets and a ring (the puddle takes the ring in the shader), and for a puddle
   * the wet step sound (the water already has the sound of its step). Wet feet are remembered (`wetFeetUntil`, for the prints of the next steps).
   *
   * @param {number} x @param {number} y @param {number} z - the foot, y the ground
   * @param {{sprint: boolean, sneak: boolean}} how
   * @param {boolean} puddle - the step is in a puddle (otherwise in water)
   * @returns {boolean} whether the foot was in a puddle or water
   */
  footfall(x, y, z, how, puddle) {
    const strength = footStrength(how);
    if (puddle) {
      this.wetFeetUntil = performance.now() + WET_FEET * 1000;
      const p = this.g.player;
      if (how.sprint) { p.dripMax = Math.max(p.dripTime, SPLASH_DRIP); p.dripTime = p.dripMax; } // a sprint through a puddle throws water over the body: it drips (drip())
    }
    const surface = puddle ? y : this.surfaceAt(x, y, z);
    if (surface === null) return false;
    if (this.g.settings.fxSplash) this.water.splash(x, surface, z, strength, FOOT_SIZE);
    return true;
  }

  /** Query. Whether the player's feet are wet from a puddle (they leave dark prints on dry floor for a few steps). */
  get feetWet() { return performance.now() < (this.wetFeetUntil ?? 0); }

  /** Command. A creature walking through a puddle splashes it: droplets and a ring, every PUDDLE_MOB_EVERY seconds at most (sets `e.fxPuddle`, the time of the next). */
  puddleWade(e, size, near) {
    const now = performance.now(), b = e.body;
    if (!near || !b.onGround || !this.g.settings.fxSplash || (e.fxPuddle ?? 0) > now) return;
    if (!this.g.weather.puddleAt(b.x, b.y, b.z)) return;
    e.fxPuddle = now + PUDDLE_MOB_EVERY * 1000;
    this.water.splash(b.x, b.y, b.z, footStrength({sprint: false, sneak: false}) * (0.5 + size), FOOT_SIZE);
  }

  /** Command. Advances the splashes: the drips of the wet player, and the creatures and items going into water. */
  update(dt) {
    const ctx = this.g.audio.context;
    if (ctx && !this.decoding) this.decoding = wantGroup(ctx, "water"); // the recordings: until they are decoded the synthesized splash plays
    this.drip(dt);
    this.timer += dt;
    if (this.timer < WATCH_PERIOD) return;
    this.timer = 0;
    this.watch();
  }

  /** Command. A wet player drips: drops fall off the body and quiet drip sounds play, fewer as the body dries. */
  drip(dt) {
    const p = this.g.player, b = p.body;
    if (p.dripTime <= 0) return;
    const {drops, sounds} = dripRates(p.dripTime, p.dripMax);
    if (this.g.settings.fxSplash) {
      const tint = this.g.fx.tint(b.x, b.y + 1, b.z);
      for (let k = spawnCount(drops * dt); k-- > 0;) {
        this.sprites.add({p: [b.x + rand(-0.3, 0.3), b.y + rand(0.3, 1.6), b.z + rand(-0.3, 0.3)], v: [0, 0, 0], rgb: DROP_RGB.map(c => c * tint), alpha: 0.9, size: DROP_SIZE, life: rand(...DROP_LIFE), grav: 12});
      }
    }
    for (let k = spawnCount(sounds * dt); k-- > 0;) this.g.sound("water_drip", b.x, b.y + 0.2, b.z, {volume: DRIP_VOLUME});
  }

  /** Command. A creature or item moving through water pushes a ring out on the surface, now and then (sets `e.fxWade`, the time of its next ring). Does nothing when it is not `near` the player or the splash effects are off. */
  wade(e, size, near) {
    const now = performance.now();
    if (!near || !this.g.settings.fxSplash || (e.fxWade ?? 0) > now) return;
    const b = e.body, surface = this.surfaceAt(b.x, b.y, b.z);
    if (surface === null) return;
    e.fxWade = now + WADE_EVERY * 1000;
    this.water.ripples.ring([b.x, surface, b.z], {strength: WADE_STRENGTH + WADE_SIZE_STRENGTH * size, radius: WADE_RING_BASE + WADE_RING_SIZE * size, life: WADE_LIFE});
  }

  /** Command. Looks at the creatures and items near the player: one that was dry and is in water now splashes. */
  watch() {
    const g = this.g, p = g.player.body, world = g.world, puddles = g.weather.puddleLevel > 0; // dry weather: no puddle lookups at all
    const near = (b) => Math.abs(b.x - p.x) < WATCH_RADIUS && Math.abs(b.z - p.z) < WATCH_RADIUS && Math.abs(b.y - p.y) < WATCH_RADIUS;
    const test = (e, size) => {
      const b = e.body, wet = this.water.isWater(world.getBlock(Math.floor(b.x), Math.floor(b.y + 0.2), Math.floor(b.z)));
      const entered = wet && e.fxWet === false && (e.fxCooldown ?? 0) <= performance.now();
      const fell = Math.min(e.fxVy ?? 0, b.vy), speed = Math.hypot(b.vx, b.vz);
      e.fxWet = wet; e.fxVy = wet ? 0 : b.vy;
      if (entered && this.at(b.x, b.y, b.z, splashStrength(fell, speed) * size)) e.fxCooldown = performance.now() + ENTITY_COOLDOWN * 1000;
      else if (wet && speed > WADE_SPEED) this.wade(e, size, Math.hypot(b.x - p.x, b.z - p.z) < WADE_NEAR);
      else if (puddles && speed > PUDDLE_MOB_SPEED) this.puddleWade(e, size, Math.hypot(b.x - p.x, b.z - p.z) < PUDDLE_MOB_NEAR);
    };
    for (const m of g.mobs?.list ?? []) if (near(m.body)) test(m, Math.max(MIN_MOB_SIZE, Math.min(1, Math.sqrt(m.body.w * m.body.h))));
    for (const d of g.drops?.list ?? []) if (near(d.body)) test(d, ITEM_SIZE);
  }
}
