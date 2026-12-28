/**
 * Shared kit for the underground and castle songs (cave, deep, crystal, mushroom, castle, dungeon, glassCity, mountain, age).
 * Songs are written with the Penguin Beats composition helpers (apps/beats/src/demos/compose.js) and the built-in synth, FM and
 * drum kit only, so a song renders in the Beats app's offline renderer with nothing else to load.
 *
 * What is here: voice recipes (synth/FM parameter sets), the two shared send returns (long reverb, ping-pong echo), the master
 * chain, a bus-per-voice helper, open voicings, and the playlist-row helper. Every song module exports `META` and `build()`.
 */
import {createChannel, createEffect, PALETTE} from "../../../beats/src/model/project.js";
import {chord, pitch, insert, masterTrack, arrange, buildProject, STEP} from "../../../beats/src/demos/compose.js";

export * from "../../../beats/src/demos/compose.js";
export {createChannel, createEffect, PALETTE};

/** Ticks a held pad note runs into the next bar so chords cross-fade. */
export const PAD_OVERLAP = 2 * STEP;
/** Ticks of timing drift of humanized notes. */
export const DRIFT = 3;

/**
 * Pure function. Open voicing: root, fifth, seventh and ninth in place, the third an octave up, so no two voices sit a semitone
 * apart. A minor chord drops its ninth for the same reason. The voicing moves by octaves to sit nearest `center`.
 *
 * Args:
 *     name (string): root name without octave ("D", "Bb")
 *     quality (string): a CHORDS key of compose.js
 *     center (number): MIDI pitch of the register
 *
 * Returns:
 *     number[]: MIDI pitches, lowest first
 *
 * Examples:
 *     >>> openVoicing("G", "maj7", pitch("E5"))  // [55, 62, 66, 71]
 *     >>> openVoicing("D", "min7", pitch("E5"))  // [62, 69, 72, 76]
 */
export function openVoicing(name, quality, center) {
  const [base, third, ...others] = chord(`${name}0`, quality);
  const upper = quality.startsWith("min") ? others.filter(tone => tone - base < 12) : others;
  const tones = [base, ...upper, third + 12].sort((a, b) => a - b);
  const mean = tones.reduce((sum, tone) => sum + tone, 0) / tones.length;
  const shift = 12 * Math.round((center - mean) / 12);
  return tones.map(tone => tone + shift);
}

/**
 * Pure function. Open voicings of a progression around one register.
 *
 * Examples:
 *     >>> voicings([["D", "maj"], ["A", "maj"]], pitch("E5"))  // [[62, 69, 78], [57, 64, 73]]
 */
export const voicings = (progression, center) => progression.map(([name, quality]) => openVoicing(name, quality, center));

/**
 * Pure function. MIDI pitch of a chord root moved into the octave starting at `low`.
 *
 * Examples:
 *     >>> rootIn("G", pitch("D3"))   // 43
 *     >>> rootIn("Eb", pitch("D3"))  // 39
 */
export const rootIn = (name, low) => low + ((pitch(`${name}0`) - low) % 12 + 12) % 12;

/**
 * Pure function. Roots of a progression in the octave from `low`.
 *
 * Examples:
 *     >>> roots([["G", "min"], ["Eb", "maj"]], pitch("D3"))  // [43, 39]
 */
export const roots = (progression, low) => progression.map(([name]) => rootIn(name, low));

