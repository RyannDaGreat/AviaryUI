// Coherence checker, part 2: where a player can walk. A flood fill over standable cells with the moves a player has:
// walk, step up one block, drop one, climb ladders and ropes, swim. Doors and gates count as open.
import {blocks} from "./world.mjs";
import {multiblockInfo} from "../../src/game/multiblock/define.js";

/** A flood fill that stops at this many cells and calls the area open: far bigger than any room, house or courtyard. */
export const OPEN_CELLS = 3500;
/** The farthest a player drops (blocks) while walking off an edge: the same as the step up, so every move can be undone and a flood finds true connection. */
const MAX_DROP = 1;
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** Per block id: 1 when a body passes through it (air, plants, open doors, water; not rock, not lava, not damaging plants). */
const PASS = new Uint8Array(blocks.length), SUPPORT = new Uint8Array(blocks.length), CLIMB = new Uint8Array(blocks.length), WATER = new Uint8Array(blocks.length);
for (const d of blocks) {
  const door = /^(door|gate|garage|portcullis|shutter|trapdoor)/.test(multiblockInfo(d.id)?.kind ?? "");
  const deadly = d.liquid === "lava" || d.damage > 0;
  PASS[d.id] = door || (!d.solid && !deadly) ? 1 : 0;
  SUPPORT[d.id] = d.solid && !d.liquid && !door ? 1 : 0;
  CLIMB[d.id] = d.climb ? 1 : 0;
  WATER[d.id] = d.liquid === "water" ? 1 : 0;
}
PASS[0] = 1;

/** Pure function. A number that names a cell (x and z within +-2^20, y within 0..511 after the shift). @example cellKey(1, 2, 3) === cellKey(1, 2, 3) // true */
const cellKey = (x, y, z) => ((x + 1048576) * 2097152 + (z + 1048576)) * 1024 + (y + 512);

/** Walkable space of a world, with memoised floods. Command (fills caches). */
export class Walker {
  /** @param {{getBlock: Function}} world */
  constructor(world) { this.w = world; this.comp = new Map(); this.open = []; }

  pass(x, y, z) { return PASS[this.w.getBlock(x, y, z)] === 1; }

  /** Query. Whether a body can stand with its feet in this cell: free feet and head, and a floor, water or a ladder at the feet. */
  standable(x, y, z) {
    const f = this.w.getBlock(x, y, z);
    if (!PASS[f] || !this.pass(x, y + 1, z)) return false;
    return CLIMB[f] === 1 || WATER[f] === 1 || SUPPORT[this.w.getBlock(x, y - 1, z)] === 1;
  }

  /** Query. The cells a body at (x, y, z) can move to in one step. */
  *moves(x, y, z) {
    const here = this.w.getBlock(x, y, z);
    if (CLIMB[here] || WATER[here]) {
      for (const dy of [1, -1]) if (PASS[this.w.getBlock(x, y + dy, z)] && (this.standable(x, y + dy, z) || CLIMB[this.w.getBlock(x, y + dy, z)] || WATER[this.w.getBlock(x, y + dy, z)])) yield [x, y + dy, z];
    }
    for (const [dx, dz] of SIDES) {
      const nx = x + dx, nz = z + dz;
      if (this.standable(nx, y + 1, nz) && this.pass(x, y + 2, z)) { yield [nx, y + 1, nz]; continue; }
      if (!this.pass(nx, y, nz) || !this.pass(nx, y + 1, nz)) continue;
      for (let dy = 0; dy >= -MAX_DROP; dy--) {
        if (this.standable(nx, y + dy, nz)) { yield [nx, y + dy, nz]; break; }
        if (!this.pass(nx, y + dy, nz)) break;
      }
    }
  }

  /**
   * Command (memoised). Floods from a cell, at most OPEN_CELLS cells, within an optional rectangle [x0, z0, x1, z1].
   *
   * @returns {{open: boolean, size: number, id: number}|null} null when the start cell cannot be stood in
   */
  component(x, y, z, rect = null) {
    if (!this.standable(x, y, z)) return null;
    const k0 = cellKey(x, y, z);
    if (this.comp.has(k0)) return this.comp.get(k0);
    const info = {open: false, size: 0, id: this.open.length};
    const queue = [[x, y, z]], seen = [k0];
    this.comp.set(k0, info);
    for (let i = 0; i < queue.length; i++) {
      const [cx, cy, cz] = queue[i];
      for (const [nx, ny, nz] of this.moves(cx, cy, cz)) {
        if (rect && (nx < rect[0] || nx > rect[2] || nz < rect[1] || nz > rect[3])) { info.open = true; continue; } // reaches the edge of the area searched
        const k = cellKey(nx, ny, nz), known = this.comp.get(k);
        if (known) { if (known !== info) info.open ||= known.open; continue; } // another flood reached here: it was cut off at OPEN_CELLS, so this one is open too
        this.comp.set(k, info); queue.push([nx, ny, nz]);
      }
      if (queue.length > OPEN_CELLS) { info.open = true; break; }
    }
    info.size = queue.length;
    this.open.push(info);
    return info;
  }

  /** Query. The nearest standable cell to a point: the cell itself, or one up to `up` above or `down` below it. */
  stand(x, y, z, up = 1, down = 2) {
    for (let dy = 0; dy <= up; dy++) if (this.standable(x, y + dy, z)) return [x, y + dy, z];
    for (let dy = 1; dy <= down; dy++) if (this.standable(x, y - dy, z)) return [x, y - dy, z];
    return null;
  }

  /** Query. Whether any standable cell within `r` blocks sideways of the point (and one above, two below) belongs to an open area. */
  openNear(x, y, z, r = 2) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) for (let dy = 1; dy >= -2; dy--) {
      if (!this.standable(x + dx, y + dy, z + dz)) continue;
      if (this.component(x + dx, y + dy, z + dz)?.open) return true;
    }
    return false;
  }
}
