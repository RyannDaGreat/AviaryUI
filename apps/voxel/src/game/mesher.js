/**
 * Meshing of one chunk column (centre of a 3 x 3 region): greedy quads for cubes, small models for everything else,
 * smooth light and ambient occlusion baked into vertices.
 *
 * Vertex layout (per vertex): position f32x3 (column-local: x, z 0..16, y absolute), uvw f32x3 (s, t, tile layer; s and t are in
 * tile units so a merged quad repeats the tile), lt u8x4 (sky light, red, green, blue block light, ambient occlusion and face shade, bit
 * packed: rgblight.js packVertexLight),
 * ed u8x4 (soft block edges: distance in blocks from the vertex to the quad's -u, +u, -v, +v edge, NO_EDGE where that edge is not an outer corner).
 */
import {FACE_TILE, OPAQUE, MESH_KIND, ALPHA, ID, TILES, LIGHT_RGB, blocks} from "./blocks.js";
import {CS} from "./constants.js";
import {RW, RSY} from "./light.js";
import {emitShape, buriedFace, coversQuad} from "./shapes/mesh.js";
import {mergeQuads} from "./shapes/merge.js";
import {liftsOf} from "./zfight/lift16.js";
import {rampFaces} from "./worlds/amateria/ramp.js";
import {shapeBoxes} from "./shapes/runtime.js";
import {fallExtent, fallHeight} from "./effects/sites.js";
import {railQuad} from "./rails/geometry.js";
import {familyOf} from "./textures/families.js";
import {LIQUID_TOP, cornerHeightBy} from "./waterline.js";
import {padPose, padQuad} from "./lilypads.js";
import {lightWord, cellWord, packVertexLight, QUARTER} from "./rgblight.js";
import {allocate, grownCapacity, shouldShrink} from "./memory.js";
import {seaCode, MAX_DEPTH} from "./waters/seas.js";
import {pickWaterKind} from "./waters/kinds.js";

/** Face brightness by face index (+x, -x, +y, -y, +z, -z). */
const SHADE = [0.8, 0.8, 1, 0.5, 0.9, 0.9];
/** What shapes/mesh.js needs from this file: the quad writer (box faces, so wood grain follows a stick), the light word of a cell, and the face shades. */
const SHAPE_ENV = {emitQuad: (...a) => emitModelQuad(...a), modelWord: (...a) => modelWord(...a), SHADE};

/**
 * Command. Writes one box face of a model (a shaped block's or a box model's): the quad of emitQuad with the tile turned on a stick (grainTurns). In the opaque builder of a section being meshed it is
 * kept instead, to merge with the faces beside it (flushShapeBatch).
 */
function emitModelQuad(b, axis, positive, d, u0, u1, v0, v1, layer, words, shade, edges) {
  const turn = grainTurns(grainOf(layer), axis, u0, u1, v0, v1);
  if (shapeBatch && b === shapeBatch.builder) shapeBatch.quads.push({axis, positive, d, u0, u1, v0, v1, layer, words, shade, edges, turn});
  else emitQuad(b, axis, positive, d, u0, u1, v0, v1, layer, words, shade, edges, null, turn);
}
/** Options of the mesher (tests switch them to compare): mergeShapes = the quads of shaped blocks that lie side by side in one plane become one quad (shapes/merge.js), as greedy meshing does for cubes; cullBuried = a face of a box model that another box covers is not drawn (emitBoxes). */
export const MESH_OPTIONS = {mergeShapes: true, cullBuried: true};
/** The quads of shaped blocks of the section being meshed, in the opaque builder, waiting to be merged: {builder, quads} or null (shaped blocks write at once). */
let shapeBatch = null;

/** Command. Writes the batched shaped quads, merged, into their builder, and ends the batch. */
function flushShapeBatch() {
  const {builder, quads} = shapeBatch;
  shapeBatch = null;
  for (const q of mergeQuads(quads, (axis, layer, u0, u1, v0, v1) => grainTurns(grainOf(layer), axis, u0, u1, v0, v1))) emitQuad(builder, q.axis, q.positive, q.d, q.u0, q.u1, q.v0, q.v1, q.layer, q.words, q.shade, q.edges, null, q.turn);
}
/** A box face this many times longer than wide is a stick (a post, a leg, a rail seen from above): a wood tile on it turns so its boards run along it. Nearer to square, the tile stays as drawn. */
const GRAIN_STICK = 2;
/** Roofing tiles of the plank family whose rows are not wood grain. */
const NOT_GRAIN = /^(shingle_|thatch$)/;
/** Tiles whose rows run along the pipe like wood grain (the stripes of a brass pipe), and tiles whose stripe runs down the tile (the sap and brine channels, drawn as a vertical stripe in the middle): both turn on a long thin box face so the stripe follows the pipe. */
const ROW_TILES = /^age_pipe/, STREAK_TILES = /^age_(sap|brine)_(dim|lit)$/;
/** Grain kinds of GRAIN. */
const NO_GRAIN = 0, ROWS_ALONG_S = 1, STREAK_ALONG_T = 2, PIPE_ROWS_ALONG_S = 3;
/** Per tile layer, ROWS_ALONG_S when its rows are wood grain (the planks family of textures/families.js: planks, furniture wood) or pipe stripes, STREAK_ALONG_T for a stripe down the tile; built on first use, after every tile is registered. Logs keep their own axis rule (place: "axis"). */
let GRAIN = new Uint8Array(0);

/** Query. The grain kind of a tile layer (reads the tile table once it has grown). */
function grainOf(layer) {
  if (layer >= GRAIN.length) GRAIN = Uint8Array.from(TILES, name => (STREAK_TILES.test(name) ? STREAK_ALONG_T : ROW_TILES.test(name) ? PIPE_ROWS_ALONG_S : (familyOf(name) === "planks" && !NOT_GRAIN.test(name)) ? ROWS_ALONG_S : NO_GRAIN));
  return GRAIN[layer];
}

/**
 * Pure function. Whether a box face turns its tile a quarter: the tile has grain along its rows (s) and the face is a stick, its t side at
 * least GRAIN_STICK times its s side. emitQuad maps s and t from the face axes: x and y faces take s from v, t from u; z faces s from u, t from v.
 *
 * @param {number} grain - 0 none, 1 rows along s (wood grain), 2 a stripe along t (sap and brine channels), 3 rows along s on a pipe (brass pipe) (grainOf)
 * @param {number} axis - 0 x, 1 y, 2 z
 * @returns {boolean}
 *
 * @example grainTurns(1, 2, 0.375, 0.625, 0, 1) // true (a fence post side: 4 wide, 16 tall)
 * @example grainTurns(1, 2, 0, 1, 0.4, 0.6) // false (a rail along x: its boards already run along it)
 * @example grainTurns(1, 1, 0, 1, 0.4, 0.6) // true (the top of a rail along z: u is z on a y face)
 * @example grainTurns(0, 2, 0.375, 0.625, 0, 1) // false (no grain)
 * @example grainTurns(2, 2, 0, 1, 0.3, 0.7) // true (a stripe down the tile on a pipe along x: it must run along x)
 * @example grainTurns(2, 2, 0.3, 0.7, 0, 1) // false (a stripe down the tile on a pipe along y already runs along it)
 */
