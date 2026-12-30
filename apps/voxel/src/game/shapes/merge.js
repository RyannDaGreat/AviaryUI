/**
 * Merging of the quads of shaped blocks (stairs, slabs, fences, panes) that lie side by side in one plane. A row of stairs (a roof) made one quad per stair and face; the cube
 * mesher already merges such rows (greedy meshing), the shaped path did not. Two quads merge only when the merged one is drawn exactly as the two: the same plane, tile and shade,
 * the same light at all corners and no change of light along the merge direction, no soft edge where they meet, the same soft edges on the sides they share, and the tile turned
 * the same way. Texture coordinates are anchored to the world grid (mesher.js emitQuad), so a merged quad shows the same pixels; the soft edge distances keep the slope each end had.
 *
 * Imported by mesher.js; pure, no imports.
 */

/** Edge value meaning "no soft edge on this side" (the mesher's NO_EDGE). */
const NO_EDGE = 255;

/**
 * A quad of a shaped block as the mesher writes it.
 * @typedef {{axis: number, positive: boolean, d: number, u0: number, u1: number, v0: number, v1: number, layer: number, words: number[], shade: number, edges: number|number[][], turn: boolean}} Quad
 * words: light word of the four corners (k = 0 at (u0, v0), 1 at (u1, v0), 2 at (u0, v1), 3 at (u1, v1)); edges: 0, or per corner [-u, +u, -v, +v] distances to soft sides (NO_EDGE for a side that is not soft).
 */

/**
 * Pure function. The soft edge distance each side of a quad has at its far end (the corner farthest from that side), NO_EDGE for a side that is not soft: [-u, +u, -v, +v].
 * @param {Quad} q @returns {number[]}
 * @example farOf({edges: 0}) // [255, 255, 255, 255]
 * @example farOf({edges: [[0, 255, 0, 255], [1, 255, 0, 255], [0, 255, 1, 255], [1, 255, 1, 255]]}) // [1, 255, 1, 255]
 */
export const farOf = q => (q.edges === 0 ? [NO_EDGE, NO_EDGE, NO_EDGE, NO_EDGE] : [q.edges[1][0], q.edges[0][1], q.edges[2][2], q.edges[0][3]]);

/**
 * Pure function. The per-corner soft edge distances of a quad from the far values of its sides (shapes/mesh.js edgeValues gives these for one block's quad), 0 when no side is soft.
 * @param {number[]} far - [-u, +u, -v, +v] distance at the far end of each side, NO_EDGE where the side is not soft
 * @returns {number|number[][]}
 * @example edgesOf([2, 255, 255, 255]) // [[0, 255, 255, 255], [2, 255, 255, 255], [0, 255, 255, 255], [2, 255, 255, 255]]
 * @example edgesOf([255, 255, 255, 255]) // 0
 */
export function edgesOf(far) {
  if (far.every(v => v === NO_EDGE)) return 0;
  return [0, 1, 2, 3].map(k => {
    const east = k & 1, south = k & 2, [mU, pU, mV, pV] = far;
    return [mU === NO_EDGE ? NO_EDGE : east ? mU : 0, pU === NO_EDGE ? NO_EDGE : east ? 0 : pU, mV === NO_EDGE ? NO_EDGE : south ? mV : 0, pV === NO_EDGE ? NO_EDGE : south ? 0 : pV];
  });
}

/**
 * Pure function. The far distances of quad `a` joined with `b` (b continues a along u): a's -u side and b's +u side keep their slope over the longer quad; the v sides are shared.
 * Null when a scaled distance is not a whole number (the mesher stores whole distances).
 * @param {Quad} a @param {Quad} b @returns {number[]|null}
 */
function joinedFar(a, b) {
  const [fa, fb] = [farOf(a), farOf(b)], width = b.u1 - a.u0;
  const scaled = (v, own) => (v === NO_EDGE ? NO_EDGE : v * width / own);
  const far = [scaled(fa[0], a.u1 - a.u0), scaled(fb[1], b.u1 - b.u0), fa[2], fa[3]];
  return far.every(Number.isInteger) ? far : null;
}

