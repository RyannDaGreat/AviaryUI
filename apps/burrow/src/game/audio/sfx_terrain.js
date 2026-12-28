/**
 * Sound recipes for the ground and the world: digging per material, placing, trees, doors, chests, water, lava, landing.
 * A recipe is a list of layer specs (see synth.js `O`, `N`, `rep`, `bell`); numbers are Hz, seconds and linear gain.
 * Recipe tables are data, not logic, so the sound numbers stay inline.
 */
import {O, N, rep, bell} from "./synth.js";

/** Recipes by sfx key. Keys: dig_dirt dig_soft dig_stone dig_sand dig_snow dig_glass dig_wood dig_metal place tree_fall door chest splash hiss land. */
export const TERRAIN = {
  dig_dirt: [N({dur: 0.1, type: "lowpass", freq: 700, to: 250, gain: 0.5}), O({freq: 120, to: 60, dur: 0.09, gain: 0.35})],
  dig_soft: [N({dur: 0.07, type: "bandpass", freq: 1800, to: 900, q: 0.8, gain: 0.3}), O({freq: 220, to: 110, dur: 0.06, gain: 0.2})],
  dig_stone: [N({dur: 0.06, type: "bandpass", freq: 2200, q: 2, gain: 0.4}), O({type: "triangle", freq: 300, to: 150, dur: 0.07, gain: 0.3}), O({type: "square", freq: 1200, to: 600, dur: 0.02, gain: 0.1})],
  dig_sand: [N({dur: 0.14, attack: 0.02, type: "highpass", freq: 2500, to: 1200, gain: 0.3}), N({dur: 0.1, type: "lowpass", freq: 900, gain: 0.2})],
  dig_snow: rep(2, 0.045, (i, at) => [N({at, dur: 0.07, type: "lowpass", freq: 3000 - i * 600, to: 1200, gain: 0.28}), O({at, freq: 180, to: 100, dur: 0.06, gain: 0.12})]),
  dig_glass: [bell(2400, {dur: 0.14, gain: 0.16}), N({dur: 0.03, type: "highpass", freq: 6000, gain: 0.15})],
  dig_wood: rep(2, 0.055, (i, at) => [O({at, type: "triangle", freq: 260 - i * 40, to: 180, dur: 0.08, gain: 0.35}), N({at, dur: 0.04, type: "bandpass", freq: 800, q: 4, gain: 0.25})]),
  dig_metal: [bell(1100, {dur: 0.28, gain: 0.2}), N({dur: 0.02, type: "highpass", freq: 4000, gain: 0.2})],
  place: [O({freq: 180, to: 120, dur: 0.08, gain: 0.4}), N({dur: 0.05, type: "lowpass", freq: 600, gain: 0.3})],
  tree_fall: [
    N({dur: 1.1, attack: 0.15, type: "bandpass", freq: 400, to: 140, q: 0.7, gain: 0.35, color: "brown"}),
    rep(6, 0.13, (i, at) => N({at, dur: 0.04, type: "bandpass", freq: 1500 - i * 150, q: 3, gain: 0.25})),
    O({at: 0.95, freq: 70, to: 32, dur: 0.35, gain: 0.55}), N({at: 0.95, dur: 0.3, type: "lowpass", freq: 500, to: 120, gain: 0.45}),
  ],
  door: [O({type: "sawtooth", freq: 110, to: 150, dur: 0.22, gain: 0.12, filter: {type: "lowpass", freq: 500, q: 3}}), O({at: 0.22, freq: 90, to: 50, dur: 0.1, gain: 0.4}), N({at: 0.22, dur: 0.06, type: "lowpass", freq: 500, gain: 0.3})],
  chest: [O({freq: 110, to: 60, dur: 0.12, gain: 0.45}), N({dur: 0.07, type: "bandpass", freq: 500, gain: 0.3}), O({type: "sawtooth", at: 0.06, freq: 140, to: 190, dur: 0.18, gain: 0.08, filter: {type: "lowpass", freq: 600}}), bell(1500, {at: 0.12, dur: 0.3, gain: 0.1}), bell(2000, {at: 0.17, dur: 0.3, gain: 0.08})],
  splash: [N({dur: 0.35, attack: 0.02, type: "bandpass", freq: 900, to: 2500, q: 0.8, gain: 0.45}), N({at: 0.05, dur: 0.2, type: "highpass", freq: 3000, gain: 0.2}), O({at: 0.1, freq: 400, to: 900, dur: 0.1, gain: 0.15})],
  hiss: [N({dur: 0.5, attack: 0.1, type: "highpass", freq: 3500, to: 6000, gain: 0.3}), N({dur: 0.4, attack: 0.1, type: "lowpass", freq: 1500, gain: 0.1})],
  land: [O({freq: 100, to: 45, dur: 0.15, gain: 0.5}), N({dur: 0.1, type: "lowpass", freq: 500, gain: 0.35})],
};
