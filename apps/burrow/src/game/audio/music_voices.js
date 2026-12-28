/**
 * Music instruments built from the synth blocks. A pitched instrument is `(v, hz, dur, vel)`: play a note of `dur` seconds at `hz` with
 * velocity `vel` (0..1) into the voice `v` (see synth.js). A percussion instrument is `(v, vel)`.
 * All timbres are soft on purpose (lowpass filters, slow attacks, no hard square waves) so the music stays under the effects.
 */
import {O, N, bell, play, osc, lfo} from "./synth.js";

const BUZZ_HZ = 22, BUZZ_TAIL = 0.3;  // amberhive buzz: tremolo rate, and seconds the tremolo outlasts the note
const DETUNE_CENTS = 7;  // pad voices are detuned by this many cents either way for a slow chorus

/**
 * Pure function. Layer specs for a sustained pad: two detuned saws through a lowpass plus a triangle body.
 * @example padLayers(220, 2, 1, 900, 0.35).length // 3
 */
export const padLayers = (hz, dur, vel, cutoff, attackShare) => {
  const attack = Math.min(1.2, dur * attackShare), common = {dur, attack, release: Math.min(1.5, dur * 0.6), env: "swell"};
  const tone = {type: "sawtooth", filter: {type: "lowpass", freq: cutoff, q: 0.4}, ...common};
  return [O({...tone, freq: hz, detune: -DETUNE_CENTS, gain: 0.05 * vel}), O({...tone, freq: hz, detune: DETUNE_CENTS, gain: 0.05 * vel}), O({...common, type: "triangle", freq: hz, gain: 0.1 * vel})];
};

/** Commands, by name: (v, hz, dur, vel) plays a note into the voice. */
export const NOTE_INSTRUMENTS = {
  pad: (v, hz, dur, vel) => play(v, padLayers(hz, dur, vel, 900, 0.35)),
  airpad: (v, hz, dur, vel) => play(v, padLayers(hz, dur, vel, 2400, 0.5)),
  strings: (v, hz, dur, vel) => play(v, [
    O({type: "sawtooth", freq: hz, dur, attack: Math.min(0.4, dur * 0.3), release: 0.4, env: "swell", gain: 0.07 * vel, detune: -DETUNE_CENTS, filter: {type: "lowpass", freq: 2200, q: 0.5}, vibrato: {hz: 5.5, depth: hz * 0.004}}),
    O({type: "sawtooth", freq: hz, dur, attack: Math.min(0.4, dur * 0.3), release: 0.4, env: "swell", gain: 0.07 * vel, detune: DETUNE_CENTS, filter: {type: "lowpass", freq: 2200, q: 0.5}}),
  ]),
  drone: (v, hz, dur, vel) => play(v, [
    O({type: "sawtooth", freq: hz, dur, attack: 1.5, release: 1.5, env: "swell", gain: 0.09 * vel, filter: {type: "lowpass", freq: 260, q: 2}, vibrato: {hz: 0.4, depth: hz * 0.01}}),
    O({type: "sawtooth", freq: hz * 1.005, dur, attack: 1.5, release: 1.5, env: "swell", gain: 0.07 * vel, filter: {type: "lowpass", freq: 220, q: 2}}),
    O({freq: hz / 2, dur, attack: 1.5, release: 1.5, env: "swell", gain: 0.16 * vel}),
  ]),
  choir: (v, hz, dur, vel) => play(v, [
    O({type: "sawtooth", freq: hz, dur, attack: Math.min(0.6, dur * 0.4), release: 0.7, env: "swell", gain: 0.08 * vel, filter: {type: "bandpass", freq: 800, q: 4}, vibrato: {hz: 5, depth: hz * 0.005}}),
    O({type: "sawtooth", freq: hz, dur, attack: Math.min(0.6, dur * 0.4), release: 0.7, env: "swell", gain: 0.06 * vel, filter: {type: "bandpass", freq: 1250, q: 5}, detune: 6}),
  ]),
  pluck: (v, hz, dur, vel) => play(v, [
    O({type: "triangle", freq: hz, dur: Math.min(0.7, dur + 0.2), gain: 0.22 * vel, attack: 0.004, filter: {type: "lowpass", freq: hz * 5, to: hz * 1.5}}),
    O({freq: hz * 2, dur: 0.15, gain: 0.06 * vel}),
  ]),
  harp: (v, hz, dur, vel) => play(v, [
    O({freq: hz, dur: Math.min(1.4, dur + 0.5), gain: 0.2 * vel, attack: 0.004}),
    O({type: "triangle", freq: hz * 2, dur: 0.5, gain: 0.07 * vel}), O({freq: hz * 3, dur: 0.2, gain: 0.03 * vel}),
  ]),
  bell: (v, hz, dur, vel) => play(v, bell(hz, {dur: Math.min(1.8, dur + 0.8), gain: 0.16 * vel})),
  glock: (v, hz, dur, vel) => play(v, bell(hz * 2, {dur: Math.min(1.2, dur + 0.5), gain: 0.1 * vel})),
  marimba: (v, hz, dur, vel) => play(v, [O({freq: hz, dur: 0.35, gain: 0.26 * vel, attack: 0.002}), O({freq: hz * 4, dur: 0.07, gain: 0.08 * vel})]),
  flute: (v, hz, dur, vel) => play(v, [
    O({freq: hz, dur, attack: 0.07, release: 0.2, env: "swell", gain: 0.17 * vel, vibrato: {hz: 5, depth: hz * 0.006}}),
    O({freq: hz * 2, dur, attack: 0.07, release: 0.2, env: "swell", gain: 0.03 * vel}), N({dur: 0.12, attack: 0.03, type: "bandpass", freq: hz * 3, q: 3, gain: 0.04 * vel}),
  ]),
  reed: (v, hz, dur, vel) => play(v, [
    O({type: "sawtooth", freq: hz, dur, attack: 0.05, release: 0.15, env: "swell", gain: 0.08 * vel, filter: {type: "bandpass", freq: hz * 3, q: 2}, vibrato: {hz: 5.5, depth: hz * 0.008}}),
    O({freq: hz, dur, attack: 0.05, release: 0.15, env: "swell", gain: 0.08 * vel}),
  ]),
  horn: (v, hz, dur, vel) => play(v, [
    O({type: "sawtooth", freq: hz, dur, attack: 0.08, release: 0.25, env: "swell", gain: 0.12 * vel, filter: {type: "lowpass", freq: 900, q: 1}}),
    O({type: "sawtooth", freq: hz, dur, attack: 0.08, release: 0.25, env: "swell", gain: 0.08 * vel, detune: 8, filter: {type: "lowpass", freq: 700}}),
  ]),
  buzz: (v, hz, dur, vel) => {
    const {gain} = osc(v, O({type: "sawtooth", freq: hz, dur, attack: 0.04, release: 0.15, env: "swell", gain: 0.1 * vel, filter: {type: "lowpass", freq: 1600, q: 2}}));
    lfo(v, gain.gain, {hz: BUZZ_HZ, depth: 0.05 * vel, from: v.t, until: v.t + dur + BUZZ_TAIL});
  },
  bass: (v, hz, dur, vel) => play(v, [
    O({freq: hz, dur: dur + 0.1, gain: 0.5 * vel, attack: 0.01, env: "swell", release: 0.15}),
    O({type: "triangle", freq: hz * 2, dur: dur + 0.1, gain: 0.1 * vel, attack: 0.01, env: "swell", release: 0.15, filter: {type: "lowpass", freq: 500}}),
  ]),
  growl: (v, hz, dur, vel) => play(v, [
    O({type: "sawtooth", freq: hz, dur, attack: 0.02, release: 0.2, env: "swell", gain: 0.2 * vel, filter: {type: "lowpass", freq: 320, to: 180, q: 4}}),
    O({freq: hz / 2, dur, attack: 0.02, release: 0.2, env: "swell", gain: 0.35 * vel}),
  ]),
};

