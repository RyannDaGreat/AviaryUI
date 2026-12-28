/**
 * Bed adhesion geometry: skirt and brim loops, and the raft footprint. All of it derives from the "footprint",
 * the union of everything touching the bed on the first layer with holes filled.
 */
import {offset, outerOnly, pathToXY, union} from "./clip.js";

/**
 * Near-pure function. Footprint of the first printed layer: model and support outlines, holes filled.
 * @param {object[][][]} regions regions that touch the bed (model layer 0, support layer 0)
 * @returns {object[][]} region of outer boundaries only
 */
export function footprint(...regions) {
  let all = [];
  for (const r of regions) if (r.length) all = union(all, r);
  return outerOnly(all);
}

/**
 * Near-pure function. Closed loops (xy, mm) around a footprint at the given centre-line distances, outer boundaries only.
 * @param {object[][]} base footprint region
 * @param {number[]} distances centre-line distances from the footprint edge (mm), in the order they should be printed
 * @returns {Float64Array[]} loops, not repeating their first point
 * @example outlineLoops(square10, [0.2, 0.6]).length // 2
 */
export function outlineLoops(base, distances) {
  const loops = [];
  for (const d of distances) for (const path of outerOnly(offset(base, d))) loops.push(pathToXY(path));
  return loops;
}

/**
 * Pure function. Centre-line distances of the skirt loops.
 * @example skirtDistances({skirtLoops: 2, skirtDistance: 4, lineWidth: 0.4}) // [4.2, 4.6]
 */
export const skirtDistances = s => Array.from({length: Math.max(0, Math.round(s.skirtLoops))}, (_, i) => s.skirtDistance + s.lineWidth / 2 + i * s.lineWidth);

/**
 * Pure function. Centre-line distances of the brim loops, outermost first (the outer edge is printed first and the last loop touches the part).
 * @example brimDistances({brimWidth: 1, lineWidth: 0.4}) // [1.0, 0.6, 0.2]
 */
export function brimDistances(s) {
  const count = Math.max(0, Math.ceil(s.brimWidth / s.lineWidth - 1e-9));
  return Array.from({length: count}, (_, i) => (count - i - 0.5) * s.lineWidth);
}
