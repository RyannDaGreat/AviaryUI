/**
 * The layout of the Dripstone Grove show cave (dripstone_hall.js), as pure geometry. Every function is a function of LENS COORDINATES, so the cave stands at the
 * same place in every lens and every slab draws the same cells:
 *   u = blocks east of the lens middle, v = blocks south of it (the lens is warped, so both come from biomes/field.js `ox`, `oz`),
 *   yr = blocks above the lens middle height; "floor" is the height of the first air cell over the ground.
 *
 * You arrive at the lens middle, on the south beach of a clear lake, and look north. Across the lake a stair of rimstone pools comes down from a shelf, under a fluted
 * flowstone fall that pours from the roof. On both sides stand giant stalagmites, stalactites and columns, and flowstone curtains hang from the roof. In the south-east
 * a narrow passage leads to a small round chamber with pools set in its floor, a pearl in each, and a stalactite dripping into every one.
 *
 *            north (-v)
 *     curtain      [ flowstone fall ]       curtain
 *                  [ shelf ]
 *                  [ rimstone pools, 8 steps ]
 *       giants     ~~~~~~ lake ~~~~~~         giants
 *                  (you stand here)      passage ---> [ pearl chamber ]
 *            south (+v)
 */
import {lerp, smoothstep, hash3, rand01} from "../../noise.js";

/** The hall (the carved part of the lens): an ellipse centred (u, v) with radii (ru, rv). A lens is at least 100 blocks across, so the far north end stays inside it. */
export const HALL = {u: 0, v: -26, ru: 50, rv: 52};
/** The lake: centre, radii and the depth of its bowl (blocks under the surface at the middle). The surface is the lens middle (yr 0). */
export const LAKE = {u: -4, v: -24, ru: 26, rv: 17, depth: 9};
/** The hall floor, and how far a slow noise rolls it either way. */
export const BASE = 3, BASE_ROLL = 1.5;
/** The beach rises from the lake edge: a bowl where the lake distance is under SHORE_FROM, flat floor above SHORE_TO, a smooth rise between; the water line stands at the floor height WATER_LINE. */
const SHORE_FROM = 0.9, SHORE_TO = 1.35, WATER_LINE = 1;
/** Lake distance under which the lake's water level applies to a column (a little past the water line, so a shore cell that sinks under the surface is wet). */
const LAKE_WET = 1.15;
/** A plan's `water` value for a column with no pool: far below any cave cell. */
export const NO_WATER = -400;

/**
 * The stair of rimstone pools (gours), running south from a shelf toward the lake: centre u and half width of the stair, the v where the first pool starts, the length of a
 * terrace and how much of it is the dam, the number of terraces, the water level of the first pool (each next pool is one lower), how far the dams bow downstream, how fast
 * the flanks fall away from the stair (blocks of height per block sideways, in dam units), how far noise bends the dams, and the floor height of the shelf.
 */
export const CASCADE = {u: 2, half: 13, v0: -70, step: 4, dam: 1, count: 8, water: 8, bow: 1.8, flank: 0.9, wobble: 1.5, shelf: 11};

/** The flowstone fall: centre u, half width, lowest and highest cell (yr), thickness of its face in front of the north wall, how far its foot flares, and the fluting strands (amplitude, wave number, phase). */
export const FALL = {u: 2, half: 14, bottom: CASCADE.shelf - 2, top: 70, thick: 4, back: 8, flare: 6, flareHalf: 3, strands: [[1.1, 1.3, 0], [0.6, 3.1, 1]]};

/** The roof: its height over the lens middle, its slow wobble, how much lower it sits at the hall edge (between hall distance SOFT_FROM and SOFT_TO), and the least room over any floor. */
export const ROOF = {top: 48, roll: 4, edge: 16, softFrom: 0.6, softTo: 1.05, minRoom: 12};

