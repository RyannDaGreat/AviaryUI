/**
 * The arcade cabinet blocks: one small cabinet per game (cabinets.js), in four facings, with a glowing screen. A right click opens the game over the world
 * (arcade/use.js). `registerCabinetBlocks` runs last in blocks.js, so no older block id moves. Every block is `late` and `noItem` for the block-item loops
 * of items.js; every block carries `cabinet: <game id>` and the facing-north block of each game gets its item in `registerCabinetItems` (arcade/items.js).
 */
import {turnBox} from "../sundries/blockdefs.js";
import {CABINETS, cabinetKey} from "./cabinets.js";
import {tileNames, DECK_TILE, ROOF_TILE} from "./tiles.js";

/** Block light of a lit screen (torches are 14), and the strength of the cabinet. */
const SCREEN_LIGHT = 7, HARDNESS = 1.5;
/** The boxes in 16ths, the front toward -z, in the order lower body, control deck, screen housing. Face order +x -x +y -y +z -z. */
const BODY = [2, 0, 4, 14, 6, 14], DECK = [2, 6, 0, 14, 8, 9], HOUSING = [2, 8, 5, 14, 16, 14];

/** Pure function. The three boxes of a cabinet with their face tiles. @example cabinetBoxes({front: "f", side: "s"}).length // 3 */
export const cabinetBoxes = ({front, side}) => [
  [...BODY, [side, side, side, side, side, front]],
  [...DECK, [side, side, DECK_TILE, side, side, front]],
  [...HOUSING, [side, side, ROOF_TILE, side, side, front]],
];

/** Pure function. The colour of a cabinet as a block colour (particles, map). @example hexOf([255, 0, 16]) // "#ff0010" */
const hexOf = c => `#${c.map(v => v.toString(16).padStart(2, "0")).join("")}`;

/**
 * Command. Registers the cabinets in four facings each (appends to the registry).
 *
 * @param {{def: Function, registerTile: Function}} api - blocks.js helpers
 * @param {Record<string, number>} ID - blocks.js key to id (read by the placement function after registration)
 */
export function registerCabinetBlocks({def, registerTile}, ID) {
  for (const cabinet of CABINETS) {
    const names = tileNames(cabinet.id), color = hexOf(cabinet.body);
    for (let facing = 0; facing < 4; facing++) {
      const boxes = cabinetBoxes(names).map(box => turnBox(box, facing)).map(box => [...box.slice(0, 6), box[6].map(n => registerTile(n, color))]);
      def(cabinetKey(cabinet.id, facing), `${cabinet.title} Cabinet`, names.side, {late: true, noItem: true, cabinet: cabinet.id, shape: "box", opaque: false, lightBlock: 0, facing,
        item: cabinetKey(cabinet.id), hardness: HARDNESS, tool: "any", sound: "metal", color, light: SCREEN_LIGHT, lightColor: hexOf(cabinet.screen), cat: "function", boxes,
        placeVia: (hit, playerFacing) => ID[cabinetKey(cabinet.id, (playerFacing + 2) % 4)],
        desc: `An arcade cabinet. Right click to play ${cabinet.title}.`});
    }
  }
}
