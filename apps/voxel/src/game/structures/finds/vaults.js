/** Vaults and dungeons with treasure, and inert ruins (about one in three structures here has nothing to find). */
import {CRYPT} from "./vaults/crypt.js";
import {FLOODED} from "./vaults/flooded.js";
import {SPIRE} from "./vaults/spire.js";
import {MINE} from "./vaults/mine.js";
import {INERT} from "./vaults/inert.js";

export const VAULTS = [CRYPT, FLOODED, SPIRE, MINE, ...INERT];
