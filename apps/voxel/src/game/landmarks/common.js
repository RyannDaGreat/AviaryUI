/**
 * Shared helpers of the landmark builders: cached noise per seed, piecewise curves, distances to lines, small tree and shrub shapes,
 * a per-column scatter, trail carving, markers (cairns, flag strings, signs) and notes.
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {toWorld} from "./sites.js";
import {makeNoise, hash3, rng, smoothstep, lerp, clamp} from "../noise.js";

/** Facing key letters, as in blocks.js (0 n, 1 e, 2 s, 3 w). */
export const FACE_STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];

const noises = new Map();
/** Query (cached). The noise field `name` of a seed. Called per block by the strata pickers, so the lookup builds no strings. */
export function noiseFor(seed, name) {
  let bySeed = noises.get(seed);
  if (!bySeed) noises.set(seed, bySeed = new Map());
  let field = bySeed.get(name);
  if (!field) bySeed.set(name, field = makeNoise(seed, `lm_${name}`));
  return field;
}

/**
 * Pure function. Linear interpolation through control points [[t, value], ...] sorted by t; clamped at both ends.
 *
 * @example piecewise([[0, 0], [10, 100]], 2.5) // 25
 * @example piecewise([[0, 5], [1, 7]], -3) // 5
 */
export function piecewise(points, t) {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    if (t <= points[i][0]) { const [t0, v0] = points[i - 1], [t1, v1] = points[i]; return v0 + (v1 - v0) * (t - t0) / (t1 - t0); }
  }
  return points[points.length - 1][1];
}

/**
 * Pure function. Distance from a point to a segment, and how far along it the nearest point lies (0..1).
 *
 * @example segmentDistance(0, 5, -10, 0, 10, 0) // {d: 5, t: 0.5}
 */
export function segmentDistance(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / len2, 0, 1);
  return {d: Math.hypot(px - (ax + dx * t), pz - (az + dz * t)), t};
}

/**
 * Pure function. Palette lookup by height: the block key of the first band whose top is above y.
 *
 * @param {Array<[number, string]>} bands - [[topY, blockKey], ...] ascending
 * @example bandKey([[10, "a"], [20, "b"]], 12) // "b"
 */
export function bandKey(bands, y) {
  for (const [top, key] of bands) if (y < top) return key;
  return bands[bands.length - 1][1];
}

/** Pure function. A deterministic random generator for a place. @example typeof siteRng(1, 2, 3, 4)() // "number" */
export const siteRng = (seed, x, z, salt) => rng(hash3(seed, x, z, salt));

/* ---------- small vegetation ---------- */

/**
 * Pure function. A pine of a given trunk height: a thin trunk and tiers of needles that narrow toward the top. Cells [dx, dy, dz, id, leaf].
 *
 * @param {number} height - trunk height in blocks (1 to 40)
 * @param {() => number} rnd
 * @example buildPine(5, () => 0.5).length > 10 // true
 */
export function buildPine(height, rnd) {
  const cells = [], put = (x, y, z, id, leaf = false) => cells.push([x, y, z, id, leaf]);
  for (let y = 0; y < height; y++) put(0, y, 0, ID.pine_log);
  const maxR = Math.max(1, Math.min(4, Math.round(height / 5)));
  for (let y = height + 1; y >= Math.max(2, Math.floor(height * 0.25)); y--) {
    const t = (height + 1 - y) / Math.max(1, height * 0.8), r = Math.round(t * maxR);
    if (y < height && (height - y) % 2 === 0 && r > 0) continue;
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (dx * dx + dz * dz > r * r + 1 || (Math.abs(dx) === r && Math.abs(dz) === r && r >= 2 && rnd() < 0.5)) continue;
      put(dx, y, dz, ID.pine_leaves, true);
    }
  }
  return cells;
}

/**
 * Pure function. A low shrub: a leaf blob of the given radius (1 or 2) on a one block stem, or a single plant block.
 *
 * @example buildShrub(1, ID.berry_bush).length // 1
 */