export function grainTurns(grain, axis, u0, u1, v0, v1) {
  if (!grain) return false;
  const du = u1 - u0, dv = v1 - v0, alongS = axis === 2 ? du : dv, alongT = axis === 2 ? dv : du;
  if (grain === STREAK_ALONG_T) return alongS > alongT; // a pipe is longer than thick, so the longer side of its face is its length
  if (grain === PIPE_ROWS_ALONG_S) return alongT > alongS;
  return alongT >= GRAIN_STICK * alongS;
}
/** Index strides of x, y, z in a region array. */
const STRIDE = [1, RSY, RW];
/** Edge distance meaning "no soft edge on this side" (see the `ed` attribute above). */
const NO_EDGE = 255;
/** Level of water that falls into the cell below (sim.js FALLING_LEVEL): its side faces carry the length of the fall. */
const FALLING_LEVEL = 7;
/** World floor of the mesh job running now (meshColumn sets it): no face looks down out of it. */
let floor = 0;
/** World x and z of the first cell of the column being meshed (meshColumn sets them): a pad's turn comes from its world cell. */
let colX = 0, colZ = 0;
/** What the area around a world cell says about its water (waters/kinds.js waterAreaAt; meshColumn sets the function, null = no area: every water takes the plain pond and lake kinds), and its memo: one answer per AREA_STEP x AREA_STEP blocks of the column, undefined = not asked yet. */
let areaLookAt = null;
const AREA_STEP = 4, AREA_GRID = CS / AREA_STEP, areaMemo = new Array(AREA_GRID * AREA_GRID);
/** Sky light (0..15) over a water surface below which the water counts as covered (a cave pool). */
const COVERED_SKY = 4;

/** Vertices a builder starts with, and the most it keeps between sections (above that it goes back to the start: one huge section must not keep its room for the whole session; two builders of this many vertices are about 2.6 MiB of a worker). */
const BUILDER_START = 2048, BUILDER_KEEP = 32768;

/**
 * Geometry of one layer (opaque or blended) of one section, built vertex by vertex. A worker owns two builders for good and `reset`s them
 * for every section (a job used to make two new ones, of five arrays each, for each of its sections, and the empty ones too).
 */
class Builder {
  constructor() { this.n = 0; this.ni = 0; this.allocate(BUILDER_START, null); }
  /** Command (allocates). Makes the five arrays for `cap` vertices, copying what `old` holds (the arrays of a smaller capacity, or null). */
  allocate(cap, old) {
    const pos = allocate(Float32Array, cap * 3, "mesh positions"), uvw = allocate(Float32Array, cap * 3, "mesh texture coordinates");
    const lt = allocate(Uint8Array, cap * 4, "mesh light"), ed = allocate(Uint8Array, cap * 4, "mesh soft edges").fill(NO_EDGE);
    const idx = allocate(Uint32Array, Math.max(cap * 2, old?.idx.length ?? 0), "mesh indices"); // indices grow on their own (tri): the old ones may be more than twice the vertices
    if (old) { pos.set(old.pos); uvw.set(old.uvw); lt.set(old.lt); ed.set(old.ed); idx.set(old.idx); }
    this.cap = cap; this.pos = pos; this.uvw = uvw; this.lt = lt; this.ed = ed; this.idx = idx;
  }
  /** Command. Empties the builder for the next section (the soft edge bytes it used go back to "no edge"); a builder that grew past BUILDER_KEEP goes back to its start size. */
  reset() {
    if (shouldShrink(this.cap, BUILDER_KEEP) || shouldShrink(this.idx.length, 2 * BUILDER_KEEP)) this.allocate(BUILDER_START, null);
    else this.ed.fill(NO_EDGE, 0, this.n * 4);
    this.n = 0; this.ni = 0;
  }
  /** Command. Doubles capacity. */
  grow() { this.allocate(grownCapacity(this.cap, this.cap + 1), this); }
  /** Command. Appends one vertex; returns its index. */
  vert(x, y, z, s, t, layer, word, shade, edge) {
    if (this.n >= this.cap) this.grow();
    const n = this.n++, p = n * 3, l = n * 4;
    this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z;
    this.uvw[p] = s; this.uvw[p + 1] = t; this.uvw[p + 2] = layer;
    packVertexLight(this.lt, l, word, shade);
    if (edge) this.ed.set(edge, l);
    return n;
  }
  /** Command. Appends a triangle. */
  tri(a, b, c) {
    if (this.ni + 3 > this.idx.length) { const i = allocate(Uint32Array, this.idx.length * 2, "mesh indices"); i.set(this.idx); this.idx = i; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  /** Query. Tight typed arrays of what was built (copies: the builder's own arrays are reused), or null if empty. */
  finish() {
    if (this.n === 0) return null;
    return {pos: this.pos.slice(0, this.n * 3), uvw: this.uvw.slice(0, this.n * 3), lt: this.lt.slice(0, this.n * 4), ed: this.ed.slice(0, this.n * 4), idx: this.idx.slice(0, this.ni)};
  }
  /** Query. Bytes held by the arrays. */
  bytes() { return this.pos.byteLength + this.uvw.byteLength + this.lt.byteLength + this.ed.byteLength + this.idx.byteLength; }
}

/** The two builders of this thread (opaque and blended layer), reused by every section of every job (meshColumn). */
const BUILDERS = [new Builder(), new Builder()];
/** Query. Bytes held by this thread's mesh builders. */
export const builderBytes = () => BUILDERS.reduce((n, b) => n + b.bytes(), 0);
/** Command. Makes the builders fresh and small (after an allocation failure, to give the room back). */
export function releaseBuilders() { for (const b of BUILDERS) b.allocate(BUILDER_START, null); }

/** Soft edge side flags of a cell or quad: the -u, +u, -v, +v side ends in open space. */
const EDGE_U_MINUS = 1, EDGE_U_PLUS = 2, EDGE_V_MINUS = 4, EDGE_V_PLUS = 8;

/**
 * Query. Soft edge flags of a block face: a side counts when the block next to it in the face's plane is neither this block nor solid
 * (the face ends there, a convex corner). Where a solid neighbour continues the surface there is no edge.
 *
 * @param {(i: number) => number} at - block id at a region index
 * @param {number} i - region index of the block
 * @param {number} id - the block's id
 * @param {number} sU @param {number} sV - index steps along the face's u and v axes
 * @returns {number} bit mask of EDGE_U_MINUS, EDGE_U_PLUS, EDGE_V_MINUS, EDGE_V_PLUS
 */
function edgeBits(at, i, id, sU, sV) {
  const open = step => { const n = at(i + step); return n !== id && !OPAQUE[n]; };
  return (open(-sU) ? EDGE_U_MINUS : 0) | (open(sU) ? EDGE_U_PLUS : 0) | (open(-sV) ? EDGE_V_MINUS : 0) | (open(sV) ? EDGE_V_PLUS : 0);
}

/** Water bodies: a body is sea water (waves, surf) once the middle of it is this many blocks from shore, and fully sea at the second distance; smaller bodies are still water. */
const SEA_MIN_SHORE = 2.5, SEA_FULL_SHORE = 9;
/** Largest shore distance kept (blocks), and the quarter-block resolution it is stored in. */
const SHORE_CAP = 60, SHORE_QUARTERS = 4;
/** A flow is stored as 128 + 127 * (-1..1) per axis; weaker flows than this count as still. */
const FLOW_ZERO = 128, FLOW_MIN = 0.2;
/** Encoded flow runs FLOW_ZERO +- FLOW_RANGE: 254 is the highest value (255 means "no data" in the shader). */
const FLOW_RANGE = 126;
/** Liquid kinds in the `kind` layer of `waterLayer`. */
const KIND_WATER = 1, KIND_LAVA = 2;
/**
 * Water flow is stored as speed: the drop of the surface per block of travel, where FULL_SPEED_DROP (a 45 degree slope) is 1. One level
 * step is LIQUID_TOP / 8 = 0.11 blocks, so water spreading on flat ground is slow (0.11) and only water pouring off a ledge is fast.
 * LEVEL_SLOPE turns waterLayer's flow into that speed: the flow adds the steps to both neighbours on an axis (a central difference, twice the slope).
 */
const FULL_SPEED_DROP = 1, LEVEL_SLOPE = LIQUID_TOP / 8 / 2 / FULL_SPEED_DROP;
/**
 * White water (churn, 0..1) where a fall lands: it grows with the impact speed, the square root of the fall height, and is full from
 * FALL_WHITE_HEIGHT blocks. It keeps CHURN_KEEP of itself per block it travels through the water (foam thins out away from the plunge)
 * and stops below CHURN_MIN.
 */
const FALL_WHITE_HEIGHT = 8, CHURN_KEEP = 0.78, CHURN_MIN = 0.05;
/** Water that runs this fast (FULL_SPEED_DROP units) past a solid block starts to break around it, fully at the second number; the most churn it makes. */
const OBSTACLE_FAST_FROM = 0.3, OBSTACLE_FAST_FULL = 0.8, OBSTACLE_CHURN = 0.5;
/** Churn goes to the shader in the two occlusion bits of a water top's light word: 0..3. */
const CHURN_STEPS = 3;

/**
 * Pure function. White water made where a fall of `height` blocks lands, 0..1: proportional to the impact speed sqrt(2 g h), full at FALL_WHITE_HEIGHT.
 * @example fallChurn(0) // 0
 * @example fallChurn(2) // 0.5 (a two block step: some foam)
 * @example fallChurn(14) // 1 (a tall fall: white water)
 */
export const fallChurn = height => Math.min(1, Math.sqrt(height / FALL_WHITE_HEIGHT));

/**
 * Pure function. Where white water forms in one layer of a region, before it spreads: a fall lands on the cell (falling water right above
 * it), a fall ends on the floor in the cell itself, or fast water runs past a solid block.
 *
 * @param {Uint16Array} region
 * @param {number} ry - region y of the layer
 * @param {Uint8Array} kind - liquid kind per cell of the layer (KIND_WATER, KIND_LAVA, 0)
 * @param {Float32Array} flowX @param {Float32Array} flowZ - flow per cell in level steps (see waterLayer)
 * @returns {Float32Array} churn 0..1 per cell, index rz * RW + rx
 * @example churnSources(region, ry, kind, fx, fz)[c] // 1 under a 14 block fall, 0.35 where a 1 block step lands, 0 on still water
 */
function churnSources(region, ry, kind, flowX, flowZ) {
  const n = RW * RW, base = ry * RSY, churn = new Float32Array(n);
  for (let c = 0; c < n; c++) {
    if (kind[c] !== KIND_WATER) continue;
    const i = base + c, below = region[i - RSY] | 0;
    // a column lands on this cell from above, or the column ends in this cell on a floor (water spilling down a one block step)
    let height = fallHeight(region, i + RSY);
    if (!height && blocks[below].liquid !== "water") height = fallHeight(region, i);
    const x = c % RW, solidNear = (x > 0 && OPAQUE[region[i - 1]]) || (x < RW - 1 && OPAQUE[region[i + 1]]) || (c >= RW && OPAQUE[region[i - RW]]) || (c < n - RW && OPAQUE[region[i + RW]]);
    const speed = Math.hypot(flowX[c], flowZ[c]) * LEVEL_SLOPE;
    const fast = Math.min(1, Math.max(0, (speed - OBSTACLE_FAST_FROM) / (OBSTACLE_FAST_FULL - OBSTACLE_FAST_FROM)));
    churn[c] = Math.max(fallChurn(height), solidNear ? OBSTACLE_CHURN * fast : 0);
  }
  return churn;
}

/**
 * Pure function. Spreads white water through the connected water of a layer: each block of travel keeps CHURN_KEEP of it (the strongest
 * source wins), so the foam of a plunge pool fades with the distance from the fall and never jumps over land.
 *
 * @param {Float32Array} churn - sources, 0..1 per cell (changed in place and returned)
 * @param {Uint8Array} kind - liquid kind per cell; only KIND_WATER cells carry churn
 * @returns {Float32Array} churn
 * @example spreadChurn(Float32Array with 1 at one cell of a pool, kind)[a neighbour] // 0.78, two blocks away 0.61
 */
function spreadChurn(churn, kind) {
  const n = RW * RW, queue = [];
  for (let c = 0; c < n; c++) if (churn[c] > CHURN_MIN) queue.push(c);
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head], next = churn[c] * CHURN_KEEP, x = c % RW;
    if (next < CHURN_MIN) continue;
    for (const m of [x > 0 ? c - 1 : -1, x < RW - 1 ? c + 1 : -1, c - RW, c + RW]) {
      if (m < 0 || m >= n || kind[m] !== KIND_WATER || churn[m] >= next) continue;
      churn[m] = next; queue.push(m);
    }
  }
  return churn;
}

