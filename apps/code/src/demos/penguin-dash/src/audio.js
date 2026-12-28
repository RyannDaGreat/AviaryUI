// A tiny WebAudio synth for the sound effects. No sound files: every effect is a few oscillators and a burst of noise.

const MASTER_VOLUME = 0.35;
const NOISE_SECONDS = 1;          // length of the shared white-noise buffer; effects play slices of it
const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // semitone steps; fish chimes climb this scale with the combo

let audio = null;
let master = null;
let noiseBuffer = null;
let muted = false;

/**
 * Command. Creates the AudioContext on the first key press or tap (browsers only allow sound after a user gesture).
 */
export function unlockAudio() {
  if (!audio) {
    audio = new AudioContext();
    master = audio.createGain();
    master.gain.value = muted ? 0 : MASTER_VOLUME;
    master.connect(audio.destination);
    noiseBuffer = audio.createBuffer(1, audio.sampleRate * NOISE_SECONDS, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (audio.state === "suspended") audio.resume();
}

/**
 * Command. Flips sound on or off.
 *
 * @returns {boolean} true when sound is now muted
 */
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : MASTER_VOLUME;
  return muted;
}

/**
 * Command. Plays one oscillator that glides from one pitch to another and fades out.
 */
function tone({type = "sine", from, to = from, duration, volume = 0.5, delay = 0}) {
  const t = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + duration);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + duration);
}

/**
 * Command. Plays a slice of white noise through a sweeping low-pass filter (thumps, whooshes, crashes).
 */
function noise({duration, volume = 0.5, from = 4000, to = 200, delay = 0}) {
  const t = audio.currentTime + delay;
  const src = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  src.buffer = noiseBuffer;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + duration);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  src.connect(filter).connect(gain).connect(master);
  src.start(t, Math.random() * (NOISE_SECONDS - duration));
  src.stop(t + duration);
}

/**
 * Pure function. Frequency in Hz of the note `steps` semitones above A4 (440 Hz).
 *
 * @example noteHz(0)  // 440
 * @example noteHz(12) // 880
 */
function noteHz(steps) {
  return 440 * 2 ** (steps / 12);
}

/** Sound effects. Each is a Command that does nothing until audio is unlocked by the first key press or tap. */
export const sfx = {
  jump: () => audio && tone({type: "square", from: 300, to: 720, duration: 0.12, volume: 0.12}),
  land: () => audio && noise({duration: 0.09, volume: 0.25, from: 1200, to: 150}),
  slide: () => audio && noise({duration: 0.18, volume: 0.12, from: 6000, to: 1500}),
  fish(combo) {
    if (!audio) return;
    const step = PENTATONIC[combo % PENTATONIC.length] + 12 * Math.floor(combo / PENTATONIC.length);
    tone({type: "triangle", from: noteHz(step), duration: 0.12, volume: 0.3});
    tone({type: "sine", from: noteHz(step + 7), duration: 0.18, volume: 0.2, delay: 0.05});
  },
  crash() {
    if (!audio) return;
    noise({duration: 0.5, volume: 0.6, from: 3000, to: 80});
    tone({type: "sawtooth", from: 220, to: 40, duration: 0.45, volume: 0.25});
  },
  start() {
    if (!audio) return;
    [0, 4, 7, 12].forEach((s, i) => tone({type: "triangle", from: noteHz(s), duration: 0.16, volume: 0.25, delay: i * 0.07}));
  },
  pause: () => audio && tone({type: "sine", from: 660, to: 440, duration: 0.1, volume: 0.2}),
};
