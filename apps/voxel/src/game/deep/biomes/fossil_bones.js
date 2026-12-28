/**
 * The giant skeletons of the Fossil Gallery's dig pit (fossil_site.js): three whole animals built from bone, each big enough to walk through. A model is a set of voxels in a local frame:
 * `u` along the spine (the head is at negative u), `y` up from the floor of the pit (y 0 is the first air cell over it), `v` across (a lying animal's spine bends in v).
 * Pure functions of nothing: a species is the same everywhere, so every slab of the generator that meets it draws the same bones (decorate.js slab independence).
 *
 *  - rex: a two-legged hunter standing in the pit. Its ribcage hangs under the spine, legs like pillars, the skull open-jawed at the end of a short neck. 62 blocks long.
 *  - longneck: a four-legged giant with a neck rising 34 blocks and a tail that trails along the floor. 90 blocks long.
 *  - leviathan: a sea reptile lying on its belly, its spine bent in an S, a vault of ribs over it you walk through lengthwise, flippers and a jaw as long as a house. 78 blocks long.
 *
 * Voxel kinds: BONE (a bone block), EYE (the amber that glows in a socket), CARVE (air: a socket or a gap cut out of what was built before).
 */

/** Voxel kinds of a model. */
export const BONE = 1, EYE = 2, CARVE = 0;
/** The pack of a column key: `u` and `v` are offset by this and stored in 10 bits each, so a model reaches at most 512 blocks each way. */
const PACK_OFFSET = 512, PACK_BITS = 10;

/**
 * Pure function. The key of a (u, v) column of a model. @example packUV(0, 0) === packUV(0, 0) // true @example packUV(1, 0) !== packUV(0, 1) // true
 */
export const packUV = (u, v) => ((u + PACK_OFFSET) << PACK_BITS) | (v + PACK_OFFSET);

/** A model under construction: voxels by (u, y, v), a later one replacing an earlier one. */
export const builder = () => {
  const cells = new Map(), key = (u, y, v) => `${u},${y},${v}`;
  return {
    cells,
    set(u, y, v, kind) { if (y >= 0) cells.set(key(u, y, v), [u, y, v, kind]); },
    /** Command. An ellipsoid of radii (ru, ry, rv) round (cu, cy, cv). */
    ball(cu, cy, cv, ru, ry, rv, kind) {
      for (let u = Math.ceil(cu - ru); u <= Math.floor(cu + ru); u++) for (let y = Math.ceil(cy - ry); y <= Math.floor(cy + ry); y++) for (let v = Math.ceil(cv - rv); v <= Math.floor(cv + rv); v++)
        if (((u - cu) / ru) ** 2 + ((y - cy) / ry) ** 2 + ((v - cv) / rv) ** 2 <= 1) this.set(u, y, v, kind);
    },
    /** Command. A rounded bar from point a to point b ([u, y, v]), its radius going from r0 to r1. */
    tube(a, b, r0, r1, kind) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), steps = Math.max(1, Math.ceil(len * 2));
      for (let i = 0; i <= steps; i++) { const t = i / steps, r = r0 + (r1 - r0) * t; this.ball(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, r, r, r, kind); }
    },
    /** Command. A bar along a polyline of [u, y, v] points, with a radius at each. */
    path(points, radii, kind) { for (let i = 0; i < points.length - 1; i++) this.tube(points[i], points[i + 1], radii[i], radii[i + 1], kind); },
  };
};

/**
 * Pure function. The points of a rib's arch in the (v, y) plane at one spine position: from the spine at (0, top) it goes out and curves down to (reach, top - drop), as a quarter ellipse
 * (horizontal at the spine, vertical at its end).
 *
 * @param {number} reach - blocks sideways @param {number} drop - blocks down @param {number} [n] - points
 * @returns {number[][]} [[v, dy], ...] with v from 0 to reach and dy from 0 to -drop
 * @example ribCurve(4, 6, 3).map(([v, dy]) => [+v.toFixed(2), +dy.toFixed(2)]) // [[0, 0], [2, -0.8], [3.46, -3], [4, -6]]
 */
export const ribCurve = (reach, drop, n = 10) => Array.from({length: n + 1}, (_, i) => { const a = i / n * Math.PI / 2; return [reach * Math.sin(a), -drop * (1 - Math.cos(a))]; });

/**
 * Pure function. How big a rib is at position k of n along the ribcage: 0 at both ends, 1 in the middle. @example ribSize(0, 9) // 0.3 (the first is small, not zero) @example ribSize(4, 9) // 1
 */
export const ribSize = (k, n) => Math.max(0.3, Math.sin(Math.PI * (k + 0.5) / n) ** 0.7);

