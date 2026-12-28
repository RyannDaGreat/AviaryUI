/**
 * Rolling boulders (agents/plans/dungeons.md section 4): a triggered boulder gate grinds for BOULDER_TELL seconds (dust and a deep rumble),
 * then lets out a stepped ball of three blocks across in front of its face. It drops to the floor, then rolls along the gate's facing,
 * speeding up to BOULDER_SPEED_SHARE of a sprint, and breaks on the first block in its way. Meeting the player hurts and throws them. A gate
 * re-arms after BOULDER_REARM seconds. The ball is an assembly (not solid: it hurts and pushes instead).
 */
import {ID} from "../../blocks.js";
import {quatFromAxisAngle} from "../../assembly/math.js";
import {FACINGS} from "../geometry.js";
import {solidAt} from "./table.js";
import {rotate} from "./blades.js";
import {BOULDER_TELL, BOULDER_SPEED_SHARE, BOULDER_ACCEL, BOULDER_DAMAGE, BOULDER_PUSH, BOULDER_REARM, SPRINT_SPEED, GRAVITY} from "../constants.js";
import {isTargetable} from "../../targeting.js";

/** The ball's radius (blocks): three blocks across. */
const RADIUS = 1.5;
/** Throw upward when it hits (blocks/s), seconds between two hits, dust of the grinding gate and of the break. */
const HIT_LIFT = 5, HIT_COOLDOWN = 1, GRIND_DUST = [[0.5, 0.46, 0.4], 5, 1.2, 0.09, 0.6, 0.3], BREAK_DUST = [[0.5, 0.46, 0.4], 40, 3, 0.16, 1.2, 0.5];
/** Seconds between grinding dust puffs, and a boulder gives up after this many seconds of rolling (it would have met a wall long before). */
const DUST_EVERY = 0.2, MAX_LIFE = 30;

/**
 * Pure function. The cells of the stepped ball round (0, 0, 0): the 3 x 3 x 3 cube without its eight corners.
 *
 * @example ballCells().length // 19
 */
export function ballCells() {
  const out = [];
  for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) if (Math.abs(x) + Math.abs(y) + Math.abs(z) < 3) out.push([x, y, z]);
  return out;
}

export class Boulders {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.list = []; // {state: "grind" | "roll", t, c: [x, y, z] centre, facing, v, vy, angle, asm, gate, cool, dust, block}
    this.armed = new Map(); // gate key -> seconds until it may roll again
  }

  /** Query. Whether a boulder is out or a gate is re-arming. */
  get busy() { return this.list.length + this.armed.size > 0; }

  /** Command. A gate at a cell is triggered: it grinds, then lets a boulder out of its face (`kindShort`: the stone the ball is made of). */
  roll(x, y, z, facing, kindShort) {
    const k = `${x},${y},${z}`;
    if (this.armed.has(k)) return false;
    this.armed.set(k, BOULDER_REARM);
    const [dx, dz] = FACINGS[facing];
    this.list.push({state: "grind", t: BOULDER_TELL, c: [x + 0.5 + dx * 2, y + 0.5, z + 0.5 + dz * 2], facing, v: 0, vy: 0, angle: 0, asm: null, gate: [x, y, z], cool: 0, dust: 0, block: ID[`dg_${kindShort}_carved`] ?? ID.dg_vine_carved});
    this.g.sound("dg_grind", x + 0.5, y + 0.5, z + 0.5);
    return true;
  }

  /** Query. Whether any cell of the ball's leading face (or of its bottom when `below`) is solid at centre c. */
  blocked(c, facing, below) {
    const w = this.g.world, [dx, dz] = FACINGS[facing], [rx, rz] = [-dz, dx];
    const cx = Math.floor(c[0]), cy = Math.floor(c[1]), cz = Math.floor(c[2]);
    for (let s = -1; s <= 1; s++) for (let u = -1; u <= 1; u++) {
      if (below ? solidAt(w, cx + dx * s + rx * u, cy - 2, cz + dz * s + rz * u) : solidAt(w, cx + dx * 2 + rx * s, cy + u, cz + dz * 2 + rz * s)) return true;
    }
    return false;
  }

  /** Command. One frame of every boulder. */
  update(dt) {
    const g = this.g, b = g.player.body;
    for (const [k, t] of this.armed) { if (t - dt <= 0) this.armed.delete(k); else this.armed.set(k, t - dt); }
    this.list = this.list.filter(o => {
      if (o.state === "grind") {
        o.t -= dt;
        if ((o.dust -= dt) <= 0) { o.dust = DUST_EVERY; g.particles.burst([o.gate[0] + 0.5, o.gate[1] + 0.5, o.gate[2] + 0.5], ...GRIND_DUST); }
        if (o.t > 0) return true;
        o.state = "roll"; o.t = 0;
        const cells = ballCells().map(([x, y, z]) => [Math.floor(o.c[0]) + x, Math.floor(o.c[1]) + y, Math.floor(o.c[2]) + z, o.block]);
        o.asm = g.assemblies.createAssembly(cells, [Math.floor(o.c[0]), Math.floor(o.c[1]), Math.floor(o.c[2])], {kind: "dg_boulder", name: "Boulder"});
        o.asm.owner = "dungeons"; // not saved
        g.assemblies.movers.delete(o.asm); // not solid: it hurts and pushes instead
        g.sound("dg_roll", ...o.c);
      }
      o.t += dt;
      const [dx, dz] = FACINGS[o.facing];
      if (!this.blocked(o.c, o.facing, true)) { o.vy -= GRAVITY * dt; o.c[1] += o.vy * dt; }
      else {
        if (o.vy < -1) g.sound("dg_slam", ...o.c);
        o.vy = 0; o.c[1] = Math.floor(o.c[1]) + 0.5;
        o.v = Math.min(SPRINT_SPEED * BOULDER_SPEED_SHARE, o.v + BOULDER_ACCEL * dt);
        const step = o.v * dt;
        if (this.blocked([o.c[0] + dx * step, o.c[1], o.c[2] + dz * step], o.facing, false) || o.t > MAX_LIFE) return this.smash(o);
        o.c[0] += dx * step; o.c[2] += dz * step;
        o.angle += step / RADIUS;
      }
      const q = quatFromAxisAngle([dz, 0, -dx], o.angle), off = rotate(q, [0.5, 0.5, 0.5]);
      o.asm.setPose([o.c[0] - off[0], o.c[1] - off[1], o.c[2] - off[2]], q);
      o.cool -= dt;
      const near = Math.hypot(b.x - o.c[0], b.y + b.h / 2 - o.c[1], b.z - o.c[2]) < RADIUS + b.w / 2 + 0.2;
      if (near && o.cool <= 0 && isTargetable(g.player)) { g.hurtPlayer(BOULDER_DAMAGE, o.c[0] - dx * 3, o.c[2] - dz * 3, BOULDER_PUSH, "dg_boulder"); g.player.body.vy = HIT_LIFT; o.cool = HIT_COOLDOWN; }
      return true;
    });
  }

  /** Command. A boulder breaks on a wall: dust, a crash, gone. Returns false (filter). */
  smash(o) {
    const g = this.g;
    g.particles.burst([...o.c], ...BREAK_DUST);
    g.sound("dg_crash", ...o.c);
    g.assemblies.remove(o.asm);
    return false;
  }

  /** Command. Removes every boulder. */
  clear() { for (const o of this.list) if (o.asm) this.g.assemblies.remove(o.asm); this.list = []; this.armed.clear(); }
}
