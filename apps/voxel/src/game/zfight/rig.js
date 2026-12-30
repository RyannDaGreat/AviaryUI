/**
 * Rig boxes: the oriented boxes of a creature part list (animals.js `part(...)` rows: name, parent, size, pivot, offset, hex, plus `rot`, `deco`, `glow`, `hidden`), in a pose,
 * for the z-fight detector (detect.js). Mirrors how mobs.js buildModel hangs a model: a part is a node at `pivot` in its parent, turned by `rot` (and by the pose), with its
 * box centred `offset` from the node. A `deco` box (people/designer.js) is baked into its host's mesh: it sits at `pivot` in the host's frame and turns with it.
 */
import {aabb} from "./detect.js";
import {WAVE_RAISE, WAVE_SWAY, THRUST_RAISE} from "../people/gesture.js";

/** Pure function. Rotation matrix (columns = the rotated x, y, z axes) of three.js Euler order "XYZ" (Object3D default, what mobs.js `set` uses). @example eulerXYZ([0, 0, 0]) // [[1, 0, 0], [0, 1, 0], [0, 0, 1]] */
export function eulerXYZ([x, y, z]) {
  const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  // R = Rx * Ry * Rz, written as three.js Matrix4.makeRotationFromEuler does for order XYZ; the rows below are its columns
  return [[c * e, a * f + b * d * e, b * f - a * d * e], [-c * f, a * e - b * d * f, b * e + a * d * f], [d, -b * c, a * c]];
}

/** Pure function. Applies a matrix given by its columns to a vector. @example applyAxes([[0, 1, 0], [-1, 0, 0], [0, 0, 1]], [1, 0, 0]) // [0, 1, 0] */
export const applyAxes = (axes, v) => [0, 1, 2].map(k => axes[0][k] * v[0] + axes[1][k] * v[1] + axes[2][k] * v[2]);

/** Pure function. Product of two rotations given by columns: the columns of A * B. */
const mulAxes = (A, B) => B.map(col => applyAxes(A, col));

/**
 * Pure function. The oriented boxes of a part list in a pose.
 *
 * @param {object[]} parts - parent first; the root is implicit (identity at the origin)
 * @param {Record<string, number[]>} [pose] - part name -> [rx, ry, rz] that replaces the node's rest rotation
 * @returns {object[]} oriented boxes `{id, c, axes, half, look, host}`; `look` = colour and material, `host` = the part a deco is baked into
 * @example rigBoxes([{name: "body", parent: "root", size: [1, 2, 1], pivot: [0, 1, 0], offset: [0, 1, 0], hex: "#ff0000"}])[0].c // [0, 2, 0]
 * @example rigBoxes([{name: "arm", parent: "root", size: [1, 2, 1], pivot: [0, 0, 0], offset: [0, -1, 0], hex: "#ff0000"}], {arm: [Math.PI, 0, 0]})[0].c.map(v => Math.round(v)) // [0, 1, 0]
 */
export function rigBoxes(parts, pose = {}) {
  const node = new Map([["root", {c: [0, 0, 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]]}]]), boxes = [];
  for (const p of parts) {
    const up = node.get(p.parent);
    if (!up) throw new Error(`rigBoxes: part ${p.name} has parent ${p.parent}, which is not listed before it`);
    const rot = p.deco ? null : pose[p.name] ?? p.rot ?? null;
    const axes = rot ? mulAxes(up.axes, eulerXYZ(rot)) : up.axes;
    const origin = applyAxes(up.axes, p.pivot).map((v, k) => v + up.c[k]);
    node.set(p.name, {c: origin, axes});
    const c = applyAxes(axes, p.offset).map((v, k) => v + origin[k]);
    boxes.push({...aabb(p.name, c, p.size, `${p.hex}|${p.mat ?? ""}`, {host: p.deco ? p.parent : p.name, src: p.src}), axes, skip: !!p.hidden || !!p.bare}); // a bare part (the hat) has no box of its own, only what is worn on it
  }
  return boxes;
}

/** Largest limb swing of a walk (radians): mobs.js animate clamps `speedNow * 0.35` to 0.9. */
export const WALK_SWING = 0.9;

/**
 * Pure function. Poses of a walk cycle for a part list, the way mobs.js animate swings the limbs: two-legged (legL, legR, arms at 0.8) and four-legged (diagonal pairs). A list with
 * none of those limbs has no walk poses. Three poses: stride one way, the other way, and half way.
 *
 * @param {object[]} parts
 * @returns {Record<string, number[]>[]}
 * @example walkPoses([{name: "legL"}, {name: "legR"}])[0] // {legL: [0.9, 0, 0], legR: [-0.9, 0, 0]}
 * @example walkPoses([{name: "body"}]) // []
 */
export function walkPoses(parts) {
  const has = n => parts.some(p => p.name === n);
  const gaits = [
    {legL: 1, legR: -1, armL: -0.8, armR: 0.8},
    {legFL: 1, legBR: 1, legFR: -1, legBL: -1},
  ].map(g => Object.fromEntries(Object.entries(g).filter(([n]) => has(n)))).filter(g => Object.keys(g).length);
  return gaits.length ? [1, -1, 0.5].map(s => Object.assign({}, ...gaits.map(g => Object.fromEntries(Object.entries(g).map(([n, k]) => [n, [k * s * WALK_SWING, 0, 0]]))))) : [];
}

/**
 * Right-arm poses of a person that are not part of the walk (mobs.js animate, people/gesture.js): the greeting wave (raised, swaying) and the spear thrust. A raised arm swings past the head.
 * @example ARM_POSES.length // 4
 */
export const ARM_POSES = [WAVE_RAISE + WAVE_SWAY, WAVE_RAISE, WAVE_RAISE - WAVE_SWAY, THRUST_RAISE].map(rx => ({armR: [rx, 0, 0]}));

/**
 * Pure function. The raised-arm poses (ARM_POSES) for a part list that has a right arm, else none.
 * @example armPoses([{name: "armR"}]).length // 4
 * @example armPoses([{name: "body"}]) // []
 */
export const armPoses = parts => parts.some(p => p.name === "armR") ? ARM_POSES : [];
