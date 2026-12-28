/**
 * Blocks of the big structures. `registerVastBlocks(def)` is called once from blocks.js before the derived arrays; ids are appended in this
 * order, so older ids never move. Each structure keeps its own list (PALETTE DISCIPLINE: its blocks are placed only in that structure).
 */
import {registerUndermereBlocks} from "./undermere/blocks.js";
import {registerSiloBlocks} from "./silo/blocks.js";
import {registerShipBlocks} from "./ship/blocks.js";
import {registerOldAnnexSigns} from "../testlab/blockdefs.js";

/**
 * Command. Registers every block of the big structures.
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerVastBlocks(def) {
  registerUndermereBlocks(def);
  registerSiloBlocks(def);
  registerShipBlocks(def);
  registerOldAnnexSigns(def); // chamber signs 10 to 15 of the test facility's Old Annex
}
