/**
 * Sound recipes for creatures: hit and kill sounds per body type (flesh squish chitin stone ghost ice bone metal), the AI telegraph and movement sounds.
 * Telegraph keys: tele_charge tele_dive tele_rumble tele_wail tele_pop. Movement: thud burst_out poof crawl_drop.
 * Recipe tables are data (see sfx_terrain.js).
 */
import {O, N, rep, bell} from "./synth.js";

/** Recipes by sfx key. Keys: hit kill hit_* and kill_* for squish chitin stone ghost ice bone metal, tele_*, thud burst_out poof crawl_drop. */
export const CREATURES = {
  hit: [N({dur: 0.06, type: "bandpass", freq: 1200, q: 1, gain: 0.3}), O({freq: 200, to: 90, dur: 0.1, gain: 0.4})],
  kill: [O({freq: 260, to: 60, dur: 0.25, gain: 0.4}), N({dur: 0.2, type: "bandpass", freq: 900, to: 300, q: 0.8, gain: 0.3})],
  hit_squish: [O({freq: 300, to: 120, dur: 0.1, gain: 0.35}), N({dur: 0.08, type: "bandpass", freq: 700, to: 300, q: 2, gain: 0.3}), O({at: 0.04, freq: 500, to: 900, dur: 0.05, gain: 0.1})],
  kill_squish: [N({dur: 0.25, type: "lowpass", freq: 800, to: 200, gain: 0.4}), O({freq: 200, to: 50, dur: 0.3, gain: 0.35}), rep(3, 0.06, (i, at) => O({at, freq: 400 + i * 150, to: 800, dur: 0.05, gain: 0.1}))],
  hit_chitin: [N({dur: 0.04, type: "highpass", freq: 2500, gain: 0.3}), O({type: "triangle", freq: 700, to: 300, dur: 0.06, gain: 0.25})],
  kill_chitin: rep(3, 0.05, (i, at) => [N({at, dur: 0.05, type: "highpass", freq: 2200 - i * 300, gain: 0.3}), O({at, type: "triangle", freq: 600 - i * 100, to: 200, dur: 0.07, gain: 0.2})]),
  hit_stone: [N({dur: 0.06, type: "lowpass", freq: 1000, gain: 0.4}), O({freq: 200, to: 110, dur: 0.08, gain: 0.35})],
  kill_stone: [N({dur: 0.5, attack: 0.01, type: "lowpass", freq: 900, to: 200, gain: 0.4, color: "brown"}), rep(4, 0.07, (i, at) => N({at, dur: 0.05, type: "bandpass", freq: 1400 - i * 200, q: 3, gain: 0.2}))],
  hit_ghost: [O({freq: 600, to: 300, dur: 0.3, gain: 0.2, vibrato: {hz: 9, depth: 20}}), N({dur: 0.15, type: "bandpass", freq: 2000, q: 3, gain: 0.08})],
  kill_ghost: [O({freq: 900, to: 200, dur: 0.6, gain: 0.22, attack: 0.03, vibrato: {hz: 7, depth: 30}}), O({type: "triangle", freq: 1350, to: 300, dur: 0.6, gain: 0.08, detune: 12}), N({dur: 0.5, attack: 0.1, type: "highpass", freq: 5000, gain: 0.06})],
  hit_ice: [N({dur: 0.04, type: "highpass", freq: 4500, gain: 0.3}), bell(2600, {dur: 0.1, gain: 0.12})],
  kill_ice: [rep(5, 0.035, (i, at) => N({at, dur: 0.06, type: "highpass", freq: 4000 + i * 500, gain: 0.25})), bell(3000, {dur: 0.3, gain: 0.12}), bell(2200, {at: 0.05, dur: 0.3, gain: 0.1})],
  hit_bone: [O({freq: 500, to: 300, dur: 0.05, gain: 0.3}), N({dur: 0.04, type: "bandpass", freq: 2000, q: 2, gain: 0.25})],
  kill_bone: rep(4, 0.06, (i, at) => [O({at, freq: 500 - i * 60, to: 250, dur: 0.05, gain: 0.25}), N({at, dur: 0.04, type: "bandpass", freq: 2000 - i * 250, q: 2, gain: 0.2})]),
  hit_metal: [bell(900, {dur: 0.2, gain: 0.2}), N({dur: 0.02, type: "highpass", freq: 4000, gain: 0.2})],
  kill_metal: [bell(700, {dur: 0.4, gain: 0.22}), N({dur: 0.3, type: "bandpass", freq: 2500, to: 800, q: 0.7, gain: 0.3}), rep(3, 0.08, (i, at) => bell(1100 + i * 150, {at: at + 0.05, dur: 0.15, gain: 0.1}))],
  tele_charge: [O({freq: 200, to: 600, dur: 0.4, gain: 0.12, attack: 0.1, filter: {type: "lowpass", freq: 800, to: 2500}}), O({type: "triangle", freq: 400, to: 1200, dur: 0.4, gain: 0.06, attack: 0.1})],
  tele_dive: [O({freq: 1400, to: 500, dur: 0.35, gain: 0.12, attack: 0.05}), N({dur: 0.3, attack: 0.1, type: "bandpass", freq: 1500, to: 600, q: 2, gain: 0.1})],
  tele_rumble: [N({dur: 0.8, attack: 0.2, type: "lowpass", freq: 200, to: 120, gain: 0.5, color: "brown"}), O({freq: 50, to: 38, dur: 0.8, gain: 0.3, attack: 0.2})],
  tele_wail: [O({freq: 500, to: 900, dur: 0.6, gain: 0.15, attack: 0.15, vibrato: {hz: 6, depth: 25}}), O({type: "triangle", freq: 750, to: 1350, dur: 0.6, gain: 0.06, attack: 0.15, detune: 10})],
  tele_pop: [O({freq: 300, to: 900, dur: 0.15, gain: 0.25}), bell(1800, {at: 0.12, dur: 0.15, gain: 0.1})],
  thud: [O({freq: 90, to: 40, dur: 0.18, gain: 0.55}), N({dur: 0.12, type: "lowpass", freq: 600, gain: 0.4})],
  burst_out: [N({dur: 0.4, type: "lowpass", freq: 1500, to: 300, gain: 0.5, color: "brown"}), O({freq: 120, to: 50, dur: 0.3, gain: 0.4}), rep(4, 0.04, (i, at) => N({at, dur: 0.05, type: "bandpass", freq: 1800 - i * 250, q: 2, gain: 0.15}))],
  poof: [N({dur: 0.2, attack: 0.01, type: "bandpass", freq: 800, to: 300, q: 0.6, gain: 0.3}), O({freq: 300, to: 150, dur: 0.15, gain: 0.15})],
  crawl_drop: [O({freq: 500, to: 160, dur: 0.2, gain: 0.25}), N({dur: 0.1, type: "bandpass", freq: 900, q: 2, gain: 0.2}), O({at: 0.18, freq: 100, to: 50, dur: 0.1, gain: 0.3})],
};
