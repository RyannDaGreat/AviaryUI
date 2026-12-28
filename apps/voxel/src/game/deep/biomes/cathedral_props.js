/**
 * What stands inside the Flooded Cathedral (cathedral_geom.js is its shell): one pure function of a cell of the building's frame, `furnishing(u, v, h, roll)`, that gives
 * the key of the block to put into an air (or water) cell, or null. Pews in the nave, chandeliers on chains from the vault, the high altar and its braziers on the dais,
 * the organ in its loft over the west door, the ladders and bells of the tower, lamp posts on the causeway, and in the crypt tombs and bones.
 * No ids here (the keys are block keys): cathedral.js turns them into ids. The windows are the shell's (GLASS cells), not furnishing.
 */
import {AIR, BAY, WEST_WALL, TOWER, VAULT, naveCeiling, floorAt, isPierColumn, pointed} from "./cathedral_geom.js";

/** Pews: the first and last u of the rows, the spacing of the rows, the half widths of the pews (nearest and farthest from the middle line), the chance a pew has fallen apart. */
const PEWS = {from: -33, to: -8, every: 3, near: 2, far: 5, broken: 0.18};
/** Chandeliers: u of the first and the spacing; a ring of lanterns at this distance from the middle line, hung this far under the vault, on chains this long. */
const CHANDELIER = {first: -30, every: 12, ring: 2, drop: 4, chain: 4};
/** The high altar: its u, half width (v), the dais height of its top; the braziers on the dais (u, half spread); the keeper's spawn (u). */
export const ALTAR = {u: 26, half: 1, top: 2, braziers: {u: 22, v: 4}, keeper: 29};
/** The organ: the loft floor (h), u range of the loft, the pipes' u, the keys' u and v range (one key per hue), the ladder cell. */
export const ORGAN = {floor: 10, u: [-36, -32], pipes: -36, keys: {u: -34, v: [-3, 2]}, ladder: {u: -36, v: 6}};
/** The tower: the ladder cell (u, v), the belfry floor top (h), the bells (u list, v list). */
export const BELFRY = {ladder: {u: -39, v: 4}, floor: 32, bells: {u: [-46, -42], v: [-2, 2]}};
/** Lamp posts along the causeway: the spacing, the first u, the half spread (v), the post's height over the quay and the lamp. */
const POSTS = {every: 8, first: -56, v: 2, high: 3, quay: 3};
/** The vault behind the crypt gate: the reliquary chest (u), the candles beside it (u, v) and the braziers at the back (u, v). */
const RELIQUARY = {chest: 35, candles: {u: 34, v: 2}, braziers: {u: 36, v: 2}};
/** Crypt: the h of the floor's first air cell, the niche coffins' a, the chance a niche holds a coffin, the chance of bones on the crypt floor. */
const CRYPT = {floor: -9, coffinA: 6, coffinChance: 0.7, bones: 0.04, candleA: 4, candleChance: 0.6};

/** The organ's keys, one per window hue (the same six hues as the windows: red, amber, green, blue, violet, teal). Pure function: key of key number n. @example organKey(2) // "organ_key_2" */
export const organKey = n => `organ_key_${n}`;

/**
 * Pure function. The key number of the organ at a cell of the keyboard (v from ORGAN.keys.v[0] to [1]), or -1. @example keyAt(-3) // 0 @example keyAt(2) // 5 @example keyAt(3) // -1
 */
export const keyAt = v => v >= ORGAN.keys.v[0] && v <= ORGAN.keys.v[1] ? v - ORGAN.keys.v[0] : -1;

/** Pure function. The top height (h) of the organ pipe stack at a blocks from the middle line, the case rising like a mountain; -1 where there is none. @example organTop(0) // 25 @example organTop(6) // -1 */
export function organTop(a) {
  if (a > 5) return -1;
  return Math.min(naveCeiling(a) - 3, 25 - Math.floor(a * 1.5));
}

/**
 * Pure function. The key of the block (or null) that stands in the cell (u, v, h) of the cathedral, given a roll in [0, 1) for the cell. The cell is air or water of the shell.
 *
 * @param {number} u @param {number} v @param {number} h @param {number} roll - the cell's own roll
 * @returns {string|null}
 * @example furnishing(-24, 3, 0, 0.5) // "bog_planks_slab" (a pew in the nave)
 * @example furnishing(-24, 0, 0, 0.5) // null (the aisle between the pews)
 * @example furnishing(26, 0, 2, 0.5) // "chalk_brick" (the altar)
 * @example furnishing(26, 0, 3, 0.5) // "reliquary_chest"
 */
export function furnishing(u, v, h, roll) {
  const a = Math.abs(v);
  if (u < TOWER.from) return quayPost(u, a, h);
  if (u <= TOWER.to) return towerFurnishing(u, v, a, h);
  if (h < 0) return h >= CRYPT.floor ? crypt(u, v, a, h, roll) : null;
  if (u >= WEST_WALL + 2 && u < PEWS.from) return organLoft(u, v, a, h);
  if (u >= PEWS.from && u <= PEWS.to) {
    const pew = pews(u, a, h, roll); if (pew) return pew;
  }
  return organLoft(u, v, a, h) ?? chandelier(u, v, a, h) ?? altar(u, v, a, h);
}

