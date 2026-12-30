/**
 * The light volume: one RGBA8 3D texture around the player, one texel per block. Beams are splatted into it (a 3x3x3 kernel along
 * every segment); the chunk shader samples it next to each surface and adds the colour to the lighting. A moving mirror changes the
 * volume, never a chunk mesh, so it costs no remesh. Two accumulation layers: `frozen` (idle assemblies, rebuilt only when one thaws)
 * and `live` (everything else, rebuilt when a live beam changes). The window follows the player in steps.
 * One more layer: `flashes` (firework bursts, finds/bulblights.js). Alpha holds the flash share of a cell: the shader lets flash light
 * fall only where the sky is open (a burst does not light the inside of a house). The fairy light strings give block light instead
 * (finds/bulblights.js syncBulbLamps, called from `update`).
 */
import * as THREE from "three";
import {FIXED, BIN_COUNT} from "./constants.js";
import {binsToRgb, binsTotal} from "./beam.js";
import {beamBrightness} from "./ribbons.js";
import {bulbLights, flashLights, syncBulbLamps} from "../finds/bulblights.js";

/**
 * Window size in blocks. The texture is 1.2 MB and costs one upload when it changes; 80 x 48 x 80 covers the area a beam can
 * visibly light around the player (beyond that the ribbons carry the beam).
 */
export const VOL_SIZE = [80, 48, 80];
/** The window recentres when the player is farther than this from its middle (blocks; horizontal, vertical): a step, not every frame. */
const RECENTRE_DIST = [14, 10];
/** Samples per block along a segment; 2 keeps every cell on the line covered even on diagonals. */
const SAMPLES_PER_BLOCK = 2;
/** Light added per sample at the kernel centre (0..1 per channel, before the 8-bit clamp). */
const SAMPLE_GAIN = 0.34;
/** Light a firework flash adds per unit of its colour at the burst (0..1 per channel, before the 8-bit clamp); it falls off over the flash radius. */
const FLASH_GAIN = 1.0;
/** Brightness steps of a flash's square light pool (the owner rule: glows are pixel-stepped squares, not smooth discs). */
const FLASH_POOL_STEPS = 4;
/** Weight of a kernel cell by its Manhattan distance from the centre: centre, face, edge, corner. */
const KERNEL_WEIGHT = [1, 0.45, 0.2, 0.1];

/**
 * Pure function. The smallest box (inclusive cell corners) holding two boxes; null boxes are empty.
 *
 * @param {{lo: number[], hi: number[]}|null} a
 * @param {{lo: number[], hi: number[]}|null} b
 * @returns {{lo: number[], hi: number[]}|null}
 *
 * @example unionBox({lo: [0, 0, 0], hi: [2, 2, 2]}, {lo: [5, 1, 1], hi: [6, 3, 1]}) // {lo: [0, 0, 0], hi: [6, 3, 2]}
 * @example unionBox(null, {lo: [1, 1, 1], hi: [2, 2, 2]}) // {lo: [1, 1, 1], hi: [2, 2, 2]}
 */
export function unionBox(a, b) {
  if (!a || !b) return a ?? b;
  return {lo: a.lo.map((v, i) => Math.min(v, b.lo[i])), hi: a.hi.map((v, i) => Math.max(v, b.hi[i]))};
}

/**
 * Pure function. Origin of a window (the lowest corner, in blocks) around a point, aligned so recentring moves it in whole steps.
 *
 * @param {number[]} centre - [x, y, z] in blocks
 * @param {number[]} size - window size
 * @returns {number[]}
 *
 * @example windowOrigin([100.4, 60, -3], [80, 48, 80]) // [60, 36, -43]
 */
export const windowOrigin = (centre, size) => centre.map((c, i) => Math.floor(c) - size[i] / 2);

