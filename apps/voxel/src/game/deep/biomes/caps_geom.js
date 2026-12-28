/**
 * The canopy of the Hanging Caps (hanging_caps.js): a roof of giant hanging mushrooms, as pure geometry. A cap hangs by its stem from the roof; its top is a shallow dome you can walk on
 * (the roof-walk), its underside carries glowing gills, and a glow strand hangs from just outside its rim to the floor, to climb.
 *
 * Caps stand one to a GRID by GRID square of the world, at a jittered spot, so they are a function of the seed and the square alone (no lens, no column): any slab that reaches a cap
 * builds the same one. Heights are blocks over the lens middle (`rel`). A cell asks `canopyPart` what it is; everything else (which cells are air, the floor) is the caller's.
 */
import {hash3, rand01} from "../../noise.js";
import {biomeNoise} from "./kit.js";

/** Squares of the cap grid (blocks); how far a cap's centre may move from its square's middle (blocks); the share of squares that hold a cap. */
export const GRID = 24, JITTER = 3, PRESENT = 0.85;
/** Cap radius [least, most] (blocks) and a crown cap's radius. Crowns (a share of the caps) carry a hoard chest on their dome, CHEST_AT blocks from the middle. A cap and its strand must not reach farther than one square from its own. */
export const RADIUS = [9, 13], CROWN_R = 15, CROWN_SHARE = 0.03, CHEST_AT = 4;
/** The dome's top over the lens middle (blocks): TOP_BASE, moving by up to TOP_SWING over TOP_SCALE blocks (slowly, so caps next to each other stand at about one height: the roof-walk), and a crown stands CROWN_RISE higher. */
export const TOP_BASE = 14, TOP_SWING = 4, TOP_SCALE = 90, CROWN_RISE = 2;
/** The dome falls from the top (middle) to the rim by a RADIUS / DOME_DIV rounded; the cap is THICK rows thick. */
const DOME_DIV = 3, THICK = 2;
/** The stem is the cells within STEM_R2 (squared blocks) of the middle: a block of 3 by 3. */
const STEM_R2 = 2;
/** Gills hang in radial spokes under the dome (like a real mushroom's): GILL_SPOKES round the middle, every other one carries gills, from GILL_FROM blocks out; a gill is missing where the cell's roll is over GILL_KEEP.
 * The second row down hangs only under the outer GILL_LONG_FROM share of the radius. */
export const GILL_SPOKES = 14, GILL_FROM = 3, GILL_KEEP = 0.85, GILL_LONG_FROM = 0.6;
/** Glow strands per cap: [least, most] wanted; the angles tried for them (evenly round the rim); the least distance (blocks) between two strands of a cap. A cap may end with fewer (or none) when its neighbours cover the rim. */
const STRANDS = [1, 3], STRAND_TRIES = 24, STRAND_APART = 8;
/** How far (blocks) outside the rim a strand's cell is tried: the first of these that has a dome cell beside it (rimStep). */
const STRAND_REACH = [0.5, 1, 1.5];
/** Hash salt of the caps' rolls. */
const SALT_CAP = 9341;
/** Technical limit: a grid square is packed in one number, (gx + KEY_OFFSET) * KEY_STRIDE + gz + KEY_OFFSET, which is unique for squares within KEY_OFFSET of the origin (about 780 000 blocks). */
const KEY_OFFSET = 1 << 15, KEY_STRIDE = 1 << 16;

/** What a cell of the canopy is (0: nothing). A cap is CAP plus its colour index (0 to 2). */
export const PART = {none: 0, stem: 1, cap: 2, gill: 5, strand: 6, chest: 7};

/** The caps by seed: {noise, caps: Map(square key -> cap or null)}. */
const WORLDS = new Map();

/**
 * Pure function. The step (dx, dz) from a cell outside a dome to a cell of the dome next to it (four ways, the first that is in), or null when the cell is inside the dome or not beside it:
 * a strand's rim cell, where you step off the strand onto the cap.
 *
 * @param {number} r2 - the dome's squared radius @param {number} sx @param {number} sz - the cell's offset from the dome's middle @returns {number[]|null}
 * @example rimStep(169, 14, 0) // [-1, 0]
 * @example rimStep(169, 0, 0) // null (inside)
 * @example rimStep(169, 20, 0) // null (too far)
 */
export function rimStep(r2, sx, sz) {
  if (sx * sx + sz * sz <= r2) return null;
  return [[-Math.sign(sx), 0], [0, -Math.sign(sz)]].find(([dx, dz]) => (dx || dz) && (sx + dx) ** 2 + (sz + dz) ** 2 <= r2) ?? null;
}

