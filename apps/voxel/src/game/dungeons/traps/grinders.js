/**
 * Grinding walls (agents/plans/dungeons.md section 4, Anvil Vault): a grinder block in a wall drives an iron ram, two blocks tall, out along
 * its facing and back, forever: out over a third of GRIND_CYCLE, a pause, back, a pause. The ram stops one block short of whatever is in front,
 * so the far wall keeps a nook where a body is safe. A ram that meets the player hurts and shoves them along its facing, once per cycle. The
 * tells: the grinding as it starts out, the grooves in the floor along its path. Each grinder's phase comes from its position, so a row of them
 * is out of step. The ram is a non-colliding assembly built only while the player is within ACTIVE_RANGE.
 */
import {ID} from "../../blocks.js";
import {IDENTITY_QUAT} from "../../assembly/math.js";
import {FACINGS, hashInts} from "../geometry.js";
import {trapOf, solidAt, LANE_RANGE} from "./table.js";
import {Placed} from "./placed.js";
import {GRIND_CYCLE, GRIND_DAMAGE, GRIND_PUSH, ACTIVE_RANGE} from "../constants.js";

/** A ram's assembly is let go this much beyond ACTIVE_RANGE (so standing at the edge does not rebuild it every frame). */
const KEEP_EXTRA = 8;
/** How near (blocks) the player must be to hear a ram start out. */
const GRIND_HEAR = 20;
/** Rows the ram covers over its grinder's own row (it is two blocks tall: feet and chest of a player). */
const RAM_ROWS = 2;

/** Pure function. Smooth start and stop of a move over x in [0, 1]. @example smooth(0.5) // 0.5 */
const smooth = x => x * x * (3 - 2 * x);

/**
 * Pure function. How far (blocks) a ram is out at time t: out over a third of the cycle, held a sixth, back a third, home a sixth.
 *
 * @param {number} t - seconds
 * @param {number} phase - 0..1, the grinder's offset in its cycle
 * @param {number} reach - blocks it goes out
 * @returns {number} 0..reach
 * @example grindExtent(0, 0, 10) // 0
 * @example grindExtent(GRIND_CYCLE / 3, 0, 10) // 10 (fully out)
 * @example grindExtent(GRIND_CYCLE * 0.9, 0, 10) // 0 (home)
 */
export function grindExtent(t, phase, reach) {
  const s = (((t / GRIND_CYCLE + phase) % 1) + 1) % 1 * 6; // sixths of the cycle
  if (s < 2) return reach * smooth(s / 2);
  if (s < 3) return reach;
  if (s < 5) return reach * (1 - smooth((s - 3) / 2));
  return 0;
}

export class Grinders extends Placed {
  /** @param {object} game */
  constructor(game) {
    super(game, b => b.trap?.type === "grinder");
    this.time = 0;
  }

  /** Pure function. A grinder's record: facing, phase (from its position), reach (found later), assembly, last extent, hit cooldown. */
  make(x, y, z, id) { return {x, y, z, facing: trapOf(id).facing, phase: (hashInts(x, y, z, 7) % 1000) / 1000, reach: null, asm: null, last: 0, cool: 0}; }

  /** Command. A grinder went away: its ram goes too. */
  release(r) { if (r.asm) this.g.assemblies.remove(r.asm); }

  /** Query. How far a ram can go: the free cells in front over both its rows, less one (the nook), or null while they are not loaded. */
  reachOf(r) {
    const w = this.g.world, [dx, dz] = FACINGS[r.facing];
    for (let k = 1; k <= LANE_RANGE; k++) {
      for (let dy = 0; dy < RAM_ROWS; dy++) {
        const id = w.getBlock(r.x + dx * k, r.y + dy, r.z + dz * k);
        if (id < 0) return null;
        if (solidAt(w, r.x + dx * k, r.y + dy, r.z + dz * k)) return Math.max(0, k - 2);
      }
    }
    return LANE_RANGE - 1;
  }

  /** Command. One frame: rams near the player move; a ram that meets the player hurts and shoves them. */
  update(dt) {
    this.time += dt;
    const g = this.g, b = g.player.body;
    for (const r of this.items.values()) {
      const d = Math.hypot(r.x + 0.5 - b.x, r.z + 0.5 - b.z, (r.y - b.y) * 0.5);
      if (d > ACTIVE_RANGE + KEEP_EXTRA) { if (r.asm) { g.assemblies.remove(r.asm); r.asm = null; } continue; }
      if (d > ACTIVE_RANGE && !r.asm) continue;
      r.reach ??= this.reachOf(r);
      if (!r.reach) continue;
      if (!r.asm) this.build(r);
      const [dx, dz] = FACINGS[r.facing], ext = grindExtent(this.time, r.phase, r.reach);
      r.asm.setPose([r.x + dx * ext, r.y, r.z + dz * ext], IDENTITY_QUAT);
      if (r.last === 0 && ext > 0 && d < GRIND_HEAR) g.sound("dg_grind_wall", r.x + 0.5 + dx, r.y + 1, r.z + 0.5 + dz);
      r.last = ext; r.cool -= dt;
      const fx = r.x + 0.5 + dx * ext, fz = r.z + 0.5 + dz * ext; // the ram's middle
      if (ext > 0 && r.cool <= 0 && Math.abs(b.x - fx) < 0.5 + b.w / 2 && Math.abs(b.z - fz) < 0.5 + b.w / 2 && b.y < r.y + RAM_ROWS && b.y + b.h > r.y) {
        g.hurtPlayer(GRIND_DAMAGE, b.x - dx, b.z - dz, GRIND_PUSH, "dg_grinder");
        r.cool = GRIND_CYCLE / 2; // once per cycle
      }
    }
  }

  /** Command. Builds a grinder's ram: two iron blocks over each other, home inside the grinder's own cell and the wall above it. */
  build(r) {
    const cells = [];
    for (let dy = 0; dy < RAM_ROWS; dy++) cells.push([r.x, r.y + dy, r.z, ID.dg_grinder_ram]);
    r.asm = this.g.assemblies.createAssembly(cells, [r.x, r.y, r.z], {kind: "dg_grinder", name: "Grinding Ram"});
    r.asm.owner = "dungeons"; // not saved: the grinder block makes it again
    this.g.assemblies.movers.delete(r.asm); // not solid: it hurts and shoves instead
  }

  /** Query. Whether any ram is built. */
  get busy() { for (const r of this.items.values()) if (r.asm) return true; return false; }
}
