/**
 * Rooms that the tide fills: near the player, covered air (under a roof, a deck, an overhang) that is joined to open tide water below the
 * tide level becomes real water blocks; a sealed room stays dry. When the tide falls, the water this placed above the level drains again.
 *
 * How a pass works (spread over frames, FLOOD_STEPS cell visits per frame):
 * 1. seeds: for each loaded column near the player and each of its four neighbours, the covered air cells of the column that sit beside an
 *    open cell of the neighbour (y above the neighbour's opaque top) and below the tide: an opening the sea can come through;
 * 2. a breadth-first fill from the seeds through covered air below the tide (open cells are already sea: the tide surface covers them);
 * 3. each filled cell becomes still water (`water_8`), placed without telling the block simulation (it stays put) and without saving it as
 *    an edit (the runtime keeps the list and re-floods after a load).
 * A pass runs when the level steps up a whole block, when a block changes near the player below the tide, when a column comes in, and
 * when the player has moved FLOOD_MOVE blocks since the last pass.
 */
import {ID} from "../../blocks.js";
import {CS} from "../../constants.js";

/** Horizontal reach of a pass round the player (blocks): the loaded columns close by; farther rooms fill as you come near. */
export const FLOOD_RADIUS = 40;
/** Cell visits per frame (a frame-time budget: a pass that ran whole took ~20 ms at the ferry; each placed block also re-meshes its section in a worker). */
const FLOOD_STEPS = 1500;
/** Water blocks placed or drained per frame (the same budget reason). */
const PLACE_STEPS = 120;
/** A new pass once the player is this far from the last pass's centre (blocks). */
const FLOOD_MOVE = 16;
/** The six neighbour steps. */
const SIX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/** Cell key layout: y in 8 bits, z and x in 22 bits each after an offset of 2^21 (52 bits: a number stays exact up to 2^53). So keys name
 *  cells within ±2^21 blocks of the middle; the float32 vertex positions of the meshes break down long before that. */
const KEY_SHIFT = 2 ** 21, KEY_Z = 256, KEY_X = 2 ** 22 * KEY_Z;

/**
 * Pure function. A number naming a cell (y 0..255): number keys keep the per-visit cost of the fill low (string keys took most of it).
 * @example cellKey(1, 2, 3) // 2251801424298754
 * @example cellOf(cellKey(-5, 40, 7)) // [-5, 40, 7]
 */
export const cellKey = (x, y, z) => (x + KEY_SHIFT) * KEY_X + (z + KEY_SHIFT) * KEY_Z + y;

/** Pure function. The cell of a key. @example cellOf(cellKey(1, 2, 3)) // [1, 2, 3] */
export function cellOf(k) {
  const y = k % KEY_Z, rest = (k - y) / KEY_Z, z = rest % (KEY_X / KEY_Z);
  return [(rest - z) / (KEY_X / KEY_Z) - KEY_SHIFT, y, z - KEY_SHIFT];
}

/** Pure function. The "x,y,z" text the save keeps for a cell key. @example keyText(cellKey(-5, 40, 7)) // "-5,40,7" */
export const keyText = k => cellOf(k).join(",");

export class RoomFlood {
  /**
   * @param {object} world - world.js World
   * @param {string[]} [flooded] - "x,y,z" of the cells placed by an earlier session (from the save)
   */
  constructor(world, flooded = []) {
    this.world = world; this.water = ID.water_8;
    /** Cells this placed that are still water. */
    this.flooded = new Set(flooded.map(t => { const [x, y, z] = t.split(",").map(Number); return cellKey(x, y, z); }));
    this.job = null; this.wanted = true; this.centre = null; this.lastFloor = -Infinity; this.toPlace = []; this.toDrain = []; this.placing = false;
    world.on("block", (x, y, z) => { if (!this.placing && this.centre && y < this.level && Math.abs(x - this.centre[0]) < FLOOD_RADIUS && Math.abs(z - this.centre[2]) < FLOOD_RADIUS) this.wanted = true; });
    world.on("ready", col => { if (this.centre && Math.abs(col.cx * CS - this.centre[0]) < FLOOD_RADIUS + CS && Math.abs(col.cz * CS - this.centre[2]) < FLOOD_RADIUS + CS) this.wanted = true; });
    this.level = 0;
  }

  /** Query. Opaque top of a column cell, or null where the column is not ready. */
  top(x, z) {
    const col = this.world.column(x >> 4, z >> 4);
    return col?.ready ? col.opaqueTop[(z & 15) * CS + (x & 15)] : null;
  }

