// Instant sound effects: each generator makes a whole SFX of a familiar kind (laser, coin, jump…), varied a little by
// the random source, so a click gives a usable sound and the next click a fresh take on it.
import {SFX_STEPS, SFX_PITCHES, SFX_VOLUMES} from "../../machine/spec.js";

const MAX_VOLUME = SFX_VOLUMES - 1;
const W = {square: 0, pulse: 1, thin: 2, triangle: 3, saw: 4, sine: 5, noise: 6, bell: 7};  // spec WAVES order
const FX = {none: 0, slide: 1, vibrato: 2, drop: 3, swell: 4, fade: 5, trill: 6, echo: 7};  // spec SFX_EFFECTS order

/**
 * Pure function. A whole SFX from its audible steps (the rest of the 32 steps are silent).
 *
 * @param {number} speed - ticks per step
 * @param {{pitch:number, wave:number, vol:number, fx?:number}[]} notes
 * @returns {{speed:number, loopStart:number, loopEnd:number, steps:object[]}}
 *
 * @example sfxOf(4, [{pitch: 70, wave: 0, vol: 9}]).steps[0] // {pitch: 63, wave: 0, vol: 7, fx: 0}
 * @example sfxOf(4, []).steps.length // 32
 */
export function sfxOf(speed, notes) {
  const clamp = (value, top) => Math.max(0, Math.min(top, Math.round(value)));  // the step fields' ranges (spec)
  const steps = Array.from({length: SFX_STEPS}, (_, i) => {
    const note = notes[i];
    return note ? {pitch: clamp(note.pitch, SFX_PITCHES - 1), wave: note.wave, vol: clamp(note.vol, MAX_VOLUME), fx: note.fx ?? FX.none} : {pitch: 24, wave: 0, vol: 0, fx: 0};
  });
  return {speed, loopStart: 0, loopEnd: 0, steps};
}

/**
 * Pure function. A whole number in [low, high] from a random value in [0, 1).
 *
 * @param {number} r
 * @param {number} low
 * @param {number} high
 * @returns {number}
 *
 * @example between(0.5, 2, 4) // 3
 */
export const between = (r, low, high) => low + Math.floor(r * (high - low + 1));

/**
 * Pure function. One of the given values, picked by a random value in [0, 1).
 *
 * @param {number} r
 * @param {any[]} values
 * @returns {any}
 *
 * @example pick(0.9, ["a", "b"]) // "b"
 */
export const pick = (r, values) => values[Math.floor(r * values.length)];

/**
 * Pure function. A falling zap: a fast slide down from a high pitch.
 *
 * @param {() => number} rng - random source in [0, 1); pure for a pure (seeded) source
 * @returns {object} SFX
 *
 * @example laser(() => 0.5).steps[0].pitch > laser(() => 0.5).steps[5].pitch // true
 */
export function laser(rng) {
  const speed = between(rng(), 2, 3), length = between(rng(), 8, 12), start = between(rng(), 44, 58), fall = 2 + rng() * 2.5, wave = pick(rng(), [W.saw, W.square, W.pulse]);
  return sfxOf(speed, Array.from({length}, (_, i) => ({pitch: start - i * fall, wave, vol: MAX_VOLUME - i * (MAX_VOLUME - 1) / length, fx: i ? FX.slide : FX.none})));
}

/**
 * Pure function. A pickup "ding": two quick rising notes, the second held and faded.
 *
 * @param {() => number} rng
 * @returns {object} SFX
 *
 * @example coin(() => 0).steps[1].pitch - coin(() => 0).steps[0].pitch // 5
 */
export function coin(rng) {
  const speed = between(rng(), 4, 5), base = between(rng(), 43, 50), wave = pick(rng(), [W.pulse, W.square]);
  return sfxOf(speed, [{pitch: base, wave, vol: 6}, {pitch: base + 5, wave, vol: 6}, {pitch: base + 5, wave, vol: 5}, {pitch: base + 5, wave, vol: 4, fx: FX.fade}]);
}

/**
 * Pure function. A jump: a short upward slide.
 *
 * @param {() => number} rng
 * @returns {object} SFX
 *
 * @example jump(() => 0.5).steps[6].pitch > jump(() => 0.5).steps[0].pitch // true
 */
export function jump(rng) {
  const speed = between(rng(), 2, 3), start = between(rng(), 16, 26), rise = 1.5 + rng() * 1.5, wave = pick(rng(), [W.square, W.triangle, W.pulse]);
  return sfxOf(speed, Array.from({length: 7}, (_, i) => ({pitch: start + i * rise, wave, vol: 6 - i / 2, fx: i ? FX.slide : FX.none})));
}

