/**
 * Every room template of the dungeons (common.js, traps.js, finale.js, frost.js, anvil.js, wind.js) and the queries the layout asks: which templates fit a beat, which
 * template an off-path room uses, and whether a kind has every template its beats need (only such kinds are placed in the world).
 */
import {COMMON} from "./common.js";
import {TRAP_ROOMS} from "./traps.js";
import {FINALE} from "./finale.js";
import {FROST_ROOMS} from "./frost.js";
import {ANVIL_ROOMS} from "./anvil.js";
import {WIND_ROOMS} from "./wind.js";
import {beatsOf} from "../layout.js";

export const TEMPLATES = [...COMMON, ...TRAP_ROOMS, ...FINALE, ...FROST_ROOMS, ...ANVIL_ROOMS, ...WIND_ROOMS];
export const TEMPLATE_BY_ID = Object.fromEntries(TEMPLATES.map(t => [t.id, t]));
if (Object.keys(TEMPLATE_BY_ID).length !== TEMPLATES.length) throw new Error("dungeons: two room templates share an id");

/** Template id of each off-path role (layout.js uses it for junctions, stair rooms, the exit and side rooms). */
export const JUNCTION = Object.fromEntries(COMMON.map(t => [t.role, t.id]));

/**
 * Pure function. The templates that fit a beat of a kind: same role, and the beat's trap (teach, test, set piece), or for a mix every trap it
 * needs known by then, the newest among them.
 *
 * @param {object} kind - kinds.js entry
 * @param {{role: string, trap?: string, traps?: string[]}} beat
 * @returns {object[]}
 * @example templatesFor({traps: ["darts", "crumble"]}, {role: "teach", trap: "darts"}).map(t => t.id) // ["darts_teach"]
 * @example templatesFor({}, {role: "mix", traps: ["darts", "crumble"]}).map(t => t.id) // ["mix_darts_crumble"]
 */
export function templatesFor(kind, beat) {
  return TEMPLATES.filter(t => {
    if (t.role !== beat.role) return false;
    if (beat.role === "mix") return t.needs.every(n => beat.traps.includes(n)) && t.needs.includes(beat.traps[beat.traps.length - 1]);
    return beat.trap === undefined || t.trap === beat.trap;
  });
}

/**
 * Pure function. Whether every beat of a kind's deepest dungeon has a template (a kind without its set piece or a trap room is not placed yet).
 *
 * @example kindIsBuilt(KINDS[0]) // true (the Vine Temple)
 * @example kindIsBuilt({traps: ["grinder"], setPiece: "levers", levels: [2, 3]}) // false
 */
export function kindIsBuilt(kind) {
  for (let levels = kind.levels[0]; levels <= kind.levels[1]; levels++) for (let level = 0; level < levels; level++) {
    if (beatsOf(kind, level, levels).some(b => !templatesFor(kind, b).length)) return false;
  }
  return true;
}
