// A world of generated columns for the node checkers (tests/demos_node.mjs, tests/places_node.mjs): no browser, no meshing.
import {createTerrain} from "../src/game/terrain.js";
import {blocks} from "../src/game/blocks.js";
import {GenWorld} from "../src/game/genworld.js";

/** How far down a landing is searched (blocks). */
export const FALL_SEARCH = 40;

/** A world of generated columns and deep slabs, read on demand. Command (fills its cache). Offers the parts of World that spawn.js reads. */
export class LiteWorld extends GenWorld {
  constructor(seed, extras = [], era = undefined) { super(createTerrain(seed, era), extras); } // era: the spec's (undefined: the terrain's default)
}

/** Query. The feet height after falling from `y` onto the first solid or liquid block below (-Infinity when there is none within FALL_SEARCH). */
export function landY(world, x, y, z) {
  for (let yy = Math.floor(y); yy >= Math.floor(y) - FALL_SEARCH; yy--) { const b = blocks[world.getBlock(Math.floor(x), yy, Math.floor(z))]; if (b && (b.solid || b.liquid)) return yy + 1; }
  return -Infinity;
}
