/**
 * Aiming down the sights and shots that land where you aim.
 *
 * Right click raises a gun so its sight line (the top edge of the gun, from the rear to the muzzle) lies exactly on the view axis: you look
 * along the top of the gun, edge-on, and the muzzle tip sits on the screen centre. Shots start at the muzzle and fly to the point under the
 * crosshair (with the drop of a heavy shot worked out), so the hit lands on the sight at any range.
 *
 * Everything here is pure data and maths (no THREE, no game state) so the tests run in node.
 */

/** Hold yaw (degrees) that points an extruded gun icon's barrel (drawn toward the icon's right edge) straight along the view. */
const BARREL_ALONG_VIEW = 90;
/** Gap (blocks) between the eye and the rear end of a raised gun: far enough that the gun covers only a narrow strip under the crosshair. */
const REAR_GAP = 0.45;
/** A raised gun is seen end-on, so its thickness is all that shows under the crosshair: it is thinned to this share (a real gun is slim seen from behind; the extruded icon is several voxels thick so it looks solid from the side). */
export const SIGHT_THICKNESS = 0.3;
/** Where the shot leaves a raised gun, relative to the eye: blocks forward and below the view axis (the muzzle tip is on the axis). */
export const SIGHT_MUZZLE = {forward: 0.8, right: 0, down: 0.03};

/**
 * Pure function. The sight line of a gun icon: the topmost row that holds any voxel, and the leftmost and rightmost voxel columns
 * (the rear end and the muzzle; icons draw the barrel toward the right edge).
 *
 * @param {Uint8Array} mask - w * h, 1 where a voxel is (itemmesh.js `iconMask`), row 0 at the top
 * @param {number} w @param {number} h
 * @returns {{top: number, rear: number, front: number}} pixel units: `top` is the row index (its top edge is the sight line), `front` is exclusive
 * @throws {Error} for an empty mask (a gun without pixels has no sight)
 *
 * @example
 *   // a 4 x 3 icon: a barrel on row 1 from column 0 to 3, a grip below at column 1
 *   sightLine(new Uint8Array([0,0,0,0, 1,1,1,1, 0,1,0,0]), 4, 3) // {top: 1, rear: 0, front: 4}
 */
export function sightLine(mask, w, h) {
  let top = -1, rear = w, front = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!mask[y * w + x]) continue;
    if (top < 0) top = y;
    rear = Math.min(rear, x); front = Math.max(front, x + 1);
  }
  if (top < 0) throw new Error("sightLine: the icon has no voxels");
  return {top, rear, front};
}

/**
 * Pure function. The offset from a hold pose to the raised pose: added to the pose (hand.js adds `use` offsets while the right button is
 * down), it turns the barrel straight along the view and moves the gun so its sight line runs through the eye.
 *
 * In the hand's pivot space a gun icon of `size` blocks, held at its grip [gx, gy] (share of the icon, x from the left, y from the top), has
 * its sight line at height size * (gy - top / cells) and its rear end at size * (rear / cells - gx) along the barrel. Turned by the yaw
 * BARREL_ALONG_VIEW the barrel runs along -z, so the grip goes to x = 0, y = -(sight height), z = -(REAR_GAP + rear distance).
 *
 * @param {{pos: number[], rot: number[], size: number, grip: number[]}} pose - hand.js POSES entry (pos in camera space, rot in degrees)
 * @param {{top: number, rear: number}} sight - from sightLine
 * @param {number} cells - icon pixels per side
 * @returns {{pos: number[], rot: number[]}} offsets in the format of a pose's `use`
 *
 * @example
 *   // a 16-pixel gun 0.5 blocks wide, held at the middle of its left quarter; sight on row 4, rear at column 2
 *   adsOffset({pos: [0.3, -0.3, -0.66], rot: [-4, 112, 0], size: 0.5, grip: [0.25, 0.75]}, {top: 4, rear: 2}, 16)
 *   // {pos: [-0.3, 0.05, 0.1475], rot: [4, -22, 0]} (the grip lands at [0, -0.25, -0.5125])
 */
