/**
 * The Town Board block: two posts, a roofed board of oak planks with notes pinned to it. A right click opens the notice board of the settlement it stands in
 * (jobs for coins, your standing, the treasury and tax: shops/civic.js). The town plazas, the town halls and the Great Lantern plaza of the city carry one.
 *
 * Four facings (the front is the -z face of the root block, turned like the Beehive); every block is `late` and `noItem` and breaks to nothing: it is part of
 * the settlement, not something to build with. `registerTownBoardBlocks` runs last in blocks.js, so no older block id moves.
 */
import {turnBox} from "../sundries/blockdefs.js";
import {planks} from "../textures/wood.js";

/** Tiles: the pinned notes (painted here), and the dark oak planks of the posts and the roof (shared with the Bell, sundries/tiles.js). */
const FACE = "townboard_face", WOOD = "oak_planks", POST = "bell_beam";
/** Facing letters in block keys: the root block is "town_board" (north), then `_e`, `_s`, `_w`. */
const FACING_LETTERS = "nesw";
/** Block colour (particles, map). */
const COLOR = "#a07a4c";
/** Strength of the board (it takes an axe a while). */
const HARDNESS = 3;

/**
 * Pure function. A box with one tile on every face, or with six given face tiles.
 *
 * @example box(0, 0, 0, 4, 4, 4, "t")[6].length // 6
 * @example box(0, 0, 0, 4, 4, 4, ["a", "a", "a", "a", "b", "b"])[6][4] // "b"
 */
const box = (x0, y0, z0, x1, y1, z1, tile) => [x0, y0, z0, x1, y1, z1, Array.isArray(tile) ? tile : Array(6).fill(tile)];

/** The boxes in 16ths, front toward -z: two posts, the board (notes on both faces) and a roof. Face order +x -x +y -y +z -z. */
export const TOWN_BOARD_BOXES = [
  box(1, 0, 6, 3, 14, 10, POST), box(13, 0, 6, 15, 14, 10, POST),
  box(0, 4, 7, 16, 14, 9, [WOOD, WOOD, WOOD, WOOD, FACE, FACE]),
  box(0, 14, 5, 16, 16, 11, POST),
];

/**
 * Pure function. The key of the Town Board block in a facing (0 n, 1 e, 2 s, 3 w).
 *
 * @example townBoardKey(0) // "town_board"
 * @example townBoardKey(2) // "town_board_s"
 */
export const townBoardKey = facing => facing ? `town_board_${FACING_LETTERS[facing]}` : "town_board";

/**
 * Command. Registers the Town Board in four facings (appends to the registry).
 *
 * @param {Function} def - blocks.js `def` @param {Function} registerTile - blocks.js `registerTile(name, color)`
 */
export function registerTownBoardBlocks(def, registerTile) {
  for (let f = 0; f < 4; f++) {
    const boxes = TOWN_BOARD_BOXES.map(b => turnBox(b, f)).map(b => [...b.slice(0, 6), b[6].map(n => registerTile(n, COLOR))]);
    def(townBoardKey(f), "Town Board", WOOD, {late: true, noItem: true, townBoard: true, shape: "box", opaque: false, lightBlock: 0, facing: f, item: "town_board", drop: null,
      hardness: HARDNESS, tool: "axe", sound: "wood", color: COLOR, cat: "function", boxes,
      desc: "The notice board of a settlement. Jobs for coins, the town's treasury and tax, and what the town thinks of you. Right click to read it."});
  }
}

/** The pinned notes of the board: x, y, width, height in pixels. */
const NOTES = [[1, 2, 5, 5], [8, 1, 6, 4], [3, 9, 5, 5], [10, 7, 4, 6]];
/** Paper, its shadow, ink and the pin. */
const PAPER = [226, 212, 172], PAPER_SHADE = [190, 172, 128], INK = [92, 70, 52], PIN = [178, 72, 62], OAK = [160, 122, 78];

/** Command. The board's face: oak planks with notes pinned on, each with a few lines of ink and a red pin. */
function townboardFace(t, c, r) {
  planks(t, OAK, r);
  for (const [x, y, w, h] of NOTES) {
    t.rect(x, y, w, h, PAPER);
    for (let i = 0; i < w; i++) t.set(x + i, y + h - 1, PAPER_SHADE);
    for (let line = y + 2; line < y + h - 1; line += 2) for (let i = 1; i < w - 1; i++) if ((i + line) % 3) t.set(x + i, line, INK);
    t.set(x + (w >> 1), y, PIN);
  }
}

/** Query. Painter of the board's tile, for textures/recipes.js. @returns {Record<string, Function>} tile name to painter (tile, colour, rng) */
export const townBoardTileRecipes = () => ({[FACE]: townboardFace});
