/**
 * The rock of a massif: which block each bed is made of, the dikes and veins that cut across the beds, and the loose material (scree) that lies
 * on slopes. Only existing blocks. The beds themselves come from strata.js and the massif from massifs.js.
 */
import {ID} from "../blocks.js";
import {hash3, rand01} from "../noise.js";
import {bedAt} from "./strata.js";

/** Salt of the bed material hash and of the vein hash. */
const BED_MATERIAL_SALT = 5302, VEIN_SALT = 5303;
/** Width of a dike in blocks (a sheet of different rock that cuts straight across the beds). */
const DIKE_WIDTH = 1.4;
/** Chance per exposed rock cell of a loose chunk in the slope of a scree bed. */
const SCREE_LOOSE = 0.45;

/**
 * Rock families: hard beds stand as cliffs, soft beds wear back as slopes; `dike` is the rock of the sheets that cut across them.
 * Block choices come from the existing registry (no new blocks): chalk and sandstone for limestone and sandstone, slate and rust rock for shale and ironstone.
 */
const FAMILIES = {
  sediment: {hard: [ID.chalk, ID.sandstone, ID.stone, ID.chalk, ID.sandstone], soft: [ID.slate, ID.rustrock, ID.clay, ID.slate], dike: ID.basalt},
  granite: {hard: [ID.stone, ID.stone, ID.deepstone, ID.stone], soft: [ID.stone, ID.mossstone, ID.stone], dike: ID.marble},
  metamorphic: {hard: [ID.slate, ID.marble, ID.stone, ID.slate], soft: [ID.slate, ID.deepstone, ID.slate], dike: ID.marble},
  redrock: {hard: [ID.mesa_orange, ID.rustrock, ID.mesa_brown, ID.mesa_orange], soft: [ID.mesa_cream, ID.redsand, ID.mesa_cream], dike: ID.basalt},
  quartzite: {hard: [ID.sandstone, ID.chalk, ID.sandstone, ID.stone], soft: [ID.rustrock, ID.sandstone, ID.slate], dike: ID.marble},
  volcanic: {hard: [ID.basalt, ID.basalt, ID.deepstone], soft: [ID.slagrock, ID.basalt, ID.gravel], dike: ID.obsidian},
};

/**
 * Pure function of its inputs. The block of a rock cell of a massif: the material of the bed at this height, or a dike or vein where one cuts across.
 *
 * @param {object} m - the massif (massifs.js)
 * @param {number} wx @param {number} y @param {number} wz - the cell
 * @param {number} o - bed offset of the column (massifs.js `at`)
 * @param {number} w - stair weight of the column
 * @returns {number} block id
 *
 * @example rockBlock({rock: "granite", id: 3, P: 12, dikeX: 1, dikeZ: 0, dikeGap: 1000}, 5, 40, 5, 0, 1) // a granite block id (stone, deepstone or mossy stone)
 */
export function rockBlock(m, wx, y, wz, o, w) {
  const fam = FAMILIES[m.rock], s = (wx * m.dikeX + wz * m.dikeZ) / m.dikeGap + m.id % 7;
  if (Math.abs(s - Math.round(s)) * m.dikeGap < DIKE_WIDTH / 2 && rand01(hash3(m.id, Math.round(s), 0, VEIN_SALT)) < 0.5) return fam.dike;
  const bed = bedAt(y - o, m.P, w, m.id), list = bed.cliff ? fam.hard : fam.soft;
  return list[hash3(m.id, bed.k, 1, BED_MATERIAL_SALT) % list.length];
}

/**
 * Pure function of its inputs. The top block of a slope too steep for soil: bare rock of the bed, with loose rubble (gravel) where the bed is a soft
 * slope (scree: loose material lies at its angle of repose, and a soft bed's slope is that slope).
 *
 * @param {object} m @param {number} wx @param {number} y @param {number} wz @param {number} o @param {number} w - as rockBlock
 * @param {number} r - a random number 0..1 for the cell
 * @returns {number} block id
 *
 * @example slopeTop({rock: "granite", id: 3, P: 12, dikeX: 1, dikeZ: 0, dikeGap: 1000}, 5, 40, 5, 0, 1, 0.99) // a granite block id (r is high: never loose rubble)
 */
export function slopeTop(m, wx, y, wz, o, w, r) {
  const bed = bedAt(y - o, m.P, w, m.id);
  return !bed.cliff && r < SCREE_LOOSE ? ID.gravel : rockBlock(m, wx, y, wz, o, w);
}

/**
 * Pure function. Whether a bed at a height is soft enough to wear back into a rock shelter (a hollow under the hard bed above it).
 *
 * @example isSoft({P: 12, id: 3}, 0.5, 0, 1) // true or false, the same every time: the foot of bed 0 is its slope, soft when the bed's hardness is under a half
 */
export const isSoft = (m, y, o, w) => { const bed = bedAt(y - o, m.P, w, m.id); return !bed.cliff && bed.hd < 0.5; };

/**
 * Pure function of its inputs. The block of a volcano's bare slope: ash and fine scoria low, cinders and basalt higher, and a stripe of
 * dark lava rock down the flow's line.
 *
 * @param {object} m - the volcano
 * @param {number} t - distance from the centre as a share of the radius
 * @param {number} th - angle from the centre, radians (atan2(dz, dx))
 * @param {number} r - random 0..1
 *
 * @example volcanoTop({flowTh: 0}, 0.5, Math.PI, 0.1) === volcanoTop({flowTh: 0}, 0.5, Math.PI, 0.1) // true (ash, gravel, basalt or slag rock off the flow; basalt, slag rock or obsidian on it)
 */
export function volcanoTop(m, t, th, r) {
  let d = (th - m.flowTh) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
  if (Math.abs(d) < 0.05 + 0.07 * t && t > 0.08 && t < 0.85) return r < 0.5 ? ID.basalt : r < 0.82 ? ID.slagrock : r < 0.92 ? ID.obsidian : ID.deepstone; // the lava flow scar
  return r < 0.4 ? ID.ash : r < 0.65 ? ID.gravel : r < 0.88 ? ID.basalt : ID.slagrock;
}
