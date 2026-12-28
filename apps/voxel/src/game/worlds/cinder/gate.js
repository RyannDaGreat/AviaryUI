/**
 * The Cinder Gate at play time (works at home and in the world, the same way in both): strike a Cinder Frame block with Flint and Steel and a complete frame fills its
 * opening with gate light; stand in the light for HOLD_SECONDS and you cross to the other world. A gate at home leads to the world's arrival gate (worlds/cinder/age.js
 * START); a gate in the world leads home to the spot you left from (the manager stashes the home world with you in it).
 *
 * The frame is checked when you stand in the light: a frame block that was taken away puts the light out. Arriving by a gate you stand in its light, so a latch holds the
 * crossing until you have stepped out of the light once.
 */
import {blocks, ID} from "../../blocks.js";
import {findGate, openingCells, gateProblem} from "./frame.js";
import {START, CINDER_AGE} from "./age.js";

/** Seconds you stand in the gate light before the crossing. */
const HOLD_SECONDS = 2;
/** Sparks while you wait: how many per second, and the colour, speed, size, life and gravity of each (effects.js burst arguments). */
const SPARK = {perSecond: 14, rgb: [1, 0.55, 0.2], speed: 1.2, size: 0.07, life: 0.8, gravity: -0.5};
/** The player's chest height over the feet, for the second cell tested (the light fills 4 cells up from the sill, so head or feet are enough). */
const CHEST = 1;

/**
 * Pure function. What a block id is to the gate checker: "frame", "gate" (lit light), "liquid", "open" (nothing solid there) or "solid".
 *
 * @param {object} def - blocks[id] @param {number} id
 * @example gateKind({solid: true, liquid: null}, 5) // "solid"
 * @example gateKind({solid: false, liquid: null}, 0) // "open"
 */
export function gateKind(def, id) {
  if (id === ID.cn_frame) return "frame";
  if (id === ID.cn_gate) return "gate";
  if (def.liquid) return "liquid";
  return def.solid ? "solid" : "open";
}

export class CinderGates {
  /** @param {object} game @param {object} [spec] - world spec (`cinderLatch`: the player arrives standing in a gate) */
  constructor(game, spec = {}) { this.g = game; this.held = 0; this.latch = Boolean(spec.cinderLatch); this.sparkDebt = 0; this.crossing = false; }

  /** Query. The kind of the block at a cell, for the checker. */
  kindAt = (x, y, z) => { const id = this.g.world.getBlock(x, y, z); return gateKind(blocks[id], id); };

  /** Query. Whether the player stands in gate light (feet or chest). */
  inLight() {
    const b = this.g.player.body, x = Math.floor(b.x), z = Math.floor(b.z), y = Math.floor(b.y);
    return this.g.world.getBlock(x, y, z) === ID.cn_gate || this.g.world.getBlock(x, y + CHEST, z) === ID.cn_gate;
  }

  /**
   * Command. Right click with Flint and Steel on a Cinder Frame block lights the gate it belongs to. Returns whether it handled the click.
   *
   * @param {{x: number, y: number, z: number, id: number}|null} target @param {object|null} held
   */
  use(target, held) {
    if (!target || held?.key !== "flint_steel" || target.id !== ID.cn_frame) return false;
    const g = this.g, gate = findGate(this.kindAt, [target.x, target.y, target.z]);
    g.hand.swingNow();
    g.sound("flint_strike");
    const problem = gateProblem(gate.status);
    if (problem) { g.say(problem); return true; }
    const cells = openingCells(gate);
    if (cells.every(([x, y, z]) => g.world.getBlock(x, y, z) === ID.cn_gate)) { g.say("The gate is already lit."); return true; }
    for (const [x, y, z] of cells) g.sim.set(x, y, z, ID.cn_gate);
    g.interact.wearHeld(1);
    g.sound("link_whoosh", target.x + 0.5, target.y + 0.5, target.z + 0.5);
    g.say(g.ages.id === CINDER_AGE.id ? "The gate lights. It leads home." : "The gate lights. Step in and wait.");
    return true;
  }

  /** Command. One frame: counts the time in the light, checks the frame, crosses. */
  update(dt) {
    if (this.crossing) return;
    if (!this.inLight()) { this.held = 0; this.latch = false; return; }
    if (this.latch) return;
    const g = this.g, b = g.player.body, gate = findGate(this.kindAt, [Math.floor(b.x), Math.floor(b.y), Math.floor(b.z)]);
    if (!gate?.status.complete) { // a frame block was taken: the light goes out
      if (gate) for (const [x, y, z] of openingCells(gate)) if (g.world.getBlock(x, y, z) === ID.cn_gate) g.sim.set(x, y, z, 0);
      this.held = 0; g.say("The gate fizzles out."); return;
    }
    if (this.held === 0) g.say("The gate hums. Stay put.");
    this.held += dt;
    this.sparkDebt += SPARK.perSecond * dt;
    for (; this.sparkDebt >= 1; this.sparkDebt--) g.particles.burst([b.x + Math.random() - 0.5, b.y + Math.random() * 2, b.z + Math.random() - 0.5], SPARK.rgb, 1, SPARK.speed, SPARK.size, SPARK.life, SPARK.gravity);
    if (this.held >= HOLD_SECONDS) this.cross();
  }

  /** Command. Crosses to the other world: the world from home, home from the world. */
  cross() {
    const g = this.g, toHome = g.ages.id === CINDER_AGE.id;
    this.crossing = true;
    g.ages.link(toHome ? "home" : CINDER_AGE.id, {arrive: spec => arrivalSpec(spec, toHome)});
  }
}

/**
 * Pure function. The target world's spec with the arrival set: the world puts you in front of its arrival gate; home keeps the spot you left from (the spec
 * comes with that player) and asks the new gates to hold the crossing until you step out of the light.
 *
 * @param {object} spec @param {boolean} toHome
 * @example arrivalSpec({player: {x: 9, y: 70, z: 3}}, false).player.z // 6.5
 * @example arrivalSpec({player: {x: 9, y: 70, z: 3}}, true).cinderLatch // true
 */
export function arrivalSpec(spec, toHome) {
  if (toHome) return {...spec, cinderLatch: true};
  const [x, y, z] = START.spawn;
  return {...spec, player: {...spec.player, x, y, z, yaw: START.yaw, pitch: 0, flying: false}, cinderLatch: false};
}
