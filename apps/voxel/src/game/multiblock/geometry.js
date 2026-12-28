/**
 * Geometry of multiblock kinds: boxes in 16ths of a block over a whole footprint, cutting them at cell borders, turning them for a facing,
 * moving them with a motion (swing, flip, slide, shrink, spin), and the pose matrices the animation draws. All pure.
 *
 * Canonical frame (facing north): x to the right, y up, z toward the back; the front is z = 0. A footprint of w x h x d cells spans
 * x 0..16w, y 0..16h, z 0..16d. Cell (i, j, m): i across, j up, m deep (row 0 is the front).
 * Face order everywhere is the block face order: +x -x +y -y +z -z, named right left top bottom back front.
 */

/** Sixteenths per block. */
export const CELL = 16;
/** Face index to the name of the canonical side. */
export const FACE_KEYS = ["right", "left", "top", "bottom", "back", "front"];
/** Face index to its outward normal. */
export const FACE_NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** Facing (0 n, 1 e, 2 s, 3 w) to its [dx, dz] step. */
export const STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const EPS = 1e-4;
/** Rounds away float noise of 90 degree turns (to 1e-4 of a sixteenth). */
const clean = v => Math.round(v * 1e4) / 1e4;

/**
 * Pure function. A vector turned by `n` clockwise quarter turns about the vertical axis (seen from above: north becomes east).
 *
 * @param {number[]} v - [x, y, z]
 * @param {number} n - quarter turns, any integer
 * @returns {number[]}
 *
 * @example turnVec([0, 0, -1], 1) // [1, 0, 0] (north turned once is east)
 * @example turnVec([1, 5, 0], 2) // [-1, 5, 0]
 */
export function turnVec(v, n) {
  let [x, y, z] = v;
  for (let i = ((n % 4) + 4) % 4; i > 0; i--) [x, z] = [-z, x];
  return [x + 0, y, z + 0];
}

/**
 * Pure function. A vector turned by `q` quarter turns about the x, y or z axis (the motion convention: about y the same turn as `turnVec`;
 * about x (y, z) goes to (z, -y); about z (x, y) goes to (y, -x)).
 *
 * @example rotAxis("y", [1, 0, 0], 1) // [0, 0, 1]
 * @example rotAxis("x", [0, 0, 1], 1) // [0, -1, 0]
 */
export function rotAxis(axis, v, q) {
  let [x, y, z] = v;
  for (let i = ((q % 4) + 4) % 4; i > 0; i--) {
    if (axis === "y") [x, z] = [-z, x];
    else if (axis === "x") [y, z] = [z, -y];
    else [x, y] = [y, -x];
  }
  return [x + 0, y + 0, z + 0];
}

/**
 * Pure function. Face tiles after the box they belong to is turned: `perm(normal)` gives where each face goes.
 *
 * @param {Array} faces - six entries in face order
 * @param {(n: number[]) => number[]} turnNormal - the rotation applied to a normal
 * @example permuteFaces(["r", "l", "t", "b", "k", "f"], n => turnVec(n, 1)) // ["f", "k", "t", "b", "r", "l"]
 */
export function permuteFaces(faces, turnNormal) {
  const out = new Array(6);
  FACE_NORMALS.forEach((n, k) => {
    const m = turnNormal(n);
    out[FACE_NORMALS.findIndex(c => c[0] === m[0] && c[1] === m[1] && c[2] === m[2])] = faces[k];
  });
  return out;
}

/**
 * Pure function. A box turned `n` quarter turns counter-clockwise (seen from above) inside one cell about the cell's vertical axis, with its face
 * layers. This is how a canonical (north) cell model becomes a model for another facing: facing f needs n = (4 - f) % 4.
 *
 * @param {number[]} box - [x0, y0, z0, x1, y1, z1] in 16ths of one cell
 * @param {number} n
 * @param {Array} [layers] - six face entries in face order
 * @returns {{box: number[], layers: Array|undefined}}
 *
 * @example turnCellBox([0, 0, 0, 4, 16, 16], 1).box // [0, 0, 12, 16, 16, 16]
 */
