/**
 * The Tardis, seen from outside: a 1960s police box as a multiblock kind (multiblock/define.js). One item, placed once; breaking any part removes the rest and drops the item. The front (the door side)
 * looks at the player who places it. Two kinds:
 *  - `tardis_large` (the one that is placed now, owner msg 255 "maybe it needs to be multi block structure"): 2 x 2 blocks wide and 5 tall (32 x 80 x 32 sixteenths, the proportions 1 : 1 : 2.5 of the real box),
 *    with a window grid on every face, a sign board, a roof lantern and a door with two leaves and a handle.
 *  - `tardis` (the small box of 2.3.22 and older saves, 1 x 1 x 3): kept, so every box already placed in a world still stands and works. It is not migrated (a block id cannot change shape under a save);
 *    it is still in the item list as "Tardis (small)".
 *
 * Models are boxes [x0, y0, z0, x1, y1, z1] in 16ths of the whole footprint, drawn facing north: the front is z = 0. Pixel rules (owner msg 255): every edge is a whole sixteenth (`box` throws for any
 * other number, so the model cannot drift off the grid), every tile is an existing 16 pixel nearest-filtered tile (no new tile layer), no baked shading. The words, the door leaves and the lamp are drawn by
 * tardis/props.js from the pixel art in pixels.js.
 * Reference (agents/.scratchpad/tardis295/research.md): the 1963 prop was a Metropolitan Police box: a plinth, four corner posts that stand proud of the walls, a sign board over each face, door leaves
 * with lit windows, windows in the upper half of the other faces, a two-tier roof and the lamp in a cage.
 * Cube test (rule 9): not a cube; every face has raised panels, posts, window bars and a roof.
 */

/** Sixteenths per block. */
const CELL = 16;
/** Existing tiles: the blue plaster of the body, the bolted blue plate of panels, a ribbed cream pane (lit window), steel (lamp cage), a plain glow (lamp). */
const BODY = "plaster_blue", PANEL = "police_blue_plate", PANE = "lamp_white", STEEL = "fm_steel", GLOW = "lamp_glow";
/** Light the lamp gives out (0..15) and the faint light of the windows. */
export const LAMP_LIGHT = 14, WINDOW_LIGHT = 5;

/**
 * Pure function. A box of the kind. `solid` boxes collide.
 *
 * @param {number[]} b - [x0, y0, z0, x1, y1, z1] in whole sixteenths
 * @throws {Error} for an edge that is not a whole sixteenth, or a box with no volume
 * @example box([0, 0, 0, 16, 3, 16], "x", true).noCollide // false
 * @example box([0, 0, 0, 1, 1, 1], "x").noCollide // true
 */
const box = (b, faces, solid = false, light = 0) => {
  if (!b.every(Number.isInteger) || b[0] >= b[3] || b[1] >= b[4] || b[2] >= b[5]) throw new Error(`tardis/box: ${JSON.stringify(b)} is not a box on the 1/16 grid`);
  return {b, faces, noCollide: !solid, ...(light ? {light} : {})};
};

/**
 * Pure function. A box given on the front face (u across 0..width, y up, d deep from the face) put on one of the four sides of a footprint `width` sixteenths wide: side 0 front (-z), 1 right (+x),
 * 2 back (+z), 3 left (-x).
 *
 * @param {number[]} b - [u0, y0, d0, u1, y1, d1]
 * @param {number} side
 * @param {number} [width] - footprint width in sixteenths (16 for the small box, 32 for the large one)
 * @returns {number[]} [x0, y0, z0, x1, y1, z1]
 *
 * @example onSide([2, 4, 0, 6, 20, 1], 0) // [2, 4, 0, 6, 20, 1]
 * @example onSide([2, 4, 0, 6, 20, 1], 1) // [15, 4, 2, 16, 20, 6]
 * @example onSide([2, 4, 0, 6, 20, 1], 2) // [10, 4, 15, 14, 20, 16]
 * @example onSide([2, 4, 0, 6, 20, 1], 3) // [0, 4, 10, 1, 20, 14]
 * @example onSide([2, 4, 0, 6, 20, 1], 1, 32) // [31, 4, 2, 32, 20, 6]
 */
export function onSide([u0, y0, d0, u1, y1, d1], side, width = CELL) {
  return [
    [u0, y0, d0, u1, y1, d1],
    [width - d1, y0, u0, width - d0, y1, u1],
    [width - u1, y0, width - d1, width - u0, y1, width - d0],
    [d0, y0, width - u1, d1, y1, width - u0],
  ][side];
}

