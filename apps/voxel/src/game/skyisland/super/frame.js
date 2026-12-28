/**
 * A painter for the super island: block ids by key (a typo throws), and a `Frame`, a rotated box of local coordinates (u across the front, v away from the street, y up) that
 * buildings are drawn in, so every building is written once and stands facing any of the four ways.
 */
import {ID} from "../../blocks.js";
import {STEP} from "../../structures/kit.js";

/** Query. Block id by key; throws for a key that is not a block, so a typo fails loudly. @example blockId("stone") === ID.stone */
export const blockId = key => { if (typeof key === "number") return key; const v = ID[key]; if (v === undefined) throw new Error(`super island: no block "${key}"`); return v; };

/** Pure function. The facing index (0 n, 1 e, 2 s, 3 w; kit.js STEP) of a cardinal step. @example facingOf(0, 1) // 2 */
export const facingOf = (dx, dz) => { const i = STEP.findIndex(([x, z]) => x === Math.sign(dx) && z === Math.sign(dz)); if (i < 0) throw new Error(`super island: ${dx},${dz} is not a cardinal step`); return i; };

/** Pure function. The facing (0 n, 1 e, 2 s, 3 w) pointing from (x, z) toward (tx, tz) along the longer axis. @example facingTo(10, 0, 0, 0) // 3 (the origin is west of x = 10) */
export const facingTo = (x, z, tx, tz) => Math.abs(tx - x) > Math.abs(tz - z) ? (tx > x ? 1 : 3) : (tz > z ? 2 : 0);

export class Frame {
  /**
   * @param {(x: number, y: number, z: number, id: number) => void} put - writes a block (local island coordinates)
   * @param {number} cx @param {number} cz - the cell at u = 0, v = 0
   * @param {number} facing - the way the front looks (0 n, 1 e, 2 s, 3 w): toward the street
   */
  constructor(put, cx, cz, facing) {
    this.rawPut = put; this.cx = cx; this.cz = cz; this.facing = facing;
    this.front = STEP[facing]; this.across = [-this.front[1], this.front[0]]; this.back = [-this.front[0], -this.front[1]];
  }

  /** Pure function. World (local island) cell of a frame cell. @example new Frame(() => {}, 10, 10, 0).cell(2, 3) // [12, 13] (front north: across is +x, back is +z) */
  cell(u, v) { return [this.cx + this.across[0] * u + this.back[0] * v, this.cz + this.across[1] * u + this.back[1] * v]; }

  /** Command. Writes one block at a frame cell. */
  put(u, y, v, key) { const [x, z] = this.cell(u, v); this.rawPut(x, y, z, blockId(key)); }

  /** Command. Fills a box of frame cells (inclusive). */
  box(u0, y0, v0, u1, y1, v1, key) {
    for (let u = Math.min(u0, u1); u <= Math.max(u0, u1); u++) for (let v = Math.min(v0, v1); v <= Math.max(v0, v1); v++) for (let y = y0; y <= y1; y++) this.put(u, y, v, key);
  }

  /** Pure function. The facing a stair must have so its high side is toward the frame direction (du, dv) (one of them 0). */
  facingToward(du, dv) { return facingOf(this.across[0] * du + this.back[0] * dv, this.across[1] * du + this.back[1] * dv); }

  /** Command. Writes a stair of a family whose high side is toward the frame direction (du, dv). */
  stair(family, u, y, v, du, dv) { this.put(u, y, v, `${family}_stair_${"nesw"[this.facingToward(du, dv)]}`); }

  /** Command. Writes a block that faces toward the frame direction (du, dv): `key` has a `_n/_e/_s/_w` variant (banners, ladders, torches). */
  faced(prefix, u, y, v, du, dv) { this.put(u, y, v, `${prefix}_${"nesw"[this.facingToward(du, dv)]}`); }

  /** Pure function. The bounding box [x0, z0, x1, z1] of a frame rectangle. */
  rect(u0, v0, u1, v1) {
    const a = this.cell(u0, v0), b = this.cell(u1, v1);
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  }

  /** Pure function. The standing position {x, z} (cell middle) of a frame cell, for people and animals. */
  stand(u, v) { const [x, z] = this.cell(u, v); return {x: x + 0.5, z: z + 0.5}; }
}