export function turnCellBox(box, n, layers) {
  let [x0, y0, z0, x1, y1, z1] = box, l = layers;
  for (let i = 0; i < ((n % 4) + 4) % 4; i++) {
    [x0, z0, x1, z1] = [z0, CELL - x1, z1, CELL - x0];
    if (l) l = [l[4], l[5], l[2], l[3], l[1], l[0]];
  }
  return {box: [x0, y0, z0, x1, y1, z1], layers: l};
}

/**
 * Pure function. Cuts a box at the cell borders of the footprint into pieces that each lie in one cell.
 *
 * @param {number[]} b - [x0, y0, z0, x1, y1, z1] in 16ths over the footprint
 * @returns {Array<{cell: number[], b: number[]}>} cell = [i, j, m]; b the piece, still in footprint coordinates
 *
 * @example sliceBox([0, 0, 0, 16, 32, 3]).map(p => p.cell.join()) // ["0,0,0", "0,1,0"]
 * @example sliceBox([4, 4, 4, 8, 8, 8]).length // 1
 */
export function sliceBox(b) {
  const cuts = a => {
    const lo = b[a], hi = b[a + 3], out = [lo];
    for (let c = Math.floor(lo / CELL) * CELL + CELL; c < hi - EPS; c += CELL) if (c > lo + EPS) out.push(c);
    out.push(hi);
    return out;
  };
  const [xs, ys, zs] = [0, 1, 2].map(cuts), pieces = [];
  for (let m = 0; m < zs.length - 1; m++) for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    const mid = [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2, (zs[m] + zs[m + 1]) / 2];
    pieces.push({cell: mid.map(v => Math.floor(v / CELL)), b: [xs[i], ys[j], zs[m], xs[i + 1], ys[j + 1], zs[m + 1]]});
  }
  return pieces;
}

/**
 * Pure function. The pose of a motion at progress t (0 start .. 1 end) as a rigid transform: a point p goes to R (p - pivot) + pivot + shift.
 * `shrink` has no rigid pose (identity); the box changes instead (see `shrinkBox`).
 *
 * @param {object} motion - see the kind spec in changes2.md
 * @param {number} t - 0..1 (spin: the angle in radians instead)
 * @returns {{axis: string, angle: number, pivot: number[], shift: number[]}} angle in radians
 *
 * @example poseOf({type: "slide", by: [16, 0, 0]}, 0.5).shift // [8, 0, 0]
 * @example poseOf({type: "swing", pivot: [1.5, 1.5], angle: 90}, 1).angle // Math.PI / 2
 */
export function poseOf(motion, t) {
  switch (motion.type) {
    case "swing": return {axis: "y", angle: motion.angle * Math.PI / 180 * t, pivot: [motion.pivot[0], 0, motion.pivot[1]], shift: [0, 0, 0]};
    case "flip": {
      const [a, b] = motion.pivot;
      return {axis: motion.axis, angle: motion.angle * Math.PI / 180 * t, pivot: motion.axis === "x" ? [0, a, b] : [a, b, 0], shift: [0, 0, 0]};
    }
    case "slide": return {axis: "y", angle: 0, pivot: [0, 0, 0], shift: motion.by.map(v => v * t)};
    case "spin": return {axis: "y", angle: t, pivot: [motion.pivot[0], 0, motion.pivot[1]], shift: [0, 0, 0]};
    case "shrink": return {axis: "y", angle: 0, pivot: [0, 0, 0], shift: [0, 0, 0]};
    default: throw new Error(`unknown motion type ${motion.type}`);
  }
}

/**
 * Pure function. A point through a pose.
 *
 * @example applyPose({axis: "y", angle: Math.PI / 2, pivot: [0, 0, 0], shift: [0, 0, 0]}, [1, 2, 0]).map(Math.round) // [0, 2, 1]
 */
export function applyPose(pose, p) {
  const d = [p[0] - pose.pivot[0], p[1] - pose.pivot[1], p[2] - pose.pivot[2]], c = Math.cos(pose.angle), s = Math.sin(pose.angle);
  let r;
  if (pose.axis === "y") r = [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c];
  else if (pose.axis === "x") r = [d[0], d[1] * c + d[2] * s, -d[1] * s + d[2] * c];
  else r = [d[0] * c + d[1] * s, -d[0] * s + d[1] * c, d[2]];
  return [0, 1, 2].map(a => r[a] + pose.pivot[a] + pose.shift[a]);
}

