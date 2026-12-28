/**
 * The sloped rail of Amateria as pure geometry. A rail block is a bed with a lip on each side. Its top rises or falls along the block, so a track
 * that climbs is a smooth ramp and not a stair of flat blocks. Heights are in eighths of a block above the block's bottom: `a` at the low end
 * of the block's axis and `b` at the high end (the top of the bed; the lips stand two eighths higher). A block's id names its axis and both heights
 * (`amt_rail_x_5_7`), so the 112 variants are registered once and never depend on a seed.
 *
 * The mesher (mesher.js `emitModel`) turns `rampFaces` into quads and the block registry (blocks.js) uses `rampKey`, `rampBoxes` and `rampVariants`.
 * No DOM, no three.js: the generator, the node tests and the mesher import this.
 */

/** Heights are quantised to eighths of a block. A finer step needs more variants; a coarser one makes the track wobble. */
export const EIGHTH = 1 / 8;
/** Bed thickness (eighths): 6/16, the same bed as the flat rail. */
export const BED = 3;
/** Lip height over the bed (eighths) and lip width (blocks): 4/16 and 3/16, the same lips as the flat rail. */
export const LIP = 2, LIP_WIDTH = 3 / 16;
/** The lowest bed top (the bed's bottom must not go under the block's bottom) and how far the track may rise or fall across one block (eighths). A step steeper than this
 * has no block; it never happens on the ride (tests/amateria.mjs checks the whole ride and `railCells` throws when a cell needs more). */
export const MIN_TOP = BED, MAX_STEP = 3;
/** The bed's lowest top inside one block: the block's bottom plus one block less the bed, so the bed's bottom stays inside the block. */
export const MAX_LOW_TOP = BED + 7;
/** Width (blocks) of the post under a bed that stands on solid ground or a stilt. */
export const POST_WIDTH = 10 / 16;
/** Collision steps along one block (a walker climbs a step of 0.5 or less). */
export const COLLIDE_STEPS = 4;

/**
 * Pure function. The block key of a ramp.
 *
 * @param {"x"|"z"} axis - the way the groove runs
 * @param {number} a - bed top (eighths) at the low end of the axis
 * @param {number} b - bed top (eighths) at the high end
 * @example rampKey("x", 5, 7) // "amt_rail_x_5_7"
 */
export const rampKey = (axis, a, b) => `amt_rail_${axis}_${a}_${b}`;

/**
 * Pure function. Every ramp variant: both axes, a low end from MIN_TOP to MAX_LOW_TOP and a step of up to MAX_STEP either way.
 *
 * @returns {{axis: "x"|"z", a: number, b: number}[]}
 * @example rampVariants().length // 112
 * @example rampVariants()[0] // {axis: "x", a: 3, b: 3}
 */
export function rampVariants() {
  const out = [];
  for (const axis of ["x", "z"]) {
    for (let low = MIN_TOP; low <= MAX_LOW_TOP; low++) {
      for (let d = -MAX_STEP; d <= MAX_STEP; d++) {
        out.push({axis, a: d >= 0 ? low : low - d, b: d >= 0 ? low + d : low}); // the lower end is `low`
      }
    }
  }
  return out;
}

/**
 * Pure function. The bed top (blocks above the block's bottom) at a point along the block.
 *
 * @param {number} a @param {number} b - heights at the two ends (eighths) @param {number} t - 0..1 along the axis
 * @example topAt(4, 8, 0.5) // 0.75
 */
export const topAt = (a, b, t) => (a + (b - a) * t) * EIGHTH;

/**
 * Pure function. The boxes of a ramp in sixteenths of a block, for collision and the aim outline: the bed and the lips in COLLIDE_STEPS steps.
 *
 * @param {"x"|"z"} axis @param {number} a @param {number} b
 * @returns {number[][]} [x0, y0, z0, x1, y1, z1] (the bed's bottom is cut at the block's bottom)
 * @example rampBoxes("x", 3, 3)[0] // [0, 0, 0, 4, 6, 16]
 */
export function rampBoxes(axis, a, b) {
  const out = [], n = COLLIDE_STEPS, step = 16 / n, lipW = Math.round(LIP_WIDTH * 16);
  for (let k = 0; k < n; k++) {
    const top = Math.round(topAt(a, b, (k + 1) / n) * 16), lo = k * step, hi = lo + step, lip = Math.min(16, top + LIP * 2);
    const cut = (u0, u1, w0, w1, h) => axis === "x" ? [u0, 0, w0, u1, Math.min(16, h), w1] : [w0, 0, u0, w1, Math.min(16, h), u1];
    out.push(cut(lo, hi, 0, 16, top), cut(lo, hi, 0, lipW, lip), cut(lo, hi, 16 - lipW, 16, lip));
  }
  return out;
}

