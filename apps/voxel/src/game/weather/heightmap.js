/**
 * The rain heightmap: for every column around the camera, the height of the top block that stops rain, what kind of block it is, and where the
 * underside of that top run of blocks lies (the roof of the open space below it: a cave, a hall, an eave).
 * The falling streaks, flakes and splashes read it in the vertex shader (a drop below the top of its column is under a roof and is not drawn),
 * and the game rules read it on the CPU (is this campfire under the open sky?).
 *
 * The map is a torus of WINDOW x WINDOW columns around the camera (column (x, z) lives in slot (x mod WINDOW, z mod WINDOW)), so walking only
 * refreshes the columns that came into the window. A cursor refreshes a few slots per frame; a block change refreshes its column at once.
 */
import * as THREE from "three";
import {blocks} from "../blocks.js";
import {CS, colIndex, SY_MIN} from "../constants.js";
import {isShared} from "../column.js";

/** Columns on a side of the window. A power of two (the shader wraps with a mask). The weather boxes are smaller than half of it. */
export const WINDOW = 64;
/** Numbers per column in the texture: top, kind, under, and one spare (a texture has 1, 2 or 4 channels). */
const CHANNELS = 4;
/** Slots refreshed per frame by the cursor: the whole window every WINDOW * WINDOW / PER_FRAME frames (26 at 60 per second). */
const PER_FRAME = 160;
/** Multiplier that turns a column (x, z) into one Map key, x * COLUMN_KEY + z (unique for |z| below half of it). */
const COLUMN_KEY = 1 << 20;
/** Surface kinds stored in the second channel: bare roof or ground, leaves (a canopy lets some rain through to drip), water (rain makes rings). */
export const SURFACE = {SOLID: 0, LEAF: 0.5, WATER: 1};

/**
 * Pure function. For each block id whether it stops rain, and of what kind: 0 lets rain through (air, plants, snow layers), else 1 + the kind index.
 *
 * @returns {Uint8Array} per block id: 0 open, 1 solid, 2 leaf, 3 liquid
 */
export function buildStopTable() {
  return Uint8Array.from(blocks, d => d.leaf ? 2 : d.liquid !== null ? 3 : d.solid || d.opaque ? 1 : 0);
}
const KIND_OF_STOP = [0, SURFACE.SOLID, SURFACE.LEAF, SURFACE.WATER];

/**
 * Pure function. Top blocker of a column in a block array: [top, kind] where top is the y of its upper face (0 when the sky is open all the way down).
 *
 * @param {{get: Function, top: number, secs?: Array}} col - a chunk column (column.js), or `flatReader` of a flat block array
 * @param {number} lx @param {number} lz - local x and z, 0..15
 * @param {Uint8Array} stop - `buildStopTable()`
 * @returns {number[]} [top, surface kind, under] where under is the y of the underside of the top run of blocks (0 when the run reaches the bottom or is water)
 *
 * @example // an empty column
 * scanColumn(flatReader(new Uint16Array(16 * 128 * 16)), 3, 4, new Uint8Array(4)) // [0, 0, 0]
 */
export function scanColumn(col, lx, lz, stop) {
  for (let y = col.top; y >= 0; y--) {
    const s = stop[col.get(lx, y, lz)];
    if (!s) continue;
    let under = y;
    if (s === 3) under = 0; // water has no space "under" it that rain could blow into
    else for (let seen = null; under > 0;) {
      // a whole section of one blocking block (plain rock: the inside of a mountain runs thousands of blocks down) is passed in one go
      const sec = col.secs?.[((under - 1) >> 4) - SY_MIN];
      if (sec && (sec === seen || (isShared(sec) && stop[sec[0]] && stop[sec[0]] !== 3))) { seen = sec; under = Math.max(0, (under - 1) & ~(CS - 1)); continue; }
      const below = stop[col.get(lx, under - 1, lz)];
      if (!below || below === 3) break;
      under--;
    }
    return [s === 3 ? y + 0.9 : y + 1, KIND_OF_STOP[s], under];
  }
  return [0, SURFACE.SOLID, 0];
}

/**
 * Pure function. A flat column array (index colIndex from y = 0) seen as a column for `scanColumn`.
 * @example flatReader(new Uint16Array(16 * 128 * 16)).top // 127
 */
export const flatReader = cells => ({top: cells.length / (CS * CS) - 1, get: (x, y, z) => cells[colIndex(x, y, z)]});

export class Heightmap {
  constructor() {
    this.stop = buildStopTable();
    this.data = new Float32Array(WINDOW * WINDOW * CHANNELS);
    this.texture = new THREE.DataTexture(this.data, WINDOW, WINDOW, THREE.RGBAFormat, THREE.FloatType);
    this.texture.minFilter = this.texture.magFilter = THREE.NearestFilter;
    this.texture.needsUpdate = true;
    this.world = null; this.cursor = 0; this.keys = new Map(); this.base = [0, 0];
  }

