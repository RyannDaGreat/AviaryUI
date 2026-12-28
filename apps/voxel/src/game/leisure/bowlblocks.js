/**
 * The blocks of a bowling alley: the Bowling Lane (a one-block-wide strip of polished boards with a gutter on each side, along x or z), the Pin Deck that ends it
 * (a lane end with a pit and a cushioned back wall, in four facings), and the Ball Rack. A row of lane blocks leading away from the front of a pin deck is
 * one lane; leisure/runtime.js stands the ten pins on the deck and rolls the ball down the row (the pins and the ball are not blocks).
 *
 * The front of a deck is its open end, the -z face of the root block (turned like the Beehive): the lane runs out of the front. All blocks are `late` and `noItem`, so
 * `registerBowlingBlocks` runs last in blocks.js and no older id moves; their items are made in leisure/items.js.
 */
import {turnBox} from "../sundries/blockdefs.js";
import {planks} from "../textures/wood.js";

/** Facing letters in block keys: the root deck is "pin_deck" (north), then `_e`, `_s`, `_w`. */
const FACING_LETTERS = "nesw";
/** Map colours of the lane, the pit and the rack. */
const COLOUR = {lane: "#d4a96a", pit: "#22222a", rack: "#8a5a34"};
/** Tiles of the alley. */
const T = {laneZ: "bowl_lane_z", laneX: "bowl_lane_x", wood: "bowl_wood", pit: "bowl_pit", cushion: "bowl_cushion", wall: "bowl_wall", rack: "bowl_rack"};
/** The four balls on the rack (tile names, painted in `bowlTileRecipes`). */
const BALL_TILES = ["bowl_ball_red", "bowl_ball_blue", "bowl_ball_green", "bowl_ball_purple"];
/** Strengths. */
const LANE_HARDNESS = 1.2, DECK_HARDNESS = 1.5, RACK_HARDNESS = 0.8;

/** Pure function. A box with one tile on all six faces, or the six given. @example box(0, 0, 0, 4, 4, 4, "t")[6].length // 6 */
const box = (x0, y0, z0, x1, y1, z1, tile) => [x0, y0, z0, x1, y1, z1, Array.isArray(tile) ? tile : Array(6).fill(tile)];

/**
 * Pure function. The boxes of a lane block in 16ths: the boards between two gutters, which run along z or along x. Face order +x -x +y -y +z -z.
 *
 * @example laneBoxes("z")[0].slice(0, 6) // [2, 0, 0, 14, 2, 16]
 * @example laneBoxes("x")[0].slice(0, 6) // [0, 0, 2, 16, 2, 14]
 */
export function laneBoxes(axis) {
  const top = axis === "z" ? T.laneZ : T.laneX, boards = [T.wood, T.wood, top, T.wood, T.wood, T.wood], gutter = [T.pit, T.pit, top, T.pit, T.pit, T.pit];
  return axis === "z"
    ? [box(2, 0, 0, 14, 2, 16, boards), box(0, 0, 0, 2, 1, 16, gutter), box(14, 0, 0, 16, 1, 16, gutter)]
    : [box(0, 0, 2, 16, 2, 14, boards), box(0, 0, 0, 16, 1, 2, gutter), box(0, 0, 14, 16, 1, 16, gutter)];
}

/**
 * The boxes of a pin deck with its open end toward -z: the lane for the first 12 sixteenths, then the pit (a floor a step lower between two kickback plates)
 * and the back wall, whose front face is painted. The pins stand on the lane part (leisure/bowling.js SPOTS).
 */
