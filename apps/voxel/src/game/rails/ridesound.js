/**
 * Coaster ride sound, the Web Audio half. One RideVoice is a fixed graph of noise bands (wheel roar in two formant bands, rumble, wind, brake hiss, structure boom),
 * oscillators (wheel squeal, inversion creak) and two impulse trains (rail clack, lift chain ratchet) that all follow the physics of a car through the pure
 * mapping in ridesound_map.js. The graph is built once and only its parameters move (smoothed, so no zipper noise); nothing is allocated per frame.
 * Layers swell slowly and differently (seeded LFOs on separate gain stages) so the roar never loops audibly. A rider hears it through the car (muffled, no
 * distance); a player beside the track hears it brighter or duller by distance, panned, and Doppler shifted. `RideAudio` owns the rider's voice
 * and the one-shots (station chime, clunk, brake thump). Sound goes through the game's sfx bus, so the sound volume and mute apply.
 */
import {loopNoise, addLfo, distanceGain, distanceCutoff, panFor} from "../audio.js";
import {rideLayers, listenerMix, dopplerFactor, SURFACES, TOP_SPEED} from "./ridesound_map.js";

/** Seconds a parameter takes to follow its target (about one frame and a half of smoothing: no zipper noise, still quick enough for a drop). */
const TAU = 0.06;
/** Seconds a voice takes to fade out when its ride ends. */
const FADE = 0.25;
/**
 * Most impulses scheduled in one update. A hard technical limit: after a stalled frame (a hidden tab) `rate * dt` can be in the thousands, and every impulse puts events
 * on the audio timeline.
 */
const MAX_HITS_PER_UPDATE = 16;
/** A coaster is loud: a player this far (blocks) from it hears it like a normal sound at 48 blocks of distance (audio.js MAX_DISTANCE) scaled by this. */
const OUTSIDE_REACH = 0.35;
/** Level of the whole voice (the layers are balanced against each other, this against the other sounds). */
const VOICE_LEVEL = 0.9;
/** Slow swell: LFO rates range (Hz) and depth (share of the layer) of the gain stages. */
const SWELL_RATE = [0.05, 0.45], SWELL_DEPTH = 0.3;
/** Seconds an impulse takes to die away, per kind: [clack, chain]. */
const RING = [0.05, 0.07];

/**
 * Command. Builds the voice's graph on the sfx bus. Silent until `update`.
 *
 * @param {{ctx: AudioContext, kit: object, bus: object, now: Function, rand: Function}} I - audio.js `internals`
 * @param {"steel"|"wood"} surface
 * @param {AudioNode|null} [echo] - where the voice also sends its sound, to be sent back by near surfaces (the player's whoosh, sound/whoosh.js); null: no echo
 * @returns {{update: Function, dispose: Function, graph: object}}
 */
