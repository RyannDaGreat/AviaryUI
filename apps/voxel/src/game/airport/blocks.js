/**
 * The block ids the airport draws with. `B.name` is the id of the block with that key and THROWS for a key that does not exist, so a misspelt block is an error at once and not a hole in the world.
 * Pure module (the block table has no DOM or three.js), so the world workers import it.
 */
import {ID} from "../blocks.js";

/** @type {Record<string, number>} block id by key (throws for an unknown key). */
export const B = new Proxy(ID, {get(ids, key) {
  if (typeof key !== "string" || !(key in ids)) throw new Error(`airport: no block called "${String(key)}"`);
  return ids[key];
}});