/**
 * Pure function. Whether a point is far enough from the middle of a window that the window should move.
 *
 * @example needsRecentre([100, 60, 0], [60, 36, -40], [80, 48, 80]) // false (the window middle is [100, 60, 0])
 * @example needsRecentre([130, 60, 0], [60, 36, -40], [80, 48, 80]) // true
 */
export const needsRecentre = (p, origin, size) => {
  const dx = p[0] - (origin[0] + size[0] / 2), dy = p[1] - (origin[1] + size[1] / 2), dz = p[2] - (origin[2] + size[2] / 2);
  return Math.hypot(dx, dz) > RECENTRE_DIST[0] || Math.abs(dy) > RECENTRE_DIST[1];
};

/**
 * Pure function. Light share of a firework flash at a Chebyshev distance: falls from 1 at the burst to 0 at the radius, in FLASH_POOL_STEPS
 * flat steps, so the light pool on the ground is a stepped square.
 *
 * @param {number} far - Chebyshev distance in blocks
 * @param {number} radius - flash radius in blocks
 * @returns {number} 0..1
 *
 * @example flashPool(0, 40) // 1
 * @example flashPool(25, 40) // 0.5 (1 - 25 / 40 = 0.375, up to the next of 4 steps)
 * @example flashPool(40, 40) // 0
 */
export const flashPool = (far, radius) => Math.ceil(Math.max(0, 1 - far / radius) * FLASH_POOL_STEPS) / FLASH_POOL_STEPS;

export class LightVolume {
  /** @param {object} uniforms - the renderer's shared uniform objects (uBeamVol, uVolOriginWorld, uVolSize, uBeamGain are written) */
  constructor(uniforms) {
    this.uniforms = uniforms;
    const [w, h, d] = VOL_SIZE;
    this.cells = w * h * d;
    this.frozen = new Float32Array(this.cells * 3);
    this.live = new Float32Array(this.cells * 3);
    this.flashes = new Float32Array(this.cells * 3); // firework flashes (finds/bulblights.js flashLights)
    this.flashesUsed = false;
    this.bytes = new Uint8Array(this.cells * 4);
    this.texture = new THREE.Data3DTexture(this.bytes, w, h, d);
    this.texture.format = THREE.RGBAFormat;
    this.texture.type = THREE.UnsignedByteType;
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.wrapS = this.texture.wrapT = this.texture.wrapR = THREE.ClampToEdgeWrapping;
    this.texture.unpackAlignment = 1;
    this.origin = [0, 0, 0];
    this.placed = false;
    this.seen = {live: -1, frozen: -1, bulbs: -1, flashes: -1};
    /** The fairy light strings last handed to the world as lamps (finds/bulblights.js syncBulbLamps), and that world. */
    this.sentBulbs = new Map(); this.bulbWorld = null;
    /** Cells each layer wrote to since it was cleared (inclusive corners), or null when it holds nothing: a rebuild clears and mixes only these. */
    this.boxes = {frozen: null, live: null};
    this.empty = true;
    uniforms.uBeamVol.value = this.texture;
    uniforms.uVolSize.value.set(w, h, d);
  }

