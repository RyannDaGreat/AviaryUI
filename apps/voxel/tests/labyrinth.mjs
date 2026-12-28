// The Stone Maze demo's maze (src/game/labyrinth/maze.js, build.js): a closed outer wall, one route from the gap to the middle chest, dead ends, junctions, repeatable.
// Run: node tests/labyrinth.mjs     Exit code 1 when a check fails.
import {mazeGrid, solveMaze, deadEnds} from "../src/game/labyrinth/maze.js";
import {CELLS, MAZE_SEED, tileSpan, gapTile} from "../src/game/labyrinth/build.js";
import {DEMOS} from "../src/game/demos.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const grid = mazeGrid(CELLS, CELLS, MAZE_SEED), last = grid.length - 1, mid = gapTile(CELLS);
check("the grid is (2 cells + 1) tiles on a side", grid.length === 2 * CELLS + 1 && grid.every(row => row.length === 2 * CELLS + 1));
check("the same seed gives the same maze", JSON.stringify(grid) === JSON.stringify(mazeGrid(CELLS, CELLS, MAZE_SEED)));
check("another seed gives another maze", JSON.stringify(grid) !== JSON.stringify(mazeGrid(CELLS, CELLS, MAZE_SEED + 1)));
check("the outer wall is closed", grid[0].every(Boolean) && grid[last].every(Boolean) && grid.every(row => row[0] && row[last]));
grid[last][mid] = false; // the gap, as the build opens it
const route = solveMaze(grid, [mid, last], [mid, mid]);
check("there is a route from the gap to the middle cell", !!route, route && `${route.length} tiles`);
check("the route is longer than the straight way (it winds)", route && route.length > 2 * (CELLS - 1) / 2 + CELLS, route && String(route.length));
const floor = grid.flat().filter(w => !w).length, cells = CELLS * CELLS;
check("a perfect maze: floor tiles = cells + connections (cells - 1) + the gap", floor === cells + (cells - 1) + 1, `${floor} floor tiles`);
check("dead ends: at least a tenth of the cells", deadEnds(grid) >= cells / 10, `${deadEnds(grid)} dead ends`);
check("junctions: some floor tile has three or four open neighbours", grid.some((row, z) => row.some((w, x) => !w && [[0, 1], [1, 0], [0, -1], [-1, 0]].filter(([dx, dz]) => grid[z + dz]?.[x + dx] === false).length >= 3)));
check("tiles: wall one block, path two", tileSpan(0)[1] === 1 && tileSpan(1)[1] === 2 && tileSpan(2)[0] === 3);
check("the maze fits the pad (31 blocks inside the 40 x 36 pad)", tileSpan(2 * CELLS)[0] + 1 <= 36);
const demo = DEMOS.find(d => d.id === "labyrinth");
check("the Stone Maze demo is listed and builds the labyrinth", demo && demo.spec.build === "labyrinth");
console.log(failed ? `${failed} checks FAILED` : "labyrinth: all checks pass");
process.exit(failed ? 1 : 0);
