/**
 * The scene kit: a small drawing language for hand-made vignettes. A scene is drawn in local coordinates (u, y, v) around a spot of
 * the world:
 *   u  across (grows to the visitor's left when the scene is looked at from the front)
 *   v  depth: v = 0 is the middle, negative v is the FRONT (the way the scene faces, toward the view), positive v is the back
 *   y  height above the pad: y = 0 is the ground block, y = 1 is the first block above it (a standing person's feet are at y = 1)
 * and turned by `rot` (quarter turns: the front faces world facing rot, 0 n, 1 e, 2 s, 3 w).
 *
 * One scene function serves both jobs: with a column builder it writes blocks; without one (planning) it only records `entity` calls,
 * so the main thread learns where the swings, people and notes are without generating anything.
 *
 * Ascii layers: `s.layer(y, u0, v0, rows, legend)` writes one horizontal slice. Row 0 is the FRONT row (v0), rows go to the back; the
 * characters of a row go from u0 upward. A space leaves the cell alone, `.` clears it to air, any other character is looked up in the legend
 * (a block id, an array [id, ...] cycled by position, or a function (u, v) -> id).
 */
import {ID, blocks} from "../blocks.js";
import {turnFacing, rotateOffset, levelTerrain, discTarget, isSoft, STEP, stairId, slabId, doorId, ladderId, torchId} from "../structures/kit.js";
import {hash3, rng} from "../noise.js";

/** Blocks above the pad cleared of trees and plants when a pad is levelled. */
const PAD_CLEAR_ABOVE = 14;
/** Default pad blend width in blocks. */
const PAD_BLEND = 3;

/**
 * Pure function. The yaw (radians, 0 looks toward -z) of a world facing. @example yawOfFacing(1) // -1.5707963267948966
 */
export const yawOfFacing = f => -f * Math.PI / 2;

/**
 * Pure function. Yaw that looks from (x, z) toward (tx, tz).
 *
 * @example lookYaw(0, 0, 0, -5) // 0 (north)
 * @example lookYaw(0, 0, 5, 0) // -1.5707963267948966 (east)
 */
export const lookYaw = (x, z, tx, tz) => Math.atan2(x - tx, z - tz);

/**
 * Query. A scene bound to a place.
 *
 * @param {object} o
 * @param {object} o.gen - terrain generator
 * @param {object|null} o.b - column builder (kit.js makeBuilder), or null when only planning
 * @param {number} o.ox @param {number} o.oz - world position of local (0, 0)
 * @param {number} o.rot - quarter turns
 * @param {number} o.L - ground height of the pad (y of the ground block)
 * @param {number} o.seed - uint32 for variation
 * @returns {object} the scene API
 */
