/**
 * Vocabularies: the walls, roofs, doors and habits that one kind of village draws from. A vocabulary starts from the region palette of the
 * land (doors/palettes.js: lowland, hamlet, highland, wetland, desert) so a village looks like it belongs to its place, then each style
 * overrides what makes it itself (storeys, roof shapes, how often it has balconies, stairs, lean-tos).
 */
import {PALETTES} from "../../doors/palettes.js";

/** Roof block families that have stairs, slabs and a full block (kit.stairId). */
export const PITCHED_FAMILIES = ["shingle_red", "shingle_blue", "shingle_green", "thatch", "slate_tile"];
/** Flat roof of palettes that have no pitched roofs (desert): deck and parapet. */
const DESERT_FLAT = {kind: "flat", deck: "sandstone_brick", rim: "sandstone_brick"};

/**
 * Pure function. The wall pairs (ground, upper) of a palette: each wall with the next one, so a house has a base and a different upper storey.
 *
 * @example wallPairs(["a", "b", "c"]) // [["a", "b"], ["b", "c"], ["c", "a"]]
 * @example wallPairs(["a"]) // [["a", "a"]]
 */
export const wallPairs = walls => walls.map((w, i) => [w, walls[(i + 1) % walls.length]]);

/**
 * Pure function. The vocabulary of a palette with overrides on top.
 *
 * @param {string} paletteName - key of PALETTES
 * @param {object} [o] - overrides: any vocabulary field (see spec.homeSpec), and `pitch`/`flat` weights for the roof table
 * @returns {object} vocabulary: walls, bases (the stone of the palette), beams, floors, doors, panes, roofs, storeys, modes, chimney, balcony, stairs, leanTo, flowers, barnWalls, barnRoofs
 *
 * @example vocabFor("desert").roofs[0][0].kind // "flat"
 * @example vocabFor("lowland", {storeys: [[2, 1]]}).storeys // [[2, 1]]
 */
export function vocabFor(paletteName, o = {}) {
  const p = PALETTES[paletteName];
  if (!p) throw new Error(`villages: no palette "${paletteName}"`);
  const {pitch = 3, flat = 0, ...rest} = o;
  const roofs = [];
  if (p.roofs.length) for (const f of p.roofs) roofs.push([{kind: "gable", family: f}, pitch]);
  else roofs.push([DESERT_FLAT, 1]);
  if (flat && p.roofs.length) roofs.push([{kind: "flat", deck: p.bases[0], rim: "stone_wall"}, flat]);
  return {
    walls: wallPairs(p.walls), beams: p.beams, floors: p.floors, doors: p.doors, panes: p.panes, roofs,
    storeys: [[1, 3], [2, 1]], modes: [["plain", 3], ["jetty", 1]], chimney: 0.4, balcony: 0, stairs: 0, leanTo: 0.1, flowers: 0.5,
    bases: p.bases, barnWalls: ["logwall_oak", "panelled_pine"], barnRoofs: p.roofs.length ? p.roofs : ["thatch"],
    ...rest,
  };
}
