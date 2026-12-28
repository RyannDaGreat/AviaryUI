/**
 * The Cinderlands runtime (an Age runtime, ages/manager.js): the greeting on your first arrival and the ash that drifts on the heat of the lava while you are in the world.
 * The gate is worlds/cinder/gate.js (it works at home too, so the game holds it, not this runtime); the sky is the Age's look (age.js), a fixed red haze.
 */
import {AgeRuntime} from "../../ages/mech/base.js";

/** Seconds after arriving before the greeting shows. */
const GREET_AFTER = 1.5;
/** Ash flakes: how many per second fall near you, how far round you they appear (blocks), their colour, speed, size, life and gravity (effects.js burst arguments: slightly upward, on the heat). */
const ASH = {perSecond: 7, radius: 9, rgb: [0.55, 0.5, 0.48], speed: 0.2, size: 0.05, life: 4, gravity: 0.08};
/** Height range over the player's feet where flakes appear (blocks). */
const ASH_HEIGHT = [-1, 6];

export class CinderRuntime extends AgeRuntime {
  /** @param {object} game @param {{greeted: boolean}|null} state - toJSON of an earlier session */
  constructor(game, state) {
    super(game);
    this.greeted = Boolean(state?.greeted);
    this.ashDebt = 0;
    if (!this.greeted) this.after(GREET_AFTER, () => { this.greeted = true; this.say("A roof of black rock, and the gate behind you. Do not stray far from it yet."); });
  }

  /** Command. One game step: the timers and the ash. @param {number} dt */
  update(dt) {
    super.update(dt);
    const b = this.g.player.body;
    this.ashDebt += ASH.perSecond * dt;
    for (; this.ashDebt >= 1; this.ashDebt--) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * ASH.radius, y = b.y + ASH_HEIGHT[0] + Math.random() * (ASH_HEIGHT[1] - ASH_HEIGHT[0]);
      this.g.particles.burst([b.x + Math.cos(a) * r, y, b.z + Math.sin(a) * r], ASH.rgb, 1, ASH.speed, ASH.size, ASH.life, ASH.gravity);
    }
  }

  /** Query. State for the save file. */
  toJSON() { return {greeted: this.greeted}; }
}