/**
 * Command. A rib pair over the spine (hanging down on both sides of it) at spine position `u`; a rib may be snapped short (`keep`, share of its length that stands).
 *
 * @param {object} b - a builder @param {number} u @param {number} v0 - the spine's v here @param {number} top - y of the spine
 * @param {number} reach @param {number} drop @param {number} [keep] @param {number} [radius]
 */
export function ribPair(b, u, v0, top, reach, drop, keep = 1, radius = 0.55) {
  const pts = ribCurve(reach, drop, 14), n = Math.max(2, Math.round(pts.length * keep));
  for (const side of [-1, 1]) b.path(pts.slice(0, n).map(([v, dy]) => [u, top + dy, v0 + side * v]), pts.slice(0, n).map(() => radius), BONE);
}

/**
 * Command. A skull facing -u with its jaws open: cranium, snout, two jaw bones hanging open, teeth, and eye sockets with amber in them.
 *
 * @param {object} b - a builder @param {number} u - the back of the skull @param {number} y - the height of its middle @param {number} v @param {number} size - 1 is a rex's skull (11 long)
 * @param {number} teeth - teeth per row
 */
export function skull(b, u, y, v, size, teeth) {
  const s = size;
  b.ball(u - 1.5 * s, y, v, 4.4 * s, 3.1 * s, 2.7 * s, BONE); // the cranium
  b.ball(u - 6.4 * s, y - 0.6 * s, v, 4.2 * s, 1.9 * s, 1.8 * s, BONE); // the snout
  for (const side of [-1, 1]) b.path([[u - 1 * s, y - 2.2 * s, v + side * 2.1 * s], [u - 6.5 * s, y - 4.2 * s, v + side * 1.6 * s], [u - 11 * s, y - 4.8 * s, v + side * 1.0 * s]], [0.8, 0.7, 0.6], BONE); // the open lower jaw
  b.tube([u - 11 * s, y - 4.8 * s, v - 1.0 * s], [u - 11 * s, y - 4.8 * s, v + 1.0 * s], 0.6, 0.6, BONE);
  for (let i = 0; i < teeth; i++) {
    const tu = u - 3 * s - i * (8 * s / teeth);
    for (const side of [-1, 1]) {
      b.tube([tu, y - 1.6 * s, v + side * 1.4 * s], [tu, y - 3.2 * s, v + side * 1.4 * s], 0.5, 0.2, BONE); // upper teeth point down
      b.tube([tu - 0.5, y - 4.4 * s, v + side * 1.2 * s], [tu - 0.5, y - 2.8 * s, v + side * 1.2 * s], 0.45, 0.2, BONE); // lower teeth point up
    }
  }
  for (const side of [-1, 1]) { b.ball(u - 1.2 * s, y + 0.9 * s, v + side * 2.2 * s, 1.3, 1.3, 1.3, CARVE); b.ball(u - 1.2 * s, y + 0.9 * s, v + side * 2.0 * s, 0.8, 0.8, 0.8, EYE); }
}

/**
 * Command. The torso spine's neural spikes: a short spike up from the spine at every `step` along u. @param {object} b @param {number} u0 @param {number} u1 @param {number} y - the spine's top @param {number} step
 */
function spikes(b, u0, u1, y, step) { for (let u = u0, k = 0; u <= u1; u += step, k++) b.tube([u, y + 0.5, 0], [u, y + 2 + (k % 2), 0], 0.5, 0.35, BONE); }

/**
 * Command. A leg of a standing animal: hip to knee to ankle to a foot with three toes.
 *
 * @param {object} b @param {number[]} hip @param {number[]} knee @param {number[]} ankle @param {number} toe - u of the toe tips @param {number} thick - radius at the hip
 */
function leg(b, hip, knee, ankle, toe, thick) {
  b.path([hip, knee, ankle], [thick, thick * 0.8, thick * 0.55], BONE);
  for (const dv of [-1.4, 0, 1.4]) b.tube([ankle[0], 1.4, ankle[2]], [toe, 0.8, ankle[2] + dv], 0.6, 0.45, BONE);
  b.ball(ankle[0], 0.5, ankle[2], 2, 0.9, 1.6, BONE);
}

