/**
 * Placing furniture into a structure frame (structures, superstore, interiors). Frames come from structures/kit.js (`makeFrame`): local north is -v, and the world facing of a local
 * facing is `f.face(lf)`. A piece's facing is the way its front looks, so a chair at facing 2 looks toward +v.
 */
import {ID} from "../blocks.js";
import {FURN_IDS} from "./blockdefs.js";

/**
 * Query. Block id of a furniture piece that looks toward a world facing (0 n, 1 e, 2 s, 3 w). Pieces that look the same from every side ignore it.
 * Throws for an unknown key (a misspelt piece name must not place nothing).
 *
 * @example furnId("chair_oak", 2) // the id of "chair_oak@2"
 */
export function furnId(key, face) {
  const ids = FURN_IDS[key];
  if (!ids) throw new Error(`superstore: no furniture piece "${key}"`);
  return ids[face] ?? ids[0];
}

/**
 * Command. Puts a piece at local (u, y, v) of a frame, looking toward local facing `lf`.
 *
 * @param {object} f - frame (structures/kit.js makeFrame)
 * @param {number} lf - local facing 0 north (-v), 1 east (+u), 2 south (+v), 3 west (-u)
 */
export const put = (f, u, y, v, key, lf = 0) => f.set(u, y, v, furnId(key, f.face(lf)));

/** Query. Block id by key; throws for an unknown key. @example blockId("plaster_teal") */
export function blockId(key) {
  const id = ID[key];
  if (id === undefined) throw new Error(`superstore: no block "${key}"`);
  return id;
}
