/**
 * Where the outside boxes are and how they are moved: pure helpers on the saved edits of a world (the Map of columns to cells that every world keeps, world.js), so a box can be taken
 * out of one world and put into another while the player is somewhere else (inside the Tardis, a pocket world). Also the portal frame of a box's door and of the door inside.
 */
import {CS, colIndex} from "../constants.js";
import {columnKey} from "../world.js";
import {makePortal} from "../portals.js";
import {partsOf, multiblockInfo} from "../multiblock/define.js";
import {STEP_CELLS, DOOR_FRAME} from "./plan.js";
import {TARDIS_ID} from "./catalog.js";
import {originOf} from "./site.js";

/** The kinds' keys (multiblock/define.js): the small box (1 x 3 x 1) of worlds made before, and the large one (2 x 5 x 2) that is placed now. A box without a `kind` is the small one. */
export const KIND = "tardis", KIND_LARGE = "tardis_large", BOX_KINDS = [KIND, KIND_LARGE];

/** Pure function. The kind a box is of. @example kindOfBox({x: 0, y: 0, z: 0, f: 0}) // "tardis" @example kindOfBox({kind: "tardis_large"}) // "tardis_large" */
export const kindOfBox = box => box.kind ?? KIND;

const FOOTPRINTS = new Map();
/**
 * Pure function (memoised). The footprint of a kind turned to a facing, as offsets from the anchor cell: x0..x1 and z0..z1 (x1 and z1 exclusive), and the height in cells.
 *
 * @param {string} kind @param {number} f - facing 0 n, 1 e, 2 s, 3 w
 * @returns {{x0: number, x1: number, z0: number, z1: number, h: number}}
 * @example footprint("tardis", 0) // {x0: 0, x1: 1, z0: 0, z1: 1, h: 3}
 * @example footprint("tardis_large", 0).x1 - footprint("tardis_large", 0).x0 // 2
 */
export function footprint(kind, f) {
  const key = `${kind}|${f}`;
  if (!FOOTPRINTS.has(key)) {
    const cells = partsOf(kind, 0, 0, 0, f), xs = cells.map(c => c[0]), zs = cells.map(c => c[2]), ys = cells.map(c => c[1]);
    FOOTPRINTS.set(key, {x0: Math.min(...xs), x1: Math.max(...xs) + 1, z0: Math.min(...zs), z1: Math.max(...zs) + 1, h: Math.max(...ys) + 1});
  }
  return FOOTPRINTS.get(key);
}

/** Pure function. The middle of a box's footprint on the ground, {x, z}. @example centreOf({x: 10, y: 64, z: 20, f: 0}) // {x: 10.5, z: 20.5} */
export function centreOf(box) { const p = footprint(kindOfBox(box), box.f); return {x: box.x + (p.x0 + p.x1) / 2, z: box.z + (p.z0 + p.z1) / 2}; }
/** Size of a door opening in blocks (0.8 wide and 1.9 tall), and how far above the cell's floor its middle is. */
export const DOOR_SIZE = {w: 0.8, h: 1.9}, DOOR_MIDDLE = DOOR_SIZE.h / 2;

/**
 * Pure function. Writes block `id` into a world's saved edits at a cell. Mutates `edits`.
 *
 * @param {Map<number, Map<number, number>>} edits - column key to (cell index to block id)
 * @example const e = new Map(); setEdit(e, 3, 70, -5, 12); e.get(columnKey(0, -1)).get(colIndex(3, 70, 11)) // 12
 */
export function setEdit(edits, x, y, z, id) {
  const cx = Math.floor(x / CS), cz = Math.floor(z / CS), key = columnKey(cx, cz);
  if (!edits.has(key)) edits.set(key, new Map());
  edits.get(key).set(colIndex(x - cx * CS, y, z - cz * CS), id);
}

/**
 * Command. Takes the edit of a cell out of a world's saved edits (the cell is the generated land again); a column left with no edits goes too. Mutates `edits`.
 *
 * @example const e = new Map(); setEdit(e, 3, 70, 5, 12); clearEdit(e, 3, 70, 5); e.size // 0
 */
export function clearEdit(edits, x, y, z) {
  const cx = Math.floor(x / CS), cz = Math.floor(z / CS), key = columnKey(cx, cz), cells = edits.get(key);
  if (!cells) return;
  cells.delete(colIndex(x - cx * CS, y, z - cz * CS));
  if (!cells.size) edits.delete(key);
}

