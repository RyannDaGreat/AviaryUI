/**
 * What each spell does: one handler per spell id of spells.js, `(g, ctx) => null | string`. A handler does the effect and returns null, or returns a short
 * line (shown to the player) when nothing happened; then nothing is spent. Every block change goes through `g.sim.set` (the path that syncs online), a spell only
 * ever hurts creatures that are hostile (never players, pets or animals), and the weather rules of weather/ decide what rain does to a flame.
 */
import {blocks, ID} from "../blocks.js";
import {isGrowing, SOIL_KEYS} from "../gaps/larder/rules.js";
import {LIGHT_MOTE, FIREBOLT, GROW, FEATHER} from "./tuning.js";

/**
 * @typedef {object} CastContext
 * @property {number} mastery - 0..3
 * @property {number} reach - blocks, mastery applied
 * @property {object} magic - the Magic runtime (motes, timers)
 */

/**
 * Query. Rain strength (0..1) falling on a point: 0 under a roof or in a cave, the local rain in the open. The same cover the rain particles and the campfires use (weather/index.js `coverAt`).
 *
 * @param {object} g - the game
 * @param {number[]} at - [x, y, z]
 * @returns {number}
 */
export const rainAt = (g, [x, y, z]) => g.weather.active ? g.weather.local.rain * g.weather.coverAt(x, y, z).open : 0;

/**
 * Pure function. The point a spell lands on: along the ray to the first block it meets (pulled back half a block so it sits in the air in front of the surface), or at the
 * end of the reach when it meets nothing.
 *
 * @param {number[]} eye - [x, y, z]
 * @param {number[]} dir - unit [x, y, z]
 * @param {number} reach
 * @param {{t: number}|null} hit - raycast result
 * @returns {number[]} [x, y, z]
 *
 * @example landing([0, 10, 0], [0, 0, -1], 12, {t: 5}) // [0, 10, -4.5]
 * @example landing([0, 10, 0], [0, 0, -1], 12, null) // [0, 10, -12]
 */
export const landing = (eye, dir, reach, hit) => {
  const t = hit ? Math.max(0, hit.t - 0.5) : reach;
  return eye.map((c, i) => c + dir[i] * t);
};

/**
 * Pure function. Whether a block is something Grow can bring on a step: a crop stage, a seedling or a sapling (the same rule as the Fertilizer, gaps/larder/rules.js),
 * but not crop soil (soil "ripens" by drying out).
 *
 * @param {{key: string, ripens?: string, grows?: string}} def - block definition
 * @returns {boolean}
 *
 * @example growable({key: "crop_carrot_sprout", ripens: "crop_carrot_young"}) // true
 * @example growable({key: "tilled_wet", ripens: "tilled"}) // false
 * @example growable({key: "stone"}) // false
 */
export const growable = def => isGrowing(def) && !SOIL_KEYS.includes(def.key);

/** @type {Record<string, (g: object, ctx: CastContext) => null|string>} */
export const CASTS = {
  /** Command. Light: a glowing mote where you aim. */
  light(g, {mastery, reach, magic}) {
    const eye = g.player.eye, dir = g.player.dir, hit = g.world.raycast(eye, dir, reach, false);
    const at = landing(eye, dir, reach, hit);
    magic.addMote(at, mastery >= 3 ? LIGHT_MOTE.lifeMastered : LIGHT_MOTE.life);
    g.sound("torch_place", at[0], at[1], at[2], {volume: 0.5});
    g.particles.burst(at, LIGHT_MOTE.color, 14, 1, 0.08, 0.7, 0);
    return null;
  },

  /** Command. Bridge: the Glimmer Wand's glass stair, paid in Mana. */
  bridge(g, {reach}) {
    g.interact.castBridge(Math.round(reach));
    return null;
  },

  /**
   * Command. Firebolt: hurts the nearest hostile creature on the line, or relights a doused campfire. Rain over the caster puts the flame out first.
   * It never lights anything that spreads (no fires are started) and never touches players, pets or animals.
   */
  firebolt(g, {reach}) {
    const eye = g.player.eye, dir = g.player.dir;
    if (rainAt(g, eye) > FIREBOLT.douseRain) return "The rain puts the flame out.";
    const block = g.world.raycast(eye, dir, reach, false), mob = g.mobs.rayHit(eye, dir, block ? Math.min(reach, block.t) : reach);
    const end = landing(eye, dir, reach, mob ?? block);
    g.sound("fire_ignite", end[0], end[1], end[2], {volume: 0.6});
    g.particles.burst(end, FIREBOLT.color, 12, 2, 0.1, 0.5, -1);
    if (mob?.mob.def.hostile) g.mobs.hurt(mob.mob, FIREBOLT.damage, eye[0], eye[2]);
    else if (!mob && block && g.world.getBlock(block.x, block.y, block.z) === ID.basalt_slab) relight(g, block);
    return null;
  },

  /** Command. Grow: every plant in a cube around the aim point grows one step (the world's own growth step, so light and seasons still count). */
  grow(g, {mastery, reach}) {
    const eye = g.player.eye, dir = g.player.dir, hit = g.world.raycast(eye, dir, reach, false);
    const at = hit ? [hit.x + 0.5, hit.y + 0.5, hit.z + 0.5] : landing(eye, dir, reach, null);
    const r = mastery >= 3 ? GROW.radiusMastered : GROW.radius, cx = Math.floor(at[0]), cy = Math.floor(at[1]), cz = Math.floor(at[2]);
    let grown = 0;
    for (let y = cy - r; y <= cy + r; y++) for (let z = cz - r; z <= cz + r; z++) for (let x = cx - r; x <= cx + r; x++) {
      const id = g.world.getBlock(x, y, z);
      if (id <= 0 || !growable(blocks[id])) continue;
      g.sim.grow(x, y, z);
      if (g.world.getBlock(x, y, z) !== id) grown++; // a crop in the dark waits: it counts only when it moved on
    }
    if (!grown) return "Nothing here can grow.";
    g.sound("place_leaves", at[0], at[1], at[2], {volume: 0.6});
    g.particles.burst(at, [0.5, 0.9, 0.4], 18, 1.2, 0.09, 0.8, -0.3);
    return null;
  },

  /** Command. Feather Fall: no fall damage for a while (the worn gear of the player is raised by magic/runtime.js `wornGear`). */
  feather_fall(g, {magic}) {
    magic.featherT = FEATHER.seconds;
    const b = g.player.body;
    g.particles.burst([b.x, b.y + 0.2, b.z], [0.95, 0.95, 1], 12, 0.8, 0.07, 0.8, 0.2);
    g.sound("equip", b.x, b.y, b.z, {volume: 0.4});
    return null;
  },
};

/**
 * Command. Relights a campfire that rain doused (a basalt slab the weather keeps in `campfires.doused`) when no rain falls on it (a covered spot).
 *
 * @param {object} g - the game
 * @param {{x: number, y: number, z: number}} at - the slab
 */
function relight(g, {x, y, z}) {
  const key = `${x},${y},${z}`, fires = g.weather.campfires;
  if (!fires.doused.has(key) || rainAt(g, [x + 0.5, y + 1, z + 0.5]) > FIREBOLT.douseRain) return;
  g.sim.set(x, y, z, ID.campfire);
  fires.doused.delete(key);
  g.particles.burst([x + 0.5, y + 0.5, z + 0.5], FIREBOLT.color, 8, 1.2, 0.12, 0.7, -1);
}