/**
 * Query. Water bodies in one horizontal layer of the region: for every cell the shore distance (blocks to the nearest cell that is not
 * water; cells beyond the region count as water, so a lake that continues out of view is not mistaken for a pond), the sea measure
 * 0..254 of the body the cell belongs to (from the largest shore distance inside the body: a trough is 0, a pond a little, a lake or an
 * ocean 254), the flow direction (from the level steps between neighbouring water cells; zero for still water), and the white water
 * (churn 0..1: where falls land and fast water breaks on rocks, spread through the water with distance; zero on still and slow water).
 *
 * @param {Uint16Array} region
 * @param {number} ry - region y of the layer
 * @returns {{dist: Uint8Array, sea: Uint8Array, flowX: Float32Array, flowZ: Float32Array, kind: Uint8Array, churn: Float32Array}} per cell, index rz * RW + rx
 */
function waterLayer(region, ry) {
  const n = RW * RW, base = ry * RSY;
  const water = new Uint8Array(n), level = new Uint8Array(n), kind = new Uint8Array(n);
  for (let c = 0; c < n; c++) {
    const d = blocks[region[base + c] | 0];
    if (d.liquid === "water") { water[c] = 1; level[c] = d.level; kind[c] = KIND_WATER; } else if (d.liquid === "lava") { level[c] = d.level; kind[c] = KIND_LAVA; }
  }
  const dist = new Uint8Array(n).fill(SHORE_CAP), queue = new Int32Array(n);
  let head = 0, tail = 0;
  for (let c = 0; c < n; c++) if (!water[c]) { dist[c] = 0; queue[tail++] = c; }
  const neighbours = c => { const x = c % RW, out = []; if (x > 0) out.push(c - 1); if (x < RW - 1) out.push(c + 1); if (c >= RW) out.push(c - RW); if (c < n - RW) out.push(c + RW); return out; };
  while (head < tail) { const c = queue[head++]; for (const m of neighbours(c)) if (dist[m] > dist[c] + 1) { dist[m] = Math.min(SHORE_CAP, dist[c] + 1); queue[tail++] = m; } }
  const sea = new Uint8Array(n), seen = new Uint8Array(n), flowX = new Float32Array(n), flowZ = new Float32Array(n);
  for (let c0 = 0; c0 < n; c0++) {
    if (!water[c0] || seen[c0]) continue;
    const body = [c0]; seen[c0] = 1;
    let widest = 0;
    for (let k = 0; k < body.length; k++) { const c = body[k]; widest = Math.max(widest, dist[c]); for (const m of neighbours(c)) if (water[m] && !seen[m]) { seen[m] = 1; body.push(m); } }
    const t = Math.min(1, Math.max(0, (widest - SEA_MIN_SHORE) / (SEA_FULL_SHORE - SEA_MIN_SHORE)));
    const value = Math.round(254 * t * t * (3 - 2 * t));
    for (const c of body) sea[c] = value;
  }
  for (let c = 0; c < n; c++) {
    if (!kind[c]) continue;
    // liquid runs from a higher level to a lower one: toward each lower neighbour, weighted by the step
    for (const m of neighbours(c)) {
      // water runs on toward a lower level, and off a ledge toward open air with nothing under it (effects: rivers that pour over an edge show their current up to the lip)
      const step = kind[m] === kind[c] ? level[c] - level[m] : kind[m] ? 0 : (region[base + m] === 0 && ry > 0 && !OPAQUE[region[base - RSY + m]] ? level[c] : 0);
      flowX[c] += step * (m % RW - c % RW); flowZ[c] += step * (Math.floor(m / RW) - Math.floor(c / RW));
    }
  }
  return {dist, sea, flowX, flowZ, kind, churn: spreadChurn(churnSources(region, ry, kind, flowX, flowZ), kind)};
}

