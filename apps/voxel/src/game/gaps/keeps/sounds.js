/**
 * Sounds of the keeps, built from the voices of audio.js (`tone`, `noise`): a barrel's hollow knock, a mailbox flap, a tin lid and a thump in the
 * trash can, a disc going into a jukebox and coming out, armor on a stand, coins in a piggy bank, a shadow's tick, a backpack's buckle.
 */

/**
 * Command. Adds the keep sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function}} voices
 */
export function registerKeepsSfx(sfx, {tone, noise}) {
  // a hollow wooden knock, then a creak of the lid
  sfx("barrel_open", v => {
    tone(v, {f: 150, f1: 95, glide: 0.08, d: 0.18, g: 0.34, type: "sine"});
    noise(v, {a: 0.01, d: 0.12, g: 0.12, filt: [["bandpass", 500, 1.4]], at: 0.04});
    tone(v, {f: 330, f1: 420, glide: 0.12, d: 0.14, g: 0.05, type: "sawtooth", at: 0.1});
  }, 0.1);
  // a thin metal flap and a click
  sfx("mailbox_open", v => {
    noise(v, {a: 0.005, d: 0.08, g: 0.2, filt: [["highpass", 2500, 0.8]]});
    tone(v, {f: 1250, f1: 900, glide: 0.05, d: 0.09, g: 0.14, type: "square", at: 0.02});
    tone(v, {f: 2100, d: 0.03, g: 0.1, type: "square", at: 0.11});
  }, 0.1);
  // something dropped into a tin can: a rattle and a thud
  sfx("trash_drop", v => {
    tone(v, {f: 220, f1: 120, glide: 0.07, d: 0.16, g: 0.3, type: "triangle"});
    noise(v, {a: 0.003, d: 0.14, g: 0.26, filt: [["bandpass", 3200, 1.2]], at: 0.01});
    noise(v, {a: 0.02, d: 0.1, g: 0.14, filt: [["bandpass", 2000, 2]], at: 0.12});
  }, 0.1);
  // rummaging in the can: a soft scrape
  sfx("trash_take", v => {
    noise(v, {a: 0.03, d: 0.2, g: 0.22, filt: [["bandpass", 1500, 1.2]]});
    tone(v, {f: 700, f1: 500, glide: 0.1, d: 0.08, g: 0.08, type: "triangle", at: 0.12});
  }, 0.05);
  // a disc slides in with a click, then the motor spins up
  sfx("jukebox_insert", v => {
    noise(v, {a: 0.01, d: 0.1, g: 0.18, filt: [["bandpass", 1800, 1.5]]});
    tone(v, {f: 1500, d: 0.03, g: 0.14, type: "square", at: 0.1});
    tone(v, {f: 90, f1: 180, glide: 0.4, d: 0.5, g: 0.1, type: "sawtooth", a: 0.1, at: 0.12});
  }, 0.15);
  // the disc pops back up and the motor winds down
  sfx("jukebox_eject", v => {
    tone(v, {f: 180, f1: 70, glide: 0.35, d: 0.4, g: 0.1, type: "sawtooth"});
    tone(v, {f: 1100, d: 0.03, g: 0.14, type: "square", at: 0.3});
    noise(v, {a: 0.01, d: 0.12, g: 0.14, filt: [["bandpass", 2200, 1.5]], at: 0.3});
  }, 0.15);
  // armor on a wooden stand: a clank and a short ring
  sfx("armor_hang", v => {
    noise(v, {a: 0.004, d: 0.1, g: 0.22, filt: [["bandpass", 2600, 1.8]]});
    tone(v, {f: 1900, f1: 1700, glide: 0.1, d: 0.22, g: 0.1, type: "triangle", at: 0.01});
    tone(v, {f: 140, d: 0.1, g: 0.18, type: "sine", at: 0.02});
  }, 0.15);
  // coins into a clay bank: two bright chinks and a hollow rattle
  sfx("coin_drop", v => {
    tone(v, {f: 2600, d: 0.12, g: 0.14, type: "sine"});
    tone(v, {f: 3300, d: 0.1, g: 0.1, type: "sine", at: 0.07});
    tone(v, {f: 300, f1: 220, glide: 0.1, d: 0.14, g: 0.1, type: "triangle", at: 0.12});
  }, 0.12);
  // coins coming out: a run of chinks
  sfx("coin_take", v => {
    for (const [f, at] of [[2900, 0], [2400, 0.06], [3200, 0.11], [2600, 0.17]]) tone(v, {f, d: 0.09, g: 0.1, type: "sine", at});
  }, 0.1);
  // a soft tick for reading the shadow
  sfx("sundial_read", v => {
    tone(v, {f: 1400, d: 0.04, g: 0.1, type: "sine"});
    tone(v, {f: 1050, d: 0.1, g: 0.06, type: "sine", at: 0.05});
  }, 0.2);
  // a buckle and a rustle of leather
  sfx("backpack_open", v => {
    noise(v, {a: 0.02, d: 0.16, g: 0.16, filt: [["bandpass", 1200, 0.9]]});
    tone(v, {f: 1700, d: 0.03, g: 0.12, type: "square", at: 0.14});
    tone(v, {f: 1300, d: 0.03, g: 0.08, type: "square", at: 0.18});
  }, 0.08);
}