/** Curtains of flowstone hanging from the roof: end points, how far the line bends sideways and how fast (per block), the longest hem; `thick` is how far from the line a cell is still curtain. */
export const CURTAINS = [
  {a: [-40, -46], b: [-24, -64], bend: 2.2, wave: 0.5, hem: 14, phase: 0},
  {a: [34, -54], b: [44, -34], bend: 2, wave: 0.6, hem: 15, phase: 1.3},
  {a: [-44, -12], b: [-40, 10], bend: 2.4, wave: 0.45, hem: 13, phase: 2.1},
];
export const CURTAIN_THICK = 1.3;
/** A curtain's hem swings between this share and all of its longest hem; shorter than CURTAIN_LEAST blocks it is no curtain. */
const HEM_LOW = 0.4, HEM_WAVE = 0.3, CURTAIN_LEAST = 3;

/**
 * The giants: a grid of cells GIANT.cell wide; GIANT.chance of them hold one, at a spot jittered by GIANT.jitter of the cell. Kinds (cumulative shares of a roll): column, stalagmite,
 * else stalactite. Radii and lengths are [least, most] blocks. A column joins floor and roof and is `waist` of its radius thick in the middle; a stalagmite or stalactite is a cone
 * whose width follows (1 - distance / radius) ** taper.
 */
export const GIANT = {cell: 22, chance: 0.62, jitter: 0.7, kinds: [0.4, 0.75], column: {radius: [4.5, 7.5], waist: 0.5}, spire: {radius: [3.5, 8], length: [10, 26]}, drip: {radius: [3, 6.5], length: [9, 24]}, taper: 0.85};
/** Giants keep out of these: the hall edge (hall distance), the lake (lake distance), the stair (blocks past its half width and ends), the standing spot, the passage and the chamber (blocks). */
const GIANT_KEEP = {hall: 0.82, lake: 1.5, stair: 9, spot: 9, annex: 12, shaft: 8};
/** The standing spot of the Places entry (lens coordinates), and the point it faces. */
export const SPOT = {u: 0, v: 0}, LOOK = {u: 2, v: -60};

/** The pearl chamber (centre, radius, the height of its dome over the floor) and the passage to it (end points, radius, the height of its roof over the floor). Floors are BASE. */
export const CHAMBER = {u: 44, v: 36, r: 12, room: 12};
export const PASSAGE = {a: [26, 8], b: [40, 28], r: 2.6, room: 6};
/** Annex cells need at least this much room (blocks) between floor and roof to count as air. */
const ANNEX_LEAST = 4;
/** The pearl pools: a grid of cells NEST.cell wide, NEST.chance of them with a pool of radius NEST.radius [least, most] at a spot jittered by NEST.jitter; its rim is the pool radius times NEST.rim. Pools stay NEST.edge blocks inside the chamber's radius. */
export const NEST = {cell: 6, chance: 0.75, jitter: 0.5, radius: [1.6, 2.3], rim: 1.5, edge: 3};

/** Zone bits of a column in the plan: what the column is part of. */
export const ZONE = {lake: 1, cascade: 2, annex: 4, nest: 8, nestCentre: 16, giant: 32, fall: 64, shaft: 128};

/** Beams of daylight from holes in the roof (light_shaft blocks from the floor or water up to the roof): centre and radius (blocks). Two fall on the lake, one on the stair, one on the east giants. */
export const SHAFTS = [{u: -12, v: -26, r: 0.8}, {u: 8, v: -20, r: 0.8}, {u: 4, v: -56, r: 0.8}, {u: 26, v: -26, r: 0.8}];

/**
 * Pure function. How far a point is from the middle of the hall in hall radii (1 is the hall's edge).
 *
 * @param {number} u @param {number} v
 * @returns {number}
 * @example hallDistance(HALL.u, HALL.v) // 0
 * @example hallDistance(HALL.u + HALL.ru, HALL.v) // 1
 */
export const hallDistance = (u, v) => Math.hypot((u - HALL.u) / HALL.ru, (v - HALL.v) / HALL.rv);

/**
 * Pure function. How far a point is from the middle of the lake in lake radii (1 is the water line).
 *
 * @param {number} u @param {number} v
 * @returns {number}
 * @example lakeDistance(LAKE.u, LAKE.v) // 0
 * @example lakeDistance(LAKE.u + LAKE.ru, LAKE.v) // 1
 */
