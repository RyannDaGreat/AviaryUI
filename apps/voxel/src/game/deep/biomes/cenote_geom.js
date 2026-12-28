/**
 * The shape of the Still Cenote (still_cenote.js), as pure functions. Heights are blocks over the lens middle, which is the water surface (the pool hook floods every air cell
 * at or under it). A "rel" of 0 is the top water cell, 1 the first air cell.
 *
 * From the middle (the heart) outward:
 *  - the pool: a round pool of clear water, a bowl that drops BOWL blocks in to DEEP under the surface. A square stepped ziggurat stands on the bed in the middle: its top is a dry platform.
 *  - the ledge: round the pool a flat sand ledge one block over the water, 0 to LEDGE_MAX blocks wide (in places the cliff drops straight into the water). One side always has a wide
 *    landing, where the ladder comes down.
 *  - the pit wall: a sheer cliff SHELF blocks high, the collapsed edge of the sinkhole. The ladder runs down it.
 *  - the shelf: a dry cave floor SHELF over the water, roofed SHELF_HEIGHT over itself, running out to the hall's edge, with three tunnels that leave it.
 *  - the cupola: over the pit the roof lifts into a dome and in its middle a round chimney goes up: the opening the sunlight comes down.
 *  - the hidden chamber: opposite the ladder, an underwater tunnel leaves the bowl near the bed and runs under the shelf to a shaft that comes up into a small dry room.
 */
import {hash3, rand01, smoothstep} from "../../noise.js";

/** Radius (blocks) of the pit wall and how far noise moves it, the ledge's widest, and the arc (radians) round the ladder where the ledge is always at its widest. */
export const PIT = 27, PIT_WOBBLE = 2.5, LEDGE_MAX = 6, LANDING_ARC = 0.45;
/** The bed: its depth under the surface in the middle, and the width (blocks, from the pool's rim) over which the bowl drops to it. The ledge's rel. */
export const DEEP = 16, BOWL = 9, LEDGE = 1;
/** The shelf's floor rel, how far the noise lifts or lowers it (it is flat at the pit wall and lumpy farther out), the air over it, and the lumps of its roof. */
export const SHELF = 16, SHELF_LUMP = 1.5, SHELF_HEIGHT = 9, ROOF_LUMP = 2;
/** The hall's radius, the width over which its roof comes down to the floor at its edge, and how far past it the three tunnels run. */
export const HALL = 96, HALL_EDGE = 16, TUNNEL_EXTRA = 100;
/** The dome over the pit: its roof rel in the middle, the radius under which the roof is the chimney's, and the chimney's roof rel (the lens clips it). */
export const CUPOLA = 44, CHIMNEY = 3, CHIMNEY_TOP = 62;
/** The ziggurat: Chebyshev half widths (in cells from the middle cell) and top rel of its tiers, outermost first. The last tier is the dry platform. */
export const TIERS = [{hw: 13, top: -12}, {hw: 10, top: -8}, {hw: 7, top: -4}, {hw: 4, top: 1}];
/** The hidden chamber: its distance from the heart (along the axis opposite the ladder), its radius, the radius of the shaft in its floor, the shaft's bottom rel, the tunnel's rel range. */
export const CHAMBER = {at: 46, radius: 5.5, shaft: 1.7, shaftBottom: -14, tunnel: [-13, -11], tunnelFrom: 15, tunnelHalf: 1.5};
/** Rock kept round the chamber and the tunnel so no cave of the province opens into them: rel range, and the margin (blocks) round the tunnel. */
const CHAMBER_SEAL = [-16, 10], SEAL_MARGIN = 2;
/** The shelf's tunnels: how many, half width, the rel range of their air (over the shelf's floor), how far (blocks) the line wanders sideways and the length (blocks) of one wander. */
export const TUNNELS = {count: 3, half: 2.5, air: [SHELF + 1, SHELF + 4], wander: 6, period: 68};
const SALT = {layout: 8801, tunnel: 8802};

