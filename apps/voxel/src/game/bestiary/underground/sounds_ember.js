/**
 * Sounds of the ember294 Underworld areas: the heart of the Rib Halls (deep/biomes/heartbeat.js), the Ember Spires' updrafts and forge (deep/biomes/updraft.js) and the cinder bat (cinderbat.js).
 */

/**
 * Command. Adds the sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, grains: Function}} voices
 */
export function registerEmberSfx(sfx, {tone, noise}) {
  // the heart: a deep thump, and a shorter one after it (a "lub" and a "dub"); both carry far under the ribs
  sfx("ug_heart_lub", v => { tone(v, {f: 78, f1: 34, glide: 0.35, a: 0.004, d: 0.55, g: 0.65, type: "sine"}); noise(v, {a: 0.004, d: 0.3, g: 0.22, filt: [["lowpass", 300, 0.8]]}); }, 0.5);
  sfx("ug_heart_dub", v => { tone(v, {f: 66, f1: 32, glide: 0.3, a: 0.004, d: 0.45, g: 0.45, type: "sine"}); noise(v, {a: 0.004, d: 0.25, g: 0.15, filt: [["lowpass", 260, 0.8]]}); }, 0.5);
  // an updraft of the spires: a long rushing whoosh of hot air, rising
  sfx("ug_updraft_rush", v => { noise(v, {a: 0.5, d: 1.8, g: 0.3, filt: [["bandpass", 700, 0.7, 500]]}); tone(v, {f: 90, f1: 200, glide: 1.6, a: 0.5, d: 1.4, g: 0.12, type: "sawtooth", filt: ["lowpass", 400, 1]}); }, 0.3, 0.2); // trim: a wind sound, kept under a gale on the ground (sound/windlevel.js; it measured 8 dB over the music)
  // the cinder bat: a high thin screech, and a flutter of leathery wings
  sfx("ug_cinderbat_screech", v => tone(v, {f: 3200, f1: 2100, glide: 0.18, a: 0.01, d: 0.22, g: 0.2, type: "sawtooth", vib: [30, 60], filt: ["highpass", 1800, 1]}), 0.2);
  sfx("ug_cinderbat_flutter", v => noise(v, {a: 0.01, d: 0.2, g: 0.12, filt: [["bandpass", 900, 1.2, 500]]}), 0.1);
}