export function buildShrub(radius, leafId = ID.pine_leaves) {
  if (radius <= 0) return [[0, 0, 0, leafId, true]];
  const cells = [[0, 0, 0, ID.pine_log, false]];
  for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) if (dx * dx + dz * dz <= radius * radius + 1) cells.push([dx, 1, dz, leafId, true]);
  return cells;
}

/** Command. Writes tree cells at a base position; logs replace soft blocks, leaves only air. `b` is the column builder. */
export function stampCells(b, cells, x, y, z) {
  for (const [dx, dy, dz, id, leaf] of cells) {
    const wx = x + dx, wz = z + dz, wy = y + dy;
    if (!b.inside(wx, wz)) continue;
    const here = b.get(wx, wy, wz);
    if (here === 0 || SOFT.has(here)) b.set(wx, wy, wz, id);
  }
}
/** Plants a log or a leaf may grow over. */
const SOFT = new Set([ID.tallgrass, ID.fern, ID.dry_brush, ID.reed, ID.berry_bush, ID.toadcap, ID.glowcap, ID.flower_sunpoppy, ID.flower_bluebell, ID.flower_pinkwhorl, ID.flower_emberlily, ID.flower_frostbloom]);

/**
 * Command. Scatters things over a column: `attempts` random positions in the column and its eight neighbours' ranges (so things reaching over
 * a column edge are drawn by both columns), each handed to `place(x, z, r)` where r is a random generator.
 *
 * @param {object} b - column builder
 * @param {number} seed
 * @param {number} salt
 * @param {number} attempts - per column
 * @param {(x: number, z: number, r: () => number) => void} place - called with a world position
 * @param {number} [reach] - how many columns around the attempts come from (1 covers a tree with canopy radius up to 16)
 */
export function scatter(b, seed, salt, attempts, place, reach = 1) {
  const cx = Math.floor(b.x0 / 16), cz = Math.floor(b.z0 / 16);
  for (let ncx = cx - reach; ncx <= cx + reach; ncx++) for (let ncz = cz - reach; ncz <= cz + reach; ncz++) {
    const r = rng(hash3(seed, ncx, ncz, salt));
    for (let i = 0; i < attempts; i++) place(ncx * 16 + Math.floor(r() * 16), ncz * 16 + Math.floor(r() * 16), r);
  }
}

/* ---------- trails ---------- */

/**
 * Pure function. A polyline of cells from a list of waypoints, one cell every step, with the y of each cell interpolated along the path.
 *
 * @param {Array<[number, number, number]>} pts - [x, y, z] waypoints
 * @returns {Array<[number, number, number]>} cells [x, y, z] (y rounded), consecutive cells at most one apart on each axis
 *
 * @example cellsAlong([[0, 10, 0], [4, 12, 0]]).length // 5
 */
export function cellsAlong(pts) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay, az] = pts[i - 1], [bx, by, bz] = pts[i], n = Math.max(1, Math.max(Math.abs(bx - ax), Math.abs(bz - az)));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) out.push([Math.round(lerp(ax, bx, k / n)), Math.round(lerp(ay, by, k / n)), Math.round(lerp(az, bz, k / n))]);
  }
  return out;
}

/** How many blocks of support a trail floor cell gets below it when it hangs over air (a ledge, not a pillar down the cliff). */
const TRAIL_SUPPORT = 3;

/**
 * Command. Carves one trail cell: a floor three wide of `floor` at y with short support below, headroom cleared above, and on each side a
 * rope rail (a post every `post` cells) where the ground falls away, or a cleared shoulder where the trail is cut into rock.
 *
 * @param {object} b - column builder
 * @param {number} x @param {number} y @param {number} z - the cell (y is the floor height)
 * @param {{floor: number, dir: number[], post?: boolean}} o - dir is the (dx, dz) heading of the trail at this cell
 */
