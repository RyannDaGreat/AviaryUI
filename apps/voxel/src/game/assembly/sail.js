/**
 * Sails for block-built boats: a mast is a column of logs or fence posts at least MAST_MIN tall, and a sail is cloth blocks beside it, inside the mast's height and within SAIL_REACH
 * of it. The wind pushes the hull along its heading by the sail area, as much as the weight allows: a raft with one small sail creeps, a light hull with a big sail runs.
 * A sail pushes from behind and from the side (a reach); a boat cannot sail straight into the wind, it has to tack. Pure functions here; the boat's controller (boat.js) applies them.
 */

/** A mast is at least this many blocks tall; a sail cell is within this many blocks (sideways) of the mast. */
export const MAST_MIN = 3, SAIL_REACH = 3;
/** Push per unit of sail area per unit of hull weight per unit of wind speed (blocks per second squared), and the share of the push a boat gets from a wind blowing across it (a beam reach). */
export const SAIL_GAIN = 0.045, BEAM_SHARE = 0.55;
/** The rudder: yaw rate (radians per second) per block per second of speed, at most RUDDER_MAX, when A or D is held. */
export const RUDDER_GAIN = 0.12, RUDDER_MAX = 0.5;

/**
 * Pure function. The area of the sails in a hull: the cloth blocks (`isCloth`) that stand beside a mast (`isMast`): in a column of at least MAST_MIN mast blocks, at heights inside
 * the mast, and within SAIL_REACH sideways. Each cloth block counts once.
 *
 * @param {Iterable<number[]>} cells - [x, y, z, id] of every block of the hull
 * @param {(id: number) => boolean} isMast
 * @param {(id: number) => boolean} isCloth
 * @returns {number} cloth blocks that catch wind
 *
 * @example (() => { const mast = id => id === 1, cloth = id => id === 2, cells = [[0, 0, 0, 1], [0, 1, 0, 1], [0, 2, 0, 1], [1, 1, 0, 2], [1, 2, 0, 2], [5, 1, 0, 2]]; return sailArea(cells, mast, cloth); })() // 2: the far cloth is not beside the mast
 * @example (() => { const mast = id => id === 1, cloth = id => id === 2; return sailArea([[0, 0, 0, 1], [0, 1, 0, 1], [1, 1, 0, 2]], mast, cloth); })() // 0: a post two blocks tall is not a mast
 */
export function sailArea(cells, isMast, isCloth) {
  const masts = new Map(), cloth = [];
  for (const [x, y, z, id] of cells) {
    if (isMast(id)) { const key = `${x},${z}`; if (!masts.has(key)) masts.set(key, []); masts.get(key).push(y); }
    else if (isCloth(id)) cloth.push([x, y, z]);
  }
  const spans = [];
  for (const [key, ys] of masts) {
    ys.sort((a, b) => a - b);
    let start = ys[0], prev = ys[0];
    const close = () => { if (prev - start + 1 >= MAST_MIN) spans.push({x: Number(key.split(",")[0]), z: Number(key.split(",")[1]), lo: start, hi: prev}); };
    for (const y of ys.slice(1)) { if (y !== prev + 1) { close(); start = y; } prev = y; }
    close();
  }
  return cloth.filter(([x, y, z]) => spans.some(m => y >= m.lo && y <= m.hi && Math.hypot(x - m.x, z - m.z) <= SAIL_REACH)).length;
}

/**
 * Pure function. The push of the wind on a sailing hull, along its heading.
 *
 * @param {number} area - sail area (blocks of cloth)
 * @param {number} mass - weight of the hull (hull.js units)
 * @param {number[]} wind - [vx, vz] the wind blows toward, blocks per second
 * @param {number} yaw - heading (yaw 0 faces -z, positive turns toward -x)
 * @returns {number} acceleration along the heading, blocks per second squared (0 when the wind comes from ahead)
 *
 * @example sailPush(4, 10, [0, -5], 0) // 0.9: running before the wind (heading -z, wind toward -z)
 * @example sailPush(4, 10, [0, 5], 0) // 0: the wind blows against the heading
 * @example sailPush(4, 10, [5, 0], 0) // 0.495: wind across the boat gives a share of it
 */
export function sailPush(area, mass, wind, yaw) {
  const speed = Math.hypot(wind[0], wind[1]);
  if (area <= 0 || speed === 0) return 0;
  const along = (wind[0] * -Math.sin(yaw) + wind[1] * -Math.cos(yaw)) / speed; // 1 running, 0 across, -1 head to wind
  const across = Math.sqrt(1 - along * along);
  const lift = Math.max(0, along) + BEAM_SHARE * across * (along >= 0 ? 1 : 1 + along); // a beam reach pushes; closer to the wind it fades to nothing
  return SAIL_GAIN * (area / Math.max(mass, 1)) * 10 * speed * lift;
}

/**
 * Pure function. How fast the rudder turns a moving hull: the yaw rate for the turn key (-1 left, 1 right: D turns toward negative yaw, as the oars do).
 *
 * @param {number} speed - blocks per second along the heading
 * @param {number} key - -1, 0 or 1 (A, none, D)
 * @returns {number} radians per second to add to the turn rate
 *
 * @example rudderRate(2, 1) // -0.24
 * @example rudderRate(0, 1) // 0 (no way on, no steering)
 */
export function rudderRate(speed, key) {
  return 0 - key * Math.min(RUDDER_MAX, RUDDER_GAIN * Math.abs(speed));
}