/**
 * Pure function. The height (over the lens middle) of the top cell of a strand at an offset from the dome's middle: one over the dome's surface at the cell it steps onto, so the climber stands level with the surface.
 *
 * @param {{top: number, drop: number, r2: number}} cap @param {number[]} at - [sx, sz], a rimStep cell @returns {number}
 * @example strandTopAt({top: 14, drop: 4, r2: 169}, [14, 0]) // 11
 */
export const strandTopAt = (cap, [sx, sz]) => { const [dx, dz] = rimStep(cap.r2, sx, sz); return cap.top - domeDrop(cap, (sx + dx) ** 2 + (sz + dz) ** 2) + 1; };

/**
 * Pure function of the seed and the square. Where a grid square's cap stands and how wide it is (no height, no strands), or null when the square holds none.
 *
 * @param {number} seed @param {number} gx @param {number} gz - the square
 * @returns {{x: number, z: number, r: number, crown: boolean, h: number}|null} `h`: the square's hash, for the rolls that follow
 * @example capSpot(1, 0, 0) === null || capSpot(1, 0, 0).r >= RADIUS[0] // true
 */
export function capSpot(seed, gx, gz) {
  const h = hash3(seed + SALT_CAP, gx, 0, gz);
  if (rand01(h) >= PRESENT) return null;
  const roll = k => rand01(hash3(h, k, 0, 0)), crown = roll(1) < CROWN_SHARE;
  const x = gx * GRID + GRID / 2 + Math.floor(roll(2) * (2 * JITTER + 1)) - JITTER, z = gz * GRID + GRID / 2 + Math.floor(roll(3) * (2 * JITTER + 1)) - JITTER;
  return {x, z, r: crown ? CROWN_R : RADIUS[0] + Math.floor(roll(4) * (RADIUS[1] - RADIUS[0] + 1)), crown, h};
}

/**
 * Pure function of the seed and the square. The cap of one grid square, or null. Its strands hang only where the column outside its rim is clear of the neighbouring caps (a strand
 * through another cap's dome could not be climbed): the first angles from a rolled start that are clear and at least STRAND_APART blocks from the strands before.
 *
 * @param {number} seed @param {{n2: Function}} noise - the biome noise @param {number} gx @param {number} gz - the square
 * @returns {{x: number, z: number, r: number, r2: number, top: number, drop: number, colour: number, crown: boolean, strands: number[][]}|null} `strands`: [sx, sz, top] offsets from the middle and the height of the top cell
 * @example makeCap(1, {n2: () => 0}, 0, 0) === null || makeCap(1, {n2: () => 0}, 0, 0).top >= TOP_BASE // true
 */
export function makeCap(seed, noise, gx, gz) {
  const spot = capSpot(seed, gx, gz);
  if (!spot) return null;
  const {x, z, r, crown, h} = spot, roll = k => rand01(hash3(h, k, 0, 0)), drop = Math.round(r / DOME_DIV);
  const top = TOP_BASE + Math.round(TOP_SWING * noise.n2(x / TOP_SCALE, z / TOP_SCALE)) + (crown ? CROWN_RISE : 0);
  const others = [];
  for (let i = gx - 1; i <= gx + 1; i++) for (let j = gz - 1; j <= gz + 1; j++) { const o = (i !== gx || j !== gz) && capSpot(seed, i, j); if (o) others.push(o); }
  const clear = (px, pz) => others.every(o => (px - o.x) ** 2 + (pz - o.z) ** 2 > (o.r + 1) ** 2);
  const want = STRANDS[0] + Math.floor(roll(5) * (STRANDS[1] - STRANDS[0] + 1)), turn = roll(6) * 2 * Math.PI, strands = [];
  for (let k = 0; k < STRAND_TRIES && strands.length < want; k++) {
    const a = turn + k * 2 * Math.PI / STRAND_TRIES, at = STRAND_REACH.map(d => [Math.round(Math.cos(a) * (r + d)), Math.round(Math.sin(a) * (r + d))]).find(([sx, sz]) => rimStep(r * r, sx, sz));
    if (at && clear(x + at[0], z + at[1]) && strands.every(([ox, oz]) => (ox - at[0]) ** 2 + (oz - at[1]) ** 2 >= STRAND_APART ** 2)) strands.push([...at, strandTopAt({top, drop, r2: r * r}, at)]);
  }
  return {x, z, r, r2: r * r, top, drop, colour: Math.floor(roll(7) * 3), crown, strands};
}