/**
 * Pure function. A box that holds canonical box `b` in every pose of `motion` (any progress, any spin angle): a turn sweeps a circle around its
 * pivot (the axis range stays), a slide spans the box at both ends, a shrink stays inside the box, no motion is the box.
 *
 * @param {number[]} b - [x0, y0, z0, x1, y1, z1] in 16ths, canonical frame
 * @param {object|undefined} motion - a kind's motion (swing, flip, slide, shrink, spin) or none
 * @returns {number[]} [x0, y0, z0, x1, y1, z1]
 *
 * @example motionReach([0, 0, 0, 16, 32, 2], {type: "swing", angle: 90, pivot: [0, 0]}).map(Math.round) // [-16, 0, -16, 16, 32, 16] (a door leaf about its hinge)
 * @example motionReach([0, 0, 0, 16, 32, 2], {type: "slide", by: [14, 0, 0]}) // [0, 0, 0, 30, 32, 2]
 * @example motionReach([0, 0, 0, 16, 32, 2], undefined) // [0, 0, 0, 16, 32, 2]
 */
export function motionReach(b, motion) {
  if (!motion || motion.type === "shrink") return b.slice();
  if (motion.type === "slide") return [0, 1, 2].map(k => Math.min(b[k], b[k] + motion.by[k])).concat([0, 1, 2].map(k => Math.max(b[k + 3], b[k + 3] + motion.by[k])));
  const pose = poseOf(motion, 0), axis = "xyz".indexOf(pose.axis), [u, v] = [0, 1, 2].filter(k => k !== axis);
  let r = 0;
  for (const pu of [b[u], b[u + 3]]) for (const pv of [b[v], b[v + 3]]) r = Math.max(r, Math.hypot(pu - pose.pivot[u], pv - pose.pivot[v]));
  const out = b.slice();
  for (const k of [u, v]) { out[k] = pose.pivot[k] - r; out[k + 3] = pose.pivot[k] + r; }
  return out;
}

/**
 * Pure function. A piece box (one cell slice of an element) after a shrink motion at progress t: the whole element (`whole`, default the box itself) shrinks
 * along y from its length to `motion.to`, its top edge stays, and the slice keeps what lies above the new bottom (zero height when nothing is left).
 *
 * @example shrinkBox([0, 0, 0, 16, 48, 2], {type: "shrink", to: 4}, 1) // [0, 44, 0, 16, 48, 2]
 * @example shrinkBox([0, 0, 0, 16, 16, 2], {type: "shrink", to: 4}, 1, [0, 0, 0, 16, 48, 2]) // [0, 16, 0, 16, 16, 2]
 */
export function shrinkBox(b, motion, t, whole = b) {
  const len = whole[4] - whole[1], now = len + (Math.min(len, motion.to) - len) * t, bottom = whole[4] - now;
  return [b[0], Math.min(b[4], Math.max(b[1], bottom)), b[2], b[3], b[4], b[5]];
}

/** Pure function. The new bottom edge of a shrinking element at progress t (how far its texture has moved up, in 16ths). @example shrinkLift([0, 0, 0, 16, 48, 2], {type: "shrink", to: 4}, 1) // 44 */
export const shrinkLift = (whole, motion, t) => shrinkBox(whole, motion, t)[1] - whole[1];

/**
 * Pure function. A piece (box, faces, handle direction) at the END of a motion (progress 1), exact because swing and flip angles are multiples of 90 degrees.
 * Faces turn with the box, the handle direction turns too.
 *
 * @param {{b: number[], faces: Array, handle: number[]}} piece
 * @param {object|null} motion
 * @returns {{b: number[], faces: Array, handle: number[]}}
 *
 * @example movePiece({b: [0, 0, 0, 16, 16, 3], faces: [1, 2, 3, 4, 5, 6], handle: [1, 0, 0]}, {type: "swing", pivot: [1.5, 1.5], angle: 90}).b // [0, 0, 0, 3, 16, 16]
 */
