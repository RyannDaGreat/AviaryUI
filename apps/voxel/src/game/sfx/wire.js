/**
 * Glue between the effect library and the running game: creature footsteps (a stride counter per creature), the glider's wind loop,
 * thunder and fireworks that arrive late by distance. Each piece is small and takes the game as an argument; `game.js` creates one
 * `SfxWire` and calls `update` every frame.
 *
 *   const wire = new SfxWire(game);   wire.update(dt);   wire.thunder(x, y, z);   wire.firework(x, y, z, size);
 */
import {FOOT_OF} from "./creatures.js";
import {delayFor} from "./sky.js";

/** Creatures farther than this many blocks from the player make no footsteps (the sound would be inaudible). */
const STEP_RANGE = 26;
/** Stride length in blocks of a creature one block tall (a stride grows with the height to the power STRIDE_EXPONENT). */
const STRIDE_BASE = 0.9, STRIDE_EXPONENT = 0.6;
/** Smallest height in blocks used in the stride formula (a moth is not a pebble). */
const MIN_HEIGHT = 0.3;
/** Footstep level of a creature one block tall, and how it grows with height. */
const STEP_LEVEL = 0.45, LEVEL_EXPONENT = 0.4;
/** Height limits in blocks between footstep classes: tiny, small, medium, large, huge. */
const HEIGHT_CLASSES = [[0.5, "foot_tiny"], [1.0, "foot_small"], [1.6, "foot_medium"], [2.4, "foot_large"]];
/**
 * Wind loop: speed (blocks/s) at which the glider wind is at full level, cutoff range in Hz, the level at full speed and the level of the high
 * whistle at full speed. At full speed the wind renders about 5 dB under footsteps, like a gale on the ground (sound/windlevel.js): it used to be
 * 11 dB ABOVE the footsteps and 4 dB louder than the music (tests/wind295.mjs measures it).
 */
const WIND_FULL_SPEED = 28, WIND_CUT = [260, 2600], WIND_LEVEL = 0.07, WHISTLE_LEVEL = 0.015;
/** Seconds the glider wind takes to follow a change (level and tone), and to fade out when gliding ends. */
const WIND_TAU = 0.25, WIND_FADE = 0.4;
/** Depth of the flutter on the glider wind, as a share of its level (about +-1.4 dB, slow: 0.7 Hz). */
const FLUTTER_DEPTH = 0.15;
/** Thunder distance classes in blocks: nearer than the first is `thunder_near`, nearer than the second `thunder_mid`, else `thunder_far`. */
const THUNDER_NEAR = 60, THUNDER_MID = 200;
/** Farthest a flash or burst is still played (beyond it, the sound is gone). */
const SKY_RANGE = 900;

/**
 * Pure function. The levels of the glider's wind at a share of full speed: the rush grows with speed to the power 1.5, the whistle only opens
 * above half speed.
 *
 * @param {number} want - share of full speed, 0..1
 * @returns {{gain: number, whistle: number}} gain levels of the rush and of the whistle (before the wind volume)
 * @example gliderWindGains(0) // {gain: 0, whistle: 0}
 * @example gliderWindGains(1) // {gain: 0.07, whistle: 0.0075}
 */
export const gliderWindGains = want => ({gain: want ** 1.5 * WIND_LEVEL, whistle: Math.max(0, want - 0.5) * WHISTLE_LEVEL});

/**
 * Pure function. The footstep effect name for a creature: the table row when its kind has one, else by body height.
 *
 * @param {string} kind - creature kind
 * @param {number} height - body height in blocks
 * @returns {[string, number]} [effect name, size option]
 * @example footFor("horse", 1.6) // ["foot_hoof", 1.4]
 * @example footFor("unknown_thing", 0.3) // ["foot_tiny", 0.3]
 * @example footFor("unknown_thing", 3) // ["foot_huge", 3]
 */
export function footFor(kind, height) {
  if (FOOT_OF[kind]) return FOOT_OF[kind];
  const row = HEIGHT_CLASSES.find(([limit]) => height < limit);
  return [row ? row[1] : "foot_huge", height];
}

/**
 * Pure function. Blocks a creature of a given height covers between two footfalls.
 *
 * @example strideFor(1) // 0.9
 * @example strideFor(0.1) // same as for 0.3
 */
export const strideFor = height => STRIDE_BASE * Math.max(height, MIN_HEIGHT) ** STRIDE_EXPONENT;

export class SfxWire {
  /** @param {import("../game.js").Game} game */
  constructor(game) {
    this.g = game; this.walk = new WeakMap(); this.wind = null;
  }

  /** Command. Per frame: creature footsteps and the glider wind. */
  update(dt) {
    this.creatureSteps();
    this.glideWind(dt);
  }

  /** Command. Counts the distance each creature near the player walks on the ground and plays a footstep every stride. */
  creatureSteps() {
    const g = this.g, p = g.player.body;
    for (const m of g.mobs.list) {
      const b = m.body, last = this.walk.get(m);
      this.walk.set(m, {x: b.x, z: b.z, acc: last ? last.acc : 0});
      if (!last || m.def.fly || !b.onGround) continue;
      const near = Math.hypot(b.x - p.x, b.z - p.z) < STEP_RANGE, acc = last.acc + Math.hypot(b.x - last.x, b.z - last.z);
      const state = this.walk.get(m);
      state.acc = acc;
      if (!near || acc < strideFor(b.h)) continue;
      state.acc = 0;
      const [name, size] = footFor(m.kind, b.h);
      g.sound(name, b.x, b.y, b.z, {volume: STEP_LEVEL * size ** LEVEL_EXPONENT, size});
    }
  }

