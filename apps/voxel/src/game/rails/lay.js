/**
 * Lays a routed track (route.js) into a structure column: rail pieces, a trench or tunnel where the track runs under the ground, an
 * embankment or timber trestle where it runs over it. Part of every generator that builds cell track. Palette: dark oak timber, iron rail,
 * amber lantern (the same as the mine in biomes2).
 */
import {ID, blocks} from "../blocks.js";
import {planProfile, pieceKeys, straightCells} from "./route.js";
import {DX, DZ} from "./pieces.js";

/** Air above the rail, half width of the cut (3 wide), spacing of timber frames in a tunnel, of lanterns, of trestle posts, and the highest embankment before a trestle. */
export const CUT = {head: 4, half: 1, frame: 4, lantern: 8, post: 4, embankment: 2};

/**
 * Query. A routed track for a path: the cheapest legal heights and the piece of every cell.
 *
 * @param {number[][]} path - 4-connected cells
 * @param {object} o - the options of `planProfile`, plus `joins` and `special` of `pieceKeys`
 * @returns {{path: number[][], heights: number[], keys: string[]}}
 */
export function routeTrack(path, o) {
  const heights = planProfile(path, o);
  return {path, heights, keys: pieceKeys(path, heights, o)};
}

/**
 * Command. Writes the cells `from..to` of a routed track into the column of builder `b` (cells outside the column still clear and
 * hold up their side cells inside it, so a segment can be drawn column by column).
 *
 * @param {object} b - column builder (structures/kit.js)
 * @param {{path: number[][], heights: number[], keys: string[]}} route
 * @param {number} [from] - first cell index
 * @param {number} [to] - last cell index
 */
export function layRoute(b, route, from = 0, to = route.path.length - 1) {
  const {path, heights, keys} = route;
  const on = cellSet(route);
  route.straight ??= straightCells(path);
  const cells = [];
  for (let i = from; i <= to; i++) cells.push(i);
  for (const i of cells) { // pass 1: clear the cut, but never the cells of the track itself
    const [x, z] = path[i], y = heights[i], sides = route.straight[i] ? perpendicular(path, i) : AROUND;
    for (const [dx, dz] of [[0, 0], ...sides]) if (!dx && !dz || !on.has(`${x + dx},${z + dz}`)) b.fill(x + dx, y, z + dz, x + dx, y + CUT.head, z + dz, 0);
  }
  for (const i of cells) { // pass 2: timber, the support and the rail
    const [x, z] = path[i], y = heights[i], ground = b.inside(x, z) ? b.groundAt(x, z) : b.ctx.gen.surfaceY(x, z), straight = route.straight[i];
    const sides = (straight ? perpendicular(path, i) : AROUND).filter(([dx, dz]) => !on.has(`${x + dx},${z + dz}`)); // a corner is held up all round; never over the track itself
    const roofed = ground > y + CUT.head, framed = route.straight[Math.max(0, i - 1)] && straight && route.straight[Math.min(path.length - 1, i + 1)];
    if (roofed && framed && i % CUT.frame === 0) frame(b, x, y, z, sides, i % CUT.lantern === 0);
    carry(b, x, y, z, sides, ground, i, straight);
    b.set(x, y, z, ID[keys[i]]);
  }
}

/** Query (cached on the route). The set of "x,z" keys of the cells of a route (a generator may preset `route.on` with the cells of every route of a plan). */
export const cellSet = route => route.on ??= new Set(route.path.map(([x, z]) => `${x},${z}`));

/** Pure function. The two side cells of a path cell, as offsets [[dx, dz], [dx, dz]]: across the track. @example perpendicular([[0, 0], [1, 0], [2, 0]], 1) // [[0, -1], [0, 1]] */
export function perpendicular(path, i) {
  const a = path[Math.max(0, i - 1)], c = path[Math.min(path.length - 1, i + 1)];
  return c[0] !== a[0] ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
}

/** The eight cells around a cell: a corner clears all of them. */
const AROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

/** Command. A timber frame in a tunnel: a post on each side and a beam across the top, with a hanging lantern on some. */
function frame(b, x, y, z, sides, lantern) {
  for (const [dx, dz] of sides) { b.fill(x + dx, y, z + dz, x + dx, y + CUT.head - 1, z + dz, ID.oak_log); b.set(x + dx, y + CUT.head, z + dz, ID.oak_planks); }
  b.set(x, y + CUT.head, z, ID.oak_planks);
  if (lantern) b.set(x, y + CUT.head - 1, z, ID.hang_lantern);
}

/** Query. Whether a block cannot carry a rail: air, liquid, or a hanging or standing decoration (a stalactite piece left where the ceiling was cut is solid, but hangs on nothing). */
const noFloor = id => id <= 0 || !blocks[id].solid || blocks[id].liquid || !!blocks[id].attached;

/** Command. What holds the rail up: a stone floor where the ground is at the rail, an embankment of the ground block where it is a little below, a plank deck on log posts with fences where it is high. */
function carry(b, x, y, z, sides, ground, i, straight) {
  const gap = y - 1 - ground;
  if (gap <= 0) { if (noFloor(b.get(x, y - 1, z))) b.set(x, y - 1, z, ID.stone); return; }
  if (gap <= CUT.embankment) { b.fill(x, ground + 1, z, x, y - 1, z, b.get(x, ground, z)); return; }
  b.set(x, y - 1, z, ID.oak_planks);
  for (const [dx, dz] of sides) { b.set(x + dx, y - 1, z + dz, ID.oak_planks); if (straight) b.set(x + dx, y, z + dz, ID.fence); }
  if (i % CUT.post === 0) b.fill(x, ground + 1, z, x, y - 2, z, ID.oak_log);
}

/**
 * Pure function. The path cells of a straight run of `n` cells from a start along a direction.
 *
 * @example runPath([4, 4], 1, 3) // [[4, 4], [5, 4], [6, 4]]
 */
export const runPath = ([x, z], dir, n) => Array.from({length: n}, (_, i) => [x + DX[dir] * i, z + DZ[dir] * i]);
