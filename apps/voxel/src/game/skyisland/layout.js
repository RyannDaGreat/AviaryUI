/**
 * Where tethered sky islands are and how they hold: the world is cut into big cells; a cell has a site with some chance, on land that is
 * not mountain or sea, clear of the natural floating islands. A site is a pure function of the terrain seed, so every player and every
 * save sees the same islands, and the chain anchors can be stamped into the ground when a chunk generates.
 *
 * Island local frame (see island.js): local (0, 0, 0) is the middle of the island's top surface; the world position of the island at rest is
 * `site.pos`; a cell (lx, ly, lz) fills [lx, lx + 1] x [ly, ly + 1] x [lz, lz + 1].
 */
import {hash3, rng, rand01} from "../noise.js";
import {SEA} from "../constants.js";
import {clearOfSuper} from "./super/site.js";
import {ERA_SUPER, atLeast} from "../world/era.js";

/** Cell of the site grid, blocks. Big, so islands are rare and far apart. */
export const SITE_CELL = 640;
/** Chance a cell holds a site, and the chance a site is the big kind (a town on a large island with several chains; the rest are small with one chain). */
const SITE_CHANCE = 0.22, BIG_CHANCE = 0.4;
/** Island radius (blocks): big and small kinds. */
const BIG_RADIUS = [26, 32], SMALL_RADIUS = [8, 12];
/** Margin around the island of ground that must be land (blocks), and the highest ground allowed under an island (a mountain would not leave room for the chain). */
const LAND_MARGIN = 14, MAX_GROUND = 72;
/** Height of the island's top surface above the highest ground under it: big and small kinds, and the lowest top surface allowed. */
const BIG_CLEARANCE = 36, SMALL_CLEARANCE = 28, MIN_TOP = 76;
/** Tallest island top the world allows: the town stands up to 20 blocks above it and the world is 128 tall. */
const MAX_TOP = 100;
/** Each tethered island hangs its own distance above the ground: the base clearance above plus up to this many blocks (a hashed draw per site, so the stream that picks the centre is untouched). MAX_TOP (above) still caps the top: the town on a tethered island builds up to 20 blocks higher and structures write up to kit.js Y_MAX. */
const CLEARANCE_SPREAD = 34, CLEARANCE_SALT = 78;
/** Chains of the big kind (one climbable, the rest steep) and the small kind. */
const BIG_CHAINS = 5, SMALL_CHAINS = 1;
/** Slope (rise over run) of the chain that can be climbed (jump height is about 1.5 and a link is about 2.4 apart, with the sag adding to the slope near the ends), and of the others. */
const CLIMB_SLOPE = 0.36, STEEP_SLOPE = 0.9;
/** Anchor distance (blocks from the island's centre) searched, in steps. */
const ANCHOR_MIN = 22, ANCHOR_MAX = 190, ANCHOR_STEP = 2;
/** Angles (radians) tried around the wanted direction of a chain until its anchor lands on dry ground with the chord clear of the terrain. */
const ANGLE_TRIES = [0, 0.1, -0.1, 0.2, -0.2, 0.35, -0.35, 0.5, -0.5];
/** Ground the chord must clear, blocks. */
const CHORD_CLEAR = 3;
/** The anchor block stands this far above the ground surface block (on a one block plinth), and the chain hangs from its top face. */
export const ANCHOR_RISE = 2;
/** Where a chain leaves the island, as a fraction of its radius, and the height of the attach point (blocks) for the climbable chain (just past the rim, level with the top) and the rest (under the rim). */
const RIM_FRACTION = 1.02, CLIMB_ATTACH_Y = 0.8, UNDER_ATTACH_Y = -3.5, UNDER_FRACTION = 0.9;
/** Positions tried for one site before the cell is left empty. */
const SITE_TRIES = 6;
/** Natural island checks: points around the footprint. */
const FOOTPRINT_POINTS = 12;

/**
 * Pure function. Key of a site cell.
 * @example cellKey(2, -1) // "2,-1"
 */
export const cellKey = (ix, iz) => `${ix},${iz}`;

/**
 * Pure function. The cell a world position lies in.
 * @example cellOf(-1, 1300) // [-1, 2]
 */
export const cellOf = (x, z) => [Math.floor(x / SITE_CELL), Math.floor(z / SITE_CELL)];

/** Query. Highest ground (block y of the surface) around a centre and the land test, over a ring of points; null when any point is sea, too high, or part of a natural floating island. */
function groundAround(terrain, cx, cz, radius) {
  let top = terrain.surfaceY(Math.round(cx), Math.round(cz));
  const points = [[cx, cz]];
  for (let k = 0; k < FOOTPRINT_POINTS; k++) { const a = k / FOOTPRINT_POINTS * Math.PI * 2; points.push([cx + Math.cos(a) * radius, cz + Math.sin(a) * radius]); }
  for (const [x, z] of points) {
    if (terrain.islandAt(x, z)) return null;
    const p = terrain.profile(Math.round(x), Math.round(z));
    if (p.h < SEA + 3) return null;
    top = Math.max(top, terrain.surfaceY(Math.round(x), Math.round(z)));
  }
  return top > MAX_GROUND ? null : top;
}

