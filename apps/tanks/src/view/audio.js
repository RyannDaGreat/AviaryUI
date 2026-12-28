/**
 * Synthesised sound: every effect is built from oscillators and filtered noise, nothing is downloaded.
 * Uses the plain Web Audio API (no AudioWorklet), so it also works on http:// pages that are not secure contexts.
 * The browser only allows sound after a user action, so call `prime()` from a click or key press.
 */
import {W} from "../game/consts.js";

const MASTER_GAIN = 0.8;          // overall level before the volume setting
const PAN_RANGE = 0.7;            // how far left/right a sound at the world's edge is placed
const NOISE_SECONDS = 2;          // length of the shared noise buffer
const MAX_VOICES = 24;            // sounds playing at once; more are dropped (a cluster of 20 blasts would clip)
const TINY = 0.0001;              // exponential ramps cannot reach 0

/** Pure function. Clamps a number into [lo, hi]. @example clamp(5, 0, 1) // 1 */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export class Sound {
  /** Command. Makes the player; no audio context exists until `prime()`. */
  constructor() {
    this.ctx = null; this.volume = 0.7; this.muted = false; this.voices = 0; this.noise = null; this.out = null;
  }

  /** Command. Creates or resumes the audio context. Call from a user gesture. Returns true when sound is available. */
  prime() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctx) throw new Error("This browser has no Web Audio: sound is off");
      this.ctx = new Ctx();
      this.out = this.ctx.createGain(); this.out.gain.value = MASTER_GAIN;
      const comp = this.ctx.createDynamicsCompressor();
      this.out.connect(comp); comp.connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * NOISE_SECONDS, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;  // sound design noise, not game state: the game's Rng is not involved
      this.applyVolume();
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return true;
  }

  /** Command. Sets the volume (0 to 1) and the mute flag. */
  setVolume(volume, muted = this.muted) { this.volume = volume; this.muted = muted; this.applyVolume(); }

  /** Command. Pushes volume and mute to the master gain. */
  applyVolume() { if (this.out) this.out.gain.value = this.muted ? 0 : MASTER_GAIN * this.volume * this.volume; }

  /** Query. True when a sound can play now. */
  get ready() { return Boolean(this.ctx) && this.ctx.state === "running" && !this.muted && this.volume > 0; }

  /**
   * Command. Plays a named sound.
   *
   * @param {string} name - cannon, heavy, pop, zap, laser, whoosh, thunk, boing, quack, whoopee, splat, teleport, shield, heal, dig,
   *   ignite, rumble, chime, tick, clang, sizzle, thunder, sweep, boom, click, turn, win, lose, kill, thud, crumble, crack, charge, beam,
   *   hum, freeze, goo, gust, whomp, rattle, bell, zip, scrape, beep, drumroll, chirp, squeak, splash, trombone, squelch, reel, stoneup
   * @param {{x?:number, size?:number}} [o] - `x` world position (pans it), `size` 0..1 for blasts
   */
  play(name, o = {}) {
    if (!this.ready || this.voices >= MAX_VOICES) return;
    const make = RECIPES[name];
    if (!make) throw new Error("Unknown sound: " + name);
    const ctx = this.ctx, now = ctx.currentTime;
    const gain = ctx.createGain(); gain.gain.value = 1;
    let node = gain;
    if (o.x !== undefined && ctx.createStereoPanner) { const pan = ctx.createStereoPanner(); pan.pan.value = clamp((o.x / W * 2 - 1) * PAN_RANGE, -1, 1); gain.connect(pan); node = pan; }
    node.connect(this.out);
    this.voices++;
    const length = make(this, gain, now, o);
    setTimeout(() => { this.voices--; gain.disconnect(); }, (length + 0.2) * 1000);
  }

  /** Command. A noise source into `dest` through a filter. Returns the filter so the recipe can sweep it. */
  noiseBurst(dest, now, {type = "lowpass", freq = 1000, q = 1, to, dur = 0.3, gain = 1, attack = 0.003}) {
    const ctx = this.ctx, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), env = ctx.createGain();
    src.buffer = this.noise; src.loop = true; filter.type = type; filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, now);
    if (to) filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + dur);
    env.gain.setValueAtTime(TINY, now); env.gain.exponentialRampToValueAtTime(gain, now + attack); env.gain.exponentialRampToValueAtTime(TINY, now + dur);
    src.connect(filter); filter.connect(env); env.connect(dest);
    src.start(now, Math.random() * (NOISE_SECONDS - 1)); src.stop(now + dur + 0.05);
    return filter;
  }

  /** Command. A tone whose pitch glides from `f0` to `f1`, with an exponential decay. */
  tone(dest, now, {type = "sine", f0 = 440, f1 = f0, dur = 0.3, gain = 0.5, attack = 0.004, delay = 0, vibrato = 0}) {
    const ctx = this.ctx, osc = ctx.createOscillator(), env = ctx.createGain(), t0 = now + delay;
    osc.type = type; osc.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    if (vibrato) { const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = vibrato; depth.gain.value = f0 * 0.05; lfo.connect(depth); depth.connect(osc.frequency); lfo.start(t0); lfo.stop(t0 + dur + 0.05); }
    env.gain.setValueAtTime(TINY, t0); env.gain.exponentialRampToValueAtTime(gain, t0 + attack); env.gain.exponentialRampToValueAtTime(TINY, t0 + dur);
    osc.connect(env); env.connect(dest); osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
}

