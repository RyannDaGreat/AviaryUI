/**
 * The Maze Keeper (Spore Maze, deep/biomes/spore_maze.js): a tall mushroom man that keeps the Old Cap at the middle of the maze and the chest inside it. It runs the keeper AI of lairs.js with two
 * attacks you can read, and one rule of its own:
 *
 *  - Slam: arms up for a second, then a hard blow in a ring round it. Step back out of the ring.
 *  - Spore ball: from 5 to 16 blocks it breathes in (cap swells) and spits a violet ball. A hit slows you and makes your head swim (deep/biomes/spore_watch.js). Stay behind a wall.
 *  - Quake: stamps, and a ring of shock runs along the floor. Jump it.
 *  - At half health it calls three sporelings.
 *  - Caps open when it rests: after an attack its guard is down and it takes half again as much damage.
 *
 * Its leash keeps it inside the court of the maze. The spore ball is `haze_spore` (enemies/looks.js).
 */
import {blk, deco, pair, limb, entry} from "../kit.js";
import {keeperAi} from "./lairs.js";

/** Its numbers, in the form of lairs.js `KEEPER` (distances in blocks, speeds in blocks a second, times in seconds). */
export const MAZE_KEEPER = {sight: 22, leash: 9, speed: 2.3, slamReach: 3.4, slamRadius: 3.8, tell: 1, damage: 6, knock: 7, lungeMin: 0, lungeMax: 0, lungeTell: 1, lungeSpeed: 0, lungeTime: 0, leapUp: 0, lungeDamage: 0,
  quake: {radius: 6.5, tell: 1.3, damage: 4, every: 9}, spit: {min: 5, max: 16, tell: 1, every: 4.5, speed: 14, damage: 2, from: 0.85, look: "haze_spore"}, rest: 1.8, angry: 0.5, rage: 0.65, adds: ["sporeling", 3]};
/** The share of a blow it takes while its guard is down (after an attack). */
export const GUARD_DOWN = 1.5;
const STALK = "#c8b48a", STALK_DARK = "#9c8a66", CAP = "#6e48b0", CAP_RIM = "#8f68d0", GILL = "#e49ad0", EYE = "#ffe08a", MOSS = "#3f8a64", LANTERN = "#ffcf70";

/**
 * Pure function. How much of a blow a keeper takes: more while it rests after an attack.
 *
 * @param {string} state - its state @returns {number} factor on the damage
 * @example guardFactor("rest") // 1.5
 * @example guardFactor("chase") // 1
 */
export const guardFactor = state => state === "rest" ? GUARD_DOWN : 1;

const maze_keeper = entry("maze_keeper", {
  def: {name: "Maze Keeper", note: "A mushroom man. Its spores slow you. Hit it when it rests.", size: [1.4, 2.8], health: 120, speed: MAZE_KEEPER.speed,
    hostile: true, danger: 4, cap: 1, weight: 0.1, leash: MAZE_KEEPER.leash, blood: [0.8, 0.65, 0.9],
    drops: [["gnome_coin", 12, 24, 1], ["lumen_resin", 2, 4, 1], ["moon_spore", 2, 4, 1], ["lamp_cap", 1, 1, 0.5]], snd: {idle: "foe_hiss", hurt: "bst_hurt_big", die: "bst_die_big"}},
  model: () => [
    blk("pelvis", "root", [0.7, 0.4, 0.5], [0, 1.1, 0], STALK_DARK),
    blk("chest", "pelvis", [0.95, 0.9, 0.6], [0, 0.62, 0], STALK),
    deco("moss", "chest", [1.0, 0.18, 0.64], [0, 0.34, 0], MOSS),
    blk("head", "chest", [0.5, 0.42, 0.5], [0, 0.68, 0], STALK),
    ...pair("eye", "head", [0.1, 0.12, 0.05], [0.12, 0.02, -0.26], EYE, {glow: true}),
    blk("cap", "head", [1.5, 0.3, 1.5], [0, 0.34, 0], CAP), deco("capTop", "cap", [1.0, 0.24, 1.0], [0, 0.26, 0], CAP_RIM),
    deco("gills", "cap", [1.4, 0.06, 1.4], [0, -0.17, 0], GILL, {glow: true}),
    limb("armL", "chest", [0.3, 1.2, 0.3], [-0.65, 0.3, 0], STALK), limb("armR", "chest", [0.3, 1.2, 0.3], [0.65, 0.3, 0], STALK),
    deco("lantern", "armR", [0.22, 0.28, 0.22], [0, -1.35, -0.1], LANTERN, {glow: true}),
    limb("legL", "root", [0.34, 1.1, 0.34], [-0.25, 1.1, 0], STALK_DARK), limb("legR", "root", [0.34, 1.1, 0.34], [0.25, 1.1, 0], STALK_DARK),
  ],
  ai: a => keeperAi(a, MAZE_KEEPER, "maze_keeper"),
  /** Query. A keeper resting after an attack takes more of a blow. */
  hurt: (m, amount) => amount * guardFactor(m.state),
  /** Command. A slow stride; both arms up in the tells, down in the blows; the cap swells while it breathes in to spit. */
  anim(m, {set, P}) {
    const s = Math.sin(m.phase * 0.9) * Math.min(0.6, m.speedNow * 0.3), up = m.state === "tell" || m.state === "qtell", down = m.state === "slam" || m.state === "quake";
    set("legL", s); set("legR", -s);
    set("armL", up ? -2.9 : down ? 0.7 : -s * 0.4); set("armR", up ? -2.9 : down ? 0.7 : s * 0.4);
    if (P.cap) P.cap.scale.setScalar(m.state === "stell" ? 1.25 : 1);
  },
});

export const MAZE_KINDS = {maze_keeper};
