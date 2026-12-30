/**
 * The limbs of a person (people/designer.js): two-segment arms (shoulder, elbow) and legs (hip, knee), their forward kinematics and a small inverse kinematics helper.
 *
 * Frames. Everything is in the figure's ROOT frame unless said otherwise: x to the figure's right, y up (0 = the soles at rest), -z in front of the figure (it faces -z). Angles are the
 * three.js node rotations (Euler order XYZ, radians) of the parts armL, foreL, legL, shinL..., NOT the forward-positive pose angles of occupations/poses.js (that file converts).
 *
 * Joints. A shoulder and a hip turn freely (three angles). An elbow bends one way only: the forearm folds FORWARD (node rotation x = +flex); a knee bends one way only: the shin folds BACKWARD
 * (node rotation x = -flex). `flex` is 0 when the limb is straight and never negative. A pose with a flex outside [0, MAX_FLEX] is a bug and is refused (`checkFlex`).
 *
 * Inverse kinematics. `solveArm` / `solveLeg` return the angles that put a point of the lower segment (the hand's grip, a tool head, the sole) on a target. A target out of reach is not
 * an error and is never silently wrong: the nearest reachable pose is returned (the limb stretches or folds as far as it may, aimed at the target) together with `flags` and `miss`.
 *
 * Glossary: grip = the point of the hand where a tool is held (the origin of the tool's frame); tip = the point of the lower segment a solve puts on the target; pole = the direction the
 * elbow or knee prefers to point; flex = the bend of an elbow or knee (0 straight); miss = blocks between the tip and the target after the solve (0 when reached).
 */

/** The most an elbow or a knee may bend (radians, about 150 degrees): past this the two boxes of the limb fold into each other. Technical limit of the box rig. */
export const MAX_FLEX = 2.6;
/** An elbow folds forward (node rotation x = +flex), a knee backward (node rotation x = -flex). */
export const FLEX_SIGN = {arm: 1, leg: -1};
/** The upper arm may not point further behind the shoulder than this share of its length (sine of the angle behind straight down): a person cannot swing an arm back past about 60 degrees. */
const SHOULDER_BACK = 0.87;
/** Radians the limb may disagree with the target before a solve reports the elbow or knee at its limit (numerical noise). */
const EPS = 1e-9;

/** Where an elbow or a knee prefers to point, in the frame of the shoulder (body) or hip (root); the x sign is multiplied by the side (L = -1, R = +1). Down and a little out and back; forward and a little out. */
export const POLE = {arm: [0.35, -1, 0.6], leg: [0.1, -0.2, -1]};
/** Side sign: the left limbs are at -x. */
export const SIDE = {L: -1, R: 1};

/* ---------- vectors and rotations (a rotation is its three columns, as zfight/rig.js) ---------- */

/** Pure function. @example add([1, 2, 3], [1, 1, 1]) // [2, 3, 4] */
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** Pure function. @example sub([1, 2, 3], [1, 1, 1]) // [0, 1, 2] */
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** Pure function. @example scale([1, 2, 3], 2) // [2, 4, 6] */
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
/** Pure function. @example dot([1, 0, 0], [0, 1, 0]) // 0 */
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Pure function. @example cross([1, 0, 0], [0, 1, 0]) // [0, 0, 1] */
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Pure function. @example length([3, 4, 0]) // 5 */
export const length = a => Math.hypot(a[0], a[1], a[2]);
/** Pure function. A vector of length 1 in the same direction; a zero vector is an error. @example unit([0, 0, 2]) // [0, 0, 1] */
export function unit(a) {
  const n = length(a);
  if (!(n > 0)) throw new Error(`limbs: cannot normalise the vector [${a}]`);
  return scale(a, 1 / n);
}

/** Pure function. The identity rotation. */
export const IDENTITY = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** Pure function. A rotation applied to a vector. @example apply(rotAbout([0, 0, 1], Math.PI / 2), [1, 0, 0]).map(v => +v.toFixed(6)) // [0, 1, 0] */
export const apply = (M, v) => [0, 1, 2].map(k => M[0][k] * v[0] + M[1][k] * v[1] + M[2][k] * v[2]);
/** Pure function. The product of two rotations: first B, then A. @example apply(mul(IDENTITY, IDENTITY), [1, 2, 3]) // [1, 2, 3] */
export const mul = (A, B) => B.map(col => apply(A, col));
/** Pure function. The inverse (transpose) of a rotation. @example apply(transpose(rotAbout([0, 0, 1], 1)), apply(rotAbout([0, 0, 1], 1), [1, 0, 0])).map(v => +v.toFixed(6)) // [1, 0, 0] */
export const transpose = M => [0, 1, 2].map(j => [M[0][j], M[1][j], M[2][j]]);