export const PIN_DECK_BOXES = [
  box(2, 0, 0, 14, 2, 12, [T.wood, T.wood, T.laneZ, T.wood, T.wood, T.wood]),
  box(0, 0, 0, 2, 1, 14, [T.pit, T.pit, T.laneZ, T.pit, T.pit, T.pit]), box(14, 0, 0, 16, 1, 14, [T.pit, T.pit, T.laneZ, T.pit, T.pit, T.pit]),
  box(2, 0, 12, 14, 1, 14, T.pit),
  box(2, 1, 12, 3, 6, 14, T.cushion), box(13, 1, 12, 14, 6, 14, T.cushion),
  box(0, 0, 14, 16, 14, 16, [T.cushion, T.cushion, T.cushion, T.cushion, T.cushion, T.wall]),
];

/** The ball rack: a low wooden tray with a lip and four balls in a square. */
export const BALL_RACK_BOXES = [
  box(1, 0, 1, 15, 2, 15, T.rack), box(1, 2, 1, 15, 4, 3, T.rack), box(1, 2, 13, 15, 4, 15, T.rack), box(1, 2, 3, 3, 4, 13, T.rack), box(13, 2, 3, 15, 4, 13, T.rack),
  box(3, 2, 3, 8, 7, 8, BALL_TILES[0]), box(8, 2, 3, 13, 7, 8, BALL_TILES[1]), box(3, 2, 8, 8, 7, 13, BALL_TILES[2]), box(8, 2, 8, 13, 7, 13, BALL_TILES[3]),
];

/**
 * Pure function. The key of the Pin Deck block in a facing (0 n, 1 e, 2 s, 3 w).
 *
 * @example pinDeckKey(0) // "pin_deck"
 * @example pinDeckKey(3) // "pin_deck_w"
 */
export const pinDeckKey = facing => facing ? `pin_deck_${FACING_LETTERS[facing]}` : "pin_deck";

/** Command. A box with its tile names turned into tile layers. Registers the tiles. */
const layered = (boxes, registerTile, color) => boxes.map(b => [...b.slice(0, 6), b[6].map(n => registerTile(n, color))]);

/**
 * Command. Registers the bowling blocks (appends to the registry): the Pin Deck in four facings, the Bowling Lane along z and along x, the Ball Rack.
 *
 * @param {Function} def - blocks.js `def` @param {Function} registerTile - blocks.js `registerTile(name, color)` @param {Record<string, number>} ID - key to id, read when a click places one
 */
export function registerBowlingBlocks(def, registerTile, ID) {
  const own = {late: true, noItem: true, shape: "box", opaque: false, lightBlock: 0, hardness: LANE_HARDNESS, tool: "axe", sound: "wood", cat: "function"};
  for (let f = 0; f < 4; f++) {
    const boxes = layered(PIN_DECK_BOXES.map(b => turnBox(b, f)), registerTile, COLOUR.pit);
    def(pinDeckKey(f), "Small Pin Deck", T.wood, {...own, hardness: DECK_HARDNESS, color: COLOUR.pit, facing: f, item: "pin_deck", bowl: "deck", boxes,
      placeVia: (hit, facing) => ID[pinDeckKey((facing + 2) % 4)],
      desc: "Ten pins at the end of a lane. Right click to bowl."});
  }
  def("bowling_lane", "Small Bowling Lane", T.wood, {...own, color: COLOUR.lane, item: "bowling_lane", bowl: "lane", boxes: layered(laneBoxes("z"), registerTile, COLOUR.lane),
    placeVia: (hit, facing) => ID[facing % 2 ? "bowling_lane_x" : "bowling_lane"], desc: "Lay a row from a pin deck. Right click to bowl."});
  def("bowling_lane_x", "Small Bowling Lane", T.wood, {...own, color: COLOUR.lane, item: "bowling_lane", bowl: "lane", boxes: layered(laneBoxes("x"), registerTile, COLOUR.lane),
    desc: "Lay a row from a pin deck. Right click to bowl."});
  def("ball_rack", "Small Ball Rack", T.rack, {...own, hardness: RACK_HARDNESS, color: COLOUR.rack, item: "ball_rack", boxes: layered(BALL_RACK_BOXES, registerTile, COLOUR.rack),
    desc: "Bowling balls on a tray. Set it where you stand."});
}