  /** Query. Whether a cell is covered air or water below the tide (a cell the sea can fill or has filled, but the surface does not show). */
  fillable(x, y, z) {
    if (y >= Math.floor(this.level)) return false;
    const t = this.top(x, z);
    if (t === null || y >= t) return false;
    const id = this.world.getBlock(x, y, z);
    return id === 0 || id === this.water;
  }

  /**
   * Command. One frame of flooding and draining.
   * @param {number} level - tide level
   * @param {number[]} at - player position
   */
  update(level, at) {
    this.level = level;
    const floor = Math.floor(level);
    if (floor > this.lastFloor) this.wanted = true;
    if (floor < this.lastFloor) for (const k of this.flooded) if (k % KEY_Z >= floor) this.toDrain.push(k);
    this.lastFloor = floor;
    if (!this.centre || Math.hypot(at[0] - this.centre[0], at[2] - this.centre[2]) > FLOOD_MOVE) this.wanted = true;
    if (this.wanted && !this.job) { this.wanted = false; this.centre = [Math.floor(at[0]), 0, Math.floor(at[2])]; this.job = this.pass(this.centre); }
    if (this.job && this.job.next().done) this.job = null;
    this.place();
  }

  /**
   * Command (a generator: yields after every FLOOD_STEPS visits). One pass round a centre: finds the openings, fills from them, queues the
   * cells to turn to water.
   */
  *pass([cx, , cz]) {
    const seen = new Set(), queue = [];
    let steps = 0;
    for (let z = cz - FLOOD_RADIUS; z <= cz + FLOOD_RADIUS; z++) for (let x = cx - FLOOD_RADIUS; x <= cx + FLOOD_RADIUS; x++) {
      const t = this.top(x, z);
      if (t === null) continue;
      for (const [dx, , dz] of [SIX[0], SIX[1], SIX[4], SIX[5]]) {
        const nt = this.top(x + dx, z + dz);
        if (nt === null || nt >= t) continue;
        for (let y = nt + 1; y < Math.min(t, Math.floor(this.level)); y++, steps++) if (this.fillable(x, y, z) && this.world.getBlock(x + dx, y, z + dz) === 0) { const k = cellKey(x, y, z); if (!seen.has(k)) { seen.add(k); queue.push([x, y, z]); } }
      }
      if (++steps >= FLOOD_STEPS) { steps = 0; yield; } // a column and every cell it checked count as visits
    }
    for (let i = 0; i < queue.length; i++) {
      const [x, y, z] = queue[i];
      if (this.world.getBlock(x, y, z) === 0) this.toPlace.push(cellKey(x, y, z)); // cells already water from an earlier pass stay
      for (const [dx, dy, dz] of SIX) {
        const nx = x + dx, ny = y + dy, nz = z + dz;
        if (ny < 0 || Math.abs(nx - cx) > FLOOD_RADIUS || Math.abs(nz - cz) > FLOOD_RADIUS) continue; // y below 0 has no key (and no room)
        const k = cellKey(nx, ny, nz);
        if (seen.has(k) || !this.fillable(nx, ny, nz)) continue;
        seen.add(k); queue.push([nx, ny, nz]);
      }
      if ((steps += SIX.length) >= FLOOD_STEPS) { steps = 0; yield; } // each neighbour checked is a visit
    }
  }

  /** Command. Places and drains queued cells, PLACE_STEPS a frame. */
  place() {
    let n = 0;
    this.placing = true; // its own edits do not ask for a new pass
    while (this.toDrain.length && n < PLACE_STEPS) {
      const k = this.toDrain.pop(), [x, y, z] = cellOf(k);
      this.flooded.delete(k); n++;
      if (this.world.getBlock(x, y, z) === this.water) this.world.setBlock(x, y, z, 0, false);
    }
    while (this.toPlace.length && n < PLACE_STEPS) {
      const k = this.toPlace.pop(), [x, y, z] = cellOf(k);
      if (y >= Math.floor(this.level) || this.world.getBlock(x, y, z) !== 0) continue;
      this.world.setBlock(x, y, z, this.water, false); this.flooded.add(k); n++;
    }
    this.placing = false;
  }

  /** Query. How many cells this holds as water now, and how many wait. */
  stats() { return {flooded: this.flooded.size, queued: this.toPlace.length, draining: this.toDrain.length, busy: !!this.job}; }

  /** Query. The cells to remember in the save. */
  toJSON() { return [...this.flooded].map(keyText); }
}

