/**
 * Furniture blocks. blocks.js calls `registerFurnitureBlocks(api)` once, after the nature blocks and before the derived typed arrays, so no
 * older block id moves. Every piece of catalog.js becomes one block (shape "box") or four (one per facing, key `piece`, `piece@1`, `piece@2`, `piece@3`
 * for front facing north, east, south, west). The model is turned for each facing at registration, tile layers included, so the mesher, the item
 * icon and the held model all read plain boxes.
 *
 * Flags this file introduces (read by other modules):
 *   furn      key of the piece the block belongs to (placedId picks the variant from the player's facing)
 *   seat      height in 16ths of the seat; use on it sits you down (furniture/sit.js)
 *   bed       sleeping works like on a cot (station "cot")
 *   boxes[i][6]   layer indices (face order +x -x +y -y +z -z) of that box's tiles; plain blocks have none and use the block's faceTiles
 */
import {CATALOG} from "./catalog.js";
import {FURN_TILES, readableFaces} from "./tiles.js";

/**
 * Facings in registration order. The first block of a piece makes its item (items.js), and the item icon and the held model are drawn from the
 * south-east, so the piece that faces south (front toward the viewer) goes first and the icon shows the front, not the back.
 */
const FACING_ORDER = [2, 0, 1, 3];

/**
 * Pure function. The one-line description of a piece (tooltip), by what it does.
 *
 * @example describePiece({seat: 8}) // "Right-click to sit down."
 * @example describePiece({}) // "Furniture for a home."
 */
export const describePiece = p => p.desc ?? (p.seat ? "Right-click to sit down." : p.bed ? "Sleep at night to set your spawn." : p.container ? "Storage with 27 slots." : p.light ? "Furniture that gives light." : p.wall ? "Hangs on a wall." : "Furniture for a home.");

/** Piece key to its block ids by facing (length 1 for pieces that look the same from every side). Filled by registerFurnitureBlocks. */
export const FURN_IDS = {};

/**
 * Pure function. A box turned `n` quarter turns counter-clockwise (seen from above) about the block's vertical axis, in 16ths. The tile layers
 * (index 6, face order +x -x +y -y +z -z) turn with it.
 *
 * @example turnBox([0, 0, 0, 4, 16, 16, [1, 2, 3, 4, 5, 6]], 1) // [0, 0, 12, 16, 16, 16, [5, 6, 3, 4, 2, 1]]
 */
export function turnBox(box, n, layers) {
  let [x0, y0, z0, x1, y1, z1] = box, l = layers;
  for (let i = 0; i < n; i++) { [x0, z0, x1, z1] = [z0, 16 - x1, z1, 16 - x0]; l = [l[4], l[5], l[2], l[3], l[1], l[0]]; }
  return [x0, y0, z0, x1, y1, z1, l];
}

/** Pure function. The smallest box that holds all boxes (collision of a piece). @example hullOf([[0, 0, 0, 4, 4, 4], [2, 0, 2, 8, 6, 6]]) // [0, 0, 0, 8, 6, 6] */
export const hullOf = boxes => [0, 1, 2].map(a => Math.min(...boxes.map(b => b[a]))).concat([0, 1, 2].map(a => Math.max(...boxes.map(b => b[a + 3]))));

/**
 * Pure function. Whether any box of a piece uses a cutout tile (leaves of a plant, wire of a basket): the piece must then declare `alpha: "cutout"`.
 *
 * @param {Array} boxes - [x0, y0, z0, x1, y1, z1, tile spec] per box
 * @param {Function} faceTileNames - blocks.js tile spec expander
 * @returns {boolean}
 *
 * @example hasCutoutFace([[0, 0, 0, 16, 16, 16, "lf_cactus"]], faceTileNames) // false (lf_cactus is opaque)
 * @example hasCutoutFace([[0, 0, 0, 16, 16, 16, "st_wire"]], faceTileNames) // true
 */
const hasCutoutFace = (boxes, faceTileNames) => boxes.some(b => faceTileNames(b[6]).some(name => FURN_TILES[name]?.alpha === "cutout"));

/**
 * Command. Registers every furniture block (appends to the registry).
 *
 * @param {{def: Function, registerTile: Function, faceTileNames: Function}} api - blocks.js `def`, `registerTile`, `faceTileNames`
 */
export function registerFurnitureBlocks({def, registerTile, faceTileNames}) {
  const layerOf = name => registerTile(name, FURN_TILES[name]?.color ?? "#808080");
  for (const p of CATALOG) {
    const order = p.rot ? FACING_ORDER : [0];
    FURN_IDS[p.key] = [];
    for (const f of order) {
      const raw = typeof p.boxes === "function" ? p.boxes(f) : p.boxes;
      // turn the face tile names with the box, then give the faces drawn right to left the mirrored twin of a text or picture tile
      const boxes = raw.map(([x0, y0, z0, x1, y1, z1, spec]) => {
        const [bx0, by0, bz0, bx1, by1, bz1, names] = turnBox([x0, y0, z0, x1, y1, z1], (4 - f) % 4, faceTileNames(spec));
        return [bx0, by0, bz0, bx1, by1, bz1, readableFaces(names).map(layerOf)];
      });
      const biggest = raw.reduce((a, b) => (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]) > (a[3] - a[0]) * (a[4] - a[1]) * (a[5] - a[2]) ? b : a);
      const attached = p.wall ? "wall" : p.ceiling ? "ceiling" : p.floor ? "floor" : null;
      const o = {
        shape: "box", boxes, opaque: false, lightBlock: 0, solid: p.solid, hardness: p.hardness ?? 0.6, tool: "any", sound: p.sound ?? (p.alpha === "blend" ? "glass" : "wood"), cat: "furniture",
        color: FURN_TILES[faceTileNames(biggest[6])[2]]?.color ?? "#b08a5a", light: p.light ?? 0, alpha: p.alpha ?? (hasCutoutFace(raw, faceTileNames) ? "cutout" : null), attached, furn: p.key,
        place: p.wall ? "furnwall" : p.rot ? "furn" : "normal", facing: p.wall ? f : null, item: p.item ?? p.key, desc: describePiece(p), noItem: !!p.noItem || f !== order[0],
      };
      if (p.shiny) o.shiny = true;
      if (p.solid) o.collide = [hullOf(boxes)];
      if (p.seat) o.seat = p.seat;
      if (p.bed) o.station = "cot";
      if (p.container) { o.container = 27; o.loot = p.container; }
      FURN_IDS[p.key][f] = def(f === 0 ? p.key : `${p.key}@${f}`, p.name, biggest[6], o);
    }
  }
}

/** Pure function. Key of the block of a piece that faces `f` (0 n, 1 e, 2 s, 3 w). @example furnKey("chair_oak", 2) // "chair_oak@2" */
export const furnKey = (key, f) => f ? `${key}@${f}` : key;
