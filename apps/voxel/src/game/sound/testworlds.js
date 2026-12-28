/**
 * Small synthetic worlds for testing the acoustics (node and browser): each is a `getBlock(x, y, z)` function plus a good
 * listener position. Ground is at y = 29 (surface block), so a standing head is near y = 31.6.
 */
import {ID} from "../blocks.js";

const GROUND = 29;

/** Pure function. Deterministic hash of three integers to [0, 1). @example hash3(1, 2, 3) === hash3(1, 2, 3) // true */
export const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Query. A flat meadow: grass to y = GROUND, nothing above. */
export function meadow() {
  return {name: "meadow", head: [0.5, GROUND + 2.6, 0.5], get: (x, y) => (y <= GROUND ? ID.grass : 0)};
}

/** Query. A snow field. */
export function snowField() {
  return {name: "snow field", head: [0.5, GROUND + 2.6, 0.5], get: (x, y) => (y <= GROUND ? ID.snow : 0)};
}

/** Query. A cave: solid stone everywhere except an open box `w` x `h` x `w` blocks (the listener is in the middle of its floor). */
export function cave(w = 12, h = 6, name = "cave", stone = ID.stone) {
  const half = w / 2;
  return {name, head: [0.5, GROUND + 1.6, 0.5], get: (x, y, z) => (y >= GROUND && y < GROUND + h && Math.abs(x) <= half && Math.abs(z) <= half ? 0 : stone)};
}

/** Query. A great hall built of stone bricks: `w` wide, `l` long, `h` tall, with a brick floor. */
export function hall(w = 14, l = 24, h = 9) {
  return {name: "castle hall", head: [0.5, GROUND + 1.6, 0.5], get: (x, y, z) => (y >= GROUND && y < GROUND + h && Math.abs(x) <= w / 2 && z >= -l / 2 && z <= l / 2 ? 0 : ID.stone_brick)};
}

/** Query. A small wooden room (4 x 3 x 5 inside) standing on grass, with a window-sized hole nowhere: fully closed. */
export function smallRoom() {
  const inside = (x, y, z) => x >= -2 && x <= 1 && z >= -2 && z <= 2 && y >= GROUND + 1 && y <= GROUND + 3;
  const box = (x, y, z) => x >= -3 && x <= 2 && z >= -3 && z <= 3 && y >= GROUND && y <= GROUND + 4;
  return {name: "small wooden room", head: [0.5, GROUND + 2.6, 0.5], get: (x, y, z) => (inside(x, y, z) ? 0 : box(x, y, z) ? ID.oak_planks : y <= GROUND ? ID.grass : 0)};
}

/** Query. A forest: grass ground, trunks on a loose grid, leaf canopy at 5..8 blocks up with gaps. */
export function forest() {
  return {name: "forest", head: [0.5, GROUND + 2.6, 0.5], get: (x, y, z) => {
    if (y <= GROUND) return ID.grass;
    const cx = Math.floor((x + 100) / 4), cz = Math.floor((z + 100) / 4), tree = hash3(cx, 0, cz) < 0.55;
    const tx = cx * 4 - 100 + 2, tz = cz * 4 - 100 + 2;
    if (tree && x === tx && z === tz && y <= GROUND + 7) return ID.oak_log;
    if (tree && y > GROUND + 4 && y <= GROUND + 8 && Math.hypot(x - tx, z - tz) < 2.6 && hash3(x, y, z) < 0.85) return ID.oak_leaves;
    return 0;
  }};
}

/** Query. Two stone rooms side by side sharing a wall of `thickness` blocks, the source room to the +x side. The listener is in room A (x < 0). */
export function twoRooms(thickness = 1, door = false) {
  const roomA = (x, y, z) => x >= -9 && x <= -1 && Math.abs(z) <= 4 && y >= GROUND && y < GROUND + 4;
  const roomB = (x, y, z) => x >= -1 + thickness + 1 && x <= 8 + thickness && Math.abs(z) <= 4 && y >= GROUND && y < GROUND + 4;
  const doorway = (x, y, z) => door && x > -1 && x <= -1 + thickness + 1 && Math.abs(z - 2) <= 0 && y >= GROUND && y < GROUND + 2;
  return {name: `two rooms (wall ${thickness}${door ? ", door" : ""})`, head: [-5.5, GROUND + 1.6, 0.5], get: (x, y, z) => (roomA(x, y, z) || roomB(x, y, z) || doorway(x, y, z) ? 0 : ID.stone)};
}
