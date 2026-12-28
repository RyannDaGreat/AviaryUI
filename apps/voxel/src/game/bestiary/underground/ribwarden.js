/**
 * The Rib Warden (Rib Halls, deep/biomes/rib_halls.js): a tall figure of bone and sinew that stands on the dais beside the heart of the Great Beast and keeps it. It runs the keeper AI of lairs.js
 * (a slam after a tell, a shock ring along the floor that you jump, and at half health two helpers) with one rule of its own:
 *
 *  - Beatbound. Its strength is the beat of the heart (rib_geom.js `exposed`). In the moments after a thump it is open: it takes double damage. The rest of the beat its ribs close and a blow
 *    does half. The heart thumps red motes and a boom you can hear (deep/biomes/heartbeat.js), so wait for it, hit, step back.
 */
import {blk, deco, pair, limb, entry} from "../kit.js";
import {keeperAi} from "./lairs.js";
import {exposed} from "../../deep/biomes/rib_geom.js";

/** Its numbers, in the form of lairs.js `KEEPER` (distances in blocks, speeds in blocks a second, times in seconds). The quake is a ring of shock on the dais. */
export const WARDEN = {sight: 16, leash: 9, speed: 2.4, slamReach: 3.2, slamRadius: 3.8, tell: 0.9, damage: 7, knock: 8, lungeMin: 0, lungeMax: 0, lungeTell: 1, lungeSpeed: 0, lungeTime: 0, leapUp: 0, lungeDamage: 0,
  quake: {radius: 7, tell: 1.2, damage: 5, every: 8}, rest: 1.6, angry: 0.5, rage: 0.65, adds: ["cave_crawler", 2]};
/** The factor on a blow while the heart is open and while it is closed. */
export const BEAT_FACTOR = {open: 2, closed: 0.5};
const BONE = "#e3dccb", BONE_DARK = "#a89c86", SINEW = "#a0646c", HEART = "#ff3a2a";

/**
 * Pure function. How much of a blow the warden takes at a time on the wall clock: double just after a thump, half the rest of the beat.
 *
 * @param {number} now - seconds on the wall clock @returns {number}
 * @example beatFactor(2.6 * 4 + 0.1) // 2
 * @example beatFactor(2.6 * 4 + 2) // 0.5
 */
export const beatFactor = now => exposed(now) ? BEAT_FACTOR.open : BEAT_FACTOR.closed;

const rib_warden = entry("rib_warden", {
  def: {name: "Rib Warden", note: "Guards the heart. Only hurt just after a thump: hit, step back.",
    size: [1.3, 2.9], health: 150, speed: WARDEN.speed, hostile: true, danger: 4, cap: 1, weight: 0.1, leash: WARDEN.leash, blood: [0.6, 0.12, 0.14],
    drops: [["warden_rib", 3, 5, 1], ["gnome_coin", 14, 28, 1], ["bone", 4, 8, 1]], snd: {idle: "foe_hiss", hurt: "bst_hurt_big", die: "bst_die_big"}},
  model: () => [
    blk("pelvis", "root", [0.9, 0.4, 0.55], [0, 1.25, 0], BONE_DARK),
    blk("chest", "pelvis", [1.2, 1, 0.7], [0, 0.72, 0], BONE),
    deco("heart", "chest", [0.46, 0.46, 0.08], [0, 0, -0.37], HEART, {glow: true}),
    deco("ribA", "chest", [1.26, 0.12, 0.74], [0, 0.28, 0], BONE_DARK), deco("ribB", "chest", [1.26, 0.12, 0.74], [0, -0.28, 0], BONE_DARK),
    blk("head", "chest", [0.62, 0.6, 0.6], [0, 0.86, -0.02], BONE),
    ...pair("eye", "head", [0.13, 0.1, 0.06], [0.15, 0.04, -0.31], HEART, {glow: true}),
    deco("jaw", "head", [0.5, 0.14, 0.5], [0, -0.3, -0.02], BONE_DARK),
    limb("armL", "chest", [0.34, 1.5, 0.34], [-0.82, 0.38, 0], BONE), limb("armR", "chest", [0.34, 1.5, 0.34], [0.82, 0.38, 0], BONE),
    deco("sinewL", "armL", [0.38, 0.5, 0.38], [0, -0.3, 0], SINEW), deco("sinewR", "armR", [0.38, 0.5, 0.38], [0, -0.3, 0], SINEW),
    limb("legL", "root", [0.4, 1.25, 0.4], [-0.3, 1.25, 0], BONE_DARK), limb("legR", "root", [0.4, 1.25, 0.4], [0.3, 1.25, 0], BONE_DARK),
  ],
  ai: a => keeperAi(a, WARDEN, "rib_warden"),
  /** Query. The warden takes double damage just after the heart thumps and half the rest of the beat. */
  hurt: (m, amount) => amount * beatFactor(Date.now() / 1000),
  /** Command. A heavy stride; both arms up in the tell, down in the slam. */
  anim(m, {set}) {
    const s = Math.sin(m.phase * 0.9) * Math.min(0.6, m.speedNow * 0.3), up = m.state === "tell" || m.state === "qtell", down = m.state === "slam" || m.state === "quake";
    set("legL", s); set("legR", -s);
    set("armL", up ? -2.9 : down ? 0.7 : -s * 0.4); set("armR", up ? -2.9 : down ? 0.7 : s * 0.4);
  },
});

export const RIBWARDEN_KINDS = {rib_warden};
