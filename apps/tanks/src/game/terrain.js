/**
 * Destructible terrain: one byte per world pixel. Low 4 bits are the material, bit 0x10 marks scorched ground.
 * A second array, `back`, marks pixels that were ground when the world was made: where such a pixel is air now, the view
 * shows the dark back wall of the hole instead of the sky. The colour of a pixel is worked out by the view, so a save
 * file only needs the mask and `back`.
 */
import {W, H, BEDROCK_ROWS, SETTLE_MARGIN, MAX_CHUNK} from "./consts.js";

export const AIR = 0;
export const DIRT = 1;
export const GRASS = 2;     // top layer of the original ground; destructible like dirt
export const BRICK = 3;     // city ruins
export const STONE = 4;     // bedrock: nothing removes it
export const SAND = 5;      // dirt a weapon added (a little lighter than the ground)
export const ICE = 6;       // glassy and hard to see through; a blast shatters it, fire melts it (see Game.explode)
export const RUBBER = 7;    // bouncy: a shell that touches it is reflected instead of exploding (see Game.stepProjectiles)
export const SCORCH = 0x10; // ORed into a material byte next to a blast
export const MATERIAL_MASK = 0x0f;
const BACK_BIT = 0x40;     // in encode() output only: this pixel's `back` flag

/**
 * Pure function. Material of a mask byte.
 *
 * @example material(DIRT | SCORCH) // 1
 */
export const material = (v) => v & MATERIAL_MASK;

/** A rigid piece of loose ground that fell off. `xs`, `ys` hold pixel positions, `mats` the mask bytes; `dy` is how far it has fallen. */
export class Chunk {
  /** Command. Packs pixel lists into typed arrays. */
  constructor(id, xs, ys, mats) {
    this.id = id; this.n = xs.length;
    this.xs = Int16Array.from(xs); this.ys = Int16Array.from(ys); this.mats = Uint8Array.from(mats);
    this.dy = 0; this.vy = 0; this.frac = 0;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < this.n; i++) { x0 = Math.min(x0, xs[i]); x1 = Math.max(x1, xs[i]); y0 = Math.min(y0, ys[i]); y1 = Math.max(y1, ys[i]); }
    this.box = {x0, y0, x1, y1};
  }
}

/** The mask plus everything that edits it. */
export class Terrain {
  /**
   * Command. Makes an empty world.
   *
   * @param {number} w - width in pixels
   * @param {number} h - height in pixels
   * @param {boolean} floorSolid - true: the bottom edge is bedrock; false: it is open void (things fall out)
   */
  constructor(w = W, h = H, floorSolid = true) {
    this.w = w; this.h = h; this.floorSolid = floorSolid;
    this.mask = new Uint8Array(w * h);
    this.back = new Uint8Array(w * h);  // 1 = was ground when the world was sealed (see sealBackdrop)
    this.visit = null; this.stamp = 0;
    this.dirty = {x0: w, y0: h, x1: -1, y1: -1};
    this.changeBox = {x0: w, y0: h, x1: -1, y1: -1};  // what changed since the settling search last looked
    this.version = 0;
  }

  /** Command. Remembers which pixels are ground now: the holes dug later show a dark back wall there. Call once, after generating. */
  sealBackdrop() { for (let i = 0; i < this.mask.length; i++) if (this.mask[i] !== AIR) this.back[i] = 1; }

  /** Query. Mask byte at a pixel (AIR outside the sides and above the top; the floor below depends on floorSolid). */
  get(x, y) {
    if (x < 0 || x >= this.w || y < 0) return AIR;
    if (y >= this.h) return this.floorSolid ? STONE : AIR;
    return this.mask[y * this.w + x];
  }

  /** Query. True when the pixel is ground. Coordinates are floored. */
  solid(x, y) { return this.get(Math.floor(x), Math.floor(y)) !== AIR; }

  /** Command. Writes a mask byte and marks the pixel dirty for both the view and the settling search. */
  set(x, y, v) {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return;
    this.mask[y * this.w + x] = v;
    this.touch(x, y, x, y);
  }

  /** Command. Grows the dirty boxes to cover a rectangle. */
  touch(x0, y0, x1, y1) {
    for (const box of [this.dirty, this.changeBox]) {
      box.x0 = Math.min(box.x0, x0); box.y0 = Math.min(box.y0, y0); box.x1 = Math.max(box.x1, x1); box.y1 = Math.max(box.y1, y1);
    }
    this.version++;
  }

  /** Command. Returns the view's dirty box (or null if nothing changed) and clears it. */
  takeDirty() {
    const box = this.dirty;
    if (box.x1 < 0) return null;
    this.dirty = {x0: this.w, y0: this.h, x1: -1, y1: -1};
    return box;
  }

