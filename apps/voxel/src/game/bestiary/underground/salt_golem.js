/**
 * The Salt Golem (Salt Bed, deep/biomes/salt_bed.js): the last statue of the miners' chapel, cut from the same salt as the saint behind the altar. It runs the keeper AI of lairs.js (a wide slam
 * after a tell, a shock ring along the floor that you jump, and at half health two salt scorpions) with two things of its own:
 *
 *  - It sleeps. It stands by the altar as still as the statues in the niches and does nothing until you come within WAKE blocks, or hit it, or wake the hall by taking the hoard.
 *  - It melts in brine. While it stands in water its body dissolves, BRINE.share of its health a second, and it is slowed to BRINE.slow of its speed: draw it into the brine hall, or pour
 *    a pail of water over it. Out of the water it does not heal: what the water takes stays taken.
 */
import {blk, deco, pair, limb, entry, puff, wet, say, steer, drive} from "../kit.js";
import {keeperAi} from "./lairs.js";

/**
 * Its numbers, in the form of lairs.js `KEEPER` (distances in blocks, speeds in blocks a second, times in seconds): the quake is a ring of salt shards, the adds are salt scorpions.
 */
export const SALT_GOLEM = {sight: 18, leash: 30, speed: 1.5, slamReach: 3.6, slamRadius: 4.4, tell: 1.3, damage: 8, knock: 10, lungeMin: 0, lungeMax: 0, lungeTell: 1, lungeSpeed: 0, lungeTime: 0, leapUp: 0,
  lungeDamage: 0, quake: {radius: 8, tell: 1.5, damage: 6, every: 8}, rest: 2.2, angry: 0.5, rage: 0.65, adds: ["salt_scorpion", 2]};
/** It wakes when you are this near (blocks). */
export const WAKE = 7;
/** Brine: share of its full health it loses each second in water; the share of its speed it keeps; seconds between two checks for water; the heights (share of its body) checked. */
export const BRINE = {share: 0.06, slow: 0.4, every: 0.25, at: [0.2, 0.7]};
/** Dust of its waking and of the melt: colour (linear rgb), count, speed, size, life, gravity and lift (enemies/kit.js puff). */
const WAKE_DUST = [[0.9, 0.86, 0.8], 30, 3.5, 0.14, 1.1, 0.6, 0.8], MELT_DUST = [[0.95, 0.95, 0.95], 4, 0.8, 0.09, 0.7, -0.2, 0.2];
/** Its size on the model's own scale (1 is a man and a half tall). */
const SCALE = 1.3;
const SALT = "#e4d9c8", PLATE = "#d2c4b0", HEAD = "#ece2d2", CRACK = "#8b7e6e", EYE = "#ffb347", CRYSTAL = "#bfe0ea";
/** Numbers while it stands in brine: the same, slower. */
const MELTING = {...SALT_GOLEM, speed: SALT_GOLEM.speed * BRINE.slow};

/**
 * Pure function. Its health after `dt` seconds in brine: it loses BRINE.share of `full` a second, never below 0.
 *
 * @param {number} health @param {number} full @param {number} dt
 * @returns {number}
 * @example melted(180, 180, 1) // 169.2
 * @example melted(2, 180, 1) // 0
 */
export const melted = (health, full, dt) => Math.max(0, health - full * BRINE.share * dt);

/**
 * Query. Whether the body at a point is in water: at one of the heights BRINE.at of its body.
 *
 * @param {{getBlock: Function}} world @param {{x: number, y: number, z: number, h: number}} b - the body
 * @returns {boolean}
 * @example inBrine({getBlock: () => 0}, {x: 0.5, y: 0, z: 0.5, h: 2}) // false
 */
export const inBrine = (world, b) => BRINE.at.some(share => wet(world, b.x, b.y + b.h * share, b.z));

