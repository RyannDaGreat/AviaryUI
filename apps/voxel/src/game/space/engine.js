/**
 * The sound of a spaceship's engines, made from noise and two saw waves (no recordings): a rumble that you feel, a roar that needs air, the whine
 * of the engine that climbs with power, and the rush of wind over the hull. In the air it is loud; in space only the rumble comes through the
 * hull, dull and low. One voice per ship (the player's own, and the show ship that takes off from the yard now and then, heard from far away).
 *
 * `engineMix` and `remoteMix` are pure (what each layer's level and cut-off should be); `EngineVoice` builds the audio nodes and follows a mix.
 * The voice is built from the audio engine's own parts (audio.js `internals`), on first use, once the browser has let sound start.
 */
import {noiseBand, addLfo, panFor} from "../audio.js";

/** Level of each layer at full power (before the master level). */
const RUMBLE = 1.1, ROAR = 0.75, WHINE = 0.1, WIND = 0.55;
/** Share of the rumble that still comes through the hull in space (the rest needs air). */
const RUMBLE_IN_SPACE = 0.4;
/** The engine whine, in Hz: idle and at full power; a boost raises it by this share. */
const WHINE_HZ = [62, 125], BOOST_PITCH = 0.25;
/** The cruise hum: at full cruise speed the whine is this much louder (it carries into space through the hull) and this share higher, a tone that climbs with the speed. */
const CRUISE_HUM = 0.16, CRUISE_PITCH = 0.9;
/** Cut-off of the whole voice (Hz) in space and in thick air: the hull muffles space; the sound goes dull with distance (remote ships). */
const CUT_SPACE = 450, CUT_AIR = 9000;
/** The wind rushes over the hull from this speed (blocks per second) on, and is full at WIND_FULL. */
const WIND_FULL = 250;
/** Master level of the player's own engine, and of a far ship at its loudest. */
const OWN_LEVEL = 0.6, FAR_LEVEL = 0.8;
/** A far ship is heard out to this distance (blocks); the level falls off by 1 / (1 + d / FAR_REF). */
export const FAR_RANGE = 900, FAR_REF = 120;
/** The same for a shuttle cruising high overhead (traffic.js, 700 to 1400 blocks up): heard from farther, and a lower roll-off. */
export const OVERHEAD_REACH = {range: 3000, ref: 600};
/** Seconds the levels take to follow a new mix (no zipper noise); the pitch follows faster. */
const LEVEL_TAU = 0.18, PITCH_TAU = 0.08;

/**
 * Pure function. The layers of the player's own engine.
 *
 * @param {{thrust: number, air: number, speed: number, boost: boolean, cruise?: number}} s - engine power 0..1, air thickness 0 (space) .. 1 (ground), speed (blocks per second), boost key held, cruise 0..1 (how fast the cruise drive runs, view.js streakShare)
 * @returns {{rumble: number, roar: number, whine: number, whineHz: number, wind: number, cutoff: number, level: number}}
 * @example engineMix({thrust: 0, air: 1, speed: 0, boost: false}).roar // 0 (the engines are off)
 * @example engineMix({thrust: 1, air: 1, speed: 0, boost: false}).roar // 0.75
 * @example engineMix({thrust: 1, air: 0, speed: 0, boost: false}).roar // 0 (no air to roar in)
 * @example engineMix({thrust: 1, air: 0, speed: 0, boost: false}).rumble // 0.44 (felt through the hull)
 * @example engineMix({thrust: 1, air: 0, speed: 0, boost: false, cruise: 1}).whine > engineMix({thrust: 1, air: 0, speed: 0, boost: false}).whine // true (the hum of the cruise drive)
 */
export function engineMix({thrust, air, speed, boost, cruise = 0}) {
  return {
    rumble: RUMBLE * thrust * (RUMBLE_IN_SPACE + (1 - RUMBLE_IN_SPACE) * air), roar: ROAR * thrust * air,
    whine: WHINE * thrust + CRUISE_HUM * cruise, whineHz: (WHINE_HZ[0] + (WHINE_HZ[1] - WHINE_HZ[0]) * thrust) * (boost ? 1 + BOOST_PITCH : 1) * (1 + CRUISE_PITCH * cruise),
    wind: WIND * air * Math.min(1, speed / WIND_FULL), cutoff: CUT_SPACE + (CUT_AIR - CUT_SPACE) * Math.sqrt(air), level: OWN_LEVEL,
  };
}