  /** Command. Starts following a world: block changes mark their column. */
  attach(world) {
    this.world = world; this.cursor = 0; this.keys = new Map(); this.data.fill(0);
    world.on("block", (x, y, z) => this.keys.set(x * COLUMN_KEY + z, [x, z]));
  }

  /** Command. Forgets the world. */
  detach() { this.world = null; this.keys.clear(); }

  /** Command. Writes one column's entry into its slot (the column must be near the camera for the shaders to find it). */
  refresh(x, z) {
    const col = this.world.column(x >> 4, z >> 4), i = ((z & (WINDOW - 1)) * WINDOW + (x & (WINDOW - 1))) * CHANNELS;
    if (!col || !col.ready) { this.data[i] = 0; this.data[i + 1] = SURFACE.SOLID; this.data[i + 2] = 0; return; }
    const [top, kind, under] = scanColumn(col, x & (CS - 1), z & (CS - 1), this.stop);
    this.data[i] = top; this.data[i + 1] = kind; this.data[i + 2] = under;
  }

  /**
   * Command. Refreshes the changed columns and the next few slots of the window around the camera, and uploads when anything changed.
   *
   * @param {number} camX @param {number} camZ - camera position in blocks
   * @param {number} [budget] - slots to refresh by the cursor
   */
  update(camX, camZ, budget = PER_FRAME) {
    if (!this.world) return;
    const half = WINDOW / 2, bx = Math.floor(camX) - half, bz = Math.floor(camZ) - half;
    this.base = [bx, bz];
    for (const [x, z] of this.keys.values()) if (Math.abs(x - camX) < half && Math.abs(z - camZ) < half) this.refresh(x, z);
    this.keys.clear();
    for (let n = 0; n < budget; n++) {
      const slot = this.cursor; this.cursor = (this.cursor + 1) % (WINDOW * WINDOW);
      const sx = slot % WINDOW, sz = (slot / WINDOW) | 0;
      this.refresh(bx + ((sx - bx) % WINDOW + WINDOW) % WINDOW, bz + ((sz - bz) % WINDOW + WINDOW) % WINDOW);
    }
    this.texture.needsUpdate = true;
  }

  /**
   * Query. The top blocker of a column: from the window when the column is inside it, else scanned from the world.
   *
   * @param {number} x @param {number} z - integer column
   * @returns {{top: number, kind: number, under: number}}
   */
  columnAt(x, z) {
    const [bx, bz] = this.base;
    if (x >= bx && x < bx + WINDOW && z >= bz && z < bz + WINDOW) { const i = ((z & (WINDOW - 1)) * WINDOW + (x & (WINDOW - 1))) * CHANNELS; return {top: this.data[i], kind: this.data[i + 1], under: this.data[i + 2]}; }
    return this.scanAt(x, z);
  }

  /** Query. The top blocker of a column scanned from the world (never from the window, which can be stale when the camera moved a long way). */
  scanAt(x, z) {
    const col = this.world?.column(x >> 4, z >> 4);
    if (!col || !col.ready) return {top: 0, kind: SURFACE.SOLID, under: 0};
    const [top, kind, under] = scanColumn(col, x & (CS - 1), z & (CS - 1), this.stop);
    return {top, kind, under};
  }

  /** Query. Whether a point is open to the sky: nothing that stops rain is above it. */
  exposed(x, y, z) { return y >= this.columnAt(Math.floor(x), Math.floor(z)).top - 0.01; }

  /** Query. The column reader `cover.js` takes: (x, z) -> {top, under}. */
  get reader() { return (x, z) => this.columnAt(x, z); }

  /** Query. Whether the block at a cell stops rain, as `buildStopTable` says (0 lets it through, else 1 solid, 2 leaf, 3 liquid). An unloaded cell counts as open. */
  stopAt(x, y, z) { return this.stop[this.world.getBlock(x, y, z)]; }

  /** Command. Frees the texture. */
  dispose() { this.texture.dispose(); }
}

/** GLSL for the shaders that read the map: `columnInfo(worldPos)` gives (top, kind, under, 0) and `columnTop` the first two. The sampler is `uHeight`. */
export const HEIGHT_GLSL = `
uniform highp sampler2D uHeight;
vec4 columnInfo(vec3 w) {
  ivec2 c = ivec2(int(mod(floor(w.x), ${WINDOW}.0)), int(mod(floor(w.z), ${WINDOW}.0)));
  return texelFetch(uHeight, c, 0);
}
vec2 columnTop(vec3 w) { return columnInfo(w).rg; }
`;
