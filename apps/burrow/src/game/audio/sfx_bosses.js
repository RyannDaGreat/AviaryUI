/**
 * Sound recipes for the seven guardians and the shared boss sounds. Every boss has its own voice colour:
 * Vigil (eye: glassy hums), Tunnelmaw (worm: rumble and rock), Queen Amberwing (hive: buzz), Rimeheart (ice colossus: cracks and wind),
 * Gearwright (machine: metal and steam), Pyrrhos (fire warden: roars and lava), Hollow Sovereign (void: choir tones and chimes).
 * Recipe tables are data (see sfx_terrain.js).
 */
import {O, N, rep, seq, bell} from "./synth.js";

const BUZZ = {type: "sawtooth", filter: {type: "bandpass", freq: 700, q: 3}};  // bee body: sawtooth through a narrow band
const WIND = {type: "bandpass", color: "white", q: 0.8};

/** Shared boss recipes. Keys: boss_roar boss_phase boss_hit boss_part_die boss_death_rumble boss_enrage boss_summon boss_win arena_push. */
export const BOSS_SHARED = {
  boss_roar: [O({type: "sawtooth", freq: 110, to: 70, dur: 1.2, gain: 0.3, attack: 0.1, filter: {type: "lowpass", freq: 700, to: 300}, vibrato: {hz: 9, depth: 6}}), N({dur: 1, attack: 0.1, type: "bandpass", freq: 500, to: 250, q: 0.8, gain: 0.35, color: "brown"}), O({freq: 45, dur: 1.2, gain: 0.4, attack: 0.1})],
  boss_phase: [O({type: "sawtooth", freq: 80, to: 220, dur: 0.9, gain: 0.2, attack: 0.3, filter: {type: "lowpass", freq: 400, to: 2500}}), N({dur: 0.8, attack: 0.5, type: "highpass", freq: 2000, to: 6000, gain: 0.15}), O({at: 0.85, freq: 60, to: 28, dur: 0.6, gain: 0.55}), N({at: 0.85, dur: 0.5, type: "lowpass", freq: 900, to: 150, gain: 0.45, color: "brown"})],
  boss_hit: [O({freq: 180, to: 80, dur: 0.12, gain: 0.4}), N({dur: 0.07, type: "bandpass", freq: 1000, q: 1, gain: 0.3}), bell(900, {dur: 0.1, gain: 0.08})],
  boss_part_die: [N({dur: 0.7, type: "lowpass", freq: 1500, to: 150, gain: 0.5, color: "brown"}), O({freq: 120, to: 35, dur: 0.6, gain: 0.5}), rep(5, 0.07, (i, at) => N({at, dur: 0.05, type: "bandpass", freq: 2200 - i * 300, q: 2, gain: 0.15}))],
  boss_death_rumble: [N({dur: 2.5, attack: 0.3, type: "lowpass", freq: 300, to: 80, gain: 0.55, color: "brown"}), O({freq: 40, to: 28, dur: 2.5, gain: 0.4, attack: 0.3}), rep(8, 0.3, (i, at) => N({at, dur: 0.08, type: "bandpass", freq: 1000 - i * 80, q: 2, gain: 0.15}))],
  boss_enrage: [O({type: "sawtooth", freq: 150, to: 300, dur: 0.8, gain: 0.25, attack: 0.05, filter: {type: "lowpass", freq: 1200}, vibrato: {hz: 16, depth: 10}}), N({dur: 0.7, type: "bandpass", freq: 800, to: 1600, q: 1, gain: 0.25}), O({freq: 55, dur: 0.8, gain: 0.35})],
  boss_summon: [O({type: "sawtooth", freq: 90, to: 180, dur: 0.8, gain: 0.18, attack: 0.15, filter: {type: "lowpass", freq: 300, to: 1500}}), seq([220, 277, 330], 0.2, {type: "triangle", dur: 0.6, gain: 0.12}), O({freq: 55, dur: 0.8, gain: 0.3, attack: 0.1})],
  boss_win: [
    seq([392, 494, 587, 784, 988], 0.12, {type: "triangle", dur: 0.9, gain: 0.2}), seq([392, 494, 587, 784, 988], 0.12, {dur: 1, gain: 0.1, detune: 6}),
    bell(1568, {at: 0.6, dur: 1.2, gain: 0.14}), O({at: 0.6, type: "sawtooth", freq: 196, dur: 1.2, gain: 0.1, filter: {type: "lowpass", freq: 900}}),
  ],
  arena_push: [N({dur: 0.3, attack: 0.08, type: "bandpass", freq: 400, to: 1200, q: 1, gain: 0.25}), O({freq: 120, to: 200, dur: 0.25, gain: 0.2})],
};