export const lakeDistance = (u, v) => Math.hypot((u - LAKE.u) / LAKE.ru, (v - LAKE.v) / LAKE.rv);

/**
 * Pure function. Where a column lies on the stair of pools: `t` is its sideways place in half widths from the middle of the stair, `i` the terrace (negative on the shelf above the
 * first pool), `dam` whether it is on the dam at the downhill end of its terrace. The dams bow downstream in the middle, as real ones do.
 *
 * @param {number} u @param {number} v @param {number} wob - a slow noise in [-1, 1] that bends the dams
 * @returns {{t: number, i: number, dam: boolean}}
 * @example terrace(CASCADE.u, CASCADE.v0 + 1, 0) // {t: 0, i: -1, dam: false} (the bow puts the first dam further down in the middle)
 * @example terrace(CASCADE.u, CASCADE.v0 + 8.5, 0).i // 1
 * @example terrace(CASCADE.u + CASCADE.half * 2, CASCADE.v0 + 8.5, 0).i // 2 (at the side the dams are not bowed)
 */
export function terrace(u, v, wob) {
  const t = (u - CASCADE.u) / CASCADE.half, s = v - CASCADE.v0 + wob * CASCADE.wobble - CASCADE.bow * (1 - Math.min(1, t * t));
  const i = Math.floor(s / CASCADE.step), frac = s / CASCADE.step - i;
  return {t, i, dam: i >= 0 && frac >= 1 - CASCADE.dam / CASCADE.step};
}

/**
 * Pure function. The ground of the stair of pools at a column, or null off it: the floor height and the water level (the top water cell, NO_WATER when the column holds none).
 * A pool is two cells of water deep and its surface is level with the top of the dam that holds it; each pool lies one block lower than the one above it. Beside the stair the
 * ground falls away from the dam height.
 *
 * @param {number} u @param {number} v @param {number} wob
 * @returns {{floor: number, water: number, flank: boolean}|null}
 * @example cascadeGround(CASCADE.u, CASCADE.v0 - 4, 0) // {floor: 11, water: -400, flank: false} (the shelf)
 * @example cascadeGround(CASCADE.u, CASCADE.v0 + 4, 0).water // 8 (the first pool)
 * @example cascadeGround(CASCADE.u, CASCADE.v0 + 4, 0).floor // 7 (two cells of water, one under the surface cell)
 * @example cascadeGround(CASCADE.u, CASCADE.v0 + CASCADE.count * CASCADE.step + 10, 0) // null (past the last pool)
 */
export function cascadeGround(u, v, wob) {
  const {t, i, dam} = terrace(u, v, wob);
  if (i >= CASCADE.count) return null;
  const at = Math.abs(t), top = i < 0 ? CASCADE.shelf : CASCADE.water - i + 1; // the floor height of the dam (or shelf) of this terrace
  if (at > 1) return {floor: top - Math.ceil((at - 1) * CASCADE.half * CASCADE.flank), water: NO_WATER, flank: true};
  if (i < 0 || dam) return {floor: top, water: NO_WATER, flank: false};
  return {floor: top - 2, water: CASCADE.water - i, flank: false};
}

/**
 * Pure function. The ground at a column of the hall: the height of the first air cell over it, the level of the water standing in it (NO_WATER for none) and its zone bits.
 * The rolling floor, the stair of pools, then the lake's bowl and beach.
 *
 * @param {number} u @param {number} v @param {number} roll - a slow noise in [-1, 1] @param {number} wob - another, for the dams
 * @returns {{floor: number, water: number, zone: number}}
 * @example groundAt(SPOT.u, SPOT.v, 0, 0).floor // 3 (the beach where you arrive)
 * @example groundAt(LAKE.u, LAKE.v, 0, 0) // {floor: -9, water: 0, zone: 1} (the deepest part of the lake bed)
 * @example groundAt(CASCADE.u, CASCADE.v0 + 4, 0, 0).water // 8
 */
