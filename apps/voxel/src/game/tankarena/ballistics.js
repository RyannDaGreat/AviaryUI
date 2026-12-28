/**
 * Ballistics of the Tank Arena: launch velocity from yaw, barrel angle and power; one flight step under gravity and wind; a traced flight
 * against the terrain and the tanks (the aim preview, the bots' aiming and the live shells all use these, so what the preview shows is what flies).
 * Units: blocks and seconds. Yaw 0 faces -z (as everywhere in the game); pitch is the barrel angle above the horizon.
 */

/** Gravity on a shell (blocks/s^2): lower than the player's, so a lob hangs long enough to follow with the camera. */
export const GRAVITY = 20;
/** Muzzle speed per power point (blocks/s): power 100 flies 60 blocks/s, a 45 degree range of 180 blocks (the arena is about 200 long). */
export const SPEED_PER_POWER = 0.6;
/** Flight step (s): at the fastest shell (about 100 blocks/s) a step covers under 0.9 blocks, so no one-block wall is skipped. */
export const STEP = 1 / 120;
/** A traced flight gives up after this many seconds (a shell fired straight up into a strong wind comes down long before). */
export const MAX_FLIGHT = 20;

/**
 * Pure function. The direction a barrel points: [x, y, z], unit length.
 *
 * @param {number} yaw @param {number} pitch - radians
 * @example aimDir(0, 0) // [-0, 0, -1]
 * @example aimDir(-Math.PI / 2, 0).map(v => Math.round(v)) // [1, 0, -0]
 */
export function aimDir(yaw, pitch) {
  const c = Math.cos(pitch);
  return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c];
}

/**
 * Pure function. Launch velocity of a shell.
 *
 * @param {number} yaw @param {number} pitch @param {number} power - 0..100
 * @param {number} [speedMul] - the weapon's speed factor
 * @returns {number[]} [vx, vy, vz]
 * @example launchVelocity(0, Math.PI / 2, 50).map(v => Math.round(v)) // [-0, 30, -0]
 */
export function launchVelocity(yaw, pitch, power, speedMul = 1) {
  const s = power * SPEED_PER_POWER * speedMul;
  return aimDir(yaw, pitch).map(v => v * s);
}

/**
 * Command (mutates `shot.pos` and `shot.vel`). One flight step: gravity and the wind (an acceleration) change the velocity, then it moves.
 *
 * @param {{pos: number[], vel: number[], gravity: number, wind: number}} shot - gravity and wind are the weapon's factors
 * @param {number[]} wind - [wx, wz] wind acceleration (blocks/s^2)
 * @param {number} dt
 */
export function stepFlight(shot, wind, dt) {
  shot.vel[0] += wind[0] * shot.wind * dt;
  shot.vel[1] -= GRAVITY * shot.gravity * dt;
  shot.vel[2] += wind[1] * shot.wind * dt;
  for (let i = 0; i < 3; i++) shot.pos[i] += shot.vel[i] * dt;
}

/**
 * Query (calls `solid` and `hitTank`). Traces a flight to its first hit.
 *
 * @param {number[]} pos - start
 * @param {number[]} vel - start velocity
 * @param {{gravity?: number, wind?: number}} factors - the weapon's factors
 * @param {number[]} wind - [wx, wz]
 * @param {(x: number, y: number, z: number) => boolean} solid - terrain test of a point
 * @param {(p: number[]) => number} hitTank - index of a tank the point is inside, or -1
 * @param {{maxTime?: number, floorY?: number, every?: number, until?: number, step?: number}} [o] - floorY: the flight ends below it; every:
 *   keep one point per this many seconds in `points`; until: stop keeping points after this many seconds; step: a coarser step for quick
 *   estimates (the bots' first search)
 * @returns {{pos: number[], t: number, tank: number, end: "ground"|"tank"|"lost", points: number[][], apex: number[]}}
 *
 * @example trace([0, 10, 0], [10, 0, 0], {}, [0, 0], (x, y) => y < 0, () => -1).end // "ground"
 */