export function adsOffset(pose, sight, cells) {
  const sightHeight = pose.size * (pose.grip[1] - sight.top / cells);
  const rearBehindGrip = pose.size * (pose.grip[0] - sight.rear / cells);
  const target = [0, -sightHeight, -(REAR_GAP + rearBehindGrip)];
  return {pos: target.map((v, i) => v - pose.pos[i]), rot: [0 - pose.rot[0], BARREL_ALONG_VIEW - pose.rot[1], 0 - pose.rot[2]]};
}

/**
 * Pure function. The direction to launch a shot from `from` so that it passes through `to`, flying at `speed` and falling at `gravity`
 * (the flatter of the two arcs). Without gravity it is the straight line. Null when `to` is out of reach at that speed.
 *
 * Launch angle θ above the horizontal, for horizontal distance d, rise h, speed v and gravity g:
 *   tan θ = (v² - √(v⁴ - g·(g·d² + 2·h·v²))) / (g·d)
 *
 * @param {number[]} from - [x, y, z] blocks
 * @param {number[]} to - [x, y, z] blocks
 * @param {number} speed - blocks per second
 * @param {number} gravity - blocks per second squared (0 for none)
 * @returns {number[]|null} unit [x, y, z]
 *
 * @example ballisticAim([0, 0, 0], [0, 0, -10], 50, 0) // [0, 0, -1]
 * @example ballisticAim([0, 0, 0], [0, 0, -30], 70, 5)[1].toFixed(4) // "0.0153": a little up, to fall onto the target
 * @example ballisticAim([0, 0, 0], [0, 0, -500], 10, 10) // null: too far for that speed
 */
export function ballisticAim(from, to, speed, gravity) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
  const flat = Math.hypot(dx, dz), len = Math.hypot(dx, dy, dz);
  if (len === 0) throw new Error("ballisticAim: from and to are the same point");
  if (!gravity || flat === 0) return [dx / len, dy / len, dz / len];
  const v2 = speed * speed, disc = v2 * v2 - gravity * (gravity * flat * flat + 2 * dy * v2);
  if (disc < 0) return null;
  const theta = Math.atan((v2 - Math.sqrt(disc)) / (gravity * flat)), c = Math.cos(theta);
  return [dx / flat * c, Math.sin(theta), dz / flat * c];
}

/**
 * Pure function. Where a shot leaves the gun: between the hip muzzle and the raised muzzle by `raised` (0 at the hip, 1 aimed down the sights).
 *
 * @param {number[]} eye - [x, y, z]
 * @param {number[]} dir - unit view direction
 * @param {{right: number[], up: number[]}} axes - unit right and up of the view (military/data.js `viewAxes`)
 * @param {{forward: number, right: number, down: number}} hip - muzzle offsets at the hip, blocks
 * @param {number} raised - 0..1
 * @returns {number[]} [x, y, z]
 *
 * @example muzzleAt([0, 0, 0], [0, 0, -1], {right: [1, 0, 0], up: [0, 1, 0]}, {forward: 0.6, right: 0.2, down: 0.1}, 1) // [0, -0.03, -0.8]
 */
export function muzzleAt(eye, dir, {right, up}, hip, raised) {
  const mix = (a, b) => a + (b - a) * raised;
  const f = mix(hip.forward, SIGHT_MUZZLE.forward), r = mix(hip.right, SIGHT_MUZZLE.right), d = mix(hip.down, SIGHT_MUZZLE.down);
  return eye.map((v, i) => v + dir[i] * f + right[i] * r - up[i] * d);
}

/** Farthest the aim point is looked for along the view (blocks). Past it a shot flies straight along the view: at that range the gap between the muzzle and the eye bends the shot by less than a tenth of a degree. */
export const AIM_REACH = 200;

/**
 * Query. The point under the crosshair: the first block or creature on the view ray, or the point AIM_REACH ahead.
 *
 * @param {{world: {raycast: Function}, mobs: {rayHit: Function}}} game
 * @param {number[]} eye @param {number[]} dir - unit
 * @returns {number[]} [x, y, z]
 */
export function aimPoint(game, eye, dir) {
  const block = game.world.raycast(eye, dir, AIM_REACH), reach = block ? block.t : AIM_REACH;
  const mob = game.mobs.rayHit(eye, dir, reach), t = mob ? mob.t : reach;
  return eye.map((v, i) => v + dir[i] * t);
}
