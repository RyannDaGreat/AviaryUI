/**
 * The tide surface: one flat mesh at the tide level, drawn with the chunk shader's own water look (same material code and uniforms as the
 * water blocks, so it reflects, refracts and swells like the sea), and a mask texture that hides it wherever something roofs a column.
 *
 * Mask: one texel per block column (x, z), wrapped (texel = x mod S, z mod S, S a power of two at least the loaded width), holding the y
 * of the column's highest light-blocking block plus one (column.js `opaqueTop`), 0 where nothing blocks. The water shows over a column
 * only while that is at or under the surface. Loaded columns write their 16 x 16 texels when they become ready, a block edit writes one,
 * and the texture is uploaded at most every MASK_UPLOAD_SECONDS while anything changed.
 *
 * Mesh: a grid fine near the eye and coarse far away (per-vertex values such as the fog distance stay right), recentred in steps of
 * SNAP blocks so its vertices always land on the same world points (nothing swims when it moves).
 */
import {requireFinite} from "../../finite.js";
import * as THREE from "three";
import {CS} from "../../constants.js";
import {FACE_TILE, ID} from "../../blocks.js";
import {cellWord, packVertexLight} from "../../rgblight.js";
import {seaCode, SEA} from "../../waters/seas.js";

/** Grid line offsets from the mesh centre (blocks): every SNAP blocks near the eye, doubling outward to the far edge. */
const SNAP = 8, NEAR = 256, FAR = 8192;
/** Seconds between mask uploads while columns are loading or blocks change (an upload copies the whole texture). */
const MASK_UPLOAD_SECONDS = 0.25;
/** Depth (blocks) the tide's surface is drawn as: the tide is deep water, so it is dark and tinted like the open sea. */
const TIDE_DEPTH = 12;
/** The water surface's `ed` data (mesher.js layout): the Low Tide brine at TIDE_DEPTH (waters/seas.js seaCode), shore 254 = far from any shore, no flow (128, 128). */
const SEA_ED = [seaCode(SEA.brine, TIDE_DEPTH), 254, 128, 128];
/** Light of the surface (the chunk shader's `lt` bytes, rgblight.js): full sky light, no block light, no occlusion, full face shade. */
const OPEN_LT = new Uint8Array(4);
packVertexLight(OPEN_LT, 0, cellWord(15, 0), 1);
/** Camera layer of the water pass (render.js WATER_LAYER). */
const WATER_LAYER = 2;
/** Least mask size (texels). */
const MIN_MASK = 256;

/**
 * Pure function. Grid line offsets of the tide mesh: every `snap` blocks out to `near`, then doubling steps out to `far`, both signs.
 *
 * @param {number} snap @param {number} near @param {number} far
 * @returns {number[]} sorted offsets
 * @example gridLines(8, 16, 64) // [-64, -32, -16, -8, 0, 8, 16, 32, 64]
 */
export function gridLines(snap, near, far) {
  const half = [];
  for (let d = snap; d <= near; d += snap) half.push(d);
  for (let d = near * 2; d <= far; d *= 2) half.push(d);
  return [...half.map(d => -d).reverse(), 0, ...half];
}

/**
 * Pure function. Mask size for a view distance in columns: the next power of two that holds the loaded width.
 * @example maskSize(7) // 512
 * @example maskSize(32) // 2048
 */
export const maskSize = viewColumns => { requireFinite("maskSize", viewColumns); let s = MIN_MASK; while (s < (2 * viewColumns + 3) * CS) s *= 2; return s; };

/**
 * Pure function. Fragment shader of the tide surface: the chunk shader with a mask test at the top of main (discard over roofed columns).
 * @param {string} chunkFrag - the chunk fragment shader
 * @returns {string}
 * @example tideFragment("uniform float a;\nvoid main() {\n}").includes("uTideTop") // true
 */
export function tideFragment(chunkFrag) {
  const at = chunkFrag.indexOf("void main() {");
  if (at < 0) throw new Error("tide surface: the chunk fragment shader has no `void main() {` to patch");
  const head = "uniform sampler2D uTideTop;\nuniform float uTideSize;\n";
  const test = "\n  if (texture(uTideTop, (floor(vWorld.xz) + 0.5) / uTideSize).r * 255.0 > vWorld.y + 0.01) discard; // a roof over this column: no tide here\n";
  return chunkFrag.slice(0, at) + head + "void main() {" + test + chunkFrag.slice(at + "void main() {".length);
}