/** Voice recipes: params of the built-in synth ("synth") and FM ("fm") instruments. A song spreads one over its own overrides. */
export const VOICE = {
  padSaw: ["synth", {wave1: "saw", wave2: "saw", osc2Detune: 12, unison: 5, spread: 28, cutoff: 1200, resonance: 0.8, filterEnv: 0.8, keyTrack: 0.4,
    fA: 3, fD: 3, fS: 0.7, fR: 3, aA: 2.5, aD: 2, aS: 0.9, aR: 3.5, lfoRate: 0.12, lfoCutoff: 0.3, gain: 0.22}],
  padGlass: ["synth", {wave1: "triangle", wave2: "sine", osc2Semi: 12, osc2Detune: 9, oscMix: 0.5, unison: 3, spread: 22, cutoff: 5000, resonance: 0.6, filterEnv: 0,
    keyTrack: 0.5, aA: 3, aD: 1, aS: 0.9, aR: 4, lfoRate: 0.2, lfoPitch: 6, gain: 0.25}],
  padFm: ["fm", {algorithm: "stack", ratio1: 1, ratio2: 1, ratio3: 2, index2: 1.5, index3: 0.5, feedback: 0.1, mA: 0.6, mD: 0.8, mS: 0.7, mR: 1,
    aA: 1.5, aD: 0.8, aS: 0.8, aR: 3, lfoPitch: 4, gain: 0.25}],
  drone: ["synth", {wave1: "saw", wave2: "saw", osc2Detune: 9, unison: 3, spread: 14, sub: 0.5, cutoff: 260, resonance: 0.9, filterEnv: 0.4, keyTrack: 0.2,
    fA: 5, fD: 4, fS: 0.8, fR: 4, aA: 4, aD: 2, aS: 1, aR: 5, lfoRate: 0.07, lfoCutoff: 0.5, gain: 0.3}],
  wind: ["synth", {wave1: "triangle", wave2: "sine", oscMix: 0.3, noise: 0.7, filterType: "bandpass", cutoff: 800, resonance: 3, filterEnv: 3, keyTrack: 0.3,
    fA: 2.5, fD: 1, fS: 0.5, fR: 1.5, aA: 1.5, aD: 1, aS: 0.9, aR: 1.5, lfoRate: 0.15, lfoCutoff: 0.8, gain: 0.35}],
  sub: ["synth", {wave1: "sine", wave2: "triangle", oscMix: 0.2, sub: 0.4, cutoff: 500, resonance: 0.7, filterEnv: 0, keyTrack: 0, aA: 0.01, aD: 0.3, aS: 0.9,
    aR: 0.25, mono: true, glide: 0.03, gain: 0.5}],
  bell: ["fm", {algorithm: "parallel", ratio1: 1, ratio2: 3.5, ratio3: 5.2, index2: 3, index3: 1.5, mA: 0.001, mD: 1.2, mS: 0, mR: 1,
    aA: 0.001, aD: 2.5, aS: 0, aR: 1.5, gain: 0.4}],
  tine: ["fm", {algorithm: "pair", ratio1: 1, ratio2: 7, ratio3: 3, index2: 2, index3: 1.2, mA: 0.001, mD: 0.12, mS: 0, mR: 0.1,
    aA: 0.001, aD: 0.5, aS: 0, aR: 0.2, gain: 0.4}],
  marimba: ["fm", {algorithm: "parallel", ratio1: 1, ratio2: 4, ratio3: 10, index2: 1.6, index3: 0.6, mA: 0.001, mD: 0.08, mS: 0, mR: 0.1,
    aA: 0.001, aD: 0.35, aS: 0, aR: 0.15, gain: 0.5}],
  epiano: ["fm", {algorithm: "parallel", ratio1: 1, ratio2: 14, ratio3: 1, index2: 1.2, index3: 1.5, feedback: 0, mA: 0.001, mD: 0.25, mS: 0.1, mR: 0.2,
    aA: 0.002, aD: 1.4, aS: 0.15, aR: 0.35, gain: 0.45}],
  organ: ["fm", {algorithm: "parallel", ratio1: 1, ratio2: 2, ratio3: 4, index2: 0.6, index3: 0.4, mA: 0.01, mD: 0.1, mS: 1, mR: 0.08,
    aA: 0.04, aD: 0.1, aS: 1, aR: 0.25, gain: 0.3}],
  harp: ["fm", {algorithm: "pair", ratio1: 1, ratio2: 7, ratio3: 3, index2: 1.8, index3: 1, mA: 0.001, mD: 0.12, mS: 0, mR: 0.1,
    aA: 0.001, aD: 0.9, aS: 0, aR: 0.4, gain: 0.4}],
  flute: ["synth", {wave1: "triangle", wave2: "sine", oscMix: 0.3, osc2Semi: 12, noise: 0.06, cutoff: 3800, resonance: 0.6, filterEnv: 0.3, keyTrack: 0.6,
    fA: 0.1, fD: 0.3, fS: 0.7, aA: 0.1, aD: 0.2, aS: 0.85, aR: 0.35, lfoRate: 5, lfoPitch: 12, mono: true, glide: 0.04, gain: 0.4}],
  strings: ["synth", {wave1: "saw", wave2: "saw", osc2Detune: 8, unison: 5, spread: 18, cutoff: 2800, resonance: 0.7, filterEnv: 0, keyTrack: 0.5,
    aA: 0.35, aD: 0.5, aS: 0.9, aR: 0.6, lfoRate: 5.5, lfoPitch: 4, gain: 0.28}],
  brass: ["synth", {wave1: "saw", wave2: "saw", osc2Detune: 6, unison: 3, spread: 15, cutoff: 700, resonance: 1.5, filterEnv: 3, keyTrack: 0.5,
    fA: 0.5, fD: 0.8, fS: 0.7, fR: 0.4, aA: 0.35, aD: 0.4, aS: 0.85, aR: 0.5, lfoRate: 5, lfoPitch: 5, gain: 0.3}],
  choir: ["fm", {algorithm: "stack", ratio1: 1, ratio2: 1, ratio3: 2, index2: 1.5, index3: 0.5, feedback: 0.1, mA: 0.6, mD: 0.8, mS: 0.7, mR: 1,
    aA: 0.5, aD: 0.8, aS: 0.8, aR: 1.2, lfoPitch: 4, gain: 0.28}],
  pluck: ["synth", {wave1: "saw", wave2: "square", oscMix: 0.3, osc2Semi: 12, unison: 2, spread: 10, cutoff: 900, resonance: 2, filterEnv: 3.5, keyTrack: 0.6,
    fD: 0.18, fS: 0, aD: 0.3, aS: 0, aR: 0.2, gain: 0.45}],
};

