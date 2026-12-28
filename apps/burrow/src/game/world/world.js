/**
 * The World: typed arrays for every cell, plus accessors that keep derived data (sky exposure, dirty rectangle, change listeners) right.
 * DOM-free. Worldgen may write the arrays directly with `idx(x, y)` for speed, then call `finishGeneration()`.
 *
 * Arrays (all length width * height, row major, index = y * width + x, y grows downward):
 *   tile Uint16 (id into TILES), wall Uint8 (id into WALLS), liq Uint8 (0..255 amount), liqType Uint8 (LIQ), shape Uint8 (SHAPE), frame Uint8 (see tiles.js).
 */
import {TILES, WALLS, T, isSolidTile, frameX, frameY, makeFrame, tileDef} from "../data/tiles.js";
import {SHAPE, LIQ, CHUNK} from "../consts.js";

const SKY_SHADOW_TILES = 50;  // a block more than this many tiles above the surface does not shade it: a sky island must not darken the whole land below
const CHUNK_SHIFT = Math.log2(CHUNK);  // chunk index = coordinate >> CHUNK_SHIFT (CHUNK is a power of two)

/** Pure function. Is a tile definition a multi-cell object whose frame holds dx and dy? @example isMultiCell(TILES[T.chair]) // true; isMultiCell(TILES[T.dirt]) // false */
export const isMultiCell = def => !def.styles && (def.w > 1 || def.h > 1) && def.kind !== "block" && def.kind !== "platform";

export class World {
  /**
   * @param {number} width tiles
   * @param {number} height tiles
   * @param {number} [seed=0]
   */
  constructor(width, height, seed = 0) {
    this.width = width;
    this.height = height;
    this.seed = seed;
    const n = width * height;
    this.tile = new Uint16Array(n);
    this.wall = new Uint8Array(n);
    this.liq = new Uint8Array(n);
    this.liqType = new Uint8Array(n);
    this.shape = new Uint8Array(n);
    this.frame = new Uint8Array(n);
    this.skyCeil = new Uint16Array(width);  // per column: tiles above this row never shade the ground (sky islands far overhead); set by finishGeneration from meta.surface
    this.skyTop = new Uint16Array(width);  // first y in the column that blocks sunlight (a solid tile or a wall); height if none
    this.chests = new Map();  // idx of the chest's top-left cell -> {items: ({id: string, n: number}|null)[40], name?: string}
    this.signs = new Map();  // idx -> text
    this.meta = {name: "World", spawn: {x: width >> 1, y: 0}, biomes: [], structures: [], flags: {}};  // free data written by worldgen and the game
    this.listeners = [];  // functions (x, y) called after each tile, wall, liquid or shape change made through the setters
    this.chunksX = Math.ceil(width / CHUNK);
    this.chunksY = Math.ceil(height / CHUNK);
    this.dirtyChunks = new Set();  // chunk indices (cy * chunksX + cx) changed since the renderer last cleared them
    this.revision = 0;  // bumped on every change; lets caches know
  }

  /** Pure function. Cell index. @example world.idx(3, 2) // 2 * width + 3 */
  idx(x, y) { return y * this.width + x; }
  /** Pure function. Inside the world? */
  inBounds(x, y) { return x >= 0 && y >= 0 && x < this.width && y < this.height; }

  /** Query. Tile id at (x, y); out of bounds counts as solid stone below the world and air above and beside (so nothing leaks, nothing is walkable at the sides). */
  get(x, y) {
    if (x < 0 || x >= this.width || y >= this.height) return T.basalt;
    if (y < 0) return 0;
    return this.tile[y * this.width + x];
  }

  /** Query. Does a full solid occupy this cell (closed doors yes, platforms no)? Out of bounds at the sides and bottom is solid. */
  isSolid(x, y) {
    if (x < 0 || x >= this.width || y >= this.height) return true;
    if (y < 0) return false;
    const i = y * this.width + x;
    return isSolidTile(this.tile[i], this.frame[i]);
  }

  /** Query. Is the cell a platform (one-way solid)? */
  isPlatform(x, y) {
    if (!this.inBounds(x, y)) return false;
    return TILES[this.tile[y * this.width + x]].kind === "platform";
  }

  /** Query. Liquid amount and type at a cell as {amount, type}. */
  liquidAt(x, y) {
    if (!this.inBounds(x, y)) return {amount: 0, type: LIQ.NONE};
    const i = y * this.width + x;
    return {amount: this.liq[i], type: this.liqType[i]};
  }

  /** Query. Does this cell block sunlight (a non-platform solid, or any wall)? */
  blocksSky(x, y) {
    const i = y * this.width + x;
    return this.wall[i] !== 0 || this.isSolid(x, y);
  }

  /** Command. Mark a cell changed: flag its chunk dirty, bump the revision, tell listeners. */
  touch(x, y) {
    this.dirtyChunks.add((y >> CHUNK_SHIFT) * this.chunksX + (x >> CHUNK_SHIFT));
    this.revision++;
    for (const fn of this.listeners) fn(x, y);
  }

  /** Command. Keep skyTop right after a cell changed whether it blocks the sky. */
  updateSky(x, y) {
    if (y < this.skyCeil[x]) return;
    const top = this.skyTop[x];
    const blocks = this.blocksSky(x, y);
    if (blocks && y < top) this.skyTop[x] = y;
    else if (!blocks && y === top) {
      let yy = y + 1;
      while (yy < this.height && !this.blocksSky(x, yy)) yy++;
      this.skyTop[x] = yy;
    }
  }

