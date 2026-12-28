/**
 * The Sky to Hell and Back coaster at run time (coasters/hell.js), a part of the vast/ runtime (vast/runtime.js): its five residents when the player is near a stop, and the Return Gate of the
 * Emberdeep hall, which takes a rider back to the Skygate tower (right click on a ring block of the gate).
 */
import {ID} from "../../blocks.js";

/** The plans of the coaster are looked for this far from the player (blocks), and a stop's residents are wanted this far from it. */
const NEAR_PLANS = 160, NEAR_STOP = 60;
/** A gate ring block counts as the Return Gate's when its cell is this near the gate's origin (blocks; the ring is 7 cells wide, the origin its middle foot). */
const GATE_REACH = 8;

/**
 * Pure function. Whether a cell is part of a gate: within GATE_REACH of its origin cell.
 *
 * @param {{origin: number[]}} gate @param {{x: number, y: number, z: number}} cell
 * @example nearGate({origin: [10, 5, 10]}, {x: 12, y: 8, z: 10}) // true
 * @example nearGate({origin: [10, 5, 10]}, {x: 40, y: 5, z: 10}) // false
 */
export const nearGate = (gate, cell) => Math.hypot(cell.x - gate.origin[0], cell.y - gate.origin[1], cell.z - gate.origin[2]) <= GATE_REACH;

export class HellRuntime {
  /** Command. @param {object} host - the Vast runtime (host.g is the game) */
  constructor(host) { this.host = host; }

  start() {}

  stop() {}

  update() {}

  /** Query. The hell plans near a point (the coaster runtime knows the planner's cards and the forced requests). */
  plansNear(x, z) { return (this.host.g.park?.coasters?.nearPlans(x, z, NEAR_PLANS) ?? []).filter(p => p.coaster.style === "hell" && p.hell); }

  /** Query. The residents of every stop of a hell plan within NEAR_STOP of the player. */
  wanted() {
    const b = this.host.g.player.body, out = [];
    for (const plan of this.plansNear(b.x, b.z)) for (const r of plan.hell.residents) if (Math.hypot(r.spots.home[0] - b.x, (r.spots.home[1] - b.y) * 2, r.spots.home[2] - b.z) <= NEAR_STOP) out.push(r);
    return out;
  }

  /** Command. A right click on a ring block of a Return Gate takes the player to the tower. True when it did. */
  use(t) {
    if (t.id !== ID.gate_ring) return false;
    const plan = this.plansNear(t.x, t.z).find(p => nearGate(p.hell.gate, t));
    if (!plan) return false;
    const g = this.host.g, to = plan.hell.sky;
    g.say("Return Gate: the Skygate tower, high above the clouds.");
    g.player.teleport(to.x, to.y, to.z);
    g.player.yaw = to.yaw; g.player.pitch = 0;
    g.needsGround = false; // exact: the deck of the tower is where the feet go
    g.loading = true;
    return true;
  }
}
