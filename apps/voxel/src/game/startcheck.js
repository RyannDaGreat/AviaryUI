/**
 * The checks of a start (a demo's, or a Places arrival), as pure functions of a block reader: used by the game (arrival.js, so Places arrivals clear their view), by tests/demos.cjs (browser, live world), tests/demos_node.mjs and tests/places_node.mjs (node, generated world).
 *
 * A start passes when
 *  - the camera looks at the demo's subject (`subject.at` in src/game/demos.js): the point is inside the view frustum, near enough and not hidden behind blocks;
 *    or, for a demo with `subject.open` (a cavern), most view rays run a long way without hitting anything solid;
 *  - the player stands on solid ground (or flies on purpose), with no lava, missing floor or drop of more than MAX_STEP_DOWN blocks within AHEAD blocks ahead;
 *  - no solid block fills the way straight ahead at eye height within WALL_NEAR blocks (not hugging a wall).
 */
import {requireFinite} from "./finite.js";

/** Blocks ahead that must be safe, and the biggest step down that is still a safe step. */
export const AHEAD = 6, MAX_STEP_DOWN = 2;
/** Straight ahead at eye height, a solid block nearer than this is a wall in the face. */
export const WALL_NEAR = 2.5;
/** A subject farther than this (blocks) is not "in view" in any useful sense; a demo may set a shorter `subject.within`. */
export const SUBJECT_FAR = 160;
/** The subject counts as in view when its angle off the view axis is under this share of the half field of view (the rest is the screen edge, covered by the hotbar and bars). */
export const VIEW_SHARE = 0.85;
/** An open view: this many rays across OPEN_SPAN radians, the share of them that must run OPEN_RAY_LENGTH blocks free. */
export const OPEN_RAYS = 9, OPEN_SPAN = 1.2, OPEN_SHARE = 0.5, OPEN_RAY_LENGTH = 14;
/** The size (blocks) of a subject that hides itself: a block of the subject nearer than the point itself by up to this is not "in front of" it. */
export const SUBJECT_SIZE = 3;
/** How far down (blocks) the floor is searched below the feet. */
const FLOOR_SEARCH = 24;

/**
 * Pure function. The unit view direction for a yaw (0 looks toward -z, positive turns left) and a pitch (positive looks up).
 *
 * @param {number} yaw @param {number} pitch - radians
 * @returns {number[]} [x, y, z]
 * @example forward(0, 0) // [-0, 0, -1]
 */
export const forward = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

/**
 * Query (reads blocks). The distance along a ray to the first solid block, or null when none within `range`. Voxel walk; every solid block counts as a full cube.
 *
 * @param {(x: number, y: number, z: number) => boolean} solid
 * @param {number[]} origin @param {number[]} dir - unit
 * @param {number} range
 * @returns {number|null}
 */
export function rayDistance(solid, origin, dir, range) {
  requireFinite("rayDistance", ...origin, ...dir, range); // an infinite range ends only at a hit, a NaN position never
  let x = Math.floor(origin[0]), y = Math.floor(origin[1]), z = Math.floor(origin[2]);
  const step = dir.map(d => d > 0 ? 1 : d < 0 ? -1 : 0), tDelta = dir.map(d => d === 0 ? Infinity : Math.abs(1 / d));
  const frac = (o, s) => s > 0 ? 1 - (o - Math.floor(o)) : o - Math.floor(o);
  const tMax = origin.map((o, i) => dir[i] === 0 ? Infinity : frac(o, step[i]) * tDelta[i]);
  let t = 0;
  while (t <= range) {
    if (solid(x, y, z)) return t;
    if (tMax[0] < tMax[1] && tMax[0] < tMax[2]) { x += step[0]; t = tMax[0]; tMax[0] += tDelta[0]; }
    else if (tMax[1] < tMax[2]) { y += step[1]; t = tMax[1]; tMax[1] += tDelta[1]; }
    else { z += step[2]; t = tMax[2]; tMax[2] += tDelta[2]; }
  }
  return null;
}

/**
 * Query (reads blocks). Checks one start.
 *
 * @param {object} o
 * @param {(x: number, y: number, z: number) => number} o.getBlock - block id at integer cell
 * @param {Array<{solid: boolean, liquid: (string|null)}>} o.blocks - block table by id
 * @param {number[]} o.feet - [x, y, z] of the feet
 * @param {number} o.eyeHeight - blocks above the feet
 * @param {number} o.yaw @param {number} o.pitch - radians
 * @param {boolean} [o.flying] - the demo starts in flight on purpose (no ground needed, no drop or missing floor flagged; lava still is)
 * @param {boolean} [o.onGround] - known from the running game (omit in node: the floor under the feet is checked instead)
 * @param {{at?: number[], open?: boolean, length?: number, within?: number, size?: number}|undefined} o.subject - `length`: how far (blocks) an open view must run free (default OPEN_RAY_LENGTH)
 * @param {number} o.fov - vertical field of view, degrees @param {number} o.aspect - width over height
 * @param {number} [o.dropAhead] - missing floor and drops are only flagged within this many blocks ahead (a viewpoint on a cliff keeps its drop farther out); lava is flagged within AHEAD always
 * @returns {{problems: string[], ahead: Array<string|number>, subject?: object, openShare?: number}}
 */
