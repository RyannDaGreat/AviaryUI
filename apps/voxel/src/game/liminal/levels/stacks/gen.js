/**
 * The Stacks generator: one 16 x 16 column at a time, every storey of every cell copied from the template of its class (terrain.js decides the
 * class, templates.js has the blocks). The work per column is STOREYS x 256 class lookups and STOREYS x STOREY x 256 writes into one array:
 * about a millisecond or two cold, with no state shared between columns.
 */
import {makeColumn} from "../../../ages/kit.js";
import {CS} from "../../../constants.js";
import {STOREY, STOREYS, COLUMN_H, STREET, KIND, classAt, kindOf, paramOf, code, flipRoomAt} from "./terrain.js";
import {B} from "../../frame.js";
import {buildTemplate} from "./templates.js";
import {UTILITY_DOOR_TO, HOTEL_DOOR_TO, ROOF_DOOR_TO, NOOK_STOREYS} from "./spots.js";

/** The lamps that hang from a storey's ceiling: the top storey has no ceiling (it is the roof), so they are left out there instead of floating in the sky. */
const CEILING_LAMPS = ["lim_fluoro", "lim_fluoro_dim"];

/** What each portal closet of the origin junction says when it is walked into. */
const NOOK_TEXT = {
  yellowrooms: "You climb down a ladder you did not see. The air gets thick and yellow, and the hum starts.",
  utility: "The service door opens on a bare concrete stair that goes down and down.",
  hotel: "The lift is warm and smells of cut flowers. It opens on red carpet.",
};

/**
 * Pure function. Where the portal closet at the origin junction on a storey leads, or null (an ordinary closet, or its level does not exist yet).
 *
 * @param {number} k - storey
 * @returns {string|null} a level id
 */
export const nookTarget = k => k === NOOK_STOREYS.utility ? UTILITY_DOOR_TO : k === NOOK_STOREYS.hotel ? HOTEL_DOOR_TO : k === STOREYS - 1 ? ROOF_DOOR_TO : null;

/** Pure function. Whether a world cell is in the junction at the origin (the only one with working portals). @example atOrigin(0, 0) // true; atOrigin(128, 0) // false */
const atOrigin = (x, z) => x >= -STREET && x < STREET && z >= -STREET && z < STREET;

/**
 * Query. The Stacks generator for a seed.
 *
 * @param {number} seed - integer seed
 * @returns {{column: Function, surfaceY: Function, portalAt: Function, flipAt: Function, seed: number}}
 */
export function stacksGenerator(seed) {
  const templates = new Map(), roofTemplates = new Map();
  /** Query. The template of a class (built on first use). */
  const template = cls => { let t = templates.get(cls); if (!t) { t = buildTemplate(cls); templates.set(cls, t); } return t; };
  /** Query. The template of a class on the roof storey: the same without the ceiling lamps. */
  const roofTemplate = cls => {
    let t = roofTemplates.get(cls);
    if (!t) { const lamps = new Set(CEILING_LAMPS.map(B)); t = template(cls).map(id => lamps.has(id) ? 0 : id); roofTemplates.set(cls, t); }
    return t;
  };
  /** Query. The class of a cell, with the portal closets' doors turned to wall where they lead nowhere. */
  const classOf = (x, z, k) => {
    const cls = classAt(seed, x, z, k);
    return kindOf(cls) === KIND.NOOK_PORTAL && !(atOrigin(x, z) && nookTarget(k)) ? code(KIND.NOOK_WALL, paramOf(cls)) : cls;
  };
  const plane = CS * CS;
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz, COLUMN_H), out = c.out;
      for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
        const x = c.x0 + lx, z = c.z0 + lz, cell = lz * CS + lx;
        for (let k = 0; k < STOREYS; k++) {
          const t = (k === STOREYS - 1 ? roofTemplate : template)(classOf(x, z, k)), base = k * STOREY;
          for (let yy = 0; yy < STOREY; yy++) out[(base + yy) * plane + cell] = t[yy];
        }
      }
      return c.finish();
    },
    surfaceY: () => STOREY + 1,
    portalAt(x, y, z) {
      const to = atOrigin(Math.floor(x), Math.floor(z)) ? nookTarget(Math.floor(y / STOREY)) : null;
      return to ? {to, text: NOOK_TEXT[to]} : null;
    },
    flipAt: (x, y, z) => flipRoomAt(seed, x, y, z),
    seed,
  };
}
