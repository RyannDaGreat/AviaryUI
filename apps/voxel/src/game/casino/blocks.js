/**
 * The casino game blocks of the Lucky Mile resorts: a slot machine, three felt tables, a wheel, a claw machine, a cashier cage, a prize counter and a sports board.
 * Each is a box model made only of tiles that already exist (no new tile layer: the block tile array is nearly full), in four facings like the arcade cabinets
 * (arcade/blockdefs.js). A right click on one opens its game (casino/use.js); the blocks carry `casino: <game id>`.
 *
 * `registerCasinoBlocks` runs last in blocks.js, so no older block id moves. Every block is `late` and `noItem`: they are only found in the resorts.
 * Block keys: the north-facing block of a game is `casino_<game>`, then `_e`, `_s`, `_w` (the front looks that way).
 */
import {turnBox} from "../sundries/blockdefs.js";

/** Facing letters in block keys: the root block is north, then east, south, west. */
const FACING_LETTERS = "nesw";
/** Hardness of the machines: a cabinet's. Light of a lit screen (torches are 14). */
const HARDNESS = 1.5, SCREEN_LIGHT = 7;

/** Pure function. The six face tiles of a box in face order (+x -x +y -y +z -z): `side` on the four sides, `top` up, `front` on the -z face. @example tiles("a", "b", "c") // ["a", "a", "b", "a", "a", "c"] */
const tiles = (side, top = side, front = side) => [side, side, top, side, side, front];

/**
 * The games. `id` is the game id the use handler opens, `title` the name of the block, `desc` what the player is told, `color` the map colour, `light` and `lightColor` its glow,
 * `boxes` the model facing north (front at z = 0, 16ths of a block), `glass` true when part of the model is glass.
 */