/**
 * Pure function. The rotation of a three.js node with rotation (x, y, z) in Euler order XYZ (the order Object3D uses): R = Rx * Ry * Rz.
 * @param {number[]} euler - [rx, ry, rz] radians
 * @example apply(eulerMatrix([Math.PI / 2, 0, 0]), [0, -1, 0]).map(v => +v.toFixed(6)) // [0, 0, -1] (an arm hanging down swings forward: -z is the front)
 */
export function eulerMatrix([x, y, z]) {
  const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return [[c * e, a * f + b * d * e, b * f - a * d * e], [-c * f, a * e - b * d * f, b * e + a * d * f], [d, -b * c, a * c]];
}

/**
 * Pure function. The node rotation [rx, ry, rz] (Euler XYZ, as three.js Euler.setFromRotationMatrix) of a rotation; the inverse of `eulerMatrix`.
 * @example eulerOf(eulerMatrix([0.4, -0.3, 0.2])).map(v => +v.toFixed(6)) // [0.4, -0.3, 0.2]
 */
export function eulerOf(M) {
  const m13 = M[2][0], m23 = M[2][1], m33 = M[2][2], m12 = M[1][0], m11 = M[0][0], m22 = M[1][1], m32 = M[1][2];
  const y = Math.asin(Math.max(-1, Math.min(1, m13)));
  return Math.abs(m13) < 0.9999999 ? [Math.atan2(-m23, m33), y, Math.atan2(-m12, m11)] : [Math.atan2(m32, m22), y, 0];
}

/**
 * Pure function. The rotation by `angle` about a unit axis (Rodrigues).
 * @example apply(rotAbout([0, 1, 0], Math.PI / 2), [0, 0, 1]).map(v => +v.toFixed(6)) // [1, 0, 0]
 */
export function rotAbout(axis, angle) {
  const [x, y, z] = axis, c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return [[t * x * x + c, t * x * y + s * z, t * x * z - s * y], [t * x * y - s * z, t * y * y + c, t * y * z + s * x], [t * x * z + s * y, t * y * z - s * x, t * z * z + c]];
}

/**
 * Pure function. The smallest rotation that turns the unit vector `a` onto the unit vector `b`.
 * @example apply(rotBetween([0, -1, 0], [0, 0, -1]), [0, -1, 0]).map(v => +v.toFixed(6)) // [0, 0, -1]
 */