/** Commands, by name: (v, vel) plays a hit into the voice. */
export const PERC_INSTRUMENTS = {
  kick: (v, vel) => play(v, [O({freq: 140, to: 45, dur: 0.16, gain: 0.6 * vel}), N({dur: 0.02, type: "lowpass", freq: 1500, gain: 0.2 * vel})]),
  taiko: (v, vel) => play(v, [O({freq: 110, to: 52, dur: 0.45, gain: 0.7 * vel}), N({dur: 0.15, type: "lowpass", freq: 700, gain: 0.25 * vel, color: "brown"})]),
  tom: (v, vel) => play(v, [O({freq: 190, to: 95, dur: 0.25, gain: 0.45 * vel}), N({dur: 0.04, type: "bandpass", freq: 900, gain: 0.1 * vel})]),
  snare: (v, vel) => play(v, [N({dur: 0.13, type: "bandpass", freq: 1900, q: 0.8, gain: 0.3 * vel}), O({freq: 210, to: 130, dur: 0.08, gain: 0.2 * vel})]),
  march: (v, vel) => play(v, [N({dur: 0.07, type: "bandpass", freq: 2600, q: 1.2, gain: 0.3 * vel}), N({at: 0.045, dur: 0.06, type: "bandpass", freq: 2600, q: 1.2, gain: 0.2 * vel}), O({freq: 220, to: 160, dur: 0.05, gain: 0.12 * vel})]),
  clap: (v, vel) => play(v, [0, 0.012, 0.026].map(at => N({at, dur: 0.05, type: "bandpass", freq: 1500, q: 0.9, gain: 0.18 * vel}))),
  hat: (v, vel) => play(v, [N({dur: 0.04, type: "highpass", freq: 8000, gain: 0.1 * vel})]),
  openhat: (v, vel) => play(v, [N({dur: 0.18, type: "highpass", freq: 7000, gain: 0.08 * vel})]),
  shaker: (v, vel) => play(v, [N({dur: 0.06, attack: 0.02, type: "bandpass", freq: 6000, q: 0.8, gain: 0.09 * vel})]),
  wood: (v, vel) => play(v, [O({freq: 880, dur: 0.05, gain: 0.2 * vel}), N({dur: 0.02, type: "bandpass", freq: 2500, q: 3, gain: 0.08 * vel})]),
  tick: (v, vel) => play(v, [O({type: "triangle", freq: 1500, dur: 0.02, gain: 0.12 * vel})]),
  anvil: (v, vel) => play(v, [bell(620, {dur: 0.45, gain: 0.16 * vel}), N({dur: 0.02, type: "highpass", freq: 4000, gain: 0.1 * vel})]),
  cymbal: (v, vel) => play(v, [N({dur: 1.4, attack: 0.01, type: "highpass", freq: 5000, gain: 0.07 * vel})]),
  doumbek: (v, vel) => play(v, [O({freq: 260, to: 150, dur: 0.12, gain: 0.35 * vel}), N({dur: 0.03, type: "bandpass", freq: 1800, q: 2, gain: 0.1 * vel})]),
};