/** Vigil recipes. Keys: vigil_charge vigil_dash vigil_call vigil_burst vigil_hum. */
export const VIGIL = {
  vigil_charge: [O({freq: 400, to: 1600, dur: 0.6, gain: 0.15, attack: 0.1, vibrato: {hz: 12, depth: 15}}), O({type: "triangle", freq: 600, to: 2400, dur: 0.6, gain: 0.06, attack: 0.1}), N({dur: 0.5, attack: 0.2, type: "highpass", freq: 4000, gain: 0.08})],
  vigil_dash: [O({type: "sawtooth", freq: 1200, to: 200, dur: 0.3, gain: 0.15, filter: {type: "lowpass", freq: 3000, to: 500}}), N({dur: 0.3, attack: 0.03, type: "bandpass", freq: 3000, to: 800, q: 1, gain: 0.25})],
  vigil_call: [bell(660, {dur: 0.9, gain: 0.2}), bell(880, {at: 0.25, dur: 0.9, gain: 0.16}), bell(990, {at: 0.5, dur: 1, gain: 0.14}), O({freq: 165, dur: 1.1, gain: 0.15, attack: 0.2})],
  vigil_burst: [O({freq: 1500, to: 400, dur: 0.12, gain: 0.2}), N({dur: 0.08, type: "highpass", freq: 4000, gain: 0.2}), bell(1900, {dur: 0.15, gain: 0.08})],
  vigil_hum: [O({freq: 220, dur: 0.8, gain: 0.1, attack: 0.3, env: "swell", release: 0.3, vibrato: {hz: 5, depth: 3}}), O({freq: 331, dur: 0.8, gain: 0.05, attack: 0.3, env: "swell", release: 0.3, detune: 4})],
};

/** Tunnelmaw recipes. Keys: maw_rumble maw_erupt maw_spit maw_slam maw_coil. */
export const TUNNELMAW = {
  maw_rumble: [N({dur: 1, attack: 0.25, type: "lowpass", freq: 220, to: 110, gain: 0.5, color: "brown"}), O({freq: 48, to: 36, dur: 1, gain: 0.35, attack: 0.25}), rep(4, 0.2, (i, at) => N({at, dur: 0.06, type: "bandpass", freq: 600 - i * 80, q: 3, gain: 0.15}))],
  maw_erupt: [N({dur: 0.9, attack: 0.02, type: "lowpass", freq: 1800, to: 150, gain: 0.6, color: "brown"}), O({freq: 80, to: 28, dur: 0.8, gain: 0.5}), rep(6, 0.06, (i, at) => N({at, dur: 0.07, type: "bandpass", freq: 2000 - i * 250, q: 2, gain: 0.2}))],
  maw_spit: [N({dur: 0.25, type: "bandpass", freq: 1500, to: 500, q: 1.5, gain: 0.35}), O({freq: 500, to: 150, dur: 0.2, gain: 0.25}), rep(3, 0.05, (i, at) => O({at: at + 0.1, freq: 700 + i * 200, to: 400, dur: 0.05, gain: 0.08}))],
  maw_slam: [O({freq: 100, to: 28, dur: 0.7, gain: 0.7}), N({dur: 0.6, attack: 0.005, type: "lowpass", freq: 1000, to: 100, gain: 0.6, color: "brown"}), rep(4, 0.08, (i, at) => N({at: at + 0.1, dur: 0.06, type: "bandpass", freq: 1500 - i * 250, q: 2, gain: 0.2}))],
  maw_coil: [N({dur: 0.7, attack: 0.15, type: "bandpass", freq: 300, to: 900, q: 1, gain: 0.3, color: "brown"}), O({type: "sawtooth", freq: 60, to: 90, dur: 0.7, gain: 0.15, attack: 0.15, filter: {type: "lowpass", freq: 250}})],
};

