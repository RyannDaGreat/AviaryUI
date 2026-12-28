/**
 * Sounds of the Moon's radiation (space/radiation.js): the suit's alarm before a solar flare, the crackle of the flare itself on the suit's radio,
 * and the soft double tone of the all clear. They come over the suit radio, not through air, so they are thin electronic tones.
 */

/** Cut-off (Hz) of the low-pass filter that takes the harsh top off the alarm's square waves. */
const ALARM_CUTOFF = 2600;
/** The alarm's beeps: pitch (Hz), seconds between beeps, and how many. The last beep is held longer. */
const ALARM_PITCH = 740, ALARM_GAP = 0.3, ALARM_BEEPS = 3;

/**
 * Command. Adds the radiation sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function}} voices
 */
export function registerRadiationSfx(sfx, {tone, noise, grains}) {
  // three short beeps and a long one: the warning
  sfx("radiation_alarm", v => {
    for (let i = 0; i < ALARM_BEEPS; i++) tone(v, {type: "square", f: ALARM_PITCH, at: i * ALARM_GAP, d: 0.16, g: 0.11, filt: ["lowpass", ALARM_CUTOFF, 1]});
    tone(v, {type: "square", f: ALARM_PITCH * 1.5, at: ALARM_BEEPS * ALARM_GAP, d: 0.5, g: 0.11, filt: ["lowpass", ALARM_CUTOFF, 1]});
  }, 0.05);
  // the flare arrives: a burst of radio static
  sfx("radiation_crackle", v => {
    noise(v, {color: "white", a: 0.01, d: 0.7, g: 0.22, filt: [["bandpass", 2400, 0.8, 3000]]});
    grains(v, {n: 24, span: 0.7, f: 1800, q: 2, gd: 0.02, g: 0.14});
  }, 0.05);
  // the all clear: two soft falling tones
  sfx("radiation_clear", v => {
    tone(v, {f: 660, d: 0.35, g: 0.12, filt: ["lowpass", 1800, 1]});
    tone(v, {f: 495, at: 0.2, d: 0.6, g: 0.12, filt: ["lowpass", 1800, 1]});
  }, 0.1);
}