/** Pure function. A pew: a low bench on the pavement in rows, one in PEWS.broken missing. @example pews(-24, 3, 0, 0.5) // "bog_planks_slab" */
function pews(u, a, h, roll) {
  if (h !== 0 || a < PEWS.near || a > PEWS.far || (u - PEWS.from) % PEWS.every !== 0 || roll < PEWS.broken) return null;
  return "bog_planks_slab";
}

/** Pure function. A chandelier: a chain from the vault down to a lantern in the middle, and a ring of four lanterns, over the nave. */
function chandelier(u, v, a, h) {
  const d = u - CHANDELIER.first;
  if (d < 0 || d % CHANDELIER.every !== 0 || u > 4) return null;
  const top = naveCeiling(0) - 1, hang = top - CHANDELIER.chain, ringAt = hang - 1;
  if (v === 0 && h > hang && h <= top) return "chain";
  if (v === 0 && h === hang) return "lantern_paper_blue";
  if (h === ringAt && (a === CHANDELIER.ring && v !== 0)) return "lantern_paper_warm";
  return null;
}

/** Pure function. The high altar (a block of chalk, the reliquary chest on it, candles at its ends) and the braziers on the dais. */
function altar(u, v, a, h) {
  if (u === ALTAR.u && a <= ALTAR.half) return h === ALTAR.top ? "chalk_brick" : h === ALTAR.top + 1 ? (v === 0 ? "reliquary_chest" : "candle_holder") : null;
  if (u === ALTAR.braziers.u && a === ALTAR.braziers.v && h === ALTAR.top) return "soul_brazier";
  return null;
}

/** Pure function. The organ loft over the nave's west end: its floor and pillars, the pipes against the wall, the keys and the console, the ladder up. */
function organLoft(u, v, a, h) {
  const [u0, u1] = ORGAN.u;
  if (u === ORGAN.ladder.u && v === ORGAN.ladder.v && h >= 0 && h <= ORGAN.floor + 1) return "ladder_e";
  if (u < u0 || u > u1) return null;
  if (h === ORGAN.floor && a <= 6 && !(u === ORGAN.ladder.u && v === ORGAN.ladder.v)) return "polished";
  if (u === u1 && a <= 6 && h === ORGAN.floor + 1) return "chalk_brick_slab"; // the parapet
  if (u === u1 && a === 5 && h >= 0 && h < ORGAN.floor) return "chalk_brick"; // the loft's two pillars
  if (u === ORGAN.pipes && h > ORGAN.floor && h <= organTop(a)) return "organ_pipe";
  if (h === ORGAN.floor + 1 && u === ORGAN.keys.u && keyAt(v) >= 0) return organKey(keyAt(v));
  if (u === ORGAN.keys.u - 1 && h <= ORGAN.floor + 2 && h > ORGAN.floor && v >= ORGAN.keys.v[0] && v <= ORGAN.keys.v[1]) return "bog_planks";
  return null;
}

/** Pure function. The tower's ladder (to the belfry), and the bells on its floor. */
function towerFurnishing(u, v, a, h) {
  if (u === BELFRY.ladder.u && v === BELFRY.ladder.v && h >= 0 && h <= BELFRY.floor) return "ladder_w";
  if (h === BELFRY.floor && BELFRY.bells.u.includes(u) && BELFRY.bells.v.includes(v)) return u === BELFRY.bells.u[0] ? "bell" : "bell_z";
  return null;
}

/** Pure function. A lamp post on the causeway: a pillar of chalk with a blue lantern on it, every POSTS.every blocks, on both sides. */
function quayPost(u, a, h) {
  if (a !== POSTS.v || (u - POSTS.first) % POSTS.every !== 0 || u > POSTS.first) return null;
  const k = h - POSTS.quay;
  return k >= 1 && k <= POSTS.high ? "chalk_brick" : k === POSTS.high + 1 ? "lantern_paper_blue" : null;
}

/** Pure function. The crypt: candles at the piers, a coffin in a niche between piers, bones on the floor of the hall, one skull at the back of a niche. */
function crypt(u, v, a, h, roll) {
  if (h !== CRYPT.floor) return null;
  if (u >= VAULT.room.u[0]) return vault(u, v, a);
  const m = ((u % BAY) + BAY) % BAY;
  if (a === CRYPT.candleA && m === 0 && roll < CRYPT.candleChance) return "candle_holder"; // the only light of the hall, at the foot of every pier
  if (a === CRYPT.coffinA && !isPierColumn(u) && m === 3 && roll < CRYPT.coffinChance) return "coffin";
  if (a === CRYPT.coffinA + 1 && m === 3 && roll > 1 - CRYPT.coffinChance) return "dg_skull";
  return a <= 5 && roll > 1 - CRYPT.bones ? "dg_bones" : null;
}

/** Pure function. The vault: the reliquary chest on its floor, candles beside it and braziers at the back. @example vault(35, 0, 0) // "reliquary_chest" @example vault(33, 0, 0) // null */
function vault(u, v, a) {
  if (u === RELIQUARY.chest && v === 0) return "reliquary_chest";
  if (u === RELIQUARY.candles.u && a === RELIQUARY.candles.v) return "candle_holder";
  return u === RELIQUARY.braziers.u && a === RELIQUARY.braziers.v ? "soul_brazier" : null;
}
