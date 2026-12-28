/**
 * Pure shapes of the Kettle Isles machines: the drawbridge in each of its steps, the arch of the tram rail, and the turntable room
 * turning. The generator draws step 0 of each; the machine code moves between steps. All numbers are world cells.
 */
import {KETTLE_BRIDGE, KETTLE_TRAM, KETTLE_ROTUNDA} from "../layouts.js";

/**
 * Pure function. Cells of the drawbridge at a step (0 raised, `steps` lowered). The span is 3 wide and swings about the hinge on its
 * south end through a quarter turn; `kind` 0 is the deck centre, 1 the side rails.
 *
 * @param {number} step - 0..KETTLE_BRIDGE.steps
 * @returns {Array<[number, number, number, number]>} [x, y, z, kind]
 *
 * @example bridgeCells(0).some(([x, y, z]) => x === 46 && y === 40 && z === -19) // true (standing on end)
 * @example bridgeCells(12).some(([x, y, z]) => x === 46 && y === 35 && z === -30) // true (lying flat)
 */
export function bridgeCells(step) {
  const {x, z0, length, y, steps} = KETTLE_BRIDGE, th = (step / steps) * (Math.PI / 2), seen = new Set(), out = [];
  for (let d = 0; d < length; d += 0.5) {
    const cy = y + Math.round(d * Math.cos(th)), cz = z0 - Math.round(d * Math.sin(th));
    for (let dx = -1; dx <= 1; dx++) {
      const key = `${x + dx},${cy},${cz}`;
      if (seen.has(key)) continue;
      seen.add(key); out.push([x + dx, cy, cz, dx === 0 ? 0 : 1]);
    }
  }
  return out;
}

/**
 * Pure function. Height of the tram rail's walking surface at x: a smooth arch between the two islands.
 *
 * @example trackY(KETTLE_TRAM.x0) // 36
 * @example trackY(135) > 40 // true
 */
export function trackY(x) {
  const {x0, x1, deckY, rise} = KETTLE_TRAM, t = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
  return deckY + rise * Math.sin(Math.PI * t) ** 1.2;
}

/**
 * Pure function. Where a cell offset from the turntable's centre goes after `turns` quarter turns clockwise (seen from above).
 * x east, z south, so east becomes south.
 *
 * @example rotateOffset(1, 0, 1) // [0, 1]
 * @example rotateOffset(2, 3, 4) // [2, 3]
 */
export function rotateOffset(dx, dz, turns) {
  let u = dx, v = dz;
  for (let i = ((turns % 4) + 4) % 4; i > 0; i--) [u, v] = [-v, u];
  return [u, v];
}

/** The turntable's cube: centre cell and half-extent (wall outer radius rounded up), y range. */
export const ROTUNDA_CUBE = {x: KETTLE_ROTUNDA.x, z: KETTLE_ROTUNDA.z, half: Math.ceil(KETTLE_ROTUNDA.outer), y0: KETTLE_ROTUNDA.floor, y1: KETTLE_ROTUNDA.floor + KETTLE_ROTUNDA.height};

/** Half width of a gangplank (3 wide), where a plank starts (the room's wall) and ends (the bridge pad, the catwalk), measured from the turntable's centre. */
const PLANK_HALF = 1, PLANK_FROM = 5, PLANK_TO = 12;

/**
 * Pure function. Whether a cell belongs to the turntable's foundation: the disc the room turns on, and four gangplanks (south to the
 * drawbridge pad, east to the catwalk, north and west dead ends) that meet the room's four door positions. Everything else round the
 * room is open water, so the only way from the bridge to the catwalk by land is through the room.
 *
 * @param {number} x - cell x
 * @param {number} z - cell z
 * @returns {boolean}
 *
 * @example turntableLand(46, -56) // true (the room)
 * @example turntableLand(46, -47) // true (south gangplank)
 * @example turntableLand(52, -48) // false (open water between the south and east planks)
 */
export function turntableLand(x, z) {
  const {x: cx, z: cz, outer} = KETTLE_ROTUNDA, dx = x - cx, dz = z - cz;
  if (dx * dx + dz * dz <= (outer + 0.5) ** 2) return true;
  const along = (a, b) => Math.abs(a) <= PLANK_HALF && Math.abs(b) >= PLANK_FROM && Math.abs(b) <= PLANK_TO;
  return along(dx, dz) || along(dz, dx);
}
