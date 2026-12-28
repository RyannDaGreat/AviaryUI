/**
 * Sounds of the Tank Arena, built from the voices of audio.js (`tone`, `noise`, `modal`): a firing sound and a landing sound for every
 * weapon (weapons.js `sounds`), the crawlers' rolling and digging, the turn chime, the timer tick, hits on a tank, a tank destroyed, and
 * the win and loss tunes.
 */

/** Notes (Hz) of the win tune (rising major) and the loss tune (falling minor). */
const WIN_NOTES = [392, 494, 587, 784], LOSS_NOTES = [440, 415, 349, 294];

/**
 * Command. Adds the Tank Arena sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, modal: Function}} voices
 */
export function registerTankArenaSfx(sfx, {tone, noise, modal}) {
  /** A low boom: a falling thump under brown noise, `size` 0..1 sets its weight and length. */
  const boom = (v, size) => {
    tone(v, {f: 120 - 60 * size, f1: 32, glide: 0.25 + 0.6 * size, d: 0.4 + 1.2 * size, g: 0.55 + 0.35 * size, type: "sine"});
    noise(v, {color: "brown", a: 0.002, d: 0.5 + 1.6 * size, g: 0.6 + 0.3 * size, filt: [["lowpass", 900 - 400 * size, 0.7, 120]]});
    noise(v, {a: 0.001, d: 0.12 + 0.2 * size, g: 0.35, filt: [["bandpass", 1800, 0.9, 500]]});
  };
  /** A barrel shot: a crack and a short low thud, pitched by `f`. */
  const shot = (v, f) => { noise(v, {a: 0.001, d: 0.16, g: 0.6, filt: [["bandpass", f, 0.8, f / 3]]}); tone(v, {f: 160, f1: 55, glide: 0.18, d: 0.22, g: 0.5}); };

  // firing
  sfx("ta_shell_fire", v => shot(v, 1600), 0.15);
  sfx("ta_lancer_fire", v => { shot(v, 3200); tone(v, {f: 2400, f1: 1300, glide: 0.5, d: 0.6, g: 0.16, type: "triangle", at: 0.03}); }, 0.2);
  sfx("ta_orb_fire", v => { shot(v, 700); tone(v, {f: 70, f1: 40, glide: 0.4, d: 0.5, g: 0.5, type: "sine"}); }, 0.2);
  sfx("ta_volley_fire", v => { for (let i = 0; i < 5; i++) noise(v, {at: i * 0.05, a: 0.001, d: 0.07, g: 0.45, filt: [["bandpass", 2000 + i * 150, 1, 900]]}); tone(v, {f: 140, f1: 60, glide: 0.2, d: 0.25, g: 0.35}); }, 0.15);
  sfx("ta_cascade_fire", v => { shot(v, 1300); tone(v, {f: 300, f1: 700, glide: 0.4, d: 0.45, g: 0.14, type: "triangle"}); }, 0.2);
  sfx("ta_cascade_split", v => { [880, 1175, 1568].forEach((f, i) => tone(v, {f, at: i * 0.04, d: 0.18, g: 0.16, type: "square", filt: ["lowpass", 3000, 0.7]})); noise(v, {a: 0.001, d: 0.12, g: 0.3, filt: [["highpass", 2500, 0.7]]}); }, 0.25);
  sfx("ta_plow_fire", v => { shot(v, 900); noise(v, {color: "brown", at: 0.05, a: 0.02, d: 0.3, g: 0.3, filt: [["lowpass", 500, 0.8]]}); }, 0.15);
  sfx("ta_gopher_fire", v => { shot(v, 1100); tone(v, {f: 500, f1: 260, glide: 0.2, d: 0.25, g: 0.12, type: "square", filt: ["lowpass", 1500, 0.7]}); }, 0.15);
  sfx("ta_kestrel_fire", v => { shot(v, 1800); tone(v, {f: 600, f1: 1800, glide: 0.7, d: 0.8, g: 0.12, type: "triangle"}); }, 0.2);
  sfx("ta_magma_fire", v => { shot(v, 1000); noise(v, {a: 0.05, d: 0.6, g: 0.25, filt: [["bandpass", 700, 0.8, 300]]}); }, 0.2);
  sfx("ta_marker_fire", v => { shot(v, 2000); tone(v, {f: 1200, d: 0.25, g: 0.12, type: "square", filt: ["lowpass", 2500, 0.7], at: 0.05}); tone(v, {f: 1600, d: 0.25, g: 0.12, type: "square", filt: ["lowpass", 2500, 0.7], at: 0.2}); }, 0.2);
  sfx("ta_spark_fire", v => { shot(v, 2400); noise(v, {a: 0.001, d: 0.3, g: 0.25, filt: [["highpass", 4000, 0.7]]}); }, 0.2);
  sfx("ta_blink_fire", v => { shot(v, 1500); tone(v, {f: 300, f1: 1200, glide: 0.35, d: 0.4, g: 0.16, type: "sine", vib: [18, 40]}); }, 0.3);

  // landing
  sfx("ta_small_boom", v => boom(v, 0.15), 0.25);
  sfx("ta_mid_boom", v => boom(v, 0.4), 0.3);
  sfx("ta_orb_boom", v => { boom(v, 1); noise(v, {color: "brown", at: 0.3, a: 0.2, d: 2.2, g: 0.35, filt: [["lowpass", 300, 0.7]]}); }, 0.45);
  sfx("ta_lancer_hit", v => { noise(v, {a: 0.001, d: 0.15, g: 0.6, filt: [["bandpass", 2600, 1.2, 1200]]}); modal(v, {f: 1900, ratios: [1, 2.6, 4.1], d: 0.6, g: 0.2}); boom(v, 0.1); }, 0.25);
  sfx("ta_gopher_burst", v => { boom(v, 0.45); noise(v, {color: "brown", at: 0.05, a: 0.01, d: 0.8, g: 0.4, filt: [["lowpass", 600, 0.7]]}); }, 0.3);
  sfx("ta_sinkhole", v => { tone(v, {f: 300, f1: 40, glide: 0.9, d: 1, g: 0.35, type: "sawtooth", filt: ["lowpass", 700, 0.8]}); noise(v, {color: "brown", a: 0.1, d: 1.1, g: 0.45, filt: [["lowpass", 500, 0.7, 80]]}); tone(v, {f: 70, f1: 35, glide: 0.2, d: 0.4, g: 0.5, at: 0.9}); }, 0.3);
  sfx("ta_heap", v => { noise(v, {color: "brown", a: 0.04, d: 0.9, g: 0.5, filt: [["lowpass", 700, 0.7, 200]]}); for (let i = 0; i < 6; i++) noise(v, {at: 0.15 + i * 0.09, a: 0.002, d: 0.06, g: 0.2, filt: [["bandpass", 900 + i * 120, 1.2]]}); }, 0.2);
  sfx("ta_wall", v => { for (let i = 0; i < 4; i++) { tone(v, {f: 90 - i * 6, f1: 50, glide: 0.1, d: 0.18, g: 0.5, at: i * 0.11}); noise(v, {color: "brown", at: i * 0.11, a: 0.002, d: 0.12, g: 0.4, filt: [["lowpass", 1200, 0.8]]}); } }, 0.25);
  sfx("ta_magma_hiss", v => { boom(v, 0.3); noise(v, {at: 0.1, a: 0.08, d: 1.4, g: 0.35, filt: [["highpass", 2500, 0.6]]}); tone(v, {f: 90, d: 1.2, g: 0.12, type: "sawtooth", vib: [7, 6], filt: ["lowpass", 400, 0.8]}); }, 0.3);
  sfx("ta_spark_zap", v => { for (let i = 0; i < 5; i++) noise(v, {at: i * 0.05, a: 0.001, d: 0.05, g: 0.5, filt: [["highpass", 3000 + i * 400, 0.8]]}); tone(v, {f: 1400, f1: 200, glide: 0.25, d: 0.3, g: 0.2, type: "square", filt: ["lowpass", 5000, 0.7]}); }, 0.25);
  sfx("ta_blink", v => { tone(v, {f: 1500, f1: 250, glide: 0.3, d: 0.35, g: 0.2, type: "sine", vib: [25, 60]}); tone(v, {f: 250, f1: 1500, glide: 0.3, d: 0.35, g: 0.15, type: "triangle", at: 0.3}); }, 0.4);
  sfx("ta_stone_whistle", v => tone(v, {f: 1800, f1: 500, glide: 1, d: 1.05, g: 0.16, type: "sine"}), 0.3);
  sfx("ta_kestrel_lock", v => [1320, 1760].forEach((f, i) => tone(v, {f, at: i * 0.08, d: 0.07, g: 0.16, type: "square", filt: ["lowpass", 4000, 0.7]})), 0.1);

  // crawlers
  sfx("ta_plow_roll", v => noise(v, {color: "brown", a: 0.02, d: 0.32, g: 0.35, filt: [["lowpass", 380, 0.9, 260]]}), 0.05);
  sfx("ta_gopher_dig", v => { noise(v, {a: 0.005, d: 0.18, g: 0.28, filt: [["bandpass", 700, 1.4, 400]]}); noise(v, {color: "brown", a: 0.01, d: 0.25, g: 0.3, filt: [["lowpass", 300, 0.7]]}); }, 0.05);

  // ward
  sfx("ta_ward_up", v => { tone(v, {f: 330, f1: 990, glide: 0.4, d: 0.6, g: 0.18, type: "triangle"}); modal(v, {f: 1320, ratios: [1, 1.5, 2], d: 1, g: 0.1, at: 0.3}); }, 0.4);
  sfx("ta_ward_hit", v => { modal(v, {f: 880, ratios: [1, 2.3], d: 0.4, g: 0.25}); noise(v, {a: 0.001, d: 0.1, g: 0.2, filt: [["highpass", 3000, 0.7]]}); }, 0.3);

  // match
  sfx("ta_turn", v => [660, 990].forEach((f, i) => tone(v, {f, at: i * 0.09, d: 0.22, g: 0.14, type: "triangle"})), 0.25);
  sfx("ta_tick", v => tone(v, {f: 1500, d: 0.05, g: 0.12, type: "square", filt: ["lowpass", 3000, 0.7]}), 0);
  sfx("ta_tank_hit", v => { noise(v, {a: 0.001, d: 0.1, g: 0.5, filt: [["bandpass", 1400, 1.2]]}); modal(v, {f: 210, ratios: [1, 2.76, 5.4], d: 0.5, g: 0.35}); }, 0.15);
  sfx("ta_tank_destroyed", v => { boom(v, 0.8); [523, 392, 262].forEach((f, i) => tone(v, {f, at: 0.3 + i * 0.16, d: 0.3, g: 0.12, type: "square", filt: ["lowpass", 1800, 0.7]})); }, 0.4);
  sfx("ta_land", v => { tone(v, {f: 80, f1: 40, glide: 0.15, d: 0.3, g: 0.6}); noise(v, {color: "brown", a: 0.002, d: 0.25, g: 0.5, filt: [["lowpass", 800, 0.7]]}); }, 0.2);
  sfx("ta_win", v => WIN_NOTES.forEach((f, i) => tone(v, {f, at: i * 0.14, d: i === WIN_NOTES.length - 1 ? 0.8 : 0.2, g: 0.16, type: "square", filt: ["lowpass", 3000, 0.7]})), 0.3);
  sfx("ta_lose", v => LOSS_NOTES.forEach((f, i) => tone(v, {f, at: i * 0.22, d: i === LOSS_NOTES.length - 1 ? 0.9 : 0.3, g: 0.15, type: "triangle"})), 0.3);
}
