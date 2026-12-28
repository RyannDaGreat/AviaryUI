/*
  Startup and shutdown music for each system, synthesized (original melodies). A soft generated reverb makes the pads
  sound like the lush period startup themes without copying any of them.
*/
import {audioContext, tone} from "../os/sfx.js";

const REVERB_SECONDS = 2.4;  // tail of the generated room
let reverb = null;

/**
 * Near-pure function (random noise). An impulse response: decaying stereo noise, for a ConvolverNode.
 *
 * Args:
 *   ac (AudioContext), seconds (number): tail length, decay (number): larger fades faster
 */
function impulse(ac, seconds, decay) {
  const length = Math.ceil(ac.sampleRate * seconds), buffer = ac.createBuffer(2, length, ac.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay;
  }
  return buffer;
}

/** Command. The shared reverb bus (dry + wet), created on first use. */
function bus() {
  if (reverb) return reverb;
  const ac = audioContext(), input = ac.createGain(), wet = ac.createGain(), convolver = ac.createConvolver();
  convolver.buffer = impulse(ac, REVERB_SECONDS, 3);
  wet.gain.value = 0.45;
  input.connect(ac.destination);
  input.connect(convolver).connect(wet).connect(ac.destination);
  reverb = input;
  return reverb;
}

/** Pure function. Frequency of a MIDI note number. Examples: midi(69) // 440; midi(60) // 261.6255653005986 */
export function midi(note) {
  return 440 * 2 ** ((note - 69) / 12);
}

/**
 * Command. Plays a pad chord: each note doubled and detuned for warmth, slow attack, long release.
 */
function pad(notes, t, d, gain = 0.05, type = "triangle") {
  const destination = bus();
  for (const note of notes) {
    tone({f: midi(note), t, d, type, gain, attack: d * 0.35, detune: -6, destination});
    tone({f: midi(note), t, d, type: "sine", gain: gain * 0.8, attack: d * 0.3, detune: 6, destination});
  }
}

/** Command. Plays a bell-like melody note. */
function bell(note, t, d = 1.2, gain = 0.07) {
  const destination = bus();
  tone({f: midi(note), t, d, type: "sine", gain, destination});
  tone({f: midi(note) * 2.01, t, d: d * 0.5, type: "sine", gain: gain * 0.25, destination});
}

const CHIMES = {
  floe95: {
    startup() {  // a slow rising arpeggio over a warm Eb pad
      pad([51, 58, 63, 67], 0, 5.5, 0.04);
      [63, 70, 75, 79, 82].forEach((note, i) => bell(note, 0.35 + i * 0.42, 2.2, 0.06));
      bell(87, 2.6, 3, 0.05);
    },
    shutdown() { [79, 75, 70, 63].forEach((note, i) => bell(note, i * 0.35, 1.6, 0.06)); pad([51, 58, 63], 0, 2.8, 0.035); },
  },
  floe98: {
    startup() {  // brighter: a lifting sus chord that resolves
      pad([53, 60, 65, 67], 0, 2.4, 0.04);
      pad([53, 60, 64, 69], 2.0, 3.6, 0.04);
      [72, 77, 79, 84, 81].forEach((note, i) => bell(note, 0.25 + i * 0.38, 1.8, 0.055));
    },
    shutdown() { [84, 79, 77, 72, 65].forEach((note, i) => bell(note, i * 0.3, 1.5, 0.05)); pad([53, 60, 65], 0.2, 2.6, 0.03); },
  },
  pebble: {
    startup() {  // one big bright chord, struck at once
      const destination = bus();
      for (const note of [53, 60, 65, 69, 72]) {
        tone({f: midi(note), d: 2.6, type: "sawtooth", gain: 0.022, destination});
        tone({f: midi(note), d: 2.8, type: "triangle", gain: 0.05, detune: 4, destination});
      }
    },
    shutdown() { bell(72, 0, 0.6, 0.06); bell(65, 0.18, 1.2, 0.06); },
  },
  floexb: {
    startup() {  // four-note theme over a glassy pad
      pad([50, 57, 62, 66], 0, 4.2, 0.035, "sine");
      [[74, 0.2], [81, 0.7], [79, 1.15], [86, 1.6]].forEach(([note, t]) => bell(note, t, 2.4, 0.06));
    },
    shutdown() { [[86, 0], [79, 0.35], [81, 0.7], [74, 1.05]].forEach(([note, t]) => bell(note, t, 1.8, 0.055)); pad([50, 57, 62], 0, 2.4, 0.03, "sine"); },
  },
};

/** Command. Plays a system's startup or shutdown music unless sound is off. kind: "startup" | "shutdown". */
export function playChime(os, kind) {
  if (os.muted || !os.settings.sounds) return;
  chime(os.skin, kind);
}

/** Command. Plays a system's startup or shutdown music now, whatever the sound settings (previews). */
export function chime(skin, kind) {
  CHIMES[skin][kind]();
}
