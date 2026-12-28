/**
 * The Great Beast of the Rib Halls (rib_halls.js): the skeleton and the body of something the size of a hill, lying on its back over the lava sea. Every function here is pure, a function of
 * the seed and a position, so every window of the world draws its own part of the same beast (decorate.js slab independence).
 *
 * The beast lives in its own frame: `u` runs along the spine (the skull at +u, the tail at -u), `v` across it, and `y` is blocks over the sea (SEA_Y). Its middle is the middle of the lens.
 *
 *  - The spine road: a road of bone, ROAD_HALF * 2 + 1 wide, over the lava on vertebra pillars from the sea bed. It runs from the tail tip to the skull and tapers over the tail.
 *  - The ribs: a pair every RIB_GAP blocks, springing from the road's edge, bowing out and arching over to the breastbone, a ridge of bone along the top of the nave.
 *  - The lungs (a pair) and the stomach: hollow shells of sinew on the sea side of the ribs, each with a door onto the road.
 *  - The heart: a mass of glowing red tissue on a dais at the middle of the road, with the aorta up to the ridge and an artery out to each side.
 *  - The skull: a dome of bone at the head of the road with two glowing eyes and a mouth full of teeth you walk in through.
 */
import {hash3, rand01} from "../../noise.js";

/** Hash salt of a beast's heading. */
const SALT_HEADING = 9601;
/** The beat of the heart: seconds from one thump to the next, and the share of that which the beast is open to attack after a thump (see `exposed`). */
export const BEAT = {period: 2.6, exposed: 0.45};
/** The road: half width (cells either side of the axis), its two layers (y of the lowest and highest solid cell), the first and last u, and where the tail starts to taper. */
export const ROAD = {half: 4, low: 4, high: 5, tail: -92, skull: 86, taper: -56};
/** The ribs: the gap between pairs, the u of the farthest pair, the half thickness along u, the ellipse of the upper arch (centre y, half width, half height), the tuck under it (the centre's v, half width, half height), the thickness of the bone. */
export const RIBS = {gap: 7, last: 56, along: 1.2, mid: 14, arch: [17, 16], tuck: [5, 12, 8], bone: 1.5};
/** The ridge along the top of the nave: the u it spans, its half width and its y range. */
export const RIDGE = {from: -58, to: 60, half: 1.2, low: 29, high: 31, nodeGap: 14};
/** The vertebra pillars: every this many blocks along u, half thick along u and across. */
export const PILLARS = {gap: 8, along: 1.5, across: 1.6};
/** The heart: its middle (y), half sizes (u, v, y), the dais radius, and the rim of the dais. */
export const HEART = {y: 13, size: [4, 4, 5.5], dais: 8, rim: [7, 8], pedestal: 1.3};
/** The organs: centre u, centre |v| (a lung stands on each side, the stomach on the +v side only), the half sizes (u, v, y), the centre's y, the thickness of the wall, the door (half width along u, v from and to, the y range). */
export const ORGANS = {
  lung: {u: -26, v: 10.5, size: [11, 5.5, 8], y: 11, wall: 1.8, sides: [-1, 1]},
  stomach: {u: 26, v: 10.5, size: [12, 5.5, 8], y: 11, wall: 1.8, sides: [1]},
  door: {along: 2, v: [4.5, 8], y: [6, 10]},
};
/** The skull: its centre (u, y), half sizes (u, v, y), the wall, the eyes (centre u, |v|, y, radius of the socket, radius of the glow), the mouth (the last u of it, half width, y range), the teeth (gap, the length of an upper and a lower one) and the |v| of the outer pillars. The face looks down the road, toward the heart: the road runs in at the mouth. */
export const SKULL = {u: 72, y: 17, size: [14, 13, 14], wall: 2.2, eye: {u: 62, v: 6.5, y: 23, socket: 3.2, glow: 1.6}, mouth: {u: 64, half: 6, y: [6, 13]}, teeth: {gap: 3, up: 3, down: 2}, pillarV: 8};

/**
 * Pure function. The heading of the beast of a lens, in radians: its skull points this way.
 *
 * @param {number} h - the lens's hash
 * @returns {number}
 * @example beastHeading(7) >= 0 // true
 */
export const beastHeading = h => rand01(hash3(h, SALT_HEADING, 0, 0)) * 2 * Math.PI;

/**
 * Pure function. A world offset from the heart's middle as the beast's own (u, v).
 *
 * @param {number} dx @param {number} dz - blocks east and south of the middle @param {number} heading
 * @returns {{u: number, v: number}}
 * @example beastFrame(10, 0, 0) // {u: 10, v: -0}
 * @example beastFrame(0, 5, Math.PI / 2).u // 5 (the beast points south: u runs south)
 */
export const beastFrame = (dx, dz, heading) => ({u: dx * Math.cos(heading) + dz * Math.sin(heading), v: -dx * Math.sin(heading) + dz * Math.cos(heading)});

