/**
 * The Stone Guardian (Still Cenote, deep/biomes/still_cenote.js): a stone warrior in a feather crown that stands on the temple platform at the bottom of the sinkhole and keeps the sun altar's chest.
 * It runs the keeper AI of lairs.js (a slam after a tell, a shock ring along the floor that you jump, and at half health two helpers) with one rule of its own:
 *
 *  - Sunstruck. The column of sunlight that falls on the altar turns it to stone. While it stands in the beam it freezes for `SUN.freeze` seconds and takes double damage (hit it then),
 *    then it shakes loose and the beam cannot catch it again for `SUN.cooldown` seconds. Fight it so that it has to cross the beam to reach you.
 *
 * The platform is small and the water round it deep: its leash is short, so it never follows you into the pool.
 */
import {ID} from "../../blocks.js";
import {blk, deco, pair, limb, entry, go, say, steer, drive, puff} from "../kit.js";
import {keeperAi} from "./lairs.js";

/** Its numbers, in the form of lairs.js `KEEPER` (distances in blocks, speeds in blocks a second, times in seconds). The quake is a ring of shock on the platform's floor. */
export const GUARDIAN = {sight: 14, leash: 7, speed: 2.2, slamReach: 3, slamRadius: 3.6, tell: 1, damage: 7, knock: 8, lungeMin: 0, lungeMax: 0, lungeTell: 1, lungeSpeed: 0, lungeTime: 0, leapUp: 0, lungeDamage: 0,
  quake: {radius: 6, tell: 1.2, damage: 5, every: 8}, rest: 1.8, angry: 0.5, rage: 0.65, adds: ["cave_crawler", 2]};
/** The beam: seconds it freezes the guardian, seconds before it can catch it again, the factor on damage taken while frozen. */
export const SUN = {freeze: 4, cooldown: 8, damageFactor: 2};
/** Dust colour (linear rgb), count, speed, size, life, gravity and lift of the puff when the beam catches it (enemies/kit.js puff). */
const DUST = [[0.9, 0.8, 0.5], 16, 1.2, 0.12, 0.8, 0.2, 0.5];
const STONE = "#9a9482", STONE_DARK = "#6e6a5c", JADE = "#3fd6a0", GOLD = "#e0b040", FEATHER = "#2f8f6a";

/**
 * Pure function. How much of a blow a guardian takes: double while it is frozen in the beam.
 *
 * @param {string} state - its state @returns {number}
 * @example sunFactor("stone") // 2
 * @example sunFactor("rest") // 1
 */
export const sunFactor = state => state === "stone" ? SUN.damageFactor : 1;

/**
 * Query. Whether a cell of the sunbeam (a Light Shaft) lies at a body's middle or at its feet.
 *
 * @param {{getBlock: Function}} world @param {{x: number, y: number, z: number, h: number}} body
 * @returns {boolean}
 * @example inBeam({getBlock: () => 0}, {x: 0.5, y: 3, z: 0.5, h: 2}) // false
 */
export const inBeam = (world, b) => [b.y + 0.1, b.y + b.h / 2].some(y => world.getBlock(Math.floor(b.x), Math.floor(y), Math.floor(b.z)) === ID.light_shaft);

/**
 * Command. One step of the guardian: the beam freezes it (state "stone", for SUN.freeze seconds, then a rest), else the keeper AI.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function guardianAi(a) {
  const {m, dt, mobs} = a, b = m.body, S = m.bst;
  S.sunWait = Math.max(0, (S.sunWait ?? 0) - dt);
  if (m.state === "stone") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) { go(m, "rest", 1); S.sunWait = SUN.cooldown; }
    return drive(a, {});
  }
  if (S.sunWait <= 0 && inBeam(mobs.world, b)) { go(m, "stone", SUN.freeze); say(a, "foe_crack"); puff(a, ...DUST); return drive(a, {}); }
  return keeperAi(a, GUARDIAN, "stone_guardian");
}

const stone_guardian = entry("stone_guardian", {
  def: {name: "Stone Guardian", note: "Guards the sun altar. Light freezes it: lure it in, then hit.", size: [1.3, 2.7], health: 130, speed: GUARDIAN.speed,
    hostile: true, danger: 4, cap: 1, weight: 0.1, leash: GUARDIAN.leash, blood: [0.75, 0.72, 0.6],
    drops: [["gnome_coin", 14, 28, 1], ["tide_pearl", 2, 4, 1], ["sunstone", 2, 3, 0.8]], snd: {idle: "foe_hiss", hurt: "bst_hurt_big", die: "bst_die_big"}},
  model: () => [
    blk("pelvis", "root", [0.9, 0.4, 0.55], [0, 1.2, 0], STONE_DARK),
    blk("chest", "pelvis", [1.25, 0.95, 0.7], [0, 0.7, 0], STONE),
    deco("collar", "chest", [1.3, 0.16, 0.74], [0, 0.45, 0], GOLD),
    deco("glyph", "chest", [0.5, 0.5, 0.06], [0, 0, -0.37], JADE, {glow: true}),
    blk("head", "chest", [0.6, 0.55, 0.56], [0, 0.82, -0.02], STONE),
    ...pair("eye", "head", [0.13, 0.09, 0.06], [0.15, 0.04, -0.29], JADE, {glow: true}),
    deco("crestA", "head", [0.18, 0.5, 0.7], [0, 0.5, 0.05], FEATHER), deco("crestB", "head", [0.5, 0.18, 0.5], [0, 0.32, 0], GOLD),
    limb("armL", "chest", [0.4, 1.4, 0.4], [-0.85, 0.35, 0], STONE), limb("armR", "chest", [0.4, 1.4, 0.4], [0.85, 0.35, 0], STONE),
    deco("cuffL", "armL", [0.46, 0.14, 0.46], [0, -1.1, 0], GOLD), deco("cuffR", "armR", [0.46, 0.14, 0.46], [0, -1.1, 0], GOLD),
    limb("legL", "root", [0.45, 1.2, 0.45], [-0.3, 1.2, 0], STONE_DARK), limb("legR", "root", [0.45, 1.2, 0.45], [0.3, 1.2, 0], STONE_DARK),
  ],
  ai: guardianAi,
  /** Query. A frozen guardian takes double damage. */
  hurt: (m, amount) => amount * sunFactor(m.state),
  /** Command. A heavy stride; both arms up in the tell, down in the slam; frozen, it holds the pose of its last step. */
  anim(m, {set}) {
    if (m.state === "stone") return;
    const s = Math.sin(m.phase * 0.9) * Math.min(0.6, m.speedNow * 0.3), up = m.state === "tell" || m.state === "qtell", down = m.state === "slam" || m.state === "quake";
    set("legL", s); set("legR", -s);
    set("armL", up ? -2.9 : down ? 0.7 : -s * 0.4); set("armR", up ? -2.9 : down ? 0.7 : s * 0.4);
  },
});

export const GUARDIAN_KINDS = {stone_guardian};
