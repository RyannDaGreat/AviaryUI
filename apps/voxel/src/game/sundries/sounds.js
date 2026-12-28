/**
 * Sounds of the sundries, made with the voices of audio.js (`tone`, `noise`, `modal`). Registered from audio.js `loadSfxLibrary` with one call.
 *   bell_ring       a struck bronze bell: a low hum, the strike tone and its minor-third partial, long ring
 *   anvil_mend      three hammer taps on an anvil, the last one ringing
 *   copper_scrape   a hatchet scraping green off copper
 *   copper_oil      a cloth wiping oil on metal
 *   skybeam_wake    a rising glassy chord when a Skybeam first finds its copper floor and open sky
 *   guide_page      a page turned in the Field Guide: a paper flick and a soft two-note chime (a new entry)
 *   night_market    the night market opens: a far wooden clapper and a low lantern hum
 */

/** Bell partials (ratios to the strike tone) of a church-style bell: hum, prime, minor third, fifth, octave, upper partials. */
const BELL_RATIOS = [0.5, 1, 1.183, 1.506, 2, 2.514, 2.662];
/** Strike tone of the bell (Hz) and how long it rings (s). */
const BELL_F = 392, BELL_RING = 3.2;
/** Anvil: tap times (s) and the ringing tap's decay (s). */
const ANVIL_TAPS = [0, 0.22, 0.44], ANVIL_RING = 0.9;

/**
 * Command. Adds the sundry sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function, modal: Function}} voices
 */
export function registerSundrySfx(sfx, {tone, noise, modal}) {
  sfx("bell_ring", v => {
    modal(v, {f: BELL_F, ratios: BELL_RATIOS, d: BELL_RING, g: 0.32});
    noise(v, {a: 0.001, d: 0.03, g: 0.25, filt: [["bandpass", 2400, 1.2]]});
    tone(v, {f: BELL_F / 2, a: 0.02, d: BELL_RING * 0.8, g: 0.08});
  }, 0.55);
  sfx("anvil_mend", v => {
    ANVIL_TAPS.forEach((at, i) => {
      const last = i === ANVIL_TAPS.length - 1;
      modal(v, {f: 1180, ratios: [1, 2.71, 4.3, 6.1], at, d: last ? ANVIL_RING : 0.18, g: last ? 0.34 : 0.22});
      noise(v, {at, a: 0.001, d: 0.02, g: 0.3, filt: [["highpass", 3000, 0.8]]});
    });
  }, 0.3);
  sfx("copper_scrape", v => {
    noise(v, {color: "white", a: 0.02, d: 0.32, g: 0.28, filt: [["bandpass", 3600, 1.4, 2200]]});
    modal(v, {f: 820, ratios: [1, 2.4], at: 0.05, d: 0.25, g: 0.1});
  }, 0.15);
  sfx("copper_oil", v => {
    noise(v, {color: "pink", a: 0.05, d: 0.35, g: 0.22, filt: [["lowpass", 1600, 0.6]]});
    noise(v, {color: "pink", at: 0.18, a: 0.04, d: 0.25, g: 0.16, filt: [["lowpass", 1300, 0.6]]});
  }, 0.1);
  sfx("skybeam_wake", v => {
    for (const [i, f] of [523.25, 659.25, 783.99, 1046.5].entries()) tone(v, {f, at: i * 0.12, a: 0.06, d: 1.4, g: 0.08});
    modal(v, {f: 2093, ratios: [1, 2.76], at: 0.5, d: 1.2, g: 0.08});
  }, 0.6);
  sfx("guide_page", v => {
    noise(v, {color: "white", a: 0.005, d: 0.09, g: 0.16, filt: [["bandpass", 5200, 0.9, 2600]]});
    tone(v, {f: 880, at: 0.08, a: 0.01, d: 0.35, g: 0.05});
    tone(v, {f: 1318.5, at: 0.18, a: 0.01, d: 0.5, g: 0.05});
  }, 0.3);
  sfx("night_market", v => {
    for (const at of [0, 0.16, 0.32]) modal(v, {f: 640, ratios: [1, 2.3, 3.9], at, d: 0.14, g: 0.12});
    tone(v, {f: 110, at: 0.3, a: 0.4, d: 1.6, g: 0.05});
  }, 0.6);
}
