/**
 * Registers the door blocks. blocks.js calls `registerDoorBlocks(api)` once, after the furniture blocks and before the derived typed arrays,
 * so no older block id moves. It defines the stand-in `mb_moving` (the cells of a construct while it moves, see multiblock/manager.js)
 * and every kind of kinds.js.
 */
import {defineMultiblock} from "../multiblock/define.js";
import {DOOR_KINDS} from "./kinds.js";
import {registerMaterialBlocks} from "./materials.js";

/**
 * Command. Appends the stand-in block and every door kind to the registry.
 *
 * @param {{def: Function, registerTile: Function, faceTileNames: Function}} api - blocks.js helpers
 */
export function registerDoorBlocks(api) {
  api.def("mb_moving", "Moving Part", null, {shape: "box", boxes: [], solid: false, opaque: false, lightBlock: 0, noItem: true, hardness: 0, tool: "any", cat: "build", replaceable: false});
  for (const spec of DOOR_KINDS) defineMultiblock(api, spec);
  registerMaterialBlocks(api.def);
}
