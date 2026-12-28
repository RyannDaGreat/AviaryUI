/**
 * The music director. It owns the loop scheduler and the crossfades; the composer (music_compose.js) says what to play, the instruments
 * (music_voices.js) say how it sounds, and music_select.js says which track fits the game.
 *
 * `createMusicDirector({ctx, out})` returns `{request(name, opts), tick(), sting(name), debug(), stop()}`.
 *  - `request(name, {intensity, urgent})` says which track should play (null = silence). A new track must be asked for steadily for
 *    SETTLE_SECONDS before it takes over (so walking along a biome border does not flip tracks); `urgent` skips that wait.
 *  - `tick()` must run often (the glue calls it from a timer and every frame): it schedules notes LOOKAHEAD seconds ahead on the context clock.
 * No AudioWorklet, no per-note timers: notes are scheduled on `ctx.currentTime` ahead of time, so a slow frame does not stutter the beat.
 */
import {createVoice, FLOOR, midiToHz} from "./synth.js";
import {NOTE_INSTRUMENTS, PERC_INSTRUMENTS} from "./music_voices.js";
import {TRACKS, STINGS} from "./music_tracks.js";
import {planBar, stepSeconds, barSteps, RHYTHM_BANKS, BASS_PATTERNS} from "./music_compose.js";
import {SCALES} from "./theory.js";

export const CROSSFADE_SECONDS = 2;  // length of a track change
const SETTLE_SECONDS = 0.8;  // a new target must be requested this long before it takes over (unless urgent)
const LOOKAHEAD = 1.2;  // seconds of notes scheduled ahead of the clock; more than a slow frame (about 0.1 s at 10 fps) plus the 0.25 s timer period of audio.js, with room to spare
const START_DELAY = 0.1, RESYNC_DELAY = 0.02;  // seconds between a track starting and its first step
const STING_DELAY = 0.05, TAIL_SECONDS = 3;  // seconds before a sting starts; seconds a faded track or a sting may ring (reverb tail) before its nodes are freed
const LAYERS = ["pad", "bass", "mel", "arp", "perc"];
const REVERB_WET = {pad: 1, bass: 0, mel: 1, arp: 1, perc: 0.25};  // how much of each layer goes to the reverb send
const REVERB_TIMES = [0.29, 0.41], REVERB_FEEDBACK = 0.42, REVERB_DAMP_HZ = 2600, REVERB_WIDTH = 0.6;  // feedback delay: two delay lines (left, right), darkened on each pass
const STING_GAIN = 0.8;

export class UnknownTrackError extends Error {
  constructor(name) { super(`unknown music track "${name}": add it to src/game/audio/music_tracks.js`); this.name = "UnknownTrackError"; this.track = name; }
}

/**
 * Query. A track record by name; throws UnknownTrackError.
 * @example trackFor("meadow_day").mode // "major"
 */
export function trackFor(name) {
  const track = TRACKS[name];
  if (!track) throw new UnknownTrackError(name);
  return track;
}

/**
 * Pure function. Check a track record: known mode, instruments, patterns, rhythm bank, and percussion patterns that tile the bar. Throws on the first problem.
 * @example validateTrack(TRACKS.meadow_day) // undefined (no problem)
 */
export function validateTrack(track) {
  const fail = why => { throw new Error(`track "${track.name}": ${why}`); };
  const steps = barSteps(track);
  if (!SCALES[track.mode]) fail(`unknown mode "${track.mode}"`);
  if (!track.prog?.length) fail("empty progression");
  if (track.mel && !RHYTHM_BANKS[steps]?.[track.mel.bank]) fail(`no rhythm bank "${track.mel.bank}" for ${steps} steps`);
  if (track.bass && !BASS_PATTERNS[track.bass.pattern]) fail(`unknown bass pattern "${track.bass.pattern}"`);
  for (const l of ["pad", "bass", "mel", "arp"]) if (track[l] && !NOTE_INSTRUMENTS[track[l].inst]) fail(`unknown instrument "${track[l].inst}" in ${l}`);
  for (const p of track.perc ?? []) {
    if (!PERC_INSTRUMENTS[p.inst]) fail(`unknown percussion "${p.inst}"`);
    if (steps % p.pat.length !== 0) fail(`percussion pattern "${p.pat}" does not tile ${steps} steps`);
  }
}