/** Queen Amberwing recipes. Keys: queen_buzz queen_charge queen_dash queen_fan queen_call queen_nova. */
export const AMBERWING = {
  queen_buzz: [O({...BUZZ, freq: 190, dur: 0.5, gain: 0.4, attack: 0.1, vibrato: {hz: 26, depth: 14}}), O({...BUZZ, freq: 194, dur: 0.5, gain: 0.3, attack: 0.1, detune: 9})],
  queen_charge: [O({...BUZZ, freq: 180, to: 520, dur: 0.6, gain: 0.15, attack: 0.1, filter: {type: "bandpass", freq: 700, to: 2000, q: 3}, vibrato: {hz: 30, depth: 20}}), N({dur: 0.5, attack: 0.2, type: "highpass", freq: 3000, gain: 0.08})],
  queen_dash: [O({type: "sawtooth", freq: 600, to: 180, dur: 0.3, gain: 0.15, filter: {type: "bandpass", freq: 1200, to: 400, q: 2}}), N({dur: 0.3, attack: 0.03, type: "bandpass", freq: 2500, to: 700, q: 1, gain: 0.22})],
  queen_fan: rep(5, 0.05, (i, at) => [O({at, type: "sawtooth", freq: 420 + i * 90, to: 250 + i * 40, dur: 0.1, gain: 0.1, filter: {type: "bandpass", freq: 1200, q: 3}}), N({at, dur: 0.04, type: "highpass", freq: 4000, gain: 0.1})]),
  queen_call: [O({...BUZZ, freq: 150, to: 240, dur: 0.8, gain: 0.15, attack: 0.15, vibrato: {hz: 20, depth: 12}}), seq([392, 523, 659], 0.2, {type: "triangle", dur: 0.5, gain: 0.12}), bell(1568, {at: 0.5, dur: 0.6, gain: 0.08})],
  queen_nova: [O({...BUZZ, freq: 120, to: 800, dur: 0.7, gain: 0.2, attack: 0.1, filter: {type: "lowpass", freq: 600, to: 4000}}), N({dur: 0.6, attack: 0.3, type: "highpass", freq: 2500, to: 7000, gain: 0.15}), O({at: 0.65, freq: 70, to: 30, dur: 0.5, gain: 0.5}), N({at: 0.65, dur: 0.5, type: "bandpass", freq: 2500, to: 500, q: 0.6, gain: 0.35})],
};