/**
 * Command. One step of the golem: asleep it stands still; awake it melts if it stands in brine, then runs the keeper AI (slower in the brine).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function golemAi(a) {
  const {m, dt, mobs} = a, b = m.body, S = m.bst;
  if (!S.awake) {
    if (a.dist >= WAKE && !(m.provoked > 0) && m.health >= m.def.health) { steer(a, 0, 0, {face: false}); return drive(a, {}); }
    S.awake = true; say(a, "foe_crack"); puff(a, ...WAKE_DUST);
  }
  S.brineT = (S.brineT ?? 0) - dt;
  if (S.brineT <= 0) {
    S.brineT = BRINE.every;
    S.melting = inBrine(mobs.world, b);
    if (S.melting) {
      m.health = melted(m.health, m.def.health, BRINE.every); m.flash = 0.1; puff(a, ...MELT_DUST);
      if (m.health <= 0) { mobs.kill(m); return true; }
    }
  }
  return keeperAi(a, S.melting ? MELTING : SALT_GOLEM, "salt_golem");
}

const scaled = v => v.map(n => n * SCALE);

const salt_golem = entry("salt_golem", {
  def: {name: "Salt Golem", note: "A salt statue that wakes near you. Lure it into water.", size: [1.7, 3.2], health: 180, speed: SALT_GOLEM.speed,
    hostile: true, danger: 4, cap: 1, weight: 0.1, leash: SALT_GOLEM.leash, blood: [0.92, 0.88, 0.8],
    drops: [["rock_salt", 6, 10, 1], ["carved_salt", 2, 4, 1], ["gnome_coin", 16, 30, 1], ["salt_idol", 1, 1, 0.5]], snd: {idle: "foe_hiss", hurt: "bst_hurt_big", die: "bst_die_big"}},
  model: () => [
    blk("pelvis", "root", scaled([0.9, 0.45, 0.6]), scaled([0, 1.3, 0]), PLATE),
    blk("chest", "pelvis", scaled([1.4, 1.0, 0.8]), scaled([0, 0.7, 0]), SALT),
    deco("heart", "chest", scaled([0.3, 0.4, 0.08]), scaled([0, 0.05, -0.42]), EYE, {glow: true}),
    deco("crackA", "chest", scaled([0.08, 0.6, 0.82]), scaled([0.38, 0.1, 0]), CRACK), deco("crackB", "chest", scaled([0.5, 0.07, 0.82]), scaled([-0.3, -0.25, 0]), CRACK),
    ...pair("crystal", "chest", scaled([0.34, 0.5, 0.34]), scaled([0.62, 0.7, 0.05]), CRYSTAL),
    blk("head", "chest", scaled([0.6, 0.55, 0.55]), scaled([0, 0.8, -0.05]), HEAD),
    ...pair("eye", "head", scaled([0.13, 0.09, 0.06]), scaled([0.15, 0.04, -0.29]), EYE, {glow: true}),
    deco("crown", "head", scaled([0.7, 0.2, 0.7]), scaled([0, 0.36, 0]), PLATE), deco("crownA", "head", scaled([0.12, 0.2, 0.12]), scaled([0.25, 0.54, 0.25]), CRYSTAL), deco("crownB", "head", scaled([0.12, 0.26, 0.12]), scaled([-0.25, 0.57, -0.1]), CRYSTAL),
    limb("armL", "chest", scaled([0.42, 1.5, 0.42]), scaled([-0.95, 0.4, 0]), SALT), limb("armR", "chest", scaled([0.42, 1.5, 0.42]), scaled([0.95, 0.4, 0]), SALT),
    deco("fistL", "armL", scaled([0.6, 0.5, 0.6]), scaled([0, -1.5, 0]), PLATE), deco("fistR", "armR", scaled([0.6, 0.5, 0.6]), scaled([0, -1.5, 0]), PLATE),
    limb("legL", "root", scaled([0.5, 1.3, 0.5]), scaled([-0.35, 1.3, 0]), PLATE), limb("legR", "root", scaled([0.5, 1.3, 0.5]), scaled([0.35, 1.3, 0]), PLATE),
  ],
  ai: golemAi,
  /** Command. Asleep it stands rigid. Awake: a slow stride; both arms go up in the slam's tell (and the quake's) and drop in the slam. */
  anim(m, {set}) {
    if (!m.bst.awake) { set("legL", 0); set("legR", 0); set("armL", 0); set("armR", 0); return; }
    const s = Math.sin(m.phase * 0.8) * Math.min(0.55, m.speedNow * 0.3), up = m.state === "tell" || m.state === "qtell", down = m.state === "slam" || m.state === "quake";
    set("legL", s); set("legR", -s);
    set("armL", up ? -2.9 : down ? 0.7 : -s * 0.4); set("armR", up ? -2.9 : down ? 0.7 : s * 0.4);
  },
});

export const SALT_GOLEM_KINDS = {salt_golem};
