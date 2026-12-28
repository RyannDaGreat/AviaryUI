/**
 * Shared helpers for the surface songs of Penguin Voxel (comp287a): a song builder on top of the Penguin Beats demo
 * helpers (`apps/beats/src/demos/compose.js`). A song file builds a Penguin Beats project in plain Node (no DOM) and
 * `render.cjs` renders it offline in a browser, wraps the tail onto the head (a seamless loop), normalises and encodes Opus.
 *
 * Everything here is Pure function / Command (builds plain JSON; the only side effect is the id counter of project.js).
 */
import {createChannel, createEffect, PALETTE} from "../../../../beats/src/model/project.js";
import {barTicks, PPQ} from "../../../../beats/src/model/time.js";
import {
  chord, arrange, buildProject, insert, masterTrack, pattern, pitch, slotNotes, STEP,
} from "../../../../beats/src/demos/compose.js";

export {PALETTE, createEffect, PPQ, barTicks};
export * from "../../../../beats/src/demos/compose.js";

/** Chord roots as pitch-class names: `rootIn("Eb", 36)` moves the root into the octave starting at MIDI 36. */
const OCTAVE = 12;

/** A calm master: slow glue compressor, fast safety limiter, then the demos' loudness stage (gentler than the default, so dynamics survive). */
const GLUE = {threshold: -12, ratio: 2, attack: 0.03, release: 0.3, knee: 6};
const SAFETY = {threshold: -3, ratio: 20, attack: 0.001, release: 0.08, knee: 0};
const CALM_LOUDNESS = {threshold: -24, ratio: 1.5, makeup: 7};
/** A little air on the master: the Surge presets and the reverb are dark, the Penguin Beats ambient demo has its 6-16 kHz band 6 dB higher than the first renders of these songs. */
const AIR = {highGain: 2.5, highFreq: 6000};
/** The reverb return is cleaned before the tail: nothing below 200 Hz (mud) and nothing above 10 kHz (hiss). */
const REVERB_CLEAN = {lowCut: 200, highCut: 10000};
/** The echo return loses its low end so repeats do not build up under the bass. */
const ECHO_LOW_CUT = 400;

/**
 * Pure function. MIDI pitch of a chord root name ("Eb", "F#") moved into the octave that starts at `low`.
 *
 * Examples:
 *     >>> rootIn("G", pitch("C3"))   // 43 (G3 in app naming: C3 = 36)
 *     >>> rootIn("Eb", pitch("D3"))  // 39
 */
export const rootIn = (name, low) => low + ((pitch(`${name}0`) - low) % OCTAVE + OCTAVE) % OCTAVE;

/**
 * Pure function. An open voicing without semitone clashes: root, fifth, seventh and ninth in place, the third an octave up
 * (a minor chord drops its ninth for the same reason). Moved by octaves to sit nearest `center`.
 *
 * Examples:
 *     >>> openVoicing("G", "maj7", pitch("E5"))  // [55, 62, 66, 71]  (G D F# B)
 *     >>> openVoicing("D", "maj", pitch("E5"))   // [62, 69, 78]      (D A F#)
 */
export function openVoicing(name, quality, center) {
  const [base, third, ...others] = chord(`${name}0`, quality);
  const upper = quality.startsWith("min") ? others.filter(tone => tone - base < OCTAVE) : others;
  const tones = [base, ...upper, third + OCTAVE].sort((a, b) => a - b);
  const mean = tones.reduce((sum, tone) => sum + tone, 0) / tones.length;
  const shift = OCTAVE * Math.round((center - mean) / OCTAVE);
  return tones.map(tone => tone + shift);
}

/** Pure function. The chords of a progression ([root, quality] pairs) as open voicings around `center`. */
export const voicings = (prog, center) => prog.map(([name, quality]) => openVoicing(name, quality, center));

/** Pure function. Chord roots of a progression in the octave from `low`. */
export const roots = (prog, low) => prog.map(([name]) => rootIn(name, low));

/**
 * Pure function. Sustained chords: one note set per slot held `slotTicks` plus `overlap` (chords cross-fade).
 *
 * Examples:
 *     >>> holds([[60, 64]], 384, 0.6, 48).map(n => [n.tick, n.dur])  // [[0, 432], [0, 432]]
 */
export const holds = (sets, slotTicks, vel, overlap = 2 * STEP) => slotNotes(sets, slotTicks, [{tick: 0, dur: slotTicks + overlap, vel}]);

/** Pure function. A sound filter spec for one mixer bus, written as plain options. See `SongBuilder.bus`. */
function busEffects({lowCut, highCut, eq, filter, chorus, crush, comp, pump}) {
  const effects = [];
  if (lowCut || highCut || eq) effects.push(createEffect("eq", {...(lowCut && {lowCut}), ...(highCut && {highCut}), ...eq}));
  if (filter) effects.push(createEffect("filter", {filterType: "lowpass", resonance: 1, ...filter}));
  if (chorus) effects.push(createEffect("chorus", chorus));
  if (crush) effects.push(createEffect("distortion", {mode: "crush", bits: 12, downsample: 2, mix: 0.2, ...crush}));
  if (comp) effects.push(createEffect("compressor", {threshold: -22, ratio: 3, attack: 0.02, release: 0.25, ...comp}));
  if (pump) effects.push(createEffect("compressor", {threshold: -34, ratio: 3, attack: 0.005, release: 0.25, knee: 6, sidechain: pump.id}));
  return effects;
}

