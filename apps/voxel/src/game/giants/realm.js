/**
 * The cloud realm at the top of the generated beanstalk: a small island of solid cloud with a giant's castle of white plaster, a throne with a giant
 * on it, a golden harp, two vault chests, and a roost where the golden goose lives. The island itself (a disc of cloud blocks) is drawn by kind.js
 * from `ISLAND`; everything on it is a drawing list (ops.js) in a frame whose origin is the foot of the stalk (the stem cell (0, 0)), turned by the
 * site's rot. `L` is the y of the cloud surface (the standing height is L + 1). Every block is an ordinary craftable one, or a block of giants/blocks.js.
 */
import {ID} from "../blocks.js";
import {hash3, rng} from "../noise.js";
import {rotateOffset} from "../structures/kit.js";
import {makeOps, frame} from "./ops.js";
import {drawShell, armchair, SEAT_TOP} from "./hall.js";
import {disc} from "./yard.js";
import {worldPlan, GIANT_RADIUS} from "./people.js";

/** How far over the ground the cloud surface is: about 75 s of climbing at the player's climb speed (3.4 blocks/s). */
export const REALM_OVER = 260;
/** The island: radius, its greatest depth (blocks under the surface, at the middle), and the height of the rim of clouds round its edge and its width. */
export const ISLAND = {radius: 44, depth: 9, rim: 2, rimWidth: 2};
/** The castle: the middle of its shell in the frame (u, v), its size, and the door (facing the stalk). */
const CASTLE = {at: [0, -27], halfU: 15, halfV: 13, wall: 2, wallH: 18, pitch: 0.5, doorU: [-3, 2], doorH: 11,
  windows: {longAt: [-9, -3, 3], frontAt: [-12, 8]}, beams: [-6, 6], lamps: []};
/** The throne's front edge (v, the chair looks south), the harp's plinth and the chests' dais (local u, v). */
const THRONE_FRONT = -29, HARP_AT = [-10, -33], DAIS = [8, -36, 13, -34];
/** The goose's roost: middle (u, v), radius of its hay wall, and the goose's spot. */
const ROOST = {at: [26, 6], radius: 5, goose: [26, 6]};
/** Clouds that bump up on the island: how many, radius range, and the ring they stand in (blocks from the stalk). */
const BUMPS = {count: 6, radius: [3, 6], near: 16, far: 38};

/**
 * Pure function. The drawing frame of a realm: the ops list for a site (`site.x`, `site.z` the stalk's stem cell, `site.realmY` the cloud surface).
 * Nothing is memoized here; kind.js keeps the list per site.
 *
 * @param {{x: number, z: number, realmY: number, rot: number, seed: number}} site
 * @returns {{list: Array, spawns: Array}}
 */
export function realmOps(site) {
  const L = site.realmY, ops = makeOps(), f = frame(ops, site.x, site.z, site.rot), turn = (du, dv) => rotateOffset(du, dv, site.rot), rnd = rng(hash3(site.seed, 1, 1, 6));
  const white = (x, y, z) => (hash3(site.seed, x, y, z) % 7 ? ID.plaster_white : ID.polished);
  // a path to the door, bumps of cloud
  f.box(-3, L, CASTLE.at[1] + CASTLE.halfV + 1, 2, L, -2, ID.stone_brick);
  for (let i = 0; i < BUMPS.count; i++) {
    const a = rnd() * Math.PI * 2, d = BUMPS.near + rnd() * (BUMPS.far - BUMPS.near), r = BUMPS.radius[0] + Math.floor(rnd() * (BUMPS.radius[1] - BUMPS.radius[0] + 1));
    const [cx, cz] = f.at(Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d));
    if (Math.abs(Math.cos(a) * d) < CASTLE.halfU + r && Math.sin(a) * d < -2) continue; // not inside the castle
    disc(ops, cx, cz, r, L + 1, L + 1, ID.cloud_block); disc(ops, cx, cz, r * 0.6, L + 2, L + 2, ID.cloud_block);
  }
  // the castle
  const c = f.sub(CASTLE.at[0], CASTLE.at[1], 2);
  drawShell(c, L, CASTLE, {brick: white, floor: ID.polished, roof: ID.shingle_red, trim: ID.polished, glass: ID.glass_amber});
  armchair(f.sub(0, THRONE_FRONT, 2), L);
  for (const u of [-13, 13]) { f.box(u, L + 1, -34, u, L + 12, -34, ID.pillar); f.put(u, L + 13, -34, ID.emberlamp); }
  f.box(-6, L + 1, -17, -4, L + 4, -17, ID.bookshelf); f.box(4, L + 1, -17, 6, L + 4, -17, ID.bookshelf);
  // the harp on a plinth in a gold-lit alcove
  const [hu, hv] = HARP_AT;
  f.box(hu - 1, L + 1, hv - 1, hu + 1, L + 3, hv + 1, ID.polished);
  f.put(hu, L + 4, hv, ID.giant_harp);
  f.box(hu - 2, L + 1, hv - 2, hu - 2, L + 8, hv - 2, ID.plaster_yellow); f.box(hu + 2, L + 1, hv - 2, hu + 2, L + 8, hv - 2, ID.plaster_yellow);
  f.box(hu - 2, L + 9, hv - 2, hu + 2, L + 9, hv - 2, ID.plaster_yellow);
  // the chests on a dais
  const [d0, e0, d1, e1] = DAIS;
  f.box(d0, L + 1, e0, d1, L + 1, e1, ID.plaster_yellow);
  f.put(d0 + 1, L + 2, e0 + 1, ID.vault_chest); f.put(d1 - 1, L + 2, e0 + 1, ID.vault_chest);
  // the roost: a wall of hay round a thatched floor
  const [rx, rz] = f.at(...ROOST.at);
  disc(ops, rx, rz, ROOST.radius, L + 1, L + 1, ID.hay_bale, ROOST.radius - 1.2);
  disc(ops, rx, rz, ROOST.radius - 1.2, L, L, ID.thatch);
  // the people
  const sitHips = [0, THRONE_FRONT - 5];
  f.spawn("giant_reader", sitHips[0], L + 1, sitHips[1] + 8, {plan: worldPlan([{path: [sitHips], face: [0, 1], act: "sit", seat: SEAT_TOP, over: 1, from: 0, to: 1}], f.at, turn, L), radius: GIANT_RADIUS});
  f.spawn("golden_goose", ROOST.goose[0], L + 1, ROOST.goose[1], {radius: GIANT_RADIUS});
  return ops;
}
