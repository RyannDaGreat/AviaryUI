/**
 * Sound recipes for weapons and their shots: swings, throws, bows, guns, spells, fuses, impacts, explosions.
 * The projectile `sound` keys (bow gun fuse magic zap spit ice fire void beam sting rocket wind glass) and `hitSound` keys (*_hit) are all here.
 * Recipe tables are data (see sfx_terrain.js).
 */
import {O, N, rep, bell} from "./synth.js";

/** Recipes by sfx key. Keys: swing thrust throw bow gun magic fuse zap spit ice fire void beam sting rocket wind glass arrow_hit bullet_hit magic_hit ice_hit fire_hit explode clang. */
export const WEAPONS = {
  swing: [N({dur: 0.14, attack: 0.04, type: "bandpass", freq: 600, to: 2400, q: 0.9, gain: 0.25})],
  thrust: [N({dur: 0.1, attack: 0.02, type: "bandpass", freq: 900, to: 3000, q: 1.2, gain: 0.25}), O({freq: 200, to: 400, dur: 0.08, gain: 0.12})],
  throw: [N({dur: 0.1, attack: 0.02, type: "bandpass", freq: 1000, to: 500, q: 1, gain: 0.2}), O({freq: 500, to: 300, dur: 0.1, gain: 0.12})],
  bow: [O({type: "sawtooth", freq: 330, to: 160, dur: 0.18, gain: 0.2, filter: {type: "lowpass", freq: 1200}}), N({dur: 0.04, type: "lowpass", freq: 1500, gain: 0.25})],
  gun: [N({dur: 0.15, type: "lowpass", freq: 3000, to: 300, gain: 0.55}), O({freq: 160, to: 50, dur: 0.12, gain: 0.4}), N({dur: 0.02, type: "highpass", freq: 5000, gain: 0.3})],
  magic: [O({freq: 880, to: 1760, dur: 0.2, gain: 0.2}), O({type: "triangle", freq: 1320, to: 1980, dur: 0.2, gain: 0.1, detune: 8}), N({dur: 0.1, type: "highpass", freq: 7000, gain: 0.1})],
  fuse: [N({dur: 0.4, attack: 0.02, type: "highpass", freq: 4000, gain: 0.18}), rep(5, 0.07, (i, at) => N({at, dur: 0.02, type: "bandpass", freq: 3000 + i * 300, q: 2, gain: 0.2}))],
  zap: [O({type: "sawtooth", freq: 800, to: 100, dur: 0.12, gain: 0.2, filter: {type: "lowpass", freq: 3000}}), O({type: "square", freq: 2000, to: 300, dur: 0.1, gain: 0.08}), N({dur: 0.1, type: "highpass", freq: 2500, gain: 0.2})],
  spit: [N({dur: 0.12, type: "bandpass", freq: 1200, to: 600, q: 1.5, gain: 0.3}), O({freq: 400, to: 200, dur: 0.1, gain: 0.2})],
  ice: [O({freq: 1800, to: 2800, dur: 0.15, gain: 0.15}), N({dur: 0.08, type: "highpass", freq: 5000, gain: 0.15})],
  fire: [N({dur: 0.3, attack: 0.05, type: "lowpass", freq: 1500, to: 500, gain: 0.35}), O({type: "sawtooth", freq: 120, to: 80, dur: 0.25, gain: 0.1, filter: {type: "lowpass", freq: 400}})],
  void: [O({freq: 200, to: 80, dur: 0.4, gain: 0.2, attack: 0.05}), O({type: "triangle", freq: 150, to: 60, dur: 0.4, gain: 0.2, detune: 15, attack: 0.05}), rep(3, 0.12, (i, at) => O({at, freq: 60, dur: 0.1, gain: 0.2}))],
  beam: [O({type: "sawtooth", freq: 220, to: 330, dur: 0.4, gain: 0.12, attack: 0.05, filter: {type: "lowpass", freq: 1500}, vibrato: {hz: 14, depth: 6}}), O({freq: 880, to: 1320, dur: 0.4, gain: 0.08, attack: 0.05})],
  sting: [O({freq: 1800, to: 900, dur: 0.1, gain: 0.2}), N({dur: 0.05, type: "highpass", freq: 5000, gain: 0.15})],
  rocket: [N({dur: 0.5, attack: 0.04, type: "lowpass", freq: 1400, to: 500, gain: 0.4, color: "brown"}), O({type: "sawtooth", freq: 90, to: 60, dur: 0.4, gain: 0.1, filter: {type: "lowpass", freq: 300}})],
  wind: [N({dur: 0.8, attack: 0.3, type: "bandpass", freq: 500, to: 900, q: 1.2, gain: 0.2})],
  glass: [bell(2000, {dur: 0.2, gain: 0.14}), N({dur: 0.04, type: "highpass", freq: 6000, gain: 0.12})],
  arrow_hit: [O({freq: 180, to: 110, dur: 0.07, gain: 0.35}), N({dur: 0.03, type: "bandpass", freq: 1800, q: 2, gain: 0.2})],
  bullet_hit: [O({freq: 2000, to: 1000, dur: 0.12, gain: 0.12}), N({dur: 0.05, type: "bandpass", freq: 3000, q: 1.5, gain: 0.25})],
  magic_hit: [bell(1500, {dur: 0.15, gain: 0.15}), N({dur: 0.05, type: "highpass", freq: 6000, gain: 0.12})],
  ice_hit: [rep(3, 0.03, (i, at) => N({at, dur: 0.05, type: "highpass", freq: 4500 + i * 800, gain: 0.2})), bell(3000, {dur: 0.15, gain: 0.1})],
  fire_hit: [N({dur: 0.25, type: "lowpass", freq: 1800, to: 400, gain: 0.35}), O({freq: 100, to: 50, dur: 0.15, gain: 0.3})],
  explode: [
    N({dur: 1, attack: 0.005, type: "lowpass", freq: 1200, to: 100, gain: 0.7, color: "brown"}), O({freq: 90, to: 30, dur: 0.8, gain: 0.6}),
    N({dur: 0.3, type: "bandpass", freq: 2500, to: 600, q: 0.7, gain: 0.35}), rep(5, 0.09, (i, at) => N({at: at + 0.15, dur: 0.05, type: "bandpass", freq: 1800 - i * 200, q: 2, gain: 0.15})),
  ],
  clang: [bell(800, {dur: 0.4, gain: 0.25}), bell(1250, {dur: 0.3, gain: 0.12}), N({dur: 0.03, type: "highpass", freq: 3500, gain: 0.25})],
};
