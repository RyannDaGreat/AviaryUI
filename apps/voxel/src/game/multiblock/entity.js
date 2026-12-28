/**
 * Moving boxes as chunk-shader geometry: while a door swings, a garage door rolls or a revolving door turns, its parts are not in the chunk mesh
 * (the cells hold the `mb_moving` stand-in) and are drawn here instead with the renderer's own chunk materials, so textures, light, shadows and
 * fog match the blocks. One batch for opaque and one for blended tiles, refilled every frame.
 */
import * as THREE from "three";
import {SHADOW_LAYER} from "../shaders/shadow.js";
import {cellWord, packVertexLight} from "../rgblight.js";
import {farToNear} from "../blendsort.js";

/** Render layer of blended meshes (render.js `WATER_LAYER`; the water pass draws them to find what lies behind). */
const WATER_LAYER = 2;
/** Quads the batch holds before it grows; doubling steps after that. */
const START_QUADS = 256;
/** No soft block edge (the `ed` attribute value the mesher writes for a quad without one). */
const NO_EDGE = 255;
/** Face brightness by world face index (+x, -x, +y, -y, +z, -z); the same numbers the mesher uses. */
const SHADE = [0.8, 0.8, 1, 0.5, 0.9, 0.9];
/** Light bytes: light level 0..15 to 0..255. */

/** One dynamic mesh of quads drawn with a chunk material. */
export class QuadBatch {
  /**
   * @param {import("../render.js").Renderer} renderer
   * @param {boolean} blend - blended tiles (glass, paper) instead of opaque and cutout ones
   */
  constructor(renderer, blend) {
    this.renderer = renderer; this.blend = blend;
    this.cap = START_QUADS; this.count = 0;
    this.geo = new THREE.BufferGeometry();
    this.alloc();
    this.mesh = new THREE.Mesh(this.geo, blend ? renderer.blendMaterial : renderer.opaqueMaterial);
    this.mesh.frustumCulled = false; // parts move every frame and the batch spans several places
    if (blend) { this.mesh.layers.enable(WATER_LAYER); this.mesh.renderOrder = 1; renderer.blendMeshes.add(this.mesh); } else this.mesh.layers.enable(SHADOW_LAYER);
    renderer.scene.add(this.mesh);
  }

  /** Command. (Re)allocates the arrays for `cap` quads, keeping what was written. */
  alloc() {
    const v = this.cap * 4, old = this.pos;
    const pos = new Float32Array(v * 3), uvw = new Float32Array(v * 3), lt = new Uint8Array(v * 4), ed = new Uint8Array(v * 4).fill(NO_EDGE), idx = new Uint32Array(this.cap * 6);
    if (old) { pos.set(this.pos); uvw.set(this.uvw); lt.set(this.lt); }
    for (let q = 0; q < this.cap; q++) idx.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);
    this.pos = pos; this.uvw = uvw; this.lt = lt;
    this.centres = new Float32Array(this.cap * 3); this.keys = new Float64Array(this.cap); this.order = new Uint32Array(this.cap); // scratch of the far-to-near sort (blended batch)
    this.posAttr = new THREE.BufferAttribute(pos, 3); this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.uvwAttr = new THREE.BufferAttribute(uvw, 3); this.uvwAttr.setUsage(THREE.DynamicDrawUsage);
    this.ltAttr = new THREE.BufferAttribute(lt, 4, true); this.ltAttr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute("position", this.posAttr); this.geo.setAttribute("uvw", this.uvwAttr); this.geo.setAttribute("lt", this.ltAttr);
    this.geo.setAttribute("ed", new THREE.BufferAttribute(ed, 4, false));
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1).setUsage(THREE.DynamicDrawUsage));
  }

  /** Command. Starts a frame: forgets every quad. */
  begin() { this.count = 0; }

  /**
   * Command. Adds a quad. Corners are in the order the index buffer expects: (u0,v0) (u1,v0) (u1,v1) (u0,v1) for a face that looks toward +axis,
   * reversed for -axis (see `addBox`).
   *
   * @param {number[][]} p - four world points
   * @param {number[][]} uv - four [s, t] in tile units
   * @param {number} layer - tile layer
   * @param {number} sky - sky light 0..15
   * @param {number} rgb - block light, packed r << 8 | g << 4 | b (levels 0..15)
   * @param {number} shade - face brightness 0..1
   */
  quad(p, uv, layer, sky, rgb, shade) {
    const word = cellWord(sky, rgb);
    if (this.count >= this.cap) { this.cap *= 2; this.alloc(); }
    for (let k = 0; k < 4; k++) {
      const n = this.count * 4 + k;
      this.pos.set(p[k], n * 3); this.uvw[n * 3] = uv[k][0]; this.uvw[n * 3 + 1] = uv[k][1]; this.uvw[n * 3 + 2] = layer;
      packVertexLight(this.lt, n * 4, word, shade);
    }
    this.count++;
  }

  /**
   * Command. BLEND ORDER: puts the quads in drawing order far to near for an eye (the index buffer is the pattern of quad k = vertices 4k..4k+3, re-written in sorted order), and
   * points the mesh's bounding sphere at the quads so three.js orders this batch among the other blended meshes by where its quads are (its quads span every moving part, so that is one centre for all of them).
   * @param {{x: number, y: number, z: number}} eye - camera position, world blocks
   */
  sortFarToNear(eye) {
    const n = this.count, p = this.pos, c = this.centres;
    let sx = 0, sy = 0, sz = 0;
    for (let q = 0; q < n; q++) for (let k = 0; k < 3; k++) { const m = (p[q * 12 + k] + p[q * 12 + 3 + k] + p[q * 12 + 6 + k] + p[q * 12 + 9 + k]) / 4; c[q * 3 + k] = m; if (k === 0) sx += m; else if (k === 1) sy += m; else sz += m; }
    farToNear(c.subarray(0, n * 3), eye, this.keys, this.order); // only the n quads of this frame: farToNear counts items by the array length, and the scratch holds `cap` (a longer array sorted stale quads in and drew them instead of the real ones, so a glass door vanished)
    const idx = this.geo.index.array;
    for (let k = 0, v, o; k < n; k++) { v = this.order[k] * 4; o = k * 6; idx[o] = v; idx[o + 1] = v + 1; idx[o + 2] = v + 2; idx[o + 3] = v; idx[o + 4] = v + 2; idx[o + 5] = v + 3; }
    this.geo.index.needsUpdate = true;
    const centre = new THREE.Vector3(sx / n, sy / n, sz / n);
    let radius = 0; for (let q = 0; q < n; q++) radius = Math.max(radius, Math.hypot(c[q * 3] - centre.x, c[q * 3 + 1] - centre.y, c[q * 3 + 2] - centre.z));
    this.geo.boundingSphere = new THREE.Sphere(centre, radius + 1);
  }

  /** Command. Ends a frame: sends the quads to the GPU (a blended batch has them in drawing order first). */
  end() {
    if (this.blend && this.count > 0) this.sortFarToNear(this.renderer.camera.position);
    this.geo.setDrawRange(0, this.count * 6);
    this.posAttr.needsUpdate = true; this.uvwAttr.needsUpdate = true; this.ltAttr.needsUpdate = true;
  }

  /** Command. Removes the mesh and frees the buffers. */
  dispose() {
    this.renderer.scene.remove(this.mesh);
    this.renderer.blendMeshes.delete(this.mesh);
    this.geo.dispose();
  }
}

