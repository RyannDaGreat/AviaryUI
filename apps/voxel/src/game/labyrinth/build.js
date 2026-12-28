/**
 * The Stone Maze demo build (`spec.build: "labyrinth"`, light/workshop.js BUILDS): a real maze on a levelled pad. A perfect maze of CELLS x CELLS cells (labyrinth/maze.js:
 * one route to the goal, junctions, dead ends), walls of mossy stone WALL_HEIGHT high so nobody sees over them, paths two blocks wide, one gap in the south wall
 * and a chest in the middle cell. The player starts outside the gap.
 *
 * Layout from the origin o (y = the first air cell above the pad floor), x east, z south: the maze fills x 0..SIZE-1 and z NORTH..NORTH+SIZE-1.
 */
import {ID} from "../blocks.js";
import {levelPad} from "../light/workshop.js";
import {box} from "../light/poweryard.js";
import {mazeGrid} from "./maze.js";

/** Cells along each side, the seed of the maze, the height of the walls, the width of a path and of a wall (blocks). */
export const CELLS = 10, MAZE_SEED = 293, WALL_HEIGHT = 4, PATH_WIDTH = 2, WALL_WIDTH = 1;
/** The maze's north edge (z from the origin; the pad reaches 15 blocks north of it) and its side in blocks. */
const NORTH = -14, SIZE = CELLS * (PATH_WIDTH + WALL_WIDTH) + WALL_WIDTH;
/** Where the visitor stands, in blocks south of the gap in the south wall, and the look (yaw 0 looks north). */
const APPROACH = 2.5, VIEW = {yaw: 0, pitch: 0.05};

/**
 * Pure function. The first block and the width of tile `t` of a wall grid: even tiles are walls (WALL_WIDTH), odd tiles are paths (PATH_WIDTH).
 *
 * @example tileSpan(0) // [0, 1]
 * @example tileSpan(1) // [1, 2]
 * @example tileSpan(2) // [3, 1]
 */
export function tileSpan(t) {
  const lap = PATH_WIDTH + WALL_WIDTH, cell = Math.floor(t / 2);
  return t % 2 ? [cell * lap + WALL_WIDTH, PATH_WIDTH] : [cell * lap, WALL_WIDTH];
}

/** Pure function. The tile (column of the gap in the south wall, and the row and column of the middle cell) that is the middle one. @example gapTile(10) // 11 */
export const gapTile = cols => 2 * Math.floor(cols / 2) + 1;

/**
 * Command. Builds the maze on a levelled pad and puts the player outside its gap.
 *
 * @param {import("../light/index.js").Light} light
 * @param {{x: number, y: number, z: number}} o - origin; y is the first air cell above the pad floor
 */
export function buildLabyrinth(light, o) {
  const world = light.g.world, grid = mazeGrid(CELLS, CELLS, MAZE_SEED), last = grid.length - 1;
  levelPad(world, o);
  grid[last][gapTile(CELLS)] = false; // the way in, through the south wall
  grid.forEach((row, tz) => row.forEach((wall, tx) => {
    if (!wall) return;
    const [x, w] = tileSpan(tx), [z, d] = tileSpan(tz);
    box(world, [o.x + x, o.y, o.z + NORTH + z], [o.x + x + w - 1, o.y + WALL_HEIGHT - 1, o.z + NORTH + z + d - 1], ID.mossstone);
  }));
  const mid = gapTile(CELLS), [cx] = tileSpan(mid), [cz] = tileSpan(mid); // the middle cell: its tile column is the gap's, its tile row is the same number
  world.setBlock(o.x + cx, o.y, o.z + NORTH + cz, ID.vault_chest);
  world.setBlock(o.x + cx + 1, o.y, o.z + NORTH + cz + 1, ID.lantern);
  const p = light.g.player;
  p.teleport(o.x + cx + PATH_WIDTH / 2, o.y, o.z + NORTH + SIZE + APPROACH);
  p.yaw = VIEW.yaw; p.pitch = VIEW.pitch;
}