  /** Command. Fades the glider wind out now (the game is paused or the world stopped); `update` brings it back when gliding goes on. */
  hush() {
    const I = this.wind && this.g.audio.internals;
    if (!I) return;
    this.wind.gain.gain.setTargetAtTime(0, I.now(), WIND_FADE / 3);
    this.wind.whistle.gain.setTargetAtTime(0, I.now(), WIND_FADE / 3); // the whistle has its own gain
  }

  /** Command. The glider's wind follows the player's speed while gliding and fades out afterwards. */
  glideWind(dt) {
    const g = this.g, a = g.audio, b = g.player.body, speed = Math.hypot(b.vx, b.vy, b.vz);
    const want = g.player.gliding ? Math.min(1, speed / WIND_FULL_SPEED) : 0;
    if (want === 0 && !this.wind) return;
    const I = a.internals;
    if (!I || !a.running) return;
    if (!this.wind) this.wind = makeWind(I);
    const t = I.now(), w = this.wind;
    const level = gliderWindGains(want), volume = a.volumes.wind; // the Wind setting scales it
    w.gain.gain.setTargetAtTime(level.gain * volume, t, want === 0 ? WIND_FADE / 3 : WIND_TAU);
    w.band.frequency.setTargetAtTime(WIND_CUT[0] + (WIND_CUT[1] - WIND_CUT[0]) * want, t, WIND_TAU);
    w.whistle.gain.setTargetAtTime(level.whistle * volume, t, WIND_TAU);
    w.idleFor = want === 0 ? w.idleFor + dt : 0;
    if (w.idleFor > WIND_FADE * 3) { w.stop(); this.wind = null; }
  }

  /**
   * Command. Plays thunder from a flash at (x, y, z): the effect class, delay and dulling follow the distance to the player.
   *
   * @param {number} x
   * @param {number} y
   * @param {number} z
   */
  thunder(x, y, z) {
    const b = this.g.player.body, d = Math.hypot(x - b.x, y - b.y, z - b.z);
    this.thunderAtDistance(d, 1);
    if (d < THUNDER_NEAR) this.g.audio.play("lightning_crack", {x, y, z, occlude: false});
  }

  /**
   * Command. Plays the thunder class for a flash `d` blocks away, late by the travel time (nearer: sharper and louder).
   *
   * @param {number} d - blocks to the flash
   * @param {number} volume - 0..1 extra level
   */
  thunderAtDistance(d, volume) {
    if (d > SKY_RANGE) return;
    const name = d < THUNDER_NEAR ? "thunder_near" : d < THUNDER_MID ? "thunder_mid" : "thunder_far";
    this.g.audio.play(name, {delay: delayFor(d), volume: volume * Math.min(1, 1.4 / (1 + d / 120)), pitch: 1 / (1 + d / 600)});
  }

  /**
   * Command. A firework burst: the burst itself (positional) and the dull boom that arrives late when it is far.
   *
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {number} [size=1] - 0.5 small .. 2 big
   */
  firework(x, y, z, size = 1) {
    const g = this.g, b = g.player.body, d = Math.hypot(x - b.x, y - b.y, z - b.z);
    g.audio.play("firework_burst", {x, y, z, size, occlude: false});
    g.audio.play("firework_crackle", {x, y, z, delay: 0.25, volume: 0.6, occlude: false});
    if (d > 30 && d < SKY_RANGE) g.audio.play("firework_boom_far", {delay: delayFor(d), volume: Math.min(1, 40 / d)});
  }
}

/**
 * Command. Builds the glider wind graph: pink noise through a band-pass whose centre follows the speed, a flutter on the level, and a
 * faint high whistle that only opens near full speed.
 *
 * @param {{ctx: AudioContext, kit: object, bus: object, now: () => number}} I - audio.internals
 * @returns {{gain: GainNode, band: BiquadFilterNode, whistle: GainNode, idleFor: number, stop: () => void}}
 */
export function makeWind({ctx, kit, bus}) {
  const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain(), flutter = ctx.createOscillator(), depth = ctx.createGain(), swell = ctx.createGain();
  src.buffer = kit.noise.pink; src.loop = true;
  band.type = "bandpass"; band.Q.value = 0.8; band.frequency.value = WIND_CUT[0];
  gain.gain.value = 0;
  flutter.frequency.value = 0.7; depth.gain.value = FLUTTER_DEPTH; swell.gain.value = 1; // the flutter is a share of the level (it was a fixed +-0.05, which at a level of 0.05 swung the whole wind)
  flutter.connect(depth); depth.connect(swell.gain);
  const hiss = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), whistle = ctx.createGain();
  hiss.buffer = kit.noise.white; hiss.loop = true;
  hp.type = "bandpass"; hp.frequency.value = 3800; hp.Q.value = 6;
  whistle.gain.value = 0;
  src.connect(band); band.connect(swell); swell.connect(gain); gain.connect(bus.sfx);
  hiss.connect(hp); hp.connect(whistle); whistle.connect(bus.sfx);
  const t = ctx.currentTime;
  for (const n of [src, hiss, flutter]) n.start(t);
  return {
    gain, band, whistle, idleFor: 0,
    stop() { for (const n of [src, hiss, flutter]) n.stop(); for (const n of [src, hiss, flutter, band, swell, gain, hp, whistle, depth]) n.disconnect(); },
  };
}