/**
 * Query (keeps a cache). The cap of a grid square, made once.
 *
 * @param {number} seed @param {number} gx @param {number} gz @returns {object|null} see makeCap
 */
export function capOf(seed, gx, gz) {
  let world = WORLDS.get(seed);
  if (!world) WORLDS.set(seed, world = {noise: biomeNoise(seed, "hanging_caps"), caps: new Map()});
  const key = (gx + KEY_OFFSET) * KEY_STRIDE + gz + KEY_OFFSET;
  let cap = world.caps.get(key);
  if (cap === undefined) world.caps.set(key, cap = makeCap(seed, world.noise, gx, gz));
  return cap;
}

/**
 * Pure function. The height (rows) the dome has fallen below its top at a squared distance from the middle.
 *
 * @param {{drop: number, r2: number}} cap @param {number} rho2 @returns {number}
 * @example domeDrop({drop: 4, r2: 144}, 0) // 0
 * @example domeDrop({drop: 4, r2: 144}, 144) // 4
 */
export const domeDrop = (cap, rho2) => Math.floor(cap.drop * rho2 / cap.r2);

/**
 * Pure function. Whether the cell under a dome at an offset from its middle carries a gill: it lies in an even spoke and at least GILL_FROM blocks out, and its roll is under GILL_KEEP.
 *
 * @param {number} dx @param {number} dz @param {number} rho2 - squared distance from the middle @param {number} r - the cell's roll, 0 to 1 @returns {boolean}
 * @example isGill(10, 0, 100, 0.5) // true (the angle 0 is the start of an even spoke)
 * @example isGill(1, 0, 1, 0.5) // false (too near the middle)
 * @example isGill(10, 0, 100, 0.95) // false (the roll leaves a gap)
 */
export const isGill = (dx, dz, rho2, r) => rho2 >= GILL_FROM * GILL_FROM && r < GILL_KEEP && (Math.floor(Math.atan2(dz, dx) / (2 * Math.PI) * GILL_SPOKES + GILL_SPOKES) & 1) === 0;

/**
 * Query (reads the cap cache). What a cell is: a part of a cap, a stem, a gill, a chest, a strand, or nothing. Only the cell's own place is read; the caller keeps what is not air.
 *
 * @param {number} seed @param {number} wx @param {number} wz - the cell's column @param {number} rel - its height over the lens middle @param {number} r - the cell's roll, 0 to 1
 * @returns {number} a PART value (a cap is PART.cap + colour)
 * @example canopyPart(1, 0, 0, 500, 0.5) // 0 (far over any cap)
 */
export function canopyPart(seed, wx, wz, rel, r) {
  const gx = Math.floor(wx / GRID), gz = Math.floor(wz / GRID);
  let strand = PART.none;
  for (let i = gx - 1; i <= gx + 1; i++) for (let j = gz - 1; j <= gz + 1; j++) {
    const cap = capOf(seed, i, j);
    if (!cap) continue;
    const dx = wx - cap.x, dz = wz - cap.z, rho2 = dx * dx + dz * dz;
    if (rho2 <= cap.r2) {
      const s = cap.top - domeDrop(cap, rho2);
      if (rel <= s && rel > s - THICK) return PART.cap + cap.colour;
      if (rel === s - THICK) { if (isGill(dx, dz, rho2, r)) return PART.gill; } else if (rel === s - THICK - 1) { if (rho2 >= cap.r2 * GILL_LONG_FROM ** 2 && isGill(dx, dz, rho2, r)) return PART.gill; }
      else if (rel > cap.top && rho2 <= STEM_R2) return PART.stem;
      else if (cap.crown && dx === CHEST_AT && dz === 0 && rel === s + 1) return PART.chest;
    } else if (cap.strands.some(([sx, sz, top]) => sx === dx && sz === dz && rel <= top)) strand = PART.strand;
  }
  return strand;
}

/**
 * Query (reads the cap cache). Whether a floor cell lies within one block of the foot of a glow strand: the landing pad of the strand.
 *
 * @param {number} seed @param {number} wx @param {number} wz @returns {boolean}
 * @example typeof padNear(1, 100000, 100000) // "boolean"
 */
export function padNear(seed, wx, wz) {
  const gx = Math.floor(wx / GRID), gz = Math.floor(wz / GRID);
  for (let i = gx - 1; i <= gx + 1; i++) for (let j = gz - 1; j <= gz + 1; j++) {
    const cap = capOf(seed, i, j);
    if (cap && cap.strands.some(([sx, sz]) => Math.abs(cap.x + sx - wx) <= 1 && Math.abs(cap.z + sz - wz) <= 1)) return true;
  }
  return false;
}