/**
 * Command. Puts a box into a world's saved edits, or takes it out again: taking it out removes the edits (the land that was there comes back), so a box that flies ten times leaves nothing behind.
 *
 * @param {Map} edits @param {{x: number, y: number, z: number, f: number}} box - the anchor cell (base of the box) and the facing of its front
 * @param {boolean} present - true to put the box there, false to take it out
 */
export function writeBox(edits, box, present) {
  for (const [x, y, z, id] of partsOf(kindOfBox(box), box.x, box.y, box.z, box.f)) { if (present) setEdit(edits, x, y, z, id); else clearEdit(edits, x, y, z); }
}

/**
 * Command. Puts a box into a LIVE world or takes it out: a loaded cell is changed with `setBlock` (it is saved with the other edits, the mesh follows), a cell of a column that is not loaded goes
 * straight into the saved edits (it is there when the column loads). Taking a box out also clears the edits it left, so a box that flies ten times leaves nothing behind.
 *
 * @param {object} world - the World (setBlock, edits) @param {{x: number, y: number, z: number, f: number}} box @param {boolean} present
 */
export function placeBox(world, box, present) {
  for (const [x, y, z, id] of partsOf(kindOfBox(box), box.x, box.y, box.z, box.f)) {
    if (world.setBlock(x, y, z, present ? id : 0) < 0 && present) setEdit(world.edits, x, y, z, id);
    if (!present) clearEdit(world.edits, x, y, z);
  }
}

/**
 * Pure function. The boxes (anchors) in a world's saved edits: every cell that holds the part (0, 0, 0) of a Tardis.
 *
 * @param {Map<number, Map<number, number>>} edits
 * @returns {Array<{x: number, y: number, z: number, f: number}>}
 */
export function boxesIn(edits) {
  const out = [];
  for (const [key, cells] of edits) {
    const cx = Math.floor(key / 65536 + 0.5), cz = key - cx * 65536;
    for (const [i, id] of cells) {
      const info = id > 0 ? multiblockInfo(id) : null;
      if (BOX_KINDS.includes(info?.kind) && info.part.every(v => v === 0)) out.push({x: cx * CS + (i & 15), y: i >> 8, z: cz * CS + ((i >> 4) & 15), f: info.facing, kind: info.kind});
    }
  }
  return out;
}

/**
 * Pure function. The portal frame of a box's door: a plane on the front face, facing out, as wide and tall as a door, standing on the base of the box.
 *
 * @param {{x: number, y: number, z: number, f: number}} box
 * @returns {object} a portal frame (portals.js) with `door: true` and `tardis: box`
 * @example boxDoor({x: 10, y: 64, z: 20, f: 0}).n // [0, 0, -1]
 * @example boxDoor({x: 10, y: 64, z: 20, f: 0}).c // [10.5, 64.95, 20]
 * @example boxDoor({x: 10, y: 64, z: 20, f: 0, kind: "tardis_large"}).c // [11, 64.95, 20] (the large box reaches from its anchor into +x and +z: the door is in the middle of its 2 wide front)
 * @example boxDoor({x: 10, y: 64, z: 20, f: 2, kind: "tardis_large"}).c // [10, 64.95, 21] (turned to face south, it reaches into -x and -z)
 */
export function boxDoor(box) {
  const [dx, dz] = STEP_CELLS[box.f], p = footprint(kindOfBox(box), box.f), c = centreOf(box); // the door is in the middle of the front face, on its plane
  return {...makePortal([c.x + dx * (p.x1 - p.x0) / 2, box.y + DOOR_MIDDLE, c.z + dz * (p.z1 - p.z0) / 2], [dx, 0, dz], [0, 1, 0]), ...DOOR_SIZE, door: true, tardis: {...box}};
}

/**
 * Pure function. The portal frame of the door inside the console room of interior k (the box's door seen from the other side), in the world's own coordinates (site.js).
 * @example innerDoor(0).n // [0, 0, 1]
 * @example innerDoor(0).c[1] // 65.95
 */
export function innerDoor(k) {
  const o = originOf(k), c = DOOR_FRAME.c;
  return {...makePortal([o.x + c[0], c[1], o.z + c[2]], [...DOOR_FRAME.n], [...DOOR_FRAME.u]), ...DOOR_SIZE, door: true, interior: k};
}
/** The id of the inside world. */
export {TARDIS_ID};
