/**
 * Every tile the door kinds use. A door design is one tall picture (paint.js) cut into one tile per cell, so each design gives tiles
 * `door_<design>_<cell>_a` and `_b` (handle on the right or on the left; the system picks by the hinge side, see multiblock/geometry.js
 * `resolveHandle`) or `door_<design>_<cell>` when the design is the same on both sides, plus `door_<design>_edge` for the thin faces.
 * Cell 0 is the bottom. `DOOR_TILES` is the one table; `doorTileRecipes()` makes painters for textures/recipes.js, `DOOR_CUTOUT` and `DOOR_BLEND`
 * are the alpha sets textures.js adds to its own. Door tiles are held to the loose `prop` family, edges to `grain`, and the framed panes and paper
 * of `DRAWN` designs are `free` (see `familyOfDoors`, used by textures/families.js).
 */
import {grain} from "../textures/core.js";
import {hex} from "../textures/color.js";
import {paintCell} from "./paint.js";

/** Door wood colours, one per wood of the world (a little deeper than the planks they are made from so a door reads against its wall). */
export const WOOD = {oak: "#9a7248", pine: "#76583a", cloud: "#c8bb9a", bog: "#74654f"};
/** Metal and trim colours. */
const METAL = {alu: "#aab0b8", brass: "#c9a24a", iron: "#7c7d86", black: "#3c3e46", steel: "#98a0ac", cream: "#d9d4c4"};
/** Barn red and shoji frame wood. */
const BARN_RED = "#a65e4c", SHOJI_WOOD = "#6e5238", CASTLE_OAK = "#6e5036";

/**
 * Design key to {rows, color, draw, alpha, sym}: rows = height in cells, draw = painter name in paint.js, alpha = "opaque" | "cutout" | "blend",
 * sym = the picture is the same on both hinge sides (no a/b tiles).
 */
export const DESIGNS = {};
const design = (key, rows, color, draw, alpha = "opaque", sym = false) => { DESIGNS[key] = {key, rows, color: hex(color), draw, alpha, sym, edge: color}; };

for (const [w, c] of Object.entries(WOOD)) {
  design(`boards_${w}`, 2, c, "plank"); design(`panel_${w}`, 2, c, "panel");
  design(`gate_${w}`, 2, c, "woodGate", "cutout");
  design(`trap_${w}`, 1, c, "trapdoor", "opaque", true);
}
design("castle_oak", 3, CASTLE_OAK, "castle"); design("barn", 2, BARN_RED, "barn");
design("iron", 2, METAL.iron, "iron"); design("vault", 2, METAL.steel, "vault"); design("brass", 2, METAL.brass, "brass");
design("glass_alu", 2, METAL.alu, "glass", "blend"); design("glass_oak", 2, WOOD.oak, "glass", "blend");
design("shoji", 2, SHOJI_WOOD, "shoji", "blend"); design("jail", 2, METAL.iron, "jail", "cutout", true);
design("gate_iron", 2, METAL.iron, "ironGate", "cutout"); design("portcullis", 1, METAL.black, "portcullis", "cutout", true);
design("garage_steel", 1, METAL.steel, "garage", "opaque", true); design("garage_cream", 1, METAL.cream, "garage", "opaque", true);
design("shutter_steel", 1, METAL.steel, "shutter", "opaque", true); design("trap_iron", 1, METAL.iron, "ironTrapdoor", "opaque", true);
design("shop", 2, METAL.alu, "shopGlass", "blend"); design("shop_fixed", 2, METAL.alu, "shopPane", "blend", true);
design("revolve", 3, METAL.brass, "wing", "blend", true); design("revolve_casing", 1, METAL.brass, "casing", "opaque", true);

/**
 * Designs that are line art on glass or paper (frames, panes, braces, grids): their contrast is the drawing, not a surface, so the tiles are `free`
 * (checked only by the family rules for extremes, which `free` skips).
 */
const DRAWN = new Set(["glass_alu", "glass_oak", "barn", "shoji", "shop", "shop_fixed", "revolve"]);

/** Tile name to {design, side, cell} or {design, edge: true}. */
const TILE_OF = {};
for (const d of Object.values(DESIGNS)) {
  for (let j = 0; j < d.rows; j++) {
    if (d.sym) TILE_OF[`door_${d.key}_${j}`] = {design: d, side: "a", cell: j};
    else for (const side of ["a", "b"]) TILE_OF[`door_${d.key}_${j}_${side}`] = {design: d, side, cell: j};
  }
  TILE_OF[`door_${d.key}_edge`] = {design: d, edge: true};
}

/**
 * Pure function. The texture family of a door tile for textures/families.js: edges are "grain", drawn designs "free", anything else null (the caller's
 * own rule: "prop").
 *
 * @example familyOfDoors("door_boards_oak_edge") // "grain"
 * @example familyOfDoors("door_shoji_0_a") // "free"
 * @example familyOfDoors("door_boards_oak_0_a") // null
 */
export function familyOfDoors(name) {
  const spec = TILE_OF[name];
  if (!spec) return null;
  if (spec.edge) return "grain";
  return DRAWN.has(spec.design.key) ? "free" : null;
}

/** Query. Tile name to its base colour (for the block registry's particle colour). @example tileColor("door_boards_oak_0_a") // "#9a7248" */
export const tileColor = name => (TILE_OF[name] ? TILE_OF[name].design.edge : null);

/**
 * Pure function. The face spec of a leaf of a design: a name per cell row (with `*` where the handle matters) for the broad faces, the edge tile for the rest.
 *
 * @param {string} key - design key
 * @returns {{faces: string[], sides: string}} faces is indexed by cell row j (bottom to top)
 *
 * @example leafFaces("boards_oak") // {faces: ["door_boards_oak_0_*", "door_boards_oak_1_*"], sides: "door_boards_oak_edge"}
 * @example leafFaces("jail").faces[0] // "door_jail_0"
 */
export function leafFaces(key) {
  const d = DESIGNS[key];
  if (!d) throw new Error(`doors/tiles.js: unknown design ${key}`);
  return {faces: Array.from({length: d.rows}, (_, j) => (d.sym ? `door_${key}_${j}` : `door_${key}_${j}_*`)), sides: `door_${key}_edge`};
}

/** Command. Paints a door tile: a cell of the picture, or the plain edge. */
function paint(t, color, rng, name) {
  const spec = TILE_OF[name];
  if (spec.edge) grain(t, rng, hex(spec.design.edge), {std: 4});
  else paintCell(t, spec.design, spec.side, spec.cell);
}

/** Query. Tile name to painter, for textures/recipes.js (a painter takes tile, colour, rng, name). */
export const doorTileRecipes = () => Object.fromEntries(Object.keys(TILE_OF).map(name => [name, paint]));
/** Query. Tile names with exact 0/255 alpha, and tile names that blend (textures.js adds them to its sets). */
const namesWhere = alpha => new Set(Object.entries(TILE_OF).filter(([, s]) => !s.edge && s.design.alpha === alpha).map(([n]) => n));
export const DOOR_CUTOUT = namesWhere("cutout");
export const DOOR_BLEND = namesWhere("blend");