/** Command. Build the shared reverb: two cross-panned feedback delay lines with a darkening lowpass in each loop. Returns its input node; the wet signal goes to `out`. */
function createReverb(ctx, out) {
  const input = ctx.createGain();
  REVERB_TIMES.forEach((time, i) => {
    const delay = ctx.createDelay(1), damp = ctx.createBiquadFilter(), feedback = ctx.createGain(), pan = ctx.createStereoPanner();
    delay.delayTime.value = time;
    damp.type = "lowpass"; damp.frequency.value = REVERB_DAMP_HZ;
    feedback.gain.value = REVERB_FEEDBACK;
    pan.pan.value = (i === 0 ? -1 : 1) * REVERB_WIDTH;
    input.connect(delay); delay.connect(damp); damp.connect(feedback); feedback.connect(delay);
    damp.connect(pan); pan.connect(out);
  });
  return input;
}

/** Command. Ramp a gain param from its current value to `target` over `seconds`. */
function rampTo(param, now, target, seconds) {
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(target, now + seconds);
}

/**
 * Command. Create the music director on a context; `out` is the music bus node.
 * @param {{ctx: AudioContext, out: AudioNode}} o
 */
export function createMusicDirector({ctx, out}) {
  const reverb = createReverb(ctx, out);
  const running = [];  // instances: the current one plus the ones fading out
  const stings = [];  // {bus, endsAt}
  let current = null, pending = null, holdUntil = 0;
  const reported = new Set();

  /** Command. Start a track: build its layer buses, fade it in, and set its first step. */
  function startInstance(name, intensity, now) {
    let track;
    try { track = trackFor(name); } catch (err) {
      if (!reported.has(name)) { reported.add(name); console.error(err.message); }
      throw err;
    }
    validateTrack(track);
    const fade = ctx.createGain(), wetFade = ctx.createGain(), layers = {};
    fade.gain.setValueAtTime(FLOOR, now); fade.gain.linearRampToValueAtTime(1, now + CROSSFADE_SECONDS);
    wetFade.gain.setValueAtTime(FLOOR, now); wetFade.gain.linearRampToValueAtTime(1, now + CROSSFADE_SECONDS);
    fade.connect(out); wetFade.connect(reverb);
    for (const layer of LAYERS) {
      if (!track[layer]) continue;
      const bus = ctx.createGain(), send = ctx.createGain();
      send.gain.value = track.reverb * REVERB_WET[layer];
      bus.connect(fade); bus.connect(send); send.connect(wetFade);
      layers[layer] = bus;
    }
    const inst = {name, track, intensity, fade, wetFade, layers, step: 0, bar: 0, events: [], nextTime: now + START_DELAY, stopAt: Infinity};
    running.push(inst);
    return inst;
  }

  /** Command. Start fading an instance out; it stops scheduling when the fade ends and its nodes are freed by `tick`. */
  function fadeOut(inst, now) {
    rampTo(inst.fade.gain, now, 0, CROSSFADE_SECONDS);
    rampTo(inst.wetFade.gain, now, 0, CROSSFADE_SECONDS);
    inst.stopAt = now + CROSSFADE_SECONDS;
  }

  /** Command. Make `name` the playing track (null = silence): the current track fades out while the new one fades in. */
  function switchTo(name, intensity, now) {
    if (current) fadeOut(current, now);
    current = name ? startInstance(name, intensity, now) : null;
    pending = null;
  }

  /** Command. Play one planned event of an instance at time t. */
  function playEvent(inst, e, t, stepDur) {
    const v = createVoice(ctx, inst.layers[e.layer], t);
    if (e.midi === undefined) PERC_INSTRUMENTS[e.inst](v, e.vel);
    else NOTE_INSTRUMENTS[e.inst](v, midiToHz(e.midi), e.dur * stepDur, e.vel);
  }

  /** Command. Schedule every step of an instance that starts before `horizon`. */
  function schedule(inst, now, horizon) {
    const {track} = inst, steps = barSteps(track);
    if (inst.nextTime < now) inst.nextTime = now + RESYNC_DELAY;  // the clock ran ahead (a stalled tab): play on from now instead of scheduling notes in the past
    while (inst.nextTime < horizon && inst.nextTime < inst.stopAt) {
      if (inst.step === 0) inst.events = planBar(track, inst.bar, inst.intensity);
      const stepDur = stepSeconds(track, inst.intensity), swung = inst.step % 2 === 1 ? track.swing * stepDur : 0;
      for (const e of inst.events) if (e.step === inst.step) playEvent(inst, e, inst.nextTime + swung, stepDur);
      inst.nextTime += stepDur;
      if (++inst.step >= steps) { inst.step = 0; inst.bar++; }
    }
  }

  /** Command. Free instances and stings whose fade or tail has ended. */
  function cleanup(now) {
    for (let i = running.length - 1; i >= 0; i--) {
      if (running[i] === current || running[i].stopAt + TAIL_SECONDS > now) continue;
      running[i].fade.disconnect(); running[i].wetFade.disconnect();
      running.splice(i, 1);
    }
    for (let i = stings.length - 1; i >= 0; i--) {
      if (stings[i].endsAt > now) continue;
      stings[i].bus.disconnect();
      stings.splice(i, 1);
    }
  }

  return {
    /**
     * Command. Say which track should play. null = silence. See the file header for the settle rule.
     * @param {string|null} name
     * @param {{intensity?: number, urgent?: boolean}} [o]
     */
    request(name, {intensity = 1, urgent = false} = {}) {
      const now = ctx.currentTime;
      if (now < holdUntil) name = null;
      if (name === (current?.name ?? null)) {
        pending = null;
        if (current) current.intensity = intensity;
        return;
      }
      if (urgent || !current || name === null) { switchTo(name, intensity, now); return; }
      if (pending?.name !== name) pending = {name, since: now};
      if (now - pending.since >= SETTLE_SECONDS) switchTo(name, intensity, now);
    },

    /** Command. Schedule notes ahead and free finished nodes. Call at least a few times a second. */
    tick() {
      const now = ctx.currentTime;
      for (const inst of running) schedule(inst, now, now + LOOKAHEAD);
      cleanup(now);
    },

    /** Command. Play a sting (death, victory): the loops fall silent for the sting's length, then the director resumes on the next request. */
    sting(name) {
      const s = STINGS[name];
      if (!s) throw new Error(`unknown sting "${name}"`);
      const now = ctx.currentTime, t0 = now + STING_DELAY;
      switchTo(null, 1, now);
      holdUntil = now + s.length;
      const bus = ctx.createGain(), send = ctx.createGain();
      bus.gain.value = STING_GAIN; send.gain.value = 0.6;
      bus.connect(out); bus.connect(send); send.connect(reverb);
      for (const [at, midi, dur, inst, vel] of s.notes) NOTE_INSTRUMENTS[inst](createVoice(ctx, bus, t0 + at), midiToHz(midi), dur, vel);
      stings.push({bus, endsAt: t0 + s.length + TAIL_SECONDS});
    },

    /** Query. Debug snapshot: current track, intensity, tracks still fading, nodes in use. */
    debug() {
      const now = ctx.currentTime;
      return {track: current?.name ?? null, intensity: current?.intensity ?? 0, fading: running.filter(i => i !== current && i.stopAt > now).map(i => i.name), instances: running.length, silentHold: now < holdUntil};
    },

    /** Command. Fade everything out (the game detached). */
    stop() { switchTo(null, 1, ctx.currentTime); holdUntil = 0; },
  };
}
