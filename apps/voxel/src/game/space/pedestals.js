/**
 * Portal pedestals: the designated portal sites of a cube world (owner msg 250: "a few designated portal spots on the planets ... a pedestal or
 * something"). Every face of every cube world holds up to four, one in each quarter of the face, at fixed places that follow from the world's seed.
 * A shot of the Portal Gun at a body is aimed at a few pixels of sky, so it cannot choose a spot: the far portal snaps to the nearest pedestal on
 * the face that was hit (space/index.js snapToSite) and stands on its dais.
 *
 * Pure functions only (no DOM, no three.js): terrain.js builds the pedestals in the world workers, the main thread asks the same terrain for the sites.
 *
 * Glossary: site = a pedestal's middle cell {u, v, h} in canonical face cells (h = the level the land is flattened to); dais = the 3 by 3 top of a
 * pedestal where the portal stands; plaza = the flat ground round a pedestal; role = "wall", "trim" or "glow", turned into the world's pillar blocks.
 */
import {hash3, rand01} from "../noise.js";

/** Half width of a pedestal's footprint: a 7 by 7 stack of three steps. */
export const PEDESTAL_HALF = 3;
/** Blocks the dais stands over the ground (steps of one block each), so a portal on it stands this much higher than on the plaza. */
export const PEDESTAL_RISE = 2;
/** The land is level out to this many blocks from a pedestal's middle (square distance), then blends back to the natural height over SITE_BLEND more. */
export const SITE_FLAT = 6, SITE_BLEND = 14;
/** Sites per face: one in each quarter of the face. */
export const SITES_PER_FACE = 4;
/** Salt of the anchor hashes (the v coordinate uses the next number). */
const ANCHOR_SALT = 0x5173;
/** Anchors tried in a quarter of a face before it is left without a site (a quarter of open sea has none). */
export const SITE_TRIES = 24;
/** A site keeps this share of a quarter's width from the quarter's edges: away from face edges, and from the middle where the landing pad is. */
export const SITE_MARGIN_SHARE = 0.15;
/** A far shot snaps to a site within this share of the face's width (square distance) of the point it hit: a body is hit from afar, so any point of the face counts. */
export const SNAP_REACH_SHARE = 0.5;
/** Worshippers stand at these cells from a pedestal's middle (its four diagonals, outside the 7 by 7: invariant under the quarter turns of a chart). */
export const WORSHIP_OFFSETS = [[-4, -4], [4, -4], [4, 4], [-4, 4]];

/**
 * Pure function. The blocks of a pedestal at a cell `du, dv` from its middle: [[dy, role], ...] with dy the height over the flattened ground
 * (0 is the ground block itself, replaced). A 7 by 7 floor, a 5 by 5 step, a 3 by 3 dais with a glowing middle, a post at each corner.
 *
 * @param {number} du @param {number} dv - cell offset from the pedestal's middle
 * @returns {Array<[number, "wall"|"trim"|"glow"]>} empty outside the footprint
 * @example pedestalCell(0, 0) // [[0, "wall"], [1, "trim"], [2, "glow"]]
 * @example pedestalCell(1, 0) // [[0, "wall"], [1, "trim"], [2, "trim"]]
 * @example pedestalCell(3, 3) // [[0, "wall"], [1, "wall"], [2, "wall"], [3, "wall"], [4, "glow"]]
 * @example pedestalCell(4, 0) // []
 */
export function pedestalCell(du, dv) {
  const r = Math.max(Math.abs(du), Math.abs(dv));
  if (r > PEDESTAL_HALF) return [];
  if (r === PEDESTAL_HALF) return Math.abs(du) === Math.abs(dv) ? [[0, "wall"], [1, "wall"], [2, "wall"], [3, "wall"], [4, "glow"]] : [[0, "wall"]];
  if (r === 2) return [[0, "wall"], [1, "trim"]];
  return r === 0 ? [[0, "wall"], [1, "trim"], [2, "glow"]] : [[0, "wall"], [1, "trim"], [2, "trim"]];
}

/**
 * Pure function. The anchors tried for the site in one quarter of a face, in order: hashed points inside the quarter, clear of its edges.
 *
 * @param {number} seed - the world's integer seed
 * @param {number} face - 0..5
 * @param {number} quarter - 0..3 (bit 0: second half in u, bit 1: second half in v)
 * @param {number} N - face size (blocks)
 * @param {number} [tries]
 * @param {number} [salt] - hash salt: another system (moonsites.js) hashes its own anchors from the same quarters
 * @returns {Array<[number, number]>} [[u, v], ...] whole cells, canonical face coordinates
 * @example siteAnchors(7, 2, 0, 2048, 1).length // 1
 * @example siteAnchors(7, 2, 3, 2048, 1)[0].every(c => c > 1024 && c < 2048) // true
 */
export function siteAnchors(seed, face, quarter, N, tries = SITE_TRIES, salt = ANCHOR_SALT) {
  const half = N / 2, margin = half * SITE_MARGIN_SHARE, span = half - 2 * margin;
  const u0 = (quarter & 1) * half + margin, v0 = (quarter >> 1) * half + margin;
  return Array.from({length: tries}, (_, k) => [Math.floor(u0 + rand01(hash3(seed, face * 4 + quarter, k, salt)) * span), Math.floor(v0 + rand01(hash3(seed, face * 4 + quarter, k, salt + 1)) * span)]);
}

/**
 * Pure function. The site nearest a face point within the snap reach, or null.
 *
 * @param {Array<{u: number, v: number}>} sites - the face's sites
 * @param {number} u @param {number} v - the face point that was hit
 * @param {number} N - face size
 * @returns {object|null}
 * @example nearestSite([{u: 100, v: 100}, {u: 900, v: 900}], 800, 700, 1024).u // 900
 * @example nearestSite([{u: 100, v: 100}], 1000, 1000, 1024) // null (further than half a face)
 */
export function nearestSite(sites, u, v, N) {
  let best = null, bestD = N * SNAP_REACH_SHARE;
  for (const s of sites) { const d = Math.max(Math.abs(s.u - u), Math.abs(s.v - v)); if (d <= bestD) { best = s; bestD = d; } }
  return best;
}
