/**
 * The Spire City of the Ember Spires (ember_spires.js): one at the middle of every lens, as pure functions of the seed and a position, so every window of the world draws its own part of the same
 * city (decorate.js slab independence). Cells are in the city's own frame: `dx`, `dz` blocks from the middle cell's centre, `y` blocks over the sea (SEA_Y).
 *
 *  - The Great Spire: a tower of black glass from the sea bed to the roof's lower half, thick at the foot, with glowing seams, and a crown of lamps on top that shows from across the cavern.
 *  - The foot island: a disc of basalt brick round the Great Spire's foot, and a causeway running out over the lava from it. Three updrafts rise from the island (spire_vent blocks): stand in
 *    one and the heat carries you up to the deck (updraft.js).
 *  - The deck: a ring of brick round the Great Spire, 30 blocks over the sea, with a rope rail. Three huts stand on it (one is the smithy: a forge, an anvil, a chimney with a lamp on top),
 *    and the fire-folk camp.
 *  - The satellites: six thin spires on a ring, each with a round platform near the height of the deck, joined to the deck by a rope bridge (planks, rails, lamps on posts).
 */
import {hash3, rand01} from "../../noise.js";

/** Hash salts of a city's heading and of its satellites. */
const SALT = {heading: 9701, top: 9702};
const TAU = Math.PI * 2;
/**
 * The Great Spire: its radius at some heights (y over the sea, radius in blocks) joined by straight lines, the height of its top, the gap between two bands of glowing seam (blocks), and the crown
 * (radius of the bowl and its rim, the height of the lamp over the top).
 */
export const GREAT = {profile: [[-45, 11], [0, 8.5], [30, 6], [55, 3.8], [68, 2.2]], top: 70, seam: 9, crown: {bowl: 2.6, rim: 3.6, lamp: 3}};
/** The foot island: radius, the lowest and highest y (the walking height is `top + 1`), and the width of the low wall round its edge. */
export const FOOT = {radius: 26, low: -4, top: 2, wall: 1};
/** The causeway: half width, its length from the island's edge, its low and high y (the walking surface is `top + 1`), the gap between its pillars and lamp posts, and how far (degrees) its heading may swing off the middle of a gap between two satellites (the six satellites stand at 30 + 60k degrees, so the causeway runs out at 60k degrees plus or minus the swing and never meets one). */
export const CAUSEWAY = {half: 2, length: 80, low: 0, top: 2, pillarGap: 10, postGap: 8, swing: 10};
/** The updrafts: the ring they stand on (radius), their angles (degrees), the radius of a column of rising air, and where the lift starts and stops (y over the sea). */
export const UPDRAFT = {ring: 21, angles: [0, 120, 240], radius: 1.9, from: 3, to: 34};
/** The deck: the y of its two layers (the walking surface is `high + 1`), its outer radius, and the rail's radius. */
export const DECK = {low: 30, high: 31, radius: 19, rail: 18.5, gap: 0.42};
/** The huts: how many (angles in degrees; the second is the smithy), the radius of their centres, the half width of a hut (5 cells across) and the height of its wall. */
export const HUTS = {angles: [60, 180, 300], smithy: 1, ring: 11, half: 2, wall: 4, chimney: 11};
/** The satellites: how many, the ring they stand on, the radius of a platform, least and most height of a platform over the sea, their spire's radius at the foot and at the top. */
export const SATELLITES = {count: 6, ring: 40, platform: 5, tops: [27, 35], foot: 5, tip: 2.4};
/** The bridges: the half width of the planks, the half width of the rail (the rail stands on the plank's edge cells beyond the planks), the gap between two posts. */
export const BRIDGE = {plank: 1, rail: 2, post: 6};

/**
 * Pure function. The block key of a spire of the region round a city, or of the Great Spire's shaft: a band of magma rock every GREAT.seam blocks of height, obsidian between.
 *
 * @param {number} y - whole blocks (over the sea for the city, the world's y for a region: the bands only need to repeat)
 * @returns {string}
 * @example spireKey(5) // "obsidian"
 * @example spireKey(18) // "magmarock"
 */
export const spireKey = y => y % GREAT.seam === 0 ? "magmarock" : "obsidian";

/** Pure function. A number blended along a polyline of [x, value] points: the value at x (held flat past the ends). @example along([[0, 0], [10, 5]], 5) // 2.5 */
export function along(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) if (x <= points[i][0]) { const [x0, v0] = points[i - 1], [x1, v1] = points[i]; return v0 + (v1 - v0) * (x - x0) / (x1 - x0); }
  return points[points.length - 1][1];
}

/**
 * Pure function. The radius of the Great Spire at a height. @param {number} y - blocks over the sea @returns {number}
 * @example greatRadius(0) // 8.5
 * @example greatRadius(70) // 2.2
 */