export function movePiece(piece, motion) {
  if (!motion || motion.type === "spin") return piece;
  if (motion.type === "shrink") return {...piece, b: shrinkBox(piece.b, motion, 1, piece.whole)};
  const pose = poseOf(motion, 1);
  if (motion.type === "slide") return {...piece, b: piece.b.map((v, k) => clean(v + pose.shift[k % 3]))};
  const quarter = Math.round(pose.angle / (Math.PI / 2));
  if (Math.abs(pose.angle - quarter * Math.PI / 2) > EPS) throw new Error("a swing or flip must turn by a multiple of 90 degrees");
  const a = applyPose(pose, piece.b.slice(0, 3)), c = applyPose(pose, piece.b.slice(3));
  const b = [0, 1, 2].map(k => clean(Math.min(a[k], c[k]))).concat([0, 1, 2].map(k => clean(Math.max(a[k], c[k]))));
  const turn = v => rotAxis(pose.axis, v, quarter);
  return {...piece, b, faces: permuteFaces(piece.faces, turn), handle: turn(piece.handle)};
}

/**
 * Pure function. Mirrors a piece across the middle of the footprint (x -> width - x): the second hinge side of a door.
 *
 * @param {{b: number[], faces: Array, handle: number[]}} piece
 * @param {number} width16 - footprint width in 16ths
 * @example mirrorPiece({b: [0, 0, 0, 4, 16, 16], faces: ["r", "l", "t", "b", "k", "f"], handle: [1, 0, 0]}, 16).b // [12, 0, 0, 16, 16, 16]
 */
export function mirrorPiece(piece, width16) {
  const f = piece.faces, b = piece.b;
  const w = piece.whole;
  return {...piece, b: [width16 - b[3], b[1], b[2], width16 - b[0], b[4], b[5]], ...(w ? {whole: [width16 - w[3], w[1], w[2], width16 - w[0], w[4], w[5]]} : {}), faces: [f[1], f[0], f[2], f[3], f[4], f[5]], handle: [-piece.handle[0] + 0, piece.handle[1], piece.handle[2]]};
}

/**
 * Pure function. Mirrors a motion with its footprint (see `mirrorPiece`): pivots flip across the middle, turns reverse, slides go the other way.
 *
 * @example mirrorMotion({type: "swing", pivot: [1.5, 1.5], angle: 90}, 16) // {type: "swing", pivot: [14.5, 1.5], angle: -90}
 */
export function mirrorMotion(m, width16) {
  if (!m) return m;
  switch (m.type) {
    case "swing": case "spin": return {...m, pivot: [width16 - m.pivot[0], m.pivot[1]], ...(m.angle === undefined ? {rate: -m.rate} : {angle: -m.angle})};
    case "flip": return m.axis === "x" ? m : {...m, pivot: [width16 - m.pivot[0], m.pivot[1]], angle: -m.angle};
    case "slide": return {...m, by: [-m.by[0], m.by[1], m.by[2]]};
    default: return m;
  }
}

/**
 * Pure function. Resolves `*` in the six face tile names by where the handle is: 'a' when the handle lies toward the positive end of the face's
 * horizontal tile axis (x on faces that look along z or y, z on faces that look along x), 'b' toward the negative end. Names without `*` stay.
 *
 * @param {string[]} faces - six tile names
 * @param {number[]} handle - direction of the handle end in the frame the faces are in
 * @returns {string[]}
 *
 * @example resolveHandle(["d*", "d*", null, null, "d*", "d*"], [0, 0, -1]) // ["db", "db", null, null, "da", "da"]
 * @example resolveHandle(["d*", "d*", null, null, "d*", "d*"], [-1, 0, 0]) // ["da", "da", null, null, "db", "db"]
 */
export function resolveHandle(faces, handle) {
  return faces.map((name, k) => {
    if (!name || !name.includes("*")) return name;
    const axis = FACE_NORMALS[k][0] !== 0 ? 2 : 0;
    return name.replace("*", handle[axis] < 0 ? "b" : "a");
  });
}

/**
 * Pure function. The corners of a box as 8 [x, y, z] points.
 *
 * @example boxCorners([0, 0, 0, 1, 2, 3]).length // 8
 */