/**
 * Pure function. The layout of a cenote from its seed and the heart's cell: which of the four directions the ladder comes down (0 +x, 1 +z, 2 -x, 3 -z), and the line of each tunnel.
 *
 * @param {number} seed @param {number} cx @param {number} cz - the heart's cell
 * @returns {{ladder: number, tunnels: {angle: number, phase: number}[]}}
 * @example layoutOf(1, 10, 20).ladder >= 0 // true
 * @example layoutOf(1, 10, 20).tunnels.length // 3
 */
export function layoutOf(seed, cx, cz) {
  const ladder = Math.floor(rand01(hash3(seed + SALT.layout, cx, 1, cz)) * 4);
  const tunnels = Array.from({length: TUNNELS.count}, (_, i) => ({angle: ladder * Math.PI / 2 + Math.PI / 2 + i * 2 * Math.PI / TUNNELS.count, phase: rand01(hash3(seed + SALT.tunnel, cx + i, 2, cz)) * 2 * Math.PI}));
  return {ladder, tunnels};
}

/**
 * Pure function. A cell's offset from the heart's cell turned so that +u points the way the ladder goes (away from the pool, down the ladder's side).
 *
 * @param {number} dx @param {number} dz - cell offset from the heart's cell @param {number} ladder - 0..3
 * @returns {[number, number]} [u, v]
 * @example localCell(3, 0, 0) // [3, 0]
 * @example localCell(3, 0, 1) // [0, -3]
 * @example localCell(3, 0, 2) // [-3, 0]
 */
export const localCell = (dx, dz, ladder) => { const c = [1, 0, -1, 0][ladder], s = [0, 1, 0, -1][ladder]; return [dx * c + dz * s || 0, dz * c - dx * s || 0]; };

/**
 * Pure function. The inverse of localCell: the offset from the heart's cell of the cell at local (u, v).
 *
 * @param {number} u @param {number} v @param {number} ladder - 0..3
 * @returns {[number, number]} [dx, dz]
 * @example fromLocal(3, 0, 1) // [0, 3]
 * @example fromLocal(...localCell(2, 5, 3), 3) // [2, 5]
 */
export const fromLocal = (u, v, ladder) => { const c = [1, 0, -1, 0][ladder], s = [0, 1, 0, -1][ladder]; return [u * c - v * s || 0, u * s + v * c || 0]; };

/**
 * Pure function. Where the hidden tunnel's mouth lies, seen from a column: whether it is within a few blocks of the bowl wall on the chamber's axis (lanternweed grows thicker there).
 *
 * @param {{ladder: number}} layout @param {number} dx @param {number} dz - offset from the heart (blocks)
 * @returns {boolean}
 * @example nearMouth({ladder: 0}, -15, 1) // true
 * @example nearMouth({ladder: 0}, 15, 1) // false
 */
export function nearMouth({ladder}, dx, dz) {
  const a = ladder * Math.PI / 2 + Math.PI, t = dx * Math.cos(a) + dz * Math.sin(a), s = Math.abs(-dx * Math.sin(a) + dz * Math.cos(a));
  return t > CHAMBER.tunnelFrom - 6 && t < CHAMBER.tunnelFrom + 6 && s < MOUTH_SPREAD;
}
/** How far (blocks) either side of the tunnel's line the lanternweed round its mouth reaches. */
const MOUTH_SPREAD = 5;

/**
 * Pure function. The ziggurat tier (1 outermost .. TIERS.length the platform) over a cell, or 0 when the cell is outside it.
 *
 * @param {number} dx @param {number} dz - offset in cells from the heart's cell
 * @returns {number}
 * @example tierAt(0, 0) // 4
 * @example tierAt(6, -5) // 3
 * @example tierAt(13, 0) // 1
 * @example tierAt(14, 0) // 0
 */
export function tierAt(dx, dz) {
  const c = Math.max(Math.abs(dx), Math.abs(dz));
  for (let i = TIERS.length - 1; i >= 0; i--) if (c <= TIERS[i].hw) return i + 1;
  return 0;
}