/** Rimeheart recipes. Keys: rime_stomp rime_icicle rime_wall rime_ring rime_wind rime_step. */
export const RIMEHEART = {
  rime_stomp: [O({freq: 70, to: 26, dur: 0.7, gain: 0.7}), N({dur: 0.5, attack: 0.005, type: "lowpass", freq: 700, to: 100, gain: 0.5, color: "brown"}), rep(4, 0.05, (i, at) => N({at: at + 0.05, dur: 0.06, type: "highpass", freq: 4000 + i * 600, gain: 0.18})), bell(2800, {at: 0.1, dur: 0.3, gain: 0.08})],
  rime_icicle: [O({freq: 2400, to: 3600, dur: 0.15, gain: 0.12}), N({dur: 0.1, type: "highpass", freq: 5000, gain: 0.2}), bell(2600, {at: 0.05, dur: 0.2, gain: 0.1})],
  rime_wall: [N({dur: 0.6, attack: 0.05, type: "lowpass", freq: 1200, to: 200, gain: 0.45, color: "brown"}), rep(6, 0.06, (i, at) => N({at, dur: 0.07, type: "highpass", freq: 3000 + i * 500, gain: 0.18})), O({freq: 60, to: 35, dur: 0.5, gain: 0.45})],
  rime_ring: [bell(1200, {dur: 0.9, gain: 0.2}), bell(1800, {at: 0.1, dur: 0.9, gain: 0.14}), N({dur: 0.6, attack: 0.1, type: "highpass", freq: 3500, to: 6500, gain: 0.12}), O({freq: 80, to: 40, dur: 0.5, gain: 0.35})],
  rime_wind: [N({...WIND, dur: 1.4, attack: 0.5, freq: 400, to: 1100, gain: 0.3}), N({...WIND, dur: 1.4, attack: 0.5, freq: 900, to: 300, gain: 0.15, at: 0.2})],
  rime_step: [O({freq: 55, to: 32, dur: 0.35, gain: 0.5}), N({dur: 0.15, type: "lowpass", freq: 600, gain: 0.35, color: "brown"}), N({at: 0.02, dur: 0.06, type: "highpass", freq: 4500, gain: 0.12})],
};

/** Gearwright recipes. Keys: gear_clank gear_swing gear_throw gear_lock gear_rocket gear_laser gear_vent gear_overclock. */
export const GEARWRIGHT = {
  gear_clank: [bell(500, {dur: 0.3, gain: 0.25}), bell(780, {at: 0.04, dur: 0.25, gain: 0.14}), N({dur: 0.03, type: "highpass", freq: 3000, gain: 0.25})],
  gear_swing: [O({type: "sawtooth", freq: 150, to: 450, dur: 0.4, gain: 0.12, attack: 0.1, filter: {type: "lowpass", freq: 900}}), N({dur: 0.35, attack: 0.1, type: "bandpass", freq: 700, to: 2200, q: 1, gain: 0.25}), rep(6, 0.05, (i, at) => O({at, type: "square", freq: 1200, dur: 0.01, gain: 0.05}))],
  gear_throw: [N({dur: 0.15, attack: 0.03, type: "bandpass", freq: 900, to: 2200, q: 1, gain: 0.25}), O({freq: 250, to: 700, dur: 0.15, gain: 0.15}), bell(600, {at: 0.1, dur: 0.2, gain: 0.1})],
  gear_lock: [bell(900, {dur: 0.15, gain: 0.25}), bell(900, {at: 0.12, dur: 0.15, gain: 0.25}), O({at: 0.2, freq: 110, to: 60, dur: 0.12, gain: 0.35}), N({at: 0.2, dur: 0.04, type: "highpass", freq: 3000, gain: 0.2})],
  gear_rocket: [N({dur: 0.6, attack: 0.05, type: "lowpass", freq: 1500, to: 500, gain: 0.4, color: "brown"}), O({type: "sawtooth", freq: 100, to: 70, dur: 0.5, gain: 0.1, filter: {type: "lowpass", freq: 300}}), rep(3, 0.1, (i, at) => N({at, dur: 0.04, type: "bandpass", freq: 2500, q: 2, gain: 0.1}))],
  gear_laser: [O({type: "sawtooth", freq: 900, to: 300, dur: 0.5, gain: 0.12, attack: 0.05, filter: {type: "lowpass", freq: 3500, to: 800}, vibrato: {hz: 30, depth: 25}}), O({freq: 1800, to: 600, dur: 0.5, gain: 0.06, attack: 0.05}), N({dur: 0.4, attack: 0.05, type: "highpass", freq: 5000, gain: 0.1})],
  gear_vent: [N({dur: 0.7, attack: 0.03, type: "highpass", freq: 2500, to: 1200, gain: 0.35}), N({dur: 0.5, type: "bandpass", freq: 600, q: 0.6, gain: 0.15}), O({at: 0.02, freq: 800, to: 300, dur: 0.15, gain: 0.08})],
  gear_overclock: [O({type: "sawtooth", freq: 60, to: 360, dur: 1.2, gain: 0.2, attack: 0.1, filter: {type: "lowpass", freq: 300, to: 3500}}), rep(10, 0.1, (i, at) => bell(700 + i * 90, {at, dur: 0.08, gain: 0.1})), N({dur: 1, attack: 0.5, type: "highpass", freq: 3000, to: 7000, gain: 0.1})],
};

