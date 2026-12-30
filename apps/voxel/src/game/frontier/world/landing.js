/**
 * The landing of a grove: the clearing at the edge of a town's trees where the woodcutters keep their axes (a rack) and stack the logs they cut (a rick). The groves lie 20 to 170 blocks from the
 * workshop (measured over the four sims: tests/rig_wood.mjs), and a stretch of work is 65 to 86 seconds, so an axe kept at the workshop door could not be fetched and brought back in the same stretch.
 * The landing is a frontage (rigthings.js: the side it faces and the doorstep cell) found once for a grove from the ground: toward the town from the trees nearest to it, flat, dry, off every road,
 * clear of every cell a tree of the grove can fill (woods.js footprint).
 *
 * Glossary: landing = the frontage of a grove; strip = the cells along the landing's frontage that the rack and the rick use, and the row in front of them where people stand.
 * Every distance and count below not taken from the game is invented and not approved by the owner.
 */
import {footprint} from "./woods.js";

/** Unit vectors, by the side a frontage faces, of the direction OUT (toward the town) and ALONG the frontage (as rigthings.js). */
const FACING = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]}, ALONG = {n: [1, 0], s: [1, 0], e: [0, 1], w: [0, 1]};
/** Cells from a tree's base the landing's doorstep cell is tried at, nearest first. */
const OUT_FROM = 5, OUT_TO = 16;
/** Cells along the frontage the landing is tried shifted by, nearest to the tree first. */
const SHIFTS = [0, 2, -2, 4, -4, 6, -6, 8, -8];
/** The cells of the strip along the frontage, counted from the doorstep cell (rigthings.js RACK_SIDE is -3 and rigpile.js RICK_SIDE is 4, a rick being 3 columns wide: it ends 2 cells further). */
const STRIP_FROM = -5, STRIP_TO = 7;
/** Rows of the strip out from the frontage: the row the rack and rick stand on and the row people stand in. */
const STRIP_ROWS = 2;
/** Cells kept clear round every cell a tree can fill. */
const KEEP_OFF = 1;
/** Cells a landing's strip keeps off the town's wall (the square ring of half-size `town.wall`, walls.js): room to walk round the rick and the people at the rack, never against the wall. Not approved by owner. */
export const WALL_CLEAR = 4;

/**
 * Pure function. Whether a cell is at least WALL_CLEAR cells outside the square wall ring of a town (a town without a wall has no ring to keep off).
 * @param {number[]} cell - [x, z] @param {{cx: number, cz: number, wall?: number}} town
 * @example offWall([30, 0], {cx: 0, cz: 0, wall: 20}) // true (10 cells outside the ring)
 * @example offWall([22, 0], {cx: 0, cz: 0, wall: 20}) // false (2 cells outside the ring)
 */
export const offWall = ([x, z], town) => !town.wall || Math.max(Math.abs(x - town.cx), Math.abs(z - town.cz)) >= town.wall + WALL_CLEAR;

/**
 * Pure function. The side a frontage faces to look from a tree toward a point: the axis along which they are farthest apart.
 * @param {number[]} from - [x, z] @param {number[]} to - [x, z] @returns {"n"|"s"|"e"|"w"}
 * @example sideToward([0, 0], [10, 3]) // "e"
 * @example sideToward([0, 0], [-1, -8]) // "n"
 */
export const sideToward = (from, to) => Math.abs(to[0] - from[0]) >= Math.abs(to[1] - from[1]) ? (to[0] > from[0] ? "e" : "w") : (to[1] > from[1] ? "s" : "n");

/**
 * Pure function. The sides a landing is tried on round a tree: the one toward the town first, then the two across it, then the one away (a tree close to the town wall has no room on the town side).
 * @param {"n"|"s"|"e"|"w"} toward
 * @example facesFrom("e") // ["e", "n", "s", "w"]
 */
const facesFrom = toward => [toward, ...(toward === "e" || toward === "w" ? ["n", "s"] : ["e", "w"]), {n: "s", s: "n", e: "w", w: "e"}[toward]];

/** Pure function. The cells [x, z] of a strip on a frontage. @example stripCells({face: "s", door: [10, 20]}).length // 24 */
export function stripCells(frontage) {
  const along = ALONG[frontage.face], out = FACING[frontage.face], cells = [];
  for (let a = STRIP_FROM; a <= STRIP_TO; a++) for (let r = 0; r < STRIP_ROWS; r++) cells.push([frontage.door[0] + along[0] * a + out[0] * r, frontage.door[1] + along[1] * a + out[1] * r]);
  return cells;
}

/**
 * Query. The landing of a grove: the first frontage, trying the trees nearest to the town first (and round a tree the side toward the town first, facesFrom), whose strip is flat, dry, off the roads,
 * outside every town and WALL_CLEAR cells off its wall, and clear of the trees' cells.
 * Throws when the grove has no such place (the caller must not guess a place for the axes).
 *
 * @param {{town: number, trees: Array<{p: number, x: number, z: number}>}} grove @param {{cx: number, cz: number}} town - the town's middle
 * @param {{heightAt: Function, waterAt: Function, road: Function, nearTown: Function}} ground
 * @returns {{face: string, door: number[], tree: number}} frontage (rigthings.js) and the plot of the tree it was found from
 */
export function landingOf(grove, town, ground) {
  const taken = new Set(grove.trees.flatMap(t => footprint(t, ground.heightAt).flatMap(([x, , z]) => { const cells = []; for (let dx = -KEEP_OFF; dx <= KEEP_OFF; dx++) for (let dz = -KEEP_OFF; dz <= KEEP_OFF; dz++) cells.push(`${x + dx},${z + dz}`); return cells; })));
  const near = [...grove.trees].sort((a, b) => Math.hypot(a.x - town.cx, a.z - town.cz) - Math.hypot(b.x - town.cx, b.z - town.cz));
  const usable = ([x, z], y) => !taken.has(`${x},${z}`) && !ground.waterAt(x, z) && !ground.road(x, z) && ground.nearTown(x, z).out > 0 && offWall([x, z], town) && ground.heightAt(x, z) === y;
  for (const tree of near) {
    for (const face of facesFrom(sideToward([tree.x, tree.z], [town.cx, town.cz]))) for (let d = OUT_FROM; d <= OUT_TO; d++) for (const shift of SHIFTS) {
      const out = FACING[face], along = ALONG[face];
      const door = [tree.x + out[0] * d + along[0] * shift, tree.z + out[1] * d + along[1] * shift], frontage = {face, door}, y = ground.heightAt(door[0], door[1]);
      if (stripCells(frontage).every(c => usable(c, y))) return {...frontage, tree: tree.p};
    }
  }
  throw new Error(`landing: no flat, dry, clear place for a landing at the grove of town ${grove.town} (${grove.trees.length} trees)`);
}