export function groundAt(u, v, roll, wob) {
  let floor = BASE + BASE_ROLL * roll, water = NO_WATER, zone = 0;
  const c = cascadeGround(u, v, wob);
  if (c && (!c.flank || c.floor > floor)) {
    floor = c.water === NO_WATER ? Math.max(floor, c.floor) : c.floor; // a pool may lie lower than the hall floor; a dam, the shelf and a flank only raise it
    water = c.water; zone |= ZONE.cascade;
  }
  const L = lakeDistance(u, v);
  if (L < SHORE_TO) {
    const bowl = WATER_LINE - (LAKE.depth + WATER_LINE) * (1 - Math.min(1, L) ** 2);
    floor = lerp(bowl, floor, smoothstep(SHORE_FROM, SHORE_TO, L));
    if (L < LAKE_WET) { water = Math.max(water, 0); zone |= ZONE.lake; }
  }
  return {floor: Math.round(floor), water, zone};
}

/**
 * Pure function. The height of the roof over the lens middle at a column of the hall: a dome that sinks toward the hall edge, never closer than minRoom over the floor.
 *
 * @param {number} u @param {number} v @param {number} floor @param {number} roll - a slow noise in [-1, 1]
 * @returns {number}
 * @example roofAt(HALL.u, HALL.v, 3, 0) // 48
 * @example roofAt(HALL.u, HALL.v, 40, 0) // 52 (a high floor keeps its room)
 */
export const roofAt = (u, v, floor, roll) => Math.max(ROOF.top + ROOF.roll * roll - ROOF.edge * smoothstep(ROOF.softFrom, ROOF.softTo, hallDistance(u, v)), floor + ROOF.minRoom);

/** Pure function. The v of the hall's north wall at a given u (where the hall ellipse ends). @example wallV(HALL.u) // -78 */
export const wallV = u => HALL.v - HALL.rv * Math.sqrt(Math.max(0, 1 - ((u - HALL.u) / HALL.ru) ** 2));

/**
 * Pure function. Whether a cell is in the flowstone fall: a fluted sheet in front of the north wall, from the shelf up to the roof, that flares out at its foot.
 *
 * @param {number} u @param {number} v @param {number} yr
 * @returns {boolean}
 * @example inFall(FALL.u, wallV(FALL.u) + 1, 20) // true
 * @example inFall(FALL.u + 40, wallV(FALL.u + 40) + 1, 20) // false (far to the side)
 * @example inFall(FALL.u, wallV(FALL.u) + 12, 20) // false (a long way out from the wall)
 */
export function inFall(u, v, yr) {
  if (yr < FALL.bottom || yr > FALL.top) return false;
  const flare = Math.max(0, (FALL.top - yr) / (FALL.top - FALL.bottom)) ** 2, du = u - FALL.u;
  if (Math.abs(du) > FALL.half + FALL.flareHalf * flare) return false;
  const strand = FALL.strands.reduce((s, [amp, k, phase]) => s + amp * Math.sin(du * k + phase), 0), dv = v - wallV(u);
  return dv >= -FALL.back && dv <= FALL.thick + FALL.flare * flare + strand;
}

/**
 * Pure function. The length (blocks under the roof) of the flowstone curtain at a column, 0 where there is none: a wavy wall one or two blocks thick that hangs from the roof
 * along a bent line, with a scalloped hem that tapers at both ends.
 *
 * @param {number} u @param {number} v
 * @returns {number}
 * @example curtainHem(-32, -55) > 3 // true (on the first curtain)
 * @example curtainHem(0, 0) // 0
 */
export function curtainHem(u, v) {
  let best = 0;
  for (const c of CURTAINS) {
    const [au, av] = c.a, du = c.b[0] - au, dv = c.b[1] - av, len = Math.hypot(du, dv);
    const t = Math.max(0, Math.min(1, ((u - au) * du + (v - av) * dv) / (len * len))), side = c.bend * Math.sin(t * len * c.wave + c.phase);
    const cu = au + du * t - (dv / len) * side, cv = av + dv * t + (du / len) * side;
    if (Math.hypot(u - cu, v - cv) > CURTAIN_THICK) continue;
    const taper = Math.sqrt(Math.sin(Math.PI * t)), scallop = HEM_LOW + (1 - HEM_LOW) * Math.abs(Math.sin(t * len * HEM_WAVE + c.phase));
    const hem = Math.round(c.hem * taper * scallop);
    if (hem >= CURTAIN_LEAST) best = Math.max(best, hem);
  }
  return best;
}

