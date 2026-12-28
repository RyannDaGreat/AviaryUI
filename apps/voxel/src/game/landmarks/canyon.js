/**
 * The great canyon: a high plateau of layered rock cut by a winding trench with a river at the bottom, side gullies, free standing
 * mesas, and tall buttes around the rim. The rock is banded by height (a dark gorge, a brown bench, a red cliff, orange ledges, a pale
 * cliff and a light cap), so every wall, mesa and butte shows the same stack of colours. See research.md section 3.
 *
 * Everything here is a function of (seed, site, x, z). `shape` is called by the terrain profile; `block` by the column generator.
 */
import {ID} from "../blocks.js";
import {GEN_MIN_H as H, SEA} from "../constants.js"; // designed for the 2.1 world height (128)
import {BIOME} from "../biomes.js";
import {fbm2, smoothstep, hash3, rng, lerp, rand01} from "../noise.js";
import {noiseFor, piecewise, segmentDistance} from "./common.js";
import {toLocal} from "./sites.js";

/** Height of the plateau, the river bed and the water line. The plateau is the top of the layer stack. */
export const PLATEAU_Y = Math.min(H - 28, SEA + 68);
export const RIVER_Y = SEA - 6;
/** Half length (along u) and half width (along w) of the plateau, in blocks. */
const PLATEAU_HALF_U = 330, PLATEAU_HALF_W = 235;
/** Reference layer stack: the trench profile below is written for a rim at y 100 and a river bed at y 26, then scaled to the real heights. */
const REF_RIM = 100, REF_BED = 26;
/**
 * The wall profile: [distance from the river in blocks, height]. Hard layers make cliffs (steep runs), soft ones slopes and benches:
 * the dark gorge, the brown Tonto-style bench, the red cliff, the orange ledge (a wide bench for dwellings and trails), slopes and the pale cliff.
 */
const TRENCH = [[0, 26], [3, 29], [5.5, 32.6], [7, 36], [11, 44], [26, 45], [30, 62], [33, 66], [34, 67.5], [44, 68.5], [47, 72], [52, 77], [56, 82], [57, 86], [59, 92], [62, 94], [66, 96], [67, 98], [69, 100]];
/** The edge of the plateau: [blocks inward from the edge, share of the climb from the plain to the plateau]. Three cliffs with benches between. */
const ESCARPMENT = [[0, 0], [4, 0.34], [10, 0.36], [14, 0.7], [22, 0.72], [27, 1]];
/** Rock bands in reference heights (y 26..103): [top, block, stripe block, stripe period]. */
const STRATA = [
  [31, "basalt"], [44, "basalt"], [46.5, "mesa_brown"], [55, "rustrock"], [57, "mesa_orange"], [64, "rustrock"], [68, "mesa_brown"], [72, "mesa_orange"], [74, "mesa_cream"],
  [79, "mesa_orange"], [85, "rustrock"], [93, "mesa_cream"], [95, "mesa_orange"], [96, "mesa_cream"], [200, "chalk"],
];
/** Side gullies per canyon, buttes grid cell and chance, and the distance buttes keep from the river. */
const GULLIES = 5, BUTTE_CELL = 120, BUTTE_CHANCE = 0.42, BUTTE_KEEP_RIVER = 18, BUTTE_EDGE_MARGIN = 55;
/** The plain beyond the plateau: buttes may stand there where the edge is within this many blocks. */
const BUTTE_OUTSIDE = 120;

/** Pure function. Scales a height of the reference stack to the real plateau and river heights. @example refToReal(100) // PLATEAU_Y */
export const refToReal = y => RIVER_Y + (y - REF_BED) * (PLATEAU_Y - RIVER_Y) / (REF_RIM - REF_BED);
/** Pure function. The reverse of refToReal. */
const realToRef = y => REF_BED + (y - RIVER_Y) * (REF_RIM - REF_BED) / (PLATEAU_Y - RIVER_Y);

