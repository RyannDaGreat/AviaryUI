/**
 * The painter of Downhold's floor plans: a small volume of block ids (SIDE x rows x SIDE, offsets from the shaft's middle, row 0 at the
 * bottom of a floor group) and the spots people use (marks). Plans paint through `Painter`; a painter made without a volume only collects
 * the marks, so the runtime can learn where the beds and benches are without painting anything.
 *
 * A `View` paints in a canonical frame turned by quarter turns (and mirrored across the u axis), so one room drawn for the east side is
 * the same room on all four sides.
 */
import {ID} from "../../blocks.js";
import {kindOf, partsOf} from "../../multiblock/define.js";
import {HALF, SIDE, turn, turnFacing} from "./shape.js";

/** A volume cell that is never written (outside the shaft). Block ids stay far below it. */
export const KEEP = 0xffff;

/**
 * Pure function. The id of a block key, failing loudly for a key that does not exist (a typo in a plan must not become air).
 *
 * @example typeof idOf("concrete") // "number"
 */
export function idOf(key) {
  const id = ID[key];
  if (id === undefined) throw new Error(`silo: no block "${key}"`);
  return id;
}

/** Pure function. The id of a furniture piece facing f (keys `piece`, `piece@1` .. `piece@3`). @example idOf("chair_white@2") === furnId("chair_white", 2) // true */
export const furnId = (key, f) => idOf(f ? `${key}@${f}` : key);

export class Painter {
  /**
   * Command. A painter of `rows` rows; with `paint` false it only collects marks.
   *
   * @param {number} rows @param {boolean} paint
   */
  constructor(rows, paint) {
    this.rows = rows;
    this.a = paint ? new Uint16Array(SIDE * SIDE * rows).fill(KEEP) : null;
    /** @type {Array<{kind: string, dx: number, r: number, dz: number, job?: string}>} spots of people (feet cell) */
    this.marks = [];
  }

  /** Command. Writes a block at an offset and row (dropped outside the volume). */
  set(dx, r, dz, id) {
    if (!this.a || r < 0 || r >= this.rows || dx < -HALF || dx > HALF || dz < -HALF || dz > HALF) return;
    this.a[(r * SIDE + dz + HALF) * SIDE + dx + HALF] = id;
  }

  /** Query. The block at an offset and row (KEEP outside, or in a marks-only painter). */
  get(dx, r, dz) {
    if (!this.a || r < 0 || r >= this.rows || dx < -HALF || dx > HALF || dz < -HALF || dz > HALF) return KEEP;
    return this.a[(r * SIDE + dz + HALF) * SIDE + dx + HALF];
  }

  /** Command. A view of this painter turned by q quarter turns, mirrored across u when `mirror`. */
  view(q, mirror = false) { return new View(this, q, mirror); }
}

export class View {
  /** Command. @param {Painter} p @param {number} q @param {boolean} mirror */
  constructor(p, q, mirror) { this.p = p; this.q = q; this.m = mirror ? -1 : 1; }

  /** Pure function. The world offset of a canonical (u, v). */
  at(u, v) { return turn(this.q, u, this.m * v); }

  /** Pure function. The world facing of a canonical facing (mirroring swaps -v and +v: north and south). */
  face(f) { return turnFacing(this.m < 0 && f % 2 === 0 ? (f + 2) % 4 : f, this.q); }

  /** Command. A block at canonical (u, r, v) (turned inline: this is the hot path of every plan). */
  set(u, r, v, id) {
    const q = this.q, w = this.m * v;
    this.p.set(q === 0 ? u : q === 1 ? -w : q === 2 ? -u : w, r, q === 0 ? w : q === 1 ? u : q === 2 ? -w : -u, id);
  }

  /** Query. The block at canonical (u, r, v). */
  get(u, r, v) { const [dx, dz] = this.at(u, v); return this.p.get(dx, r, dz); }

  /** Command. Fills an inclusive canonical box. */
  fill(u0, r0, v0, u1, r1, v1, id) {
    for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++)
      for (let v = Math.min(v0, v1); v <= Math.max(v0, v1); v++) for (let u = Math.min(u0, u1); u <= Math.max(u0, u1); u++) this.set(u, r, v, id);
  }

  /** Command. A furniture piece whose front faces canonical f. */
  furn(key, u, r, v, f) { this.set(u, r, v, furnId(key, this.face(f))); }

  /** Command. A bed: head at (u, v), foot one cell toward its front f. */
  bed(color, u, r, v, f) {
    const [su, sv] = [[0, -1], [1, 0], [0, 1], [-1, 0]][f];
    this.furn(`bed_single_${color}_head`, u, r, v, f); this.furn(`bed_single_${color}_foot`, u + su, r, v + sv, f);
  }

  /** Command. A multi-cell kind (a door) with its part (0, 0, 0) at canonical (u, r, v), front facing canonical f. */
  mb(key, u, r, v, f) {
    const [dx, dz] = this.at(u, v);
    for (const [x, y, z, id] of partsOf(kindOf(key), dx, r, dz, this.face(f))) this.p.set(x, y, z, id);
  }

  /** Command. A spot people use: kind "home", "eat", "work" (feet cell at canonical (u, r, v)), with the job it is for. */
  mark(kind, u, r, v, job) { const [dx, dz] = this.at(u, v); this.p.marks.push({kind, dx, r, dz, job}); }
}