/**
 * Pure function. The annex (the passage and the pearl chamber) at a column, or null: its floor is BASE, `room` the height of its roof over the floor, `chamber` the distance
 * from the chamber's middle in its radii. The chamber is a dome (round in plan, lower toward its wall), the passage a round tube; a cell needs ANNEX_LEAST blocks of room to count.
 *
 * @param {number} u @param {number} v
 * @returns {{room: number, chamber: number}|null}
 * @example annexAt(CHAMBER.u, CHAMBER.v) // {room: 12, chamber: 0}
 * @example annexAt(0, 0) // null
 * @example annexAt(CHAMBER.u + CHAMBER.r + 3, CHAMBER.v) // null
 */
export function annexAt(u, v) {
  const d = Math.hypot(u - CHAMBER.u, v - CHAMBER.v) / CHAMBER.r;
  const dome = d < 1 ? CHAMBER.room * Math.sqrt(1 - d * d) : 0;
  const [au, av] = PASSAGE.a, du = PASSAGE.b[0] - au, dv = PASSAGE.b[1] - av, len2 = du * du + dv * dv;
  const t = Math.max(0, Math.min(1, ((u - au) * du + (v - av) * dv) / len2)), side = Math.hypot(u - (au + du * t), v - (av + dv * t)) / PASSAGE.r;
  const tube = side < 1 ? PASSAGE.room * Math.sqrt(1 - side * side) : 0, room = Math.round(Math.max(dome, tube));
  return room >= ANNEX_LEAST ? {room, chamber: d} : null;
}

/**
 * Pure function. The pearl pool at a column of the chamber, or null: `pool` is true inside the pool, false on its rim, `centre` true at the very middle (where the stalactite
 * hangs over it). Pools sit on a jittered grid, NEST.edge blocks inside the chamber's wall.
 *
 * @param {number} u @param {number} v @param {(ix: number, iz: number, slot: number) => number} roll - a hash roll in [0, 1) of a grid cell and a slot
 * @returns {{pool: boolean, centre: boolean, id: number}|null}
 * @example nestAt(0, 0, () => 0.5) // null (far from the chamber)
 * @example nestAt(45, 39, (ix, iz, slot) => slot === 0 ? 0 : 0.5).pool // true (a pool at the middle of its grid cell)
 * @example nestAt(45, 39, (ix, iz, slot) => slot === 0 ? 0 : 0.5).centre // true
 */
export function nestAt(u, v, roll) {
  if (Math.hypot(u - CHAMBER.u, v - CHAMBER.v) > CHAMBER.r - NEST.edge) return null;
  const ix = Math.floor(u / NEST.cell), iz = Math.floor(v / NEST.cell);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const cx = ix + dx, cz = iz + dz;
    if (roll(cx, cz, 0) >= NEST.chance) continue;
    const pu = (cx + 0.5 + (roll(cx, cz, 1) - 0.5) * NEST.jitter) * NEST.cell, pv = (cz + 0.5 + (roll(cx, cz, 2) - 0.5) * NEST.jitter) * NEST.cell;
    if (Math.hypot(pu - CHAMBER.u, pv - CHAMBER.v) > CHAMBER.r - NEST.edge) continue;
    const r = lerp(NEST.radius[0], NEST.radius[1], roll(cx, cz, 3)), d = Math.hypot(u - pu, v - pv);
    if (d <= r * NEST.rim) return {pool: d <= r, centre: d <= 0.7, id: cx * 4099 + cz};
  }
  return null;
}

/**
 * Pure function. Whether a column is in a beam of daylight.
 *
 * @param {number} u @param {number} v
 * @returns {boolean}
 * @example inShaft(SHAFTS[0].u, SHAFTS[0].v) // true
 * @example inShaft(SPOT.u, SPOT.v) // false
 */
export const inShaft = (u, v) => SHAFTS.some(s => Math.hypot(u - s.u, v - s.v) <= s.r);