export const boxCorners = b => [0, 1].flatMap(x => [0, 1].flatMap(y => [0, 1].map(z => [b[x ? 3 : 0], b[y ? 4 : 1], b[z ? 5 : 2]])));

/**
 * Pure function. Turns a box that was cut for one cell to cell-local 16ths: footprint coordinates minus the cell origin.
 *
 * @example localBox([20, 16, 0, 32, 32, 3], [1, 1, 0]) // [4, 0, 0, 16, 16, 3]
 */
export const localBox = (b, cell) => b.map((v, k) => clean(v - cell[k % 3] * CELL));

/**
 * Pure function. World offset of a point of the footprint: the canonical point (x, y, z in 16ths) for a footprint anchored at cell `anchor` and
 * facing `f`, as blocks. The anchor cell is part (0, 0, 0); turning is about the middle of that cell.
 *
 * @param {number[]} p - canonical [x, y, z] in 16ths
 * @param {number[]} anchor - world cell of part (0, 0, 0)
 * @param {number} f - facing 0..3
 * @returns {number[]} world [x, y, z]
 *
 * @example canonToWorld([8, 0, 8], [10, 60, 20], 2) // [10.5, 60, 20.5]
 * @example canonToWorld([24, 0, 8], [10, 60, 20], 1) // [10.5, 60, 21.5] (one cell to the right of an east facing is south)
 */
export function canonToWorld(p, anchor, f) {
  const d = turnVec([(p[0] - 8) / CELL, 0, (p[2] - 8) / CELL], f);
  return [anchor[0] + 0.5 + d[0], anchor[1] + p[1] / CELL, anchor[2] + 0.5 + d[2]];
}

/**
 * Pure function. World cell of part (i, j, m) of a footprint anchored at `anchor` and facing f.
 *
 * @example cellOfPart([5, 60, 5], 0, [1, 1, 0]) // [6, 61, 5]
 * @example cellOfPart([5, 60, 5], 1, [1, 0, 0]) // [5, 60, 6]
 * @example cellOfPart([5, 60, 5], 0, [0, 0, 1]) // [5, 60, 6] (a row further back is toward +z when facing north)
 */
export function cellOfPart(anchor, f, [i, j, m]) {
  const [rx, rz] = STEP[(f + 1) % 4], [fx, fz] = STEP[f];
  return [anchor[0] + rx * i - fx * m, anchor[1] + j, anchor[2] + rz * i - fz * m];
}

/**
 * Pure function. The anchor cell of a construct from the world cell of one of its parts.
 *
 * @example anchorOfPart([6, 61, 5], 0, [1, 1, 0]) // [5, 60, 5]
 */
export function anchorOfPart(cell, f, [i, j, m]) {
  const [rx, rz] = STEP[(f + 1) % 4], [fx, fz] = STEP[f];
  return [cell[0] - rx * i + fx * m, cell[1] - j, cell[2] - rz * i + fz * m];
}

/**
 * Pure function. The six tile names of a piece for the world faces when the construct faces `f`: the canonical faces are permuted to the turned
 * faces first, then `*` is resolved by the turned handle (a tile painted for the handle at the positive end of the face's tile axis is 'a').
 *
 * @param {string[]} faces - six names in canonical face order
 * @param {number[]} handle - canonical handle direction
 * @param {number} f - facing 0..3
 *
 * @example worldFaces(["x", "x", "t", "b", "d*", "d*"], [1, 0, 0], 1) // ["da", "da", "t", "b", "x", "x"]
 */
export function worldFaces(faces, handle, f) {
  return resolveHandle(permuteFaces(faces, n => turnVec(n, f)), turnVec(handle, f));
}

/**
 * Pure function. World point to canonical point (inverse of `canonToWorld`).
 *
 * @example worldToCanon(canonToWorld([20, 8, 4], [3, 60, 9], 3), [3, 60, 9], 3).map(Math.round) // [20, 8, 4]
 */
export function worldToCanon(p, anchor, f) {
  const d = turnVec([p[0] - anchor[0] - 0.5, 0, p[2] - anchor[2] - 0.5], (4 - f) % 4);
  return [d[0] * CELL + 8, (p[1] - anchor[1]) * CELL, d[2] * CELL + 8];
}