/** Pyrrhos recipes. Keys: pyr_step pyr_leap pyr_slam pyr_swing pyr_geyser pyr_surge pyr_wall pyr_sword pyr_shield. */
export const PYRRHOS = {
  pyr_step: [O({freq: 65, to: 38, dur: 0.25, gain: 0.5}), N({dur: 0.12, type: "lowpass", freq: 700, gain: 0.35}), bell(480, {dur: 0.12, gain: 0.07})],
  pyr_leap: [N({dur: 0.4, attack: 0.05, type: "bandpass", freq: 500, to: 2000, q: 0.8, gain: 0.3}), O({type: "sawtooth", freq: 90, to: 220, dur: 0.35, gain: 0.15, filter: {type: "lowpass", freq: 600, to: 1800}})],
  pyr_slam: [O({freq: 90, to: 26, dur: 0.8, gain: 0.7}), N({dur: 0.7, attack: 0.005, type: "lowpass", freq: 1500, to: 120, gain: 0.6, color: "brown"}), N({at: 0.05, dur: 0.4, type: "bandpass", freq: 2200, to: 700, q: 0.7, gain: 0.25}), bell(520, {at: 0.05, dur: 0.4, gain: 0.08})],
  pyr_swing: [N({dur: 0.3, attack: 0.08, type: "bandpass", freq: 500, to: 2500, q: 0.8, gain: 0.35}), O({type: "sawtooth", freq: 140, to: 320, dur: 0.25, gain: 0.1, filter: {type: "lowpass", freq: 800}}), bell(900, {at: 0.25, dur: 0.2, gain: 0.08})],
  pyr_geyser: [N({dur: 1, attack: 0.2, type: "lowpass", freq: 800, to: 2200, gain: 0.45, color: "brown"}), N({dur: 0.8, attack: 0.2, type: "highpass", freq: 2500, gain: 0.18}), O({freq: 60, to: 90, dur: 0.9, gain: 0.35, attack: 0.15})],
  pyr_surge: [N({dur: 1.2, attack: 0.4, type: "lowpass", freq: 300, to: 1400, gain: 0.5, color: "brown"}), O({type: "sawtooth", freq: 50, to: 100, dur: 1.2, gain: 0.2, attack: 0.4, filter: {type: "lowpass", freq: 250, to: 700}}), rep(6, 0.15, (i, at) => N({at: at + 0.2, dur: 0.05, type: "bandpass", freq: 2000 + i * 100, q: 3, gain: 0.12}))],
  pyr_wall: [N({dur: 0.8, attack: 0.1, type: "lowpass", freq: 1600, to: 400, gain: 0.5, color: "brown"}), O({type: "sawtooth", freq: 70, to: 55, dur: 0.7, gain: 0.15, filter: {type: "lowpass", freq: 300}}), rep(5, 0.1, (i, at) => N({at, dur: 0.04, type: "bandpass", freq: 2500, q: 3, gain: 0.12}))],
  pyr_sword: [bell(600, {dur: 0.7, gain: 0.22}), bell(940, {at: 0.02, dur: 0.6, gain: 0.12}), N({dur: 0.5, type: "bandpass", freq: 3000, to: 900, q: 0.8, gain: 0.2}), O({freq: 70, to: 35, dur: 0.4, gain: 0.35})],
  pyr_shield: [O({type: "sawtooth", freq: 110, to: 220, dur: 0.7, gain: 0.15, attack: 0.15, filter: {type: "lowpass", freq: 500, to: 2500}}), bell(1000, {at: 0.4, dur: 0.6, gain: 0.15}), N({dur: 0.6, attack: 0.2, type: "highpass", freq: 3500, gain: 0.1})],
};