/**
 * Pure function. A window on a face: a frame of four one pixel bars, the lit pane inside it, and (when the pane is wide enough) a cross of glazing bars.
 *
 * @param {number} u0 @param {number} y0 @param {number} u1 @param {number} y1 - outer rectangle on the face, in sixteenths
 * @returns {Array<object>} boxes on the front face
 *
 * @example windowBoxes(2, 22, 7, 32).length // 6 (four bars, the pane, the one glazing bar)
 * @example windowBoxes(2, 22, 5, 32).length // 5 (a pane 1 pixel wide takes no cross)
 */
export function windowBoxes(u0, y0, u1, y1) {
  const out = [box([u0, y0, 0, u1, y0 + 1, 2], BODY), box([u0, y1 - 1, 0, u1, y1, 2], BODY), box([u0, y0 + 1, 0, u0 + 1, y1 - 1, 2], BODY), box([u1 - 1, y0 + 1, 0, u1, y1 - 1, 2], BODY)];
  out.push(box([u0 + 1, y0 + 1, 1, u1 - 1, y1 - 1, 2], PANE, false, WINDOW_LIGHT));
  if (u1 - u0 >= 5) out.push(box([u0 + 1, Math.floor((y0 + y1) / 2), 0, u1 - 1, Math.floor((y0 + y1) / 2) + 1, 1], BODY)); // the glazing bar across
  return out;
}

/**
 * Pure function. What one face of the SMALL box wears, as boxes on the front face (see onSide): the sign board with a ledge under it, two leaves or panels (lower panels, an upper window), a seam between
 * them, and on the front (`door`) the doorway's lock plate.
 *
 * @param {boolean} door - the front
 * @returns {Array<{b: number[], faces: string|object, noCollide: boolean, light?: number}>}
 *
 * @example faceBoxes(true).length // 36
 * @example faceBoxes(false).length // 35
 */
export function faceBoxes(door) {
  const out = [box([2, 34, 0, 14, 40, 1], PANEL), box([2, 33, 0, 14, 34, 2], BODY), box([2, 40, 0, 14, 41, 2], BODY)]; // sign board with a ledge under it and a cap
  for (const [u0, u1] of [[2, 7], [9, 14]]) {
    out.push(box([u0, 4, 0, u1, 11, 1], PANEL), box([u0, 12, 0, u1, 21, 1], PANEL)); // the two lower panels of the leaf
    out.push(...windowBoxes(u0, 22, u1, 32)); // the window
  }
  out.push(box([7, 3, 0, 9, 33, 2], BODY)); // the seam between the leaves (a stile)
  if (door) out.push(box([7, 14, 0, 9, 16, 1], STEEL)); // the lock
  return out;
}

/**
 * Pure function. The boxes of the whole small Tardis: plinth, four corner posts, body, the faces, the roof (two tiers), the lamp. Only the plinth and the body collide.
 *
 * @returns {Array<{b: number[], faces: string|object, noCollide: boolean, light?: number}>}
 *
 * @example tardisBoxes().length // 156
 * @example tardisBoxes().every(x => x.b.every(Number.isInteger)) // true
 */
export function tardisBoxes() {
  const out = [box([0, 0, 0, 16, 3, 16], PANEL, true), box([1, 3, 1, 15, 40, 15], BODY, true)];
  for (const [x, z] of [[0, 0], [14, 0], [0, 14], [14, 14]]) out.push(box([x, 3, z, x + 2, 40, z + 2], BODY), box([x, 3, z, x + 2, 5, z + 2], PANEL));
  for (let side = 0; side < 4; side++) for (const x of faceBoxes(side === 0)) out.push({...x, b: onSide(x.b, side)});
  out.push(box([0, 40, 0, 16, 42, 16], PANEL, true), box([1, 42, 1, 15, 43, 15], BODY), box([2, 43, 2, 14, 45, 14], PANEL), box([4, 45, 4, 12, 46, 12], BODY)); // two roof tiers
  out.push(box([6, 46, 6, 10, 47, 10], STEEL)); // the lamp's foot
  out.push(box([7, 47, 7, 9, 48, 9], GLOW, false, LAMP_LIGHT)); // the lamp (props.js draws its pulse over it)
  return out;
}

/** The large box: footprint width and height in sixteenths. */
export const LARGE = {w: 32, h: 80};
/** Where the sign board of each face stands on it (front-face sixteenths; also read by props.js to put the words on it), and its pixel size. */
export const LARGE_SIGN = {u: [4, 28], y: [58, 70], z: 1};
/** The lamp of the large box: its block (blocks) and the box the pulsing prop covers, in sixteenths of the whole footprint. */
export const LARGE_LAMP = {block: [14, 78, 14, 18, 80, 18], prop: [13, 78, 13, 19, 80, 19]};