export const greatRadius = y => along(GREAT.profile, y);

/**
 * Pure function. The city of a lens: the heading of its causeway, and its satellites (angle in radians, height of the platform).
 *
 * @param {number} h - the lens's hash
 * @returns {{causeway: number, causeCos: number, causeSin: number, satellites: {a: number, top: number, cos: number, sin: number, x: number, z: number}[]}} (the cosines and sines are kept so that a cell costs no trigonometry)
 * @example cityOf(7).satellites.length // 6
 */
export function cityOf(h) {
  const roll = k => rand01(hash3(h, SALT.top, k, 0));
  const gap = Math.floor(rand01(hash3(h, SALT.heading, 0, 0)) * SATELLITES.count), swing = (rand01(hash3(h, SALT.heading, 1, 0)) - 0.5) * 2 * CAUSEWAY.swing, causeway = (gap * 360 / SATELLITES.count + swing) * Math.PI / 180, satellite = k => {
    const a = (30 + 60 * k) * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    return {a, cos, sin, x: SATELLITES.ring * cos, z: SATELLITES.ring * sin, top: Math.round(SATELLITES.tops[0] + roll(k) * (SATELLITES.tops[1] - SATELLITES.tops[0]))};
  };
  return {causeway, causeCos: Math.cos(causeway), causeSin: Math.sin(causeway), satellites: Array.from({length: SATELLITES.count}, (_, k) => satellite(k))};
}

/** Pure function. The cell of a point at an angle (degrees) and radius from the middle. @example polarCell(0, 21) // {x: 21, z: 0} */
export const polarCell = (deg, r) => ({x: Math.round(r * Math.cos(deg * Math.PI / 180)), z: Math.round(r * Math.sin(deg * Math.PI / 180))});

/** Pure function. The cells of the three updraft blocks (on the foot island). @example updraftCells()[0] // {x: 21, z: 0} */
const UPDRAFT_CELLS = UPDRAFT.angles.map(a => polarCell(a, UPDRAFT.ring));
export const updraftCells = () => UPDRAFT_CELLS;

/**
 * Pure function. Whether a point (dx, dz) lies in one of the updraft columns (across only: the caller checks the height).
 *
 * @param {number} dx @param {number} dz @returns {boolean}
 * @example inUpdraft(21, 0) // true
 * @example inUpdraft(0, 0) // false
 */
export const inUpdraft = (dx, dz) => updraftCells().some(c => Math.hypot(dx - c.x, dz - c.z) <= UPDRAFT.radius);

/** Pure function. A hut: its centre cell, its door's side (a unit step away from the middle of the city, along the longer axis: the door opens onto the wide part of the deck, the other side is a narrow gap between the hut and the Great Spire) and whether it is the smithy. @example hutsOf()[1].smithy // true */
const HUT_LIST = HUTS.angles.map((a, k) => {
  const c = polarCell(a, HUTS.ring), step = Math.abs(c.x) >= Math.abs(c.z) ? [Math.sign(c.x), 0] : [0, Math.sign(c.z)];
  return {...c, door: step, smithy: k === HUTS.smithy};
});
export const hutsOf = () => HUT_LIST;

/**
 * Pure function. The block key of a cell of a hut (walls, roof, door, windows, the lamp, the smithy's fittings and chimney), or null. `dx`, `dz` are the cell relative to the hut's centre.
 *
 * @param {{door: number[], smithy: boolean}} hut @param {number} dx @param {number} dz @param {number} y - over the sea
 * @returns {string|null}
 * @example hutBlock({door: [0, -1], smithy: false}, 2, 0, 33) // "basalt_brick" (a wall)
 * @example hutBlock({door: [0, -1], smithy: false}, 0, -2, 32) // null (the door)
 * @example hutBlock({door: [0, -1], smithy: true}, -1, -1, 32) // "forge"
 */
export function hutBlock(hut, dx, dz, y) {
  const h = HUTS.half, rel = y - DECK.high - 1, ax = Math.abs(dx), az = Math.abs(dz), edge = Math.max(ax, az);
  if (ax > h || az > h) return null;
  if (hut.smithy && dx === -1 && dz === -1 && rel >= HUTS.wall) return y <= DECK.high + 1 + HUTS.chimney ? "basalt_brick" : y === DECK.high + 2 + HUTS.chimney ? "emberlamp" : null; // the chimney
  if (rel === HUTS.wall) return "basalt_brick"; // the roof
  if (rel < 0 || rel > HUTS.wall) return null;
  if (edge < h) {
    if (hut.smithy && rel === 0) { if (dx === -1 && dz === -1) return "forge"; if (dx === 1 && dz === -1) return "anvil"; if (dx === 1 && dz === 1) return "crate"; if (dx === -1 && dz === 1) return "barrel"; }
    return rel === HUTS.wall - 1 && dx === 0 && dz === 0 ? "emberlamp" : null;
  }
  const door = dx === hut.door[0] * h && dz === hut.door[1] * h;
  if (door && rel < 2) return null;
  return rel === 2 && (dx === 0 || dz === 0) && !door && (ax === h) !== (az === h) ? "emberlamp" : "basalt_brick"; // a lamp in a window on the other three sides
}

