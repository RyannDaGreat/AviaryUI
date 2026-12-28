/**
 * One chunk column on the main thread, stored as vertical sections of CS x CS x CS blocks.
 *
 * A section slot holds `undefined` (all air), a shared read-only array (every cell the same block: plain rock, a lava sea)
 * or the column's own Uint16Array. Shared arrays are copied on the first write. The surface band (y >= 0) arrives in one
 * piece when the column is generated; the deep band (y < 0) arrives in slabs of DEEP_SLAB blocks, each with a load state.
 *
 * Light per section comes from mesh jobs (`light`); `opaqueTop` and `skyTop` per (x, z) give the sky light that falls into
 * a mesh job's region from above without reading the whole column.
 */
import {CS, SY_MIN, MIN_Y, DEEP_SLAB, sectionOf} from "./constants.js";
import {LIGHT_BLOCK} from "./blocks.js";

/** Cells in one section. */
export const SECTION_CELLS = CS * CS * CS;
/** Deep slabs from MIN_Y up to y = 0. */
export const DEEP_SLABS = -MIN_Y / DEEP_SLAB;
/** Load states of a deep slab. */
export const SLAB = {NONE: 0, ASKED: 1, READY: 2};
/** opaqueTop / skyTop value of an (x, z) with nothing that blocks sky light. */
export const NO_TOP = MIN_Y - 1;
/** Sky light is at full strength above every blocker. */
const MAX_LIGHT = 15;

const UNIFORM = new Map();
const SHARED = new WeakSet();

/**
 * Query (memoised). The shared read-only section whose every cell is `id`.
 * @param {number} id - block id
 * @returns {Uint16Array} SECTION_CELLS ids; never write into it
 * @example uniformSection(3)[100] // 3
 */
export function uniformSection(id) {
  let s = UNIFORM.get(id);
  if (!s) { s = new Uint16Array(SECTION_CELLS).fill(id); UNIFORM.set(id, s); SHARED.add(s); }
  return s;
}

/** Query. Whether a section array is a shared uniform one (copy it before writing). @example isShared(uniformSection(1)) // true */
export const isShared = s => SHARED.has(s);

/** The distinct block ids of each own (not shared) section array, worked out the first time something asks and kept up to date by `Column.set`. */
const CENSUS = new WeakMap();

/**
 * Query (memoised). The distinct block ids a section holds. Every system that looks for its own blocks when a column loads
 * (traps, light parts, flags, multiblocks, signals, bookstands) asks first, so a section that holds none of them is skipped
 * without each of them reading all 4096 cells. After `Column.set` writes an id the census holds it; it may keep an id that was
 * overwritten later (a superset, never a miss).
 * @param {Uint16Array} s - a section array
 * @returns {ReadonlySet<number>}
 * @example idsOf(uniformSection(3)).has(3) // true
 * @example const cells = new Uint16Array(4096); cells[5] = 9; [...idsOf(cells)].sort() // [0, 9]
 */
export function idsOf(s) {
  let ids = CENSUS.get(s);
  if (ids) return ids;
  ids = new Set();
  if (isShared(s)) ids.add(s[0]);
  else for (let i = 0, last = -1; i < s.length; i++) if (s[i] !== last) { last = s[i]; ids.add(last); }
  CENSUS.set(s, ids);
  return ids;
}

/**
 * Pure function. The block id that fills every cell of a section, or -1 when the cells differ.
 * @param {Uint16Array} cells - SECTION_CELLS ids
 * @example uniformId(new Uint16Array(4096).fill(7)) // 7
 * @example uniformId(Uint16Array.from({length: 4096}, (_, i) => i % 2)) // -1
 */
export function uniformId(cells) {
  const first = cells[0];
  for (let i = 1; i < cells.length; i++) if (cells[i] !== first) return -1;
  return first;
}

/**
 * Pure function. Cuts a flat column array (index ((y - y0) * CS + z) * CS + x, y0 a multiple of CS) into sections:
 * all-air sections are left out, all-one-block sections come back as that id (a number), others as their own arrays.
 *
 * @param {Uint16Array} flat
 * @param {number} y0 - world y of the array's first layer
 * @returns {Array<[number, Uint16Array|number]>} [section index, cells or uniform id]
 * @example sectionize(new Uint16Array(2 * 4096).fill(5, 0, 4096), 0) // [[0, 5]]
 */