export function rotBetween(a, b) {
  const c = dot(a, b);
  if (c > 1 - EPS) return IDENTITY;
  if (c < -1 + EPS) { // opposite: turn half a circle about any axis square to `a`
    const axis = unit(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    return rotAbout(axis, Math.PI);
  }
  return rotAbout(unit(cross(a, b)), Math.acos(c));
}

/* ---------- the rig of a model ---------- */

/**
 * Pure function. The rig of a person from its part list (designer.js designParts): lengths and pivots in blocks. Null for a part list without the two-segment limbs (an animal, an old gnome).
 *
 * @param {object[]} parts - part rows (animals.js `part`), parent first
 * @returns {null|{hipY: number, hip: {L: number[], R: number[]}, shoulder: {L: number[], R: number[]}, upper: number, thigh: number, grip: number[], sole: number[], bodyBox: number[]}}
 *   hip: hip pivots in the root frame; shoulder: shoulder pivots in the body's frame (the body node is at the hip height); upper/thigh: pivot to elbow/knee; grip: from the elbow, in the forearm's frame;
 *   sole: from the knee, in the shin's frame (the middle of the sole); bodyBox: [w, h, d] of the torso
 * @example rigOfParts([]) // null
 */
export function rigOfParts(parts) {
  const by = Object.fromEntries(parts.map(p => [p.name, p]));
  if (!by.foreL || !by.shinL || !by.body) return null;
  return {
    hipY: by.body.pivot[1], hip: {L: by.legL.pivot, R: by.legR.pivot}, shoulder: {L: by.armL.pivot, R: by.armR.pivot},
    upper: -by.foreL.pivot[1], thigh: -by.shinL.pivot[1], grip: by.foreL.rig.tip, sole: by.shinL.rig.tip, bodyBox: by.body.size,
  };
}

/** Pure function. The pivot of a shoulder (side "L" or "R") in the root frame, with the body turned by `body` (node rotation) and sunk by `drop`. @example shoulderAt({hipY: 0.4, shoulder: {L: [-0.32, 0.4, 0], R: [0.32, 0.4, 0]}}, "R", [0, 0, 0], 0) // [0.32, 0.8, 0] */
export function shoulderAt(rig, side, body, drop) {
  return add([0, rig.hipY - drop, 0], apply(eulerMatrix(body), rig.shoulder[side]));
}

/** Pure function. The pivot of a hip (side "L" or "R") in the root frame when the hips are sunk by `drop`. @example hipAt({hip: {L: [-0.13, 0.4, 0], R: [0.13, 0.4, 0]}}, "L", 0.1) // [-0.13, 0.3, 0] */
export const hipAt = (rig, side, drop) => add(rig.hip[side], [0, -drop, 0]);

/**
 * Pure function. Refuses an elbow or knee bend that no body makes: below 0 (bent backwards) or above MAX_FLEX. Returns the flex.
 * @example checkFlex(1.2, "elbow") // 1.2
 */
export function checkFlex(flex, what) {
  if (!(flex >= -EPS && flex <= MAX_FLEX + EPS)) throw new Error(`limbs: the ${what} cannot bend to ${flex} (0 is straight, ${MAX_FLEX} is the most)`);
  return flex;
}

/* ---------- forward kinematics ---------- */

/**
 * Pure function. Where the parts of one limb are, for given joint angles.
 *
 * @param {number[]} pivot - the shoulder or hip pivot in the root frame (shoulderAt, hipAt)
 * @param {number[][]} parent - the rotation of the frame the limb hangs in (the body for an arm, the identity for a leg)
 * @param {number[]} rot - node rotation [rx, ry, rz] of the upper segment
 * @param {number} flex - elbow or knee bend (0 straight)
 * @param {{kind: "arm"|"leg", upper: number, tip: number[]}} limb - upper length (pivot to joint) and the tip in the lower segment's frame, from the joint
 * @returns {{joint: number[], tip: number[], upper: number[][], lower: number[][]}} joint: elbow or knee; tip: the grip or the sole; upper, lower: the rotations of the two segments (root frame)
 * @example limbPoints([0, 0.8, 0], IDENTITY, [0, 0, 0], 0, {kind: "arm", upper: 0.17, tip: [0, -0.16, 0]}).tip // [0, 0.47, 0]
 * @example limbPoints([0, 0.8, 0], IDENTITY, [Math.PI / 2, 0, 0], 0, {kind: "arm", upper: 0.2, tip: [0, -0.2, 0]}).tip.map(v => +v.toFixed(6)) // [0, 0.8, -0.4] (straight out in front)
 * @example limbPoints([0, 0.8, 0], IDENTITY, [Math.PI / 2, 0, 0], Math.PI / 2, {kind: "arm", upper: 0.2, tip: [0, -0.2, 0]}).tip.map(v => +v.toFixed(6)) // [0, 0.6, -0.2] (forearm folded up: the hand comes back and up)
 */
export function limbPoints(pivot, parent, rot, flex, {kind, upper, tip}) {
  const R1 = mul(parent, eulerMatrix(rot)), joint = add(pivot, apply(R1, [0, -upper, 0]));
  const R2 = mul(R1, eulerMatrix([FLEX_SIGN[kind] * flex, 0, 0]));
  return {joint, tip: add(joint, apply(R2, tip)), upper: R1, lower: R2};
}

/**
 * Pure function. The joints of an arm for a body turn and drop and the arm's own angles (see limbPoints).
 * @param {object} rig - rigOfParts @param {"L"|"R"} side @param {{body: number[], drop: number, rot: number[], flex: number}} s - body: node rotation of the torso
 * @returns {{shoulder: number[], joint: number[], tip: number[], upper: number[][], lower: number[][]}}
 */
export function armPoints(rig, side, {body, drop, rot, flex}) {
  const shoulder = shoulderAt(rig, side, body, drop);
  return {shoulder, ...limbPoints(shoulder, eulerMatrix(body), rot, checkFlex(flex, "elbow"), {kind: "arm", upper: rig.upper, tip: rig.grip})};
}

/**
 * Pure function. The joints of a leg (see limbPoints). @param {object} rig @param {"L"|"R"} side @param {{drop: number, rot: number[], flex: number}} s
 * @returns {{hip: number[], joint: number[], tip: number[], upper: number[][], lower: number[][]}}
 */
export function legPoints(rig, side, {drop, rot, flex}) {
  const hip = hipAt(rig, side, drop);
  return {hip, ...limbPoints(hip, IDENTITY, rot, checkFlex(flex, "knee"), {kind: "leg", upper: rig.thigh, tip: rig.sole})};
}

/* ---------- inverse kinematics ---------- */

/** Pure function. An angle taken into (-PI, PI]. @example wrapAngle(3 * Math.PI / 2).toFixed(4) // "-1.5708" */
const wrapAngle = a => { const w = (a + Math.PI) % (2 * Math.PI); return (w <= 0 ? w + 2 * Math.PI : w) - Math.PI; };

/**
 * Pure function. Aims one limb so that a point of its lower segment lands on a target. The core of solveArm and solveLeg; works in the frame the limb's upper segment turns in, with the
 * origin at the shoulder or hip pivot.
 *
 * The bend comes from the law of cosines: with the tip at `q` from the joint, the tip is |p(e)|^2 = upper^2 + |q|^2 - 2 upper r cos(e + phi) from the pivot at flex e, r = hypot(q.y, q.z),
 * phi = atan2(sign q.z, q.y). The aim is the smallest turn that points that offset at the target, then a roll about the target direction that brings the elbow or knee as near as it can
 * to the pole.
 *
 * @param {{kind: "arm"|"leg", upper: number, tip: number[], target: number[], pole: number[], maxFlex?: number}} o - target: from the pivot, in the frame the upper segment turns in
 * @returns {{rot: number[], flex: number, miss: number, flags: string[]}} rot: node rotation of the upper segment; flags: "too_far" (stretched as far as it goes), "too_near" (folded as far as it goes), "shoulder_back" (an arm swung back past the body's limit)
 * @example solveChain({kind: "arm", upper: 0.2, tip: [0, -0.2, 0], target: [0, -0.4, 0], pole: [0, -1, 0.6]}).flex // 0 (straight down: no bend)
 * @example solveChain({kind: "arm", upper: 0.2, tip: [0, -0.2, 0], target: [0, 0, -0.28], pole: [0, -1, 0.6]}).flags // [] (a bent elbow reaches in)
 * @example solveChain({kind: "arm", upper: 0.2, tip: [0, -0.2, 0], target: [0, 0, -0.9], pole: [0, -1, 0.6]}).flags // ["too_far"]
 */
export function solveChain({kind, upper, tip, target, pole, maxFlex = MAX_FLEX}) {
  const sign = FLEX_SIGN[kind], tipLen = length(tip), r = Math.hypot(tip[1], tip[2]), phi = Math.atan2(sign * tip[2], tip[1]), d = length(target);
  if (!(upper > 0 && r > 0)) throw new Error(`limbs: a limb needs a length (upper ${upper}, tip [${tip}])`);
  const reachAt = e => Math.sqrt(Math.max(0, upper * upper + tipLen * tipLen - 2 * upper * r * Math.cos(e + phi)));
  const flags = [];
  const c = (upper * upper + tipLen * tipLen - d * d) / (2 * upper * r);
  const roots = Math.abs(c) <= 1 ? [-phi + Math.acos(c), -phi - Math.acos(c)].map(wrapAngle).filter(e => e >= -EPS && e <= maxFlex + EPS).map(e => Math.min(maxFlex, Math.max(0, e))) : [];
  let flex;
  if (roots.length) flex = Math.min(...roots);
  else { // no bend in [0, maxFlex] puts the tip at distance d: take the end whose reach is nearest
    const ends = [0, maxFlex];
    flex = ends.reduce((best, e) => Math.abs(reachAt(e) - d) < Math.abs(reachAt(best) - d) ? e : best, 0);
    flags.push(reachAt(flex) < d ? "too_far" : "too_near");
  }
  const turn = eulerMatrix([sign * flex, 0, 0]), p = add([0, -upper, 0], apply(turn, tip));
  // the tip offset p must point along the target; then roll about the target direction so the joint (upper segment's end) is as near the pole as it can be
  const dir = d > 0 ? scale(target, 1 / d) : unit(pole), R0 = rotBetween(unit(p), dir);
  const l0 = apply(R0, [0, -1, 0]), a = sub(l0, scale(dir, dot(l0, dir))), b = sub(pole, scale(dir, dot(pole, dir)));
  const roll = length(a) > EPS && length(b) > EPS ? Math.atan2(dot(dir, cross(a, b)), dot(a, b)) : 0;
  const R = mul(rotAbout(dir, roll), R0), rot = eulerOf(R);
  if (kind === "arm" && apply(R, [0, -1, 0])[2] > SHOULDER_BACK) flags.push("shoulder_back");
  const reached = apply(R, p);
  return {rot, flex, miss: length(sub(reached, target)), flags};
}

/**
 * Pure function. Aims an arm so that the grip (or any point of the forearm: `tip`) lands on `target`.
 *
 * @param {object} rig - rigOfParts @param {"L"|"R"} side
 * @param {{target: number[], body?: number[], drop?: number, tip?: number[]}} o - target: a point in the root frame; body: node rotation of the torso (default upright); drop: blocks the hips are sunk; tip: a point of the forearm from the elbow (default the grip)
 * @returns {{rot: number[], flex: number, miss: number, flags: string[], ok: boolean}} rot: node rotation of the upper arm; flex: elbow bend; ok: nothing flagged
 * @example const rig = {hipY: 0.4, shoulder: {L: [-0.32, 0.4, 0], R: [0.32, 0.4, 0]}, upper: 0.17, grip: [0, -0.16, 0]}; solveArm(rig, "R", {target: [0.32, 0.47, 0]}).ok // true (the hand where it hangs)
 */
export function solveArm(rig, side, {target, body = [0, 0, 0], drop = 0, tip = rig.grip}) {
  const local = apply(transpose(eulerMatrix(body)), sub(target, [0, rig.hipY - drop, 0])), got = solveChain({kind: "arm", upper: rig.upper, tip, target: sub(local, rig.shoulder[side]), pole: polePointing("arm", side)});
  return {...got, ok: !got.flags.length};
}

/**
 * Pure function. Aims a leg so that the sole (or `tip`) lands on `target`.
 * @param {object} rig @param {"L"|"R"} side @param {{target: number[], drop?: number, tip?: number[]}} o - target: a point in the root frame; drop: blocks the hips are sunk
 * @returns {{rot: number[], flex: number, miss: number, flags: string[], ok: boolean}} rot: node rotation of the thigh; flex: knee bend
 * @example const rig = {hip: {L: [-0.13, 0.4, 0], R: [0.13, 0.4, 0]}, thigh: 0.2, sole: [0, -0.2, 0]}; solveLeg(rig, "L", {target: [-0.13, 0, 0]}).flex // 0 (standing: straight)
 * @example const rig = {hip: {L: [-0.13, 0.4, 0], R: [0.13, 0.4, 0]}, thigh: 0.2, sole: [0, -0.2, 0]}; solveLeg(rig, "L", {target: [-0.13, 0, -0.1], drop: 0.06}).flex > 0 // true (hips sunk: the knee bends)
 */
export function solveLeg(rig, side, {target, drop = 0, tip = rig.sole}) {
  const got = solveChain({kind: "leg", upper: rig.thigh, tip, target: sub(target, hipAt(rig, side, drop)), pole: polePointing("leg", side)});
  return {...got, ok: !got.flags.length};
}

/** Pure function. The pole of a limb kind on a side (the x sign follows the side). @example polePointing("arm", "L")[0] // -0.35 */
export function polePointing(kind, side) { const [x, y, z] = POLE[kind]; return [x * SIDE[side], y, z]; }