export function checkStart({getBlock, blocks, feet, eyeHeight, yaw, pitch, flying = false, onGround, subject, fov, aspect, dropAhead = AHEAD}) {
  const info = id => (id > 0 ? blocks[id] : null);
  const solid = (x, y, z) => !!info(getBlock(Math.floor(x), Math.floor(y), Math.floor(z)))?.solid;
  const liquidAt = (x, y, z) => info(getBlock(Math.floor(x), Math.floor(y), Math.floor(z)))?.liquid ?? null;
  const [fx, fy, fz] = feet, eye = [fx, fy + eyeHeight, fz], problems = [], out = {problems, ahead: []};

  // ground
  if (!flying && onGround === false) problems.push("not on the ground after the start");
  if (!flying && !solid(fx, fy - 0.1, fz)) problems.push("no solid block under the feet");

  // ahead on the ground: lava, missing floor, step down
  const dirX = -Math.sin(yaw), dirZ = -Math.cos(yaw), floorY = Math.floor(fy + 0.01);
  for (let d = 1; d <= AHEAD; d++) {
    const x = fx + dirX * d, z = fz + dirZ * d;
    let top = null;
    for (let y = floorY + 3; y >= floorY - FLOOR_SEARCH; y--) { const b = info(getBlock(Math.floor(x), y, Math.floor(z))); if (b && (b.solid || b.liquid)) { top = y; break; } }
    const lava = liquidAt(x, fy + 0.1, z) === "lava" || liquidAt(x, fy + 1.1, z) === "lava" || (top !== null && liquidAt(x, top, z) === "lava");
    const drop = top === null ? Infinity : floorY - (top + 1);
    out.ahead.push(top === null ? "void" : lava ? "lava" : drop);
    if (lava) problems.push(`lava ${d} blocks ahead`);
    else if (flying || d > dropAhead) continue; // a flyer does not fall
    else if (top === null) problems.push(`no floor ${d} blocks ahead`);
    else if (drop > MAX_STEP_DOWN) problems.push(`drop of ${drop} blocks ${d} blocks ahead`);
  }

  // a wall in the face
  const wall = rayDistance(solid, eye, [dirX, 0, dirZ], WALL_NEAR);
  if (wall !== null) problems.push(`solid wall ${wall.toFixed(1)} blocks straight ahead`);

  // the subject
  const look = forward(yaw, pitch);
  if (!subject) problems.push("demo has no `subject` in demos.js");
  else if (subject.open) {
    const openLength = subject.length ?? OPEN_RAY_LENGTH;
    let free = 0;
    for (let i = 0; i < OPEN_RAYS; i++) if (rayDistance(solid, eye, forward(yaw + (i / (OPEN_RAYS - 1) - 0.5) * OPEN_SPAN, pitch), openLength) === null) free++;
    out.openShare = +(free / OPEN_RAYS).toFixed(2);
    if (free / OPEN_RAYS < OPEN_SHARE) problems.push(`view is not open: only ${free} of ${OPEN_RAYS} rays run ${openLength} blocks free`);
  } else {
    const [sx, sy, sz] = subject.at, dx = sx - eye[0], dy = sy - eye[1], dz = sz - eye[2], dist = Math.hypot(dx, dy, dz);
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const dYaw = Math.abs(wrap(Math.atan2(-dx, -dz) - yaw)), dPitch = Math.abs(Math.atan2(dy, Math.hypot(dx, dz)) - pitch);
    const halfV = fov * Math.PI / 360, halfH = Math.atan(Math.tan(halfV) * aspect), ahead = dx * look[0] + dy * look[1] + dz * look[2] > 0;
    out.subject = {dist: +dist.toFixed(1), dYaw: +dYaw.toFixed(2), dPitch: +dPitch.toFixed(2), halfH: +halfH.toFixed(2), halfV: +halfV.toFixed(2)};
    if (dist > (subject.within ?? SUBJECT_FAR)) problems.push(`subject ${dist.toFixed(0)} blocks away (limit ${subject.within ?? SUBJECT_FAR})`);
    if (!ahead || dYaw > halfH * VIEW_SHARE || dPitch > halfV * VIEW_SHARE) problems.push(`subject outside the view (yaw off ${dYaw.toFixed(2)} of ${halfH.toFixed(2)}, pitch off ${dPitch.toFixed(2)} of ${halfV.toFixed(2)})`);
    const hit = rayDistance(solid, eye, [dx / dist, dy / dist, dz / dist], dist);
    if (hit !== null && hit < dist - (subject.size ?? SUBJECT_SIZE)) { out.subject.blockedAt = +hit.toFixed(1); problems.push(`subject hidden: a block ${hit.toFixed(1)} blocks away stands in front of it (${dist.toFixed(0)})`); }
  }
  return out;
}