/**
 * Command. Emits one axis-aligned quad.
 *
 * @param {Builder} b
 * @param {number} axis - 0 x, 1 y, 2 z
 * @param {boolean} positive - facing +axis
 * @param {number} d - coordinate along the axis
 * @param {number} u0 @param {number} u1 - extent along axis (axis+1)%3
 * @param {number} v0 @param {number} v1 - extent along axis (axis+2)%3
 * @param {number} layer - tile layer
 * @param {number[]} words - four corner light words: (u0,v0), (u1,v0), (u0,v1), (u1,v1)
 * @param {number} shade - face brightness
 * @param {number|number[][]} [edges] - bit mask of the outer edges that get a soft edge: 1 -u, 2 +u, 4 -v, 8 +v (default none); or the four
 *   `ed` values (u8x4) of the corners as they are, which water uses for its body data
 * @param {number[]} [ys] - the four absolute corner heights, when the quad is not flat (liquid tops slope; liquid sides are trapezoids)
 */
function emitQuad(b, axis, positive, d, u0, u1, v0, v1, layer, words, shade, edges = 0, ys = null, turn = false) {
  const uAx = (axis + 1) % 3, vAx = (axis + 2) % 3;
  const corner = (u, v, k) => {
    const p = [0, 0, 0]; p[axis] = d; p[uAx] = u; p[vAx] = v;
    if (ys) p[1] = ys[k];
    // texture coordinates in tile units, anchored to the world grid so neighbouring quads line up; t grows downward
    let s = axis === 0 ? v : axis === 1 ? v : u, t = axis === 0 ? -u : axis === 1 ? u : -v;
    if (turn) [s, t] = [t, -s]; // a quarter turn: the tile's rows (wood grain) run along t, the face's long side (grainTurns)
    const dist = Array.isArray(edges) ? edges[k] : [u - u0, u1 - u, v - v0, v1 - v].map((x, side) => edges & (1 << side) ? x : NO_EDGE);
    return b.vert(p[0], p[1], p[2], s, t, layer, words[k], shade, edges ? dist : null);
  };
  const a = corner(u0, v0, 0), bb = corner(u1, v0, 1), c = corner(u1, v1, 3), dd = corner(u0, v1, 2);
  const aoOf = w => w & 3;
  // a sloped quad folds along the diagonal whose corners differ least in height; a flat one along the lighter-occluded diagonal
  const flip = ys && axis === 1 ? Math.abs(ys[0] - ys[3]) > Math.abs(ys[1] - ys[2]) : aoOf(words[0]) + aoOf(words[3]) > aoOf(words[1]) + aoOf(words[2]);
  if (positive) {
    if (flip) { b.tri(bb, c, dd); b.tri(bb, dd, a); } else { b.tri(a, bb, c); b.tri(a, c, dd); }
  } else if (flip) { b.tri(bb, dd, c); b.tri(bb, a, dd); } else { b.tri(a, c, bb); b.tri(a, dd, c); }
}

/** Command. Emits a quad from four explicit positions and uvs (used by plants and tapered shapes); both sides when `both`. */
function emitRaw(b, pts, uvs, layer, word, shade, both) {
  const v = pts.map((p, i) => b.vert(p[0], p[1], p[2], uvs[i][0], uvs[i][1], layer, word, shade));
  b.tri(v[0], v[1], v[2]); b.tri(v[0], v[2], v[3]);
  if (both) { b.tri(v[0], v[2], v[1]); b.tri(v[0], v[3], v[2]); }
}

/** Pure function. A box rotated by n quarter turns about the vertical axis through the block centre (16ths). @example rotateBox([0,0,0,16,16,3], 1) // [0,0,0,3,16,16] */
export function rotateBox(box, n) {
  let [x0, y0, z0, x1, y1, z1] = box;
  for (let i = 0; i < n; i++) { [x0, z0, x1, z1] = [z0, 16 - x1, z1, 16 - x0]; }
  return [x0, y0, z0, x1, y1, z1];
}

/** Floor-facing based boxes, given an item's facing; used by ladders and wall torches whose base box faces south. */
const TORCH_WALL_BOX = [7, 4, 0, 9, 14, 2];

/**
 * Query. Meshes the centre column of a region.
 *
 * @param {Uint16Array} region - block ids of the 3 x 3 columns
 * @param {Uint8Array} sky - sky light per region cell
 * @param {Uint16Array} blk - block light per region cell, packed r << 8 | g << 4 | b (light.js)
 * @param {object} span - which part of the column the region holds and which sections to mesh
 * @param {number} span.y0 - world y of the region's first layer (a multiple of CS)
 * @param {number} span.syLo - first section index to mesh (world sections: y = sy * CS)
 * @param {number} span.syHi - last section index to mesh (inclusive); the region holds at least one layer above and below
 * @param {number} span.floorY - world floor: faces looking down from it are left out
 * @param {number} [span.cx] @param {number} [span.cz] - the column's coordinates (the world cell of its first block is cx * CS, cz * CS): lily pads turn by their world cell
 * @param {((x: number, z: number) => object)|null} [span.areaAt] - what the area at a world position says about its water (waters/kinds.js waterAreaAt); null: no area, waters are ponds and lakes by size
 * @returns {Array<{sy: number, op: object|null, bl: object|null}>} per-section geometry (opaque and cutout, then blended); sections with none are left out
 */