export function trace(pos, vel, factors, wind, solid, hitTank, o = {}) {
  const shot = {pos: [...pos], vel: [...vel], gravity: factors.gravity ?? 1, wind: factors.wind ?? 1};
  const maxTime = o.maxTime ?? MAX_FLIGHT, floorY = o.floorY ?? -Infinity, every = o.every ?? Infinity, until = o.until ?? Infinity;
  const points = [[...pos]];
  const step = o.step ?? STEP;
  let apex = [...pos], nextKeep = every;
  for (let t = step; t <= maxTime; t += step) {
    stepFlight(shot, wind, step);
    const p = shot.pos;
    if (p[1] > apex[1]) apex = [...p];
    if (t >= nextKeep && t <= until) { points.push([...p]); nextKeep += every; }
    const tank = hitTank(p);
    if (tank >= 0) return {pos: [...p], t, tank, end: "tank", points, apex};
    if (solid(p[0], p[1], p[2])) return {pos: [...p], t, tank: -1, end: "ground", points, apex};
    if (p[1] < floorY) return {pos: [...p], t, tank: -1, end: "lost", points, apex};
  }
  return {pos: [...shot.pos], t: maxTime, tank: -1, end: "lost", points, apex};
}

/**
 * Pure function. A point inside an oriented tank box? The box: centre at floor level `c`, heading yaw, half length along the heading, half
 * width across, height up from the floor; `pad` grows it on every side.
 *
 * @example insideHull([0, 1, 0], [0, 0, 0], 0, {halfLen: 4.5, halfWid: 2.5, height: 3}) // true
 * @example insideHull([3, 1, 0], [0, 0, 0], 0, {halfLen: 4.5, halfWid: 2.5, height: 3}) // false  (yaw 0: the length runs along z)
 */
export function insideHull(p, c, yaw, hull, pad = 0) {
  const dx = p[0] - c[0], dz = p[2] - c[2], s = Math.sin(yaw), k = Math.cos(yaw);
  const across = dx * k - dz * s, along = dx * s + dz * k, up = p[1] - c[1];
  return Math.abs(across) <= hull.halfWid + pad && Math.abs(along) <= hull.halfLen + pad && up >= -pad && up <= hull.height + pad;
}

/**
 * Pure function. Distance from a point to an oriented tank box (0 inside).
 *
 * @example hullDistance([0, 1, 10], [0, 0, 0], 0, {halfLen: 4.5, halfWid: 2.5, height: 3}) // 5.5
 */
export function hullDistance(p, c, yaw, hull) {
  const dx = p[0] - c[0], dz = p[2] - c[2], s = Math.sin(yaw), k = Math.cos(yaw);
  const across = Math.abs(dx * k - dz * s) - hull.halfWid, along = Math.abs(dx * s + dz * k) - hull.halfLen, up = p[1] - c[1];
  const vy = up < 0 ? -up : up > hull.height ? up - hull.height : 0;
  return Math.hypot(Math.max(0, across), Math.max(0, along), vy);
}

/**
 * Pure function. The muzzle of a tank's barrel: the turret pivot (1.5 toward the bow, 2 up; vehicles/drive.js TURRET), the barrel base 1.3
 * forward of it and 0.55 up, then 4.4 along the aim.
 *
 * @param {{pos: number[], yaw: number, turretYaw: number, pitch: number}} t
 * @returns {number[]}
 * @example muzzleOf({pos: [0, 0, 0], yaw: 0, turretYaw: 0, pitch: 0}).map(v => Math.round(v * 10) / 10) // [0, 2.6, -7.2]
 */
export function muzzleOf(t) {
  const px = t.pos[0] - 1.5 * Math.sin(t.yaw), pz = t.pos[2] - 1.5 * Math.cos(t.yaw), d = aimDir(t.turretYaw, t.pitch);
  return [px - 1.3 * Math.sin(t.turretYaw) + d[0] * 4.4, t.pos[1] + 2.55 + d[1] * 4.4, pz - 1.3 * Math.cos(t.turretYaw) + d[2] * 4.4];
}
