/**
 * The Fleet Anchorage's ground (a forced structure request {kind: "carrier", x, z}, in the atlas row of atlas.js): a flooded berth with sloping
 * banks cut into the lake country, and the aircraft carrier moored in it (carrier.js is the ship). Every column the berth touches runs the same
 * drawing and clips it, so the world looks the same whichever column loads first. Pure module (no three.js): the world workers import it through
 * structures/kinds.js.
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {BERTH, SHIP} from "./place.js";
import {carrierModel, AIR} from "./carrier.js";

/** Depth of the berth's water at its middle (blocks under the surface): the keel is SHIP.keelH, so the ship floats with a few blocks to spare. */
const BERTH_DEPTH = 12;
/** The bank: the bed falls this many blocks per block inward from the berth's edge (a shallow slope, so the shore is a beach and not a wall). */
const BANK_SLOPE = 0.5;
/** Blocks above the old ground cleared to air (trees, bushes, hill tops) where the berth cuts into land. */
const CLEAR_ABOVE = 16;
/** The seabed is sand in the shallows and gravel where it is deep. */
const SAND_DEPTH = 3;

/**
 * Pure function. The bed's height at a cell of the berth from its distance inside the berth's edge: SEA at the edge, sloping down to
 * SEA - BERTH_DEPTH.
 *
 * @param {number} edge - blocks inside the berth's edge (0 at the edge)
 * @returns {number} y of the bed's top block
 * @example bedHeight(0) // 32
 * @example bedHeight(100) // 20
 */
export const bedHeight = edge => SEA - Math.min(BERTH_DEPTH, Math.floor(edge * BANK_SLOPE));

/**
 * Pure function. The highest the land may stand outside the berth, from its distance to the berth's edge: one block over the water at the edge, rising by BANK_SLOPE a block.
 *
 * @param {number} outside - blocks outside the berth's edge
 * @returns {number} y of the top ground block
 * @example bankHeight(1) // 33
 * @example bankHeight(20) // 43
 */
export const bankHeight = outside => SEA + 1 + Math.floor(outside * BANK_SLOPE);

/**
 * Query. The forced plan of a request {kind: "carrier", x, z}: one part that digs the berth, floods it and draws the ship.
 *
 * @param {object} gen - terrain generator (unused: the ground comes from the column's own scan)
 * @param {{x: number, z: number}} req
 * @returns {{rect: number[], parts: object[]}}
 */
export function forcedCarrier(gen, req) {
  const {berthU, berthV, bank, reach} = BERTH, rect = [req.x - reach, req.z - berthV - bank, req.x + reach, req.z + berthV + bank];
  const model = carrierModel(), {halfU, halfV, keelH, hMax} = SHIP;
  const draw = b => {
    for (let z = Math.max(b.z0, rect[1]); z <= Math.min(b.z1, rect[3]); z++) for (let x = Math.max(b.x0, rect[0]); x <= Math.min(b.x1, rect[2]); x++) {
      const u = x - req.x, v = z - req.z, outside = Math.hypot(Math.max(0, Math.abs(u) - berthU), Math.max(0, Math.abs(v) - berthV)), g = b.groundAt(x, z);
      if (outside > 0) { // the bank: land above the shore's grade is cut down to it, so a hill beside the lake does not end in a wall at the water
        const cap = bankHeight(outside);
        if (outside <= bank && g > cap) { const top = b.get(x, g, z); b.fill(x, cap + 1, z, x, g + CLEAR_ABOVE, z, 0, id => id !== 0); b.set(x, cap, z, top); b.setGround(x, z, cap); }
        continue;
      }
      const edge = Math.min(berthU - Math.abs(u), berthV - Math.abs(v)), bed = bedHeight(edge);
      if (g > bed) { // the berth cuts into land: clear what stands above the bed, put sand or gravel on it
        b.fill(x, bed + 1, z, x, g + CLEAR_ABOVE, z, 0, id => id !== 0);
        b.set(x, bed, z, SEA - bed < SAND_DEPTH ? ID.sand : ID.gravel);
        b.setGround(x, z, bed);
      }
      b.fill(x, Math.min(g, bed) + 1, z, x, SEA, z, ID.water_8, id => id === 0);
      if (Math.abs(u) > halfU || Math.abs(v) > halfV) continue;
      for (let h = keelH; h <= hMax; h++) { const id = model.at(u, v, h); if (id) b.set(x, SEA + h, z, id === AIR ? 0 : id); }
    }
  };
  return {rect, parts: [{rect, draw}]};
}