export function meshColumn(region, sky, blk, {y0, syLo, syHi, floorY, cx = 0, cz = 0, areaAt = null}) {
  floor = floorY;
  colX = cx * CS; colZ = cz * CS;
  areaLookAt = areaAt; areaMemo.fill(undefined);
  const sections = [];
  const maskTile = new Int16Array(CS * CS), maskWords = new Uint32Array(CS * CS * 4), used = new Uint8Array(CS * CS);
  const maskEdges = new Uint8Array(CS * CS), maskSolo = new Uint8Array(CS * CS);
  const words = new Uint32Array(4);
  const base = (rx, ry, rz) => (ry * RW + rz) * RW + rx;
  const at = i => region[i] | 0;
  const waterLayers = new Map();
  const waterAt = ry => { if (!waterLayers.has(ry)) waterLayers.set(ry, waterLayer(region, ry)); return waterLayers.get(ry); };
  const skyAt = i => i < 0 ? 0 : i >= region.length ? 15 : sky[i];
  const blkAt = i => i < 0 || i >= region.length ? 0 : blk[i];

  for (let sy = syLo; sy <= syHi; sy++) {
    const [ob, bb] = BUILDERS;
    ob.reset(); bb.reset();
    const origin = base(CS, sy * CS - y0, CS);
    let any = false;
    // greedy cubes, six directions
    for (let face = 0; face < 6; face++) {
      const axis = face >> 1, positive = (face & 1) === 0;
      const uAx = (axis + 1) % 3, vAx = (axis + 2) % 3;
      const sA = STRIDE[axis], sU = STRIDE[uAx], sV = STRIDE[vAx], dirA = positive ? sA : -sA;
      for (let slice = 0; slice < CS; slice++) {
        maskTile.fill(-1);
        let count = 0;
        for (let v = 0; v < CS; v++) for (let u = 0; u < CS; u++) {
          const i = origin + slice * sA + u * sU + v * sV;
          const id = at(i);
          if (id === 0 || MESH_KIND[id] !== 0) continue;
          if (axis === 1 && !positive && sy * CS + slice === floor) continue;
          const nid = at(i + dirA);
          if (nid !== 0 && (OPAQUE[nid] || nid === id)) continue;
          // corner words
          const front = i + dirA;
          for (let k = 0; k < 4; k++) {
            const du = k & 1 ? sU : -sU, dv = k & 2 ? sV : -sV;
            const i1 = front + du, i2 = front + dv, ic = front + du + dv;
            const o1 = OPAQUE[at(i1)], o2 = OPAQUE[at(i2)], oc = OPAQUE[at(ic)];
            // smooth light: the mean of the open cells at the corner, sky and each block light channel on its own
            let v = blkAt(front), s = skyAt(front), r = v >> 8, g = (v >> 4) & 15, bl = v & 15, n = 1;
            if (!o1) { v = blkAt(i1); s += skyAt(i1); r += v >> 8; g += (v >> 4) & 15; bl += v & 15; n++; }
            if (!o2) { v = blkAt(i2); s += skyAt(i2); r += v >> 8; g += (v >> 4) & 15; bl += v & 15; n++; }
            if (!oc && !(o1 && o2)) { v = blkAt(ic); s += skyAt(ic); r += v >> 8; g += (v >> 4) & 15; bl += v & 15; n++; }
            const ao = o1 && o2 ? 3 : o1 + o2 + oc, q = QUARTER / n;
            words[k] = lightWord(ao, Math.round(s * q), Math.round(r * q), Math.round(g * q), Math.round(bl * q));
          }
          const cell = v * CS + u;
          maskTile[cell] = FACE_TILE[id * 6 + face] | (ALPHA[id] === 2 ? 0x4000 : 0);
          maskWords.set(words, cell * 4);
          // soft block edges: which sides of this cell end in open space (a convex corner); leaves never merge, so every leaf quad keeps lattice corners that sway together
          maskSolo[cell] = blocks[id].leaf ? 1 : 0;
          maskEdges[cell] = ALPHA[id] !== 2 ? edgeBits(at, i, id, sU, sV) : 0;
          count++;
        }
        if (count === 0) continue;
        any = true;
        used.fill(0);
        for (let v = 0; v < CS; v++) for (let u = 0; u < CS; u++) {
          const cell = v * CS + u;
          const tile = maskTile[cell];
          if (tile < 0 || used[cell]) continue;
          const w0 = maskWords[cell * 4];
          const uniform = !maskSolo[cell] && w0 === maskWords[cell * 4 + 1] && w0 === maskWords[cell * 4 + 2] && w0 === maskWords[cell * 4 + 3];
          let w = 1, h = 1, edges = maskEdges[cell];
          if (uniform) {
            const same = c => maskTile[c] === tile && !used[c] && !maskSolo[c] && maskWords[c * 4] === w0 && maskWords[c * 4 + 1] === w0 && maskWords[c * 4 + 2] === w0 && maskWords[c * 4 + 3] === w0;
            // a merged quad has one soft-edge flag per outer side, so cells join only where the flags of the sides they share agree
            const sideV = edges & (EDGE_V_MINUS | EDGE_V_PLUS);
            while (u + w < CS && same(cell + w) && (maskEdges[cell + w] & (EDGE_V_MINUS | EDGE_V_PLUS)) === sideV && !(maskEdges[cell + w - 1] & EDGE_U_PLUS) && !(maskEdges[cell + w] & EDGE_U_MINUS)) w++;
            const lastCell = cell + w - 1;
            outer: while (v + h < CS) {
              const row = cell + h * CS;
              for (let k = 0; k < w; k++) {
                const c = row + k, e = maskEdges[c];
                if (!same(c) || (e & EDGE_V_MINUS) || (maskEdges[c - CS] & EDGE_V_PLUS) || (maskEdges[row] & EDGE_V_PLUS) !== (e & EDGE_V_PLUS)) break outer;
                if (k > 0 && ((e & EDGE_U_MINUS) || (maskEdges[c - 1] & EDGE_U_PLUS))) break outer;
              }
              if ((maskEdges[row] & EDGE_U_MINUS) !== (edges & EDGE_U_MINUS) || (maskEdges[row + w - 1] & EDGE_U_PLUS) !== (maskEdges[lastCell] & EDGE_U_PLUS)) break outer;
              h++;
            }
            edges = (edges & (EDGE_U_MINUS | EDGE_V_MINUS)) | (maskEdges[lastCell] & EDGE_U_PLUS) | (maskEdges[cell + (h - 1) * CS] & EDGE_V_PLUS);
          }
          for (let dv = 0; dv < h; dv++) for (let du = 0; du < w; du++) used[cell + dv * CS + du] = 1;
          const builder = tile & 0x4000 ? bb : ob;
          const layer = tile & 0x3fff;
          // x and z are column-local, y is absolute: add the section's height to whichever axis is y
          const yOffset = sy * CS, uO = uAx === 1 ? yOffset : 0, vO = vAx === 1 ? yOffset : 0;
          emitQuad(builder, axis, positive, slice + (positive ? 1 : 0) + (axis === 1 ? yOffset : 0), u + uO, u + w + uO, v + vO, v + h + vO, layer,
            [maskWords[cell * 4], maskWords[cell * 4 + 1], maskWords[cell * 4 + 2], maskWords[cell * 4 + 3]], SHADE[face], builder === ob ? edges : 0);
        }
      }
    }
    // models and liquids
    shapeBatch = MESH_OPTIONS.mergeShapes ? {builder: ob, quads: []} : null;
    for (let ly = 0; ly < CS; ly++) for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const i = origin + ly * RSY + lz * RW + lx;
      const id = at(i);
      if (id === 0) continue;
      const kind = MESH_KIND[id];
      if (kind === 0) continue;
      any = true;
      const builder = ALPHA[id] === 2 ? bb : ob;
      if (kind === 1) emitLiquid(builder, region, sky, blk, i, id, lx, sy * CS + ly, lz, waterAt);
      else {
        emitModel(builder, region, sky, blk, i, id, lx, sy * CS + ly, lz);
        if (blocks[id].liquid === "water") emitLiquid(bb, region, sky, blk, i, id, lx, sy * CS + ly, lz, waterAt, !blocks[id].wet); // a waterlogged block fills its cell with water (walls and bottom where the cell meets air or a dry block, and the surface); a water plant (kelp, seaweed, coral fan: `liquid` water, not a liquid shape) shows only the surface when it is the top water cell
      }
    }
    if (shapeBatch) flushShapeBatch();
    if (any) sections.push({sy, op: ob.finish(), bl: bb.finish()});
  }
  return sections;
}

/**
 * Pure function. Light word of a model or liquid cell: the cell's own light, brightened by a neighbour in front of the face (sky and each
 * block light channel on its own).
 */