/**
 * Pure function. The radii at a column: the pit wall (wobbled by `wobble`), the width of the ledge (from `ledgeNoise`; the full width within LANDING_ARC of the ladder's direction),
 * and the pool's edge.
 *
 * @param {number} wobble @param {number} ledgeNoise - noise in [-1, 1] @param {number} angle - of the column seen from the heart (radians) @param {number} ladder - 0..3
 * @returns {{pit: number, pool: number}}
 * @example radiiAt(0, 1, 2.0, 0).pool // 21
 * @example radiiAt(0, -1, 2.0, 0).pool // 27
 * @example radiiAt(0, -1, 0.1, 0).pool // 21 (the landing)
 */
export function radiiAt(wobble, ledgeNoise, angle, ladder) {
  const pit = PIT + PIT_WOBBLE * wobble, off = Math.atan2(Math.sin(angle - ladder * Math.PI / 2), Math.cos(angle - ladder * Math.PI / 2));
  const ledge = Math.abs(off) < LANDING_ARC ? LEDGE_MAX : LEDGE_MAX * smoothstep(-0.35, 0.35, ledgeNoise);
  return {pit, pool: pit - ledge};
}

/**
 * Pure function. The floor of a column (rel of its top solid cell): the bowl and the ziggurat inside the pool's edge, the ledge out to the pit wall, the shelf beyond.
 *
 * @param {number} d - distance from the heart @param {{pit: number, pool: number}} radii @param {number} tier - tierAt of the column @param {number} lump - noise in [-1, 1]
 * @returns {number}
 * @example floorRel(0, {pit: 27, pool: 21}, 4, 0) // 1 (the platform)
 * @example floorRel(15, {pit: 27, pool: 21}, 0, 0) // -12
 * @example floorRel(25, {pit: 27, pool: 21}, 0, 0) // 1 (the ledge)
 * @example floorRel(40, {pit: 27, pool: 21}, 0, 0) // 16 (the shelf)
 */
export function floorRel(d, {pit, pool}, tier, lump) {
  if (d < pool) { const bed = -Math.round(DEEP * smoothstep(0, BOWL, pool - d)); return tier ? Math.max(bed, TIERS[tier - 1].top) : bed; }
  if (d < pit) return LEDGE;
  return SHELF + Math.round(lump * SHELF_LUMP * smoothstep(pit + 2, pit + 12, d));
}

/**
 * Pure function. The roof of a column (rel of its top air cell): over the shelf SHELF_HEIGHT over its floor (lumpy, and coming down to the floor at the hall's edge), over the pit a
 * dome that lifts to CUPOLA in the middle, and inside CHIMNEY blocks of the heart the chimney.
 *
 * @param {number} d - distance from the heart @param {number} pit - the pit wall's radius here @param {number} lump - noise in [-1, 1]
 * @returns {number}
 * @example roofRel(1, 27, 0) // 62
 * @example roofRel(8, 27, 0) // 44
 * @example roofRel(60, 27, 0) // 25
 * @example roofRel(HALL, 27, 0) // 16 (the roof meets the floor at the hall's edge)
 */
export function roofRel(d, pit, lump) {
  if (d <= CHIMNEY) return CHIMNEY_TOP;
  const open = 1 - smoothstep(HALL - HALL_EDGE, HALL, d), shelfRoof = SHELF + (SHELF_HEIGHT + Math.round(lump * ROOF_LUMP)) * open;
  const dome = 1 - smoothstep(CHIMNEY + 5, pit + 4, d);
  return Math.round(shelfRoof + (CUPOLA - shelfRoof) * dome);
}

/**
 * Pure function. The direction (unit vector) of an angle. @example unit(0) // [1, 0]
 */
const unit = a => [Math.cos(a), Math.sin(a)];

