/**
 * Swinging blades (agents/plans/dungeons.md section 4): a blade pivot in a ceiling swings an arm with a three-block blade under it, across
 * its axis (blade_x swings along x), forever, BLADE_PERIOD seconds there and back over BLADE_ARC radians each side. Each pivot's phase comes
 * from its position, so a row of blades is out of step. The arm reaches down to a block over the floor below. A blade is an assembly (block
 * textures and light) built only while the player is within ACTIVE_RANGE; farther, a pivot costs one Map entry.
 */
import {blocks, ID} from "../../blocks.js";
import {quatFromAxisAngle, quatMul, quatFromYaw, IDENTITY_QUAT} from "../../assembly/math.js";
import {hashInts} from "../geometry.js";
import {trapOf} from "./table.js";
import {Placed} from "./placed.js";
import {BLADE_PERIOD, BLADE_ARC, BLADE_DAMAGE, BLADE_PUSH, ACTIVE_RANGE} from "../constants.js";
import {isTargetable} from "../../targeting.js";

/** The arm stops this far over the floor (blocks), the deepest it looks for one, and a blade's half width (three blocks wide). */
const FLOOR_GAP = 0.4, MAX_ARM = 24, BLADE_HALF = 1.5;
/** A blade's assembly is let go this much beyond ACTIVE_RANGE (so standing at the edge does not rebuild it every frame). */
const KEEP_EXTRA = 8;
/** Seconds between two hits of the same blade, and how near (blocks) the player must be to hear its whoosh. */
const HIT_COOLDOWN = 0.8, WHOOSH_RANGE = 20;
/** Half thickness of the blade's hit box across its swing, and its half height. */
const HIT_THICK = 0.25, HIT_HALF_H = 0.5;

/**
 * Pure function. A blade's swing angle at a time (radians from straight down).
 *
 * @example swingAngle(0, 0) // 0
 * @example Math.abs(swingAngle(BLADE_PERIOD / 4, 0) - BLADE_ARC) < 1e-9 // true
 */
export const swingAngle = (t, phase) => BLADE_ARC * Math.sin((2 * Math.PI * t) / BLADE_PERIOD + phase);

export class Blades extends Placed {
  /** @param {object} game */
  constructor(game) {
    super(game, b => b.trap?.type === "blade");
    this.time = 0;
  }

  /** Pure function. A pivot's record: its axis, its phase (from its position), arm length (cells, found later), assembly, last angle, hit cooldown. */
  make(x, y, z, id) { return {x, y, z, axis: trapOf(id).axis, phase: (hashInts(x, y, z, 5) % 6283) / 1000, arm: null, asm: null, last: 0, cool: 0}; }

  /** Command. A pivot went away: its blade goes too. */
  release(p) { if (p.asm) this.g.assemblies.remove(p.asm); }

  /** Query. Arm length in cells under a pivot (to a block over the floor), or null while the floor is not loaded. */
  armOf(p) {
    const w = this.g.world;
    for (let d = 1; d <= MAX_ARM; d++) {
      const id = w.getBlock(p.x, p.y - d, p.z);
      if (id < 0) return null;
      if (id > 0 && blocks[id].solid) return Math.max(1, Math.floor(d - 1 - FLOOR_GAP));
    }
    return MAX_ARM;
  }

  /** Command. Builds a pivot's blade assembly: the arm cells and the blade, hung from the pivot. */
  build(p) {
    const n = p.arm, cells = [];
    for (let i = 1; i < n; i++) cells.push([p.x, p.y - i, p.z, ID.dg_blade_rod]);
    for (let k = -1; k <= 1; k++) cells.push([p.x + k, p.y - n, p.z, ID.dg_blade]);
    p.asm = this.g.assemblies.createAssembly(cells, [p.x, p.y, p.z], {kind: "dg_blade", name: "Swinging Blade"});
    p.asm.owner = "dungeons"; // not saved: the pivot block makes it again
    this.g.assemblies.movers.delete(p.asm); // not solid: it hurts and pushes instead (update)
  }

  /** Command. One frame: blades near the player swing; a blade that meets the player hurts and pushes them. */
  update(dt, near) {
    this.time += dt;
    const g = this.g, b = g.player.body;
    for (const p of this.items.values()) {
      const d = Math.hypot(p.x + 0.5 - b.x, p.z + 0.5 - b.z, (p.y - b.y) * 0.5);
      if (d > ACTIVE_RANGE + KEEP_EXTRA || !near) { if (p.asm) { g.assemblies.remove(p.asm); p.asm = null; } continue; }
      if (d > ACTIVE_RANGE && !p.asm) continue;
      p.arm ??= this.armOf(p);
      if (p.arm === null) continue;
      if (!p.asm) this.build(p);
      const th = swingAngle(this.time, p.phase), along = p.axis === "x";
      const swing = along ? quatFromAxisAngle([0, 0, 1], th) : quatFromAxisAngle([1, 0, 0], -th);
      const q = along ? swing : quatMul(swing, quatFromYaw(Math.PI / 2));
      const pivot = [p.x + 0.5, p.y, p.z + 0.5], off = rotate(q, [0.5, 0, 0.5]);
      p.asm.setPose([pivot[0] - off[0], pivot[1] - off[1], pivot[2] - off[2]], q);
      if (Math.sign(th) !== Math.sign(p.last) && d < WHOOSH_RANGE) g.sound("dg_whoosh", pivot[0], pivot[1] - p.arm, pivot[2]);
      const omega = th - p.last;
      p.last = th; p.cool -= dt;
      const r = p.arm - 0.5, cs = [pivot[0] + (along ? Math.sin(th) * r : 0), pivot[1] - Math.cos(th) * r, pivot[2] + (along ? 0 : Math.sin(th) * r)];
      const halfX = along ? BLADE_HALF : HIT_THICK, halfZ = along ? HIT_THICK : BLADE_HALF;
      if (p.cool <= 0 && isTargetable(g.player) && Math.abs(b.x - cs[0]) < halfX + b.w / 2 && Math.abs(b.z - cs[2]) < halfZ + b.w / 2 && b.y < cs[1] + HIT_HALF_H && b.y + b.h > cs[1] - HIT_HALF_H) {
        const dir = Math.sign(omega) || 1;
        g.hurtPlayer(BLADE_DAMAGE, b.x - (along ? dir : 0), b.z - (along ? 0 : dir), BLADE_PUSH, "dg_blade");
        g.sound("dg_blade_hit", b.x, b.y + 1, b.z);
        p.cool = HIT_COOLDOWN;
      }
    }
  }

  /** Query. Whether any blade is built (the works keep ticking). */
  get busy() { for (const p of this.items.values()) if (p.asm) return true; return false; }
}

/**
 * Pure function. A vector rotated by a quaternion [x, y, z, w].
 *
 * @example rotate([0, 0, 0, 1], [1, 2, 3]) // [1, 2, 3]
 */
export function rotate([qx, qy, qz, qw], [vx, vy, vz]) {
  const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
  return [vx + qw * tx + qy * tz - qz * ty, vy + qw * ty + qz * tx - qx * tz, vz + qw * tz + qx * ty - qy * tx];
}

export {IDENTITY_QUAT};