/**
 * Pure function. What one face of the LARGE box wears (32 sixteenths wide), as boxes on the front face: a sign board over the face, and below it either the door (the front: a doorway 14 wide with a lintel
 * and a transom window, a narrow window bay each side) or a pair of tall window bays (the other faces); lower raised panels under the windows on both.
 *
 * @param {boolean} door - the front
 * @returns {Array<{b: number[], faces: string|object, noCollide: boolean, light?: number}>}
 *
 * @example faceBoxesLarge(true).length // 47
 * @example faceBoxesLarge(false).length // 50
 */
export function faceBoxesLarge(door) {
  const {u, y, z} = LARGE_SIGN, out = [box([u[0], y[0], z, u[1], y[1], z + 1], PANEL), box([u[0], y[0] - 1, 0, u[1], y[0], 2], BODY), box([u[0], y[1], 0, u[1], y[1] + 1, 2], BODY)]; // sign board, ledge, cap
  if (door) {
    out.push(box([8, 4, 0, 9, 36, 2], BODY), box([23, 4, 0, 24, 36, 2], BODY), box([8, 35, 0, 24, 37, 2], BODY)); // doorway: jambs and lintel (the leaves, props.js, stand in it)
    out.push(...windowBoxes(10, 39, 22, 57)); // transom window over the door
    for (const [u0, u1] of [[4, 8], [24, 28]]) out.push(box([u0, 6, 0, u1, 36, 1], PANEL), ...windowBoxes(u0, 39, u1, 57)); // a narrow bay each side
  } else {
    for (const [u0, u1] of [[4, 15], [17, 28]]) out.push(box([u0, 6, 0, u1, 20, 1], PANEL), box([u0, 22, 0, u1, 36, 1], PANEL), ...windowBoxes(u0, 39, u1, 57));
    out.push(box([15, 5, 0, 17, 58, 2], BODY)); // the stile between the bays
  }
  return out;
}

/**
 * Pure function. The boxes of the whole large Tardis: plinth, four corner posts, body, the faces, the roof (slab, two tiers), the lantern with its cage. Only the plinth, the body and the roof slab collide.
 *
 * @returns {Array<{b: number[], faces: string|object, noCollide: boolean, light?: number}>}
 *
 * @example tardisBoxesLarge().length // 263
 * @example tardisBoxesLarge().every(x => x.b.every(Number.isInteger)) // true
 */
export function tardisBoxesLarge() {
  const W = LARGE.w, out = [box([0, 0, 0, W, 4, W], PANEL, true), box([2, 4, 2, W - 2, 72, W - 2], BODY, true)];
  for (const [x, z] of [[0, 0], [W - 4, 0], [0, W - 4], [W - 4, W - 4]]) out.push(box([x, 4, z, x + 4, 72, z + 4], BODY), box([x, 4, z, x + 4, 7, z + 4], PANEL));
  for (let side = 0; side < 4; side++) for (const x of faceBoxesLarge(side === 0)) out.push({...x, b: onSide(x.b, side, W)});
  out.push(box([0, 72, 0, W, 74, W], PANEL, true), box([1, 74, 1, W - 1, 75, W - 1], BODY), box([4, 75, 4, W - 4, 77, W - 4], PANEL), box([9, 77, 9, W - 9, 78, W - 9], BODY)); // slab and two tiers
  out.push(box(LARGE_LAMP.block, GLOW, false, LAMP_LIGHT));
  for (const [x, z] of [[12, 12], [19, 12], [12, 19], [19, 19]]) out.push(box([x, 78, z, x + 1, 80, z + 1], STEEL)); // cage posts
  return out;
}

/** The small kind, as a spec for `defineMultiblock` (multiblock/define.js). `frontToPlayer`: the door faces whoever places it. */
export const TARDIS_SPEC = {
  key: "tardis", name: "Tardis (small)", size: [1, 3, 1], frontToPlayer: true, hardness: 3, tool: "pick", sound: "wood", cat: "function", color: "#0a3d8f", iconTile: PANEL, ownItem: true,
  desc: "The small blue police box of older worlds. It is bigger on the inside. Walk in through the door.",
  elements: [{boxes: tardisBoxes()}],
  tileColors: {},
  flags: {tardisPart: true},
};

/** The large kind: 2 x 5 x 2 blocks. */
export const TARDIS_LARGE_SPEC = {
  key: "tardis_large", name: "Tardis", size: [2, 5, 2], frontToPlayer: true, hardness: 3, tool: "pick", sound: "wood", cat: "function", color: "#0a3d8f", iconTile: PANEL, ownItem: true,
  desc: "A blue police box, two blocks wide. It is bigger on the inside. Walk in through the door.",
  elements: [{boxes: tardisBoxesLarge()}],
  tileColors: {},
  flags: {tardisPart: true},
};
