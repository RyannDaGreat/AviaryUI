// House hole checker, part 2: the geometry rules on little hand-made houses with known faults. Throws when a rule misjudges one.
import {scanBox} from "./scan.mjs";
import {ID} from "../coherence/world.mjs";

/** Size of a test house: half width, depth, wall height, and the y of its floor (the ground is y = 0, so the house stands on short stilts). */
const HW = 2, DEPTH = 5, WALL = 3, FLOOR = 2;
/** Box the tests scan. */
const BOX = [-6, 0, -4, 6, 10, 10];

/**
 * Pure function of its arguments. A world reader holding a small house on four stilts, its floor at y = FLOOR, with plank walls, a plank roof, a door and a window pane.
 * `cut` removes one cell by name: "wall", "roof", "floor"; `extra` adds a floating cube.
 *
 * @example houseWorld({})(0, 3, 4) === ID.oak_planks // true (a wall cell)
 */
function houseWorld({cut, extra}) {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`, put = (x, y, z, id) => cells.set(key(x, y, z), id);
  for (let x = -HW; x <= HW; x++) for (let z = 0; z < DEPTH; z++) {
    put(x, FLOOR, z, ID.stone_brick);
    put(x, FLOOR + 1 + WALL, z, ID.oak_planks);
    for (let y = FLOOR + 1; y <= FLOOR + WALL; y++) if (x === -HW || x === HW || z === 0 || z === DEPTH - 1) put(x, y, z, ID.oak_planks);
  }
  put(0, FLOOR + 1, 0, ID.oak_log); put(0, FLOOR + 2, 0, ID.oak_log); // a closed door (solid)
  for (const [x, z] of [[-HW, 0], [HW, 0], [-HW, DEPTH - 1], [HW, DEPTH - 1]]) put(x, 1, z, ID.oak_log); // stilts
  put(HW, FLOOR + 2, 2, ID.pane_clear); // a window
  if (cut === "wall") cells.delete(key(-HW, FLOOR + 2, 3));
  if (cut === "roof") cells.delete(key(0, FLOOR + 1 + WALL, 2));
  if (cut === "floor") cells.delete(key(0, FLOOR, 2));
  if (extra === "floater") put(5, 8, 8, ID.stone_brick);
  return (x, y, z) => y === 0 ? ID.stone_brick : cells.get(key(x, y, z)) ?? 0; // ground everywhere at y = 0
}

/** Command. Throws when a house is judged wrongly. */
export function selfTest() {
  const judge = (name, world, leaks, floaters) => {
    const r = scanBox(world, BOX);
    if (r.leaks.length !== leaks || r.floaters.length !== floaters) throw new Error(`house_holes self test "${name}": expected ${leaks} leaks and ${floaters} floaters, got ${r.leaks.length} (${JSON.stringify(r.leaks)}) and ${r.floaters.length}`);
    return r;
  };
  judge("whole house", houseWorld({}), 0, 0);
  const wall = judge("hole in a wall", houseWorld({cut: "wall"}), 1, 0);
  if (wall.leaks[0].via !== "wall") throw new Error(`house_holes self test: a wall hole was reported as ${JSON.stringify(wall.leaks[0])}`);
  const roof = judge("hole in the roof", houseWorld({cut: "roof"}), 1, 0);
  if (roof.leaks[0].via !== "roof") throw new Error(`house_holes self test: a roof hole was reported as ${roof.leaks[0].via}`);
  judge("hole in the floor", houseWorld({cut: "floor"}), 1, 0);
  judge("floating cube", houseWorld({extra: "floater"}), 0, 1);
}
