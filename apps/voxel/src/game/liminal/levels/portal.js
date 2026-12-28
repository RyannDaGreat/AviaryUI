/**
 * Portals between the Backrooms levels. A portal is a `lvl_portal` block (liminal: "portal") that a level generator places; the generator
 * answers `portalAt(x, y, z)` with where it leads, and this file does the walking-in: it finds the portal under the player, asks the target
 * level where to arrive (registry.js `entryOf`) and links there with the Ages manager (ages/manager.js `link`), exactly like the old seam does
 * for the Yellow Rooms. Both runtimes (the Yellow Rooms' and the levels') share it, so a portal works the same everywhere.
 */
import {blocks} from "../../blocks.js";
import {seedToInt} from "../../noise.js";
import {entryOf, levelById} from "./registry.js";
import {exitKeyOf} from "../guide/levels.js";

/** Heights over the feet (blocks) that are tested for a portal block: the knees and the head, so a two-high portal catches a player however they cross it. */
const TEST_HEIGHTS = [0.5, 1.5];

/**
 * Query. The destination of the portal the player stands in, or null.
 *
 * @param {object} g - the Game
 * @param {object} gen - the level generator (`portalAt`)
 * @returns {{to: string, text?: string}|null}
 */
export function portalUnder(g, gen) {
  const b = g.player.body;
  for (const h of TEST_HEIGHTS) {
    const x = Math.floor(b.x), y = Math.floor(b.y + h), z = Math.floor(b.z), id = g.world.getBlock(x, y, z);
    if (id > 0 && blocks[id].liminal === "portal") {
      const to = gen.portalAt?.(x, y, z);
      if (!to) throw new Error(`liminal: a portal block at ${x},${y},${z} leads nowhere (the generator's portalAt gave nothing)`);
      return to;
    }
  }
  return null;
}

/**
 * Command. Links the player to another level through a portal (or home). Resolves when they have arrived.
 *
 * @param {object} g - the Game
 * @param {string} from - id of the level they leave
 * @param {{to: string, text?: string}} dest - from `portalAt`
 * @returns {Promise<void>}
 */
export async function takePortal(g, from, dest) {
  g.sound("lim_noclip");
  g.ages.notebook.take(exitKeyOf(from, dest), g.sundries.days); // the Wanderer's Notebook logs the way taken (guide/notebook.js)
  const seed = seedToInt(g.ages.homeSeed ?? g.seed);
  const entry = dest.to === "home" ? null : entryOf(dest.to, from, seed, dest);
  if (dest.to !== "home" && !levelById(dest.to)) throw new Error(`liminal: portal to unknown level "${dest.to}"`);
  await g.ages.link(dest.to, {arrive: spec => entry ? {...spec, player: {...spec.player, x: entry.x, y: entry.y, z: entry.z, yaw: entry.yaw, pitch: 0}} : spec});
  g.say(dest.text ?? "");
}
