/** Demos of the big structures. demos.js lists each group in its own Demos menu section; `VAST_DEMOS` is all of them with the levels (universe/home.js looks a demo up by id). */
import {DEMOS as UNDERMERE_DEMOS} from "./undermere/demos.js";
import {DEMOS as SILO_DEMOS} from "./silo/demos.js";
import {DEMOS as SHIP_DEMOS} from "./ship/demos.js";
import {DEMOS as ANNEX_DEMOS} from "./annex/demos.js";
import {LIMINAL_DEMOS} from "../liminal/index.js";

export {UNDERMERE_DEMOS, SILO_DEMOS, SHIP_DEMOS, ANNEX_DEMOS};
export const VAST_DEMOS = [...UNDERMERE_DEMOS, ...SILO_DEMOS, ...SHIP_DEMOS, ...ANNEX_DEMOS, ...LIMINAL_DEMOS]; // and the Yellow Rooms, the field stair mall and the levels (liminal/)
