/**
 * The Moon's dust at run time (rules in dustrules.js). One per game, owned by Space (`space.dust`). On a cube world without air, on foot, it
 * - throws kick-ups from the player's boots, jumps and landings into the shared sprite pool (effects/sprites.js): grains in the Moon's own gravity,
 *   no drag, so a cloud hangs and settles slowly;
 * - follows the Moon's clock for dust storms near dawn and dusk (`level`, eased): a low glowing haze of floating dust round the player, a softer
 *   view (space/index.js `renderArgs` thins the fog and tints the sky with `sky.js dustSky`), a soft crackle now and then;
 * - keeps the dirt on the visor and the hand (the HUD draws the visor; hand.js tints the hand); it wears off in any shelter.
 *
 * Cost: nothing while off. While on: a few sprites per frame at most (walking grains and haze motes: at most MOTE_RATE per second, each living a few
 * seconds in the shared pool), one cover test through radiation.js (already there), arithmetic.
 *
 * Nothing here is saved: the storm comes from the clock and the dirt from what you have walked through.
 */
import {airless} from "./air.js";
import {CommandError} from "../commands.js";
import {SHAPE} from "../effects/sprites.js";
import {gravityOf} from "../player.js";
import {stormTarget, easeStorm, kickGrains, landGrains, stepDirt, stormText, JUMP_GRAINS, STORM_SLOT} from "./dustrules.js";

/** Blocks per second squared a grain falls at in full gravity (effects.js `22`: the same figure the other particles use); the world's own gravity scales it. */
const GRAIN_FALL = 22;
/** Grain look: colour of regolith lit by the sun (screen values), size range (blocks), peak opacity, life range (seconds). */
const GRAIN_RGB = [0.5, 0.48, 0.45], GRAIN_SIZE = [0.1, 0.26], GRAIN_ALPHA = 0.7, GRAIN_LIFE = [1.6, 3.4];
/** Speed range (blocks per second) a grain leaves at: upward, and sideways (spread around the walking direction, thrown backward). */
const GRAIN_UP = [0.8, 2.6], GRAIN_OUT = [0.2, 1.2], BURST_OUT = [0.8, 3.4], BURST_UP = [1, 4];
/** Haze motes: new per second at a storm level of 1, the ring round the player they appear in (blocks), their heights over the ground, size, rise speed, life (seconds), peak opacity, colour (screen values). */
const MOTE_RATE = 16, MOTE_RING = [3, 24], MOTE_HEIGHT = [0.2, 3], MOTE_SIZE = [1.6, 3.4], MOTE_LIFT = [0.05, 0.3], MOTE_LIFE = [5, 8], MOTE_ALPHA = 0.16, MOTE_RGB = [0.72, 0.6, 0.45];
/** Seconds between crackles at a storm level of 1; at a level of 0.5 it is twice as long (the gap is this divided by the level). */
const CRACKLE_GAP = 6;
/** Storm level under which nothing of the storm is drawn (the ease leaves a thin tail). */
const STORM_VISIBLE = 0.02;
/** Seconds the `/duststorm` command's storm lasts when given no number. */
const COMMAND_SECONDS = 120;

const rand = ([a, b]) => a + Math.random() * (b - a);
const spawnCount = expected => Math.floor(expected) + (Math.random() < expected % 1 ? 1 : 0);