/** Query (cached on the site). The meander and gully layout of a canyon site. */
export function canyonConfig(site) {
  if (site.cfg) return site.cfg;
  const r = rng(hash3(site.id, 1, 2, 3));
  const A1 = 46 + r() * 22, L1 = 140 + r() * 60, A2 = 14 + r() * 12, L2 = 48 + r() * 20, p1 = r() * 6.28, p2 = r() * 6.28, pw = r() * 100;
  const wc = u => A1 * Math.sin(u / L1 + p1) + A2 * Math.sin(u / L2 + p2);
  const gullies = Array.from({length: GULLIES}, (_, k) => {
    const u = lerp(-0.8, 0.55, (k + 0.5) / GULLIES) * PLATEAU_HALF_U + (r() - 0.5) * 40, side = k % 2 ? 1 : -1, a = (r() - 0.5) * 1.0, len = 150 + r() * 80;
    return {u, w: wc(u), side, du: Math.sin(a) * len, dw: side * Math.cos(a) * len};
  });
  return site.cfg = {wc, gullies, pw, wmPhase: r() * 50};
}

/** Pure function. The river's wall width factor at u: 0.8 to 1.35, so the canyon breathes. */
const widthFactor = (cfg, N, u) => 0.8 + 0.55 * (0.5 + 0.5 * N.n2(u / 170 + cfg.wmPhase, 3.3));

/**
 * Query. The trench state at a point in local coordinates: the normalised distance from the river `s` (blocks, wall profile units),
 * the wall height `y`, and which gully (if any) is nearer than the main river.
 */
function trench(cfg, N, u, w, x, z) {
  const wm = widthFactor(cfg, N, u);
  const warp = 4.5 * fbm2(N.n2, x / 38, z / 38, 2) + 9 * N.n2(x / 120 + 7, z / 120);
  const sMain = Math.abs(w - cfg.wc(u)) / wm;
  const s = Math.max(0, sMain + warp * Math.min(1, sMain / 8));
  let y = piecewise(TRENCH, s), best = s;
  for (const g of cfg.gullies) {
    const {d, t} = segmentDistance(u, w, g.u, g.w, g.u + g.du, g.w + g.dw);
    const sg = d / lerp(0.62, 0.3, t) + 30 * smoothstep(0.88, 1.0, t);
    if (sg > REF_RIM) continue;
    const sw = Math.max(0, sg + warp * Math.min(1, sg / 8)), yg = Math.min(REF_RIM, piecewise(TRENCH, sw) + 38 * t ** 1.2);
    if (yg < y) { y = yg; best = sw; }
  }
  return {s: best, y};
}

/** Pure function. The share of the way up from the plain to the plateau at an inward distance e from the plateau edge. @example escarpmentShare(40) // 1 */
export const escarpmentShare = e => piecewise(ESCARPMENT, e);

/**
 * Query. The buttes near a point: the tallest rise they add. Each grid cell may hold one butte (a hashed centre, radius and top).
 *
 * @returns {number} height of the butte surface at the point given the ground height `base`, or `base` when none
 */
function butteHeight(seed, site, x, z, base, sOK) {
  let h = base;
  const cx = Math.floor(x / BUTTE_CELL), cz = Math.floor(z / BUTTE_CELL);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const hh = hash3(seed, cx + dx, cz + dz, 8801);
    if (rand01(hh) >= BUTTE_CHANCE) continue;
    const bx = (cx + dx) * BUTTE_CELL + 20 + rand01(hash3(hh, 1, 0, 0)) * (BUTTE_CELL - 40), bz = (cz + dz) * BUTTE_CELL + 20 + rand01(hash3(hh, 2, 0, 0)) * (BUTTE_CELL - 40);
    const rb = 15 + rand01(hash3(hh, 3, 0, 0)) * 16, dist = Math.hypot(x - bx, z - bz);
    if (dist > rb + 4 || Math.hypot(bx - site.x, bz - site.z) > site.radius - BUTTE_EDGE_MARGIN) continue;
    if (!sOK(bx, bz)) continue;
    const top = refToReal(66 + rand01(hash3(hh, 4, 0, 0)) * 30), e = rb - dist;
    if (top > h + 3) h = Math.max(h, h + (top - h) * escarpmentShare(e * 1.8));
  }
  return h;
}