  /** Command. Set a tile (and its frame and shape), update sky, notify. Clears shape for air. Ignores out-of-bounds. */
  setTile(x, y, id, frame = 0, shape = SHAPE.FULL) {
    if (!this.inBounds(x, y)) return;
    const i = y * this.width + x;
    this.tile[i] = id;
    this.frame[i] = frame;
    this.shape[i] = id === 0 ? 0 : shape;
    this.updateSky(x, y);
    this.touch(x, y);
  }

  /** Command. Set a wall id. */
  setWall(x, y, id) {
    if (!this.inBounds(x, y)) return;
    this.wall[y * this.width + x] = id;
    this.updateSky(x, y);
    this.touch(x, y);
  }

  /** Command. Set liquid at a cell (amount 0 clears the type). Notifies. */
  setLiquid(x, y, amount, type) {
    if (!this.inBounds(x, y)) return;
    const i = y * this.width + x;
    this.liq[i] = amount;
    this.liqType[i] = amount === 0 ? LIQ.NONE : type;
    this.touch(x, y);
  }

  /** Command. Set shape (half block, slope) of a solid tile. */
  setShape(x, y, shape) {
    if (!this.inBounds(x, y)) return;
    this.shape[y * this.width + x] = shape;
    this.touch(x, y);
  }

  /** Query. Top-left cell of the multi-cell object covering (x, y); (x, y) itself for single cells. */
  objectOrigin(x, y) {
    const i = y * this.width + x;
    const def = TILES[this.tile[i]];
    if (!isMultiCell(def)) return {x, y};
    const f = this.frame[i];
    return {x: x - frameX(f), y: y - frameY(f)};
  }

  /** Query. Can the object `key` be placed with its top-left at (x, y)? Cells must be air (liquid is allowed) and the support rule must hold. */
  canPlaceObject(x, y, key) {
    const def = TILES[T[key]];
    for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) {
      if (!this.inBounds(x + dx, y + dy) || this.tile[this.idx(x + dx, y + dy)] !== 0) return false;
    }
    return this.supported(x, y, def);
  }

  /** Query. Does the support rule of an object (or plant) hold with its top-left at (x, y)? floor: solid under every bottom cell; ceiling: solid above; wall: solid beside or under, or a wall behind; any: always. */
  supported(x, y, def) {
    const w = def.kind === "plant" || def.styles ? 1 : def.w, h = def.kind === "plant" || def.styles ? 1 : def.h;
    if (def.support === "floor") {
      for (let dx = 0; dx < w; dx++) if (!this.isSolid(x + dx, y + h) && !this.isPlatform(x + dx, y + h)) return false;
      return true;
    }
    if (def.support === "ceiling") {
      for (let dx = 0; dx < w; dx++) {
        const above = this.get(x + dx, y - 1);
        if (!this.isSolid(x + dx, y - 1) && !(above !== 0 && TILES[above].tags?.includes("climb")) && !(above !== 0 && TILES[above].tags?.includes("vine"))) return false;
      }
      return true;
    }
    if (def.support === "wall") {
      return this.isSolid(x - 1, y) || this.isSolid(x + 1, y) || this.isSolid(x, y + 1) || this.wall[this.idx(x, y)] !== 0;
    }
    return true;
  }

  /** Command. Place an object with its top-left at (x, y), writing every cell's frame. Does not check support (use canPlaceObject). */
  placeObject(x, y, key, state = 0) {
    const id = T[key], def = TILES[id];
    if (def.styles) { this.setTile(x, y, id, state); return; }  // trunks and plants: the frame is the style or stage
    for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) this.setTile(x + dx, y + dy, id, makeFrame(dx, dy, state));
  }

  /** Command. Remove the whole multi-cell object covering (x, y). Returns {x, y, id} of its origin and tile id (or null if the cell was empty). */
  removeObjectAt(x, y) {
    const id = this.get(x, y);
    if (id === 0) return null;
    const def = TILES[id];
    const o = this.objectOrigin(x, y);
    if (isMultiCell(def)) {
      for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) {
        if (this.get(o.x + dx, o.y + dy) === id) this.setTile(o.x + dx, o.y + dy, 0);
      }
    } else this.setTile(x, y, 0);
    this.chests.delete(this.idx(o.x, o.y));
    return {x: o.x, y: o.y, id};
  }

  /** Command. Recompute skyTop for every column (call once after writing arrays directly). */
  finishGeneration() {
    const surface = this.meta.surface;
    for (let x = 0; x < this.width; x++) {
      this.skyCeil[x] = surface ? Math.max(0, surface[x] - SKY_SHADOW_TILES) : 0;
      let y = this.skyCeil[x];
      while (y < this.height && !this.blocksSky(x, y)) y++;
      this.skyTop[x] = y;
    }
    for (let c = 0; c < this.chunksX * this.chunksY; c++) this.dirtyChunks.add(c);
    this.revision++;
  }

  /** Query. 32-bit FNV-1a hash of all arrays: two worlds with equal hashes are (almost surely) identical. Used by the determinism test. */
  hash() {
    let h = 2166136261;
    for (const a of [this.tile, this.wall, this.liq, this.liqType, this.shape, this.frame]) {
      const u8 = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
      for (let i = 0; i < u8.length; i++) h = Math.imul(h ^ u8[i], 16777619);
    }
    return h >>> 0;
  }
}

/** Query. The tile definition at (x, y). */
export const defAt = (world, x, y) => tileDef(world.get(x, y));
export {TILES, WALLS, T};