export function makeScene({gen, b, ox, oz, rot, L, seed}) {
  const wx = (u, v) => ox + rotateOffset(u, v, rot)[0];
  const wz = (u, v) => oz + rotateOffset(u, v, rot)[1];
  const entities = [];
  let padRadius = 0;
  const s = {
    gen, b, ox, oz, rot, L, seed, entities, wx, wz,
    /** Pure function. World facing of a local facing (0 front/-v, 1 +u, 2 back/+v, 3 -u). */
    face: f => turnFacing(f, rot),
    /** Query. World (dx, dz) one step toward a local facing. */
    step: f => STEP[turnFacing(f, rot)],

    /** Command. One block at local (u, y, v); y is relative to the pad. */
    set: (u, y, v, id) => b?.set(wx(u, v), L + y, wz(u, v), id),
    /** Command. A multi-cell kind (a door, a bed; see multiblock/define.js) with its part (0, 0, 0) at local (u, y, v); `facing` is a local facing. */
    mb: (key, u, y, v, facing, opts) => b?.mb(key, wx(u, v), L + y, wz(u, v), turnFacing(facing, rot), opts),
    /** Query. The block id at local (u, y, v); -1 outside the column or when only planning. */
    get: (u, y, v) => b ? b.get(wx(u, v), L + y, wz(u, v)) : -1,
    /** Command. Fills a local box (corners in any order). `only(oldId)` filters the cells. */
    fill: (u0, y0, v0, u1, y1, v1, id, only) => b?.fill(wx(u0, v0), L + y0, wz(u0, v0), wx(u1, v1), L + y1, wz(u1, v1), id, only),
    /** Command. Sets a block only where the cell is air or a plant (leaves and grass give way, ground does not). */
    soft: (u, y, v, id) => { if (!b) return; const old = b.get(wx(u, v), L + y, wz(u, v)); if (old === 0 || isSoft(old)) b.set(wx(u, v), L + y, wz(u, v), id); },
    /** Command. Clears trees and plants in a footprint from y = 1 up to `h`. */
    clear: (u0, v0, u1, v1, h) => b?.fill(wx(u0, v0), L + 1, wz(u0, v0), wx(u1, v1), L + h, wz(u1, v1), 0, id => id !== 0 && isSoft(id)),
    /** Command. Fills straight down under (u, v) from height y0 (default 0) until it meets ground, water excepted (a footing for a post on a slope or a pier). */
    foot: (u, v, id, depth = 12, y0 = 0) => { if (!b) return; for (let y = y0; y > y0 - depth; y--) { const old = b.get(wx(u, v), L + y, wz(u, v)); if (old > 0 && !isSoft(old) && !blocks[old].liquid) return; b.set(wx(u, v), L + y, wz(u, v), id); } },

    /**
     * Command. Writes an ascii layer (see the top of this file).
     *
     * @param {number} y @param {number} u0 @param {number} v0
     * @param {string[]} rows
     * @param {Record<string, number|number[]|((u: number, v: number) => number)>} legend
     */
    layer(y, u0, v0, rows, legend) {
      if (!b) return;
      rows.forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
          const ch = row[c];
          if (ch === " ") continue;
          const u = u0 + c, v = v0 + r;
          let id = ch === "." ? 0 : legend[ch];
          if (id === undefined) throw new Error(`scene layer: no legend entry for "${ch}"`);
          if (typeof id === "function") id = id(u, v);
          else if (Array.isArray(id)) id = id[(u * 7 + v * 13 + 1000) % id.length];
          s.set(u, y, v, id);
        }
      });
    },

    /** Command. Several layers: `stack(y0, u0, v0, [rows, rows, ...], legend)` writes each slice one block higher than the last. */
    stack(y0, u0, v0, slices, legend) { slices.forEach((rows, i) => s.layer(y0 + i, u0, v0, rows, legend)); },

    /** Query. A random function for this scene and a salt. */
    rnd: salt => rng(hash3(seed, salt, 0, 8101)),

    /**
     * Command. Levels a round pad around local (0, 0) to L (trees and plants inside are cleared) and blends it into the land.
     *
     * @param {number} r - plateau radius
     * @param {number} [blend] - blend width
     * @param {(u: number, v: number) => boolean} [mask] - cells to leave alone when false (a cliff side)
     */
    pad(r, blend = PAD_BLEND, mask = () => true) {
      padRadius = r + blend;
      if (!b) return;
      const target = discTarget(ox, oz, L, r, blend);
      levelTerrain(b, (x, z, g) => {
        const [du, dv] = [x - ox, z - oz], [u, v] = rotateOffset(du, dv, (4 - rot) & 3);
        return mask(u, v) ? target(x, z, g) : null;
      }, PAD_CLEAR_ABOVE);
    },

    /** Query. The natural ground height (y of the top ground block) under local (u, v): L inside the levelled pad. */
    groundAt(u, v) { return Math.hypot(u, v) <= padRadius - PAD_BLEND ? L : gen.surfaceY(wx(u, v), wz(u, v)); },

    /**
     * Command. Records an entity (something that moves, talks or is used; see runtime.js). Local position, y relative to the pad.
     * The world position, facing and a unique id are added.
     *
     * @param {string} prop - model kind ("vg_swing", ...) or "" for an invisible spot
     * @param {number} u @param {number} y @param {number} v - local position (the middle of the cell is u + 0.5, v + 0.5 in world terms)
     * @param {object} [extra] - face (local facing 0..3), act, say, hit [hx, hy, hz, cy], blockAt [u, y, v] (a spot that is a block: the
     *   spot is used by touching that block, e.g. a buried capsule; its world position is stored as `block`), and anything the model reads
     */
    entity(prop, u, y, v, extra = {}) {
      const {face = 0, blockAt, ...rest} = extra;
      const block = blockAt ? [wx(blockAt[0], blockAt[2]), L + blockAt[1], wz(blockAt[0], blockAt[2])] : undefined;
      entities.push({prop, ...rest, block, x: wx(u, v) + 0.5, y: L + y, z: wz(u, v) + 0.5, rot: turnFacing(face, rot), id: `${ox},${oz}#${entities.length}`});
    },

    /** Command. A tree of logs and leaves: a trunk `trunk` blocks wide, `h` tall, a crown ellipsoid. Leaves only fill air. */
    tree({u, v, h, trunk = 1, rx = 4, ry = 3.4, log = ID.oak_log, leaf = ID.oak_leaves, hole = 0.12, salt = 1}) {
      const r = rng(hash3(seed, u * 31 + v, salt, 8102));
      for (let y = 1; y <= h; y++) for (let du = 0; du < trunk; du++) for (let dv = 0; dv < trunk; dv++) s.set(u + du, y, v + dv, log);
      if (trunk > 1) for (const [du, dv] of [[-1, 0], [trunk, 0], [0, -1], [0, trunk]]) { s.set(u + du, 1, v + dv, log); }
      const cu = u + (trunk - 1) / 2, cy = h + 1, cv = v + (trunk - 1) / 2;
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let du = -Math.ceil(rx); du <= Math.ceil(rx); du++) for (let dv = -Math.ceil(rx); dv <= Math.ceil(rx); dv++) {
        const q = (du / rx) ** 2 + ((y - cy) / ry) ** 2 + (dv / rx) ** 2;
        if (q > 1 || (q > 0.55 && r() < hole)) continue;
        s.soft(Math.round(cu + du), y, Math.round(cv + dv), leaf);
      }
    },

    /** Pure function. Block ids of the stair / slab / door / ladder / wall torch of a local facing. */
    stair: (family, facing) => stairId(family, turnFacing(facing, rot)),
    slab: (family, top = false) => slabId(family, top),
    door: facing => doorId(turnFacing(facing, rot)),
    ladder: facing => ladderId(turnFacing(facing, rot)),
    torch: facing => torchId(turnFacing(facing, rot)),
  };
  return s;
}

/**
 * Pure function. World position and yaw of the spot a visitor stands at to see a scene: a local ground spot, looking at the middle.
 *
 * @param {object} spec - {x, z, rot}
 * @param {[number, number]} view - local (u, v) of the visitor
 * @returns {{x: number, z: number, yaw: number}}
 *
 * @example viewSpot({x: 100, z: 100, rot: 0}, [0, -6]) // {x: 100.5, z: 94.5, yaw: 3.141592653589793}
 */
export function viewSpot(spec, [u, v]) {
  const [dx, dz] = rotateOffset(u, v, spec.rot), x = spec.x + dx + 0.5, z = spec.z + dz + 0.5;
  return {x, z, yaw: lookYaw(x, z, spec.x + 0.5, spec.z + 0.5)};
}
