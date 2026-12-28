/**
 * Sounds of the arsenal, built from the same voices as audio.js (`tone`, `noise`, `grains`, `modal`): the bow's string and crank, a bolt
 * going into a wall, the seeker's launch and its chirp, the mortar's thump, skips and bomblets, the beam's buzz, the lance charging and
 * firing, the gauntlet lifting, throwing and shoving, and the grenade's toss and bounce.
 */

/**
 * Command. Adds the arsenal sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function, modal: Function}} voices
 */
export function registerArsenalSfx(sfx, {tone, noise, grains, modal}) {
  // the bow: a heavy string snaps forward and the limbs ring a little
  sfx("ars_bow", v => {
    noise(v, {a: 0.001, d: 0.05, g: 0.5, filt: [["bandpass", 900, 1.2]]});
    tone(v, {f: 210, f1: 70, glide: 0.12, d: 0.18, g: 0.45, type: "triangle"});
    modal(v, {f: 340, ratios: [1, 2.3, 3.9], d: 0.35, g: 0.12, at: 0.01});
  }, 0.15);
  sfx("ars_crank", v => grains(v, {n: 7, span: 0.7, f: 2600, q: 2, gd: 0.015, g: 0.22, decel: true}), 0.1);
  // a bolt driving into wood or stone, carrying a creature with it
  sfx("ars_pin", v => {
    tone(v, {f: 150, f1: 55, glide: 0.08, d: 0.16, g: 0.6});
    noise(v, {color: "brown", a: 0.001, d: 0.12, g: 0.45, filt: [["lowpass", 700, 0.8]]});
    modal(v, {f: 420, ratios: [1, 2.7], d: 0.15, g: 0.15});
  }, 0.12);
  // the seeker: a hiss that climbs, and a short chirp while it turns
  sfx("ars_seeker", v => {
    noise(v, {a: 0.02, d: 0.7, g: 0.4, filt: [["bandpass", 600, 0.9, 2400]]});
    tone(v, {f: 180, f1: 420, glide: 0.5, d: 0.5, g: 0.25, type: "sawtooth", filt: ["lowpass", 900, 0.7]});
  }, 0.25);
  sfx("ars_chirp", v => tone(v, {f: 1900, f1: 2300, glide: 0.04, d: 0.05, g: 0.12, type: "square", filt: ["lowpass", 3000, 0.7]}), 0.05);
  // the mortar: a deep hollow thump, then the shell clanks on each skip, then small pops
  sfx("ars_mortar", v => {
    tone(v, {f: 95, f1: 38, glide: 0.22, d: 0.35, g: 0.7});
    noise(v, {color: "brown", a: 0.003, d: 0.3, g: 0.5, filt: [["lowpass", 420, 0.7]]});
    modal(v, {f: 260, ratios: [1, 1.6], d: 0.4, g: 0.08, at: 0.02});
  }, 0.3);
  sfx("ars_skip", v => { modal(v, {f: 820, ratios: [1, 2.76, 5.4], d: 0.16, g: 0.25}); noise(v, {a: 0.001, d: 0.04, g: 0.2, filt: [["highpass", 2500, 0.7]]}); }, 0.12);
  sfx("ars_bomblet", v => { noise(v, {a: 0.001, d: 0.16, g: 0.55, filt: [["lowpass", 1500, 0.7, 300]]}); tone(v, {f: 220, f1: 70, glide: 0.1, d: 0.14, g: 0.4}); }, 0.25);
  // the beam: a bright electric buzz, replayed while the trigger is held
  sfx("ars_beam", v => {
    tone(v, {f: 120, d: 0.16, g: 0.16, type: "sawtooth", filt: ["bandpass", 1400, 2]});
    tone(v, {f: 1760, d: 0.14, g: 0.05, vib: [33, 30]});
    noise(v, {a: 0.005, d: 0.14, g: 0.08, filt: [["highpass", 5000, 0.7]]});
  }, 0.05);
  // the lance: a whine that rises while charging, a crack and a falling zap when it fires
  sfx("ars_charge", v => tone(v, {f: 260, f1: 1300, glide: 1.1, d: 1.15, g: 0.14, type: "triangle", vib: [9, 12]}), 0.05);
  sfx("ars_lance", v => {
    noise(v, {a: 0.001, d: 0.08, g: 0.45, filt: [["highpass", 2800, 0.7]]});
    tone(v, {f: 1500, f1: 160, glide: 0.2, d: 0.22, g: 0.35, type: "sawtooth", filt: ["lowpass", 4000, 0.7]});
    modal(v, {f: 1200, ratios: [1, 1.5, 2.25], d: 0.3, g: 0.08, at: 0.01});
  }, 0.2);
  // the gauntlet: a low hum takes hold, a whoosh throws, a thud shoves
  sfx("ars_grab", v => { tone(v, {f: 90, f1: 150, glide: 0.25, d: 0.35, g: 0.3, vib: [6, 4]}); noise(v, {a: 0.05, d: 0.3, g: 0.1, filt: [["bandpass", 400, 1.5]]}); }, 0.1);
  sfx("ars_heave", v => { noise(v, {a: 0.01, d: 0.35, g: 0.45, filt: [["bandpass", 500, 0.8, 1800]]}); tone(v, {f: 140, f1: 520, glide: 0.2, d: 0.25, g: 0.25}); }, 0.15);
  sfx("ars_shove", v => { tone(v, {f: 80, f1: 45, glide: 0.1, d: 0.2, g: 0.6}); noise(v, {color: "brown", a: 0.002, d: 0.2, g: 0.5, filt: [["lowpass", 500, 0.7]]}); }, 0.15);
  // the grenade: a soft toss, a tin knock on each bounce
  sfx("ars_toss", v => noise(v, {a: 0.02, d: 0.2, g: 0.25, filt: [["bandpass", 900, 0.8, 500]]}), 0.05);
  sfx("ars_tink", v => modal(v, {f: 1450, ratios: [1, 2.4, 4.1], d: 0.12, g: 0.2}), 0.1);
}