/** Hollow Sovereign recipes. Keys: sov_slap sov_sweep sov_grasp sov_beam sov_stars sov_wisp sov_spiral sov_fan sov_eclipse. */
export const SOVEREIGN = {
  sov_slap: [O({freq: 90, to: 30, dur: 0.5, gain: 0.6}), N({dur: 0.3, attack: 0.005, type: "bandpass", freq: 1200, to: 300, q: 0.8, gain: 0.4}), bell(440, {at: 0.02, dur: 0.5, gain: 0.1})],
  sov_sweep: [N({dur: 0.6, attack: 0.15, type: "bandpass", freq: 400, to: 2500, q: 0.8, gain: 0.35}), O({freq: 220, to: 440, dur: 0.6, gain: 0.12, attack: 0.15, vibrato: {hz: 6, depth: 6}})],
  sov_grasp: [O({freq: 110, to: 55, dur: 0.9, gain: 0.25, attack: 0.15, vibrato: {hz: 5, depth: 6}}), O({type: "triangle", freq: 165, to: 82, dur: 0.9, gain: 0.12, attack: 0.15, detune: 8}), N({dur: 0.7, attack: 0.2, type: "lowpass", freq: 600, to: 200, gain: 0.3, color: "brown"})],
  sov_beam: [O({type: "sawtooth", freq: 165, dur: 0.8, gain: 0.14, attack: 0.1, filter: {type: "lowpass", freq: 1200, to: 3000}, vibrato: {hz: 10, depth: 5}}), O({freq: 660, to: 990, dur: 0.8, gain: 0.1, attack: 0.1}), O({freq: 82, dur: 0.8, gain: 0.3, attack: 0.1}), N({dur: 0.6, attack: 0.2, type: "highpass", freq: 5000, gain: 0.08})],
  sov_stars: [rep(6, 0.07, (i, at) => bell(1800 + i * 330, {at, dur: 0.4, gain: 0.1})), O({freq: 110, dur: 0.6, gain: 0.15, attack: 0.1})],
  sov_wisp: [O({freq: 700, to: 1100, dur: 0.5, gain: 0.12, attack: 0.1, vibrato: {hz: 8, depth: 30}}), N({dur: 0.4, attack: 0.1, type: "highpass", freq: 5000, gain: 0.08}), bell(1400, {at: 0.3, dur: 0.3, gain: 0.06})],
  sov_spiral: [seq([330, 392, 466, 554, 659, 784], 0.07, {type: "triangle", dur: 0.35, gain: 0.14}), N({dur: 0.5, attack: 0.1, type: "bandpass", freq: 800, to: 3000, q: 1, gain: 0.15})],
  sov_fan: rep(5, 0.06, (i, at) => [O({at, freq: 500 + i * 120, to: 300, dur: 0.12, gain: 0.12}), bell(1200 + i * 200, {at, dur: 0.12, gain: 0.07})]),
  sov_eclipse: [O({freq: 55, to: 28, dur: 2, gain: 0.5, attack: 0.4}), O({type: "sawtooth", freq: 110, to: 55, dur: 2, gain: 0.15, attack: 0.4, filter: {type: "lowpass", freq: 700, to: 150}}), seq([262, 311, 392], 0.35, {type: "triangle", dur: 1.4, gain: 0.1}), N({dur: 1.8, attack: 0.6, type: "bandpass", freq: 300, to: 100, q: 0.7, gain: 0.35, color: "brown"})],
};

export const BOSSES = {...BOSS_SHARED, ...VIGIL, ...TUNNELMAW, ...AMBERWING, ...RIMEHEART, ...GEARWRIGHT, ...PYRRHOS, ...SOVEREIGN};
