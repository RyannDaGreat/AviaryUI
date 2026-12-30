/**
 * Whoosh, the Web Audio half: one fixed graph per ear, driven by whoosh_map.js every frame. Nothing is created per block or per frame.
 *
 *   own noise -> lowpass (wind colour, brighter with speed) -+-> direct ----------------------------------------------+-> highpass (block or wall) -> gain -> pan -> out -> sfx bus
 *                                                             +-> delay 2d/c ------> share -+-> lowpass (dull face) ----+
 *                                                             +-> delay 2d/c x 1.4 -> share -+
 *   ride voice (input) -> roar send ---------------------------^ (into the direct and both delays, beside the wind noise)
 *
 * The delayed copies plus the direct one are the comb filter of a reflection; moving the delay smoothly moves the notches (and shifts the echo's
 * pitch: the Doppler shift of a real echo). Every parameter glides (setTargetAtTime), so nothing clicks, and every frame also schedules a fade
 * to silence HOLD seconds ahead: when frames stop coming (a hidden tab, a stalled page) the whoosh dies away instead of hanging on.
 */
import {noiseBuffer, addLfo} from "../audio.js";
import {newTracker, advance, whooshParams, speedLevel, follow, passLevel, WHOOSH_GAIN, SPEED_AUDIBLE, SPEED_REF, PASS_SLOW_TAU} from "./whoosh_map.js";

/** Seconds a parameter takes to follow its target: a few frames, slow enough that no step is heard as a click, fast enough for a 0.1 s pass. */
const TAU = 0.03;
/** Seconds the delay takes to follow: slower than the gains, so the slide of the notches is a smooth sweep, never a jump in pitch. */
const DELAY_TAU = 0.05;
/**
 * An ear's gain target under QUIET_GAIN (-100 dB) for QUIET_SNAP seconds (5 time constants: the real gain is under 1 percent of where it was)
 * counts as silent; while silent the echo's delay is set straight to its target instead of sliding from the last echo's distance.
 */
const QUIET_GAIN = 1e-5, QUIET_SNAP = 5 * TAU;
/** Seconds without an update after which the whoosh fades to silence, and the time constant of that fade. */
const HOLD = 0.3, HOLD_FADE = 0.1;
/** Seconds after frames come back from such a fade (or the first frame) during which the gains glide at HOLD_FADE: the return is as gentle as the fade. */
const RESUME = 3 * HOLD_FADE;
/** Longest delay the graph holds (s): 2 x REACH / c x sqrt 2 (the later echo path, ECHO_TAPS) x (1 + ECHO_WANDER) is 0.069 s; a DelayNode needs its maximum when it is made. */
const MAX_DELAY = 0.1;
/**
 * The echo's paths, as [delay ratio, share, wander Hz]: a block wall is not a mirror. The nearest patch of it (straight out, delay 2d/c) sends
 * back one copy, and the patches 45 degrees ahead and behind, where whoosh_map.js's tilted rays meet it at about 1.4 d, send back another, later
 * by sqrt 2. Two copies at delays that are not multiples of each other smear the comb: no steady row of notches, so a wall or a tunnel at a
 * fixed distance is not heard as a hollow pitch at 1 / delay (repetition pitch; one copy at share 0.3 measured 6 to 8 dB peak to notch, a real
 * car pass 0 to 2). Shares 0.15 and 0.12: under about 3 dB of comb at the nearest delay, while the notches of a pass still slide.
 */
const ECHO_TAPS = [[1, 0.15, 0.37], [Math.SQRT2, 0.12, 0.53]];
/**
 * Share by which each echo path's delay wanders, slowly (at its ECHO_TAPS rate): a rider's head moves by centimetres (a coaster shakes, a flyer
 * bobs) and the air in between is turbulent, so no echo path holds still: 5 % of 2d is 5 cm at half a block. Tooth k of the comb then
 * moves by k x 5 % of the tooth spacing, so over a second the upper teeth smear and the long-average comb is about a third shallower
 * (judge 2's meter, 100-1500 Hz). The echo's pitch moves by d(delay)/dt = 0.05 x 2 pi x 0.53 Hz x delay: 0.07 % for a wall a block away.
 */
