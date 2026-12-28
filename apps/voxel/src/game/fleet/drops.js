/**
 * Crews that left a falling plane: the creatures that leapt out (vehicles/seats.js `ejectCrew`) fall free for CHUTE.delay seconds, then a canopy opens: the fall slows to a gentle sink, its damage is
 * cancelled and a ring of puffs marks the canopy (the same as the player's own bail-out, chute.js). Until they land.
 */
import {CHUTE, canopyFall, puffCanopy, CANOPY_PERIOD} from "./chute.js";

export class CrewDrops {
  /** @param {object} game */
  constructor(game) { this.g = game; this.list = []; }

  /** Command. Watches a creature that has bailed out of a plane. @param {object} m */
  add(m) { this.list.push({m, age: 0, puff: 0}); }

  /** Command. One frame: counts the fall, opens canopies, slows the fall, forgets those that landed, died or went away. @param {number} dt */
  update(dt) {
    this.list = this.list.filter(d => {
      const b = d.m.body;
      if (d.m.removed || d.m.health <= 0 || b.onGround) return false;
      d.age += dt;
      if (d.age < CHUTE.delay) return true;
      b.vy = canopyFall(b.vy, true); d.m.fall = 0;
      d.puff -= dt;
      if (d.puff <= 0) { d.puff = CANOPY_PERIOD; puffCanopy(this.g, [b.x, b.y, b.z], d.age); }
      return true;
    });
  }
}
