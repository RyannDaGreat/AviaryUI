/**
 * The Heartwood Warden (Root Caverns, deep/biomes/root_caverns.js): the tree-giant that keeps the Heart, a hollow ball of heartwood under the world tree. It runs the keeper AI of lairs.js
 * (a wide slam after a tell, a shock ring along the floor that you jump, and at half health its helpers: root snares round it) with two things of its own:
 *
 *  - It drinks. While it stands in or beside sap (a block with `heals`) its wounds close, `DRINK_SHARE` of its health a second, and amber bubbles rise off it. Fight it in the pool and you lose;
 *    draw it out onto the dry floor of the Heart first.
 *  - It is slow. Its walk is the slowest of the keepers, so a player who keeps moving can lead it where he likes.
 */
import {blocks} from "../../blocks.js";
import {blk, deco, pair, limb, entry, puff} from "../kit.js";
import {keeperAi} from "./lairs.js";

/**
 * Its numbers, in the form of lairs.js `KEEPER` (distances in blocks, speeds in blocks a second, times in seconds): the quake is its root surge, the adds are root snares.
 */
export const HEART_WARDEN = {sight: 20, leash: 26, speed: 1.6, slamReach: 3.8, slamRadius: 4.6, tell: 1.1, damage: 9, knock: 10, lungeMin: 0, lungeMax: 0, lungeTell: 1, lungeSpeed: 0, lungeTime: 0, leapUp: 0,
  lungeDamage: 0, quake: {radius: 9, tell: 1.4, damage: 7, every: 7}, rest: 2.0, angry: 0.5, rage: 0.65, adds: ["root_snare", 3]};
/** Share of its full health it heals each second while it stands in sap; seconds between two checks for sap; seconds between two puffs of amber bubbles; the cells round its feet that count (blocks). */
export const DRINK_SHARE = 0.05, DRINK_EVERY = 0.25, BUBBLE_EVERY = 0.4, DRINK_REACH = 1;
/** Bubble colour (linear rgb), count, speed, size, life, gravity (negative rises) and lift (enemies/kit.js puff). */
const BUBBLES = [[1, 0.7, 0.25], 2, 0.6, 0.07, 0.9, -0.4, 0.3];
/** Its size on the model's own scale (1 is a man and a half tall). */
const SCALE = 1.3;
const BARK = "#4a3322", BARK_LIGHT = "#6a4a2a", MOSS = "#4f7a3a", LEAF = "#6a9a3a", AMBER = "#ffb03a";

/**
 * Query. Whether a cell within DRINK_REACH blocks of a point (at its height and the one under it) holds a block that heals (sap).
 *
 * @param {{getBlock: Function}} world @param {number} x @param {number} y @param {number} z - the feet
 * @returns {boolean}
 * @example standsInSap({getBlock: () => 0}, 0.5, 0.2, 0.5) // false (no sap about; with a Sap block in the cell beside the feet it is true)
 */
export function standsInSap(world, x, y, z) {
  const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z);
  for (let dx = -DRINK_REACH; dx <= DRINK_REACH; dx++) for (let dz = -DRINK_REACH; dz <= DRINK_REACH; dz++) for (let dy = -1; dy <= 0; dy++) {
    const id = world.getBlock(cx + dx, cy + dy, cz + dz);
    if (id > 0 && blocks[id].heals) return true;
  }
  return false;
}

/**
 * Pure function. The health a drinking warden has after `dt` seconds: it gains DRINK_SHARE of `full` a second, never above `full`.
 *
 * @param {number} health @param {number} full @param {number} dt
 * @returns {number}
 * @example drunk(100, 260, 1) // 113
 * @example drunk(255, 260, 1) // 260
 */
export const drunk = (health, full, dt) => Math.min(full, health + full * DRINK_SHARE * dt);

