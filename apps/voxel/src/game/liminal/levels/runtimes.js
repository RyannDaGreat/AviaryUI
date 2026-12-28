/**
 * The Age runtimes of the Backrooms levels beyond the Yellow Rooms, by Age id (ages/manager.js merges them into its table).
 */
import {LEVELS} from "./registry.js";
import {YELLOW} from "./yellow.js";
import {runtimeFor} from "./runtime.js";

export const LEVEL_RUNTIMES = Object.fromEntries(LEVELS.filter(l => l !== YELLOW).map(l => [l.id, runtimeFor(l)]));