const ECHO_WANDER = 0.05;
/** Phase (rad) of each ear's wander: the two ears' paths to a wall are not the same path, so they do not move together. */
const EAR_PHASE = {L: 0, R: 2};
/** Lowpass of the echo (Hz): rough block faces scatter and dull the highs of what they send back; also blurs the comb's top teeth. */
const ECHO_DULL = 2500;
/** Pan of each ear's chain: equal-power pan 0.6 leaves about -10 dB in the other ear (the head's shadow), not a hard one-ear sound. */
const EAR_PAN = 0.6;
/** Biquad Q of the colour lowpass and the highpass: gentle slopes, no resonant peak (a peak would sound like a whistle). */
const SOFT_Q = 0.5;
/**
 * Each ear's own pink noise, as [buffer seconds, read-speed drift rates Hz]. The game's shared noise loops are 2 s long, and a steady tunnel or
 * coaster stretch then repeats every 2 s, which an ear can learn. Two ears in moving air do not hear the same noise either, so each ear gets its
 * own buffer, of unequal length (12 and 13 s: about 2.3 and 2.5 MB at 48 kHz, made once per whoosh). And the read speed of each wanders slowly,
 * two sines of DRIFT_DEPTH at rates unrelated to each other and to the length, so a pass through the buffer never lines up with the last one:
 * the read point swings 20 to 60 ms back and forth (thousands of samples), by a different amount every swing. Slow sines were not enough: at
 * a sine's turning points the read point lingers, and a 60 s tunnel showed r 0.03 at 12.05 s with one sine at 0.057 Hz, r 0.022 at 24.1 s with
 * two at 0.02-0.06 Hz (9 and 6 times the noise of the scan, tests/whoosh_audio.mjs LOOP); at these rates it is at the noise (about 4 times).
 */
const EAR_NOISE = [[12, [0.29, 0.113]], [13, [0.21, 0.157]]];
/**
 * Level of the rider's other sound (a coaster's roar, sent in through `input`) in the echo, as a share of the echo's amplitude (whoosh_map.js
 * s / (s + 1)). A near surface returns everything the rider makes, not only the wind around his head; on a coaster that is mostly the car's
 * roar, about 25 dB over the ride's wind layer, which masked the wind-only whoosh completely (a whole Launch ride measured: on and off the same
 * to 0.1 dB in every second). 0.6 is a level choice (not approved by owner), set by measurement: a tunnel at a coaster's top speed (the loudest
 * case, both sides close) stays 8 dB under the ride's sound, a wall beside a wooden coaster about 15 dB under (1 measured 4 and 10 dB). The ears' gains are
 * WHOOSH_GAIN x speedLevel x echo, so the send is ROAR_SHARE / (WHOOSH_GAIN x speedLevel), which leaves ROAR_SHARE x echo: the roar keeps its
 * own loudness. It is sent from SPEED_AUDIBLE up only: below it the speed level ramps steeply from 0, and dividing by it would make the send
 * swing by large factors from frame to frame.
 */
const ROAR_SHARE = 0.6;
/** Share by which each drift sine moves the read speed (2 %): moves the noise's spectrum by up to 4 %, which noise, having no pitch, does not let anyone hear. */
const DRIFT_DEPTH = 0.02;
/**
 * The rush: the whoosh you hear as its own sound. The comb above only colours the bed (the wind, a coaster's roar) and was measured 8 to 38 dB
 * under a coaster: masked, nobody heard it. The rush is each ear's own noise through a broad bandpass, its level following the pass
 * (whoosh_map.js passLevel: the change of the echo, so a tunnel stays a soft air and its supports and mouths swell), panned with the ear.
 * RUSH_LEVEL: the rush's gain per unit of passLevel (earParams gain units, about 0.034 for a wall 1 block away at 52 b/s): set so that at
 * the default Whoosh setting a close pass beside a coaster is at least 6 dB over the ride in the rush's band and lifts the whole level 4 dB.
 * RUSH_HZ: centre of the band at rest and at SPEED_REF (brighter with speed: faster air, higher hiss); RUSH_NEAR: the centre rises by up to
 * this share as the surface comes nearer (brighter at the closest point, falls away after). RUSH_Q: broad (about 1.5 octaves), so it is a
 * rush of air and not a whistle. PASS_EVENT: pass level (earParams gain units) above which a pass is counted in `counts.passes` (a debug
 * counter for the live check; changes no sound). All invented values, not approved by the owner.
 */
const RUSH_LEVEL = 160, RUSH_HZ = [1500, 4000], RUSH_NEAR = 0.5, RUSH_Q = 0.7, PASS_EVENT = 0.004;
/**
 * RUSH_REF: a full pass (passLevel of a wall 1 block away at 52 b/s, about 0.034). RUSH_CURVE: the rush follows (pass / RUSH_REF) ^ 0.5 x
 * RUSH_REF instead of the pass itself: a full pass is as loud as before, a pass 20 dB weaker is only 10 dB weaker. Measured: on the recorded
 * coasters most passes are far (2 to 5 blocks) and were masked, while a tunnel mouth or a cliff was 17 to 21 dB over the bed. RUSH_FEET:
 * share of the rush on foot (flying, falling): the bed there is the quiet ambience wind, not a coaster roar about 25 dB louder, so the same
 * pass would stand 20 dB over it. Invented values, not approved by the owner.
 */