/**
 * Pure function. Whether a giant may stand at a spot: inside the hall, off the lake, the stair (and its fall and shelf), the standing spot, and the annex.
 *
 * @param {number} u @param {number} v
 * @returns {boolean}
 * @example giantAllowed(30, -10) // true
 * @example giantAllowed(LAKE.u, LAKE.v) // false
 * @example giantAllowed(SPOT.u, SPOT.v) // false
 */
export function giantAllowed(u, v) {
  const stair = Math.abs(u - CASCADE.u) < CASCADE.half + GIANT_KEEP.stair && v < CASCADE.v0 + CASCADE.count * CASCADE.step + GIANT_KEEP.stair;
  const annex = Math.hypot(u - CHAMBER.u, v - CHAMBER.v) < CHAMBER.r + GIANT_KEEP.annex || annexAt(u, v) !== null;
  return hallDistance(u, v) < GIANT_KEEP.hall && lakeDistance(u, v) > GIANT_KEEP.lake && !SHAFTS.some(s => Math.hypot(u - s.u, v - s.v) < s.r + GIANT_KEEP.shaft) && !stair && Math.hypot(u - SPOT.u, v - SPOT.v) > GIANT_KEEP.spot && !annex;
}

/**
 * Pure function. The giants at a column of a hall with `gap` blocks between floor and roof: how many blocks of solid rock rise from the floor (`rise`) and hang from the roof
 * (`hang`). A column is wide at both ends and thin in the middle; a stalagmite or stalactite is a cone. Giants stand on a jittered grid, found by looking at the nine cells round.
 *
 * @param {number} u @param {number} v @param {number} gap @param {(ix: number, iz: number, slot: number) => number} roll - a hash roll in [0, 1) of a grid cell and a slot
 * @returns {{rise: number, hang: number}}
 * @example giantsAt(0, 0, 44, () => 0.99) // {rise: 0, hang: 0} (no giant: every roll is over the chance)
 * @example giantsAt(11, 11, 44, (ix, iz, slot) => [0, 0.5, 0.5, 0, 0][slot]).rise + giantsAt(11, 11, 44, (ix, iz, slot) => [0, 0.5, 0.5, 0, 0][slot]).hang >= 44 // true (a column: the two halves meet)
 * @example giantsAt(11, 11, 44, (ix, iz, slot) => [0, 0.5, 0.5, 0.5, 1, 1][slot]).rise // 26 (a stalagmite of the greatest size, at its middle)
 */
export function giantsAt(u, v, gap, roll) {
  let rise = 0, hang = 0;
  const ix = Math.floor(u / GIANT.cell), iz = Math.floor(v / GIANT.cell);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const cx = ix + dx, cz = iz + dz;
    if (roll(cx, cz, 0) >= GIANT.chance) continue;
    const au = (cx + 0.5 + (roll(cx, cz, 1) - 0.5) * GIANT.jitter) * GIANT.cell, av = (cz + 0.5 + (roll(cx, cz, 2) - 0.5) * GIANT.jitter) * GIANT.cell;
    if (!giantAllowed(au, av)) continue;
    const kind = roll(cx, cz, 3), size = roll(cx, cz, 4), d = Math.hypot(u - au, v - av);
    if (kind < GIANT.kinds[0]) {
      const R = lerp(...GIANT.column.radius, size), waist = R * GIANT.column.waist;
      if (d >= R) continue;
      const half = d <= waist ? gap : Math.asin(Math.max(0, 1 - Math.sqrt((d - waist) / (R - waist)))) / Math.PI * gap;
      const reach = d <= waist ? Math.ceil(gap / 2) + 1 : Math.ceil(half);
      rise = Math.max(rise, reach); hang = Math.max(hang, reach);
    } else {
      const spec = kind < GIANT.kinds[1] ? GIANT.spire : GIANT.drip, R = lerp(...spec.radius, size), L = lerp(...spec.length, roll(cx, cz, 5));
      if (d >= R) continue;
      const h = Math.ceil(L * (1 - d / R) ** GIANT.taper);
      if (kind < GIANT.kinds[1]) rise = Math.max(rise, h); else hang = Math.max(hang, h);
    }
  }
  return {rise, hang};
}