/**
 * Pure function (apart from the id). A synth or FM channel from a voice recipe.
 *
 * Examples:
 *     >>> voice("Pad", "padSaw", bus, {cutoff: 900}).instrument.type  // "synth"
 */
export function voice(name, recipe, bus, over = {}) {
  const [type, params] = VOICE[recipe];
  return createChannel(name, type, {...params, ...over}, {color: bus.color, mixer: bus.id});
}

/**
 * Pure function (apart from the id). A sampler channel playing one sound of the built-in kit.
 *
 * Examples:
 *     >>> drum("Kick", "kick-deep", bus).instrument.params.sample  // "kick-deep"
 */
export const drum = (name, sample, bus, extra = {}) => createChannel(name, "sampler", {sample, ...extra}, {color: bus.color, mixer: bus.id});

/**
 * Pure function (apart from ids). The two shared send returns of every song: a long reverb and a ping-pong echo that feeds it.
 *
 * Args:
 *     decay (number): reverb seconds; time (string): echo length as a note value; feedback (number); levels: {reverb, echo}
 *
 * Returns:
 *     {reverb, echo}: mixer tracks (put them last in the mixer)
 */
export function spaces({decay = 7, damping = 5000, time = "1/4d", feedback = 0.5, tone = 3000, reverbLevel = 0.7, echoLevel = 0.45, echoToReverb = 0.3} = {}) {
  const reverb = insert("Big reverb", PALETTE[9], [createEffect("eq", {lowCut: 200, highCut: 8000}),
    createEffect("reverb", {decay, predelay: 0.05, damping, mix: 1})], {volume: reverbLevel});
  const echo = insert("Echo", PALETTE[9], [createEffect("delay", {time, feedback, pingpong: true, tone, mix: 1}), createEffect("eq", {lowCut: 400})],
    {volume: echoLevel, sends: [[reverb, echoToReverb]]});
  return {reverb, echo};
}

/** The loudness stage of the master for these songs: gentle (ratio 1.8), so quiet sections stay clearly under the full ones; the shipped level is set later by finish.py. */
const GENTLE_LOUDNESS = {threshold: -30, ratio: 1.8, makeup: 10};

/**
 * Pure function (apart from ids). The master track: low cut, one slow glue compressor, then the gentle loudness stage (compose.js
 * `masterTrack`). No fast brickwall: the engine's own safety limiter catches strays and finish.py holds the true peak.
 *
 * Examples:
 *     >>> master(0.8).id  // "master"
 */
export const master = (volume = 0.8, loudness = {}) => masterTrack([
  createEffect("eq", {lowCut: 25}),
  createEffect("compressor", {threshold: -14, ratio: 2, attack: 0.03, release: 0.4, knee: 8}),
], volume, {...GENTLE_LOUDNESS, ...loudness});

/**
 * Pure function (apart from ids). A mixer bus for one voice: low cut, optional extra effects, sends into the returns.
 *
 * Args:
 *     name (string), color (string)
 *     options.volume, options.pan, options.lowCut, options.highCut (Hz), options.effects (createEffect list, after the EQ),
 *     options.reverb and options.echo (send amounts), spaces ({reverb, echo})
 *
 * Examples:
 *     >>> voiceBus("Pad", color, space, {reverb: 0.4}).sends.length  // 1
 */
export function voiceBus(name, color, space, {volume = 0.7, pan = 0, lowCut = 100, highCut = 20000, effects = [], reverb = 0, echo = 0} = {}) {
  const sends = [[space.reverb, reverb], [space.echo, echo]].filter(([, amount]) => amount > 0);
  return insert(name, color, [createEffect("eq", {lowCut, highCut}), ...effects], {volume, pan, sends});
}

/**
 * Pure function. Playlist rows for the names a song's sections use, in order of first appearance.
 *
 * Examples:
 *     >>> rowsOf([{play: {Pad: 1, Bell: 2}}, {play: {Bell: 3, Sub: 4}}], {}).map(r => r.name)  // ["Pad", "Bell", "Sub"]
 */
export function rowsOf(sections, colors, fallback = PALETTE[9]) {
  const names = [...new Set(sections.flatMap(section => Object.keys(section.play)))];
  return names.map(name => ({name, color: colors[name] ?? fallback}));
}

/**
 * Pure function (apart from ids). The song project from its parts, rows derived from the sections.
 *
 * Args:
 *     meta: {title, bpm, swing}; channels; mixer (master first); sections (compose.js `arrange` sections); colors ({row: color})
 */
export function project(meta, channels, mixer, sections, colors = {}) {
  return buildProject({name: meta.title, bpm: meta.bpm, swing: meta.swing ?? 0, channels, mixer, arrangement: arrange(sections, rowsOf(sections, colors))});
}