  /** Command. Adds one segment into a layer and grows `box` ({lo, hi} cell corners) over the cells it wrote. */
  splatSegment(layer, box, p0, p1, c0, c1) {
    const [w, h, d] = VOL_SIZE, [ox, oy, oz] = this.origin;
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    const n = Math.max(1, Math.ceil(len * SAMPLES_PER_BLOCK));
    for (let s = 0; s <= n; s++) {
      const t = s / n;
      const x = Math.floor(p0[0] + (p1[0] - p0[0]) * t) - ox, y = Math.floor(p0[1] + (p1[1] - p0[1]) * t) - oy, z = Math.floor(p0[2] + (p1[2] - p0[2]) * t) - oz;
      if (x < -1 || y < -1 || z < -1 || x > w || y > h || z > d) continue;
      const k = SAMPLE_GAIN / SAMPLES_PER_BLOCK;
      const r = (c0[0] + (c1[0] - c0[0]) * t) * k, g = (c0[1] + (c1[1] - c0[1]) * t) * k, b = (c0[2] + (c1[2] - c0[2]) * t) * k;
      for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const cx = x + dx, cy = y + dy, cz = z + dz;
        if (cx < 0 || cy < 0 || cz < 0 || cx >= w || cy >= h || cz >= d) continue;
        const wt = KERNEL_WEIGHT[Math.abs(dx) + Math.abs(dy) + Math.abs(dz)], i = ((cz * h + cy) * w + cx) * 3;
        layer[i] += r * wt; layer[i + 1] += g * wt; layer[i + 2] += b * wt;
        if (cx < box.lo[0]) box.lo[0] = cx; if (cy < box.lo[1]) box.lo[1] = cy; if (cz < box.lo[2]) box.lo[2] = cz;
        if (cx > box.hi[0]) box.hi[0] = cx; if (cy > box.hi[1]) box.hi[1] = cy; if (cz > box.hi[2]) box.hi[2] = cz;
      }
    }
  }

  /**
   * Command. Clears the flash layer and splats every firework flash into it: a square pool (Chebyshev distance) whose light falls off
   * over the flash radius in FLASH_POOL_STEPS steps.
   */
  rebuildFlashes() {
    const [w, h, d] = VOL_SIZE, [ox, oy, oz] = this.origin, layer = this.flashes;
    layer.fill(0);
    this.flashesUsed = false;
    for (const [px, py, pz, r, g, b, radius] of flashLights.list) {
      const x = Math.floor(px) - ox, y = Math.floor(py) - oy, z = Math.floor(pz) - oz, R = Math.ceil(radius);
      const x0 = Math.max(0, x - R), x1 = Math.min(w - 1, x + R), y0 = Math.max(0, y - R), y1 = Math.min(h - 1, y + R), z0 = Math.max(0, z - R), z1 = Math.min(d - 1, z + R);
      for (let cz = z0; cz <= z1; cz++) for (let cy = y0; cy <= y1; cy++) {
        const far = Math.max(Math.abs(cz - z), Math.abs(cy - y));
        for (let cx = x0, i = ((cz * h + cy) * w + x0) * 3; cx <= x1; cx++, i += 3) {
          const wt = flashPool(Math.max(far, Math.abs(cx - x)), radius) * FLASH_GAIN;
          if (wt <= 0) continue;
          layer[i] += r * wt; layer[i + 1] += g * wt; layer[i + 2] += b * wt;
          this.flashesUsed = true;
        }
      }
    }
  }

  /**
   * Command. Clears the cells a layer wrote last time (not the whole layer) and splats polylines into it.
   *
   * @param {"frozen"|"live"} name
   * @param {Float32Array} layer
   * @param {object[]} polylines
   * @returns {{lo: number[], hi: number[]}|null} cells touched by the old or the new content: what the next mix must cover
   */
  rebuildLayer(name, layer, polylines) {
    const old = this.boxes[name], [w, h] = VOL_SIZE;
    if (old) for (let z = old.lo[2]; z <= old.hi[2]; z++) for (let y = old.lo[1]; y <= old.hi[1]; y++) { const i = ((z * h + y) * w + old.lo[0]) * 3; layer.fill(0, i, i + (old.hi[0] - old.lo[0] + 1) * 3); }
    const box = {lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity]};
    for (const l of polylines) {
      const at = (arr, i) => arr.subarray(i * BIN_COUNT, i * BIN_COUNT + BIN_COUNT);
      const point = i => [l.pts[i * 3] / FIXED, l.pts[i * 3 + 1] / FIXED, l.pts[i * 3 + 2] / FIXED];
      const colour = (bins, i) => { const b = at(bins, i), c = binsToRgb(b), k = beamBrightness(binsTotal(b)) / 255; return [c[0] * k, c[1] * k, c[2] * k]; };
      for (let i = 0; i + 1 < l.n; i++) this.splatSegment(layer, box, point(i), point(i + 1), colour(l.bo, i), colour(l.bi, i + 1));
    }
    this.boxes[name] = box.lo[0] === Infinity ? null : box;
    return unionBox(old, this.boxes[name]);
  }

  /**
   * Command. Mixes the layers into the texture bytes over a box of cells (the whole window when null).
   * @param {{lo: number[], hi: number[]}|null} box - cells whose layers changed
   */
  compose(box = null) {
    const f = this.frozen, l = this.live, fl = this.flashes, out = this.bytes, [w, h, d] = VOL_SIZE;
    const lo = box ? box.lo : [0, 0, 0], hi = box ? box.hi : [w - 1, h - 1, d - 1];
    for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) {
      for (let x = lo[0], c = (z * h + y) * w + lo[0]; x <= hi[0]; x++, c++) {
        const i = c * 3, o = c * 4;
        const r = f[i] + l[i] + fl[i], g = f[i + 1] + l[i + 1] + fl[i + 1], b = f[i + 2] + l[i + 2] + fl[i + 2], flash = fl[i] + fl[i + 1] + fl[i + 2];
        out[o] = Math.min(255, r * 255); out[o + 1] = Math.min(255, g * 255); out[o + 2] = Math.min(255, b * 255);
        out[o + 3] = flash > 0 ? Math.round(flash / (r + g + b) * 255) : 0; // share of flash light: the shader gates it by open sky
      }
    }
    this.empty = !this.boxes.frozen && !this.boxes.live && !this.flashesUsed;
    this.texture.needsUpdate = true;
  }

  /**
   * Command. Per-frame update: recentres the window if the player moved, rebuilds the layers whose beams changed, publishes the uniforms,
   * and hands changed fairy light strings to the world as lamps.
   *
   * @param {import("./net.js").LightNet} net
   * @param {number[]} eye - camera position [x, y, z]
   * @param {number} gain - overall strength (0 switches the volume off in the shader)
   */
  update(net, eye, gain) {
    let moved = !this.placed || needsRecentre(eye, this.origin, VOL_SIZE);
    if (moved) { this.origin = windowOrigin(eye, VOL_SIZE); this.placed = true; }
    if (this.bulbWorld !== net.world) { this.bulbWorld = net.world; this.sentBulbs.clear(); this.seen.bulbs = -1; }
    if (bulbLights.version !== this.seen.bulbs) { syncBulbLamps(net.world, this.sentBulbs); this.seen.bulbs = bulbLights.version; }
    const liveChanged = moved || net.liveVersion !== this.seen.live, frozenChanged = moved || net.frozenVersion !== this.seen.frozen;
    const flashesChanged = moved || flashLights.version !== this.seen.flashes;
    if (flashesChanged) { this.rebuildFlashes(); this.seen.flashes = flashLights.version; }
    let dirty = moved || flashesChanged ? {lo: [0, 0, 0], hi: VOL_SIZE.map(v => v - 1)} : null; // a moved window or new flashes change every cell
    if (frozenChanged) dirty = unionBox(dirty, this.rebuildLayer("frozen", this.frozen, net.sourcesWhere(true).flatMap(s => s.polylines)));
    if (liveChanged) dirty = unionBox(dirty, this.rebuildLayer("live", this.live, net.sourcesWhere(false).flatMap(s => s.polylines)));
    if (liveChanged || frozenChanged || flashesChanged) { this.seen.live = net.liveVersion; this.seen.frozen = net.frozenVersion; if (dirty) this.compose(dirty); }
    this.uniforms.uVolOriginWorld.value.set(...this.origin); // world blocks; the renderer writes uVolOrigin from it, relative to its origin (render.js)
    this.uniforms.uBeamGain.value = this.empty ? 0 : gain;
  }

  dispose() { this.texture.dispose(); }
}