/**
 * Pure function. The layers of another ship's engine heard from a distance: no wind, no whine, duller and quieter the farther it is.
 *
 * @param {number} thrust - engine power 0..1
 * @param {number} distance - blocks from the listener
 * @param {{range: number, ref: number}} [reach] - how far it is heard and how fast it fades (default: FAR_RANGE, FAR_REF)
 * @returns {{rumble: number, roar: number, whine: number, whineHz: number, wind: number, cutoff: number, level: number}}
 * @example remoteMix(1, 0).level // 0.8
 * @example remoteMix(1, 700).level < 0.1 // true
 * @example remoteMix(1, 2000).level // 0 (out of earshot)
 * @example remoteMix(1, 800, OVERHEAD_REACH).level > 0.2 // true (a shuttle 800 blocks up is heard)
 */
export function remoteMix(thrust, distance, {range = FAR_RANGE, ref = FAR_REF} = {}) {
  const level = distance >= range ? 0 : FAR_LEVEL / (1 + distance / ref) * (1 - distance / range);
  return {rumble: RUMBLE * thrust, roar: ROAR * thrust, whine: 0, whineHz: WHINE_HZ[0], wind: 0, cutoff: Math.max(CUT_SPACE, CUT_AIR / (1 + distance / 40)), level};
}

/** The engine's audio nodes: layers of noise and two saw waves through one low-pass, one level and one pan. */
export class EngineVoice {
  /**
   * Command (creates audio nodes and starts them, silent). Needs the audio engine to be running.
   * @param {object} I - `game.audio.internals`: {ctx, kit, bus, now}
   * @param {AudioNode} dest - the bus the voice plays on (sfx for the player's engine)
   */
  constructor(I, dest) {
    const {ctx, kit} = I, t = I.now();
    this.ctx = ctx; this.stops = [];
    this.out = ctx.createGain(); this.out.gain.value = 0;
    this.cut = ctx.createBiquadFilter(); this.cut.type = "lowpass"; this.cut.frequency.value = CUT_SPACE; this.cut.Q.value = 0.4;
    this.pan = ctx.createStereoPanner();
    this.cut.connect(this.out); this.out.connect(this.pan); this.pan.connect(dest);
    const layer = opts => { const l = noiseBand(kit, this.stops, this.cut, t, opts); l.out.gain.value = 0; return l; };
    const rumble = layer({color: "brown", type: "lowpass", f: 180, q: 0.5, g: 1}), roar = layer({color: "pink", type: "bandpass", f: 520, q: 0.5, g: 1}), wind = layer({color: "white", type: "highpass", f: 1500, q: 0.4, g: 1});
    this.rumble = rumble.out.gain; this.roar = roar.out.gain; this.wind = wind.out.gain;
    addLfo(kit, this.stops, rumble.flt.frequency, 7, 60, t); // the shudder of the hull: the rumble's tone wavers (a level wobble would leak when the engine is off)
    addLfo(kit, this.stops, roar.flt.frequency, 3, 140, t);
    this.whineGain = ctx.createGain(); this.whineGain.gain.value = 0;
    this.whineFilter = ctx.createBiquadFilter(); this.whineFilter.type = "lowpass"; this.whineFilter.frequency.value = 420;
    this.whineGain.connect(this.cut); this.whineFilter.connect(this.whineGain);
    this.saws = [1, 1.012].map(detune => { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = WHINE_HZ[0] * detune; o.connect(this.whineFilter); o.start(t); this.stops.push(o); return o; });
  }

  /**
   * Command. Moves the voice toward a mix.
   * @param {object} m - engineMix or remoteMix output
   * @param {number} pan - -1..1
   * @param {number} now - audio clock
   */
  set(m, pan, now) {
    this.rumble.setTargetAtTime(m.rumble, now, LEVEL_TAU); this.roar.setTargetAtTime(m.roar, now, LEVEL_TAU);
    this.wind.setTargetAtTime(m.wind, now, LEVEL_TAU); this.whineGain.gain.setTargetAtTime(m.whine, now, LEVEL_TAU);
    this.saws.forEach((o, i) => o.frequency.setTargetAtTime(m.whineHz * (i ? 1.012 : 1), now, PITCH_TAU));
    this.cut.frequency.setTargetAtTime(m.cutoff, now, LEVEL_TAU); this.out.gain.setTargetAtTime(m.level, now, LEVEL_TAU);
    this.pan.pan.setTargetAtTime(pan, now, LEVEL_TAU);
  }

  /** Command. Stops and disconnects the voice. */
  dispose() { for (const s of this.stops) s.stop(); this.out.disconnect(); this.cut.disconnect(); this.pan.disconnect(); }
}

/**
 * Pure function. The pan of a sound at a place seen from the listener (audio.js panFor).
 * @example panAt({x: 0, z: 0, yaw: 0}, 5, 0) // 0.85 (to the right)
 */
export const panAt = (listener, x, z) => panFor(x - listener.x, z - listener.z, listener.yaw);
