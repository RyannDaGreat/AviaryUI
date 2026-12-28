/**
 * Boxes of a coaster's track in one merged geometry per kind of surface, with face normals, a baked gradient (a lit top, darker sides and underside, so a rail reads as a round-edged
 * beam) and the game's metal shading on the metal kinds (shaders/metalbasic.js: the sun's highlight and the sky's reflection on top of the baked colour). Used by trackmesh.js (the park's
 * and the older great coasters) and coasters/mesh.js (the newer styles), so the rails of every coaster are drawn one way.
 */
import * as THREE from "three";
import {metalizeBasic, setBasicMetal} from "../shaders/metalbasic.js";

/** Kind of surface that is not metal (timber): one of the keys of `newParts()`; the others are keys of textures/metals.js KINDS. */
export const MATT = "matt";
/** The kinds of surface a track is made of: bare steel (rails, plates, bolts, chain) and painted steel (ties, beams), and timber. */
export const SURFACES = ["steel", "painted", MATT];
/** Baked shade of a face as a share of the colour given: the top, the long sides (the two across, the two along), and the underside. */
const SHADE = {top: 1, across: 0.8, along: 0.9, under: 0.5};
/** The lower edge of a side face is this share of its upper edge: a vertical gradient on every side, so a beam looks rounded. */
const SIDE_FALL = 0.72;

/** Pure function. A fresh set of empty parts, one per surface. @example Object.keys(newParts()) // ["steel", "painted", "matt"] */
export const newParts = () => Object.fromEntries(SURFACES.map(k => [k, {pos: [], nor: [], col: [], idx: []}]));

/** Pure function. The cross product of two 3-vectors. @example cross3([1, 0, 0], [0, 1, 0]) // [0, 0, 1] */
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Command. Appends an oriented box to a part: 24 vertices (four per face, so each face has its own normal) and 12 triangles.
 * `axes` are three unit vectors [across (S), up (U), along (T)] of the track, `half` the half sizes along them, `rgb` the colour [r, g, b] in 0..1.
 *
 * @param {{pos: number[], nor: number[], col: number[], idx: number[]}} part
 * @param {number[]} c - centre [x, y, z] @param {number[][]} axes @param {number[]} half @param {number[]} rgb
 */
export function addBox(part, c, axes, half, rgb) {
  const handed = Math.sign(cross3(axes[0], axes[1]).reduce((s, v, k) => s + v * axes[2][k], 0)); // the track's (S, U, T) is a left-handed triple: keep every face's winding outward
  for (let a = 0; a < 3; a++) for (const sign of [-1, 1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3, flip = sign * handed < 0, base = part.pos.length / 3;
    const shade = a === 1 ? (sign > 0 ? SHADE.top : SHADE.under) : a === 0 ? SHADE.across : SHADE.along;
    for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      for (let k = 0; k < 3; k++) part.pos.push(c[k] + axes[a][k] * half[a] * sign + axes[u][k] * half[u] * du + axes[v][k] * half[v] * dv);
      part.nor.push(...axes[a].map(x => x * sign));
      const up = a === 1 ? 1 : (u === 1 ? du : dv) > 0 ? 1 : SIDE_FALL, k = shade * up;
      part.col.push(rgb[0] * k, rgb[1] * k, rgb[2] * k);
    }
    part.idx.push(...(flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map(i => base + i));
  }
}

/**
 * Command (builds GPU buffers). The mesh of a track: a group with one mesh per non-empty part, and its `setBright` (day light, 0..1, dims the baked colour and the metal's shine together).
 *
 * @param {ReturnType<typeof newParts>} parts
 * @returns {{mesh: THREE.Group, setBright: (k: number) => void, dispose: () => void}}
 */
export function buildTrackMesh(parts) {
  const group = new THREE.Group(), made = [];
  for (const [kind, part] of Object.entries(parts)) {
    if (!part.idx.length) continue;
    const geometry = new THREE.BufferGeometry(), material = metalizeBasic(new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide}));
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(part.pos, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(part.nor, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(part.col, 3));
    geometry.setIndex(part.idx);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false; // the box of a loop is large and the mesh is one piece
    group.add(mesh); made.push({kind, material, geometry});
  }
  const setBright = k => { for (const {kind, material} of made) { material.color.setScalar(k); setBasicMetal(material, kind === MATT ? null : kind, k); } };
  setBright(1);
  return {mesh: group, setBright, dispose: () => { for (const {material, geometry} of made) { geometry.dispose(); material.dispose(); } }};
}
