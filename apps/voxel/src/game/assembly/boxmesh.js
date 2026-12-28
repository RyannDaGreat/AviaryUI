/**
 * Boxes as chunk-shader geometry: a batch of axis-aligned boxes drawn with one of the renderer's chunk materials, so chain links, propellers
 * and other parts that are not blocks look like blocks (same textures, shadows, fog and light). The batch can be refilled every frame.
 */
import * as THREE from "three";
import {tileLayer} from "../blocks.js";
import {cellWord, packVertexLight} from "../rgblight.js";

/** Vertices and indices of one box: six quads. */
const VERTS_PER_BOX = 24, INDICES_PER_BOX = 36;
/** Light written into every vertex (levels 0..15): parts are lit like open sky; the shader still adds sun, shadows and dynamic lights. */
const SKY_LEVEL = 13.5, NO_BLOCK_LIGHT = 0, NO_EDGE = 255;
/** Shade of each face (+x, -x, +y, -y, +z, -z), the same numbers the mesher writes. */
const FACE_SHADE = [0.8, 0.8, 1, 0.5, 0.9, 0.9];

export {tileLayer}; // Query. Texture layer of a tile name (blocks.js): throws for a name that is not a tile.

export class BoxBatch {
  /**
   * @param {number} capacity - most boxes the batch holds
   * @param {THREE.Material} material - a chunk material (renderer.opaqueMaterial)
   */
  constructor(capacity, material) {
    this.capacity = capacity; this.count = 0;
    this.pos = new Float32Array(capacity * VERTS_PER_BOX * 3);
    this.uvw = new Float32Array(capacity * VERTS_PER_BOX * 3);
    const lt = new Uint8Array(capacity * VERTS_PER_BOX * 4), ed = new Uint8Array(capacity * VERTS_PER_BOX * 4).fill(NO_EDGE);
    const idx = new Uint32Array(capacity * INDICES_PER_BOX);
    for (let b = 0; b < capacity; b++) for (let f = 0; f < 6; f++) {
      const v = (b * 6 + f) * 4, i = (b * 6 + f) * 6;
      idx.set([v, v + 1, v + 2, v, v + 2, v + 3], i);
      for (let k = 0; k < 4; k++) packVertexLight(lt, (v + k) * 4, cellWord(SKY_LEVEL, NO_BLOCK_LIGHT), FACE_SHADE[f]);
    }
    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3); this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.uvwAttr = new THREE.BufferAttribute(this.uvw, 3); this.uvwAttr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute("position", this.posAttr);
    this.geo.setAttribute("uvw", this.uvwAttr);
    this.geo.setAttribute("lt", new THREE.BufferAttribute(lt, 4, true));
    this.geo.setAttribute("ed", new THREE.BufferAttribute(ed, 4, false));
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geo, material);
    this.mesh.frustumCulled = false; // boxes move every frame and the batch spans a long chain: culling by a stale sphere would hide it
  }

  /** Command. Empties the batch. */
  clear() { this.count = 0; }

  /**
   * Command. Adds a box.
   * @param {number[]} min - [x, y, z]
   * @param {number[]} max - [x, y, z]
   * @param {number} layer - tile layer (see `tileLayer`)
   * @returns {boolean} false when the batch is full
   */
  add(min, max, layer) {
    if (this.count >= this.capacity) return false;
    const base = this.count * VERTS_PER_BOX;
    for (let f = 0; f < 6; f++) {
      const axis = f >> 1, positive = (f & 1) === 0, u = (axis + 1) % 3, v = (axis + 2) % 3;
      const d = positive ? max[axis] : min[axis];
      // corners in the order (u0,v0) (u1,v0) (u1,v1) (u0,v1), reversed for faces that look toward -axis
      const corners = [[min[u], min[v]], [max[u], min[v]], [max[u], max[v]], [min[u], max[v]]];
      if (!positive) corners.reverse();
      for (let k = 0; k < 4; k++) {
        const o = (base + f * 4 + k) * 3, p = [0, 0, 0];
        p[axis] = d; p[u] = corners[k][0]; p[v] = corners[k][1];
        this.pos.set(p, o);
        this.uvw[o] = corners[k][0] - min[u]; this.uvw[o + 1] = corners[k][1] - min[v]; this.uvw[o + 2] = layer;
      }
    }
    this.count++;
    return true;
  }

  /**
   * Command. Adds a box turned any way: a centre, three unit axes at right angles (right handed: axes[0] x axes[1] = axes[2]) and the half size along each. The texture repeats once
   * per block along every edge, as on an axis-aligned box.
   * @param {number[]} centre - [x, y, z]
   * @param {number[][]} axes - three unit vectors
   * @param {number[]} half - half sizes along the three axes
   * @param {number} layer - tile layer (see `tileLayer`)
   * @returns {boolean} false when the batch is full
   */
  addOriented(centre, axes, half, layer) {
    if (this.count >= this.capacity) return false;
    const base = this.count * VERTS_PER_BOX;
    for (let f = 0; f < 6; f++) {
      const axis = f >> 1, positive = (f & 1) === 0, u = (axis + 1) % 3, v = (axis + 2) % 3;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; // signs along u and v, in the order of `add`
      if (!positive) corners.reverse();
      const face = positive ? half[axis] : -half[axis];
      for (let k = 0; k < 4; k++) {
        const o = (base + f * 4 + k) * 3, [su, sv] = corners[k];
        for (let d = 0; d < 3; d++) this.pos[o + d] = centre[d] + axes[axis][d] * face + axes[u][d] * su * half[u] + axes[v][d] * sv * half[v];
        this.uvw[o] = (su + 1) * half[u]; this.uvw[o + 1] = (sv + 1) * half[v]; this.uvw[o + 2] = layer;
      }
    }
    this.count++;
    return true;
  }

  /** Command. Sends the filled boxes to the GPU. */
  upload() {
    this.geo.setDrawRange(0, this.count * INDICES_PER_BOX);
    this.posAttr.needsUpdate = true; this.uvwAttr.needsUpdate = true;
  }

  /** Command. Frees the geometry. */
  dispose() { this.geo.dispose(); }
}
