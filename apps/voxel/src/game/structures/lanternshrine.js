/**
 * Region shrines: the start of the atlas loop. Every region of the world has one dark Lantern Shrine somewhere deep inside it.
 * Relighting it (right click) charts the region. Big regions get a stepped chalk pyramid with the shrine at the top and four
 * lantern pillars; micro regions (glades, sinkholes, oases, craters) get a small lantern stone.
 * The site is found by a spiral search around the region anchor for dry, flat ground that is still deep inside the region, so the
 * shrine is a pure function of the seed. A plan holds the shrines of every region anchored in one grid cell.
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {touchesFixedSiteIn} from "../universe/fixedboxes.js";
import {levelTerrain, median, stairId, discTarget} from "./kit.js";

/** Spiral search: ring spacing in blocks and how many rings are tried (the farthest ring is also the plan's reach). */
export const SEARCH_STEP = 8, SEARCH_RINGS = 30;
/** A site must lie this deep inside its region (edge 0 = deep, 1 = border); micro regions are mostly border, so they may sit nearer the rim. */
const MAX_EDGE = 0.02, MAX_EDGE_MICRO = 0.35;
/** The search of a region stops this many region radii from its anchor (the anchor is warped, so the region may sit off-centre). */
const SEARCH_RADII = 1.6;
/** Radius of the levelled plateau, blend width, and sky clearing height. */
const PLATEAU = 7, BLEND = 4, CLEAR_ABOVE = 16;
/** Ground samples around the site (radius) and the largest height range they may have. */
const SITE_RADIUS = 6, SITE_RANGE = 5;
/** Pyramid tiers: half widths of the chalk steps from bottom to top. */
const TIERS = [4, 3, 2];
/** Pillar positions (offset from the middle) and height, for big shrines. */
const PILLAR_OFFSET = 6, PILLAR_HEIGHT = 4;
/** Tier number of the micro regions (mega is 0, blob layers 1..4); everything coarser gets the big shrine. */
const MICRO_TIER = 4;
/** Small regions have no shrine of their own: with every size charted there would be one every 130 blocks. */
const SMALL_TIER = 3;

/**
 * Query. Ground heights around a candidate site when it is dry land inside the region, flat enough and out of canyons; else null.
 */
function siteHeights(gen, region, x, z) {
  const here = gen.regionAt(x, z), micro = region.tier === MICRO_TIER;
  if (here.region.id !== region.id || here.edge > (micro ? MAX_EDGE_MICRO : MAX_EDGE)) return null;
  const ys = [];
  for (const [dx, dz] of [[0, 0], [SITE_RADIUS, 0], [-SITE_RADIUS, 0], [0, SITE_RADIUS], [0, -SITE_RADIUS]]) {
    const p = gen.profile(x + dx, z + dz);
    if (p.canF > 0 || p.isl) return null;
    const y = gen.surfaceY(x + dx, z + dz);
    if (y < SEA + 2 || (!micro && gen.regionAt(x + dx, z + dz).region.id !== region.id)) return null;
    ys.push(y);
  }
  return Math.max(...ys) - Math.min(...ys) <= SITE_RANGE ? ys : null;
}

/**
 * Query. Finds the shrine site of a region by a ring search around its anchor.
 *
 * @param {object} gen - terrain generator (regionAt, profile, surfaceY)
 * @param {{id: number, ax: number, az: number}} region
 * @returns {{x: number, z: number, L: number}|null} middle of the shrine and ground level, null when the region has no dry flat deep spot
 */
export function findShrineSite(gen, region) {
  const rings = Math.min(SEARCH_RINGS, Math.ceil(region.radius * SEARCH_RADII / SEARCH_STEP));
  for (let ring = 0; ring <= rings; ring++) {
    const r = ring * SEARCH_STEP, n = ring === 0 ? 1 : 8 * ring;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, x = Math.round(region.ax + Math.cos(a) * r), z = Math.round(region.az + Math.sin(a) * r);
      const ys = siteHeights(gen, region, x, z);
      if (ys) return {x, z, L: median(ys)};
    }
  }
  return null;
}

