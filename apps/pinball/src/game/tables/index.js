/*
  The built-in tables, in the order the table menu lists them. A new table file only has to be added here.
*/
import {firstFlip} from "./firstflip.js";
import {carnival} from "./carnival.js";
import {orbit} from "./orbit.js";
import {lantern} from "./lantern.js";
import {abyss} from "./abyss.js";
import {needle} from "./needle.js";

export const DEMO_TABLES = [firstFlip, carnival, orbit, lantern, abyss, needle];

/**
 * Query. A built-in table by id (throws for an unknown id).
 * @example tableById("first-flip").name // "First Flip"
 */
export function tableById(id) {
  const table = DEMO_TABLES.find(each => each.id === id);
  if (!table) throw new Error(`No built-in table "${id}"`);
  return table;
}