/** Command. The rex: see the file header. @returns {object} a builder holding it */
function buildRex() {
  const b = builder(), SPINE = 16.5;
  b.ball(4, SPINE - 1, 0, 3.4, 3, 2.6, BONE); // the pelvis
  b.path([[5, SPINE, 0], [13, SPINE, 0], [21, SPINE - 1, 0], [29, SPINE - 3, 0], [37, SPINE - 5.5, 0], [43, SPINE - 7.5, 0]], [2.3, 1.9, 1.4, 1, 0.6, 0.4], BONE); // the tail
  for (let u = 8; u <= 38; u += 3) b.tube([u, SPINE - 2 - (u - 8) * 0.07, 0], [u, SPINE - 4 - (u - 8) * 0.07, 0], 0.4, 0.3, BONE); // chevrons under the tail
  b.path([[4, SPINE, 0], [-14, SPINE + 0.5, 0]], [1.1, 1.1], BONE);
  spikes(b, -12, 3, SPINE + 1, 2);
  b.path([[-14, SPINE + 0.5, 0], [-18, SPINE + 2.5, 0], [-22.5, SPINE + 5.5, 0]], [1.4, 1.2, 1], BONE); // the neck
  for (let k = 0; k < 9; k++) ribPair(b, -14 + k * 1.6, 0, SPINE - 0.5, 1.6 + 4.2 * ribSize(k, 9), 2 + 7.5 * ribSize(k, 9), k === 6 ? 0.55 : 1);
  for (const s of [-1, 1]) {
    leg(b, [3, SPINE - 1.5, s * 3.4], [-1.5, 10, s * 3.8], [3.5, 3.6, s * 3.6], -3.5, 2);
    b.path([[-13.5, SPINE - 3.5, s * 2.8], [-16.5, SPINE - 6, s * 3.3]], [0.6, 0.45], BONE); // the small arm
  }
  skull(b, -23.5, SPINE + 7, 0, 1, 6);
  return b;
}

/** Command. The longneck: see the file header. */
function buildLongneck() {
  const b = builder(), SPINE = 17;
  b.path([[-10, SPINE, 0], [11, SPINE, 0]], [1.3, 1.3], BONE);
  b.ball(9, SPINE - 1, 0, 3.6, 3, 3, BONE); b.ball(-9, SPINE - 1, 0, 3.4, 3, 3.2, BONE); // the hips and the shoulders
  spikes(b, -9, 10, SPINE + 1, 2);
  b.path([[11, SPINE, 0], [20, SPINE - 1, 0], [30, SPINE - 4.5, 0], [41, SPINE - 11, 0], [52, SPINE - 15, 0], [60, SPINE - 16, 0]], [2.2, 1.7, 1.2, 0.9, 0.6, 0.4], BONE); // the tail trails to the floor
  b.path([[-10, SPINE + 0.5, 0], [-16, SPINE + 3.5, 0], [-21, SPINE + 8, 0], [-24, SPINE + 12, 0], [-26.5, SPINE + 15.5, 0], [-28.5, SPINE + 17.5, 0]], [2.3, 1.9, 1.5, 1.2, 0.9, 0.7], BONE); // the neck
  for (let k = 0; k < 12; k++) ribPair(b, -9 + k * 1.6, 0, SPINE - 0.5, 2 + 5.5 * ribSize(k, 12), 2 + 10 * ribSize(k, 12), k === 3 || k === 9 ? 0.6 : 1);
  for (const [u, s] of [[-8, -1], [-8, 1], [9, -1], [9, 1]]) {
    b.path([[u, SPINE - 2, s * 4.6], [u, 8, s * 5], [u, 1.5, s * 5.2]], [1.9, 1.7, 1.5], BONE);
    b.ball(u, 0.5, s * 5.2, 2.4, 1, 2.4, BONE);
  }
  skull(b, -28, SPINE + 18, 0, 0.55, 4);
  return b;
}