const RUSH_REF = 0.034, RUSH_CURVE = 0.5, RUSH_FEET = 0.25;

/**
 * Command. Builds the whoosh graph on the sfx bus (silent until `update`).
 *
 * @param {{ctx: BaseAudioContext, kit: object, bus: object, now: Function}} I - audio.js `internals`
 * @param {AudioNode|null} [input] - the rider's other sound (a ride voice sends into it, rails/ridesound.js), echoed like the wind noise; null: wind only
 * @returns {{update: Function, dispose: Function, graph: object, counts: {passes: number, rushPeak: number}}}
 * @example const w = createWhoosh(audio.internals); w.update(params, 0.5, audio.internals.now())
 */
export function createWhoosh(I, input = null) {
  const {ctx, kit, bus} = I, t0 = I.now(), stops = [];
  const out = ctx.createGain(), roar = ctx.createGain();
  out.gain.value = 0; out.connect(bus.sfx); roar.gain.value = 0;
  if (input) input.connect(roar);
  /** Command. One ear's chain into `out`, on its own noise ([seconds, drift rates Hz] of EAR_NOISE). */
  const ear = (pan, [seconds, drifts]) => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, "pink", seconds, kit.rand); src.loop = true;
    for (const rate of drifts) addLfo(kit, stops, src.playbackRate, rate, DRIFT_DEPTH, t0);
    src.start(t0, kit.rand() * seconds); stops.push(src);
    const colour = ctx.createBiquadFilter(), dull = ctx.createBiquadFilter();
    const sum = ctx.createGain(), highpass = ctx.createBiquadFilter(), gain = ctx.createGain(), panner = ctx.createStereoPanner();
    colour.type = "lowpass"; colour.Q.value = SOFT_Q; dull.type = "lowpass"; dull.frequency.value = ECHO_DULL; dull.Q.value = SOFT_Q;
    highpass.type = "highpass"; highpass.Q.value = SOFT_Q; gain.gain.value = 0; panner.pan.value = pan;
    src.connect(colour); colour.connect(sum); roar.connect(sum); dull.connect(sum);
    const rushBand = ctx.createBiquadFilter(), rush = ctx.createGain(); // the rush: own noise -> broad bandpass -> pass gain -> this ear's pan
    rushBand.type = "bandpass"; rushBand.Q.value = RUSH_Q; rushBand.frequency.value = RUSH_HZ[0]; rush.gain.value = 0;
    src.connect(rushBand); rushBand.connect(rush); rush.connect(panner);
    const delays = ECHO_TAPS.map(([, share]) => { // colour and roar -> delay -> share -> dull -> sum, one per echo path
      const delay = ctx.createDelay(MAX_DELAY), tap = ctx.createGain();
      tap.gain.value = share; colour.connect(delay); roar.connect(delay); delay.connect(tap); tap.connect(dull);
      return delay;
    });
    sum.connect(highpass); highpass.connect(gain); gain.connect(panner); panner.connect(out);
    return {src, colour, delays, highpass, gain, rushBand, rush, slow: 0, passing: false, quietSince: t0};
  };
  const graph = {out, L: ear(-EAR_PAN, EAR_NOISE[0]), R: ear(EAR_PAN, EAR_NOISE[1])};
  let last = -Infinity, resumed = t0; // audio time of the last update, and of the first update after a gap longer than HOLD
  const counts = {passes: 0, rushPeak: 0}; // debug counters for the live check: passes counted (PASS_EVENT), largest rush gain after the setting
  /** Command. Glides a parameter to a value from `now`, then (unless the next frame comes) to `rest` after HOLD. */
  const glide = (param, value, now, tau, rest = null) => {
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, tau);
    if (rest !== null) param.setTargetAtTime(rest, now + HOLD, HOLD_FADE);
  };
  return {
    graph,
    counts,
    /**
     * Command. Sets the graph from this frame's parameters (whoosh_map.js whooshParams) and the Whoosh setting.
     * @param {{L, R, colour}} p @param {number} setting - 0..1 @param {number} now - audio clock
     * @param {boolean} [riding=false] - the ear rides a coaster (its roar is the bed): the rush at full level, else at RUSH_FEET
     */
    update(p, setting, now, riding = false) {
      const dt = now - last;
      if (dt > HOLD) resumed = now; // the dead-man fade ran (or this is the first frame)
      last = now;
      const gainTau = now - resumed < RESUME ? HOLD_FADE : TAU, level = WHOOSH_GAIN * speedLevel(p.speed);
      const bright = RUSH_HZ[0] * (RUSH_HZ[1] / RUSH_HZ[0]) ** Math.min(1, p.speed / SPEED_REF);
      glide(out.gain, setting, now, TAU);
      glide(roar.gain, p.speed >= SPEED_AUDIBLE ? ROAR_SHARE / level : 0, now, TAU);
      for (const side of ["L", "R"]) {
        const e = graph[side], q = p[side];
        const pass = passLevel(q.gain, e.slow), near = level > 0 ? q.gain / level : 0; // near: the echo's s / (s + 1), 0..1
        e.slow = follow(e.slow, q.gain, dt, PASS_SLOW_TAU);
        const rush = RUSH_LEVEL * (riding ? 1 : RUSH_FEET) * RUSH_REF * (pass / RUSH_REF) ** RUSH_CURVE;
        glide(e.rush.gain, rush, now, gainTau, 0);
        glide(e.rushBand.frequency, bright * (1 + RUSH_NEAR * near), now, TAU);
        if (pass >= PASS_EVENT && !e.passing) { e.passing = true; counts.passes++; } else if (pass < PASS_EVENT / 2) e.passing = false; // half: no double count on a ripple
        counts.rushPeak = Math.max(counts.rushPeak, rush * setting);
        const silent = e.quietSince !== null && now - e.quietSince >= QUIET_SNAP; // judged before this frame's gain: the ear has been silent up to now
        if (q.gain >= QUIET_GAIN) e.quietSince = null; else e.quietSince ??= now;
        glide(e.gain.gain, q.gain, now, gainTau, 0);
        e.delays.forEach((delay, i) => {
          const [ratio, , hz] = ECHO_TAPS[i], value = q.delay * ratio * (1 + ECHO_WANDER * Math.sin(2 * Math.PI * hz * now + EAR_PHASE[side]));
          if (silent) { delay.delayTime.cancelScheduledValues(now); delay.delayTime.setValueAtTime(value, now); } // silent: the echo starts at its own distance, with no slide (a slide is heard as a pitch bend)
          else glide(delay.delayTime, value, now, DELAY_TAU);
        });
        glide(e.highpass.frequency, q.highpass, now, TAU);
        glide(e.colour.frequency, p.colour, now, TAU);
      }
    },
    /** Command. Stops the noise and unhooks the graph. */
    dispose() {
      for (const s of stops) s.stop();
      out.disconnect();
      if (input) input.disconnect(roar);
    },
  };
}