export class TideSurface {
  /**
   * @param {object} renderer - render.js Renderer (scene, blendMaterial, blendMeshes, uniforms)
   * @param {object} world - world.js World
   */
  constructor(renderer, world) {
    this.r = renderer; this.world = world; this.dirty = false; this.uploadClock = 0; this.level = 0;
    this.makeMask(maskSize(world.viewDistance));
    const blend = renderer.blendMaterial;
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: blend.vertexShader, fragmentShader: tideFragment(blend.fragmentShader),
      uniforms: {...blend.uniforms, uTideTop: {value: this.mask}, uTideSize: {value: this.size}}, defines: blend.defines,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.buildGeometry(), this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.matrixAutoUpdate = false;
    this.mesh.layers.enable(WATER_LAYER);
    renderer.scene.add(this.mesh); renderer.blendMeshes.add(this.mesh);
    world.on("ready", col => this.writeColumn(col));
    world.on("block", (x, y, z) => this.writeCell(x, z));
    for (const col of world.columns.values()) if (col.ready) this.writeColumn(col);
  }

  /** Command. (Re)creates the mask texture at a size. */
  makeMask(size) {
    this.mask?.dispose();
    this.size = size;
    this.data = new Uint8Array(size * size);
    this.mask = new THREE.DataTexture(this.data, size, size, THREE.RedFormat, THREE.UnsignedByteType);
    this.mask.wrapS = this.mask.wrapT = THREE.RepeatWrapping;
    this.mask.magFilter = this.mask.minFilter = THREE.NearestFilter;
    this.mask.generateMipmaps = false; this.mask.unpackAlignment = 1; this.mask.needsUpdate = true;
    if (this.material) { this.material.uniforms.uTideTop.value = this.mask; this.material.uniforms.uTideSize.value = size; }
  }

  /** Query. The geometry: the tide grid with the water block's vertex data (mesher.js layout). */
  buildGeometry() {
    const lines = gridLines(SNAP, NEAR, FAR), n = lines.length, verts = n * n;
    const pos = new Float32Array(verts * 3), uvw = new Float32Array(verts * 3), lt = new Uint8Array(verts * 4), ed = new Uint8Array(verts * 4);
    const layer = FACE_TILE[ID.water_8 * 6 + 2];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const v = j * n + i;
      pos.set([lines[i], 0, lines[j]], v * 3); uvw.set([lines[i], lines[j], layer], v * 3); lt.set(OPEN_LT, v * 4); ed.set(SEA_ED, v * 4);
    }
    const idx = new Uint32Array((n - 1) * (n - 1) * 6);
    let k = 0;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx.set([a, c, b, b, c, d], k); k += 6; // counter-clockwise seen from above: the top is the front face
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uvw", new THREE.BufferAttribute(uvw, 3));
    geo.setAttribute("lt", new THREE.BufferAttribute(lt, 4, true));
    geo.setAttribute("ed", new THREE.BufferAttribute(ed, 4, false));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    return geo;
  }

  /** Command. Writes a column's 16 x 16 mask texels from its opaque tops. */
  writeColumn(col) {
    const S = this.size - 1, x0 = col.cx * CS, z0 = col.cz * CS;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) this.data[((z0 + z) & S) * this.size + ((x0 + x) & S)] = Math.max(0, Math.min(255, col.opaqueTop[z * CS + x] + 1));
    this.dirty = true;
  }

  /** Command. Writes one column's texel after a block edit. */
  writeCell(x, z) {
    const col = this.world.column(x >> 4, z >> 4);
    if (!col) return;
    const S = this.size - 1;
    this.data[(z & S) * this.size + (x & S)] = Math.max(0, Math.min(255, col.opaqueTop[(z & 15) * CS + (x & 15)] + 1));
    this.dirty = true;
  }

  /**
   * Command. Places the surface at the tide level under the eye, follows the renderer's shader options, uploads the mask when due.
   * @param {number} dt - seconds
   * @param {number} level - tide level (world y)
   * @param {number[]} eye - camera position
   */
  update(dt, level, eye) {
    const blend = this.r.blendMaterial;
    if (this.material.defines !== blend.defines) { this.material.defines = blend.defines; this.material.needsUpdate = true; }
    if (maskSize(this.world.viewDistance) !== this.size) { this.makeMask(maskSize(this.world.viewDistance)); for (const col of this.world.columns.values()) if (col.ready) this.writeColumn(col); }
    this.uploadClock += dt;
    if (this.dirty && this.uploadClock >= MASK_UPLOAD_SECONDS) { this.mask.needsUpdate = true; this.dirty = false; this.uploadClock = 0; }
    this.level = level;
    this.mesh.position.set(Math.floor(eye[0] / SNAP) * SNAP, level, Math.floor(eye[2] / SNAP) * SNAP);
    this.mesh.updateMatrix();
  }

  /** Command. Removes the mesh and frees the GPU objects. */
  dispose() {
    this.r.scene.remove(this.mesh); this.r.blendMeshes.delete(this.mesh);
    this.mesh.geometry.dispose(); this.material.dispose(); this.mask.dispose();
  }
}
