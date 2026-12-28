/*
  System sounds, synthesized with Web Audio (no recordings: every sound here is original).
  playSfx(name, skin) plays one; boot chimes live in boot/ and call `tone` and `audioContext` from here.

  A sound is a list of notes {f: Hz, t: start s, d: duration s, type, gain}. Skins may give a sound their own voice
  (SOUNDS[name][skin]), else the "default" entry is used.
*/

let context = null;

/** Command. The shared AudioContext, created (and resumed) on first use; browsers allow it after a user gesture. */
export function audioContext() {
  context ??= new AudioContext();
  if (context.state === "suspended") context.resume();
  return context;
}

/**
 * Command. Plays one enveloped oscillator note.
 *
 * Args:
 *   f (number): frequency in Hz
 *   t (number): start, seconds from now
 *   d (number): duration in seconds
 *   type (string): oscillator type ("sine", "square", "triangle", "sawtooth")
 *   gain (number): peak gain, 0..1
 *   attack (number): seconds to reach the peak (default: a click-free 10 ms, or a quarter of a short note)
 *   detune (number): cents, for chorus between doubled voices
 *   destination (AudioNode): where to connect (default: the speakers)
 */
export function tone({f, t = 0, d = 0.2, type = "sine", gain = 0.2, attack = Math.min(0.01, d / 4), detune = 0, destination = null}) {
  const ac = audioContext(), start = ac.currentTime + t;
  const osc = ac.createOscillator(), env = ac.createGain();
  osc.detune.value = detune;
  osc.type = type;
  osc.frequency.value = f;
  env.gain.setValueAtTime(0, start);
  env.gain.linearRampToValueAtTime(gain, start + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, start + d);
  osc.connect(env).connect(destination ?? ac.destination);
  osc.start(start);
  osc.stop(start + d + 0.05);
}

/**
 * Command. Plays a short burst of filtered noise (clicks, crunches).
 */
export function noise({t = 0, d = 0.08, gain = 0.15, freq = 2000, q = 1}) {
  const ac = audioContext(), start = ac.currentTime + t;
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * d), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ac.createBufferSource(), filter = ac.createBiquadFilter(), env = ac.createGain();
  source.buffer = buffer;
  filter.type = "bandpass"; filter.frequency.value = freq; filter.Q.value = q;
  env.gain.setValueAtTime(gain, start);
  env.gain.exponentialRampToValueAtTime(0.0001, start + d);
  source.connect(filter).connect(env).connect(ac.destination);
  source.start(start);
}

const N = {C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25,
  G5: 783.99, A5: 880, C6: 1046.5, E3: 164.81, G3: 196, C3: 130.81};

const SOUNDS = {
  ding: {
    default: [{f: N.E5, d: 0.5, type: "triangle", gain: 0.25}, {f: N.E5 * 2, d: 0.3, type: "sine", gain: 0.06}],
    pebble: [{f: 1200, d: 0.12, type: "square", gain: 0.08}, {f: 900, t: 0.06, d: 0.16, type: "square", gain: 0.06}],
  },
  error: {
    default: [{f: N.C4, d: 0.35, type: "square", gain: 0.08}, {f: N.E3 * 2.2, d: 0.35, type: "triangle", gain: 0.12}],
    pebble: [{f: 300, d: 0.08, type: "square", gain: 0.1}, {f: 300, t: 0.1, d: 0.08, type: "square", gain: 0.1}],
  },
  warning: {
    default: [{f: N.A4, d: 0.3, type: "triangle", gain: 0.2}, {f: N.E5, t: 0.08, d: 0.3, type: "triangle", gain: 0.15}],
  },
  notify: {
    default: [{f: N.G5, d: 0.15, type: "sine", gain: 0.15}, {f: N.C6, t: 0.1, d: 0.3, type: "sine", gain: 0.15}],
  },
  minimize: {
    default: [{f: N.G5, d: 0.08, type: "sine", gain: 0.08}, {f: N.C5, t: 0.05, d: 0.1, type: "sine", gain: 0.06}],
  },
  maximize: {
    default: [{f: N.C5, d: 0.08, type: "sine", gain: 0.06}, {f: N.G5, t: 0.05, d: 0.1, type: "sine", gain: 0.08}],
  },
  restore: {
    default: [{f: N.E5, d: 0.1, type: "sine", gain: 0.07}],
  },
  bin: {
    default: [{noise: true, d: 0.25, freq: 900, gain: 0.25, q: 0.7}, {noise: true, t: 0.12, d: 0.2, freq: 500, gain: 0.2, q: 0.7}],
  },
  click: {
    default: [{noise: true, d: 0.02, freq: 3000, gain: 0.08}],
  },
};

/** Command. Plays a named system sound in a skin's voice. Unknown names throw, so typos show at once. */
export function playSfx(name, skin) {
  const sound = SOUNDS[name];
  if (!sound) throw new Error(`No system sound named ${name}`);
  for (const note of sound[skin] ?? sound.default) note.noise ? noise(note) : tone(note);
}

export const SOUND_NAMES = Object.keys(SOUNDS);
