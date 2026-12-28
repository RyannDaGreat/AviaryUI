/**
 * The beanstalk of the Land of Giants: a big structure (vast/index.js KIND) that stands at the foot of the stalk in the giants' garden (giants/site.js) and
 * goes up to a cloud island with a castle (realm.js). The ground half (hall, yard, pasture) is the structure kind `giantland` (plan.js); both read the same
 * site, so the stalk always rises in the garden. The stalk is the layers of stalk.js (the same shape a planted bean grows into), 2 x 2 stem with four vines
 * and wings of leaves to rest on; the island is a disc of cloud blocks.
 *
 * Cost: a column far from the stalk pays one distance test; the columns of the stalk (a few) draw the layers; the columns of the island draw cloud runs.
 */
import {ID} from "../blocks.js";
import {hash3} from "../noise.js";
import {GIANT_GRID, siteOfCell, localToWorld, STALK_AT} from "./site.js";
import {forcedSiteOf} from "./plan.js";
import {stalkLayer} from "./stalk.js";
import {REALM_OVER, ISLAND, realmOps} from "./realm.js";
import {drawOps} from "./ops.js";

/** Blocks the stem is sunk into the ground, how far above the cloud surface the stalk's top goes, and how high the castle's roof can reach over the surface. */
const FOOT_DEPTH = 3, TOP_OVER = 3, CASTLE_TOP = 44;
/** How far the foot of the stalk spreads (wings and roots), and the margin of the box round the island. */
const STALK_REACH = 9, BOX_MARGIN = 3;
/** A puff on the underside of the island: the share of depth a hash can take off, in eighths. */
const PUFF_EIGHTHS = 3;

const keyed = new Map();

/**
 * Pure function. The beanstalk site of a giants' land: where the stem stands (a cell), the cloud surface, and the box that holds the stalk and the island.
 *
 * @param {{x: number, z: number, L: number, rot: number, seed: number}} land - a site of site.js
 * @returns {{x: number, z: number, L: number, realmY: number, rot: number, seed: number, box: number[]}}
 */
export function beanstalkOf(land) {
  const [x, z] = localToWorld(land, STALK_AT[0], STALK_AT[1]), realmY = land.L + REALM_OVER, r = ISLAND.radius + BOX_MARGIN;
  return {x, z, L: land.L, realmY, rot: land.rot, seed: land.seed, box: [x - r, z - r, x + r + 1, z + r + 1, land.L - FOOT_DEPTH, realmY + CASTLE_TOP]};
}

/** Pure function. Whether a world rectangle [x0, z0, x1, z1] comes within `reach` of the point (px, pz). @example nearRect([0, 0, 15, 15], 20, 8, 5) // true @example nearRect([0, 0, 15, 15], 40, 8, 5) // false */
export const nearRect = ([x0, z0, x1, z1], px, pz, reach) => Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(z0 - pz, 0, pz - z1)) <= reach;

/**
 * Pure function. The depth of the island's cloud under its surface at a distance d from the middle (1 at the very edge): a dome, with puffs.
 *
 * @example islandDepth(0, 0) // 9
 * @example islandDepth(ISLAND.radius, 0) // 1
 */
export function islandDepth(d, puff) {
  const dome = Math.ceil(ISLAND.depth * Math.sqrt(Math.max(0, 1 - (d / ISLAND.radius) ** 2)));
  return Math.max(1, dome - Math.floor(puff * PUFF_EIGHTHS) % PUFF_EIGHTHS);
}

/** Query (memoized). The drawing list of a site's realm. */
function realmOf(site) {
  const key = `${site.x},${site.z},${site.realmY},${site.rot},${site.seed}`;
  if (!keyed.has(key)) keyed.set(key, realmOps(site));
  return keyed.get(key);
}

/**
 * Command. Draws the part of the site in a column writer: the island (cloud), the stalk (over the island, through it), then the castle and its yard.
 *
 * @param {object} site @param {object} w - vast/kit.js columnWriter
 */
