/**
 * Asteroid fields of the belt: clusters of rock in the open belt that a ship can shoot apart for Asteroid Ore (the ore of meteor storms, meteors/blockdefs.js `mt_ore`). The rules,
 * as pure functions of numbers (no three.js, no game); the runtime is combat.js (rocks share its bolts, blasts and salvage canisters) and the look is combatview.js.
 *
 * Fields stand in squares of FIELD.cell blocks like pirate lairs (combatrules.js), by the same rule: clear of every world and of the station's orbit, so calm space round home
 * stays calm. A field holds FIELD.count rocks scattered within FIELD.spread of its middle. A rock that is shot apart is back after FIELD.respawn seconds.
 *
 * Belt space: positions in blocks (as belt.js).
 */
import {hash3, rand01, seedToInt} from "../noise.js";
import {lairClear} from "./combatrules.js";

/**
 * The fields: the square size, the share of squares that hold one, rocks per field (least, most), how far from the middle rocks lie, rock radius (least, most), a rock's hull per
 * block of radius (a bolt does GUNS.damage, so a middle rock takes a few bolts), ore pieces per block of radius, seconds until a broken rock is back, and the distance from a ship
 * under which a field is in play.
 */
export const FIELD = {cell: 50000, share: 0.25, count: [6, 14], spread: 4000, radius: [25, 90], hullPerRadius: 0.8, orePerRadius: 0.04, respawn: 900, active: 40000};

const SALT_FIELD = 31, SALT_POS = 32, SALT_COUNT = 33, SALT_ROCK = 34;

/**
 * Pure function. The asteroid field of one square of the belt, or null.
 *
 * @param {number} i @param {number} j @param {number} k - square indices (belt x, y, z over FIELD.cell)
 * @param {number|string} seed - the world seed (the belt differs per seed)
 * @returns {{id: string, pos: number[], count: number}|null}
 * @example fieldAt(0, 0, 0, "x") // null (the home world is there)
 * @example fieldsAround([0, 200000, 0], "penguin").every(f => f.count >= FIELD.count[0]) // true
 */
export function fieldAt(i, j, k, seed) {
  const s = seedToInt(seed), h = n => rand01(hash3(s + n, i * 131 + k, j, n));
  if (h(SALT_FIELD) >= FIELD.share) return null;
  const pos = [i, j, k].map((c, axis) => (c + 0.2 + 0.6 * h(SALT_POS + axis * 0.1)) * FIELD.cell);
  if (!lairClear(pos)) return null;
  const count = FIELD.count[0] + Math.floor(h(SALT_COUNT) * (FIELD.count[1] - FIELD.count[0] + 1));
  return {id: `a${i},${j},${k}`, pos, count};
}

/**
 * Pure function. The fields in the squares round a belt point (3 x 3 x 3).
 *
 * @param {number[]} pos - belt position
 * @param {number|string} seed
 * @returns {Array<{id: string, pos: number[], count: number}>}
 * @example fieldsAround([0, 200000, 0], "penguin").length >= 0 // true
 */
export function fieldsAround(pos, seed) {
  const [ci, cj, ck] = pos.map(c => Math.floor(c / FIELD.cell)), out = [];
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let k = ck - 1; k <= ck + 1; k++) { const f = fieldAt(i, j, k, seed); if (f) out.push(f); }
  return out;
}

/**
 * Pure function. One rock of a field: where it lies, its radius and its hull. The same field gives the same rock every time.
 *
 * @param {{id: string, pos: number[]}} field
 * @param {number} n - the rock's number in the field (0-based)
 * @param {number|string} seed
 * @returns {{id: string, field: string, pos: number[], radius: number, hull: number, tumble: number[]}}
 * @example rockAt({id: "a1,2,3", pos: [0, 0, 0]}, 0, "x").hull > 0 // true
 * @example rockAt({id: "a1,2,3", pos: [0, 0, 0]}, 0, "x").radius >= FIELD.radius[0] // true
 */
export function rockAt(field, n, seed) {
  const s = seedToInt(seed) ^ seedToInt(field.id), h = salt => rand01(hash3(s, n, salt, SALT_ROCK));
  const radius = FIELD.radius[0] + h(0) * (FIELD.radius[1] - FIELD.radius[0]);
  const pos = field.pos.map((c, axis) => c + (h(1 + axis) * 2 - 1) * FIELD.spread);
  return {id: `${field.id}@${n}`, field: field.id, pos, radius, hull: radius * FIELD.hullPerRadius, tumble: [h(4), h(5), h(6)]};
}

/**
 * Pure function. How many pieces of Asteroid Ore a broken rock leaves: at least one, more for a bigger rock.
 *
 * @param {number} radius - blocks
 * @returns {number}
 * @example oreFor(FIELD.radius[0]) // 2
 * @example oreFor(FIELD.radius[1]) // 5
 */
export const oreFor = radius => Math.max(1, Math.round(radius * FIELD.orePerRadius) + 1);