function modelWord(sky, blk, i, front) {
  if (front === undefined) return cellWord(sky[i], blk[i]);
  const v = blk[i], f = blk[front] ?? 0;
  return cellWord(Math.max(sky[i], sky[front] ?? 15), Math.max(v & 0xf00, f & 0xf00) | Math.max(v & 0x0f0, f & 0x0f0) | Math.max(v & 0x00f, f & 0x00f));
}

/**
 * Query. Whether the block `nid` next to a face (on the cell border, normal axis `axis`) hides it: a plain opaque box model (furniture) with a box that covers the whole face from the other side.
 * @param {number} nid - block id of the neighbour @param {number} axis @param {boolean} positive - the face looks to +axis @param {number[]} lo @param {number[]} hi - the face's box in this cell, 16ths
 * @returns {boolean}
 */
function boxNeighbourCovers(nid, axis, positive, lo, hi) {
  const nd = blocks[nid];
  if (nid === 0 || nd.shape !== "box" || nd.dyn || nd.part || ALPHA[nid] !== 0 || !nd.boxes) return false;
  const flatLo = lo.slice(), flatHi = hi.slice();
  flatLo[axis] = flatHi[axis] = positive ? hi[axis] : lo[axis];
  return coversQuad(nd.boxes, axis, positive, flatLo, flatHi);
}

/** Command. Emits the box faces of a model; boxes are in 16ths of a block. */
function emitBoxes(builder, region, sky, blk, i, id, lx, y, lz, boxes) {
  const FACE_STEPS = [1, -1, RSY, -RSY, RW, -RW];
  const lifts = liftsOf(boxes, id, f => FACE_TILE[id * 6 + f]); // faces of one model that share a plane stand a hair apart (zfight/lift16.js)
  for (const [bi, [x0, y0, z0, x1, y1, z1, layers]] of boxes.entries()) { // layers (furniture): the tile layer of each face of this box, else the block's own
    const lo = [x0, y0, z0], hi = [x1, y1, z1];
    for (let face = 0; face < 6; face++) {
      const axis = face >> 1, positive = (face & 1) === 0;
      const onEdge = positive ? hi[axis] === 16 : lo[axis] === 0;
      const ni = i + FACE_STEPS[face];
      if (onEdge) { const nid = region[ni] | 0; if (nid !== 0 && (OPAQUE[nid] || (nid === id && blocks[id].shape === "cube") || (blocks[id].join && blocks[nid].join === blocks[id].join))) continue; } // `join`: translucent pieces of one group (crystal spires, biomes2/xtalmodels.js) draw no wall where the next piece continues them
      if (MESH_OPTIONS.cullBuried && ALPHA[id] === 0 && (buriedFace(boxes, bi, axis, positive) || (onEdge && boxNeighbourCovers(region[ni] | 0, axis, positive, lo, hi)))) continue; // nothing can see a face another box of the model, or the next block's box model, covers
      const uAx = (axis + 1) % 3, vAx = (axis + 2) % 3;
      const origin = [lx, y, lz];
      const d = origin[axis] + ((positive ? hi[axis] : lo[axis]) + (lifts ? (positive ? 1 : -1) * lifts[bi][face] : 0)) / 16;
      const word = modelWord(sky, blk, i, onEdge ? ni : undefined);
      const w = [word, word, word, word];
      const layer = layers ? layers[face] : FACE_TILE[id * 6 + face], u0 = origin[uAx] + lo[uAx] / 16, u1 = origin[uAx] + hi[uAx] / 16, v0 = origin[vAx] + lo[vAx] / 16, v1 = origin[vAx] + hi[vAx] / 16;
      emitModelQuad(builder, axis, positive, d, u0, u1, v0, v1, layer, w, SHADE[face], 0);
    }
  }
}

/** Width in 16ths of one tile (a face this wide shows the whole tile), and how far the tile slice moves from one side of a tapered piece to the next (share of the tile). */
const TAPER_TILE_SPAN = 16, TAPER_FACE_PHASE = 0.37;

/** Command. Emits a non-cube block (plants, torches, doors, ladders, tapered stone; and the shaped blocks of shapes/). */
function emitModel(builder, region, sky, blk, i, id, lx, y, lz) {
  const d = blocks[id];
  if (d.part && !d.meshed) return; // light parts are drawn as entities (light/views.js), so turning one never remeshes the chunk; `meshed` ones (the signal lamp block, signals/) are drawn here
  if (d.shaped) { // stairs, slabs, fences, walls, panes, carpets...: boxes from the neighbours, with ambient occlusion and soft edges (shapes/)
    emitShape(SHAPE_ENV, builder, region, sky, blk, i, id, lx, y, lz, shapeBoxes(d, (dx, dy, dz) => region[i + dx + dy * RSY + dz * RW] | 0).visual);
    return;
  }
  if (d.ramp) { emitRamp(builder, region, sky, blk, i, id, lx, y, lz); return; }
  const word = modelWord(sky, blk, i);
  switch (d.shape) {
    case "carpet": { // leaf litter, moss, petals, lily pad: one flat quad (nature blocks)
      if (d.spin) { // a lily pad: turned, nudged and sized by its world cell (lilypads.js)
        const {pts, uvs} = padQuad(lx + 0.5, y + (d.carpetY ?? 0), lz + 0.5, padPose(colX + lx, colZ + lz));
        emitRaw(builder, pts, uvs, FACE_TILE[id * 6], word, 1, false);
        return;
      }
      emitQuad(builder, 1, true, y + (d.carpetY ?? d.boxes[0][4] / 16), lz, lz + 1, lx, lx + 1, FACE_TILE[id * 6], [word, word, word, word], 1);
      return;
    }
    case "layer": emitSnowLayer(builder, region, i, id, word, lx, y, lz); return;
    case "rail": { // rails/: one quad, flat or a ramp, the tile turned by quarter turns
      const {pts, uvs} = railQuad(d.railRot, d.railHi);
      emitRaw(builder, pts.map(p => [lx + p[0], y + p[1], lz + p[2]]), uvs, FACE_TILE[id * 6], word, 1, true);
      return;
    }
    case "cross": {
      const layer = FACE_TILE[id * 6], lo = 0.08, hi = 0.92;
      const t0 = 0, t1 = 1;
      emitRaw(builder, [[lx + lo, y, lz + lo], [lx + hi, y, lz + hi], [lx + hi, y + 1, lz + hi], [lx + lo, y + 1, lz + lo]], [[0, t1], [1, t1], [1, t0], [0, t0]], layer, word, 1, true);
      emitRaw(builder, [[lx + lo, y, lz + hi], [lx + hi, y, lz + lo], [lx + hi, y + 1, lz + lo], [lx + lo, y + 1, lz + hi]], [[0, t1], [1, t1], [1, t0], [0, t0]], layer, word, 1, true);
      return;
    }
    case "taper_down": case "taper_up": {
      const [wTop, wBot] = d.shape === "taper_down" ? d.taper : [d.taper[1], d.taper[0]];
      const layer = FACE_TILE[id * 6];
      const hw = [wTop / 32, wBot / 32];
      const c = [lx + 0.5, lz + 0.5];
      const ring = (yy, h) => [[c[0] - h, yy, c[1] - h], [c[0] + h, yy, c[1] - h], [c[0] + h, yy, c[1] + h], [c[0] - h, yy, c[1] + h]];
      const top = ring(y + 1, hw[0]), bot = ring(y, hw[1]);
      // texels stay one 16th of a block: a face of width w shows the middle w/16 of the tile (a different part of it on each of the four sides),
      // so a thin tip shows a thin slice instead of the whole tile squeezed; pieces of a stack that meet at one width show the same slice
      const half = w => w / TAPER_TILE_SPAN / 2;
      // a tip tile is painted pointing down (its wet drop and darkening are on its lowest rows), so a rising piece shows it upside down: the drop sits on the point
      const vBot = d.shape === "taper_up" && d.tipTile ? 0 : 1, vTop = 1 - vBot;
      for (let k = 0; k < 4; k++) {
        const k2 = (k + 1) % 4, mid = TAPER_FACE_PHASE * k + 0.5;
        emitRaw(builder, [bot[k], bot[k2], top[k2], top[k]], [[mid - half(wBot), vBot], [mid + half(wBot), vBot], [mid + half(wTop), vTop], [mid - half(wTop), vTop]], layer, word, 0.85, true);
      }
      // end cap: not where a piece of the same formation continues it (inside a stack the cap would show through translucent ice), and not a point
      const capW = d.shape === "taper_up" ? wTop : wBot, capCell = region[i + (d.shape === "taper_up" ? RSY : -RSY)] | 0;
      if (capW <= 0 || (d.formation && blocks[capCell]?.formation === d.formation)) return;
      if (d.shape === "taper_up") emitRaw(builder, [top[0], top[3], top[2], top[1]], [[0, 0], [0, 1], [1, 1], [1, 0]], layer, word, 1, false);
      else emitRaw(builder, [bot[0], bot[1], bot[2], bot[3]], [[0, 0], [1, 0], [1, 1], [0, 1]], layer, word, 0.5, false);
      return;
    }
    case "ladder": {
      const turns = (2 - d.facing + 4) % 4;
      emitBoxes(builder, region, sky, blk, i, id, lx, y, lz, d.boxes.map(b => rotateBox(b, turns)));
      return;
    }
    case "torch_wall": {
      const turns = (2 - d.facing + 4) % 4;
      emitBoxes(builder, region, sky, blk, i, id, lx, y, lz, [rotateBox(TORCH_WALL_BOX, turns)]);
      return;
    }
    default:
      emitBoxes(builder, region, sky, blk, i, id, lx, y, lz, d.boxes);
  }
}