/**
 * Each recipe builds one sound into `dest` starting at `now` and returns its length in seconds.
 * @type {Record<string, (s: Sound, dest: AudioNode, now: number, o: {size?: number}) => number>}
 */
const RECIPES = {
  /** Command. A blast: a noise burst and a falling thump, longer and deeper with size (adds nodes to the audio graph). @returns {number} length in seconds */
  boom(s, d, t, {size = 0.5}) {
    const dur = 0.35 + size * 1.1;
    s.noiseBurst(d, t, {freq: 2400 - size * 1200, to: 60, dur, gain: 0.9, q: 0.7});
    s.tone(d, t, {f0: 120 - size * 40, f1: 28, dur: dur * 0.8, gain: 0.9});
    if (size < 0.5) s.noiseBurst(d, t, {type: "highpass", freq: 3000, dur: 0.12, gain: 0.3});
    return dur;
  },
  cannon(s, d, t) { s.noiseBurst(d, t, {type: "bandpass", freq: 1500, to: 400, dur: 0.18, gain: 0.8}); s.tone(d, t, {f0: 190, f1: 55, dur: 0.22, gain: 0.8}); return 0.25; },
  heavy(s, d, t) { s.noiseBurst(d, t, {freq: 1400, to: 100, dur: 0.4, gain: 0.9}); s.tone(d, t, {f0: 120, f1: 35, dur: 0.45, gain: 1}); return 0.5; },
  pop(s, d, t) { s.tone(d, t, {f0: 700, f1: 200, dur: 0.12, gain: 0.7}); s.noiseBurst(d, t, {type: "highpass", freq: 2500, dur: 0.05, gain: 0.5}); return 0.15; },
  zap(s, d, t) { s.tone(d, t, {type: "sawtooth", f0: 2200, f1: 260, dur: 0.16, gain: 0.35}); s.noiseBurst(d, t, {type: "bandpass", freq: 3000, dur: 0.1, gain: 0.25}); return 0.2; },
  laser(s, d, t) { s.tone(d, t, {type: "sawtooth", f0: 1500, f1: 300, dur: 0.4, gain: 0.3, vibrato: 30}); s.tone(d, t, {type: "square", f0: 750, f1: 150, dur: 0.4, gain: 0.15}); return 0.45; },
  whoosh(s, d, t) { s.noiseBurst(d, t, {type: "bandpass", freq: 400, to: 2400, q: 1.5, dur: 0.45, gain: 0.6, attack: 0.15}); return 0.5; },
  thunk(s, d, t) { s.tone(d, t, {f0: 150, f1: 50, dur: 0.16, gain: 0.9}); s.noiseBurst(d, t, {freq: 600, dur: 0.06, gain: 0.5}); return 0.2; },
  boing(s, d, t) { s.tone(d, t, {f0: 220, f1: 520, dur: 0.12, gain: 0.5}); s.tone(d, t, {f0: 520, f1: 240, dur: 0.25, gain: 0.5, delay: 0.1, vibrato: 18}); return 0.4; },
  /** Command. Two short saw tones, a duck call (adds nodes to the audio graph). @returns {number} length in seconds */
  quack(s, d, t) {
    for (const delay of [0, 0.16]) {
      s.tone(d, t, {type: "sawtooth", f0: 520, f1: 330, dur: 0.12, gain: 0.45, delay});
      s.tone(d, t, {type: "square", f0: 1040, f1: 660, dur: 0.1, gain: 0.12, delay});
    }
    return 0.4;
  },
  whoopee(s, d, t) { s.tone(d, t, {type: "sawtooth", f0: 320, f1: 70, dur: 0.55, gain: 0.5, vibrato: 40}); s.noiseBurst(d, t, {type: "bandpass", freq: 300, dur: 0.5, gain: 0.3}); return 0.6; },
  splat(s, d, t) { s.noiseBurst(d, t, {freq: 1200, to: 200, dur: 0.22, gain: 0.8}); s.tone(d, t, {f0: 260, f1: 70, dur: 0.2, gain: 0.5}); return 0.25; },
  teleport(s, d, t) { s.tone(d, t, {f0: 180, f1: 1800, dur: 0.25, gain: 0.35, vibrato: 25}); s.tone(d, t, {f0: 1800, f1: 240, dur: 0.25, gain: 0.3, delay: 0.22, vibrato: 25}); return 0.55; },
  shield(s, d, t) { s.tone(d, t, {f0: 330, f1: 660, dur: 0.35, gain: 0.3}); s.tone(d, t, {f0: 495, f1: 990, dur: 0.35, gain: 0.25}); return 0.4; },
  heal(s, d, t) { [523, 659, 784, 1047].forEach((f, i) => s.tone(d, t, {f0: f, dur: 0.22, gain: 0.3, delay: i * 0.08})); return 0.6; },
  dig(s, d, t) { s.noiseBurst(d, t, {freq: 350, to: 150, q: 2, dur: 0.6, gain: 0.7, attack: 0.1}); return 0.65; },
  ignite(s, d, t) { s.noiseBurst(d, t, {type: "highpass", freq: 1500, to: 600, dur: 0.4, gain: 0.45}); return 0.45; },
  rumble(s, d, t) { s.noiseBurst(d, t, {freq: 150, to: 50, dur: 1.1, gain: 0.9, attack: 0.12}); s.tone(d, t, {type: "sawtooth", f0: 48, f1: 30, dur: 1, gain: 0.3}); return 1.1; },
  chime(s, d, t) { s.tone(d, t, {f0: 880, dur: 0.5, gain: 0.3}); s.tone(d, t, {f0: 1320, dur: 0.4, gain: 0.2, delay: 0.05}); return 0.55; },
  tick(s, d, t) { s.tone(d, t, {type: "square", f0: 1800, dur: 0.03, gain: 0.2}); return 0.05; },
  clang(s, d, t) { s.tone(d, t, {type: "square", f0: 440, dur: 0.35, gain: 0.25}); s.tone(d, t, {type: "square", f0: 667, dur: 0.3, gain: 0.2}); s.noiseBurst(d, t, {type: "highpass", freq: 3000, dur: 0.05, gain: 0.4}); return 0.4; },
  sizzle(s, d, t) { s.noiseBurst(d, t, {type: "highpass", freq: 4500, dur: 0.45, gain: 0.35, attack: 0.05}); return 0.5; },
  thunder(s, d, t) { s.noiseBurst(d, t, {freq: 500, to: 70, dur: 1.6, gain: 1, attack: 0.02}); s.noiseBurst(d, t, {type: "highpass", freq: 3000, dur: 0.1, gain: 0.5}); return 1.7; },
  sweep(s, d, t) { s.noiseBurst(d, t, {type: "bandpass", freq: 600, to: 3000, q: 3, dur: 0.5, gain: 0.4, attack: 0.1}); return 0.55; },
  click(s, d, t) { s.tone(d, t, {type: "square", f0: 900, f1: 600, dur: 0.04, gain: 0.15}); return 0.06; },
  turn(s, d, t) { s.tone(d, t, {f0: 660, dur: 0.12, gain: 0.25}); s.tone(d, t, {f0: 880, dur: 0.18, gain: 0.25, delay: 0.1}); return 0.3; },
  win(s, d, t) { [523, 659, 784, 1047, 1319].forEach((f, i) => s.tone(d, t, {f0: f, dur: 0.3, gain: 0.3, delay: i * 0.11})); return 0.9; },
  lose(s, d, t) { [392, 330, 262].forEach((f, i) => s.tone(d, t, {type: "triangle", f0: f, dur: 0.35, gain: 0.3, delay: i * 0.18})); return 0.9; },
  kill(s, d, t) { s.noiseBurst(d, t, {freq: 1800, to: 50, dur: 0.9, gain: 1}); s.tone(d, t, {f0: 90, f1: 25, dur: 0.8, gain: 1}); s.tone(d, t, {f0: 600, f1: 200, dur: 0.25, gain: 0.3, delay: 0.05}); return 1; },
  thud(s, d, t, {size = 0.5}) { s.tone(d, t, {f0: 90, f1: 40, dur: 0.15 + size * 0.2, gain: 0.5}); s.noiseBurst(d, t, {freq: 400, dur: 0.2, gain: 0.3}); return 0.4; },
  // ---- recipes for the second arsenal
  /** Command. A sharp electric snap with a crackle tail (lightning, sparks). @returns {number} length in seconds */
  crack(s, d, t) {
    s.noiseBurst(d, t, {type: "highpass", freq: 2500, dur: 0.14, gain: 0.9, attack: 0.001});
    for (let i = 0; i < 6; i++) s.noiseBurst(d, t + 0.05 + i * 0.045 + Math.random() * 0.03, {type: "bandpass", freq: 1500 + Math.random() * 3000, q: 4, dur: 0.04, gain: 0.35});
    s.tone(d, t, {type: "sawtooth", f0: 1800, f1: 120, dur: 0.12, gain: 0.35});
    return 0.45;
  },
  charge(s, d, t, {size = 0.6}) { s.tone(d, t, {type: "sawtooth", f0: 120, f1: 1400, dur: size, gain: 0.3, vibrato: 14}); s.tone(d, t, {type: "sine", f0: 240, f1: 2800, dur: size, gain: 0.2}); s.noiseBurst(d, t, {type: "bandpass", freq: 400, to: 4000, q: 2, dur: size, gain: 0.3, attack: size * 0.8}); return size + 0.05; },
  beam(s, d, t) { s.noiseBurst(d, t, {freq: 2800, to: 300, dur: 0.9, gain: 0.8, q: 0.8}); s.tone(d, t, {type: "sawtooth", f0: 90, f1: 55, dur: 0.9, gain: 0.5}); s.tone(d, t, {type: "square", f0: 1200, f1: 600, dur: 0.6, gain: 0.15, vibrato: 40}); return 1; },
  hum(s, d, t) { s.tone(d, t, {type: "sawtooth", f0: 62, dur: 0.9, gain: 0.35, vibrato: 50}); s.tone(d, t, {type: "sine", f0: 124, dur: 0.9, gain: 0.25}); return 0.95; },
  freeze(s, d, t) { [2093, 2637, 3136, 3951].forEach((f, i) => s.tone(d, t, {f0: f, dur: 0.3, gain: 0.16, delay: i * 0.04})); s.noiseBurst(d, t, {type: "highpass", freq: 6000, dur: 0.25, gain: 0.3}); return 0.5; },
  goo(s, d, t) { s.tone(d, t, {f0: 300, f1: 80, dur: 0.25, gain: 0.5, vibrato: 30}); s.noiseBurst(d, t, {type: "bandpass", freq: 500, q: 3, dur: 0.2, gain: 0.5}); return 0.3; },
  gust(s, d, t) { s.noiseBurst(d, t, {type: "bandpass", freq: 300, to: 1800, q: 0.9, dur: 0.9, gain: 0.8, attack: 0.25}); s.tone(d, t, {f0: 70, f1: 40, dur: 0.6, gain: 0.7}); return 0.95; },
  whomp(s, d, t) { s.tone(d, t, {f0: 90, f1: 26, dur: 0.7, gain: 1}); s.noiseBurst(d, t, {freq: 500, to: 60, dur: 0.5, gain: 0.7}); return 0.75; },
  rattle(s, d, t) { for (let i = 0; i < 3; i++) { s.noiseBurst(d, t + i * 0.035, {type: "bandpass", freq: 1800, q: 2, dur: 0.04, gain: 0.7}); s.tone(d, t + i * 0.035, {f0: 170, f1: 70, dur: 0.05, gain: 0.5}); } return 0.2; },
  bell(s, d, t) { [880, 1318, 1760, 2349].forEach((f, i) => s.tone(d, t, {f0: f, dur: 0.9 - i * 0.12, gain: 0.22 / (i + 1)})); return 1; },
  zip(s, d, t) { s.tone(d, t, {type: "square", f0: 2400, f1: 500, dur: 0.1, gain: 0.2}); s.noiseBurst(d, t, {type: "highpass", freq: 4000, dur: 0.07, gain: 0.25}); return 0.15; },
  scrape(s, d, t) { s.noiseBurst(d, t, {type: "bandpass", freq: 3200, to: 1800, q: 6, dur: 0.18, gain: 0.5}); s.tone(d, t, {type: "triangle", f0: 1400, f1: 900, dur: 0.15, gain: 0.15}); return 0.2; },
  beep(s, d, t) { s.tone(d, t, {type: "square", f0: 1500, dur: 0.09, gain: 0.22}); return 0.12; },
  drumroll(s, d, t) { for (let i = 0; i < 14; i++) s.noiseBurst(d, t + i * 0.05, {type: "bandpass", freq: 300 + i * 20, q: 1.5, dur: 0.05, gain: 0.35 + i * 0.03}); return 0.8; },
  chirp(s, d, t) { s.tone(d, t, {f0: 2400, f1: 3400, dur: 0.07, gain: 0.2}); s.tone(d, t, {f0: 3400, f1: 2600, dur: 0.07, gain: 0.2, delay: 0.08}); return 0.2; },
  squeak(s, d, t) { s.tone(d, t, {type: "square", f0: 900, f1: 1500, dur: 0.1, gain: 0.2}); return 0.15; },
  splash(s, d, t) { s.noiseBurst(d, t, {freq: 1800, to: 300, dur: 0.5, gain: 0.7, q: 0.6}); s.noiseBurst(d, t, {type: "highpass", freq: 5000, dur: 0.3, gain: 0.3}); return 0.55; },
  trombone(s, d, t) { [233, 220, 208, 196].forEach((f, i) => s.tone(d, t, {type: "sawtooth", f0: f, dur: i === 3 ? 0.7 : 0.22, gain: 0.25, delay: i * 0.24, vibrato: i === 3 ? 6 : 0})); return 1.4; },
  squelch(s, d, t) { s.tone(d, t, {f0: 220, f1: 60, dur: 0.3, gain: 0.5, vibrato: 25}); s.noiseBurst(d, t, {freq: 700, to: 200, dur: 0.25, gain: 0.5, q: 3}); return 0.35; },
  reel(s, d, t) { for (let i = 0; i < 8; i++) s.tone(d, t, {type: "square", f0: 700 + i * 40, dur: 0.03, gain: 0.15, delay: i * 0.04}); s.tone(d, t, {f0: 260, f1: 420, dur: 0.3, gain: 0.2}); return 0.4; },
  stoneup(s, d, t) { s.tone(d, t, {f0: 100, f1: 45, dur: 0.2, gain: 0.8}); s.noiseBurst(d, t, {freq: 500, to: 150, dur: 0.25, gain: 0.6}); return 0.3; },
  crumble(s, d, t) { s.noiseBurst(d, t, {freq: 500, to: 200, q: 1, dur: 0.5, gain: 0.35, attack: 0.05}); return 0.55; },
};

export const SOUND_NAMES = Object.keys(RECIPES);