  /**
   * Command. Removes a disc of ground (never bedrock) and scorches the rim.
   *
   * @returns {number} how many pixels were removed
   */
  carveCircle(cx, cy, r, scorch = true) {
    const x0 = Math.max(0, Math.floor(cx - r - 3)), x1 = Math.min(this.w - 1, Math.ceil(cx + r + 3));
    const y0 = Math.max(0, Math.floor(cy - r - 3)), y1 = Math.min(this.h - 1, Math.ceil(cy + r + 3));
    const r2 = r * r, rim2 = (r + 3) * (r + 3);
    let removed = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * this.w + x, v = this.mask[i];
        if (v === AIR) continue;
        const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (d2 <= r2) { if (material(v) !== STONE) { this.mask[i] = AIR; removed++; } }
        else if (scorch && d2 <= rim2 && material(v) !== STONE) this.mask[i] = v | SCORCH;
      }
    }
    this.touch(x0, y0, x1, y1);
    return removed;
  }

  /** Command. Removes a thick line (a capsule) of ground: a tunnel or a laser burn. Returns pixels removed. */
  carveCapsule(x0, y0, x1, y1, r) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / Math.max(1, r * 0.6)));
    let removed = 0;
    for (let i = 0; i <= steps; i++) removed += this.carveCircle(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps, r, false);
    return removed;
  }

  /** Command. Fills the air pixels of a disc with a material. Returns pixels added. */
  addCircle(cx, cy, r, mat = SAND) {
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(this.w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(this.h - 1, Math.ceil(cy + r));
    let added = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r && this.mask[y * this.w + x] === AIR) { this.mask[y * this.w + x] = mat; added++; }
    }
    if (added) this.touch(x0, y0, x1, y1);
    return added;
  }

  /** Command. Fills the air pixels of a rectangle with a material. Returns pixels added. */
  addRect(x0, y0, x1, y1, mat = DIRT) {
    x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(this.w - 1, Math.floor(x1)); y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(this.h - 1, Math.floor(y1));
    let added = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.mask[y * this.w + x] === AIR) { this.mask[y * this.w + x] = mat; added++; }
    if (added) this.touch(x0, y0, x1, y1);
    return added;
  }

  /** Command. Clears a rectangle (never bedrock). Returns pixels removed. */
  carveRect(x0, y0, x1, y1) {
    x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(this.w - 1, Math.floor(x1)); y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(this.h - 1, Math.floor(y1));
    let removed = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * this.w + x;
      if (this.mask[i] !== AIR && material(this.mask[i]) !== STONE) { this.mask[i] = AIR; removed++; }
    }
    if (removed) this.touch(x0, y0, x1, y1);
    return removed;
  }

  /**
   * Query. First ground pixel at or below (x, y), scanning down. Returns its y, or `h` when the column is empty
   * to the bottom (a void floor).
   */
  floorBelow(x, y) {
    x = Math.floor(x);
    for (let yy = Math.max(0, Math.floor(y)); yy < this.h; yy++) if (this.get(x, yy) !== AIR) return yy;
    return this.floorSolid ? this.h : Infinity;
  }

  /** Query. Top of the ground at column x: first ground pixel scanning down from `fromY` (default the top). */
  surfaceY(x, fromY = 0) { return this.floorBelow(x, fromY); }

  /**
   * Query. First ground pixel on a straight segment, stepping one pixel at a time.
   *
   * @returns {{x:number, y:number, t:number}|null} the hit point and the fraction t along the segment
   */
  rayHit(x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      if (this.solid(x, y)) return {x, y, t};
    }
    return null;
  }

  /**
   * Query. Unit vector pointing out of the ground at (x, y), from the solid pixels within `radius`. Zero vector when
   * the surroundings are all air or all ground.
   *
   * @returns {{x:number, y:number}}
   */
  normalAt(x, y, radius = 5) {
    let sx = 0, sy = 0;
    const cx = Math.floor(x), cy = Math.floor(y);
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      if ((dx || dy) && dx * dx + dy * dy <= radius * radius && this.get(cx + dx, cy + dy) !== AIR) { sx -= dx; sy -= dy; }
    }
    const len = Math.hypot(sx, sy);
    return len ? {x: sx / len, y: sy / len} : {x: 0, y: -1};
  }

  /** Query. A copy of the mask as a new Terrain. */
  clone() {
    const t = new Terrain(this.w, this.h, this.floorSolid);
    t.mask.set(this.mask); t.back.set(this.back);
    return t;
  }

  /**
   * Query. Run-length encodes the mask as a base64 string (a few kilobytes for a typical world).
   *
   * @example Terrain.decode(t.encode()).mask.every((v, i) => v === t.mask[i]) // true
   */
  encode() {
    const bytes = [];
    const byteAt = (i) => this.mask[i] | (this.back[i] ? BACK_BIT : 0);
    let run = 1, prev = byteAt(0);
    for (let i = 1; i <= this.mask.length; i++) {
      if (i < this.mask.length && byteAt(i) === prev && run < 65535) { run++; continue; }
      bytes.push(prev, run & 255, run >> 8);
      if (i < this.mask.length) { prev = byteAt(i); run = 1; }
    }
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.slice(i, i + 8192));
    return btoa(binary);
  }

  /** Pure function. Rebuilds a Terrain from encode() output. */
  static decode(text, w = W, h = H, floorSolid = true) {
    const binary = atob(text), t = new Terrain(w, h, floorSolid);
    let pos = 0;
    for (let i = 0; i + 2 < binary.length; i += 3) {
      const run = binary.charCodeAt(i + 1) | (binary.charCodeAt(i + 2) << 8);
      const byte = binary.charCodeAt(i);
      t.mask.fill(byte & ~BACK_BIT, pos, pos + run);
      if (byte & BACK_BIT) t.back.fill(1, pos, pos + run);
      pos += run;
    }
    if (pos !== t.mask.length) throw new Error("Terrain.decode: the data does not fill the world (" + pos + " of " + t.mask.length + ")");
    t.touch(0, 0, w - 1, h - 1);
    return t;
  }

  /**
   * Command. Finds pieces of ground cut loose near the recent changes, removes them from the mask and returns them
   * as chunks to fall. A piece is loose when it does not touch the edge of the search area, nor bedrock. Clears changeBox.
   *
   * @param {() => number} nextId - gives each chunk an id
   * @returns {Chunk[]}
   */
  detachFloaters(nextId) {
    const c = this.changeBox;
    this.changeBox = {x0: this.w, y0: this.h, x1: -1, y1: -1};
    if (c.x1 < 0) return [];
    const rx0 = Math.max(0, c.x0 - SETTLE_MARGIN), rx1 = Math.min(this.w - 1, c.x1 + SETTLE_MARGIN);
    const ry0 = Math.max(0, c.y0 - SETTLE_MARGIN), ry1 = Math.min(this.h - 1, c.y1 + SETTLE_MARGIN);
    if (!this.visit) this.visit = new Uint32Array(this.w * this.h);
    const stamp = ++this.stamp, w = this.w, mask = this.mask, visit = this.visit;
    const stack = new Int32Array((rx1 - rx0 + 1) * (ry1 - ry0 + 1));
    const chunks = [];
    for (let sy = ry0; sy <= ry1; sy++) for (let sx = rx0; sx <= rx1; sx++) {
      const start = sy * w + sx;
      if (mask[start] === AIR || visit[start] === stamp) continue;
      let top = 0, count = 0, anchored = false;
      stack[top++] = start; visit[start] = stamp;
      const members = [];
      while (top > 0) {
        const i = stack[--top], x = i % w, y = (i - x) / w;
        count++; members.push(i);
        if (x === rx0 || x === rx1 || y === ry0 || y === ry1 || material(mask[i]) === STONE) anchored = true;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < rx0 || nx > rx1 || ny < ry0 || ny > ry1) continue;
          const j = ny * w + nx;
          if (mask[j] !== AIR && visit[j] !== stamp) { visit[j] = stamp; stack[top++] = j; }
        }
      }
      if (anchored || count > MAX_CHUNK) continue;
      const xs = [], ys = [], mats = [];
      for (const i of members) { const x = i % w; xs.push(x); ys.push((i - x) / w); mats.push(mask[i]); mask[i] = AIR; }
      const chunk = new Chunk(nextId(), xs, ys, mats);  // computes its box with a loop: a spread of 90000 numbers would overflow the call stack
      this.touch(chunk.box.x0, chunk.box.y0, chunk.box.x1, chunk.box.y1);
      chunks.push(chunk);
    }
    this.changeBox = {x0: this.w, y0: this.h, x1: -1, y1: -1};
    return chunks;
  }

  /**
   * Query. True if the chunk, moved down one more pixel, would overlap ground or the floor.
   */
  chunkBlocked(chunk) {
    const {xs, ys, n} = chunk, dy = chunk.dy;
    for (let i = 0; i < n; i++) if (this.get(xs[i], ys[i] + dy + 1) !== AIR) return true;
    return false;
  }

  /** Command. Writes a chunk's pixels back into the mask at its current offset. */
  stampChunk(chunk) {
    for (let i = 0; i < chunk.n; i++) this.set(chunk.xs[i], chunk.ys[i] + chunk.dy, chunk.mats[i]);
  }
}

/** Pure function. Bedrock rows at the bottom of the world; used by the generators. */
export const bedrockTop = (h = H) => h - BEDROCK_ROWS;
