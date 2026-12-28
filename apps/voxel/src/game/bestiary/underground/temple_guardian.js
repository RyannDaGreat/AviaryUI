/**
 * The Temple Guardian (Column Hall, deep/biomes/column_hall.js): a statue that walks. Eight of them stand in the nave of the hall as blocks (hall_geom.js statueCell) until the Sun Crown
 * leaves the sarcophagus; then each steps off its plinth (deep/biomes/hall_watch.js) and comes for you. It runs the keeper AI of lairs.js (a slam after a tell, and a shock ring along the floor that
 * you jump) with two things of its own:
 *
 *  - It is slow. A player who keeps moving can lead it where he likes, and out of the hall.
 *  - It is stone, and the light stiffens it. In a shaft of light (the `light_shaft` blocks that fall between the columns) it moves at a quarter of its speed and cannot make its shock ring,
 *    and a puff of dust comes off it. Fight in the light.
 */
import {ID} from "../../blocks.js";
import {blk, deco, pair, limb, entry, puff} from "../kit.js";
import {keeperAi} from "./lairs.js";

/** Its numbers, in the form of lairs.js `KEEPER` (distances in blocks, speeds in blocks a second, times in seconds). */
export const TEMPLE_GUARDIAN = {sight: 18, leash: 60, speed: 1.7, slamReach: 3.4, slamRadius: 4, tell: 1, damage: 8, knock: 9, lungeMin: 0, lungeMax: 0, lungeTell: 1, lungeSpeed: 0, lungeTime: 0, leapUp: 0,
  lungeDamage: 0, quake: {radius: 8, tell: 1.4, damage: 6, every: 8}, rest: 1.8, angry: 0.5, rage: 0.7, adds: ["gloombat", 0]};
/** The same in a shaft of light: a quarter of the speed, and no shock ring. */
export const STIFF = {...TEMPLE_GUARDIAN, speed: TEMPLE_GUARDIAN.speed / 4, quake: null};
/** Seconds between two checks for a shaft of light round its feet; between two puffs of dust while it is stiff; the dust's colour (linear rgb), count, speed, size, life, gravity and lift (enemies/kit.js puff). */
export const LIGHT_EVERY = 0.25, DUST_EVERY = 0.5, DUST = [[0.75, 0.68, 0.5], 3, 0.5, 0.08, 0.8, 0.3, 0.1];
/** Its size on the model's own scale (1 is a man and a half tall). */
const SCALE = 1.45;
const GRANITE = "#4a4650", GRANITE_LIGHT = "#6a6670", GOLD = "#d2a84a", EMBER = "#ff9a3a", LAPIS = "#2a4a9a";

/**
 * Query. Whether the cell at a creature's feet, or the one over it, is a shaft of light.
 *
 * @param {{getBlock: Function}} world @param {number} x @param {number} y @param {number} z - the feet
 * @returns {boolean}
 * @example inLightShaft({getBlock: () => 0}, 0.5, 5, 0.5) // false (with a Light Shaft block in the cell it is true)
 */
export const inLightShaft = (world, x, y, z) => [0, 1].some(dy => world.getBlock(Math.floor(x), Math.floor(y) + dy, Math.floor(z)) === ID.light_shaft);

/**
 * Command. One step: every LIGHT_EVERY seconds it looks for a shaft of light, then it runs the keeper AI with the numbers of a stiff or a free guardian.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function guardianAi(a) {
  const {m, dt, mobs} = a, b = m.body, S = m.bst;
  if ((S.lightT = (S.lightT ?? 0) - dt) <= 0) { S.lightT = LIGHT_EVERY; S.stiff = inLightShaft(mobs.world, b.x, b.y, b.z); }
  if (S.stiff && (S.dustT = (S.dustT ?? 0) - dt) <= 0) { S.dustT = DUST_EVERY; puff(a, ...DUST); }
  return keeperAi(a, S.stiff ? STIFF : TEMPLE_GUARDIAN, "temple_guardian");
}

const scaled = v => v.map(n => n * SCALE);

const temple_guardian = entry("temple_guardian", {
  def: {name: "Temple Guardian", note: "A walking statue. Light slows it and stops its shock: fight there.", size: [2.0, 4.2], health: 140, speed: TEMPLE_GUARDIAN.speed,
    hostile: true, danger: 4, cap: 8, weight: 0.05, leash: TEMPLE_GUARDIAN.leash, blood: [0.55, 0.52, 0.5],
    drops: [["guardian_stone", 2, 4, 1], ["gnome_coin", 6, 14, 1], ["sunstone", 1, 2, 0.4]], snd: {idle: "ug_guardian_grind", hurt: "bst_hurt_big", die: "bst_die_big"}},
  model: () => [
    blk("pelvis", "root", scaled([0.9, 0.4, 0.55]), scaled([0, 1.3, 0]), GRANITE),
    deco("kilt", "pelvis", scaled([1.0, 0.5, 0.65]), scaled([0, -0.4, 0]), GOLD),
    deco("belt", "pelvis", scaled([0.96, 0.1, 0.6]), scaled([0, 0.2, 0]), LAPIS),
    blk("chest", "pelvis", scaled([1.3, 1.0, 0.7]), scaled([0, 0.7, 0]), GRANITE_LIGHT),
    deco("collar", "chest", scaled([1.2, 0.25, 0.76]), scaled([0, 0.52, 0]), GOLD),
    blk("head", "chest", scaled([0.6, 0.6, 0.6]), scaled([0, 0.85, -0.02]), GRANITE_LIGHT),
    ...pair("eye", "head", scaled([0.14, 0.09, 0.06]), scaled([0.15, 0.04, -0.31]), EMBER, {glow: true}),
    deco("crown", "head", scaled([0.7, 0.3, 0.7]), scaled([0, 0.42, 0]), GOLD), deco("tall", "head", scaled([0.3, 0.45, 0.3]), scaled([0, 0.7, 0]), GOLD),
    limb("armL", "chest", scaled([0.4, 1.4, 0.4]), scaled([-0.85, 0.4, 0]), GRANITE), limb("armR", "chest", scaled([0.4, 1.4, 0.4]), scaled([0.85, 0.4, 0]), GRANITE),
    limb("legL", "root", scaled([0.5, 1.3, 0.5]), scaled([-0.3, 1.3, 0]), GRANITE), limb("legR", "root", scaled([0.5, 1.3, 0.5]), scaled([0.3, 1.3, 0]), GRANITE),
  ],
  ai: guardianAi,
  /** Command. A stiff stride; both arms go up in the slam's tell (and the ring's) and drop in the slam; a stiff guardian walks with barely a swing. */
  anim(m, {set}) {
    const s = Math.sin(m.phase * 0.8) * Math.min(0.5, m.speedNow * 0.3), up = m.state === "tell" || m.state === "qtell", down = m.state === "slam" || m.state === "quake";
    set("legL", s); set("legR", -s);
    set("armL", up ? -2.9 : down ? 0.7 : -s * 0.3); set("armR", up ? -2.9 : down ? 0.7 : s * 0.3);
  },
});

export const TEMPLE_KINDS = {temple_guardian};
