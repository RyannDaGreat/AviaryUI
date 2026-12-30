/**
 * Meshing of shaped blocks (stairs, slabs, vertical slabs, fences, walls, panes, trapdoors, gates, carpets, hanging lanterns): their boxes become quads with
 * ambient occlusion at every corner, soft-edge flags on outer edges, and no faces where something solid covers them.
 *
 * Imported by mesher.js, which passes its quad writer in (`env`), so this file never imports the mesher.
 */
import {OPAQUE, ALPHA, FACE_TILE, blocks} from "../blocks.js";
import {RW, RSY} from "../light.js";
import {STEP} from "./boxes.js";
import {joinsNeighbour} from "./runtime.js";
import {joinsGroup} from "./joined.js";
import {liftsOf} from "../zfight/lift16.js";

/** Region index step of the six faces: +x -x +y -y +z -z. */
const FACE_STEPS = [1, -1, RSY, -RSY, RW, -RW];
/** Cell offset of the neighbour in front of each face. */
const FACE_OFFSET = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** How far (16ths) from a face a point is tested for things that shade or continue it. */
const PROBE = 0.5;
/** Edge value meaning "no soft edge on this side" (same as the mesher's NO_EDGE). */
const NO_EDGE = 255;
/** Cell edge in 16ths. */
const CELL = 16;

/**
 * Query. A tester of points around one block: does something solid shade a point, or continue a surface through it.
 *
 * @param {Uint16Array} region
 * @param {number} i - region index of the block's cell
 * @param {number[][]} boxes - the block's own boxes
 * @returns {{occludes: (p: number[]) => boolean, continues: (p: number[]) => boolean}} points in 16ths from the cell's -x -y -z corner (may lie outside the cell)
 */
function makeProbe(region, i, boxes) {
  const inside = (b, p, o = [0, 0, 0]) => p[0] - o[0] > b[0] && p[0] - o[0] < b[3] && p[1] - o[1] > b[1] && p[1] - o[1] < b[4] && p[2] - o[2] > b[2] && p[2] - o[2] < b[5];
  const cellOf = p => p.map(v => Math.floor(v / CELL));
  const blockAt = c => region[i + c[0] + c[1] * RSY + c[2] * RW] | 0;
  const own = c => !c[0] && !c[1] && !c[2];
  return {
    occludes(p) {
      const c = cellOf(p);
      return own(c) ? boxes.some(b => inside(b, p)) : OPAQUE[blockAt(c)] === 1;
    },
    continues(p) {
      const c = cellOf(p);
      if (own(c)) return boxes.some(b => inside(b, p));
      const nid = blockAt(c);
      if (OPAQUE[nid]) return true;
      const nd = blocks[nid];
      return !!nd && nd.shaped && nd.solid && !!nd.boxes && nd.boxes.some(b => inside(b, p, c.map(v => v * CELL)));
    },
  };
}

/**
 * Pure function. Whether a neighbour's box covers the whole of a quad lying on the shared cell border.
 *
 * @param {number[][]} neighbourBoxes - boxes of the neighbour in its own cell coordinates
 * @param {number} axis - normal axis of the quad
 * @param {boolean} positive - quad faces +axis
 * @param {number[]} lo @param {number[]} hi - the quad as a flat box in this cell's coordinates
 * @returns {boolean}
 *
 * @example coversQuad([[0, 0, 0, 16, 8, 16]], 0, true, [16, 0, 0], [16, 8, 16]) // true
 * @example coversQuad([[0, 0, 0, 16, 8, 16]], 0, true, [16, 0, 0], [16, 16, 16]) // false
 */
export function coversQuad(neighbourBoxes, axis, positive, lo, hi) {
  const u = (axis + 1) % 3, v = (axis + 2) % 3;
  return neighbourBoxes.some(b => (positive ? b[axis] === 0 : b[axis + 3] === CELL) && b[u] <= lo[u] && b[u + 3] >= hi[u] && b[v] <= lo[v] && b[v + 3] >= hi[v]);
}

