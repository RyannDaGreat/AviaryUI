/**
 * Bullets landing (owner msg 295: "I never hear the bullets whizzing by me or ricocheting off anything, or see them ricocheting off metal surfaces or punching up the dirt they
 * land on. Enemy bullets don't seem to leave any bullet holes"). One place decides what a bullet does to a block, for the player's bullets (guns.js) and the soldiers' (outlaws.js):
 * a hole, chips, a puff of dust on dirt and sand, sparks and a ricochet whine on metal and stone, the sound of the material; and the whistle of a bullet that misses the player.
 *
 * Lag: a pooled budget. The decals are a ring of fixed slots (fx.js), the particles a fixed pool (effects.js), and `FrameBudget` caps how many bursts, sounds and ricochets one frame may
 * make, so a belt-fed gun or a firefight costs the same as a single shot. Impacts too far to be seen or heard are skipped.
 */
import {soundOf} from "../combat.js";
import {blocks} from "../blocks.js";
import {impactSound} from "../sfx/gunwire.js";

/**
 * What a bullet does to a material (sound material names of sfx/materials.js): `chips` (block chips), `dust` (a slow, big, rising puff), `sparks` (fast bright specks), `ricochet` (the chance of
 * a whine and a streak), `hole` (a decal: its colour tint, or null for none: sand fills in, water closes, leaves and cloth just move), `dustRgb` (the puff's colour when it is not the block's).
 */
const LOOKS = {
  stone: {chips: 5, dust: 2, sparks: 3, ricochet: 0.3, hole: [0.85, 0.85, 0.9]},
  metal: {chips: 1, dust: 0, sparks: 11, ricochet: 0.6, hole: [1, 1, 1]},
  wood: {chips: 7, dust: 0, sparks: 0, ricochet: 0.04, hole: [0.7, 0.5, 0.32]},
  dirt: {chips: 4, dust: 10, sparks: 0, ricochet: 0.02, hole: [0.55, 0.4, 0.28]},
  sand: {chips: 2, dust: 12, sparks: 0, ricochet: 0, hole: null},
  loose: {chips: 3, dust: 3, sparks: 0, ricochet: 0, hole: null},
  water: {chips: 0, dust: 0, sparks: 0, ricochet: 0, hole: null, splash: 9},
  glass: {chips: 6, dust: 0, sparks: 1, ricochet: 0.15, hole: [0.8, 0.9, 1]},
};
/** Sound materials that share a look. */
const LOOK_OF = {
  brick: "stone", clay: "stone", bone: "stone", crystal: "glass", ice: "glass", glass: "glass", metal: "metal", wood: "wood",
  dirt: "dirt", grass: "dirt", mud: "dirt", gravel: "dirt", sand: "sand", snow: "sand", leaves: "loose", cloth: "loose", mushroom: "loose", water: "water", lava: "water", liquid: "water",
};
const DUST_RGB = [0.62, 0.55, 0.45], SPARK_RGB = [1, 0.85, 0.4], SPLASH_RGB = [0.8, 0.9, 1];

/**
 * Pure function. The look of a bullet impact on a sound material.
 * @param {string} material - `soundOf(blockId)`
 * @returns {{chips: number, dust: number, sparks: number, ricochet: number, hole: number[]|null, splash?: number}}
 * @example impactLook("metal").sparks // 11
 * @example impactLook("dirt").dust // 10 (dirt is punched up)
 * @example impactLook("sand").hole // null (sand fills in)
 * @example impactLook("brick") === impactLook("stone") // true
 * @example impactLook("something new") === impactLook("stone") // true (unlisted materials are stone)
 */
export const impactLook = material => LOOKS[LOOK_OF[material] ?? material] ?? LOOKS.stone;

/** Most work one frame may start, by kind (a firefight must not cost more than a few shots): particle bursts, sounds, ricochet streaks, decals, whistles. */
export const FRAME_LIMITS = {bursts: 14, sounds: 7, streaks: 3, decals: 10, whistles: 2, scares: 6};
/** The player's bullet scares soldiers within this many blocks of where it lands (they take cover, front/tactics.js), for this many seconds. */
const SCARE_RADIUS = 5, SCARE_SECONDS = 1.6;
/** Impacts farther than this from the player (blocks) are not made at all: nobody sees or hears them (the sound range of a bullet impact, sfx/guns.js, is 120). */
const IMPACT_RANGE = 90;
/** A bullet passing within this distance (blocks) of the player's head whistles; the head is this high over the feet. */
export const WHISTLE_RANGE = 3.2, HEAD_HEIGHT = 1.6;

