/**
 * Vine swing (agents/plans/dungeons.md section 4): use a hanging vine, or jump into one while moving, and you hang from the root knot over
 * it and swing as a pendulum in the plane you were facing. Hold forward to swing harder in the direction you face; jump to let go, keeping
 * the swing's speed plus a little lift (SWING_RELEASE_UP). Sneak drops you straight down. Touching a wall ends the swing.
 */
import {ID} from "../../blocks.js";
import {solidAt} from "./table.js";
import {SWING_PUMP, SWING_RELEASE_UP, GRAVITY} from "../constants.js";

/** How far up a vine looks for its root knot (blocks), the slowest jump that catches a vine, and where the hands hold (over the feet). */
const KNOT_SEARCH = 16, GRAB_SPEED = 2, HANDS = 1.7;
/** Seconds after letting go before a vine can catch you again (so the vine you leave does not grab you back). */
const REGRAB = 0.6;

export class VineSwing {
  /** @param {object} game */
  constructor(game) { this.g = game; this.swing = null; this.wait = 0; }

  /** Query. Whether the player is swinging. */
  get busy() { return !!this.swing; }

  /** Query. The root knot over a vine cell, or null. */
  knotOver(x, y, z) {
    const w = this.g.world;
    for (let d = 0; d <= KNOT_SEARCH; d++) {
      const id = w.getBlock(x, y + d, z);
      if (id === ID.dg_vine_anchor) return [x + 0.5, y + d, z + 0.5];
      if (id !== ID.dg_vine) return null;
    }
    return null;
  }

  /** Command. Catches the vine at a cell: the swing starts from where the player is and how fast they move along their facing. Returns true when caught. */
  grab(x, y, z) {
    const knot = this.knotOver(x, y, z);
    if (!knot || this.swing) return false;
    const p = this.g.player, b = p.body, ux = -Math.sin(p.yaw), uz = -Math.cos(p.yaw); // yaw 0 looks toward -z
    const hx = b.x - knot[0], hy = b.y + HANDS - knot[1], hz = b.z - knot[2];
    const along = hx * ux + hz * uz, len = Math.max(1.5, Math.hypot(along, hy));
    const theta = Math.atan2(along, -hy), speed = b.vx * ux + b.vz * uz;
    this.swing = {knot, ux, uz, len, theta, omega: (speed * Math.cos(theta)) / len};
    this.place();
    this.g.sound("dg_vine", b.x, b.y + 1, b.z);
    return true;
  }

  /** Command. Puts the player where the swing has them (player.locked overrides their body; player.js). */
  place() {
    const s = this.swing, k = s.knot;
    const x = k[0] + Math.sin(s.theta) * s.len * s.ux, y = k[1] - Math.cos(s.theta) * s.len - HANDS, z = k[2] + Math.sin(s.theta) * s.len * s.uz;
    if (solidAt(this.g.world, Math.floor(x), Math.floor(y + 0.9), Math.floor(z)) || solidAt(this.g.world, Math.floor(x), Math.floor(y + 0.1), Math.floor(z))) { this.letGo(false); return; }
    this.g.player.locked = {x, y, z};
  }

  /** Command. Ends the swing; with `fling` the player keeps the swing's speed and gets a little lift. */
  letGo(fling) {
    const s = this.swing, p = this.g.player;
    this.swing = null; this.wait = REGRAB;
    p.locked = null;
    if (!fling) return;
    const v = s.omega * s.len;
    p.body.vx = Math.cos(s.theta) * v * s.ux; p.body.vz = Math.cos(s.theta) * v * s.uz;
    p.body.vy = Math.sin(s.theta) * v + SWING_RELEASE_UP;
  }

  /** Command. One frame: catches a vine the player jumps into, swings, lets go on jump or sneak. */
  update(dt) {
    const g = this.g, p = g.player, b = p.body, input = g.input;
    this.wait = Math.max(0, this.wait - dt);
    if (!this.swing) {
      if (this.wait > 0 || b.onGround || p.flying || Math.hypot(b.vx, b.vz) < GRAB_SPEED) return;
      for (const dy of [1, 0]) if (g.world.getBlock(Math.floor(b.x), Math.floor(b.y + dy), Math.floor(b.z)) === ID.dg_vine && this.grab(Math.floor(b.x), Math.floor(b.y + dy), Math.floor(b.z))) return;
      return;
    }
    if (p.dead) { this.letGo(false); return; }
    if (input.wasPressed("jump")) { this.letGo(true); return; }
    if (input.wasPressed("sneak")) { this.letGo(false); return; }
    const s = this.swing, facing = -Math.sin(p.yaw) * s.ux - Math.cos(p.yaw) * s.uz; // how much the player faces along the swing plane
    const pump = input.isDown("forward") ? SWING_PUMP * Math.sign(facing) * Math.cos(s.theta) : 0;
    s.omega += (-(GRAVITY / s.len) * Math.sin(s.theta) + pump) * dt;
    s.theta += s.omega * dt;
    this.place();
  }

  /** Command. Lets go at once (the world stops). */
  clear() { if (this.swing) this.letGo(false); }
}