/**
 * Pure function. Whether quad `b`, starting where `a` ends along u over the same v range, can join `a` into one quad drawn exactly like the two.
 * @param {Quad} a @param {Quad} b @param {(q: Quad) => boolean} turnOf - the grain turn a quad of those extents gets
 * @returns {boolean}
 */
function joinsAlongU(a, b, turnOf) {
  if (a.axis !== b.axis || a.positive !== b.positive || a.d !== b.d || a.layer !== b.layer || a.shade !== b.shade || a.u1 !== b.u0 || a.v0 !== b.v0 || a.v1 !== b.v1) return false;
  const w = a.words;
  if (w[0] !== w[1] || w[2] !== w[3] || b.words.some((x, k) => x !== w[k])) return false; // light must not change along u, and be the same on both
  const [fa, fb] = [farOf(a), farOf(b)];
  if (fa[1] !== NO_EDGE || fb[0] !== NO_EDGE || fa[2] !== fb[2] || fa[3] !== fb[3]) return false; // no soft edge where they meet; the same soft edges along the sides they share
  return a.turn === b.turn && turnOf({...a, u1: b.u1}) === a.turn && joinedFar(a, b) !== null;
}

/**
 * Pure function. A quad with the roles of u and v swapped (so the v merge reuses the u merge): corners 1 and 2 trade places, and the sides -u +u -v +v become -v +v -u +u. Its own inverse.
 * @param {Quad} q @returns {Quad}
 */
function transposed(q) {
  const t = [0, 2, 1, 3];
  return {...q, u0: q.v0, u1: q.v1, v0: q.u0, v1: q.u1, words: t.map(k => q.words[k]), edges: q.edges === 0 ? 0 : t.map(k => { const e = q.edges[k]; return [e[2], e[3], e[0], e[1]]; })};
}

/**
 * Pure function. Merges the quads that continue each other along u.
 * @param {Quad[]} quads @param {(q: Quad) => boolean} turnOf
 * @returns {Quad[]}
 */
function mergeAlongU(quads, turnOf) {
  const groups = new Map();
  for (const q of quads) { const key = [q.axis, q.positive, q.d, q.layer, q.shade, q.v0, q.v1].join(); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(q); }
  const out = [];
  for (const list of groups.values()) {
    list.sort((a, b) => a.u0 - b.u0);
    let run = list[0];
    for (const q of list.slice(1)) {
      if (joinsAlongU(run, q, turnOf)) run = {...run, u1: q.u1, edges: edgesOf(joinedFar(run, q))};
      else { out.push(run); run = q; }
    }
    out.push(run);
  }
  return out;
}

/**
 * Pure function. Merges quads that lie side by side in one plane into fewer, larger quads drawn exactly the same (conditions in the file header), first along u, then along v.
 *
 * @param {Quad[]} quads
 * @param {(axis: number, layer: number, u0: number, u1: number, v0: number, v1: number) => boolean} turnOf - whether a face of these extents turns its tile (mesher.js grainTurns)
 * @returns {Quad[]}
 * @example // a row of three unit quads on the face y = 4 with the same light becomes one quad 3 long
 * const q = u0 => ({axis: 1, positive: true, d: 4, u0, u1: u0 + 1, v0: 0, v1: 1, layer: 7, words: [5, 5, 5, 5], shade: 1, edges: 0, turn: false});
 * mergeQuads([q(0), q(1), q(2)], () => false) // [{..., u0: 0, u1: 3, v0: 0, v1: 1}]
 */
export function mergeQuads(quads, turnOf) {
  const inFrame = q => turnOf(q.axis, q.layer, q.u0, q.u1, q.v0, q.v1);
  const inTransposed = q => turnOf(q.axis, q.layer, q.v0, q.v1, q.u0, q.u1); // a transposed quad's extents, back in the original roles
  return mergeAlongU(mergeAlongU(quads, inFrame).map(transposed), inTransposed).map(transposed);
}