/** Command (mutates its own counters). A budget of work per kind that is renewed every frame. */
export class FrameBudget {
  /** @param {Record<string, number>} limits - kind -> most per frame */
  constructor(limits = FRAME_LIMITS) { this.limits = limits; this.used = {}; }

  /** Command. A new frame: every kind may start its full share again. */
  reset() { this.used = {}; }

  /**
   * Command. Takes one unit of a kind: true when the frame still has some.
   * @example (() => { const b = new FrameBudget({bursts: 2}); return [b.take("bursts"), b.take("bursts"), b.take("bursts")]; })() // [true, true, false]
   */
  take(kind) {
    const n = this.used[kind] ?? 0;
    if (n >= this.limits[kind]) return false;
    this.used[kind] = n + 1;
    return true;
  }
}

/** A bullet that glances off a hard block sends a streak this long (blocks) along its reflection, bent off the straight line by up to this much (share of the length); the streak's colour (a spark: warm white). */
const RICOCHET_LENGTH = 3, RICOCHET_SCATTER = 0.25, RICOCHET_COLOR = [1, 0.9, 0.55];

/**
 * Pure function. Where a bullet glancing off a surface ends: from the hit point along its mirror reflection, RICOCHET_LENGTH blocks, bent by
 * `scatter` (a vector, each part -0.5..0.5) so repeated ricochets fan out.
 * @param {number[]} point - hit point [x, y, z]
 * @param {number[]} dir - unit direction of the bullet
 * @param {number[]} normal - unit surface normal [x, y, z]
 * @param {number[]} scatter - [x, y, z], each -0.5..0.5
 * @returns {number[]} [x, y, z]
 * @example ricochetEnd([0, 0, 0], [1, -1, 0].map(v => v / Math.SQRT2), [0, 1, 0], [0, 0, 0]).map(v => +v.toFixed(2)) // [2.12, 2.12, 0] (a bullet skimming a floor goes up and on)
 */
export function ricochetEnd(point, dir, normal, scatter) {
  const along = dir[0] * normal[0] + dir[1] * normal[1] + dir[2] * normal[2];
  const out = dir.map((v, i) => v - 2 * along * normal[i] + scatter[i] * 2 * RICOCHET_SCATTER);
  const len = Math.hypot(...out) || 1;
  return point.map((v, i) => v + out[i] / len * RICOCHET_LENGTH);
}

/**
 * Pure function. Where a bullet's path passes nearest a point, if it passes close: the whistle of a miss.
 * @param {number[]} from - [x, y, z] muzzle @param {number[]} dir - unit @param {number} reach - blocks the bullet flies
 * @param {number[]} head - [x, y, z] @param {number} radius - blocks
 * @returns {{at: number[], miss: number}|null} the nearest point on the path and how far it is from the head
 * @example whistleOf([0, 0, 0], [1, 0, 0], 20, [10, 1, 0], 3).miss // 1
 * @example whistleOf([0, 0, 0], [1, 0, 0], 20, [10, 5, 0], 3) // null (too far to hear)
 * @example whistleOf([0, 0, 0], [1, 0, 0], 5, [10, 1, 0], 3) // null (the bullet stops short)
 * @example whistleOf([0, 0, 0], [1, 0, 0], 20, [-10, 1, 0], 3) // null (it flies away)
 */
export function whistleOf(from, dir, reach, head, radius) {
  const t = (head[0] - from[0]) * dir[0] + (head[1] - from[1]) * dir[1] + (head[2] - from[2]) * dir[2];
  if (t < 0 || t > reach) return null;
  const at = [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t], miss = Math.hypot(at[0] - head[0], at[1] - head[1], at[2] - head[2]);
  return miss < radius ? {at, miss} : null;
}