/**
 * Command. Emits a sloped rail of Amateria (worlds/amateria/ramp.js): a bed with a lip on each side whose top rises along the block. A post
 * holds the bed up to a solid block under it (a stilt), and an end is left out where the next rail block continues it.
 */
function emitRamp(builder, region, sky, blk, i, id, lx, y, lz) {
  const d = blocks[id], {axis, a, b} = d.ramp, step = axis === "x" ? 1 : RW, isRail = at => !!blocks[region[at] | 0]?.amtRail;
  const word = modelWord(sky, blk, i), words = [word, word, word, word], origin = [lx, y, lz];
  const continues = dir => isRail(i + dir * step) || isRail(i + dir * step + RSY) || isRail(i + dir * step - RSY);
  const post = OPAQUE[region[i - RSY] | 0] === 1;
  for (const f of rampFaces({axis, a, b, post, endLo: continues(-1), endHi: continues(1)})) {
    const uAx = (f.axis + 1) % 3, vAx = (f.axis + 2) % 3, layer = FACE_TILE[id * 6 + (f.tile === "top" ? 2 : 0)];
    const ys = f.ys && f.ys.map(h => y + h);
    emitQuad(builder, f.axis, f.positive, origin[f.axis] + f.d, origin[uAx] + f.u0, origin[uAx] + f.u1, origin[vAx] + f.v0, origin[vAx] + f.v1, layer, words, SHADE[f.axis * 2 + (f.positive ? 0 : 1)], 0, ys, f.turn);
  }
}

/**
 * Command. Emits a snow layer (nature): its top, and a side only where the neighbour is lower, so a flat snow field costs one quad per cell
 * and a drift shows exactly the steps between its layers.
 */
function emitSnowLayer(builder, region, i, id, word, lx, y, lz) {
  const h = blocks[id].snowLevel / 8, layer = FACE_TILE[id * 6], w = [word, word, word, word];
  if (!OPAQUE[region[i + RSY] | 0]) emitQuad(builder, 1, true, y + h, lz, lz + 1, lx, lx + 1, layer, w, 1);
  for (const [axis, positive, step] of [[0, true, 1], [0, false, -1], [2, true, RW], [2, false, -RW]]) {
    const nid = region[i + step] | 0, hn = OPAQUE[nid] ? 1 : (blocks[nid].snowLevel ?? 0) / 8;
    if (hn >= h) continue;
    if (axis === 0) emitQuad(builder, 0, positive, lx + (positive ? 1 : 0), y + hn, y + h, lz, lz + 1, layer, w, SHADE[positive ? 0 : 1]);
    else emitQuad(builder, 2, positive, lz + (positive ? 1 : 0), lx, lx + 1, y + hn, y + h, layer, w, SHADE[positive ? 4 : 5]);
  }
}

/**
 * Pure function (reads the region). Height 0..1 of a liquid surface at one corner of a cell (waterline.js `cornerHeightBy`: the same
 * surface the camera tests against).
 *
 * @param {Uint16Array} region
 * @param {number} i - region index of the cell
 * @param {number} k - corner: bit 1 = +x side, bit 0 = +z side
 * @param {string} kind - "water" or "lava"
 * @returns {number} height in blocks above the cell floor
 * @example cornerHeight(region, i, 0, "water") // 0.9 inside a pool, about 0.79 beside a level-7 neighbour, 1 under a fall
 */
export function cornerHeight(region, i, k, kind) {
  return cornerHeightBy((dx, dy, dz) => region[i + dx + dz * RW + dy * RSY], k, kind);
}

/**
 * Query (memoised per column). What the area around a column-local cell says about its water, asked once per AREA_STEP x AREA_STEP blocks.
 * @param {number} lx @param {number} lz - cell inside the centre column (0..15)
 * @returns {object|null} the area (waters/kinds.js waterAreaAt), null when the job has no area function
 */
function areaOf(lx, lz) {
  if (!areaLookAt) return null;
  const i = Math.floor(lz / AREA_STEP) * AREA_GRID + Math.floor(lx / AREA_STEP);
  if (areaMemo[i] === undefined) areaMemo[i] = areaLookAt(colX + (i % AREA_GRID) * AREA_STEP + AREA_STEP / 2, colZ + Math.floor(i / AREA_GRID) * AREA_STEP + AREA_STEP / 2);
  return areaMemo[i];
}

/**
 * Query. How many cells of water lie under (and at) a region cell, counted down through the same liquid: the depth of the water there in blocks, at most MAX_DEPTH
 * (the vertex byte cannot tell more apart, waters/seas.js). 0 where the cell is not water.
 * @param {Uint16Array} region @param {number} i - region index of the cell
 * @returns {number}
 */
function columnDepth(region, i) {
  let n = 0;
  while (n < MAX_DEPTH && i - n * RSY >= 0 && blocks[region[i - n * RSY] | 0].liquid === "water") n++;
  return n;
}

