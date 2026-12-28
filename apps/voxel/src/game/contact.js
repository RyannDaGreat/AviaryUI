/**
 * Contact between creatures and the player: their bodies never overlap, for every kind, on the ground, in water and in the air.
 * mobs.js `update` calls `keepApart` for each creature right after its AI step, so no AI has to know about it: a creature that steers
 * into the player stops at the player's surface and slides round it; one that cannot move (a wall behind it) pushes the player back.
 * Bodies are the boxes of physics.js ({x, y, z} bottom centre, w width and depth, h height); the footprint is taken as a circle of radius w / 2.
 */
import {moveAxis} from "./physics.js";

/** Blocks of air kept between two bodies that rest against each other, so rounding never leaves them inside each other. */
export const CONTACT_GAP = 0.02;
/** Blocks per second a creature pressed against the player slides sideways at least: straight behind a player it would otherwise stay pinned there. */
const SLIDE_SPEED = 1.5;
/** Horizontal distance (blocks) below which the direction between two bodies is not defined: the push goes along the player's view then. */
const SAME_SPOT = 1e-6;

/**
 * Pure function. The distance between the middles of two bodies when they touch.
 *
 * @param {{w: number}} a @param {{w: number}} b
 * @returns {number}
 * @example contactDistance({w: 0.9}, {w: 0.6}) // 0.75 (a cavefin against the player)
 */
export const contactDistance = (a, b) => (a.w + b.w) / 2;

/**
 * Pure function. How deep a creature body sits in a player body, or null when they do not overlap: the footprints (circles of radius w / 2)
 * must overlap and so must the height ranges, so a flyer above a player's head or a fish under a swimmer is no contact.
 *
 * @param {{x: number, y: number, z: number, w: number, h: number}} c - the creature's body
 * @param {{x: number, y: number, z: number, w: number, h: number, yaw: number}} p - the player; yaw 0 looks toward -z
 * @returns {{nx: number, nz: number, depth: number}|null} nx, nz: unit direction from the player to the creature; depth in blocks
 * @example penetration({x: 0, y: 0, z: -0.5, w: 0.9, h: 0.6}, {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0}) // {nx: 0, nz: -1, depth: 0.25}
 * @example penetration({x: 0, y: 3, z: -0.5, w: 0.9, h: 0.6}, {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0}) // null (flying over the head)
 * @example penetration({x: 0, y: 0, z: 0, w: 0.9, h: 0.6}, {x: 0, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0}).nz // -1 (on the same spot: pushed out in front)
 */
export function penetration(c, p) {
  if (c.y >= p.y + p.h || p.y >= c.y + c.h) return null;
  const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz), depth = contactDistance(c, p) - d;
  if (depth <= 0) return null;
  if (d < SAME_SPOT) return {nx: -Math.sin(p.yaw), nz: -Math.cos(p.yaw), depth};
  return {nx: dx / d, nz: dz / d, depth};
}

/**
 * Command. Moves a creature out of the player's body (see `penetration`) and turns its velocity from into the player to along the surface.
 * The creature moves first, stopped by walls like any move; what it cannot move is pushed onto the player through `pushPlayer`. A creature in
 * "dormant" state (a boss statue) does not move at all: the player gives way.
 *
 * @param {object} world - for the wall checks of physics.js
 * @param {{body: object, state: string, id: number}} m - body gets x, z and vx, vz changed
 * @param {{x: number, y: number, z: number, w: number, h: number, yaw: number}} p
 * @param {((dx: number, dz: number) => void)|null} pushPlayer - moves the player by (dx, dz) blocks; null when the player is not simulated here (online)
 * @returns {boolean} whether the bodies overlapped
 */
export function keepApart(world, m, p, pushPlayer) {
  const b = m.body, hit = penetration(b, p);
  if (!hit) return false;
  const {nx, nz} = hit, want = hit.depth + CONTACT_GAP;
  let moved = 0;
  if (m.state === "dormant") moved = 0;
  else if (b.noclip) { b.x += nx * want; b.z += nz * want; moved = want; }
  else { const mx = moveAxis(world, b, 0, nx * want), mz = moveAxis(world, b, 2, nz * want); moved = mx * nx + mz * nz; }
  const left = want - moved;
  if (left > CONTACT_GAP && pushPlayer) pushPlayer(-nx * left, -nz * left);
  const into = b.vx * nx + b.vz * nz;
  if (into < 0) {
    b.vx -= into * nx; b.vz -= into * nz;
    const tx = -nz, tz = nx, along = b.vx * tx + b.vz * tz, side = along === 0 ? (m.id % 2 ? 1 : -1) : Math.sign(along), more = Math.max(0, SLIDE_SPEED - Math.abs(along));
    b.vx += tx * side * more; b.vz += tz * side * more;
  }
  return true;
}