/** The effects of bullets that land and pass: made by `GunFx` (fx.js), asked by the player's guns and by the soldiers' hooks. */
export class Impacts {
  /** @param {object} game - needs player, particles, sound, interact @param {object} fx - the GunFx (decal, tracer) */
  constructor(game, fx) { this.g = game; this.fx = fx; this.budget = new FrameBudget(); }

  /** Command. A new frame. */
  update() { this.budget.reset(); }

  /** Query. Whether a point is near enough the player to be worth an effect. */
  near(point) { const b = this.g.player.body; return Math.hypot(point[0] - b.x, point[1] - b.y, point[2] - b.z) < IMPACT_RANGE; }

  /**
   * Command. A bullet lands on a block: chips, dust or sparks by material, a hole, the sound of the material and sometimes a ricochet whine with a streak.
   * Glass is not handled here (the player's bullet breaks it, guns.js).
   * @param {{id: number, nx: number, ny: number, nz: number}} block - the hit (world.raycast) @param {number[]} point @param {number[]} dir - unit, the bullet's path
   */
  land(block, point, dir) {
    if (!this.near(point)) return;
    const g = this.g, material = soundOf(block.id), look = impactLook(material), normal = [block.nx, block.ny, block.nz], b = this.budget;
    const lifted = point.map((v, i) => v + normal[i] * 0.08);
    if (look.hole && b.take("decals")) this.fx.decal(point, normal, look.hole);
    if (b.take("bursts")) {
      if (look.chips) g.particles.burst(lifted, g.interact.chipColor(blocks[block.id]), look.chips, 2.4, 0.06, 0.5, 10);
      if (look.dust) g.particles.burst(lifted, dustColour(g, block), look.dust, 1.3, 0.2, 0.9, -0.5);
      if (look.sparks) g.particles.burst(lifted, SPARK_RGB, look.sparks, 4.5, 0.04, 0.3, 14);
      if (look.splash) g.particles.burst(lifted, SPLASH_RGB, look.splash, 2.6, 0.07, 0.5, 10);
    }
    if (b.take("sounds")) g.sound(impactSound(material), point[0], point[1], point[2], {volume: 0.5});
    if (Math.random() < look.ricochet && b.take("sounds")) {
      g.sound("mil_ricochet", point[0], point[1], point[2], {volume: 0.4, pitch: 0.85 + Math.random() * 0.3});
      if (g.settings.fxStreaks && dir && b.take("streaks")) this.fx.tracer(point, ricochetEnd(point, dir, normal, [0, 1, 2].map(() => Math.random() - 0.5)), RICOCHET_COLOR);
    }
  }

  /**
   * Command. The player's bullet ended at `point` (on a block or a body): hostile shooters near it are suppressed, so they take cover and keep their heads down.
   * @param {number[]} point
   */
  scare(point) {
    if (!this.budget.take("scares")) return;
    for (const m of this.g.mobs.near(point, SCARE_RADIUS)) if (m.def.hostile && m.bst) m.bst.suppT = SCARE_SECONDS;
  }

  /**
   * Command. A bullet flew from `from` along `dir` for `reach` blocks and did not hit the player: if it went by his head, a whistle.
   * @param {number[]} from @param {number[]} dir - unit @param {number} reach
   */
  passed(from, dir, reach) {
    const p = this.g.player;
    if (p.dead) return;
    const w = whistleOf(from, dir, reach, [p.body.x, p.body.y + HEAD_HEIGHT, p.body.z], WHISTLE_RANGE);
    if (w && this.budget.take("whistles")) this.g.sound("bullet_whiz", w.at[0], w.at[1], w.at[2], {volume: 0.35 + 0.65 * (1 - w.miss / WHISTLE_RANGE), pitch: 0.9 + Math.random() * 0.3});
  }
}

/** Query. The colour of the dust a bullet raises from a block: its own colour lightened toward the pale dust, so green grass does not puff green. */
function dustColour(g, block) {
  const c = g.interact.chipColor(blocks[block.id]);
  return [(c[0] + DUST_RGB[0]) / 2, (c[1] + DUST_RGB[1]) / 2, (c[2] + DUST_RGB[2]) / 2];
}