/**
 * Pure function. The block key of a cell of the Great Spire, or null: obsidian with bands and cracks of magma rock, a glowing foot, and the crown.
 *
 * @param {number} dx @param {number} dz @param {number} y - over the sea
 * @returns {string|null}
 * @example greatBlock(0, 0, 10) // "obsidian"
 * @example greatBlock(0, 0, 0) // "magmarock" (a seam)
 * @example greatBlock(20, 0, 10) // null
 */
export function greatBlock(dx, dz, y) {
  const d = Math.hypot(dx, dz), c = GREAT.crown;
  if (y > GREAT.top) {
    const rel = y - GREAT.top;
    if (rel === 1) return d <= c.rim ? (d >= c.bowl ? "obsidian" : "magmarock") : null;
    if (rel === 2) return d >= c.bowl && d <= c.rim && (Math.round(dx) % 2 === 0 && Math.round(dz) % 2 === 0) ? "obsidian" : d < 1 ? "emberlamp" : null;
    return rel <= c.lamp && d < 1 ? "emberlamp" : null;
  }
  if (d > greatRadius(y)) return null;
  const angle = Math.atan2(dz, dx), crack = Math.floor((angle / TAU + 1) * 10 + y * 0.12) % 4 === 0 && d > greatRadius(y) - 1.2;
  return y % GREAT.seam === 0 || crack || y < FOOT.top + 1 ? "magmarock" : "obsidian";
}

/**
 * Pure function. The block key of a cell of a satellite spire and its platform, or null.
 *
 * @param {number} dx @param {number} dz - the cell relative to the satellite's axis @param {number} y @param {number} top - the platform's height
 * @returns {string|null}
 * @example satelliteBlock(0, 0, 10, 30) // "obsidian"
 * @example satelliteBlock(4, 0, 30, 30) // "basalt_brick" (the platform)
 */
export function satelliteBlock(dx, dz, y, top) {
  const d = Math.hypot(dx, dz);
  if (y > top + 2) return null;
  if (y >= top - 1 && y <= top) return d <= SATELLITES.platform ? "basalt_brick" : null;
  if (y === top + 1) return d > SATELLITES.platform - 0.8 && d <= SATELLITES.platform ? (Math.round(dx) % 2 === 0 && Math.round(dz) % 2 === 0 ? "basalt_brick" : "rope_rail") : null;
  if (y === top + 2) return d > SATELLITES.platform - 0.8 && d <= SATELLITES.platform && Math.round(dx) % 4 === 0 && Math.round(dz) % 4 === 0 ? "lantern_paper_red" : null;
  const r = along([[-45, SATELLITES.foot], [top - 2, SATELLITES.tip]], y);
  return d <= r ? (y % GREAT.seam === 0 ? "magmarock" : "obsidian") : null;
}

/**
 * Pure function. The block key of a cell of the rope bridge from the deck's edge to a satellite along its angle `a`, or null. `along` is blocks from the middle along the bridge, `across` blocks to the side.
 *
 * @param {number} alongR - blocks from the city's middle along the bridge (the caller turns the cell into (alongR, across))
 * @param {number} across - blocks to the side @param {number} y @param {number} top - height of the satellite's platform
 * @returns {string|null}
 * @example bridgeBlock(20, 0, 31, 30) // "bridge_plank" (the deck height at 20 blocks out, just past the deck's edge)
 * @example bridgeBlock(20, 0, 40, 30) // null
 */
export function bridgeBlock(alongR, across, y, top) {
  const from = DECK.radius, to = SATELLITES.ring - SATELLITES.platform;
  if (alongR < from || alongR > to) return null;
  const level = Math.round(DECK.high + (top - 1 - DECK.high) * (alongR - from) / (to - from)), a = Math.abs(across);
  if (a <= BRIDGE.plank) return y === level ? "bridge_plank" : null;
  if (a <= BRIDGE.rail) return y === level + 1 ? (Math.round(alongR) % BRIDGE.post === 0 ? "basalt_brick" : "rope_rail") : y === level + 2 && Math.round(alongR) % BRIDGE.post === 0 ? "lantern_paper_red" : null;
  return null;
}

/**
 * Pure function. The block key of a cell of the foot island and its low wall, the deck and its rail, or null.
 *
 * @param {number} dx @param {number} dz @param {number} y
 * @returns {string|null}
 * @example islandBlock(15, 5, 1) // "basalt_brick"
 * @example islandBlock(0, 19, 32) // "rope_rail" (the rail at the deck's edge)
 */
