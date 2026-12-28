/**
 * The weather map as a texture: a torus of SIZE x SIZE cells (CELL blocks each) around the camera, one texel per cell, refreshed a few texels
 * per frame from the weather model. The sky shader reads it to put dark clouds where the cover is high and rain shafts where it rains far away.
 *
 * Texel: R cover, G precipitation (rain, snow or dust strength), B kind of precipitation (0 rain, 0.5 snow, 1 dust), A lightning charge.
 * Cell (cx, cz) lives in texel (cx mod SIZE, cz mod SIZE), so the sky shader finds a world position with `world / (CELL * SIZE)` and a repeating texture.
 */
import * as THREE from "three";
import {forcedFields} from "./model.js";

/** Texels on a side and blocks per texel: the map reaches SIZE * CELL / 2 blocks from the camera (1536). Cells are as big as the smallest storm core. */
export const SIZE = 48, CELL = 64;
/** Texels refreshed per frame. The whole map takes SIZE * SIZE / PER_FRAME frames (48 at 60 per second). */
const PER_FRAME = 48;
const BYTE = 255;

/** Pure function. Euclidean modulo. @example wrap(-1, 48) // 47 */
const wrap = (i, n) => ((i % n) + n) % n;

/**
 * Pure function. One texel's four bytes from weather fields.
 *
 * @param {{cover: number, rain: number, snow: number, sand: number, charge: number}} f
 * @returns {number[]} [cover, precip, kind, charge] each 0..255
 *
 * @example texelOf({cover: 1, rain: 0.5, snow: 0, sand: 0, charge: 0}) // [255, 128, 0, 0]
 * @example texelOf({cover: 1, rain: 0, snow: 1, sand: 0, charge: 0}) // [255, 255, 128, 0]
 * @example texelOf({cover: 0.5, rain: 0, snow: 0, sand: 0.8, charge: 0})[2] // 255
 */
export function texelOf(f) {
  const wet = f.rain + f.snow, precip = Math.max(wet, f.sand);
  const kind = f.sand > wet ? 1 : wet > 0 ? 0.5 * f.snow / wet : 0;
  return [f.cover, precip, kind, f.charge].map(v => Math.round(Math.min(1, Math.max(0, v)) * BYTE));
}

export class WeatherMap {
  /**
   * @param {object} source
   * @param {(x: number, z: number, clock: {t: number, tod: number}, site: object) => object} source.sample - the model's `sample`
   * @param {(x: number, z: number) => object} source.siteAt - the climate of a column (cached here per cell)
   * @param {() => string|null} source.forced - the forced kind, or null
   */
  constructor(source) {
    this.source = source;
    this.data = new Uint8Array(SIZE * SIZE * 4);
    this.texture = new THREE.DataTexture(this.data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.texture.wrapS = this.texture.wrapT = THREE.RepeatWrapping;
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    this.sites = new Array(SIZE * SIZE).fill(null); this.siteCell = new Int32Array(SIZE * SIZE * 2).fill(0x7fffffff);
    this.cursor = 0; this.any = 0; this.anyCharge = 0;
  }

  /** Command. Forgets every cell (a new world). */
  reset() { this.data.fill(0); this.sites.fill(null); this.siteCell.fill(0x7fffffff); this.cursor = 0; this.any = 0; this.anyCharge = 0; this.texture.needsUpdate = true; }

  /** Query. The climate of a cell, from the cache when that texel already holds it. */
  siteOfCell(slot, cx, cz) {
    if (this.siteCell[slot * 2] !== cx || this.siteCell[slot * 2 + 1] !== cz) {
      this.sites[slot] = this.source.siteAt((cx + 0.5) * CELL, (cz + 0.5) * CELL);
      this.siteCell[slot * 2] = cx; this.siteCell[slot * 2 + 1] = cz;
    }
    return this.sites[slot];
  }

  /**
   * Command. Refreshes the next `budget` texels around the camera.
   *
   * @param {number} camX @param {number} camZ - camera position in blocks
   * @param {{t: number, tod: number}} clock
   * @param {number} [budget]
   */
  update(camX, camZ, clock, budget = PER_FRAME) {
    const baseX = Math.floor(camX / CELL) - SIZE / 2, baseZ = Math.floor(camZ / CELL) - SIZE / 2, forced = this.source.forced();
    for (let n = 0; n < budget; n++) {
      const slot = this.cursor; this.cursor = (this.cursor + 1) % (SIZE * SIZE);
      const sx = slot % SIZE, sz = (slot / SIZE) | 0;
      const cx = baseX + wrap(sx - baseX, SIZE), cz = baseZ + wrap(sz - baseZ, SIZE);
      const site = this.siteOfCell(slot, cx, cz);
      const f = forced ? forcedFields(forced, site.cold) : this.source.sample((cx + 0.5) * CELL, (cz + 0.5) * CELL, clock, site);
      this.data.set(texelOf(f), slot * 4);
    }
    this.texture.needsUpdate = true;
    if (this.cursor < budget) { // a lap is done: the strongest precipitation and charge anywhere
      let rain = 0, charge = 0;
      for (let i = 0; i < this.data.length; i += 4) { rain = Math.max(rain, this.data[i + 1]); charge = Math.max(charge, this.data[i + 3]); }
      this.any = rain / BYTE; this.anyCharge = charge / BYTE;
    }
  }

  /**
   * Query. The map's texel at a world point (nearest cell, no climate lookup).
   *
   * @param {number} x @param {number} z - world position in blocks
   * @returns {{cover: number, precip: number, kind: number, charge: number}} each 0..1 (kind: 0 rain, 0.5 snow, 1 dust)
   *
   * @example map.sampleAt(0, 0).charge // 0..1, as last refreshed
   */
  sampleAt(x, z) {
    const i = (wrap(Math.floor(z / CELL), SIZE) * SIZE + wrap(Math.floor(x / CELL), SIZE)) * 4;
    return {cover: this.data[i] / BYTE, precip: this.data[i + 1] / BYTE, kind: this.data[i + 2] / BYTE, charge: this.data[i + 3] / BYTE};
  }

  /** Command. Fills every texel at once (a world starting behind its loading screen). */
  fill(camX, camZ, clock) { for (let i = 0; i < SIZE * SIZE / PER_FRAME; i++) this.update(camX, camZ, clock); }

  /** Command. Frees the texture. */
  dispose() { this.texture.dispose(); }
}
