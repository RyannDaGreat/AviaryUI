/** Places rows of the big structures, for places.js to register (each row: {id, label, group, blurb, time?, locate(gen, from)}). */
import {PLACES as UNDERMERE} from "./undermere/places.js";
import {PLACES as SILO} from "./silo/places.js";
import {PLACES as SHIP} from "./ship/places.js";
import {PLACES as ANNEX} from "./annex/places.js";
import {LIMINAL_PLACES} from "../liminal/index.js";
import {PLACES as TARDIS_PLACES} from "../tardis/places.js";
import {PLACES as GIANTS} from "../giants/places.js";

export const VAST_PLACES = [...UNDERMERE, ...SILO, ...SHIP, ...ANNEX, ...LIMINAL_PLACES, ...GIANTS, ...TARDIS_PLACES]; // and the Yellow Rooms and the field stair mall (liminal/)
