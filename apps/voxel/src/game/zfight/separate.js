/**
 * Layer separation: the root fix for z-fighting in box models. A model that wears layers (a belt over a tunic, a boot over a leg, a hat band over a hat) draws them as boxes whose faces
 * land in the same plane. `separateParts` finds every such pair with the detector (detect.js) and lifts the later box's face outward by LAYER, the way a skin layer is inflated, so the
 * outer layer is a hair proud of the inner one and the depth test always has the same answer. Later in the list = outer layer (parts are listed host first, worn things after).
 */
import {coplanarFaces} from "./detect.js";
import {rigBoxes, walkPoses, armPoses} from "./rig.js";

/** How far (blocks) the outer layer stands off the inner one: 0.01 is under a fifth of a texel (16 texels per block), and it keeps the two planes apart for 24 bit depth up to about 100 blocks (d^2 / (0.06 * 2^24) = 0.01), well past where a creature is a dot. Must stay above detect.js EPS. */
export const LAYER = 0.01;

/** Pure function. Do two boxes move together (a part and the decos baked into it)? */
const joined = (a, b) => a.host === b.host;

/**
 * Pure function. A copy of a part list in which no two visible faces share a plane (for the given poses): where two did, the later part's face is moved outward to LAYER above the earlier one.
 * A `deco` part (baked into its host, people/designer.js) is moved by its `pivot`, any other part by its `offset`; its size grows by the move, so the face on the far side stays where it was
 * (a part that brings a built `geometry` cannot grow: it steps out whole).
 *
 * @param {object[]} parts - animals.js `part(...)` rows, parent first
 * @param {object[]} [poses] - poses (part name -> [rx, ry, rz]) the model is seen in; the rest pose is always included
 * @returns {object[]} new part list (parts that did not move are the same objects)
 * @example separateParts([{name: "body", parent: "root", size: [1, 1, 1], pivot: [0, 0, 0], offset: [0, 0, 0], hex: "#aa0000"}, {name: "belt", parent: "body", size: [1, 0.2, 1], pivot: [0, 0, 0], offset: [0, 0, 0], hex: "#553300"}])[1].size // [1.02, 0.2, 1.02]
 * @example separateParts([{name: "body", parent: "root", size: [1, 1, 1], pivot: [0, 0, 0], offset: [0, 0, 0], hex: "#aa0000"}, {name: "belt", parent: "body", size: [1.1, 0.2, 1.1], pivot: [0, 0, 0], offset: [0, 0, 0], hex: "#553300"}])[1].size // [1.1, 0.2, 1.1]
 */
export function separateParts(parts, poses = []) {
  const out = parts.map(p => p);
  // the detector keeps every part (a hidden one is only skipped, never removed), so box index = part index
  for (let pass = 0; pass <= parts.length; pass++) {
    const moves = new Map(); // "part|axis|sign" -> distance
    for (const [k, pose] of [{}, ...poses].entries()) {
      const boxes = rigBoxes(out, pose);
      for (const r of coplanarFaces(boxes, {skipPair: k ? joined : null, seeThrough: joined})) { // joined parts (a host and its decos) keep their planes in every pose: one look, covered or not, at rest
        const key = `${r.ib}|${r.axisB}|${r.signB}`;
        moves.set(key, Math.max(moves.get(key) ?? 0, LAYER - r.gap));
      }
    }
    if (!moves.size) return out;
    for (const [key, dist] of moves) {
      const [i, axis, sign] = key.split("|").map(Number), p = out[i];
      if (p.geometry && sign < 0 && moves.has(`${i}|${axis}|1`)) continue; // a built part that must leave both faces steps out one way only: its lower face then sits inside the other part
      const size = [...p.size], at = [...(p.deco ? p.pivot : p.offset)];
      if (p.geometry) at[axis] += sign * dist; // its mesh is already built at this size: the whole part steps out instead of growing
      else { size[axis] += dist; at[axis] += sign * dist / 2; }
      out[i] = p.deco ? {...p, size, pivot: at} : {...p, size, offset: at};
    }
  }
  throw new Error("separateParts: the layers did not settle (a loop of boxes that each lift the other)");
}

/** Separated part lists by content (see separatedModel). */
const SEPARATED = new Map();

/**
 * Command (fills a cache, so one look costs one search). `separateParts` for a creature or figure model in the poses the game gives it (a walk, a raised right arm), remembered by the content of
 * the part list: every copy of a kind, however many are spawned, finds its layers already apart. Returns fresh part objects each time, so a caller may change them.
 *
 * @param {object[]} parts - part rows, parent first (built `geometry` is ignored when comparing)
 * @returns {object[]}
 * @example separatedModel([{name: "body", parent: "root", size: [1, 1, 1], pivot: [0, 0, 0], offset: [0, 0, 0], hex: "#aa0000"}]).length // 1
 */
export function separatedModel(parts) {
  const key = JSON.stringify(parts, (k, v) => k === "geometry" || k === "wholeGeometry" ? !!v : v);
  let done = SEPARATED.get(key);
  if (!done) { done = separateParts(parts, [...walkPoses(parts), ...armPoses(parts)]); SEPARATED.set(key, done); }
  return done.map(p => ({...p}));
}