/**
 * Command. Draws one shrine into a column: levelled ground, then a pyramid (big) or stone (small) with a dark shrine on top.
 *
 * @param {object} b - column builder
 * @param {{x: number, z: number, L: number}} site
 * @param {boolean} big
 */
function drawShrine(b, site, big) {
  const {x: cx, z: cz, L} = site;
  levelTerrain(b, discTarget(cx, cz, L, PLATEAU, BLEND), CLEAR_ABOVE);
  const set = (dx, y, dz, id) => b.set(cx + dx, y, cz + dz, id);
  if (!big) {
    for (let y = L + 1; y <= L + 2; y++) set(0, y, 0, ID.pillar);
    set(0, L + 3, 0, ID.shrine_dark);
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) set(dx, L + 1, dz, ID.chalk_brick_slab);
    return;
  }
  TIERS.forEach((hw, i) => b.fill(cx - hw, L + 1 + i, cz - hw, cx + hw, L + 1 + i, cz + hw, ID.chalk_brick));
  // stairs up the four sides of every tier
  TIERS.forEach((hw, i) => {
    if (i === 0) return;
    const out = TIERS[i - 1];
    for (let k = -1; k <= 1; k++) {
      set(k, L + i, -out, stairId("chalk_brick", 2)); set(k, L + i, out, stairId("chalk_brick", 0));
      set(-out, L + i, k, stairId("chalk_brick", 1)); set(out, L + i, k, stairId("chalk_brick", 3));
    }
  });
  const top = L + TIERS.length;
  set(0, top + 1, 0, ID.shrine_dark);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) set(dx * PILLAR_OFFSET, L, dz * PILLAR_OFFSET, ID.chalk_brick);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    for (let y = L + 1; y <= L + PILLAR_HEIGHT; y++) set(dx * PILLAR_OFFSET, y, dz * PILLAR_OFFSET, ID.pillar);
    set(dx * PILLAR_OFFSET, L + PILLAR_HEIGHT + 1, dz * PILLAR_OFFSET, ID.lantern);
  }
}

/**
 * Query. Plans the shrines of all regions anchored in a grid cell.
 *
 * @param {object} gen
 * @param {number} ix - cell x
 * @param {number} iz - cell z
 * @param {number} cell - cell size
 * @param {(kind: string, rect: number[]) => object[]} near - plans of an earlier kind touching a rectangle
 * @returns {{rect: number[], parts: object[], sites: object[], kind: string}|null}
 */
export function planRegionShrines(gen, ix, iz, cell, near) {
  const parts = [], sites = [];
  let rect = null;
  for (const region of gen.regions.regionsIn([ix * cell, iz * cell, (ix + 1) * cell - 1, (iz + 1) * cell - 1])) {
    if (region.tier === SMALL_TIER) continue;
    const site = findShrineSite(gen, region);
    if (!site) continue;
    const r = [site.x - PLATEAU - BLEND, site.z - PLATEAU - BLEND, site.x + PLATEAU + BLEND, site.z + PLATEAU + BLEND];
    if (["village", "tower", "ruin", "bridge", "city", "town", "giantland", "airport", "kyoto", "tokyo", "luckymile"].some(kind => near(kind, r).length) || touchesFixedSiteIn(gen.seed, r)) continue;
    const big = region.tier < MICRO_TIER;
    sites.push({...site, regionId: region.id, big});
    parts.push({rect: r, draw: b => drawShrine(b, site, big)});
    rect = rect ? [Math.min(rect[0], r[0]), Math.min(rect[1], r[1]), Math.max(rect[2], r[2]), Math.max(rect[3], r[3])] : r;
  }
  return parts.length ? {rect, parts, sites, kind: "lshrine"} : null;
}