function draw(site, w) {
  const {x: sx, z: sz, L, realmY} = site, cx = sx + 0.5, cz = sz + 0.5, R = ISLAND.radius;
  if (w.rows(realmY - ISLAND.depth, realmY + CASTLE_TOP)) {
    for (let z = Math.max(w.z0, Math.floor(cz - R)); z <= Math.min(w.z1, Math.ceil(cz + R)); z++) for (let x = Math.max(w.x0, Math.floor(cx - R)); x <= Math.min(w.x1, Math.ceil(cx + R)); x++) {
      const d = Math.hypot(x - cx, z - cz);
      if (d > R) continue;
      const depth = islandDepth(d, (hash3(site.seed, x, 0, z) % 8) / 8);
      w.run(x, realmY - depth + 1, realmY, z, ID.cloud_block);
      if (d > R - ISLAND.rimWidth && hash3(site.seed, x, 1, z) % 3) w.run(x, realmY + 1, realmY + ISLAND.rim, z, ID.cloud_block); // a broken rim of puffs at the edge
    }
    drawOps(w, realmOf(site));
  }
  if (w.hits([sx - STALK_REACH, sz - STALK_REACH, sx + STALK_REACH + 1, sz + STALK_REACH + 1])) drawStalk(site, w);
}

/**
 * Command. Draws the stalk from its foot to the top of the realm: the stem sunk into the ground, then a layer per block of height (wings only under the
 * island's surface), the vines and stem going on through the cloud to TOP_OVER blocks over it.
 */
function drawStalk(site, w) {
  const {x: sx, z: sz, L, realmY} = site, top = realmY + TOP_OVER;
  for (const [dx, dz, key] of stalkLayer(0, true)) if (key === "bean_stem") w.run(sx + dx, L - FOOT_DEPTH, L, sz + dz, ID.bean_stem);
  for (let y = L + 1; y <= top; y++) {
    for (const [dx, dz, key] of stalkLayer(y - L - 1, true)) {
      if (y > realmY && key === "bean_leaf") continue;
      w.set(sx + dx, y, sz + dz, ID[key]);
    }
  }
}

/** Pure function. Highest y the site needs in the surface band of the column at (x0, z0): the castle over the island, the stalk's top over the stalk, else 0. */
function top(site, x0, z0) {
  const rect = [x0, z0, x0 + 15, z0 + 15];
  if (nearRect(rect, site.x + 0.5, site.z + 0.5, ISLAND.radius)) return site.realmY + CASTLE_TOP;
  return nearRect(rect, site.x + 0.5, site.z + 0.5, STALK_REACH) ? site.realmY + TOP_OVER + 1 : 0;
}

/** Query. The site of a cell: the beanstalk of the land there, or null. */
const pick = (seed, ix, iz, rnd, gen) => { const land = siteOfCell(gen, ix, iz); return land ? beanstalkOf(land) : null; };

/** The big-structure kind for vast/index.js (the contract is there). A request {kind: "giantland", x, z} places the stalk of a forced land too. */
export const BEANSTALK = {
  name: "beanstalk", cell: GIANT_GRID.cell, salt: GIANT_GRID.salt, pick, draw, top,
  forcedKind: "giantland", forced: (gen, req) => beanstalkOf(forcedSiteOf(gen, req)),
};

/**
 * Pure function. The middle of the hall of a beanstalk site (the inverse of `beanstalkOf`): the stalk stands at STALK_AT in the hall's frame.
 *
 * @example hallOf({x: 100, z: 200, rot: 0}) // [100 - STALK_AT[0], 200 - STALK_AT[1]]
 */
export function hallOf(site) {
  const [u, v] = STALK_AT, [du, dv] = [[u, v], [-v, u], [-u, -v], [v, -u]][site.rot & 3];
  return [site.x - du, site.z - dv];
}
