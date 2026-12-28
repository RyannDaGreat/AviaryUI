/**
 * The Grapple Hook: right click with it held and a hook flies to the block under the crosshair; the rope pulls you there. Jump lets go and
 * keeps your speed (swing off a ledge), sneak lets go and stops, a second right click lets go. It stays hooked for as long as it takes.
 * `Grapple` holds the one active hook; military/index.js updates it and military/use.js starts it. Registered by `registerGrappleItems`, called last in items.js.
 */
const RANGE = 48;          // blocks the hook can reach
const PULL_SPEED = 24;     // blocks per second toward the hook
const PULL_EASE = 6;       // per second: how fast your own velocity gives way to the pull (higher is a harder snap)
const ARRIVE = 1.8;        // blocks from the hook where the rope lets go
const ROPE_COLOUR = [0.78, 0.66, 0.42];
const HAND_DROP = 0.35;    // blocks below the eye where the rope leaves

/**
 * Pure function. Velocity after one frame of pull: your velocity eased toward `speed` blocks per second straight at the hook.
 *
 * @param {number[]} vel - [vx, vy, vz] now
 * @param {number[]} from - [x, y, z] your position
 * @param {number[]} to - [x, y, z] the hook
 * @param {number} dt - seconds
 * @returns {number[]} [vx, vy, vz]
 *
 * @example pullVelocity([0, 0, 0], [0, 0, 0], [10, 0, 0], 1 / 12) // [12, 0, 0]  (halfway to the full 24 after half an ease time)
 */
export function pullVelocity(vel, from, to, dt, speed = PULL_SPEED, ease = PULL_EASE) {
  const d = to.map((v, i) => v - from[i]), len = Math.hypot(...d) || 1, k = Math.min(1, dt * ease);
  return vel.map((v, i) => v + (d[i] / len * speed - v) * k);
}

/**
 * Pure function. Whether the rope lets go: you arrived, or the hook is out of reach of where you hang.
 *
 * @example arrived([0, 0, 0], [1, 0, 0]) // true
 * @example arrived([0, 0, 0], [9, 0, 0]) // false
 */
export const arrived = (from, to, within = ARRIVE) => Math.hypot(...to.map((v, i) => v - from[i])) <= within;

export class Grapple {
  /** @param {object} game - the Game */
  constructor(game) { this.g = game; this.hook = null; }

  /** Command. Right click with the hook: lets go if hooked, else throws it at the block under the crosshair. @returns {boolean} true */
  fire() {
    const g = this.g, p = g.player;
    if (this.hook) { this.release("Let go"); return true; }
    const eye = p.eye, dir = p.dir, block = g.rayShot(eye, dir, RANGE);
    if (!block) { g.say("Nothing to hook"); g.sound("mil_ricochet", undefined, undefined, undefined, {volume: 0.3}); return true; }
    const to = eye.map((v, i) => v + dir[i] * block.t);
    this.hook = {to, age: 0}; g.sound("mil_metal_hit", to[0], to[1], to[2], {volume: 0.5});
    return true;
  }

  /** Command. Lets go of the hook. @param {string} [note] - said to the player */
  release(note) { this.hook = null; if (note) this.g.say(note); }

  /** Command. One frame: pulls the player to the hook, draws the rope. Ends on arriving, jump or sneak. @param {number} dt */
  update(dt) {
    if (!this.hook) return;
    const g = this.g, p = g.player, b = p.body, here = [b.x, b.y, b.z], {to} = this.hook;
    if (p.dead || g.interact.held?.grapple === undefined) return this.release();
    if (g.input.isDown("sneak")) { b.vx = b.vy = b.vz = 0; return this.release(); }
    if (g.input.isDown("jump") && this.hook.age > 0.1) return this.release();
    if (arrived(here, to)) { [b.vx, b.vy, b.vz] = [b.vx, b.vy, b.vz].map(v => v * 0.3); return this.release(); }
    this.hook.age += dt;
    [b.vx, b.vy, b.vz] = pullVelocity([b.vx, b.vy, b.vz], here, to, dt);
    b.onGround = false; p.fallDistance = 0;
    const eye = p.eye; eye[1] -= HAND_DROP;
    g.military.fx.tracer(eye, to, ROPE_COLOUR);
  }
}

/** Command. Registers the Grapple Hook item. @param {Function} item - items.js `item` @param {Function} R - items.js `R` */
export function registerGrappleItems(item, R) {
  item("grapple_hook", "Grapple Hook", "gadget", {grapple: RANGE, stack: 1, desc: "Right click to hook a block and be pulled. Jump lets go.", icon: {kind: "wpn_grapple", c1: "#b89a5a", c2: "#b8bcc4", style: "grapple_hook"}});
  R("grapple_hook", 1, [["iron_ingot", 3], ["rope", 4], ["slag_steel", 1]], "bench");
}
