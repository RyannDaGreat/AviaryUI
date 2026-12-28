/**
 * The Salt Bed's thin crust (agents/plans/underground_biomes.md, C2): a floor block over a pit that holds the first step and gives way on the second.
 * The player's feet are watched in the open world (dungeons/traps/floor.js does the same for dungeon floors, but only inside a dungeon): a crust cell
 * that is stepped onto a second time creaks and shakes for CRUST_TELL seconds, then falls. The fall is a temporary change (world.setBlock with
 * record false), so a save never keeps a half-sprung floor and a chunk that reloads has its crust back.
 *
 * Any block with a `crumbles` number works the same way (holds that many steps): the Rotten Root of the Root Caverns has 0, so the first step starts it. A block with `chain`
 * also drags the cells of its own kind beside it down, a CHAIN_TELL later, so a bridge of rotten roots goes in a run.
 */
import {ID, blocks} from "../../blocks.js";
import {cellsUnder} from "../../dungeons/traps/table.js";

/** Seconds a stepped-on crust shakes before it falls: longer than the 0.8 s of warning every underground hazard gives. */
export const CRUST_TELL = 0.9;
/** Arrivals on one crust cell that it holds: the arrival after these breaks it. */
export const CRUST_HOLDS = 1;
/** Seconds a cell that a falling neighbour drags down (a block with `chain`) shakes before it falls: short, so a whole rotten root goes in a run, but it still creaks first. */
export const CHAIN_TELL = 0.25;
/** The cells beside a cell that a fall drags down: the four round it, the one over it and the one under it. */
const NEIGHBOURS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];

/**
 * Pure function. How many arrivals a block holds before it breaks under the player: the Thin Salt Crust holds CRUST_HOLDS, a block with a `crumbles` number (the Rotten Root: 0, it
 * gives way at the first step) holds that many, any other block is not a crumbling floor (undefined).
 *
 * @param {number} id - block id @returns {number|undefined}
 * @example holdsOf(ID.salt_crust) // 1
 * @example holdsOf(ID.rotten_root) // 0
 * @example holdsOf(ID.stone) // undefined
 */
export const holdsOf = id => id === ID.salt_crust ? CRUST_HOLDS : blocks[id]?.crumbles;
/** Seconds between two puffs of dust while a crust shakes; dust of a shake and of the fall: colour, count, speed, size, life, lift (game.particles.burst). */
const DUST_EVERY = 0.15, SHAKE_DUST = [[0.86, 0.8, 0.78], 3, 0.6, 0.07, 0.5, 0.4], FALL_DUST = [[0.86, 0.8, 0.78], 14, 1.6, 0.1, 0.9, 0.2];

/**
 * Pure function. The key of a cell for the maps below.
 *
 * @example cellKey(1, -2, 3) // "1,-2,3"
 */
export const cellKey = (x, y, z) => `${x},${y},${z}`;

/**
 * Pure function. Whether an arrival on a cell that has been arrived on `before` times breaks it.
 *
 * @param {number} before - arrivals counted before this one @param {number} [holds] - arrivals the block holds (CRUST_HOLDS for the salt crust)
 * @returns {boolean}
 * @example breaksOnArrival(0) // false
 * @example breaksOnArrival(1) // true
 * @example breaksOnArrival(0, 0) // true (a rotten root gives way at once)
 */
export const breaksOnArrival = (before, holds = CRUST_HOLDS) => before >= holds;

/** Command (keeps state). Watches the cells under the player's feet for thin crust. */
export class CrustWatch {
  /** @param {object} game - needs `world`, `particles.burst` and `sound(name, x, y, z)` */
  constructor(game) { this.g = game; this.arrivals = new Map(); this.shaking = new Map(); this.under = new Set(); }

  /** Command. Forgets everything (a world stops or a new one starts). */
  clear() { this.arrivals.clear(); this.shaking.clear(); this.under.clear(); }

  /**
   * Command. One frame: counts new arrivals on crust cells, shakes and drops the broken ones.
   *
   * @param {number} dt - seconds @param {object|null} body - the player's body when standing on the ground, else null
   */
  update(dt, body) {
    const w = this.g.world;
    if (!w) return;
    const now = new Set();
    if (body) for (const [x, y, z] of cellsUnder(body)) {
      const holds = holdsOf(w.getBlock(x, y, z));
      if (holds === undefined) continue;
      const k = cellKey(x, y, z);
      now.add(k);
      if (this.under.has(k) || this.shaking.has(k)) continue;
      const before = this.arrivals.get(k) ?? 0;
      this.arrivals.set(k, before + 1);
      if (breaksOnArrival(before, holds)) { this.shaking.set(k, {x, y, z, t: CRUST_TELL, dust: 0}); this.g.sound("dg_creak", x + 0.5, y + 1, z + 0.5); }
    }
    this.under = now;
    for (const [k, c] of this.shaking) {
      c.t -= dt;
      if ((c.dust -= dt) <= 0) { c.dust = DUST_EVERY; this.g.particles.burst([c.x + 0.5, c.y + 1, c.z + 0.5], ...SHAKE_DUST); }
      if (c.t > 0) continue;
      const id = w.getBlock(c.x, c.y, c.z);
      w.setBlock(c.x, c.y, c.z, 0, false);
      if (blocks[id]?.chain) this.drag(id, c);
      this.g.particles.burst([c.x + 0.5, c.y + 0.5, c.z + 0.5], ...FALL_DUST);
      this.g.sound("dg_crumble", c.x + 0.5, c.y + 0.5, c.z + 0.5);
      this.shaking.delete(k); this.arrivals.delete(k);
    }
  }

  /**
   * Command. A cell of a `chain` block has fallen: every cell of the same block beside it starts to shake (CHAIN_TELL), so a rotten root goes down in a run.
   *
   * @param {number} id - the block that fell @param {{x: number, y: number, z: number}} c - its cell
   */
  drag(id, c) {
    for (const [dx, dy, dz] of NEIGHBOURS) {
      const x = c.x + dx, y = c.y + dy, z = c.z + dz, k = cellKey(x, y, z);
      if (this.g.world.getBlock(x, y, z) === id && !this.shaking.has(k)) this.shaking.set(k, {x, y, z, t: CHAIN_TELL, dust: 0});
    }
  }
}
