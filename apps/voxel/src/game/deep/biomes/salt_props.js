/**
 * What stands in the air of the Salt Bed (salt_bed.js): chandeliers of salt crystal, the statues of the nave's niches and the giant statue of the chapel, the altar and the hoard on it, lamps on
 * the piers, and in the miners' galleries the rails, the carts and the hanging lanterns. Every function is a pure function of the frame position (salt_geom.js), so each window of the world draws
 * its own cells (decorate.js slab independence). Each returns a block key, or null.
 */
import {hash3, rand01} from "../../noise.js";
import {K, NAVE, CHAPEL, DAIS, ALTAR, LAKE, GALLERY, SPRITES, wrap, nicheAlong, nicheStatue, spriteHit, daisH, naveTop} from "./salt_geom.js";

/** Chandeliers: [u, v, h of the ring, ring radius]. Three in the nave on the ribs, one in the dome of the chapel, a big one over the brine hall. */
export const CHANDELIERS = [[-24, 0, 13, 3], [-8, 0, 13, 3.5], [8, 0, 13, 3], [CHAPEL.u, 0, 19, 4.5], [LAKE.u, LAKE.v, 20, 5]];
/** How far under its ring a chandelier hangs (the middle drop), blocks. */
const DROP = 4;
/** The |v| a lamp on a pier stands at (beside the pier's face), its height, and the share of carts among the rails: a cart on one rail cell in this many (the rail's cells along it by their roll). */
const PIER_LAMP = {v: 4, h: 9}, CART_ROLL = 0.06;
/** Spacing of the hanging lanterns along a gallery: every this many frames. */
const LANTERN_EVERY = 2;
/** The golem's standing place on the chapel floor: [u, v]. The chest stands on the dais at [ALTAR.chest, 0]. */
export const GOLEM_AT = [40, 6];

/**
 * Pure function. The block of a chandelier at an offset from its middle: a ring and four spokes of carved salt, lamps on the ring, pendants of halite hanging under it, a chain up to the roof.
 *
 * @param {number} dx @param {number} dz - offsets from the middle (blocks) @param {number} dy - height over the ring @param {number} radius
 * @returns {string|null}
 * @example chandelierKey(0, 0, 3, 3) // "chain"
 * @example chandelierKey(3, 0, 0, 3) // "carved_salt" (the ring)
 * @example chandelierKey(3, 0, 1, 3) // "salt_crystal_lamp"
 * @example chandelierKey(0, 0, -1, 3) // "halite_crystal" (the middle drop)
 * @example chandelierKey(1, 1, 5, 3) // null
 */
export function chandelierKey(dx, dz, dy, radius) {
  const q = Math.hypot(dx, dz), ring = Math.round(q) === Math.round(radius), middle = dx === 0 && dz === 0, point = dx === 0 || dz === 0 || Math.abs(dx) === Math.abs(dz);
  if (middle) return dy > 0 ? "chain" : dy === 0 ? "carved_salt" : dy >= -DROP + 1 ? "halite_crystal" : dy === -DROP ? "salt_crystal_lamp" : null;
  if (dy === 0) return ring || (q < radius && (dx === 0 || dz === 0)) ? "carved_salt" : null;
  if (dy === 1 && ring && point) return "salt_crystal_lamp";
  if (dy === -1 && ring && (dx + dz) % 2 === 0) return "halite_crystal";
  if (dy === -2 && ring && point) return "halite_crystal";
  return null;
}

/**
 * Pure function. Whether a cell of the nave's niche statues is carved salt: the statue stands in the first two rows of the niche, five wide, facing the nave.
 *
 * @param {number} seed @param {number} u @param {number} v @param {number} h
 * @returns {boolean}
 * @example statueHit(1, -28, 11, 0) // true (a statue's plinth, if the niche is not empty for this seed)
 */
export function statueHit(seed, u, v, h) {
  const av = Math.abs(v);
  if (av < NAVE.w + 1 || av > NAVE.w + 2 || u < NAVE.first || u >= NAVE.first + 6 * NAVE.bay || nicheAlong(u) > 2) return false;
  const bay = Math.floor((u - NAVE.first) / NAVE.bay), side = v > 0 ? 1 : -1, sprite = nicheStatue(seed, bay, side);
  return sprite ? spriteHit(sprite, side * (u - (NAVE.first + bay * NAVE.bay + NAVE.bay / 2)) + 2, h) : false;
}