/**
 * Pure function. Where in its cycle the heart is at a time: seconds since the last thump, 0 up to BEAT.period.
 *
 * @param {number} now - seconds on the wall clock @returns {number}
 * @example sinceThump(2.6 * 10 + 0.5) // 0.5 (within rounding)
 */
export const sinceThump = now => ((now % BEAT.period) + BEAT.period) % BEAT.period;

/**
 * Pure function. Whether the beast is open to attack: the first part of the beat, just after a thump.
 *
 * @param {number} now - seconds on the wall clock @returns {boolean}
 * @example exposed(2.6 * 4 + 0.1) // true
 * @example exposed(2.6 * 4 + 2) // false
 */
export const exposed = now => sinceThump(now) < BEAT.period * BEAT.exposed;

/** Pure function. Half the width of the road at u: wide to the head of the tail, then thinning to 1 at the tip. @example roadHalf(0) // 4 @example roadHalf(-92) // 1 */
export const roadHalf = u => u >= ROAD.taper ? ROAD.half : Math.round(1 + (ROAD.half - 1) * Math.max(0, (u - ROAD.tail) / (ROAD.taper - ROAD.tail)));

/** Pure function. Whether a rib pair stands at u (within its thickness): the pairs are RIB_GAP apart, half a gap off the heart so the heart has room. @example ribAt(3.5) // true @example ribAt(0) // false */
export function ribAt(u) {
  const centre = RIBS.gap / 2 + RIBS.gap * Math.round((u - RIBS.gap / 2) / RIBS.gap);
  return Math.abs(centre) <= RIBS.last && Math.abs(u - centre) <= RIBS.along;
}

/**
 * Pure function. Whether a cell (v across, y over the sea) is bone of a rib: the upper arch and the tuck under it, a half ellipse each, plus the foot that joins the road.
 *
 * @param {number} v @param {number} y
 * @returns {boolean}
 * @example ribSolid(17, 14) // true (the widest point)
 * @example ribSolid(0, 30) // true (the crown, under the ridge)
 * @example ribSolid(0, 20) // false (the nave is open)
 */
export function ribSolid(v, y) {
  const a = Math.abs(v), h = y - RIBS.mid, [archA, archB] = RIBS.arch, [tuckV, tuckA, tuckB] = RIBS.tuck;
  if (h >= 0) return Math.abs(Math.hypot(a / archA, h / archB) - 1) * archB <= RIBS.bone;
  if (a >= tuckV && h >= -tuckB && Math.abs(Math.hypot((a - tuckV) / tuckA, h / tuckB) - 1) * tuckB <= RIBS.bone) return true;
  return a >= ROAD.half + 0.5 && a <= tuckV + 1.5 && y >= ROAD.low && y <= ROAD.high + 1; // the foot, on the edge of the road
}

/** Pure function. Whether a point is inside an ellipsoid (centre c, half sizes s), as a share: 0 at the middle, 1 at the surface. @example ellipsoid([1, 0, 0], [0, 0, 0], [2, 2, 2]) // 0.5 */
export const ellipsoid = (p, c, s) => Math.hypot((p[0] - c[0]) / s[0], (p[1] - c[1]) / s[1], (p[2] - c[2]) / s[2]);

/**
 * Pure function. Whether a cell is a wall cell of an organ's shell (a hollow ellipsoid of the given spec at one side), and not in its door.
 *
 * @param {number} u @param {number} v @param {number} y @param {{u: number, v: number, size: number[], y: number, wall: number}} o @param {number} side - 1 or -1 (which side of the road)
 * @returns {boolean}
 * @example organShell(-26, 10.5, 4, ORGANS.lung, 1) // true (the floor of the lung)
 * @example organShell(-26, 10.5, 12, ORGANS.lung, 1) // false (inside, open)
 */
export function organShell(u, v, y, o, side) {
  const f = ellipsoid([u, v * side, y], [o.u, o.v, o.y], o.size);
  if (f > 1 || (1 - f) * Math.min(...o.size) > o.wall) return false;
  const d = ORGANS.door;
  return !(Math.abs(u - o.u) <= d.along && Math.abs(v) >= d.v[0] && Math.abs(v) <= d.v[1] && y >= d.y[0] && y <= d.y[1]);
}

/**
 * Pure function. The block key of a cell of the skull (shell, floor, eyes, teeth), or null.
 *
 * @param {number} u @param {number} v @param {number} y
 * @returns {string|null}
 * @example skullBlock(72, 0, 4) // "bone_block" (the floor of the skull)
 * @example skullBlock(72, 0, 12) // null (the hollow)
 * @example skullBlock(81, 6.5, 23) // "heart_tissue" (the glow of an eye)
 */