/**
 * Pure function. Whether a face of one box of a model is buried: another box of the same model has its opposite face in the same plane and covers the whole face, so nothing can see it
 * (a stool leg's top under the seat, a mattress's underside on the bed frame).
 *
 * @param {number[][]} boxes - the model's boxes in 16ths `[x0, y0, z0, x1, y1, z1, ...]`
 * @param {number} bi - index of the box @param {number} axis - normal axis of the face (0 x, 1 y, 2 z) @param {boolean} positive - the face looks to +axis
 * @returns {boolean}
 *
 * @example buriedFace([[4, 0, 4, 6, 9, 6], [3, 9, 3, 13, 11, 13]], 0, 1, true) // true (the leg's top is under the seat)
 * @example buriedFace([[4, 0, 4, 6, 9, 6], [3, 9, 3, 13, 11, 13]], 1, 1, false) // false (the seat's underside is wider than the leg: part of it shows)
 */
export function buriedFace(boxes, bi, axis, positive) {
  const box = boxes[bi], u = (axis + 1) % 3, v = (axis + 2) % 3, plane = positive ? box[axis + 3] : box[axis];
  return boxes.some((o, oi) => oi !== bi && (positive ? o[axis] === plane : o[axis + 3] === plane) && o[u] <= box[u] && o[u + 3] >= box[u + 3] && o[v] <= box[v] && o[v + 3] >= box[v + 3]);
}

/**
 * Command. Emits the faces of a shaped block into a builder.
 *
 * @param {object} env - {emitQuad, modelWord, SHADE}: the mesher's quad writer, light word of a cell, and face shades
 * @param {object} builder - the mesher builder to write into
 * @param {Uint16Array} region @param {Uint8Array} sky @param {Uint8Array} blk
 * @param {number} i - region index of the block
 * @param {number} id - block id
 * @param {number} lx @param {number} y @param {number} lz - block position in the column (x, z) and absolute y
 * @param {number[][]} boxes - boxes in 16ths (a 7th element is the six tile layers of that box)
 */
export function emitShape(env, builder, region, sky, blk, i, id, lx, y, lz, boxes) {
  const d = blocks[id], origin = [lx, y, lz];
  const probe = makeProbe(region, i, boxes);
  const bevel = ALPHA[id] !== 2;
  const lifts = liftsOf(boxes, id, f => FACE_TILE[id * 6 + f]); // faces of one block that share a plane stand a hair apart (zfight/lift16.js)
  for (const [bi, box] of boxes.entries()) {
    const [x0, y0, z0, x1, y1, z1, layers] = box, lo = [x0, y0, z0], hi = [x1, y1, z1];
    for (let face = 0; face < 6; face++) {
      const axis = face >> 1, positive = (face & 1) === 0, u = (axis + 1) % 3, v = (axis + 2) % 3;
      const plane = positive ? hi[axis] : lo[axis];
      const border = positive ? plane === CELL : plane === 0;
      const flat = {lo: lo.slice(), hi: hi.slice()};
      flat.lo[axis] = flat.hi[axis] = plane;
      if (border && culledAtBorder(region, i, d, face, flat)) continue;
      if (buriedFace(boxes, bi, axis, positive)) continue;
      const word = env.modelWord(sky, blk, i, border ? i + FACE_STEPS[face] : undefined);
      const sign = positive ? 1 : -1;
      const words = [0, 1, 2, 3].map(k => word | cornerAO(probe, axis, u, v, plane, sign, k & 1 ? hi[u] : lo[u], k & 2 ? hi[v] : lo[v], k & 1 ? 1 : -1, k & 2 ? 1 : -1));
      const edges = bevel ? edgeValues(probe, axis, u, v, plane, sign, lo, hi) : 0;
      emitQuadOf(env, builder, origin, axis, positive, plane + (lifts ? (positive ? 1 : -1) * lifts[bi][face] : 0), u, v, lo, hi, layers ? layers[face] : FACE_TILE[id * 6 + face], words, env.SHADE[face], edges);
    }
  }
}