/** Pure function. Whether a cell of the giant statue in the chapel is carved salt: the saint at scale 2, standing on the dais. @example greatStatueHit(47, 0, 10) // true (the body) @example greatStatueHit(47, 0, 22) // false */
export function greatStatueHit(u, v, h) {
  if (u < ALTAR.statue || u >= ALTAR.statue + 2 * ALTAR.scale || v < -2.5 * ALTAR.scale || v >= 2.5 * ALTAR.scale || h < daisH(u, v)) return false;
  return spriteHit(SPRITES.saint, v + 2.5 * ALTAR.scale, Math.max(0, h - 2), ALTAR.scale);
}

/**
 * Pure function. The block of an air cell of the cathedral part (nave, chapel, brine hall): chandeliers, statues, the altar and the hoard, lamps on the piers.
 *
 * @param {number} seed @param {number} u @param {number} v @param {number} h
 * @returns {string|null}
 * @example furnishing(1, ALTAR.u, 0, 2) // "carved_salt" (the altar)
 * @example furnishing(1, ALTAR.chest, 0, 2) // "salt_chest"
 * @example furnishing(1, 0, 0, 3) // null
 */
export function furnishing(seed, u, v, h) {
  for (const [cu, cv, ch, r] of CHANDELIERS) {
    const dx = u - cu, dz = v - cv, dy = h - ch;
    if (dy < -DROP || Math.abs(dx) > r + 1 || Math.abs(dz) > r + 1) continue;
    const key = chandelierKey(dx, dz, dy, r);
    if (key) return key;
  }
  const av = Math.abs(v);
  if (u >= ALTAR.u && u < ALTAR.u + 2 && av <= ALTAR.half) { if (h === ALTAR.top - 1 || h === ALTAR.top) return "carved_salt"; if (h === ALTAR.top + 1 && av === ALTAR.half) return "salt_crystal_lamp"; }
  if (u === ALTAR.chest && v === 0 && h === 2) return "salt_chest";
  if (u >= NAVE.first && u < NAVE.first + 6 * NAVE.bay) {
    if (statueHit(seed, u, v, h)) return "carved_salt";
    if (av === NAVE.w + 2 && nicheAlong(u) === 0 && h === 2 && !nicheStatue(seed, Math.floor((u - NAVE.first) / NAVE.bay), v > 0 ? 1 : -1)) return "salt_crystal_lamp"; // an empty niche keeps a lamp
  }
  if (u >= CHAPEL.u + 8 && greatStatueHit(u, v, h)) return "carved_salt";
  if (av === PIER_LAMP.v && h === PIER_LAMP.h && u >= NAVE.first && u <= NAVE.first + 6 * NAVE.bay && wrap(u - NAVE.first, NAVE.bay) === 0 && h < naveTop(av)) return "salt_crystal_lamp";
  return null;
}

/**
 * Pure function. The block of an air cell in a gallery: a rail on the floor along the middle (a cart now and then), a hanging lantern under every other frame's beam. Junctions and the
 * galleries' meeting with a room have none.
 *
 * @param {number} orient - 0..3, the frame's quarter turn (the world axis u lies along: even is x, odd is z)
 * @param {number} lat1 @param {number} lat2 - salt_geom.js galleryLat @param {number} u @param {number} v @param {number} h @param {number} roll - the cell's roll in [0, 1)
 * @returns {string|null}
 * @example galleryProp(0, 0, 127, -100, 0, 0, 0.5) // "mine_rail_x"
 * @example galleryProp(1, 0, 127, -100, 0, 0, 0.5) // "mine_rail_z"
 * @example galleryProp(0, 127, 0, -8, 70, 0, 0.5) // "mine_rail_z"
 * @example galleryProp(0, 0, 127, -97, 0, 3, 0.5) // null (a lantern hangs only at a frame's beam)
 */
export function galleryProp(orient, lat1, lat2, u, v, h, roll) {
  const G = GALLERY, eastWest = lat1 !== G.none, northSouth = lat2 !== G.none;
  if (eastWest === northSouth) return null;
  const lat = eastWest ? lat1 : lat2, along = eastWest ? u : v, alongX = eastWest === (orient % 2 === 0);
  if (lat !== 0) return null;
  if (h === 0) return roll < CART_ROLL && along % 7 === 0 ? "mine_cart" : alongX ? "mine_rail_x" : "mine_rail_z";
  if (h === G.height - 1 && along % (G.frame * LANTERN_EVERY) === 0) return "hang_lantern";
  return null;
}

/** Pure function. Whether the golem stands in this cell of the chapel (the cell of its spawn record). @example isGolemCell(GOLEM_AT[0], GOLEM_AT[1], 0) // true */
export const isGolemCell = (u, v, h) => u === GOLEM_AT[0] && v === GOLEM_AT[1] && h === 0;