export function createRideVoice(I, surface, echo = null) {
  const {ctx, kit, bus} = I, t0 = I.now(), stops = [], rand = I.rand;
  const out = ctx.createGain(), body = ctx.createBiquadFilter(), vol = ctx.createGain(), pan = ctx.createStereoPanner();
  body.type = "lowpass"; body.Q.value = 0.5; vol.gain.value = 0;
  out.connect(body); body.connect(vol); vol.connect(pan); pan.connect(bus.sfx);
  if (echo) pan.connect(echo);
  const swell = (node, depth = SWELL_DEPTH) => { // two slow LFOs on a stage that multiplies the layer, so a layer at 0 stays at 0
    const mod = ctx.createGain(); mod.gain.value = 1;
    for (let i = 0; i < 2; i++) addLfo(kit, stops, mod.gain, SWELL_RATE[0] + rand() * (SWELL_RATE[1] - SWELL_RATE[0]), depth / 2, t0);
    node.connect(mod);
    return mod;
  };
  /** Command. A looping noise source through a filter; returns the filter. */
  const noise = (color, type, f, q) => {
    const src = loopNoise(kit, color, t0), flt = ctx.createBiquadFilter();
    flt.type = type; flt.frequency.value = f; flt.Q.value = q; src.connect(flt); stops.push(src);
    return flt;
  };
  /** noise -> filter -> swell -> level -> out. Returns {flt, level}. */
  const layer = (color, type, f, q) => {
    const flt = noise(color, type, f, q), level = ctx.createGain();
    level.gain.value = 0; swell(flt).connect(level); level.connect(out);
    return {flt, level};
  };
  const osc = (type, f, q, lowpass) => {
    const o = ctx.createOscillator(), flt = ctx.createBiquadFilter(), level = ctx.createGain();
    o.type = type; o.frequency.value = f; flt.type = lowpass ? "lowpass" : "bandpass"; flt.frequency.value = f * (lowpass ? 4 : 1); flt.Q.value = q; level.gain.value = 0;
    o.connect(flt); swell(flt).connect(level); level.connect(out); o.start(t0); stops.push(o);
    return {o, flt, level};
  };
  /** noise -> bandpass -> envelope -> out: a gain whose value is scheduled per hit. */
  const hits = (color, f, q) => {
    const flt = noise(color, "bandpass", f, q), env = ctx.createGain();
    env.gain.value = 0; flt.connect(env); env.connect(out);
    return {flt, env};
  };
  const g = {
    roar1: layer("pink", "bandpass", 200, 1.1), roar2: layer("pink", "bandpass", 1200, 0.8), rumble: layer("brown", "lowpass", 140, 0.5),
    wind: layer("white", "bandpass", 400, 0.7), hiss: layer("white", "highpass", 4200, 0.5), boom: layer("brown", "lowpass", 70, 1.2),
    squealTone: osc("sawtooth", 2000, 6, false), squealGrit: layer("white", "bandpass", 2600, 7), creakTone: osc("sawtooth", 100, 5, false),
    clack: hits("white", SURFACES[surface].clackHz, 6), clackClick: hits("white", 2800, 1.2), chain: hits("white", 1500, 3), chainThunk: hits("brown", 220, 2),
  };
  const state = {clackPhase: rand(), chainPhase: rand()};
  const set = (param, v, now) => param.setTargetAtTime(v, now, TAU);
  /** Command. Schedules `n` impulses `gap` seconds apart from `at`, each a little different (level, pitch), as a decaying envelope on `env` and a retuned `flt`. */
  const strike = (env, flt, f, n, at, gap, peak, ring) => {
    for (let i = 0; i < Math.min(n, MAX_HITS_PER_UPDATE); i++) {
      const t = at + i * gap, amp = peak * (0.55 + 0.9 * rand());
      flt.frequency.setValueAtTime(f * (0.85 + 0.3 * rand()), t);
      env.gain.setValueAtTime(amp, t); env.gain.setTargetAtTime(0, t + 0.001, ring * (0.7 + 0.6 * rand()));
    }
  };
  return {
    graph: g,
    /**
     * Command. Moves every parameter toward the state's sound.
     *
     * @param {number} dt - seconds since the last update
     * @param {object} s - state for rideLayers (ridesound_map.js)
     * @param {{inside: boolean, distance?: number, dx?: number, dz?: number, toward?: number}} at - where the listener is: inside the car, or `distance`/`dx`/`dz` blocks away, the car coming `toward` him at blocks per second
     */
    update(dt, s, at) {
      const now = I.now(), L = rideLayers(s, surface);
      const air = at.inside ? 1 : dopplerFactor(at.toward), mixed = at.inside ? listenerMix(true, s.speed) : listenerMix(false, s.speed, distanceGain(at.distance * OUTSIDE_REACH), distanceCutoff(at.distance));
      set(vol.gain, VOICE_LEVEL * mixed.gain, now); set(body.frequency, mixed.cutoff, now); set(pan.pan, at.inside ? 0 : panFor(at.dx, at.dz, I.listener.yaw), now);
      set(g.roar1.level.gain, L.roar.gain, now); set(g.roar1.flt.frequency, L.roar.f1 * air, now);
      set(g.roar2.level.gain, L.roar.gain * 0.6, now); set(g.roar2.flt.frequency, L.roar.f2 * air, now);
      set(g.rumble.level.gain, L.roar.rumble, now); set(g.boom.level.gain, L.boom.gain, now);
      set(g.wind.level.gain, L.wind.gain * I.volumes.wind, now); set(g.wind.flt.frequency, L.wind.f * air, now);
      set(g.hiss.level.gain, L.hiss.gain, now);
      set(g.squealTone.level.gain, L.squeal.gain, now); set(g.squealGrit.level.gain, L.squeal.gain * 0.5, now);
      set(g.squealTone.o.frequency, L.squeal.f * air, now); set(g.squealTone.flt.frequency, L.squeal.f * air, now);
      set(g.creakTone.level.gain, L.creak.gain, now); set(g.creakTone.o.frequency, L.creak.f * air, now); set(g.creakTone.flt.frequency, L.creak.f * air * 4, now);
      for (const [rate, key, phaseKey] of [[L.clack.rate * air, "clack", "clackPhase"], [L.chain.rate * air, "chain", "chainPhase"]]) {
        if (!(rate > 0)) continue;
        state[phaseKey] += rate * dt;
        const n = Math.floor(state[phaseKey]); state[phaseKey] -= n;
        if (!n) continue;
        const gap = 1 / rate, at0 = now + 0.005;
        if (key === "clack") { strike(g.clack.env, g.clack.flt, L.clack.f * air, n, at0, gap, L.clack.gain, RING[0]); strike(g.clackClick.env, g.clackClick.flt, 2800 * air, n, at0, gap, L.clack.gain * 0.5, RING[0] / 3); }
        else { strike(g.chain.env, g.chain.flt, 1500 * air, n, at0, gap, L.chain.gain, RING[1]); strike(g.chainThunk.env, g.chainThunk.flt, 220 * air, n, at0, gap, L.chain.gain * 0.8, RING[1]); }
      }
    },
    /** Command. Fades out and frees the graph. */
    dispose() {
      const now = I.now(); vol.gain.cancelScheduledValues(now); set(vol.gain, 0, now);
      for (const s of stops) s.stop(now + FADE);
      setTimeout(() => { out.disconnect(); pan.disconnect(); }, FADE * 1000 * 2);
    },
  };
}