export function sectionize(flat, y0) {
  const out = [], n = flat.length / SECTION_CELLS;
  for (let k = 0; k < n; k++) {
    const cells = flat.subarray(k * SECTION_CELLS, (k + 1) * SECTION_CELLS), id = uniformId(cells), sy = (y0 >> 4) + k;
    if (id === 0) continue;
    out.push([sy, id > 0 ? id : cells.slice()]);
  }
  return out;
}

/** Pure function. Index of a cell inside a section (x, z 0..15, any y). @example cellOf(1, 17, 2) // 1 * 256 + 2 * 16 + 1 */
export const cellOf = (x, y, z) => (((y & 15) * CS + z) * CS) + x;

export class Column {
  /** @param {number} cx @param {number} cz */
  constructor(cx, cz) {
    this.cx = cx; this.cz = cz;
    /** @type {Array<Uint16Array|undefined>} by section index - SY_MIN */
    this.secs = [];
    /** @type {Array<Uint8Array|undefined>} sky << 4 | block light per cell, by section index - SY_MIN, from the last mesh job */
    this.light = [];
    this.deep = new Uint8Array(DEEP_SLABS);
    /** Highest y with any block (NO_TOP when empty). */
    this.top = NO_TOP;
    /** Per (x, z), index z * CS + x: highest y of a cell that stops sky light, and highest y of a cell that weakens it. */
    this.opaqueTop = new Int32Array(CS * CS).fill(NO_TOP);
    this.skyTop = new Int32Array(CS * CS).fill(NO_TOP);
    this.surf = null; this.biomes = null;
    /** Creature spawn points the surface generator found, and those of each deep slab by slab index (kept so a column brought back from the shelf, world.js shelve, spawns them again). */
    this.spawns = []; this.deepSpawns = new Map();
    this.ready = false; this.requested = false; this.meshed = false; this.meshes = null;
    /** @type {Set<number>} section indexes waiting for a mesh job; `urgent` puts the column first */
    this.dirty = new Set(); this.urgent = false;
    /** @type {Map<number, {op: object|null, bl: object|null}>} current geometry by section index */
    this.meshSecs = new Map();
    /** @type {Set<number>|null} sections that are shown but whose layers in `meshSecs` were dropped (world.js evictLayers); null: none */
    this.evicted = null;
    /** @type {Map<number, Float32Array>} effect sites by the first section of the mesh job that found them */
    this.sites = new Map();
    /** Section index -> id of the newest mesh job sent for it (older results are dropped). */
    this.jobOf = new Map();
    /** @type {Map<number, number>} section index -> face joins from its last mesh job (cull.js); none = not known (all joined) */
    this.vis = new Map();
  }

  /** Query. The section array holding world y, or undefined (air). */
  section(y) { return this.secs[sectionOf(y) - SY_MIN]; }

  /** Query. Block id at column-local x, z (0..15) and world y. Air where nothing is stored. */
  get(x, y, z) {
    const s = this.secs[(y >> 4) - SY_MIN];
    return s ? s[cellOf(x, y, z)] : 0;
  }

  /**
   * Command. Writes a block (copies a shared section first, makes an air section on demand) and keeps `top` current.
   * The sky tops are updated by `updateSkyAt`. Returns the previous id.
   */
  set(x, y, z, id) {
    const k = (y >> 4) - SY_MIN;
    let s = this.secs[k];
    if (!s) { if (id === 0) return 0; s = this.secs[k] = new Uint16Array(SECTION_CELLS); }
    else if (isShared(s)) s = this.secs[k] = s.slice();
    const i = cellOf(x, y, z), old = s[i];
    s[i] = id;
    CENSUS.get(s)?.add(id);
    if (id !== 0 && y > this.top) this.top = y;
    return old;
  }

  /**
   * Query. Calls fn(id, x, y, z) (x, z column-local, y world) for every stored cell whose id has a truthy entry in `table`,
   * within world y lo..hi (inclusive). A section whose census (`idsOf`) holds no id of the table is skipped without reading its cells.
   * @param {ArrayLike<number|boolean>} table - by block id
   */
  forEachWhere(table, fn, lo = MIN_Y, hi = this.top) {
    for (let sy = sectionOf(lo); sy <= sectionOf(Math.max(lo, hi)); sy++) {
      const s = this.secs[sy - SY_MIN];
      if (!s) continue;
      let any = false;
      for (const id of idsOf(s)) if (table[id]) { any = true; break; }
      if (!any) continue;
      for (let i = 0; i < SECTION_CELLS; i++) {
        const id = s[i];
        if (!table[id]) continue;
        const y = sy * CS + (i >> 8);
        if (y >= lo && y <= hi) fn(id, i & 15, y, (i >> 4) & 15);
      }
    }
  }