export function carveTrailCell(b, x, y, z, o) {
  const len = Math.hypot(o.dir[0], o.dir[1]) || 1, nx = -o.dir[1] / len, nz = o.dir[0] / len;
  for (let k = -2; k <= 2; k++) {
    const wx = x + Math.round(nx * k), wz = z + Math.round(nz * k);
    if (!b.inside(wx, wz)) continue;
    b.fill(wx, y + 1, wz, wx, y + 4, wz, 0, id => id !== 0);
    if (Math.abs(k) === 2) {
      const under = b.get(wx, y - 1, wz);
      if (under === 0 || under === ID.water_8) { b.set(wx, y, wz, o.post ? ID.fence : ID.rope_rail); if (o.post) b.set(wx, y + 1, wz, ID.fence); }
      continue;
    }
    b.set(wx, y, wz, o.floor);
    for (let d = 1; d <= TRAIL_SUPPORT && b.get(wx, y - d, wz) === 0; d++) b.set(wx, y - d, wz, ID.stone);
  }
}

/* ---------- markers ---------- */

/** Command. A cairn: a stack of rubble that narrows to the top. height 2..4 */
export function drawCairn(b, x, y, z, height = 3) {
  for (let k = 0; k < height; k++) {
    const r = k === 0 ? 1 : 0;
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (r === 0 || Math.abs(dx) + Math.abs(dz) <= 1) b.set(x + dx, y + k, z + dz, k % 2 ? ID.stone : ID.rubble);
  }
  b.set(x, y + height, z, ID.rubble_brick_slab);
}

/** The five flag colours of a flag string, in order. */
export const FLAG_COLOURS = ["blue", "white", "red", "green", "yellow"];

/**
 * Command. A string of coloured flags between two posts (a line of fluff blocks hung from a rope line), along the longer axis.
 *
 * @param {object} b - column builder
 * @param {number[]} a - [x, y, z] of the first post base
 * @param {number[]} c - [x, y, z] of the second post base
 * @param {number} postHeight
 */
export function drawFlagString(b, a, c, postHeight = 4) {
  for (const p of [a, c]) b.fill(p[0], p[1], p[2], p[0], p[1] + postHeight - 1, p[2], ID.pine_log);
  const n = Math.max(Math.abs(c[0] - a[0]), Math.abs(c[2] - a[2]));
  for (let i = 1; i < n; i++) {
    const t = i / n, x = Math.round(lerp(a[0], c[0], t)), z = Math.round(lerp(a[2], c[2], t));
    const y = Math.round(lerp(a[1], c[1], t)) + postHeight - 1 - Math.round(Math.sin(t * Math.PI) * 1.2);
    b.set(x, y, z, ID.rope_rail);
    if (i % 2 === 1) b.set(x, y - 1, z, ID[`fluff_${FLAG_COLOURS[(i >> 1) % FLAG_COLOURS.length]}`]);
  }
}

/** Command. A text sign on a post: a fence post and a text plane prop. `rot` is the facing of the sign's front. */
export function drawSignPost(b, x, y, z, rot, text, style = "sign", w = 3, h = 1.5) {
  b.fill(x, y, z, x, y + 1, z, ID.fence);
  b.prop("textplane", x + 0.5, y + 2 + h / 2, z + 0.5, {text, rot, w, h, style});
}

/**
 * Pure function. A note registry key for a block position.
 *
 * @example noteKey(1, 2, 3) // "1,2,3"
 */
export const noteKey = (x, y, z) => `${x},${y},${z}`;

/**
 * Command. Fills a flat disc of radius r around (cx, cz) at y with a block; only cells where `only(oldId)` holds when given.
 */
export function fillDisc(b, cx, cz, y, r, id, only) {
  for (let z = Math.max(b.z0, Math.floor(cz - r)); z <= Math.min(b.z1, Math.ceil(cz + r)); z++) for (let x = Math.max(b.x0, Math.floor(cx - r)); x <= Math.min(b.x1, Math.ceil(cx + r)); x++) {
    if (Math.hypot(x - cx, z - cz) <= r && (!only || only(b.get(x, y, z)))) b.set(x, y, z, id);
  }
}

