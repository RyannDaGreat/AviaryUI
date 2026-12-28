/**
 * Sounds of the movement gear, built from the voices of audio.js (`tone`, `noise`): a boing from Jump Boots, a puff and pop from the Jump Bottle,
 * the rocket's roar and its fading hiss, the umbrella snapping open, claws scratching a wall, skate blades on ice, a whoosh from Speed Boots and
 * a soft slap when Water Walking Boots touch the surface. The names are the `type` of the events body.js queues.
 */

/**
 * Command. Adds the movement gear sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function}} voices
 */
export function registerMovegearSfx(sfx, {tone, noise}) {
  // a spring let go: a fast rising wobble
  sfx("spring_jump", v => {
    tone(v, {f: 220, f1: 620, glide: 0.1, d: 0.16, g: 0.22, type: "triangle"});
    tone(v, {f: 660, f1: 330, glide: 0.18, d: 0.2, g: 0.12, type: "sine", at: 0.08, vib: [26, 40]});
  }, 0.08);
  // a puff of air under the feet and a small pop
  sfx("air_jump", v => {
    noise(v, {a: 0.01, d: 0.18, g: 0.3, filt: [["bandpass", 1400, 1.2, 3200]]});
    tone(v, {f: 500, f1: 900, glide: 0.07, d: 0.1, g: 0.16, type: "sine", at: 0.02});
  }, 0.12);
  // fire catching: a thump, then a roar that lasts as long as a burst
  sfx("rocket_start", v => {
    tone(v, {f: 90, f1: 55, glide: 0.2, d: 0.3, g: 0.3, type: "sine"});
    noise(v, {color: "brown", a: 0.06, len: 1.2, g: 0.45, r: 0.5, filt: [["lowpass", 900, 0.8, 2600]]});
    noise(v, {a: 0.1, len: 1.1, g: 0.14, r: 0.4, filt: [["bandpass", 3200, 0.9]]});
  }, 0.15);
  // the burst runs out: a hiss that falls away
  sfx("rocket_end", v => noise(v, {a: 0.01, d: 0.4, g: 0.2, filt: [["highpass", 2400, 0.7, 800]]}), 0.1);
  // cloth snapping tight: a crack, then a flutter
  sfx("umbrella_open", v => {
    noise(v, {a: 0.002, d: 0.06, g: 0.4, filt: [["bandpass", 2200, 1.4]]});
    noise(v, {a: 0.02, d: 0.2, g: 0.14, filt: [["bandpass", 700, 2]], at: 0.05});
    tone(v, {f: 300, f1: 180, glide: 0.1, d: 0.12, g: 0.1, type: "triangle", at: 0.04});
  }, 0.08);
  // steel points biting stone: two short scrapes and a tick
  sfx("claw_grip", v => {
    noise(v, {a: 0.002, d: 0.05, g: 0.3, filt: [["highpass", 3000, 0.9]]});
    noise(v, {a: 0.002, d: 0.06, g: 0.22, filt: [["highpass", 3600, 0.9]], at: 0.07});
    tone(v, {f: 1900, d: 0.03, g: 0.1, type: "square", at: 0.02});
  }, 0.06);
  // a blade carving ice: a long thin hiss
  sfx("skate_scrape", v => {
    noise(v, {a: 0.03, d: 0.26, g: 0.22, filt: [["bandpass", 5200, 3, 3800]]});
    tone(v, {f: 2400, f1: 2100, glide: 0.2, d: 0.2, g: 0.05, type: "sine"});
  }, 0.12);
  // a gust as the legs start to move fast
  sfx("speed_zip", v => noise(v, {a: 0.04, d: 0.28, g: 0.26, filt: [["bandpass", 500, 1.4, 3400]]}), 0.1);
  // a soft slap on the surface of the water
  sfx("water_land", v => {
    noise(v, {a: 0.005, d: 0.14, g: 0.28, filt: [["lowpass", 1800, 0.8]]});
    tone(v, {f: 420, f1: 240, glide: 0.1, d: 0.14, g: 0.12, type: "sine"});
  }, 0.18);
}