/**
 * Query. Finds a chain's anchor: walks outward from the island along an angle until the chain between the attach point and the ground has the wanted slope,
 * on dry ground, and the chord clears the terrain.
 *
 * @param {object} terrain
 * @param {number[]} centre - [x, y, z] island centre at rest (top surface)
 * @param {number} angle - direction in the horizontal plane (radians; x = cos, z = sin)
 * @param {number} attachRadius @param {number} attachY - local attach point (blocks from the centre, blocks above the top surface)
 * @param {number} slope - wanted rise over run
 * @param {number} [maxDistance] - farthest anchor from the island's centre (blocks); a super island's chains reach much farther than a small island's
 * @returns {{x: number, y: number, z: number}|null} the anchor block cell
 */
export function findAnchor(terrain, centre, angle, attachRadius, attachY, slope, maxDistance = ANCHOR_MAX) {
  const cos = Math.cos(angle), sin = Math.sin(angle), ay = centre[1] + attachY;
  for (let d = Math.max(ANCHOR_MIN, attachRadius + 6); d <= maxDistance; d += ANCHOR_STEP) {
    const x = Math.round(centre[0] + cos * d), z = Math.round(centre[2] + sin * d);
    const p = terrain.profile(x, z);
    if (p.h < SEA + 2 || terrain.islandAt(x, z)) continue;
    const ground = terrain.surfaceY(x, z), top = ground + ANCHOR_RISE + 1;
    if ((ay - top) / (d - attachRadius) > slope) continue;
    // the chord must pass above the ground the whole way
    let clear = true;
    for (let t = 0.05; t < 1 && clear; t += 0.05) {
      const px = centre[0] + cos * (attachRadius + (d - attachRadius) * t), pz = centre[2] + sin * (attachRadius + (d - attachRadius) * t);
      clear = ay + (top - ay) * t > terrain.profile(Math.round(px), Math.round(pz)).h + CHORD_CLEAR;  // the smooth height: much cheaper than the block scan
    }
    if (clear) return {x, y: ground + ANCHOR_RISE, z};
  }
  return null;
}

/**
 * Query. The site of a cell, or null. Everything about an island that other code needs without building it: where, how big, which chains.
 *
 * @param {object} terrain - the world's terrain (profile, surfaceY, islandAt, seed)
 * @param {number} ix @param {number} iz - cell
 * @returns {null|{key: string, seed: number, big: boolean, radius: number, pos: number[], chains: Array<{angle: number, climb: boolean, attach: number[], anchor: {x: number, y: number, z: number}}>}}
 */
export function siteOfCell(terrain, ix, iz) {
  const seed = hash3(terrain.seed, ix, iz, 9101), r = rng(seed);
  if (r() >= SITE_CHANCE) return null;
  const big = r() < BIG_CHANCE;
  const [rmin, rmax] = big ? BIG_RADIUS : SMALL_RADIUS;
  const radius = Math.round(rmin + r() * (rmax - rmin));
  const wantChains = big ? BIG_CHAINS : SMALL_CHAINS;
  for (let attempt = 0; attempt < SITE_TRIES; attempt++) {
    const cx = ix * SITE_CELL + SITE_CELL * (0.2 + 0.6 * r()), cz = iz * SITE_CELL + SITE_CELL * (0.2 + 0.6 * r());
    const ground = groundAround(terrain, cx, cz, radius + LAND_MARGIN);
    if (ground === null) continue;
    if (atLeast(terrain, ERA_SUPER) && !clearOfSuper(terrain, cx, cz, radius)) continue; // a super island hangs here: no small island under or beside it (older worlds have no super islands)
    const top = Math.min(MAX_TOP, Math.max(MIN_TOP, ground + (big ? BIG_CLEARANCE : SMALL_CLEARANCE) + Math.round(CLEARANCE_SPREAD * rand01(hash3(seed, attempt, 3, CLEARANCE_SALT)))));
    const centre = [Math.round(cx), top, Math.round(cz)];
    const first = r() * Math.PI * 2, chains = [];
    for (let i = 0; i < wantChains; i++) {
      const climb = i === 0, base = first + i * Math.PI * 2 / wantChains, slope = climb ? CLIMB_SLOPE : STEEP_SLOPE;
      const attachRadius = radius * (climb ? RIM_FRACTION : UNDER_FRACTION), attachY = climb ? CLIMB_ATTACH_Y : UNDER_ATTACH_Y;
      for (const jitter of ANGLE_TRIES) {
        const angle = base + jitter, anchor = findAnchor(terrain, centre, angle, attachRadius, attachY, slope);
        if (!anchor) continue;
        chains.push({angle, climb, attach: [Math.cos(angle) * attachRadius, attachY, Math.sin(angle) * attachRadius], anchor});
        break;
      }
      if (climb && !chains.length) break;  // no way to climb: the whole attempt fails
    }
    if (chains.length) return {key: cellKey(ix, iz), seed, big, radius, pos: centre, chains};
  }
  return null;
}

/**
 * Pure function. A reproducible 0..1 float for a site and a salt (island details that are not worth a stream of their own).
 * @example jitter01({seed: 5}, 1) === jitter01({seed: 5}, 1) // true
 */
export const jitter01 = (site, salt) => rand01(hash3(site.seed, salt, 0, 77));