export function skullBlock(u, v, y) {
  const s = SKULL, f = ellipsoid([u, v, y], [s.u, 0, s.y], s.size), flat = Math.hypot((u - s.u) / s.size[0], v / s.size[1]);
  const eye = Math.hypot(u - s.eye.u, Math.abs(v) - s.eye.v, y - s.eye.y);
  if (eye <= s.eye.glow) return "heart_tissue";
  if (eye <= s.eye.socket) return null;
  const m = s.mouth;
  if (u <= m.u && Math.abs(v) <= m.half && y >= m.y[0] && y <= m.y[1]) {
    const upper = y >= m.y[1] - s.teeth.up && Math.round(v) % s.teeth.gap === 0, lower = y <= m.y[0] + s.teeth.down && (Math.round(v) + 1) % s.teeth.gap === 0;
    return u >= m.u - 4 && (upper || lower) ? "bone_block" : null;
  }
  if (flat <= 1 && y >= ROAD.low && y <= ROAD.high) return "bone_block";
  return f <= 1 && (1 - f) * s.size[1] <= s.wall && y > ROAD.high ? "bone_block" : null;
}

/**
 * Pure function. The block key of a cell of the Great Beast in its own frame, or null: the whole skeleton, the organs and the heart. `y` is blocks over the sea.
 * Pillars under the road go down to wherever the caller stops (the sea bed): the caller writes them over lava, never over rock.
 *
 * @param {number} u @param {number} v @param {number} y
 * @returns {string|null}
 * @example beastBlock(10, 0, 4) // "bone_block" (the road)
 * @example beastBlock(0, 0, 13) // "heart_tissue" (the middle of the heart)
 * @example beastBlock(10, 8, 4) // null (lava, between the road and the ribs)
 * @example beastBlock(3.5, 17, 14) // "bone_block" (a rib, at its widest)
 */
export function beastBlock(u, v, y) {
  if (u < ROAD.tail || u > ROAD.skull + 16 || Math.abs(v) > 26 || y > 40) return null;
  const a = Math.abs(v), d = Math.hypot(u, v);
  if (u >= SKULL.u - SKULL.size[0] && u <= SKULL.u + SKULL.size[0]) { const k = skullBlock(u, v, y); if (k) return k; }
  // the heart, its pedestal, the aorta and the arteries
  if (ellipsoid([u, v, y], [0, 0, HEART.y], HEART.size) <= 1) return "heart_tissue";
  if (a <= HEART.pedestal && Math.abs(u) <= HEART.pedestal && y >= ROAD.high + 1 && y < HEART.y - 4) return "sinew";
  if (a <= 1 && Math.abs(u) <= 1 && y > HEART.y + 4 && y < RIDGE.low) return "sinew";
  if (Math.abs(u) <= 1 && a >= HEART.size[1] - 1 && a <= RIBS.arch[0] && Math.abs(y - (HEART.y + 1 + 5 * Math.sin(Math.PI * (a - HEART.size[1]) / (RIBS.arch[0] - HEART.size[1])))) <= 1) return "sinew";
  // the dais and its rim (the rim leaves the road open)
  if (d <= HEART.dais && y >= ROAD.low && y <= ROAD.high) return "bone_block";
  if (d >= HEART.rim[0] && d <= HEART.rim[1] && y === ROAD.high + 1 && a > ROAD.half) return "bone_block";
  // the organs
  for (const o of [ORGANS.lung, ORGANS.stomach]) for (const side of o.sides) if (organShell(u, v, y, o, side)) return "sinew";
  // the road, and the pillars under it
  if (a <= roadHalf(u) && u >= ROAD.tail && u <= SKULL.u - 4) { if (y >= ROAD.low && y <= ROAD.high) return "bone_block"; }
  const pillarU = Math.abs(u - PILLARS.gap * Math.round(u / PILLARS.gap)) <= PILLARS.along, pillarV = a <= PILLARS.across || (u > SKULL.u - SKULL.size[0] && Math.abs(a - SKULL.pillarV) <= PILLARS.across); // the skull stands on four more pillars
  if (y < ROAD.low && pillarU && pillarV && u >= ROAD.tail + 4 && u <= SKULL.u + SKULL.size[0] - 2) return "bone_block";
  // the tail: small posts on the edge of the road
  if (u < RIBS.last + 4 - 2 * RIBS.last && y > ROAD.high && y <= ROAD.high + 3 && a === roadHalf(u) + 1 && Math.round(u) % 6 === 0) return "bone_block";
  // the ribs, the ridge and its glowing nodes
  if (ribAt(u) && ribSolid(v, y)) return "bone_block";
  if (u >= RIDGE.from && u <= RIDGE.to && a <= RIDGE.half && y >= RIDGE.low && y <= RIDGE.high) return Math.round(u) % RIDGE.nodeGap === 0 && y === RIDGE.low ? "heart_tissue" : "bone_block";
  return null;
}