/**
 * Command. One step of the warden: it drinks if it stands in sap (every DRINK_EVERY seconds), then runs the keeper AI.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function wardenAi(a) {
  const {m, dt, mobs} = a, b = m.body, S = m.bst;
  S.drinkT = (S.drinkT ?? 0) - dt;
  if (S.drinkT <= 0) {
    S.drinkT = DRINK_EVERY;
    S.drinking = m.health < m.def.health && standsInSap(mobs.world, b.x, b.y, b.z);
    if (S.drinking) m.health = drunk(m.health, m.def.health, DRINK_EVERY);
  }
  if (S.drinking && ((S.bubbleT = (S.bubbleT ?? 0) - dt) <= 0)) { S.bubbleT = BUBBLE_EVERY; puff(a, ...BUBBLES); }
  return keeperAi(a, HEART_WARDEN, "heartwood_warden");
}

const scaled = v => v.map(n => n * SCALE);

const heartwood_warden = entry("heartwood_warden", {
  def: {name: "Heartwood Warden", note: "A wood giant. It heals in the sap pool: lure it out.", size: [2.0, 3.8], health: 260, speed: HEART_WARDEN.speed,
    hostile: true, danger: 4, cap: 1, weight: 0.1, leash: HEART_WARDEN.leash, blood: [0.85, 0.55, 0.15],
    drops: [["root_fruit", 3, 5, 1], ["heartwood", 4, 8, 1], ["gnome_coin", 16, 30, 1]], snd: {idle: "foe_hiss", hurt: "bst_hurt_big", die: "bst_die_big"}},
  model: () => [
    blk("pelvis", "root", scaled([0.9, 0.45, 0.6]), scaled([0, 1.3, 0]), BARK),
    blk("chest", "pelvis", scaled([1.4, 1.0, 0.8]), scaled([0, 0.7, 0]), BARK_LIGHT),
    blk("heart", "chest", scaled([0.36, 0.5, 0.1]), scaled([0, 0, -0.42]), AMBER, {glow: true}),
    deco("seam", "chest", scaled([0.08, 0.9, 0.84]), scaled([0.45, 0, 0]), AMBER, {glow: true}),
    deco("moss", "chest", scaled([1.46, 0.22, 0.86]), scaled([0, 0.52, 0]), MOSS),
    blk("head", "chest", scaled([0.6, 0.55, 0.55]), scaled([0, 0.8, -0.05]), BARK),
    ...pair("eye", "head", scaled([0.13, 0.09, 0.06]), scaled([0.15, 0.04, -0.29]), AMBER, {glow: true}),
    deco("crownA", "head", scaled([0.9, 0.25, 0.9]), scaled([0, 0.38, 0]), LEAF), deco("crownB", "head", scaled([0.55, 0.3, 0.55]), scaled([0, 0.6, 0.05]), MOSS),
    deco("beard", "head", scaled([0.4, 0.5, 0.1]), scaled([0, -0.45, -0.25]), MOSS),
    limb("armL", "chest", scaled([0.42, 1.5, 0.42]), scaled([-0.95, 0.4, 0]), BARK), limb("armR", "chest", scaled([0.42, 1.5, 0.42]), scaled([0.95, 0.4, 0]), BARK),
    deco("twigsL", "armL", scaled([0.8, 0.25, 0.8]), scaled([0, -1.45, 0]), LEAF), deco("twigsR", "armR", scaled([0.8, 0.25, 0.8]), scaled([0, -1.45, 0]), LEAF),
    limb("legL", "root", scaled([0.5, 1.3, 0.5]), scaled([-0.35, 1.3, 0]), BARK), limb("legR", "root", scaled([0.5, 1.3, 0.5]), scaled([0.35, 1.3, 0]), BARK),
  ],
  ai: wardenAi,
  /** Command. A slow stride; both arms go up in the slam's tell (and the surge's) and drop in the slam;  */
  anim(m, {set}) {
    const s = Math.sin(m.phase * 0.8) * Math.min(0.55, m.speedNow * 0.3), up = m.state === "tell" || m.state === "qtell", down = m.state === "slam" || m.state === "quake";
    set("legL", s); set("legR", -s);
    set("armL", up ? -2.9 : down ? 0.7 : -s * 0.4); set("armR", up ? -2.9 : down ? 0.7 : s * 0.4);
  },
});

export const HEARTWOOD_KINDS = {heartwood_warden};