export class Dust {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.reset();
  }

  /** Command. Forgets everything about the last world. */
  reset() {
    this.level = 0; this.dirt = 0; this.forced = null; this.forcedLeft = 0; this.wasGround = true; this.crackle = 0; this.hazeCarry = 0;
  }

  /** Query. Whether the Moon's dust applies here: a cube world without air, the player not out in space. */
  get on() {
    const g = this.g, t = g.world?.terrain;
    return !!t?.cube && airless(t) && !g.space.inSpace && !g.backdrop;
  }

  /** Query. The storm level the clock asks for (or the one `/duststorm` forces). */
  target() { return this.forced ?? stormTarget(this.g.timeOfDay, this.g.space.clock); }

  /** Command. One game step. */
  update(dt) {
    if (!this.on) { if (this.level !== 0 || this.dirt !== 0) this.reset(); return; }
    const g = this.g, p = g.player, b = p.body;
    if (this.forced !== null && (this.forcedLeft -= dt) <= 0) this.forced = null;
    this.level = easeStorm(this.level, this.target(), dt);
    const sheltered = g.space.radiation.exposure === 0 || g.space.ship !== null; // the lock: a base, a cave, the ship (radiation.js looks over the head)
    const grains = sheltered ? 0 : this.kicks(dt, p, b);
    this.dirt = stepDirt(this.dirt, {grains, storm: sheltered ? 0 : this.level, sheltered}, dt);
    this.wasGround = b.onGround;
    if (this.level > STORM_VISIBLE && !sheltered) { this.haze(dt, b); this.crackles(dt); }
  }

  /**
   * Command. Boots, jumps and landings throw grains.
   * @returns {number} grains thrown this step (the visor counts them)
   */
  kicks(dt, p, b) {
    const speed = Math.hypot(b.vx, b.vz);
    let n = 0;
    if (b.onGround) {
      const walk = kickGrains(speed, dt), whole = spawnCount(walk);
      for (let i = 0; i < whole; i++) this.grain(b, -b.vx, -b.vz, GRAIN_OUT, GRAIN_UP);
      n += whole;
      if (!this.wasGround) { const land = landGrains(-p.landedVy); this.burst(b, land); n += land; }
    } else if (this.wasGround && b.vy > 0) { this.burst(b, JUMP_GRAINS); n += JUMP_GRAINS; }
    return n;
  }

  /** Command. One grain from the feet, thrown along (dx, dz) with sideways speed `out` and upward speed `up` (ranges). */
  grain(b, dx, dz, out, up) {
    const len = Math.hypot(dx, dz) || 1, a = Math.random() * Math.PI * 2, s = rand(out), g = this.g;
    const tint = g.fx.tint(b.x, b.y + 0.2, b.z);
    g.fx.sprites.add({
      p: [b.x + (Math.random() - 0.5) * 0.4, b.y + 0.05, b.z + (Math.random() - 0.5) * 0.4],
      v: [dx / len * s * 0.5 + Math.cos(a) * s * 0.5, rand(up), dz / len * s * 0.5 + Math.sin(a) * s * 0.5],
      rgb: GRAIN_RGB.map(c => c * tint), alpha: GRAIN_ALPHA, size: rand(GRAIN_SIZE), life: rand(GRAIN_LIFE), shape: SHAPE.PUFF,
      grav: GRAIN_FALL * gravityOf(g.world),
    });
  }

  /** Command. `n` grains thrown in every direction from the feet. */
  burst(b, n) { for (let i = 0; i < n; i++) this.grain(b, Math.random() - 0.5, Math.random() - 0.5, BURST_OUT, BURST_UP); }

  /** Command. Floating haze motes round the player: the levitated dust of a storm, drifting up slowly and lit warm. */
  haze(dt, b) {
    const g = this.g, w = g.world;
    this.hazeCarry += MOTE_RATE * this.level * dt;
    for (let n = Math.floor(this.hazeCarry), i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = rand(MOTE_RING), x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r, ground = w.topY(Math.floor(x), Math.floor(z));
      if (ground <= 0) continue;
      g.fx.sprites.add({p: [x, ground + rand(MOTE_HEIGHT), z], v: [0, rand(MOTE_LIFT), 0], rgb: MOTE_RGB, alpha: MOTE_ALPHA * Math.min(1, this.level * 2), size: rand(MOTE_SIZE), life: rand(MOTE_LIFE), shape: SHAPE.PUFF, drag: 0.2});
    }
    this.hazeCarry %= 1;
  }

  /** Command. A soft crackle of static now and then, more often in a thicker storm (it comes through the suit radio, like the flare's). */
  crackles(dt) {
    this.crackle -= dt;
    if (this.crackle > 0) return;
    this.crackle = CRACKLE_GAP / this.level * (0.5 + Math.random());
    this.g.sound("moon_dust_crackle", undefined, undefined, undefined, {volume: 0.3 + 0.5 * this.level});
  }

  /**
   * Query. What the HUD shows, or null where there is no dust (off the Moon).
   * @returns {{visor: number, storm: number, text: string}|null}
   */
  hud() { return this.on ? {visor: this.dirt, storm: this.level, text: stormText(this.level)} : null; }

  /**
   * Command. The `/duststorm` chat command: `/duststorm` blows a storm for COMMAND_SECONDS, `/duststorm <seconds>` for that long, `/duststorm off`
   * puts the Moon's clock back in charge. For testing: it moves only this player's storm.
   *
   * @param {string|undefined} arg
   * @returns {string}
   */
  command(arg) {
    if (!this.on) throw new CommandError("Dust storms happen on the Moon. Go there first.");
    if (arg === "off") { this.forced = null; return "The Moon's clock decides the dust again."; }
    const seconds = arg === undefined ? COMMAND_SECONDS : Number(arg);
    if (!Number.isFinite(seconds) || seconds <= 0) throw new CommandError("Use: /duststorm [seconds | off]");
    this.forced = 1; this.forcedLeft = seconds;
    return `A dust storm blows for ${seconds} seconds. Storms come by themselves near dawn and dusk (about one slot in two, ${STORM_SLOT / 60} minutes a slot).`;
  }
}
