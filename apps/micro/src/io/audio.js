/**
 * Buzzer sound: one square-wave oscillator per buzzer part, tuned every frame from the simulator's measured frequency.
 * The AudioContext is created on the first user gesture (browsers refuse to start audio before one).
 */

const BUZZER_GAIN = 0.04;  // loud enough to hear, quiet enough not to hurt: a square wave is harsh
const RAMP_S = 0.01;  // gain ramp, avoids clicks

let context = null;
const voices = new Map();  // part id -> {oscillator, gain}
let muted = false;

/** Command. Creates or resumes the AudioContext; call it from a click or key handler. */
export function unlockAudio() {
  if (!context) context = new AudioContext();
  if (context.state === "suspended") context.resume();
}

/** Command. Mutes or unmutes all buzzers. */
export function setMuted(value) {
  muted = value;
  if (muted) for (const id of [...voices.keys()]) silence(id);
}

/** Command. Stops one voice. */
function silence(id) {
  const voice = voices.get(id);
  if (!voice) return;
  voice.gain.gain.setTargetAtTime(0, context.currentTime, RAMP_S);
}

/**
 * Command. Sets what every buzzer plays: `freqs` maps part id to frequency in Hz (0 = silent). Parts missing from the map go silent.
 *
 * @param {Record<string, number>} freqs
 */
export function playBuzzers(freqs) {
  if (!context || context.state !== "running") return;
  for (const id of voices.keys()) if (!(id in freqs)) silence(id);
  for (const [id, hz] of Object.entries(freqs)) {
    const audible = !muted && hz > 0 && hz < context.sampleRate / 2;  // 0 is silence; an OscillatorNode clamps its frequency to Nyquist (half the sample rate), so higher would play the wrong pitch
    if (!audible) { silence(id); continue; }
    if (!voices.has(id)) {
      const oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.type = "square";
      gain.gain.value = 0;
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      voices.set(id, {oscillator, gain});
    }
    const voice = voices.get(id);
    voice.oscillator.frequency.setTargetAtTime(hz, context.currentTime, RAMP_S);
    voice.gain.gain.setTargetAtTime(BUZZER_GAIN, context.currentTime, RAMP_S);
  }
}

/** Command. Silences everything (sim stopped). */
export function stopAudio() {
  for (const id of [...voices.keys()]) silence(id);
}