export {smoothstep, lerp, clamp, hash3, rng};

/* ---------- groves ---------- */

/**
 * Command. A grove of pines over the landmark: one try per scatter slot, kept when `accept(profile, x, z)` says so.
 *
 * @param {object} b - column builder
 * @param {object} gen - terrain generator (profile, surfaceY)
 * @param {{salt: number, attempts: number, chance: number, minHeight: number, maxHeight: number, accept: (p: object, x: number, z: number) => boolean}} o
 */
export function drawGroves(b, gen, o) {
  scatter(b, gen.seed, o.salt, o.attempts, (x, z, r) => {
    const roll = r(), pick = r(), treeSeed = Math.floor(r() * 4294967296);
    if (x < b.x0 - 4 || x > b.x1 + 4 || z < b.z0 - 4 || z > b.z1 + 4 || roll > o.chance) return;
    const p = gen.profile(x, z);
    if (!p.lm || !o.accept(p, x, z)) return;
    const y = b.inside(x, z) ? b.groundAt(x, z) : gen.surfaceY(x, z);
    if (y <= SEA + 1) return;
    stampCells(b, buildPine(o.minHeight + Math.floor(pick * (o.maxHeight - o.minHeight + 1)), rng(treeSeed)), x, y + 1, z);
  });
}

/* ---------- boxes in site coordinates ---------- */

/**
 * Command. Fills a box given in a site's local (u, w) with the world builder (a box stays a box under the site's quarter turns).
 *
 * @param {object} b - column builder
 * @param {object} site
 * @param {number} u0 @param {number} w0 @param {number} u1 @param {number} w1 - local rectangle, inclusive, any order
 * @param {number} y0 @param {number} y1 - heights, inclusive
 * @param {number} id
 * @param {(id: number) => boolean} [only] - replace only cells whose block passes this test
 */
export function fillLocal(b, site, u0, w0, u1, w1, y0, y1, id, only) {
  const [xa, za] = toWorld(site, u0, w0), [xb, zb] = toWorld(site, u1, w1);
  const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), z0 = Math.min(za, zb), z1 = Math.max(za, zb);
  if (x1 < b.x0 || x0 > b.x1 || z1 < b.z0 || z0 > b.z1) return;
  b.fill(x0, y0, z0, x1, y1, z1, id, only);
}

/** Command. Sets one block at a site-local (u, y, w). */
export function setLocal(b, site, u, y, w, id) {
  const [x, z] = toWorld(site, u, w);
  if (b.inside(x, z)) b.set(x, y, z, id);
}

/**
 * Pure function. The world facing (0 n, 1 e, 2 s, 3 w) of a site-local direction (du, dw): one of them is 0.
 *
 * @example worldFacing({rot: 0}, 1, 0) // 2 (local +u is +z with no turn)
 * @example worldFacing({rot: 2}, 1, 0) // 0
 */
export function worldFacing(site, du, dw) {
  const [x0, z0] = toWorld(site, 0, 0), [x1, z1] = toWorld(site, du, dw);
  return FACE_STEP.findIndex(([dx, dz]) => dx === Math.sign(x1 - x0) && dz === Math.sign(z1 - z0));
}

/**
 * Pure function. The world unit step (dx, dz) of a site-local direction (du, dw): one of them is 0.
 *
 * @example worldStep({rot: 0}, 1, 0) // [0, 1]
 * @example worldStep({rot: 2}, 0, 1) // [-1, 0]
 */
export function worldStep(site, du, dw) {
  const [x0, z0] = toWorld(site, 0, 0), [x1, z1] = toWorld(site, du, dw);
  return [Math.sign(x1 - x0), Math.sign(z1 - z0)];
}

/**
 * Pure function. The yaw that looks along a world direction (yaw 0 looks toward -z, a quarter turn looks toward -x).
 *
 * @example yawToward(0, -1) // 0
 * @example yawToward(-1, 0) // 1.5707963267948966
 */
export const yawToward = (dx, dz) => Math.atan2(-dx, -dz);