/**
 * Query. The terrain of a canyon site at a world point: height, biome, and what the block generator needs.
 *
 * @param {object} site
 * @param {number} seed
 * @param {number} x @param {number} z
 * @param {number} hNat - the natural height without any landmark
 * @returns {{h: number, biome: number|undefined, amp: number, strata: boolean, noTrees: boolean, s: number, e: number}}
 */
export function shapeCanyon(site, seed, x, z, hNat) {
  const N = noiseFor(seed, "canyon"), cfg = canyonConfig(site), [u, w] = toLocal(site, x, z);
  const warpE = 25 * fbm2(N.n2, x / 110 + 11, z / 110, 2) + 7 * N.n2(x / 30, z / 30);
  const sq = ((Math.abs(u) / PLATEAU_HALF_U) ** 4 + (Math.abs(w) / PLATEAU_HALF_W) ** 4) ** 0.25;
  const e = (1 - sq) * PLATEAU_HALF_W + warpE;
  const plateau = PLATEAU_Y + 2.2 * fbm2(N.n2, x / 70, z / 70, 2);
  const base = Math.min(hNat, plateau - 2);
  let h = base + (plateau - base) * escarpmentShare(e);
  const tr = trench(cfg, N, u, w, x, z);
  const along = u > 0 ? smoothstep(PLATEAU_HALF_U * 0.85, PLATEAU_HALF_U * 0.5, u) : smoothstep(site.radius - 10, PLATEAU_HALF_U + 10, -u);
  const trenchY = refToReal(tr.y);
  if (trenchY < h) h = lerp(h, trenchY, along);
  const s = tr.s;
  const sOK = (bx, bz) => { const [bu, bw] = toLocal(site, bx, bz), t = trench(cfg, N, bu, bw, bx, bz); return t.s > BUTTE_KEEP_RIVER || ((Math.abs(bu) / PLATEAU_HALF_U) ** 4 + (Math.abs(bw) / PLATEAU_HALF_W) ** 4) ** 0.25 > 0.98; };
  h = butteHeight(seed, site, x, z, h, sOK);
  const touched = Math.abs(h - hNat) > 1.5;
  return {h, biome: touched ? BIOME.MESA : undefined, amp: 0.3, strata: touched, noTrees: touched, s, e};
}

/** Pure function. A block key for the stack at reference height yRef (the stripe blocks of a band alternate every other block). */
function strataKey(yRef, wob, r) {
  const y = yRef + wob;
  for (const [top, key] of STRATA) if (y < top) {
    if (key === "basalt") return r < 0.55 ? "basalt" : r < 0.85 ? "slate" : "deepstone";
    return key;
  }
  return "chalk";
}

let lastX = NaN, lastZ = NaN, lastWob = 0;
/**
 * Pure function of its inputs (caches the last column). The block of the canyon rock at a cell.
 *
 * @param {number} x @param {number} y @param {number} z
 * @param {number} layer - depth below the surface (0 top), -1 deep inside
 * @param {number} id - what the ordinary generator chose
 * @param {boolean} wet - water above
 * @param {object} lm - the shape result
 */
export function blockCanyon(seed, x, y, z, layer, id, wet, lm) {
  if (!lm.strata || wet) return id;
  const N = noiseFor(seed, "canyon");
  if (x !== lastX || z !== lastZ) { lastX = x; lastZ = z; lastWob = 1.8 * N.n2(x / 45, z / 45) + 0.7 * N.n2(x / 9 + 30, z / 9); }
  const r = rand01(hash3(seed, x, y, z));
  const yRef = realToRef(y);
  if (layer === 0) {
    if (y <= SEA + 3 && lm.s < 14) return y >= SEA + 2 ? ID.grass : ID.sand;
    if (y >= PLATEAU_Y - 4) return r < 0.2 ? ID.redsand : r < 0.34 ? ID.mesa_cream : ID.chalk;
    if (r < 0.3 && (strataKey(yRef, lastWob, 0.9) !== "chalk")) return ID.redsand;
  }
  if (layer >= 0 && layer <= 3 && y <= SEA + 3 && lm.s < 14) return layer === 1 ? ID.dirt : ID.sand;
  return ID[strataKey(yRef, lastWob, r)];
}