/**
 * Command. The whoosh of the player: a tracker (whoosh_map.js) and its graph, made when the audio first runs.
 *
 * @returns {{step: Function, reset: Function, stats: object}}
 * @example const w = createPlayerWhoosh(); w.step(audio.internals, getBlock, tables.solid, [x, y, z], yaw, dt, 0.5)
 */
export function createPlayerWhoosh() {
  let voice = null, track = newTracker(), source = null, send = null; // send: the GainNode a ride voice sends into, one per audio context, kept across graphs
  const stats = {lookups: 0, casts: 0, params: null, counts: null, graph: null};
  return {
    stats,
    /**
     * Command (makes the node once per audio context). The node a ride voice sends its sound into, to be echoed by near surfaces.
     * @param {object} I - audio.js internals @returns {GainNode}
     */
    input(I) {
      if (send?.context !== I.ctx) send = I.ctx.createGain();
      return send;
    },
    /**
     * Command. One frame: moves the tracker (reads blocks) and sets the graph.
     * @param {object} I - audio.js internals
     * @param {(x, y, z) => number} getBlock @param {Uint8Array} solid
     * @param {number[]} ear - [x, y, z] @param {number} yaw @param {number} dt - s @param {number} setting - Whoosh setting 0..1 (0: off, no look-ups)
     * @param {string} from - where the ear is taken from ("feet", "ride"): a change (boarding a car) is a jump of the ear, not motion, so the tracker starts afresh
     */
    step(I, getBlock, solid, ear, yaw, dt, setting, from) {
      voice ??= createWhoosh(I, this.input(I));
      stats.counts = voice.counts; stats.graph = voice.graph; // the live check reads passes, the rush peak and the gains here
      if (from !== source) { track = newTracker(); source = from; }
      if (setting <= 0) { track = newTracker(); stats.lookups = 0; stats.casts = 0; }
      else { const r = advance(track, getBlock, solid, ear, yaw, dt); track = r.track; stats.lookups = r.lookups; stats.casts = r.casts; }
      stats.params = whooshParams(track);
      voice.update(stats.params, setting, I.now(), from === "ride");
    },
    /** Command. Forgets the tracker and the graph (new world, or the audio context restarted). */
    reset() { voice?.dispose(); voice = null; track = newTracker(); },
  };
}
