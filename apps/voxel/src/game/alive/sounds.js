/**
 * Sounds of the living world, made with the voices of audio.js (`tone`, `noise`, `modal`). Registered from audio.js `loadSfxLibrary`.
 *   town_bell     a big bronze bell in a town tower, one stroke: low hum, strike, long ring; carries TOWN_BELL_RANGE blocks
 *   caravan_bell  the small brass bell on a caravan's horse, shaken twice; carries CARAVAN_BELL_RANGE blocks
 * Both are ranged (audio.js `range`): heard far, dulled and late by the distance (alive/farsounds.js).
 */
import {TOWN_BELL_RANGE, CARAVAN_BELL_RANGE} from "./farsounds.js";

/** Partials of a tower bell (ratios to the strike tone): hum, prime, minor third, fifth, octave, upper partials. */
const TOWER_RATIOS = [0.5, 1, 1.2, 1.5, 2, 2.5, 2.67];
/** Strike tone of the tower bell (Hz; lower than a hand bell's) and how long it rings (s). */
const TOWER_F = 220, TOWER_RING = 5.5;
/** The caravan bell: its tone (Hz), partials, the two shakes (s after the start) and how long each rings (s). */
const VAN_F = 1320, VAN_RATIOS = [1, 2.32, 4.1, 5.6], VAN_SHAKES = [0, 0.16], VAN_RING = 0.7;

/**
 * Command. Adds the living-world sounds to the sound table.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet, trim, extra)`
 * @param {{tone: Function, noise: Function, modal: Function}} voices
 */
export function registerAliveSfx(sfx, {tone, noise, modal}) {
  sfx("town_bell", v => {
    modal(v, {f: TOWER_F, ratios: TOWER_RATIOS, d: TOWER_RING, g: 0.36});
    noise(v, {a: 0.001, d: 0.04, g: 0.2, filt: [["bandpass", 1800, 1.2]]}); // the clapper
    tone(v, {f: TOWER_F / 2, a: 0.03, d: TOWER_RING * 0.9, g: 0.1});
  }, 0.6, 1, {range: TOWN_BELL_RANGE});
  sfx("caravan_bell", v => {
    for (const at of VAN_SHAKES) modal(v, {f: VAN_F, ratios: VAN_RATIOS, at, d: VAN_RING, g: 0.2});
  }, 0.3, 1, {range: CARAVAN_BELL_RANGE});
}
