/**
 * Generators of the seven Ages built after the first three, by Age id: each is `(seed) => {column, surfaceY}` like gen/kettle.js.
 * terrainAge.js merges this table into its own.
 */
import {gloamGenerator} from "./gloam.js";
import {moorGenerator} from "./moor.js";
import {kilnGenerator} from "./kilnglass.js";
import {hushGenerator} from "./hushbell.js";
import {ropeGenerator} from "./ropeway.js";
import {mereGenerator} from "./mirrormere.js";
import {saltGenerator} from "./saltcellar.js";

export const PLACE_GENERATORS = {gloam: gloamGenerator, moor: moorGenerator, kilnglass: kilnGenerator, hushbell: hushGenerator, ropeway: ropeGenerator, mirrormere: mereGenerator, saltcellar: saltGenerator};
