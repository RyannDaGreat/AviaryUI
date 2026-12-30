/**
 * Build sequence of a Frontier building: the blocks of a painted structure in the order a crew could really lay them, so that
 * construction can be shown block by block (build1 draws steps[0..k] while the sim says the job is k/steps done).
 *
 * The order, and why (a block is never laid before what holds it):
 *   footing  - everything structural on the first course (foundation, floor, the stone course walls stand on): it carries the rest
 *   frame    - posts, beams and logs, bottom to top: the timber skeleton stands before it is filled
 *   walls    - infill, bricks, planks, fences, bottom to top, course by course
 *   roof     - roof blocks and slabs, bottom (eaves) to ridge: rafters first, then covering
 *   openings - doors and glass last of the shell, so the shell is closed before it is fitted
 *   fittings - furniture, torches, lamps, plants, chimney pot: all that is inside or on the building comes last
 * Within a phase blocks go by height, then by position. A final pass defers any block whose support is not yet laid (so the order is
 * physically valid even where a painter draws in another order); anything that never finds support is kept, last, in phase "loose".
 *
 * All numbers here are phase names; there are no invented sizes.
 */
import {blocks, FACING_STEP} from "../../blocks.js";
import {GROUND_Y, paintLot} from "./paint.js";
import {roleOf, holdersOf, ROLE} from "./sanity.js";

/** The phases in building order. */
export const PHASES = ["footing", "frame", "walls", "roof", "openings", "fittings", "loose"];
const ROOF = /thatch|shingle|slate_tile|basalt_brick|red_brick|planks_stair|^pine_planks|roof/, OPENING = /glass|door|shutter|window|cage_bars/, FRAME = /_log$|_beam$|^timber|post/;
const STRUCTURE = /planks|log|brick|stone|cobble|plaster|wall|fence|slab|stair|clay|sandstone|dirt|path|timber|beam|thatch|shingle|tile|gravel|sand|grass|scaffold|ladder/;
/** Unit steps of the six faces: [dx, dy, dz]. */
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/**
 * Pure function. The phase a block belongs to.
 *
 * @param {string} key - block key from the registry @param {number} y - height above the first course (0 = first course above the ground)
 * @param {boolean} attached - the block hangs on a neighbour (torch, lantern, sign, carpet)
 * @returns {string} one of PHASES (never "loose")
 * @example phaseOf("oak_log", 0, false) // "footing"
 * @example phaseOf("oak_log", 3, false) // "frame"
 * @example phaseOf("shingle_red_stair_n", 5, false) // "roof"
 * @example phaseOf("glass", 2, false) // "openings"
 * @example phaseOf("torch", 2, true) // "fittings"
 */
export function phaseOf(key, y, attached) {
  if (attached) return "fittings";
  if (ROOF.test(key)) return "roof";
  if (OPENING.test(key)) return "openings";
  if (!STRUCTURE.test(key)) return "fittings";
  if (y === 0) return "footing";
  return FRAME.test(key) ? "frame" : "walls";
}

/**
 * Pure function. Orders a set of blocks so that each is laid after its support, grouped into steps (one course of one phase).
 *
 * @param {Map<string, number>} map - "x,y,z" -> block id, y absolute, ground at y <= groundY (never in the map)
 * @param {number} groundY
 * @param {(id: number) => object} [defOf] - block definition by id (default: the registry)
 * @returns {Array<{phase: string, y: number, blocks: number[][]}>} steps in laying order; blocks [x, y, z, id]
 * @example orderBlocks(new Map([["0,2,0", 1], ["0,1,0", 1]]), 0, id => ({id, key: "stone"}))[0].blocks // [[0, 1, 0, 1]]
 */
