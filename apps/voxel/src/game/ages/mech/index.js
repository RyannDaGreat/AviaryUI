/**
 * Machine runtimes of the seven Ages built after the first three, by Age id (classes extending AgeRuntime, like mech/kettle.js).
 * manager.js merges this table into its own.
 */
import {GloamRuntime} from "./gloam.js";
import {MoorRuntime} from "./moor.js";
import {KilnRuntime} from "./kilnglass.js";
import {HushRuntime} from "./hushbell.js";
import {RopeRuntime} from "./ropeway.js";
import {MereRuntime} from "./mirrormere.js";
import {SaltRuntime} from "./saltcellar.js";

export const PLACE_RUNTIMES = {gloam: GloamRuntime, moor: MoorRuntime, kilnglass: KilnRuntime, hushbell: HushRuntime, ropeway: RopeRuntime, mirrormere: MereRuntime, saltcellar: SaltRuntime};