/** Command. Emits a liquid cell: a sloped top (corner heights from `cornerHeight`), and trapezoid sides and a bottom where it meets air. `topOnly`: just the surface (the water a water plant stands in). A waterlogged block gets the whole cell (walls and bottom only where the cell meets air or a dry block, as for any water cell). */
function emitLiquid(builder, region, sky, blk, i, id, lx, y, lz, waterAt, topOnly = false) {
  const d = blocks[id];
  const aboveId = region[i + RSY] | 0;
  const same = nid => nid !== 0 && blocks[nid].liquid === d.liquid;
  const layer = topOnly || d.wet ? FACE_TILE[ID.water_8 * 6] : FACE_TILE[id * 6]; // the water inside a waterlogged block is water, not the block's own tile
  const lava = d.liquid === "lava";
  const wordAt = front => lava ? cellWord(0, LIGHT_RGB[id]) : modelWord(sky, blk, i, front);
  // corner heights of the surface (bit 1: +x, bit 0: +z); a cell with liquid above is full height at every corner
  const H = [0, 1, 2, 3].map(k => cornerHeight(region, i, k, d.liquid));
  const top = H.map(h => y + h);
  // body data in the `ed` attribute: [water kind and depth (waters/seas.js seaCode), shore distance at the corner in quarter blocks, flow x, flow z]
  const kindId = lava ? KIND_LAVA : KIND_WATER;
  const rx = i % RW, rz = Math.floor(i / RW) % RW, ry = Math.floor(i / RSY), field = waterAt(ry), cell = rz * RW + rx, layerBase = ry * RSY;
  // which kind of water this is (waters/kinds.js): from the area, the height, the body's size, the flow and whether the sky is open over it
  const kind = lava ? 0 : pickWaterKind(areaOf(lx, lz), {y, measure: field.sea[cell] / 254, speed: Math.hypot(field.flowX[cell], field.flowZ[cell]) * LEVEL_SLOPE, covered: sky[i + RSY] < COVERED_SKY});
  const codeAt = depth => lava ? NO_EDGE : seaCode(kind, depth);
  const cellCode = codeAt(lava ? 0 : columnDepth(region, i));
  const bodyOnly = Array(4).fill([cellCode, NO_EDGE, NO_EDGE, NO_EDGE]);
  const enc = v => Math.round(FLOW_ZERO + FLOW_RANGE * Math.max(-1, Math.min(1, v)));
  /** The cells (column-local region x, z inside the region) that meet at corner k of this cell. */
  const cornerCells = k => { const cx = rx + (k & 2 ? 1 : 0), cz = rz + (k & 1 ? 1 : 0); return [[cx - 1, cz - 1], [cx, cz - 1], [cx - 1, cz], [cx, cz]].filter(([qx, qz]) => qx >= 0 && qx < RW && qz >= 0 && qz < RW).map(([qx, qz]) => qz * RW + qx); };
  // water flow is stored as speed (see FULL_SPEED_DROP); lava keeps its level steps, which drive the crawl of its tile
  const flowScale = lava ? 1 : LEVEL_SLOPE;
  const topData = k => {
    // shore distance and flow at a corner: the mean over the cells that meet there, so the flow turns smoothly across a cell
    let dist = 0, count = 0, fx = 0, fz = 0, wet = 0;
    for (const q of cornerCells(k)) {
      dist += field.dist[q]; count++;
      if (field.kind[q] === kindId) { fx += field.flowX[q]; fz += field.flowZ[q]; wet++; }
    }
    fx /= wet || 1; fz /= wet || 1;
    const flowing = Math.hypot(fx, fz) >= FLOW_MIN;
    // the depth at the corner: the mean of the water under the cells that meet there (0 for land, so the water thins to nothing at the shore)
    const depth = lava ? 0 : cornerCells(k).reduce((sum, q) => sum + columnDepth(region, layerBase + q), 0) / count;
    return [codeAt(depth), lava ? NO_EDGE : Math.min(254, Math.round(dist / count * SHORE_QUARTERS)), enc(flowing ? fx * flowScale : 0), enc(flowing ? fz * flowScale : 0)];
  };
  if (!same(aboveId) && !OPAQUE[aboveId]) {
    // water tops carry their white water (churn) in the occlusion bits: 0..CHURN_STEPS, the mean over the water cells at each corner
    const churn = k => {
      if (lava) return 0;
      const wet = cornerCells(k).filter(q => field.kind[q] === KIND_WATER);
      return Math.round(wet.reduce((sum, q) => sum + field.churn[q], 0) / (wet.length || 1) * CHURN_STEPS);
    };
    emitQuad(builder, 1, true, y, lz, lz + 1, lx, lx + 1, layer, [0, 1, 2, 3].map(k => wordAt(i + RSY) | churn(k)), 1, [0, 1, 2, 3].map(topData), top);
  }
  if (topOnly) return;
  const belowId = region[i - RSY] | 0;
  if (!same(belowId) && !OPAQUE[belowId] && y > floor) emitQuad(builder, 1, false, y, lz, lz + 1, lx, lx + 1, layer, Array(4).fill(wordAt(i - RSY)), 0.5, bodyOnly);
  // falling water (effects/): its faces carry [kind and depth, fall length, falling cells above, none] so the shader can draw rushing water and white water
  let sideData = bodyOnly;
  if (!lava && d.level === FALLING_LEVEL && same(aboveId)) {
    const [above, below] = fallExtent(region, i);
    sideData = Array(4).fill([cellCode, Math.min(254, above + below + 1), Math.min(254, above), NO_EDGE]);
  }
  // side faces, cut to the surface: [axis, facing +axis, region step, the two corners of the surface on that side, ordered along the quad's u axis]
  const sides = [[0, true, 1, [2, 3]], [0, false, -1, [0, 1]], [2, true, RW, [1, 3]], [2, false, -RW, [0, 2]]];
  for (const [axis, positive, step, [ca, cb]] of sides) {
    const nid = region[i + step] | 0;
    if (same(nid) || OPAQUE[nid]) continue;
    const word = Array(4).fill(wordAt(i + step));
    const high = Math.max(top[ca], top[cb]);
    // u along y for axis 0 (corners: bottom z0, top z0, bottom z1, top z1) and along x for axis 2 (bottom x0, bottom x1, top x0, top x1)
    if (axis === 0) emitQuad(builder, 0, positive, lx + (positive ? 1 : 0), y, high, lz, lz + 1, layer, word, SHADE[positive ? 0 : 1], sideData, [y, top[ca], y, top[cb]]);
    else emitQuad(builder, 2, positive, lz + (positive ? 1 : 0), lx, lx + 1, y, high, layer, word, SHADE[positive ? 4 : 5], sideData, [y, y, top[ca], top[cb]]);
  }
}

/**
 * Pure function. Packs sky and block light of the centre column into 16 bits per cell: sky << 12 | r << 8 | g << 4 | b.
 *
 * @param {Uint8Array} sky - levels 0..15
 * @param {Uint16Array} blk - packed r << 8 | g << 4 | b
 * @param {number} y0 - world y of the region's first layer
 * @param {number} syLo @param {number} syHi - the sections to pack (inclusive)
 * @returns {Uint16Array} CS * CS * CS cells per section from syLo up, index ((y - syLo * CS) * CS + z) * CS + x
 * @example packCentreLight(new Uint8Array(48 * 48 * 48).fill(15), new Uint16Array(48 * 48 * 48).fill(0xf80), 0, 1, 1)[0] // 65408 (0xff80)
 */
export function packCentreLight(sky, blk, y0, syLo, syHi) {
  const out = new Uint16Array(CS * CS * CS * (syHi - syLo + 1)), yLo = syLo * CS;
  for (let y = yLo; y < (syHi + 1) * CS; y++) for (let z = 0; z < CS; z++) {
    const row = ((y - y0) * RW + CS + z) * RW + CS, o = ((y - yLo) * CS + z) * CS;
    for (let x = 0; x < CS; x++) out[o + x] = (sky[row + x] << 12) | blk[row + x];
  }
  return out;
}

/** Pure function. Region index of a centre-column cell. @example regionIndex(0, 0, 0) // (0 * RW + 16) * RW + 16 */
export const regionIndex = (x, y, z) => (y * RW + CS + z) * RW + CS + x;
