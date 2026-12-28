/**
 * The elevator's own sounds (nothing here is borrowed from the interface or the doors of the world): a car button press, a refusal buzz, the motor starting and stopping,
 * the doors, and the arrival chime. A real lift chimes two notes going up (low then high) and two going down (high then low), and one note at a stop where it was already waiting.
 * Run from audio.js through sfx/index.js: `registerElevatorSfx(group("elevator"), P)`.
 */

/** The two notes of the arrival chime (E5 and A5, Hz), the single note, and how far apart the two notes of a chime are (seconds). */
const NOTE_LOW = 659.25, NOTE_HIGH = 880, NOTE_GAP = 0.3;

/**
 * Command. Adds the elevator effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, grains, modal, pluck, blips
 */
export function registerElevatorSfx(sfx, {tone, noise, grains, modal}) {
  /** Command. A soft electronic chime note: a sine with a faint octave above it. */
  const chime = (v, f, at) => { tone(v, {f, at, d: 1.1, g: 0.28}); tone(v, {f: f * 2, at, d: 0.5, g: 0.05}); modal(v, {f: f * 3.01, at, ratios: [1], d: 0.2, g: 0.04}); };
  /** Command. A dull clunk of metal on metal. */
  const clunk = (v, at, f = 170) => { modal(v, {f, at, ratios: [1, 2.756, 5.404], d: 0.22, g: 0.35}); tone(v, {f: 90, f1: 45, glide: 0.08, at, d: 0.12, g: 0.4}); };

  sfx("elevator_ding_up", v => { chime(v, NOTE_LOW, 0); chime(v, NOTE_HIGH, NOTE_GAP); }, 0.45);
  sfx("elevator_ding_down", v => { chime(v, NOTE_HIGH, 0); chime(v, NOTE_LOW, NOTE_GAP); }, 0.45);
  sfx("elevator_ding", v => { chime(v, NOTE_HIGH, 0); }, 0.4);
  sfx("elevator_button", v => { // a firm plastic click and a short high beep
    noise(v, {a: 0.001, d: 0.012, g: 0.16, filt: [["bandpass", 3200, 1.2]]});
    tone(v, {f: 1760, d: 0.07, g: 0.12});
    tone(v, {type: "triangle", f: 220, f1: 140, glide: 0.02, d: 0.04, g: 0.12});
  }, 0.1);
  sfx("elevator_buzz", v => { // a refusal: a low rough buzz
    tone(v, {type: "sawtooth", f: 138, len: 0.3, a: 0.01, r: 0.08, g: 0.1, filt: ["lowpass", 700, 1]});
    tone(v, {type: "square", f: 69, len: 0.3, a: 0.01, r: 0.08, g: 0.06, filt: ["lowpass", 300, 1]});
  }, 0.1);
  sfx("elevator_start", v => { // a relay, then the motor winding up under a low rumble
    clunk(v, 0, 240);
    tone(v, {type: "sawtooth", f: 46, f1: 118, glide: 1.0, at: 0.1, len: 1.3, a: 0.4, r: 0.5, g: 0.07, filt: ["lowpass", 420, 1]});
    noise(v, {color: "brown", at: 0.1, len: 1.3, a: 0.4, r: 0.5, g: 0.22, filt: [["lowpass", 260, 0.7]]});
    grains(v, {n: 12, span: 1.1, at: 0.15, f: 1500, q: 3, gd: 0.01, g: 0.05});
  }, 0.3);
  sfx("elevator_stop", v => { // the motor winding down, a brake clunk, the car settling
    tone(v, {type: "sawtooth", f: 118, f1: 40, glide: 0.7, len: 0.8, a: 0.05, r: 0.3, g: 0.07, filt: ["lowpass", 420, 1]});
    noise(v, {color: "brown", len: 0.8, a: 0.05, r: 0.4, g: 0.18, filt: [["lowpass", 240, 0.7]]});
    clunk(v, 0.7, 150);
    noise(v, {color: "pink", at: 0.72, a: 0.01, d: 0.2, g: 0.06, filt: [["lowpass", 900, 0.7]]});
  }, 0.3);
  sfx("elevator_door_open", v => { // a motor whirr, leaves on a track, rubber edges meeting the stops
    const len = v.r(0.5, 0.62);
    noise(v, {len, a: len * 0.3, r: len * 0.4, g: 0.1, filt: [["bandpass", 2600, 0.8, 1500]]});
    tone(v, {type: "sawtooth", f: 110, f1: 170, glide: len * 0.6, len, a: len * 0.3, r: len * 0.3, g: 0.035, filt: ["lowpass", 520, 1]});
    grains(v, {n: 14, span: len, f: 3400, q: 4, gd: 0.008, g: 0.05});
    noise(v, {color: "brown", at: len, a: 0.003, d: 0.1, g: 0.3, filt: [["lowpass", 500, 0.7]]});
  }, 0.2);
  sfx("elevator_door_close", v => { // the same track, a firmer meeting of the two leaves at the end
    const len = v.r(0.5, 0.62);
    noise(v, {len, a: len * 0.3, r: len * 0.4, g: 0.1, filt: [["bandpass", 2400, 0.8, 1500]]});
    tone(v, {type: "sawtooth", f: 170, f1: 105, glide: len * 0.6, len, a: len * 0.3, r: len * 0.3, g: 0.035, filt: ["lowpass", 520, 1]});
    grains(v, {n: 14, span: len, f: 3000, q: 4, gd: 0.008, g: 0.05});
    clunk(v, len, 210);
    noise(v, {at: len, a: 0.001, d: 0.025, g: 0.2, filt: [["bandpass", 2000, 1]]});
  }, 0.2);
}
