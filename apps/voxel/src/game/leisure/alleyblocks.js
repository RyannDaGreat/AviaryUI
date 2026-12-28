/**
 * The blocks of the full-size bowling alley (alley.js): the Pinsetter that marks the pit of a lane, the Ball Return where the ball comes back, and the Bowling Ball Rack.
 * The lane itself is plain blocks (boards, gutters, a pit) that leisure/hall.js lays out; leisure/alleysite.js draws the pins, the ball, the hood, the screens and the
 * markings on top of them around a Pinsetter. The tiles are the ones of the small lane (bowlblocks.js), so this adds no tile layers.
 *
 * Like the small lane these blocks are `late` and `noItem`: `registerAlleyBlocks` runs last in blocks.js and no older id moves; the items are made in leisure/alleyitems.js.
 * Each block is in four facings; the front of a block is its -z face, turned like the Beehive.
 */
import {turnBox} from "../sundries/blockdefs.js";

/** Facing letters in block keys: the root is the north one, then `_e`, `_s`, `_w`. */
const FACING_LETTERS = "nesw";
/** Tiles of the small lane's blocks (painted in bowlblocks.js `bowlTileRecipes`). */
const T = {wood: "bowl_wood", pit: "bowl_pit", cushion: "bowl_cushion", rack: "bowl_rack"};
/** Map colours, and the strength of a block. */
const COLOUR = {pinsetter: "#22222a", ret: "#4a2a2e", rack: "#8a5a34"}, HARDNESS = 1.5;

/** Pure function. A box with one tile on all six faces. @example box(0, 0, 0, 4, 4, 4, "t")[6].length // 6 */
const box = (x0, y0, z0, x1, y1, z1, tile) => [x0, y0, z0, x1, y1, z1, Array(6).fill(tile)];

/** The pinsetter: the dark floor of the pit with the sensor stud that the machine above it reads, front toward the approach. */
export const PINSETTER_BOXES = [box(0, 0, 0, 16, 14, 16, T.pit), box(5, 14, 5, 11, 16, 11, T.cushion)];
/** The ball return: a low metal base, and a hood over its back half that the ball rolls into (the cradle is the front half, 8 sixteenths up). */
export const BALL_RETURN_BOXES = [
  box(0, 0, 0, 16, 8, 16, T.pit), box(0, 8, 10, 16, 16, 16, T.cushion), box(0, 8, 0, 2, 12, 10, T.cushion), box(14, 8, 0, 16, 12, 10, T.cushion), box(0, 14, 7, 16, 16, 10, T.cushion),
];
/** The ball rack: one shelf with a back board, two posts and a lip. A ball (alley.js BALL_R) rests on the shelf, drawn by leisure/alleysite.js. */
export const BALL_SHELF_BOXES = [
  box(0, 0, 0, 16, 2, 16, T.rack), box(0, 2, 13, 16, 14, 16, T.rack), box(0, 2, 0, 2, 12, 13, T.rack), box(14, 2, 0, 16, 12, 13, T.rack), box(2, 2, 0, 14, 4, 2, T.rack),
];

/** The models: key stem, display name, description, boxes, map colour, and the field that tells leisure/runtime.js what the block is. */
const MODELS = [
  {key: "pinsetter", name: "Pinsetter", boxes: PINSETTER_BOXES, color: COLOUR.pinsetter, desc: "Lane pit, 21 blocks past the foul line. Sets the pins.", mark: {bowl: "alley"}},
  {key: "ball_return", name: "Ball Return", boxes: BALL_RETURN_BOXES, color: COLOUR.ret, desc: "The ball comes back here after each roll. Right click to take.", mark: {bowl: "return"}},
  {key: "bowling_rack", name: "Bowling Ball Rack", boxes: BALL_SHELF_BOXES, color: COLOUR.rack, desc: "Ball shelf. A row of six has every ball. Right click.", mark: {bowl: "rack"}},
];

/**
 * Pure function. The key of a model in a facing (0 north, 1 east, 2 south, 3 west).
 *
 * @example alleyKey("pinsetter", 0) // "pinsetter"
 * @example alleyKey("ball_return", 3) // "ball_return_w"
 */
export const alleyKey = (stem, facing) => facing ? `${stem}_${FACING_LETTERS[facing]}` : stem;

/** Command. A box with its tile names turned into tile layers. Registers the tiles. */
const layered = (boxes, registerTile, color) => boxes.map(b => [...b.slice(0, 6), b[6].map(n => registerTile(n, color))]);

/**
 * Command. Registers the alley blocks (appends to the registry): the Pinsetter, the Ball Return and the Bowling Ball Rack, each in four facings.
 *
 * @param {Function} def - blocks.js `def` @param {Function} registerTile - blocks.js `registerTile(name, color)` @param {Record<string, number>} ID - key to id, read when a click places one
 */
export function registerAlleyBlocks(def, registerTile, ID) {
  const own = {late: true, noItem: true, shape: "box", opaque: false, lightBlock: 0, hardness: HARDNESS, tool: "axe", sound: "wood", cat: "function"};
  for (const m of MODELS) for (let f = 0; f < 4; f++) {
    def(alleyKey(m.key, f), m.name, T.wood, {...own, ...m.mark, color: m.color, facing: f, item: m.key, boxes: layered(m.boxes.map(b => turnBox(b, f)), registerTile, m.color),
      placeVia: (hit, facing) => ID[alleyKey(m.key, (facing + 2) % 4)], desc: m.desc});
  }
}
