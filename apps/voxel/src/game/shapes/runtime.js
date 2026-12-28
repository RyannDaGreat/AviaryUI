/**
 * The shape system at run time: the boxes of a shaped block given what is around it. The mesher (in a worker), the physics, the ray cast and the
 * target outline all call `shapeBoxes`, each with its own way to read a neighbour, so a stair corner or a fence arm is the same everywhere.
 *
 * A block definition takes part through these fields (set by shapes/define.js):
 *   shaped  - drawn by shapes/mesh.js (ambient occlusion, soft edges, shared faces culled)
 *   dyn     - "stair" | "connect" | "joined" | "faced": its boxes depend on the neighbours (the others are fixed lists in `boxes` / `collide`)
 *   fenceGate - {facing}                (a part of a fence gate of doors/: connectors join it when its panel runs along the arm)
 *   stair   - {facing, half}            (dyn "stair")
 *   connect - {style, group, links}     (dyn "connect")
 *   faced   - {boxes, cache, wall}      (dyn "faced": a model with a front that looks away from the wall it stands against, shapes/faced.js; `wall`: it stands in a wall, turnsForWall)
 *   joined  - {group, links, style, state, parts, cache}  (dyn "joined": pipes, cacti, lamps and wheels that join in all six directions, shapes/joined.js; `parts` maps a part name to its six tile layers)
 */
import {STEP} from "./boxes.js";
import {stairBoxesAt} from "./stairs.js";
import {connectBoxes} from "./connect.js";
import {joinedBoxes, supportSide, joinsGroup, JOIN_DIRS} from "./joined.js";
import {turnsFor, turnsForWall, facedShape} from "./faced.js";

/** @type {Array<object>} the block registry, set once by `bindRegistry` (this module is imported by blocks.js, so it cannot import it back) */
let registry = null;
/** @type {Record<string, number>} block key to id, set with the registry */
let ids = null;

/** Command. Gives the module the block registry and the key table. Called once by define.js while blocks.js loads. */
export const bindRegistry = (blocks, ID) => { registry = blocks; ids = ID; };

/** Query. Block id of a key; throws for a key that does not exist (a placement rule that names a missing block is a bug, not a case to skip). */
export const idOf = key => { if (ids[key] === undefined) throw new Error(`shapes: no block ${key}`); return ids[key]; };

/** Query. The definition of a block id, or null for air and unloaded cells (ids <= 0). */
const defOf = id => id > 0 ? registry[id] : null;

/**
 * Pure function. Whether a connector joins the block next to it.
 *
 * @param {object} d - the connector's definition
 * @param {object|null} nd - the neighbour's definition
 * @param {number} dir - facing from the connector to the neighbour
 * @returns {boolean}
 */
export function joinsNeighbour(d, nd, dir) {
  if (!nd) return false;
  if (nd.connect) return d.connect.links.includes(nd.connect.group);
  if (nd.fenceGate) return d.connect.links.includes("gate") && (dir & 1) !== (nd.fenceGate.facing & 1);
  return nd.opaque && nd.shape === "cube" && !nd.leaf;
}

/**
 * Command (fills a cache on the definition). The boxes of a joined block for an arm mask and a support side. There are at most 64 x 7 different shapes
 * per block, so each is built once and shared: the mesher, physics and the ray cast then allocate nothing per cell.
 *
 * @param {{style: string, state: number, parts: object, cache: Map<number, object>}} c - the definition's `joined` field
 * @param {number} mask - joined arms, bit i for JOIN_DIRS[i]
 * @param {number} support - side the piece is mounted on, -1 for none
 * @returns {{visual: number[][], collide: number[][]}}
 */
function joinedShape(c, mask, support) {
  const key = mask * 8 + support + 1;
  let shape = c.cache.get(key);
  if (!shape) {
    const boxes = joinedBoxes(c.style, [0, 1, 2, 3, 4, 5].map(i => (mask >> i & 1) === 1), {state: c.state, support});
    shape = {visual: boxes.map(([x0, y0, z0, x1, y1, z1, part]) => [x0, y0, z0, x1, y1, z1, c.parts[part]]), collide: boxes.map(box => box.slice(0, 6))};
    c.cache.set(key, shape);
  }
  return shape;
}

/**
 * Query. Visual and collision boxes of a shaped block in place.
 *
 * @param {object} d - block definition
 * @param {(dx: number, dy: number, dz: number) => number} at - block id at an offset from the block (air or an unloaded cell is 0 or less)
 * @returns {{visual: number[][], collide: number[][]|null}} boxes in 16ths of a block; collide is null for a block you walk through
 */
export function shapeBoxes(d, at) {
  if (d.dyn === "stair") {
    const boxes = stairBoxesAt(d.stair.facing, d.stair.half, (dx, dz) => defOf(at(dx, 0, dz))?.stair ?? null);
    return {visual: boxes, collide: boxes};
  }
  if (d.dyn === "connect") {
    const arms = STEP.map(([dx, dz], dir) => joinsNeighbour(d, defOf(at(dx, 0, dz)), dir));
    return connectBoxes(d.connect.style, arms);
  }
  if (d.dyn === "joined") {
    const ns = JOIN_DIRS.map(([dx, dy, dz]) => defOf(at(dx, dy, dz)));
    const arms = ns.map(nd => joinsGroup(d, nd)), support = supportSide(d.joined.style, arms, ns.map(nd => !!nd && nd.opaque && nd.shape === "cube" && !nd.leaf));
    return joinedShape(d.joined, arms.reduce((m, joined, i) => m | joined << i, 0), support);
  }
  if (d.dyn === "faced") {
    const wall = ([dx, dy, dz]) => { const nd = defOf(at(dx, dy, dz)); return !!nd && nd.opaque && nd.shape === "cube" && !nd.leaf; };
    return facedShape(d.faced, (d.faced.wall ? turnsForWall : turnsFor)([0, 1, 4, 5].map(i => wall(JOIN_DIRS[i]))));
  }
  return {visual: d.boxes, collide: d.collide !== null && d.collide !== undefined ? d.collide : d.solid ? d.boxes : null};
}

/**
 * Query. Boxes of a shaped block read from a world (physics, ray cast, outline).
 *
 * @param {object} d
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world
 * @param {number} x @param {number} y @param {number} z - the block's cell
 * @returns {{visual: number[][], collide: number[][]|null}}
 */
export const shapeBoxesIn = (d, world, x, y, z) => shapeBoxes(d, (dx, dy, dz) => world.getBlock(x + dx, y + dy, z + dz));