/** Pure function. Which surface a track is: `flags.surface` ("wood" or "steel"), steel unless it says otherwise. @example surfaceOf({flags: {surface: "wood"}}) // "wood" */
export const surfaceOf = track => track.flags.surface ?? "steel";

/**
 * Query. The physics state of a cart for rideLayers: reads the cart and its track, changes nothing.
 *
 * @param {import("./cart.js").Cart} cart @param {object} phys - PHYS of cart.js (chainSpeed, crawl)
 */
export function cartState(cart, phys) {
  const f = cart.frame, speed = Math.abs(cart.v), z = cart.track.zoneAt(cart.s), heading = cart.heading();
  const onChain = z?.kind === "chain", braking = z?.kind === "brake" || (z?.kind === "station" && !cart.station);
  const crawl = z?.speed ?? phys.crawl;
  return {
    speed, vertical: cart.gForce.vertical, lateral: cart.gForce.lateral, slopeDown: -heading[1], curvature: Math.hypot(f.k[0], f.k[1], f.k[2]), upY: f.u[1],
    onChain, liftSpeed: z?.speed ?? phys.chainSpeed, brake: braking && speed > crawl ? 1 - crawl / speed : 0,
  };
}

/** The rider's sound: the voice while riding a coaster, and the one-shots at the station and the brake run. */
export class RideAudio {
  /** @param {object} game - the Game (audio, sound) @param {object} phys - PHYS of cart.js */
  constructor(game, phys) { this.g = game; this.phys = phys; this.voice = null; this.braking = false; }

  /** Command. One frame of a ride on `cart` (call after the step). Starts the voice on a coaster track; plays the station and brake one-shots for the step's events. */
  rider(dt, cart, events, play) {
    const I = this.g.audio.internals;
    if (!I || !cart.track.flags.coaster) return; // audio not started yet (the browser unlocks it on a click), or not a coaster: the cell rails have their own one-shots
    this.voice ??= createRideVoice(I, surfaceOf(cart.track), this.g.soundscape ? this.g.soundscape.whoosh.input(I) : null); // the whoosh echoes the ride's sound off near surfaces; a game without a soundscape (the ride tests' stand-in) has no whoosh
    const s = cartState(cart, this.phys);
    this.voice.update(dt, s, {inside: true});
    for (const e of events) {
      if (e.type === "stop") play("ride_station_chime", cart);
      if (e.type === "go") play("ride_clunk", cart);
    }
    if (s.brake > 0 && !this.braking && s.speed > this.phys.crawl * 2) play("ride_brake_thump", cart, Math.min(1, s.speed / TOP_SPEED + 0.3));
    this.braking = s.brake > 0;
  }

  /** Command. The ride ended (dismount, derail, the world closes): fade the voice out and free it. */
  stop() { this.voice?.dispose(); this.voice = null; this.braking = false; }
}