  /** Command. Stores generated sections ([sy, cells or uniform id] pairs), replacing what was in their slots. */
  putSections(list) {
    for (const [sy, v] of list) {
      this.secs[sy - SY_MIN] = typeof v === "number" ? uniformSection(v) : v;
      if (v !== 0) this.top = Math.max(this.top, sy * CS + CS - 1);
    }
  }

  /** Command. Drops the blocks, light and geometry of the sections lo..hi (inclusive). */
  dropSections(lo, hi) {
    for (let sy = lo; sy <= hi; sy++) {
      this.secs[sy - SY_MIN] = undefined; this.light[sy - SY_MIN] = undefined;
      this.meshSecs.delete(sy); this.evicted?.delete(sy); this.sites.delete(sy); this.dirty.delete(sy); this.jobOf.delete(sy); this.vis.delete(sy);
    }
  }

  /** Query. Whether the blocks of world y are loaded (the surface band once generated; a deep slab once it arrived). */
  hasY(y) {
    if (!this.ready) return false;
    return y >= 0 || this.deep[Math.floor((y - MIN_Y) / DEEP_SLAB)] === SLAB.READY;
  }

  /**
   * Command. Copies blocks y0 <= y < y1 into a flat array (index ((y - y0) * CS + z) * CS + x). y0 and y1 are multiples of CS.
   * @returns {Uint16Array}
   */
  flat(y0, y1) {
    const out = new Uint16Array((y1 - y0) * CS * CS);
    for (let sy = y0 >> 4; sy < y1 >> 4; sy++) {
      const s = this.secs[sy - SY_MIN];
      if (s) out.set(s, (sy * CS - y0) * CS * CS);
    }
    return out;
  }

  /**
   * Command. Recomputes opaqueTop and skyTop of every (x, z) from the loaded blocks: a scan down from `top`. Cells in a deep
   * slab that is not loaded count as stopping light (so nothing under them is lit by mistake).
   */
  computeSkyTops() {
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) this.scanSky(x, z, this.top);
  }

  /** Command. Sets opaqueTop and skyTop of one (x, z) by scanning down from y `from`. */
  scanSky(x, z, from) {
    const c = z * CS + x;
    let sky = NO_TOP;
    for (let y = from; y >= MIN_Y; y--) {
      if (!this.hasY(y)) { this.opaqueTop[c] = y; this.skyTop[c] = sky === NO_TOP ? y : sky; return; }
      const s = this.secs[(y >> 4) - SY_MIN];
      if (!s) { y &= ~15; continue; } // an air section: jump to its bottom (the loop's y-- steps below it)
      const b = LIGHT_BLOCK[s[cellOf(x, y, z)]];
      if (b > 0 && sky === NO_TOP) sky = y;
      if (b >= MAX_LIGHT) { this.opaqueTop[c] = y; this.skyTop[c] = sky; return; }
    }
    this.opaqueTop[c] = NO_TOP; this.skyTop[c] = sky;
  }

  /** Command. Keeps the sky tops of (x, z) right after the block at y changed. */
  updateSkyAt(x, y, z) {
    const c = z * CS + x;
    if (y >= this.skyTop[c] || y >= this.opaqueTop[c]) this.scanSky(x, z, Math.max(y, this.skyTop[c], this.opaqueTop[c]));
  }

  /**
   * Query. Sky light that falls straight down into the cell at world y from the cells above it (the cell itself not counted):
   * 15 when nothing above weakens it, 0 under an opaque cell, else what the leaves and water above leave of it.
   */
  skyAbove(x, y, z) {
    const c = z * CS + x;
    if (this.skyTop[c] <= y) return MAX_LIGHT;
    if (this.opaqueTop[c] > y) return 0;
    let level = MAX_LIGHT;
    for (let yy = this.skyTop[c]; yy > y && level > 0; yy--) {
      const s = this.secs[(yy >> 4) - SY_MIN];
      if (s) level = Math.max(0, level - LIGHT_BLOCK[s[cellOf(x, yy, z)]]);
    }
    return level;
  }
}