/** Command. The leviathan: see the file header. */
function buildLeviathan() {
  const b = builder(), bend = u => 4 * Math.sin(u / 9), SPINE = 2;
  for (let u = -27; u <= 34; u++) { const r = Math.max(0.6, 1.5 - Math.max(0, u - 12) * 0.03); b.ball(u, SPINE, bend(u), r, r * 0.9, r, BONE); } // a bead of vertebra at every block
  for (let u = -22; u <= 26; u += 2) {
    const k = (u + 22) / 2, n = 25, f = ribSize(k, n), v0 = bend(u), reach = 1.8 + 5.7 * f, height = 3 + 7 * f, snapped = (k * 7) % 11 === 3;
    const arch = Array.from({length: 13}, (_, i) => { const a = i / 12 * Math.PI; return [Math.cos(a) * reach, SPINE + 0.5 + Math.sin(a) * height]; }); // a full arch over the spine
    const keep = snapped ? 8 : arch.length;
    b.path(arch.slice(0, keep).map(([dv, y]) => [u, y, v0 + dv]), arch.slice(0, keep).map(() => 0.55), BONE);
  }
  for (const s of [-1, 1]) for (const [u, at, spread] of [[-10, 3, 0.4], [10, 2.4, 0.3]]) for (let f = 0; f < 5; f++) { // the flippers: five finger bones fanned out
    const a = (f - 2) * spread / 2;
    b.tube([u, 1.6, bend(u) + s * 2], [u + Math.sin(a) * 9 * (1 - f * 0.05) + at, 1.2, bend(u) + s * (10 - Math.abs(f - 2))], 0.7, 0.45, BONE);
  }
  b.path([[34, SPINE, bend(34)], [38, SPINE, bend(38) + 2]], [0.5, 0.4], BONE);
  for (const s of [-1, 1]) b.ball(39, 1.4, bend(34) + 3 + s * 4.5, 1.8, 0.6, 2.8, BONE); // the tail fin
  b.ball(-30, 3.2, bend(-30), 4, 2.6, 3.4, BONE); // the cranium
  b.path([[-33, 3.8, bend(-33)], [-46, 3.2, bend(-46)]], [1.8, 0.9], BONE); // the upper jaw
  b.path([[-33, 1.4, bend(-33)], [-45, 0.8, bend(-45)]], [1.3, 0.7], BONE); // the lower jaw, open a little under it
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const u = -36 - i * 1.3; b.tube([u, 2.6, bend(u) + s * 1.4], [u, 1.6, bend(u) + s * 1.4], 0.45, 0.2, BONE); }
  for (const s of [-1, 1]) { b.ball(-30.5, 4.8, bend(-30) + s * 2.6, 1.3, 1.3, 1.3, CARVE); b.ball(-30.5, 4.8, bend(-30) + s * 2.4, 0.8, 0.8, 0.8, EYE); }
  return b;
}

/** The species: the name, how likely it is (shares of a roll in [0, 1)), and its builder. */
export const SPECIES = [{name: "rex", share: 0.4, build: buildRex}, {name: "longneck", share: 0.3, build: buildLongneck}, {name: "leviathan", share: 0.3, build: buildLeviathan}];

/**
 * Pure function. The species a roll in [0, 1) picks. @example speciesFor(0.1) // "rex" @example speciesFor(0.5) // "longneck" @example speciesFor(0.95) // "leviathan"
 */
export function speciesFor(roll) {
  let t = roll;
  for (const s of SPECIES) { t -= s.share; if (t < 0) return s.name; }
  return SPECIES[SPECIES.length - 1].name;
}

const MODELS = new Map();

/**
 * Pure function (memoized). The model of a species: its voxels by column, and its size.
 *
 * @param {string} name - a SPECIES name
 * @returns {{name: string, at: (u: number, v: number) => number[]|undefined, count: number, u: number[], v: number[], height: number, head: number[]}}
 *   `at(u, v)`: the column's voxels as [y, kind, y, kind, ...] in the order they were built; `u`, `v`: [least, most] reach; `height`: the tallest voxel + 1;
 *   `head`: [u, y, v] of the middle of the skull (where the light shaft falls)
 * @example modelOf("rex").height > 20 // true
 * @example modelOf("rex").at(0, 0) === undefined // true (nothing stands exactly at the middle of the belly)
 * @example modelOf("leviathan").u[0] < -40 // true
 */
export function modelOf(name) {
  if (MODELS.has(name)) return MODELS.get(name);
  const species = SPECIES.find(s => s.name === name);
  if (!species) throw new Error(`fossil_bones.js: no species ${name}`);
  const model = modelFrom(name, species.build());
  MODELS.set(name, model);
  return model;
}

/**
 * Pure function. The model of a finished builder: its voxels by column, and its size (what modelOf returns for a species; the Ash Dunes' worm skeleton is built the same way, dune_bones.js).
 *
 * @param {string} name @param {object} b - a builder
 * @example modelFrom("one", (() => { const b = builder(); b.set(0, 2, 0, BONE); return b; })()).at(0, 0) // [2, 1]
 */
export function modelFrom(name, b) {
  const cols = new Map(), range = {u: [Infinity, -Infinity], v: [Infinity, -Infinity], h: 0};
  let head = [0, 0, 0], count = 0;
  for (const [u, y, v, kind] of b.cells.values()) {
    if (kind === CARVE) continue; // a carve already removed what it cut (see below)
    count++;
    const k = packUV(u, v);
    if (!cols.has(k)) cols.set(k, []);
    cols.get(k).push(y, kind);
    range.u = [Math.min(range.u[0], u), Math.max(range.u[1], u)]; range.v = [Math.min(range.v[0], v), Math.max(range.v[1], v)]; range.h = Math.max(range.h, y + 1);
    if (kind === EYE && y > head[1]) head = [u, y, v];
  }
  return {name, at: (u, v) => cols.get(packUV(u, v)), count, u: range.u, v: range.v, height: range.h, head: [head[0], head[1], 0]};
}