/* ---------------------------------------------------------------- tiles ---------------------------------------------------------------- */

/** Maple of the boards, its seam and dark tint, the gutter, the dots and the foul line. */
const MAPLE = [222, 180, 116], MAPLE_SEAM = [168, 124, 76], MAPLE_DARK = [200, 158, 98], GUTTER = [52, 56, 70], GUTTER_EDGE = [86, 92, 110], DOT = [92, 64, 40];
/** Columns of the gutter on each side and the width of one board, in pixels. */
const GUTTER_PX = 2, BOARD_PX = 3;
/** Rows of the dots: the lane marks that guide the aim. */
const DOT_ROW = 8, DOT_COLUMNS = [5, 8, 11];

/**
 * Command. The top of a lane: gutters at the edges, four boards between with a seam between each and a row of three aim dots. `across` is the direction the
 * lane's width runs in the tile (x for a lane along z, y for a lane along x).
 */
function laneTop(along) {
  return (t, c, r) => {
    const tones = Array.from({length: 4}, () => r() < 0.5 ? MAPLE : MAPLE_DARK);
    t.each((px, py) => {
      const across = along === "z" ? px : py, length = along === "z" ? py : px;
      if (across < GUTTER_PX || across >= 16 - GUTTER_PX) return across === GUTTER_PX - 1 || across === 16 - GUTTER_PX ? GUTTER_EDGE : GUTTER;
      const lane = across - GUTTER_PX, board = Math.floor(lane / BOARD_PX);
      if (lane % BOARD_PX === 0 && lane > 0) return MAPLE_SEAM;
      const dot = length === DOT_ROW && DOT_COLUMNS.includes(along === "z" ? px : py);
      return dot ? DOT : tones[Math.min(board, 3)];
    });
  };
}

/** Command. The back wall's cushion: dark red padding with stitched panels. */
function cushion(t, c, r) {
  t.each((x, y) => (x % 8 === 0 || y % 8 === 0) ? [70, 26, 28] : r() < 0.2 ? [108, 44, 44] : [92, 36, 38]);
}

/** Command. The front of the back wall: the cushion with a row of bright pin marks. */
function wallFace(t, c, r) {
  cushion(t, c, r);
  for (const x of [3, 8, 13]) { t.rect(x - 1, 6, 3, 1, [236, 232, 220]); t.rect(x, 7, 1, 3, [236, 232, 220]); t.rect(x - 1, 10, 3, 1, [210, 52, 48]); }
}

/** Command. The dark floor of the pit and the gutters. */
function pit(t, c, r) { t.each(() => r() < 0.15 ? [38, 38, 48] : [28, 28, 36]); }

/** Command. A ball: a flat colour with a dark edge and a bright speck. */
const ball = rgb => (t, c, r) => t.each((x, y) => {
  const edge = x === 0 || y === 0 || x === 15 || y === 15;
  if (edge) return rgb.map(v => Math.round(v * 0.55));
  if (x >= 3 && x <= 5 && y >= 3 && y <= 4) return rgb.map(v => Math.min(255, v + 80));
  return r() < 0.1 ? rgb.map(v => Math.round(v * 0.9)) : rgb;
});

/** Query. The painters of the alley's tiles, for textures/recipes.js. @returns {Record<string, Function>} tile name to painter (tile, colour, rng) */
export function bowlTileRecipes() {
  return {
    [T.laneZ]: laneTop("z"), [T.laneX]: laneTop("x"), [T.wood]: (t, c, r) => planks(t, [168, 120, 70], r), [T.rack]: (t, c, r) => planks(t, [150, 100, 60], r),
    [T.pit]: pit, [T.cushion]: cushion, [T.wall]: wallFace,
    bowl_ball_red: ball([200, 58, 52]), bowl_ball_blue: ball([54, 96, 204]), bowl_ball_green: ball([60, 164, 88]), bowl_ball_purple: ball([144, 72, 176]),
  };
}