/** Command. Calls the mesher's quad writer with block-space coordinates. */
function emitQuadOf(env, builder, origin, axis, positive, plane, u, v, lo, hi, layer, words, shade, edges) {
  env.emitQuad(builder, axis, positive, origin[axis] + plane / CELL, origin[u] + lo[u] / CELL, origin[u] + hi[u] / CELL, origin[v] + lo[v] / CELL, origin[v] + hi[v] / CELL, layer, words, shade, edges);
}

/**
 * Query. Whether a face on the cell border is hidden by the neighbouring block: opaque, a solid shaped block that covers it, or (connectors)
 * a neighbour the arm joins (a joined block joins the blocks of its groups on all six sides).
 */
function culledAtBorder(region, i, d, face, flat) {
  const nid = region[i + FACE_STEPS[face]] | 0;
  if (nid === 0) return false;
  if (OPAQUE[nid]) return true;
  const nd = blocks[nid], axis = face >> 1;
  if (d.dyn === "joined" && joinsGroup(d, nd)) return true; // a pipe or cactus arm continues into the next joined block
  if (d.dyn === "connect" && axis !== 1 && joinsNeighbour(d, nd, STEP.findIndex(([dx, dz]) => dx === FACE_OFFSET[face][0] && dz === FACE_OFFSET[face][2]))) return true;
  return !!nd.shaped && !!nd.solid && !!nd.boxes && coversQuad(nd.boxes, axis, (face & 1) === 0, flat.lo, flat.hi);
}

/**
 * Query. Ambient occlusion (0..3) at one corner of a quad: solid cells beside and diagonal to the corner, in front of the face.
 */
function cornerAO(probe, axis, u, v, plane, sign, cu, cv, du, dv) {
  const at = (pu, pv) => { const p = [0, 0, 0]; p[axis] = plane + sign * PROBE; p[u] = pu; p[v] = pv; return probe.occludes(p); };
  const side1 = at(cu + du * PROBE, cv - dv * PROBE), side2 = at(cu - du * PROBE, cv + dv * PROBE), corner = at(cu + du * PROBE, cv + dv * PROBE);
  return side1 && side2 ? 3 : side1 + side2 + corner;
}

/**
 * Query. Soft-edge values (the mesher's `ed` attribute) of the four corners of a quad, or 0 when no side is an outer edge. A side is soft when
 * nothing continues the surface past it and nothing stands in front of it.
 */
function edgeValues(probe, axis, u, v, plane, sign, lo, hi) {
  const mid = [(lo[u] + hi[u]) / 2, (lo[v] + hi[v]) / 2];
  const sides = [[u, lo[u], mid[1], -1, v], [u, hi[u], mid[1], 1, v], [v, lo[v], mid[0], -1, u], [v, hi[v], mid[0], 1, u]];
  const soft = sides.map(([ax, edge, along, out, otherAx]) => {
    const p = [0, 0, 0]; p[axis] = plane; p[ax] = edge + out * PROBE; p[otherAx] = along;
    const front = p.slice(), back = p.slice(); front[axis] = plane + sign * PROBE; back[axis] = plane - sign * PROBE;
    return !probe.continues(front) && !probe.continues(back);
  });
  if (!soft.some(Boolean)) return 0;
  const reach = (a, b) => Math.max(1, Math.round((b - a) / CELL));
  const ku = reach(lo[u], hi[u]), kv = reach(lo[v], hi[v]);
  return [0, 1, 2, 3].map(k => {
    const east = k & 1, south = k & 2;
    return [soft[0] ? (east ? ku : 0) : NO_EDGE, soft[1] ? (east ? 0 : ku) : NO_EDGE, soft[2] ? (south ? kv : 0) : NO_EDGE, soft[3] ? (south ? 0 : kv) : NO_EDGE];
  });
}