export function orderBlocks(map, groundY, defOf = id => blocks[id]) {
  const list = [...map].map(([k, id]) => { const [x, y, z] = k.split(",").map(Number); const def = defOf(id); return {x, y, z, id, def, role: roleOf(def)}; })
    .filter(b => b.role !== ROLE.EMPTY);
  for (const b of list) b.phase = phaseOf(b.def.key, b.y - groundY - 1, b.role === ROLE.ATTACHED);
  const rank = Object.fromEntries(PHASES.map((p, i) => [p, i]));
  list.sort((a, b) => rank[a.phase] - rank[b.phase] || a.y - b.y || a.z - b.z || a.x - b.x);
  const placed = new Set(), has = (x, y, z) => y <= groundY || placed.has(`${x},${y},${z}`);
  const byPos = new Map(list.map(b => [`${b.x},${b.y},${b.z}`, b]));
  const standsOn = b => { const below = byPos.get(`${b.x},${b.y - 1},${b.z}`); return b.phase === "frame" && below !== undefined && below.phase !== "frame"; }; // a timber over a wall block (the wall plate on the wall) is laid on it, not hung from the corner posts
  const supported = b => b.role === ROLE.ATTACHED ? holdersOf(b.def).some(([dx, dy, dz]) => has(b.x + dx, b.y + dy, b.z + dz))
    : standsOn(b) ? has(b.x, b.y - 1, b.z) : FACES.some(([dx, dy, dz]) => has(b.x + dx, b.y + dy, b.z + dz));
  const out = [], keyOf = b => `${b.x},${b.y},${b.z}`;
  /** Command. Lays what can be laid of `todo` in waves: each wave is every block the already laid blocks support, so a course grows from all its supports at once (a beam is laid from both ends
   *  and meets in the middle, not from one end where it would hang far out). Returns what no wave could support. */
  const lay = todo => {
    for (;;) {
      const ready = todo.filter(supported);
      if (!ready.length) return todo;
      for (const b of ready) { out.push(b); placed.add(keyOf(b)); }
      todo = todo.filter(b => !placed.has(keyOf(b)));
    }
  };
  let carried = [];
  const layers = new Map(); // one course of one phase each, in the sorted order
  for (const b of list) { const k = `${b.phase} ${b.y}`; if (!layers.has(k)) layers.set(k, []); layers.get(k).push(b); }
  for (const layer of layers.values()) carried = lay([...carried, ...layer]); // what a course cannot lay yet (it is held by a later course) waits for the next ones
  for (const b of lay(carried)) { b.phase = "loose"; out.push(b); }
  const steps = [];
  for (const b of out) {
    const last = steps[steps.length - 1];
    if (last && last.phase === b.phase && last.y === b.y) last.blocks.push([b.x, b.y, b.z, b.id]);
    else steps.push({phase: b.phase, y: b.y, blocks: [[b.x, b.y, b.z, b.id]]});
  }
  return steps;
}

/**
 * Command (runs the painter). The build sequence of anything painted through `put`: records the painter's final blocks (ground and air writes are dropped) and orders them.
 *
 * @param {(put: Function) => void} paintFn - draws with put(x, y, z, id)
 * @returns {Array<{phase: string, y: number, blocks: number[][]}>} see orderBlocks
 * @example buildSequence(put => paintLot(put, {biome: "grass"}, {kind: "house", x0: 0, z0: 0, x1: 8, z1: 8, face: "s"})).map(s => s.phase)[0] // "footing"
 */
export function buildSequence(paintFn) {
  const map = new Map();
  paintFn((x, y, z, id) => { const k = `${x},${y},${z}`; if (id && y > GROUND_Y) map.set(k, id); else map.delete(k); });
  return orderBlocks(map, GROUND_Y);
}

/**
 * Command (runs the painter). The build sequence of one lot, as the world paints it: `lotSequence(town, lot)`.
 * The blocks of a finished building are the union of all steps; a job k of n steps done shows steps[0..k).
 *
 * @param {{biome: string}} town @param {{kind: string, x0: number, z0: number, x1: number, z1: number, face: string}} lot
 * @returns {Array<{phase: string, y: number, blocks: number[][]}>}
 */
export const lotSequence = (town, lot) => buildSequence(put => paintLot(put, town, lot));