/** Builds one project: mixer buses, channels, and the final arrangement. */
export class SongBuilder {
  /**
   * Command. Make the builder with its reverb and echo returns.
   *
   * @param {object} options - name, bpm, swing (0..1), timeSig ({num, den}), reverb ({decay, predelay, damping, volume}),
   *   delay ({time, feedback, tone, volume, toReverb}), loudness (compressor params merged over CALM_LOUDNESS), masterVolume
   */
  constructor({name, bpm, swing = 0, timeSig = {num: 4, den: 4}, reverb = {}, delay = {}, loudness = {}, masterVolume = 0.8}) {
    Object.assign(this, {name, bpm, swing, timeSig, bar: barTicks(timeSig), mixer: [], channels: [], colorIndex: 0, masterVolume, loudness});
    this.reverb = insert("Reverb", PALETTE[9], [createEffect("eq", REVERB_CLEAN),
      createEffect("reverb", {decay: reverb.decay ?? 4, predelay: reverb.predelay ?? 0.04, damping: reverb.damping ?? 5500, mix: 1})], {volume: reverb.volume ?? 0.6});
    this.delay = insert("Echo", PALETTE[9], [createEffect("delay", {time: delay.time ?? "1/4d", feedback: delay.feedback ?? 0.4, pingpong: true, tone: delay.tone ?? 3500, mix: 1}),
      createEffect("eq", {lowCut: ECHO_LOW_CUT})], {volume: delay.volume ?? 0.4, sends: [[this.reverb, delay.toReverb ?? 0.3]]});
  }

  /**
   * Command. A mixer bus (insert) with its effects and sends; kept in the mixer in creation order.
   *
   * @param {string} name
   * @param {object} spec - volume, pan, reverb and delay (send amounts), lowCut, highCut, eq ({lowGain, ...}), filter ({cutoff, lfoSync, lfoDepth, resonance}),
   *   chorus ({rate, depth, mix}), crush, comp, pump (a bus: sidechain key)
   * @returns the bus
   */
  bus(name, {volume = 0.7, pan = 0, reverb = 0, delay = 0, ...effects} = {}) {
    const sends = [];
    if (reverb) sends.push([this.reverb, reverb]);
    if (delay) sends.push([this.delay, delay]);
    const made = insert(name, PALETTE[this.colorIndex++ % PALETTE.length], busEffects(effects), {volume, pan, sends});
    this.mixer.push(made);
    return made;
  }

  /** Command. A channel on `bus` (a bus from `bus()` or a spec object that makes one named like the channel). */
  add(channel, bus) { channel.mixer = bus.id; channel.color = bus.color; this.channels.push(channel); return channel; }

  /** Command. A WebSurge (Surge XT) preset channel: `surge("Pad", "Pads/Ghost Pad", bus, {gain})`. Factory presets only. */
  surge(role, preset, bus, params = {}) {
    return this.add(createChannel(`${role}: ${preset.split("/").at(-1)}`, "websurge", {patch: `Factory/${preset}`, octave: 0, gain: 0.8, ...params}), bus);
  }

  /** Command. A subtractive synth channel. */
  synth(name, params, bus) { return this.add(createChannel(name, "synth", params), bus); }

  /** Command. An FM synth channel. */
  fm(name, params, bus) { return this.add(createChannel(name, "fm", params), bus); }

  /** Command. A kit sample channel (see KIT_SAMPLES in specs.js). */
  drum(name, sample, bus, params = {}) { return this.add(createChannel(name, "sampler", {sample, ...params}), bus); }

  /** Pure function (apart from ids). A pattern of `bars` bars of this song's time signature. */
  pattern(name, bars, parts) { return pattern(name, bars, PALETTE[this.colorIndex % PALETTE.length], parts, this.bar); }

  /** Pure function. The master track of this song: low cut, glue, safety limiter, gentle loudness. */
  master(extra = []) {
    return masterTrack([createEffect("eq", {lowCut: 25, ...AIR}), ...extra, createEffect("compressor", GLUE), createEffect("compressor", SAFETY)], this.masterVolume, {...CALM_LOUDNESS, ...this.loudness});
  }

  /**
   * Command. The finished project. `sections` are {name, bars, play: {row: item}} as in compose.js `arrange`; rows are
   * made from the keys in order of first use (a key that names an automation row is fine too).
   */
  finish(sections, master = this.master()) {
    const names = [...new Set(sections.flatMap(section => Object.keys(section.play)))];
    const rows = names.map((rowName, index) => ({name: rowName, color: PALETTE[index % PALETTE.length]}));
    const mixer = [master, ...this.mixer, this.reverb, this.delay];
    return buildProject({name: this.name, bpm: this.bpm, swing: this.swing, timeSig: this.timeSig, channels: this.channels, mixer, arrangement: arrange(sections, rows, this.bar)});
  }
}