export function islandBlock(dx, dz, y) {
  const d = Math.hypot(dx, dz);
  if (d <= FOOT.radius && y >= FOOT.low && y <= FOOT.top) return y === FOOT.top && updraftCells().some(c => c.x === Math.round(dx) && c.z === Math.round(dz)) ? "spire_vent" : "basalt_brick";
  if (d > FOOT.radius - FOOT.wall && d <= FOOT.radius && y === FOOT.top + 1 && Math.round(dx + dz) % 2 === 0) return "basalt_brick";
  if (d <= DECK.radius && d >= greatRadius(y) - 0.5 && (y === DECK.low || y === DECK.high)) return "basalt_brick";
  if (d <= DECK.radius - 3 && d >= greatRadius(DECK.low) && y === DECK.low - 1) return "basalt_brick";
  if (d > DECK.rail && d <= DECK.radius && y === DECK.high + 1) {
    const angle = Math.atan2(dz, dx), landing = UPDRAFT.angles.some(a => Math.abs(Math.atan2(Math.sin(angle - a * Math.PI / 180), Math.cos(angle - a * Math.PI / 180))) < DECK.gap);
    return landing ? null : "rope_rail";
  }
  return null;
}

/**
 * Pure function. The block key of a cell of the causeway, its pillars and lamp posts, or null. `along` is blocks from the island's edge outward, `across` blocks to the side.
 *
 * @param {number} alongR - blocks from the middle of the city along the causeway @param {number} across @param {number} y
 * @returns {string|null}
 * @example causewayBlock(30, 0, 2) // "basalt_brick"
 * @example causewayBlock(30, 5, 2) // null
 */
export function causewayBlock(alongR, across, y) {
  const from = FOOT.radius - 1, to = FOOT.radius + CAUSEWAY.length, a = Math.abs(across);
  if (alongR < from || alongR > to) return null;
  if (a <= CAUSEWAY.half && y >= CAUSEWAY.top - 1 && y <= CAUSEWAY.top) return "basalt_brick";
  if (a <= 1 && y < CAUSEWAY.top - 1 && Math.abs(alongR - CAUSEWAY.pillarGap * Math.round(alongR / CAUSEWAY.pillarGap)) <= 1) return "basalt_brick";
  if (a === CAUSEWAY.half + 1 && Math.round(alongR) % CAUSEWAY.postGap === 0) return y === CAUSEWAY.top + 1 ? "basalt_brick" : y === CAUSEWAY.top + 2 ? "lantern_paper_red" : null;
  return null;
}

/** The farthest a cell of the city can be from its middle (blocks): the end of the causeway. */
export const CITY_REACH = FOOT.radius + CAUSEWAY.length + 2;

/**
 * Pure function. The block key of a cell of the Spire City in its own frame, or null: the whole city. `city` is `cityOf(h)`.
 *
 * @param {ReturnType<typeof cityOf>} city @param {number} dx @param {number} dz @param {number} y - blocks over the sea
 * @returns {string|null}
 * @example cityBlock(cityOf(1), 0, 0, 10) // "obsidian" (the Great Spire)
 * @example cityBlock(cityOf(1), 15, 5, 1) // "basalt_brick" (the foot island)
 */
export function cityBlock(city, dx, dz, y) {
  const d = Math.hypot(dx, dz);
  if (d <= GREAT.crown.rim + 0.5 || d <= greatRadius(Math.min(y, GREAT.top))) { const k = greatBlock(dx, dz, y); if (k) return k; }
  if (d <= FOOT.radius) { const k = islandBlock(dx, dz, y); if (k) return k; }
  if (d <= DECK.radius + 1 && y >= DECK.low - 1 && y <= DECK.high + 1) { const k = islandBlock(dx, dz, y); if (k) return k; }
  if (d <= HUTS.ring + 4 && y > DECK.high && y <= DECK.high + 2 + HUTS.chimney + 2) for (const hut of hutsOf()) { const k = hutBlock(hut, dx - hut.x, dz - hut.z, y); if (k) return k; }
  for (const s of city.satellites) {
    const k = satelliteBlock(dx - s.x, dz - s.z, y, s.top);
    if (k) return k;
    const alongR = dx * s.cos + dz * s.sin, across = -dx * s.sin + dz * s.cos;
    if (alongR > 0) { const b = bridgeBlock(alongR, across, y, s.top); if (b) return b; }
  }
  const alongC = dx * city.causeCos + dz * city.causeSin, acrossC = -dx * city.causeSin + dz * city.causeCos;
  return alongC > 0 ? causewayBlock(alongC, acrossC, y) : null;
}
