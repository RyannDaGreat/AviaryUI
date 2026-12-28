/**
 * The plan and the shaper of a plain: one wide cavern with a roof over a floor that the biome describes with two functions (where the floor lies, how high the roof stands over it).
 * The Moon Meadow does this inline; the Crystal Garden and the Geode Field share this one, so a plain is written once.
 *
 * A column holds its floor and roof as blocks over the lens middle (`plan.floor`, `plan.roof`), and an optional pond surface (`plan.pond`). The roof eases down to the floor over `rimEdge` blocks
 * at the lens rim, so the plain ends in a low rim that closes into the plain caves round it (a plan with `roof <= floor + 1` leaves the province's caves alone).
 */
import {eachSpan} from "./field.js";
import {AREA, FORCE_AIR, FORCE_ROCK, biomeNoise, columnPos, rimEase, spanRoom} from "./kit.js";

/** The plan's value for "no pond here": a surface far under any floor. */
export const NO_POND = -100;
/** Rock kept under the floor (and under a pond) and over the roof, so the province's own caves do not open into the plain. */
export const FLOOR_SEAL = 3, ROOF_SEAL = 3;

/**
 * Query (reads the seeded noise through `spec`). The per-column plan of a plain.
 *
 * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - the biome's code @param {string} owner - the biome id (plans are found by it)
 * @param {{noise: string, rimEdge: number, floor: Function, gap: Function, pond?: Function}} spec
 *   noise: the biome's noise name; rimEdge: blocks over which the roof eases to the floor at the rim;
 *   floor(n, x, z): blocks over the lens middle where the floor lies (an integer); gap(n, x, z): blocks of air over the floor at full ease;
 *   pond(n, x, z, floor, seed): the pond's {floor, top} (blocks over the lens middle) for a column that holds one, or null
 * @returns {{owner: string, n: object, mid: Int16Array, floor: Int8Array, roof: Int8Array, pond: Int8Array}}
 */
export function plainPlan(ctx, D, code, owner, spec) {
  const col = ctx.bio, n = biomeNoise(D.seed, spec.noise);
  const p = {owner, n, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), pond: new Int8Array(AREA).fill(NO_POND)};
  eachSpan(col, code, (k, i) => {
    if (p.mid[k]) return; // two lenses over one column: the first one is the span that spanAt finds
    const [x, z] = columnPos(ctx, k), room = spanRoom(col, i), ease = rimEase(col.rim[i], spec.rimEdge);
    let floor = spec.floor(n, x, z);
    const pond = spec.pond?.(n, x, z, floor, D.seed);
    if (pond) { floor = pond.floor; p.pond[k] = pond.top; }
    const open = Math.round(spec.gap(n, x, z) * ease);
    p.mid[k] = col.mid[i];
    p.floor[k] = Math.max(floor, -room.down + FLOOR_SEAL + 1);
    p.roof[k] = Math.min(spec.floor(n, x, z) + open, room.up - ROOF_SEAL - 1);
  });
  return p;
}

/**
 * Pure function. A new cave value for a cell of a plain: air from the floor to the roof, rock under the floor and over the roof; the province's value where the plan is empty.
 *
 * @param {number} v - the province's value @param {number} y - world height @param {number} midY - col.mid[i] @param {object} plan @param {number} k - column index
 * @returns {number}
 * @example plainShaper(0.5, -100, -90, {mid: Int16Array.of(-90), floor: Int8Array.of(-10), roof: Int8Array.of(20)}, 0) // 2 (air: 10 blocks over the floor)
 * @example plainShaper(0.5, -102, -90, {mid: Int16Array.of(-90), floor: Int8Array.of(-10), roof: Int8Array.of(20)}, 0) // -2 (rock sealing the floor: 12 under the middle is under the floor)
 */
export function plainShaper(v, y, midY, plan, k) {
  if (midY !== plan.mid[k] || plan.roof[k] <= plan.floor[k] + 1) return v;
  const rel = y - midY, floor = plan.floor[k], roof = plan.roof[k];
  if (rel >= floor && rel <= roof) return FORCE_AIR;
  if ((rel < floor && rel >= floor - FLOOR_SEAL) || (rel > roof && rel <= roof + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
  return v;
}

/**
 * Pure function. The pool surface of a column of a plain (blocks over the lens middle), for a biome's `pool: {liquid: "water", top}`.
 *
 * @example plainPond({pond: Int8Array.of(-8)}, 0) // -8
 */
export const plainPond = (plan, k) => plan.pond[k];
