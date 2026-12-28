/**
 * Rail sounds: the clack of wheels over a rail joint, the chain of a lift hill, a screech on a tight curve, a booster, a bumper, a
 * derailment, a switch thrown, a cart boarded. One-shot effects played by rails/runtime.js; `volume` follows the cart speed.
 */

/**
 * Command. Adds the rail effects.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim)`
 * @param {object} P - voices: tone, noise, grains, modal
 */
export function registerRailSfx(sfx, {tone, noise, grains, modal}) {
  sfx("rail_clack", v => {
    modal(v, {f: v.r(480, 620), ratios: [1, 2.4, 4.7], d: 0.07, g: 0.2});
    noise(v, {a: 0.001, d: 0.012, g: 0.14, filt: [["bandpass", 2600, 1.2]]});
  }, 0.1);
  sfx("rail_chain", v => {
    for (let i = 0; i < 3; i++) {
      modal(v, {at: i * 0.06, f: v.r(260, 340), ratios: [1, 2.9, 5.1], d: 0.05, g: 0.2});
      noise(v, {at: i * 0.06, a: 0.001, d: 0.015, g: 0.12, filt: [["bandpass", 1800, 1]]});
    }
  }, 0.15);
  sfx("rail_screech", v => {
    tone(v, {type: "sawtooth", f: v.r(1500, 1800), f1: 1300, glide: 0.4, len: 0.5, a: 0.04, r: 0.15, g: 0.08, filt: ["bandpass", 1700, 4]});
    noise(v, {len: 0.5, a: 0.05, r: 0.15, g: 0.1, filt: [["highpass", 3500, 0.7]]});
  }, 0.1);
  sfx("rail_bump", v => {
    tone(v, {f: 120, f1: 55, glide: 0.12, d: 0.2, g: 0.5});
    modal(v, {f: 330, ratios: [1, 2.76, 5.4], d: 0.4, g: 0.25});
    noise(v, {a: 0.001, d: 0.03, g: 0.3, filt: [["lowpass", 1500, 0.7]]});
  }, 0.2);
  sfx("rail_boost", v => {
    tone(v, {type: "sawtooth", f: 180, f1: 760, glide: 0.35, len: 0.45, a: 0.02, r: 0.1, g: 0.1, filt: ["lowpass", 2200, 1]});
    noise(v, {color: "pink", len: 0.4, a: 0.05, r: 0.2, g: 0.12, filt: [["bandpass", 1200, 0.8, 800]]});
  }, 0.15);
  sfx("rail_derail", v => {
    tone(v, {f: 90, f1: 40, glide: 0.5, d: 0.6, g: 0.5});
    noise(v, {color: "brown", a: 0.004, d: 0.5, g: 0.4, filt: [["lowpass", 1100, 0.7, 150]]});
    grains(v, {n: 10, span: 0.5, f: 2600, q: 1.5, gd: 0.03, g: 0.18});
  }, 0.25);
  sfx("rail_switch", v => {
    modal(v, {f: 210, ratios: [1, 2.3, 4.2], d: 0.2, g: 0.3});
    noise(v, {a: 0.001, d: 0.02, g: 0.2, filt: [["bandpass", 1500, 1]]});
  }, 0.1);
  sfx("rail_clunk", v => { // two carts meet: iron tubs knocking, a coupler rattle
    tone(v, {f: 140, f1: 70, glide: 0.1, d: 0.16, g: 0.45});
    modal(v, {f: v.r(240, 300), ratios: [1, 2.4, 4.1, 6.3], d: 0.3, g: 0.3});
    noise(v, {a: 0.001, d: 0.025, g: 0.3, filt: [["bandpass", 2200, 1]]});
    grains(v, {n: 4, span: 0.12, f: 3200, q: 2, gd: 0.02, g: 0.1});
  }, 0.2);
  sfx("cart_board", v => {
    tone(v, {f: 150, f1: 90, glide: 0.08, d: 0.12, g: 0.4});
    modal(v, {f: 700, ratios: [1, 2.5], d: 0.12, g: 0.15});
  }, 0.1);
  // coaster ride one-shots (rails/ridesound.js; the continuous ride sound is built there)
  sfx("ride_station_chime", v => { // a car comes to rest in the station: two soft bell notes
    modal(v, {f: 784, ratios: [1, 2.76, 5.4], d: 0.7, g: 0.18});
    modal(v, {at: 0.22, f: 622, ratios: [1, 2.76, 5.4], d: 0.9, g: 0.16});
  }, 0.3);
  sfx("ride_clunk", v => { // the lap bar and the drive tyres let go: the car leaves the station
    tone(v, {f: 110, f1: 60, glide: 0.1, d: 0.18, g: 0.45});
    noise(v, {a: 0.001, d: 0.04, g: 0.25, filt: [["lowpass", 900, 0.8]]});
    modal(v, {f: 260, ratios: [1, 2.3, 4.1], d: 0.25, g: 0.15});
  }, 0.15);
  sfx("ride_brake_thump", v => { // the brake fins close on the car: a thump and a long hiss
    tone(v, {f: 90, f1: 45, glide: 0.15, d: 0.25, g: 0.5});
    noise(v, {a: 0.01, d: 0.6, g: 0.18, filt: [["highpass", 3800, 0.7]]});
  }, 0.2);
}