/**
 * Pure function. The quads of a ramp block, in block coordinates (0..1). Each quad is what mesher.js `emitQuad` takes: its world axis and facing,
 * the plane, the extent along the next two axes (axis + 1, axis + 2) and, for a sloped quad, the heights of its four corners.
 *
 * @param {object} r
 * @param {"x"|"z"} r.axis @param {number} r.a @param {number} r.b
 * @param {boolean} r.post - the block below is solid: a post holds the bed up to it
 * @param {boolean} r.endLo @param {boolean} r.endHi - the block at the low or the high end of the axis is another rail, so that end is not drawn
 * @returns {{axis: number, positive: boolean, d: number, u0: number, u1: number, v0: number, v1: number, ys: number[]|null, tile: "top"|"side", turn: boolean}[]}
 * @example rampFaces({axis: "x", a: 3, b: 3, post: false, endLo: true, endHi: true}).length // 8 (the groove floor, two lip tops, four walls, the bottom; the ends are hidden)
 */
export function rampFaces({axis, a, b, post, endLo, endHi}) {
  const ax = axis === "x" ? 0 : 2, lat = 2 - ax, faces = [], lipTop = LIP * EIGHTH;
  const T = t => topAt(a, b, t), B = t => T(t) - BED * EIGHTH;
  const turn = axis === "z";
  /** Pure: the quad's four corner heights from a function of (along, lateral) for the horizontal faces. */
  const horizontal = (positive, l0, l1, h, tile) => {
    const uAx = 2, vAx = 0, rng = {};
    rng[ax] = [0, 1]; rng[lat] = [l0, l1];
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([iu, iv]) => {
      const p = {}; p[uAx] = iu ? rng[uAx][1] : rng[uAx][0]; p[vAx] = iv ? rng[vAx][1] : rng[vAx][0];
      return h(p[ax], p[lat]);
    });
    faces.push({axis: 1, positive, d: corners[0], u0: rng[uAx][0], u1: rng[uAx][1], v0: rng[vAx][0], v1: rng[vAx][1], ys: corners, tile, turn});
  };
  /** Pure: a face that looks along the lateral axis (a side of the bed or a lip), between a low and a high edge, both functions of the along coordinate. */
  const side = (positive, latAt, lowFn, highFn, tile) => {
    const uAx = (lat + 1) % 3, vAx = (lat + 2) % 3, ys = [];
    const rng = {}; rng[ax] = [0, 1];
    const yLo = Math.min(lowFn(0), lowFn(1)), yHi = Math.max(highFn(0), highFn(1));
    rng[1] = [yLo, yHi];
    for (const [iu, iv] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const alongT = uAx === ax ? iu : iv, high = uAx === 1 ? iu : iv;
      ys.push(high ? highFn(alongT) : lowFn(alongT));
    }
    faces.push({axis: lat, positive, d: latAt, u0: rng[uAx][0], u1: rng[uAx][1], v0: rng[vAx][0], v1: rng[vAx][1], ys, tile, turn: false});
  };
  /** Pure: an end face (it looks along the axis) over a lateral range, between a low and a high height. */
  const end = (positive, l0, l1, low, high) => {
    const uAx = (ax + 1) % 3, vAx = (ax + 2) % 3, rng = {}; rng[lat] = [l0, l1]; rng[1] = [low, high];
    faces.push({axis: ax, positive, d: positive ? 1 : 0, u0: rng[uAx][0], u1: rng[uAx][1], v0: rng[vAx][0], v1: rng[vAx][1], ys: null, tile: "side", turn: false});
  };
  const lipL = LIP_WIDTH, lipR = 1 - LIP_WIDTH;
  // the groove floor and the two lip tops
  horizontal(true, lipL, lipR, (t, w) => T(t), "top");
  horizontal(true, 0, lipL, (t, w) => T(t) + lipTop, "top");
  horizontal(true, lipR, 1, (t, w) => T(t) + lipTop, "top");
  // the groove walls (inner sides of the lips) and the outer sides
  side(true, lipL, T, t => T(t) + lipTop, "side");
  side(false, lipR, T, t => T(t) + lipTop, "side");
  side(false, 0, B, t => T(t) + lipTop, "side");
  side(true, 1, B, t => T(t) + lipTop, "side");
  horizontal(false, 0, 1, (t, w) => B(t), "side");
  // the ends
  for (const [positive, hidden, t] of [[false, endLo, 0], [true, endHi, 1]]) {
    if (hidden) continue;
    end(positive, 0, lipL, B(t), T(t) + lipTop); end(positive, lipL, lipR, B(t), T(t)); end(positive, lipR, 1, B(t), T(t) + lipTop);
  }
  if (post) {
    const p0 = (1 - POST_WIDTH) / 2, p1 = 1 - p0; // the post runs from the block's bottom up to the bed
    for (const [positive, l] of [[false, p0], [true, p1]]) side(positive, l, () => 0, t => Math.max(0, B(t)), "side");
    for (const [positive, t] of [[false, 0], [true, 1]]) if (B(t) > 0) end(positive, p0, p1, 0, B(t));
  }
  return faces;
}
