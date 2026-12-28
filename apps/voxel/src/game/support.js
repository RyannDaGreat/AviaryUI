/**
 * Whether an attached block still has what it hangs on or stands on. One rule for the running game (sim.js drops an attached block when its support goes),
 * the world generator's after-pass (structures/afterpass.js removes or re-supports what a structure left floating) and the coherence checker.
 */
import {blocks, ID, FACING_STEP} from "./blocks.js";

/**
 * Query. Whether the attached block `d` at (x, y, z) has its support: the solid block under it (floor), over it (ceiling, or a rope or chain for a rope-hung
 * one) or behind it (wall). A cell outside the loaded world (id below 0) counts as support, since it cannot be judged. Pieces of one chain (formation
 * pieces, see formations/blockdefs.js) hold each other up, so a stack stays up when only its root touches rock.
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world
 * @param {number} x @param {number} y @param {number} z
 * @param {object} d - the block's registry row (blocks[id])
 * @returns {boolean}
 */
export function attachedSupported(world, x, y, z, d) {
  const solidAt = (px, py, pz) => { const id = world.getBlock(px, py, pz); return id < 0 || (id > 0 && blocks[id].solid && blocks[id].shape !== "liquid"); };
  const sameChain = (px, py, pz, prefix) => { const id = world.getBlock(px, py, pz); return id > 0 && blocks[id].key.startsWith(prefix); };
  switch (d.attached) {
    case "floor": return solidAt(x, y - 1, z) || (d.key.startsWith("stalag") && sameChain(x, y - 1, z, "stalag")) || (!!d.chain && sameChain(x, y - 1, z, d.chain)) || (!!d.restsOn && sameChain(x, y - 1, z, d.restsOn)); // restsOn: a non-solid stalk piece (corn top) also stands on the stalk piece under it
    case "ceiling": return solidAt(x, y + 1, z) || (d.key.startsWith("stalac") && sameChain(x, y + 1, z, "stalac")) || sameChain(x, y + 1, z, d.key) || (!!d.chain && sameChain(x, y + 1, z, d.chain));
    case "ceiling_or_rope": return solidAt(x, y + 1, z) || sameChain(x, y + 1, z, "rope") || sameChain(x, y + 1, z, "chain") || world.getBlock(x, y + 1, z) === ID.zip_post;
    case "wall": { const [dx, dz] = FACING_STEP[d.facing]; return solidAt(x - dx, y, z - dz); }
    default: return true;
  }
}