/**
 * Pure function. The tile coordinates (s, t) the mesher writes for a point on a face that looks along `axis`: x faces (z, -y), y faces (x, z), z faces (x, -y).
 *
 * @param {number} axis - 0 x, 1 y, 2 z
 * @param {number[]} p - [x, y, z] in the rest pose
 * @returns {number[]} [s, t]
 *
 * @example tileCoords(2, [3.25, 5, 7]) // [3.25, -5]
 */
export const tileCoords = (axis, p) => (axis === 0 ? [p[2], -p[1]] : axis === 1 ? [p[0], p[2]] : [p[0], -p[1]]);

/**
 * Command. Adds the six faces of a box to a batch. The box is given at rest (axis aligned, world blocks); `move` carries every corner to where it is
 * now, so the faces turn with the box and the tiles keep their place on it. Faces are texture-mapped from the rest pose, like the chunk mesh.
 *
 * @param {QuadBatch} batch
 * @param {number[]} b - rest box [x0, y0, z0, x1, y1, z1] in world blocks
 * @param {number[]} layers - six tile layers in world face order (+x -x +y -y +z -z)
 * @param {(p: number[]) => number[]} move - rest point to current point
 * @param {{sky: number, rgb: number, tShift?: number}} o - light of the place (sky 0..15, block light packed r << 8 | g << 4 | b); tShift moves the tile down (t) by that many tiles (rolling shutters)
 */
export function addBox(batch, b, layers, move, o) {
  for (let face = 0; face < 6; face++) {
    const axis = face >> 1, positive = (face & 1) === 0, uAx = (axis + 1) % 3, vAx = (axis + 2) % 3;
    const d = positive ? b[axis + 3] : b[axis], u0 = b[uAx], u1 = b[uAx + 3], v0 = b[vAx], v1 = b[vAx + 3];
    const rest = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => { const p = [0, 0, 0]; p[axis] = d; p[uAx] = u; p[vAx] = v; return p; });
    const order = positive ? [0, 1, 2, 3] : [0, 3, 2, 1];
    const pts = order.map(k => rest[k]);
    batch.quad(pts.map(move), pts.map(p => { const [s, t] = tileCoords(axis, p); return [s, t + (o.tShift ?? 0)]; }), layers[face], o.sky, o.rgb, SHADE[face]);
  }
}