/**
 * Pure function. An explosion: falling noise that dies away.
 *
 * @param {() => number} rng
 * @returns {object} SFX
 *
 * @example explosion(() => 0.5).steps[0].wave // 6
 */
export function explosion(rng) {
  const speed = between(rng(), 5, 7), length = between(rng(), 12, 17), top = between(rng(), 26, 34);
  return sfxOf(speed, Array.from({length}, (_, i) => ({pitch: top - i * 22 / length + rng() * 3, wave: W.noise, vol: MAX_VOLUME * (1 - i / length) + 0.5, fx: i === length - 1 ? FX.fade : FX.none})));
}

/**
 * Pure function. A hit: a noise crack, then a dropping thud.
 *
 * @param {() => number} rng
 * @returns {object} SFX
 *
 * @example hit(() => 0.5).steps[2].fx // 3
 */
export function hit(rng) {
  const crack = between(rng(), 32, 40), thud = between(rng(), 12, 20), wave = pick(rng(), [W.square, W.triangle]);
  return sfxOf(2, [{pitch: crack, wave: W.noise, vol: 7}, {pitch: crack - 6, wave: W.noise, vol: 6}, {pitch: thud, wave, vol: 6, fx: FX.drop}, {pitch: thud - 6, wave, vol: 3, fx: FX.drop}]);
}

/**
 * Pure function. A power-up: a quick rising arpeggio over two octaves.
 *
 * @param {() => number} rng
 * @returns {object} SFX
 *
 * @example powerUp(() => 0).steps.filter(step => step.vol > 0).length // 10
 */
export function powerUp(rng) {
  const speed = between(rng(), 2, 3), base = between(rng(), 18, 28), wave = pick(rng(), [W.triangle, W.pulse, W.square]);
  const chord = pick(rng(), [[0, 4, 7], [0, 3, 7], [0, 5, 7]]);
  const notes = [0, 1, 2, 3].flatMap(octave => chord.map(interval => base + octave * 12 + interval)).slice(0, 10);
  return sfxOf(speed, notes.map((pitch, i) => ({pitch, wave, vol: 6, fx: i === notes.length - 1 ? FX.fade : FX.none})));
}

/**
 * Pure function. A menu blip: two very short high notes.
 *
 * @param {() => number} rng
 * @returns {object} SFX
 *
 * @example blip(() => 0).steps[1].vol // 4
 */
export function blip(rng) {
  const pitch = between(rng(), 38, 46), wave = pick(rng(), [W.thin, W.pulse, W.sine]);
  return sfxOf(3, [{pitch, wave, vol: 5}, {pitch: pitch + 7, wave, vol: 4, fx: FX.fade}]);
}

/**
 * Pure function. Anything: a random walk of pitch with a random wave, speed, length and a few effects.
 *
 * @param {() => number} rng
 * @returns {object} SFX
 *
 * @example randomSfx(() => 0.5).steps.some(step => step.vol > 0) // true
 */
export function randomSfx(rng) {
  const speed = between(rng(), 1, 8), length = between(rng(), 3, 16), wave = between(rng(), 0, 7);
  let pitch = between(rng(), 12, 50);
  return sfxOf(speed, Array.from({length}, (_, i) => {
    pitch += (rng() - 0.5) * 12;
    return {pitch, wave: rng() < 0.2 ? between(rng(), 0, 7) : wave, vol: MAX_VOLUME - i * 5 / length, fx: rng() < 0.3 ? between(rng(), 1, 7) : FX.none};
  }));
}

/** The generators in picker order, with a name and an icon. */
export const GENERATORS = [
  {id: "laser", label: "Laser", icon: "mdi:flash", make: laser},
  {id: "coin", label: "Coin", icon: "mdi:circle-multiple-outline", make: coin},
  {id: "jump", label: "Jump", icon: "mdi:arrow-up-bold-outline", make: jump},
  {id: "explosion", label: "Explosion", icon: "mdi:bomb", make: explosion},
  {id: "hit", label: "Hit", icon: "mdi:boxing-glove", make: hit},
  {id: "power-up", label: "Power-up", icon: "mdi:star-four-points", make: powerUp},
  {id: "blip", label: "Blip", icon: "mdi:radiobox-marked", make: blip},
  {id: "random", label: "Random", icon: "mdi:dice-multiple-outline", make: randomSfx},
];