/**
 * Pure function. The hidden chamber, the tunnel to it and the three shelf tunnels at a column, as ranges of rel: `carve` ranges are air (up to two: a column can hold the tunnel
 * under the chamber's floor), `seal` is a range kept rock round them.
 *
 * @param {{ladder: number, tunnels: {angle: number, phase: number}[]}} layout @param {number} dx @param {number} dz - offset of the column from the heart (blocks)
 * @returns {{carve: [number, number][], seal: [number, number]|null}}
 * @example extrasAt(layoutOf(1, 0, 0), 100, 100).carve.length // 0
 * @example const L = {ladder: 0, tunnels: []}; extrasAt(L, -CHAMBER.at, 0).carve // [[-14, 8]] (the shaft: from its bottom to the chamber's roof)
 * @example const L = {ladder: 0, tunnels: []}; extrasAt(L, -CHAMBER.at + 4, 0).carve[0] // [-13, -11] (the tunnel)
 */
export function extrasAt(layout, dx, dz) {
  const carve = []; let seal = null;
  const join = r => { seal = seal ? [Math.min(seal[0], r[0]), Math.max(seal[1], r[1])] : r; };
  const a = layout.ladder * Math.PI / 2 + Math.PI, [ux, uz] = unit(a), t = dx * ux + dz * uz, s = Math.abs(-dx * uz + dz * ux);
  const dc = Math.hypot(dx - ux * CHAMBER.at, dz - uz * CHAMBER.at), along = t >= CHAMBER.tunnelFrom && t <= CHAMBER.at;
  if (along && s <= CHAMBER.tunnelHalf && dc > CHAMBER.shaft) carve.push(CHAMBER.tunnel);
  if (dc <= CHAMBER.radius + SEAL_MARGIN) join(CHAMBER_SEAL);
  if (dc <= CHAMBER.radius) {
    const roof = 3 + Math.floor(5 * (1 - (dc / CHAMBER.radius) ** 2)); // a low dome: 8 over the middle, 3 at the wall
    if (dc <= CHAMBER.shaft) carve.push([CHAMBER.shaftBottom, roof]); else carve.push([LEDGE + 1, roof]);
  }
  for (const tn of layout.tunnels) {
    const [vx, vz] = unit(tn.angle), reach = dx * vx + dz * vz;
    if (reach < PIT + 6 || reach > HALL + TUNNEL_EXTRA) continue;
    const wander = TUNNELS.wander * Math.sin(2 * Math.PI * reach / TUNNELS.period + tn.phase);
    if (Math.abs(-dx * vz + dz * vx - wander) <= TUNNELS.half) { carve.push(TUNNELS.air); join([TUNNELS.air[0] - 1, TUNNELS.air[0] - 1]); }
  }
  return {carve, seal};
}

/**
 * Pure function. The strand of a hanging plant from a roof column: its length in cells (0 for none). Pit columns hang many long strands (down to the water), shelf columns a few short ones.
 *
 * @param {number} roll - a roll in [0, 1) deciding whether one hangs @param {number} u - a second roll in [0, 1) deciding its length @param {number} d - distance from the heart @param {number} roof - the roof's rel
 * @returns {number}
 * @example strandLength(0.9, 0.5, 10, 44) // 0
 * @example strandLength(0.01, 0.0, 10, 44) // 6
 * @example strandLength(0.01, 0.99, 10, 44) // 43
 * @example strandLength(0.01, 0.5, 60, 25) // 5
 */
export function strandLength(roll, u, d, roof) {
  const pit = d < PIT + 6;
  if (roll >= (pit ? STRAND_PIT : STRAND_SHELF)) return 0;
  return pit ? 6 + Math.floor(u * (roof - 6)) : 2 + Math.floor(u * 6);
}
/** Chance per roof column of a strand over the pit and over the shelf. */
const STRAND_PIT = 0.03, STRAND_SHELF = 0.02;

/**
 * Pure function. The radius of the sunbeam (blocks) at a height over the platform: a thin shaft of light that opens a little toward the chimney's mouth.
 *
 * @param {number} rel @example beamRadius(4) // 1
 * @example beamRadius(62) // 2
 */
export const beamRadius = rel => 1 + smoothstep(15, 60, rel);