export const CASINO_BLOCKS = [
  {id: "slots", title: "Slot Machine", color: "#c8283c", light: SCREEN_LIGHT, lightColor: "#ffd45a", desc: "A slot machine for chips. Right click to play.", boxes: [
    [2, 0, 5, 14, 16, 15, tiles("fp_red", "fp_yellow", "ap_tv_on")],
    [2, 5, 0, 14, 7, 5, tiles("fm_brass", "fm_brass", "fm_black")],
    [6, 1, 2, 10, 5, 5, tiles("fm_black")],
  ]},
  {id: "blackjack", title: "Card Table", color: "#2f7a46", desc: "A felt table with a dealer: blackjack for chips. Right click to play.", boxes: [
    [0, 10, 0, 16, 13, 16, tiles("fw_walnut", "fabtop_green", "fw_walnut")],
    [1, 0, 1, 4, 10, 4, tiles("fm_black")], [12, 0, 1, 15, 10, 4, tiles("fm_black")], [1, 0, 12, 4, 10, 15, tiles("fm_black")], [12, 0, 12, 15, 10, 15, tiles("fm_black")],
    [4, 13, 3, 6, 13.5, 6, tiles("fp_white")], [8, 13, 4, 10, 13.5, 7, tiles("fp_red")],
  ]},
  {id: "roulette", title: "Roulette Table", color: "#2f7a46", desc: "A roulette table with a wheel: bet chips. Right click to play.", boxes: [
    [0, 10, 0, 16, 13, 16, tiles("fw_walnut", "fabtop_green", "fw_walnut")],
    [1, 0, 1, 4, 10, 4, tiles("fm_black")], [12, 0, 1, 15, 10, 4, tiles("fm_black")], [1, 0, 12, 4, 10, 15, tiles("fm_black")], [12, 0, 12, 15, 10, 15, tiles("fm_black")],
    [3, 13, 3, 13, 14, 13, tiles("fw_dark", "fp_red", "fw_dark")], [5, 14, 5, 11, 15, 11, tiles("fp_black", "fp_black", "fp_black")], [7, 15, 7, 9, 16, 9, tiles("fm_brass")],
  ]},
  {id: "dice", title: "Dice Table", color: "#2f7a46", desc: "A felt table with rails: a dice game for chips. Right click to play.", boxes: [
    [0, 9, 0, 16, 12, 16, tiles("fw_walnut", "fabtop_green", "fw_walnut")],
    [0, 12, 0, 16, 15, 2, tiles("fw_dark")], [0, 12, 14, 16, 15, 16, tiles("fw_dark")], [0, 12, 2, 2, 15, 14, tiles("fw_dark")], [14, 12, 2, 16, 15, 14, tiles("fw_dark")],
    [1, 0, 1, 4, 9, 4, tiles("fm_black")], [12, 0, 1, 15, 9, 4, tiles("fm_black")], [1, 0, 12, 4, 9, 15, tiles("fm_black")], [12, 0, 12, 15, 9, 15, tiles("fm_black")],
    [6, 12, 6, 8, 14, 8, tiles("fp_white")], [9, 12, 8, 11, 14, 10, tiles("fp_white")],
  ]},
  {id: "wheel", title: "Wheel of Fortune", color: "#e8b030", light: 6, lightColor: "#ffd45a", desc: "A big wheel with prizes in chips. Right click to spin.", boxes: [
    [3, 0, 5, 13, 2, 11, tiles("fm_black")], [7, 2, 7, 9, 5, 9, tiles("fm_brass")],
    [0, 5, 7, 16, 16, 9, tiles("fp_yellow", "fp_yellow", "rug_stripe")], [6, 9, 5, 10, 12, 7, tiles("fp_red")],
  ]},
  {id: "claw", title: "Claw Machine", color: "#e86aa0", light: 6, lightColor: "#ffb0e0", desc: "A claw machine for chips. Right click to play.", glass: true, boxes: [
    [1, 0, 1, 15, 6, 15, tiles("fab_pink", "fabtop_pink", "fab_pink")], [1, 6, 1, 15, 16, 15, tiles("glass")], [2, 6, 2, 14, 7, 14, tiles("fp_yellow")], [7, 13, 7, 9, 16, 9, tiles("fm_steel")],
  ]},
  {id: "cage", title: "Cashier Window", color: "#b89050", desc: "The cage: swap Gnome Coins for chips and chips back for coins. Right click to talk to the cashier.", glass: true, boxes: [
    [0, 0, 6, 16, 12, 16, tiles("fw_walnut", "fw_oak", "fw_walnut")], [0, 12, 6, 16, 16, 8, tiles("glass")], [0, 12, 8, 16, 14, 14, tiles("fm_brass")],
  ]},
  {id: "prizes", title: "Prize Counter", color: "#7a4ea0", light: 6, lightColor: "#fff0c0", desc: "Chips for prizes. Right click to look.", glass: true, boxes: [
    [0, 0, 2, 16, 8, 16, tiles("fw_walnut", "fw_oak", "fw_walnut")], [1, 8, 3, 15, 14, 14, tiles("glass")], [1, 14, 3, 15, 15, 14, tiles("fm_brass")],
  ]},
  {id: "board", title: "Sports Board", color: "#2a2a34", light: SCREEN_LIGHT, lightColor: "#a8e0ff", desc: "A wall screen of today's races and scores. Right click to read.", boxes: [
    [0, 2, 12, 16, 14, 16, tiles("fm_black", "fm_black", "ap_tv_on")],
  ]},
];

/** Pure function. The block key of a casino block in a facing (0 north, 1 east, 2 south, 3 west). @example casinoKey("slots", 0) // "casino_slots" @example casinoKey("slots", 2) // "casino_slots_s" */
export const casinoKey = (id, facing = 0) => `casino_${id}${facing ? `_${FACING_LETTERS[facing]}` : ""}`;

/** Query. The block table row of a game, or undefined. @example gameBlock("slots").title // "Slot Machine" */
export const gameBlock = id => CASINO_BLOCKS.find(b => b.id === id);

/**
 * Command. Registers the casino blocks in four facings each (appends to the registry).
 *
 * @param {{def: Function, registerTile: Function}} api - blocks.js helpers
 * @param {Record<string, number>} ID - blocks.js key to id (read by the placement function after registration)
 */
export function registerCasinoBlocks({def, registerTile}, ID) {
  for (const game of CASINO_BLOCKS) for (let facing = 0; facing < 4; facing++) {
    const boxes = game.boxes.map(box => turnBox(box, facing)).map(box => [...box.slice(0, 6), box[6].map(n => registerTile(n, game.color))]);
    def(casinoKey(game.id, facing), game.title, game.boxes[0][6][0], {late: true, noItem: true, casino: game.id, shape: "box", opaque: false, lightBlock: 0, facing, hardness: HARDNESS, tool: "any", sound: "metal",
      color: game.color, light: game.light ?? 0, ...(game.lightColor ? {lightColor: game.lightColor} : {}), cat: "function", boxes, alpha: game.glass ? "blend" : null,
      placeVia: (hit, playerFacing) => ID[casinoKey(game.id, (playerFacing + 2) % 4)], desc: game.desc});
  }
}
