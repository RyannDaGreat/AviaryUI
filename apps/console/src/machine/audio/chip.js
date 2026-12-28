// FLOE-8 chip: a 4-voice synthesiser with an SFX player and a tracker sequencer. Pure JS: no DOM, no Web Audio, runs in
// Node, in an AudioWorklet (worklet.js) and on the main thread (audio.js fallback). Machine numbers: ../spec.js.
//
// PUBLIC API (stable: the SFX editor, tracker UI, Lua runtime, audio.js and wav.js call exactly these)
//   const chip = new Chip(sampleRate)
//   chip.load({sfx, instruments, patterns, songs})   copies and validates (throws on bad data); safe while playing
//   chip.playSfx(id, channel = -1, offset = 0)       channel -1 = auto; offset = first step
//   chip.stopSfx(id = -1)                            -1 = every SFX; PREVIEW_SFX_ID = the preview
//   chip.previewSfx(sfxObject, channel = -1, offset = 0)  plays an SFX that is not in the cart (id PREVIEW_SFX_ID)
//   chip.playSong(id, orderIndex = 0)                loops to song.loop
//   chip.stopSong()
//   chip.previewPattern(patternId, row = 0, bpm = 120)    loops one pattern (status().song.id = -1)
//   chip.playPatternRow(patternId, row, bpm = 120)   plays one row once, then releases (tracker audition)
//   chip.playNote(channel, midi, instrument, durationTicks)  durationTicks <= 0 holds until releaseNote
//   chip.releaseNote(channel)                        starts the release of a held playNote
//   chip.stopChannel(channel)                        silences the SFX or note on a channel and cuts its music note
//   chip.stopAll()
//   chip.setVolume(volume)                           master volume, 0..1 (smoothed)
//   chip.render(left, right, frames)                 fills two Float32Arrays (stereo), peak always < 1
//   chip.status() -> {song: {id, order, pattern, row} | null,
//                     channels: [{sfx, step, note, active}] (sfx: id, PREVIEW_SFX_ID or -1; step: -1 if no SFX;
//                                note: sounding MIDI pitch, fractional in slides, -1 if silent),
//                     scope: [Float32Array(SCOPE_SIZE)] per channel, oldest sample first}
//   CHIP_METHODS: the method names that worklet.js / audio.js forward
//
// SPEC DECISIONS (the README leaves these open; decided here)
//   - SFX volume 0-7 is linear, 7 = full; a step with volume 0 is a rest. Without a loop an SFX ends after its last
//     audible step. Loop: when loopEnd > loopStart, steps loopStart .. loopEnd-1 repeat (loopEnd is exclusive) until
//     stopped; an offset at or past loopEnd plays on to the end without looping.
//   - SFX effects, p = progress through the step 0..1: slide = pitch glides linearly from the previously played step's
//     pitch; vibrato = ±0.5 semitone at 6 Hz; drop = frequency falls linearly to 0; swell = volume 0 -> full; fade =
//     full -> 0; trill = alternates every 4 ticks with the pitch of the next step to play; echo = the note sounds, then
//     restarts at half volume halfway through the step, each half decaying to 25%.
//   - Playing an SFX that is already playing, with channel -1, restarts it on its channel (no pile-up of copies).
//     When all four channels hold SFX or notes, auto picks the one that started longest ago.
//   - playNote uses the same per-channel layer as SFX (so it mutes music on that channel too).
//   - Instrument values: attack/decay/release v -> v*v*8 ms (envelopeSeconds in dsp.js), for a full 0..1 swing;
//     sustain v/15; volume v/15; vibrato depth v/8 semitones; vibrato speed s -> 0.5 + 0.75*s Hz; sweep s/16 semitones
//     per tick (the same unit as the tracker slides).
//   - Tracker: a note with effect P while the channel sounds glides there without retriggering; the glide continues on
//     later rows until it arrives (P 00 keeps the last speed). U and D change the pitch for the rest of the note. F
//     slides smoothly through the row and keeps the volume for the rest of the note. V xy: speed x -> 0.5 + 0.75*x Hz,
//     depth y/8 semitones, only on its row. A cycles per tick from the row start. C 00 cuts at once. T 00 is ignored
//     (a tempo of 0 would stop time). Tempo set by T lasts until the song is played again. A cell volume without a
//     note sets the channel volume. A retriggered note restarts its attack from the current level (no click).
//   - Notes and SFX start and stop with a ~1.5 ms gain ramp, so attack 0 is "as fast as click-free allows".

import {
  CHANNELS, SFX_STEPS, SFX_COUNT, SFX_BASE_MIDI, SFX_VOLUMES, SFX_EFFECTS, WAVES, TICK_HZ, INSTRUMENT_COUNT,
  PATTERN_COUNT, PATTERN_ROWS, SONG_COUNT, ROWS_PER_BEAT, NOTE_OFF, NOTE_MAX, NOTE_BASE_MIDI, TRACKER_EFFECTS, midiToHz,
} from "../spec.js";
import {Oscillator, Envelope, MasterFilter, WAVE, WAVE_GAIN, softClip, onePoleCoefficient} from "./dsp.js";

export const PREVIEW_SFX_ID = -2;  // status().channels[i].sfx while previewSfx plays
export const SCOPE_SIZE = 256;  // samples per channel in status().scope (~5 ms at 48 kHz: a few cycles of a mid note)
export const DEFAULT_BPM = 120;
export const STATUS_HZ = 30;  // status() posts per second from the worklet / fallback: smooth playheads and scopes, cheap to send
export const CHIP_METHODS = [
  "load", "playSfx", "stopSfx", "previewSfx", "playSong", "stopSong", "previewPattern", "playPatternRow",
  "playNote", "releaseNote", "stopChannel", "stopAll", "setVolume",
];

const CONTROL_SAMPLES = 32;  // effects, envelopes and sequencers update every 32 samples (~1.5 kHz: no audible steps)
const GAIN_SMOOTH_S = 0.0015;  // every gain change ramps with this time constant: removes clicks, keeps attacks snappy
const WAVE_CROSSFADE_S = 0.003;  // a wave change mid-sound crossfades over 3 ms instead of jumping (no click)
const SILENT_GAIN = 1e-4;  // -80 dB: below this a fading voice counts as silent
const MASTER_GAIN = 0.75;  // headroom so four full voices only just reach the soft clip
const MAX_HZ_FRACTION = 0.45;  // oscillators stop at 0.45 * sample rate: above Nyquist they would alias / break polyBLEP
const PAN = [-0.3, 0.3, -0.12, 0.12];  // fixed stereo position per channel (-1 left .. 1 right): gentle width
const SFX_MAX_VOLUME = SFX_VOLUMES - 1;
const LEVEL_MAX = 15;  // instrument and tracker volumes / sustain are 0..15
const SLIDE_UNIT = 16;  // tracker U/D/P and instrument sweep are in 1/16 semitone per tick
const SFX_VIBRATO_HZ = 6;
const SFX_VIBRATO_SEMITONES = 0.5;
const TRILL_TICKS = 4;  // trill switches pitch every 4 ticks (30 times a second)
const ECHO_VOLUME = 0.5;  // the echo's repeat is at half volume (README)
const ECHO_DECAY = 0.75;  // each half of an echo step decays by 75% so the repeat is heard as a new strike
const VIBRATO_DEPTH_UNIT = 8;  // instrument vibrato and tracker V depth: value / 8 semitones (15 -> ~2 semitones)
const VIBRATO_BASE_HZ = 0.5;  // speed value 0
const VIBRATO_HZ_PER_UNIT = 0.75;  // speed value 15 -> 11.75 Hz
const FX = Object.fromEntries(SFX_EFFECTS.map((name, index) => [name, index]));  // {none: 0, slide: 1, ...}
const TAU = 2 * Math.PI;

/**
 * Pure function. Tracker rows per second at a tempo (4 rows per beat).
 *
 * @param {number} bpm
 * @returns {number}
 *
 * @example rowsPerSecond(120) // 8
 */
export function rowsPerSecond(bpm) {
  return bpm * ROWS_PER_BEAT / 60;
}

/**
 * Pure function. Number of steps an SFX plays before ending (ignoring loops): up to its last audible step.
 *
 * @param {{steps: {vol:number}[]}} sfx
 * @returns {number} 0..32
 *
 * @example sfxLength({steps: [{vol: 3}, {vol: 5}, {vol: 0}]}) // 2
 */
export function sfxLength(sfx) {
  for (let step = sfx.steps.length - 1; step >= 0; step--) if (sfx.steps[step].vol > 0) return step + 1;
  return 0;
}

/**
 * Pure function. The step that plays after `step`, or -1 when the SFX ends.
 *
 * @param {{loopStart:number, loopEnd:number, steps:object[]}} sfx
 * @param {number} step
 * @returns {number}
 *
 * @example nextSfxStep({loopStart: 2, loopEnd: 4, steps: [{vol: 1}, {vol: 1}, {vol: 1}, {vol: 1}]}, 3) // 2
 * @example nextSfxStep({loopStart: 0, loopEnd: 0, steps: [{vol: 1}, {vol: 1}]}, 1) // -1
 */
export function nextSfxStep(sfx, step) {
  if (sfx.loopEnd > sfx.loopStart && step === sfx.loopEnd - 1) return sfx.loopStart;
  return step + 1 < sfxLength(sfx) ? step + 1 : -1;
}

/**
 * Pure function. How long an SFX plays from step 0, or null if it loops forever.
 *
 * @param {{speed:number, loopStart:number, loopEnd:number, steps:object[]}} sfx
 * @returns {number|null} seconds
 *
 * @example sfxDurationSeconds({speed: 12, loopStart: 0, loopEnd: 0, steps: [{vol: 7}, {vol: 7}]}) // 0.2
 */
export function sfxDurationSeconds(sfx) {
  const length = sfxLength(sfx);
  if (sfx.loopEnd > sfx.loopStart && sfx.loopStart < length) return null;
  return length * sfx.speed / TICK_HZ;
}

/**
 * Pure function. Vibrato depth in semitones of an instrument depth / tracker V depth value.
 *
 * @param {number} value - 0..15
 * @returns {number}
 *
 * @example vibratoSemitones(4) // 0.5
 */
export function vibratoSemitones(value) {
  return value / VIBRATO_DEPTH_UNIT;
}

/**
 * Pure function. Vibrato rate in Hz of an instrument speed / tracker V speed value.
 *
 * @param {number} value - 0..15
 * @returns {number}
 *
 * @example vibratoHz(2) // 2
 */
export function vibratoHz(value) {
  return VIBRATO_BASE_HZ + VIBRATO_HZ_PER_UNIT * value;
}

/**
 * Pure function. Pitch change in semitones an instrument adds to a note (sweep + vibrato) at a time into the note.
 *
 * @param {{vibrato:number, vibratoSpeed:number, sweep:number}} inst
 * @param {number} noteTicks - ticks since the note started
 * @returns {number}
 *
 * @example instrumentPitchOffset({vibrato: 0, vibratoSpeed: 0, sweep: -8}, 12) // -6
 */
export function instrumentPitchOffset(inst, noteTicks) {
  const vibrato = vibratoSemitones(inst.vibrato) * Math.sin(TAU * vibratoHz(inst.vibratoSpeed) * noteTicks / TICK_HZ);
  return inst.sweep * noteTicks / SLIDE_UNIT + vibrato;
}

/**
 * Near-pure function (writes its result into `out` instead of allocating, because it runs in the audio thread).
 * The sound of one SFX step at a time into the step, with the step's effect applied.
 *
 * @param {{speed:number, steps:{pitch:number, wave:number, vol:number, fx:number}[]}} sfx
 * @param {number} step - the step playing
 * @param {number} prevStep - the step played before it (-1 if none), for slide
 * @param {number} nextStep - the step that plays after it (-1 if none), for trill
 * @param {number} pos - ticks into the step, 0..speed
 * @param {number} time - ticks since the SFX started, for vibrato
 * @param {{hz:number, midi:number, vol:number, wave:number}} out - vol 0..1
 * @returns {object} out
 *
 * @example sfxStepSound({speed: 10, steps: [{pitch: 33, wave: 0, vol: 7, fx: 0}]}, 0, -1, -1, 5, 5, {}).hz // 440
 * @example sfxStepSound({speed: 10, steps: [{pitch: 33, wave: 0, vol: 7, fx: 5}]}, 0, -1, -1, 5, 5, {}).vol // 0.5 (fade)
 */
export function sfxStepSound(sfx, step, prevStep, nextStep, pos, time, out) {
  const {pitch, wave, vol, fx} = sfx.steps[step];
  const p = Math.min(pos / sfx.speed, 1);
  let semitones = pitch;
  let volume = vol / SFX_MAX_VOLUME;
  let factor = 1;
  if (fx === FX.slide && prevStep >= 0) semitones = sfx.steps[prevStep].pitch + (pitch - sfx.steps[prevStep].pitch) * p;
  else if (fx === FX.vibrato) semitones += SFX_VIBRATO_SEMITONES * Math.sin(TAU * SFX_VIBRATO_HZ * time / TICK_HZ);
  else if (fx === FX.drop) factor = 1 - p;
  else if (fx === FX.swell) volume *= p;
  else if (fx === FX.fade) volume *= 1 - p;
  else if (fx === FX.trill && nextStep >= 0 && Math.floor(pos / TRILL_TICKS) % 2 === 1) semitones = sfx.steps[nextStep].pitch;
  else if (fx === FX.echo) volume *= p < 0.5 ? 1 - ECHO_DECAY * p * 2 : ECHO_VOLUME * (1 - ECHO_DECAY * (p - 0.5) * 2);
  out.midi = SFX_BASE_MIDI + semitones;
  out.hz = midiToHz(out.midi) * factor;
  out.vol = volume;
  out.wave = wave;
  return out;
}

/**
 * Pure function. Picks the channel for an SFX: a free one (highest first), else the one whose sound started earliest.
 *
 * @param {boolean[]} busy - per channel: holds an SFX or note
 * @param {number[]} startedAt - per channel: when its sound started (any increasing clock)
 * @returns {number}
 *
 * @example pickSfxChannel([false, false, true, true], [0, 0, 5, 9]) // 1
 * @example pickSfxChannel([true, true, true, true], [7, 3, 5, 9]) // 1
 */
export function pickSfxChannel(busy, startedAt) {
  for (let channel = busy.length - 1; channel >= 0; channel--) if (!busy[channel]) return channel;
  return startedAt.indexOf(Math.min(...startedAt));
}

/**
 * Pure function. Throws a RangeError unless value is an integer in 0..count-1.
 *
 * @param {string} name - for the message
 * @param {*} value
 * @param {number} count
 * @returns {number} value
 *
 * @example checkIndex("channel", 2, 4) // 2
 * @example checkIndex("channel", 4, 4) // throws RangeError "channel must be an integer 0..3, got 4"
 */
export function checkIndex(name, value, count) {
  if (count === 0) throw new RangeError(`${name} ${value}: there are none (was load() called with cart data?)`);
  if (!Number.isInteger(value) || value < 0 || value >= count) throw new RangeError(`${name} must be an integer 0..${count - 1}, got ${value}`);
  return value;
}

/**
 * Pure function. Throws a RangeError unless value is an integer in min..max.
 *
 * @param {string} name - for the message
 * @param {*} value
 * @param {number} min
 * @param {number} max
 * @returns {number} value
 *
 * @example checkRange("bpm", 120, 1, 255) // 120
 */
function checkRange(name, value, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) throw new RangeError(`${name} must be an integer ${min}..${max}, got ${value}`);
  return value;
}

/**
 * Pure function. Validated copy of one SFX (only the fields the chip uses).
 *
 * @param {object} sfx - {speed, loopStart, loopEnd, steps: [{pitch, wave, vol, fx}] x 32}
 * @param {string} name - for error messages
 * @returns {object}
 *
 * @example copySfx({speed: 3, loopStart: 0, loopEnd: 0, steps: Array(32).fill({pitch: 1, wave: 0, vol: 0, fx: 0})}, "sfx").speed // 3
 */
export function copySfx(sfx, name = "sfx") {
  const MAX_SPEED = 255;  // README: speed is 1-255 ticks per step
  if (sfx.steps.length !== SFX_STEPS) throw new RangeError(`${name} needs ${SFX_STEPS} steps, has ${sfx.steps.length}`);
  return {
    speed: checkRange(`${name} speed`, sfx.speed, 1, MAX_SPEED),
    loopStart: checkRange(`${name} loopStart`, sfx.loopStart, 0, SFX_STEPS),
    loopEnd: checkRange(`${name} loopEnd`, sfx.loopEnd, 0, SFX_STEPS),
    steps: sfx.steps.map((step, index) => ({
      pitch: checkIndex(`${name} step ${index} pitch`, step.pitch, 64),
      wave: checkIndex(`${name} step ${index} wave`, step.wave, WAVES.length),
      vol: checkIndex(`${name} step ${index} volume`, step.vol, SFX_VOLUMES),
      fx: checkIndex(`${name} step ${index} effect`, step.fx, SFX_EFFECTS.length),
    })),
  };
}

/**
 * Pure function. Validated copy of the audio part of a cart. Throws a RangeError naming the bad field.
 *
 * @param {{sfx:object[], instruments:object[], patterns:object[], songs:object[]}} data - shapes as in cart.js
 * @returns {{sfx:object[], instruments:object[], patterns:object[], songs:object[]}}
 *
 * @example copyAudioData({sfx: [], instruments: [], patterns: [], songs: []}).songs // []
 */
export function copyAudioData(data) {
  const MAX_BPM = 255;  // T xx can only express 1..255
  const level = (name, value) => checkRange(name, value, 0, LEVEL_MAX);
  const instruments = data.instruments.map((inst, id) => ({
    wave: checkIndex(`instrument ${id} wave`, inst.wave, WAVES.length),
    attack: level(`instrument ${id} attack`, inst.attack), decay: level(`instrument ${id} decay`, inst.decay),
    sustain: level(`instrument ${id} sustain`, inst.sustain), release: level(`instrument ${id} release`, inst.release),
    volume: level(`instrument ${id} volume`, inst.volume), vibrato: level(`instrument ${id} vibrato`, inst.vibrato),
    vibratoSpeed: level(`instrument ${id} vibratoSpeed`, inst.vibratoSpeed),
    sweep: checkRange(`instrument ${id} sweep`, inst.sweep, -8, 7),
  }));
  const patterns = data.patterns.map((pattern, id) => {
    if (pattern.rows.length !== PATTERN_ROWS) throw new RangeError(`pattern ${id} needs ${PATTERN_ROWS} rows`);
    return {rows: pattern.rows.map((row, r) => row.map((cell, c) => {
      const where = `pattern ${id} row ${r} channel ${c}`;
      if (cell.fx && !(cell.fx in TRACKER_EFFECTS)) throw new RangeError(`${where}: unknown effect "${cell.fx}"`);
      return {
        note: checkRange(`${where} note`, cell.note, 0, NOTE_OFF),
        inst: checkRange(`${where} instrument`, cell.inst, -1, data.instruments.length - 1),
        vol: checkRange(`${where} volume`, cell.vol, -1, LEVEL_MAX),
        fx: cell.fx || "",
        param: checkRange(`${where} parameter`, cell.param, 0, 255),
      };
    }))};
  });
  const songs = data.songs.map((song, id) => ({
    bpm: checkRange(`song ${id} bpm`, song.bpm, 1, MAX_BPM),
    order: song.order.map((pattern, i) => checkIndex(`song ${id} order[${i}]`, pattern, patterns.length)),
    loop: checkRange(`song ${id} loop`, song.loop, 0, Math.max(0, song.order.length - 1)),
  }));
  return {sfx: data.sfx.map((sfx, id) => copySfx(sfx, `sfx ${id}`)), instruments, patterns, songs};
}

/** Near-pure (mutable state) voice: an oscillator with a smoothed gain. */
class Voice {
  /**
   * Command. Creates a silent voice.
   *
   * @param {number} sampleRate
   */
  constructor(sampleRate) {
    this.osc = new Oscillator(sampleRate);
    this.maxHz = sampleRate * MAX_HZ_FRACTION;
    this.wave = WAVE.SQUARE;
    this.oldWave = WAVE.SQUARE;
    this.fade = 0;  // 1 -> 0 while crossfading from oldWave to wave
    this.fadeStep = 1 / (WAVE_CROSSFADE_S * sampleRate);
    this.hz = 0;
    this.midi = -1;
    this.gain = 0;
    this.target = 0;
  }

  /**
   * Command. Sets what the voice should sound like (the gain glides there; a new wave crossfades in).
   *
   * @param {number} wave
   * @param {number} midi - for status
   * @param {number} hz
   * @param {number} level - 0..1 before the wave's loudness gain
   */
  set(wave, midi, hz, level) {
    if (wave !== this.wave) {
      this.oldWave = this.wave;
      this.wave = wave;
      this.fade = this.gain > 0 ? 1 : 0;
    }
    this.midi = midi;
    this.hz = Math.min(Math.max(hz, 0), this.maxHz);
    this.target = level;
  }

  /** Command. Fades the voice out. */
  mute() { this.target = 0; }

  /**
   * Command. One output sample.
   *
   * @param {number} k - gain smoothing coefficient
   * @returns {number}
   */
  next(k) {
    this.gain += (this.target - this.gain) * k;
    if (this.target === 0 && this.gain < SILENT_GAIN) { this.gain = 0; return 0; }
    const osc = this.osc;
    osc.advance(this.hz);
    let sample = osc.value(this.wave) * WAVE_GAIN[this.wave];
    if (this.fade > 0) {
      sample += (osc.value(this.oldWave) * WAVE_GAIN[this.oldWave] - sample) * this.fade;
      this.fade = Math.max(0, this.fade - this.fadeStep);
    }
    return sample * this.gain;
  }

  /** Query. Is the voice audible? @returns {boolean} */
  audible() { return this.gain >= SILENT_GAIN || this.target > 0; }
}

/** Mutable per-channel layer for SFX and direct notes (it mutes the channel's music while it plays). */
class Layer {
  /** Command. Creates an idle layer. @param {number} sampleRate */
  constructor(sampleRate) {
    this.voice = new Voice(sampleRate);
    this.kind = null;  // null | "sfx" | "note"
    this.startedAt = 0;
    this.sound = {hz: 0, midi: 0, vol: 0, wave: 0};
  }

  /** Command. Stops the layer (its voice fades out). */
  stop() { this.kind = null; this.voice.mute(); }
}

/** Mutable tracker state of one channel. */
class MusicChannel {
  /** Command. Creates a silent channel. @param {number} sampleRate */
  constructor(sampleRate) {
    this.voice = new Voice(sampleRate);
    this.env = new Envelope();
    this.reset();
  }

  /** Command. Back to the state at the start of a song (silent, instrument 0). */
  reset() {
    this.env.kill();
    this.inst = 0;
    this.midi = 0;
    this.target = null;  // portamento target (MIDI) or null
    this.portaSpeed = 0;  // semitones per tick
    this.volume = 0;
    this.noteTicks = 0;
    this.rowTicks = 0;
    this.fx = "";
    this.param = 0;
    this.vibratoPhase = 0;
  }
}

export class Chip {
  /**
   * Command. Creates a silent chip with no cart data.
   *
   * @param {number} sampleRate - Hz
   */
  constructor(sampleRate) {
    this.sampleRate = sampleRate;
    this.data = {sfx: [], instruments: [], patterns: [], songs: []};
    this.k = onePoleCoefficient(GAIN_SMOOTH_S, sampleRate);
    this.layers = Array.from({length: CHANNELS}, () => new Layer(sampleRate));
    this.music = Array.from({length: CHANNELS}, () => new MusicChannel(sampleRate));
    this.seq = null;  // null | {kind: "song" | "pattern" | "row", id, order, pattern, row, rowPhase, bpm}
    this.volume = 1;
    this.volumeGain = 1;
    this.filters = [new MasterFilter(sampleRate), new MasterFilter(sampleRate)];
    // equal-power pan, scaled so a centred channel has gain 1 on both sides
    this.panL = PAN.map(pan => Math.SQRT2 * Math.cos((pan + 1) * Math.PI / 4));
    this.panR = PAN.map(pan => Math.SQRT2 * Math.sin((pan + 1) * Math.PI / 4));
    this.scopes = Array.from({length: CHANNELS}, () => new Float32Array(SCOPE_SIZE));
    this.scopeIndex = 0;
    this.clock = 0;  // samples rendered so far
  }

  /**
   * Command. Replaces the cart audio data (copied and validated; throws on bad data). Playback continues with it.
   *
   * @param {{sfx:object[], instruments:object[], patterns:object[], songs:object[]}} data
   */
  load(data) {
    this.data = copyAudioData(data);
    if (this.seq?.kind === "song" && !this.data.songs[this.seq.id]?.order.length) this.stopSong();
  }

  /**
   * Command. Plays a cart SFX.
   *
   * @param {number} id - 0..63
   * @param {number} [channel] - 0..3, or -1 to pick one
   * @param {number} [offset] - first step 0..31
   */
  playSfx(id, channel = -1, offset = 0) {
    checkIndex("sfx id", id, Math.min(SFX_COUNT, this.data.sfx.length));
    this.startSfx(id, null, channel, offset);
  }

  /**
   * Command. Plays an SFX object that is not (yet) in the cart, e.g. from the SFX editor. Replaces an earlier preview.
   *
   * @param {object} sfx - {speed, loopStart, loopEnd, steps}
   * @param {number} [channel] - 0..3, or -1 to pick one
   * @param {number} [offset] - first step 0..31
   */
  previewSfx(sfx, channel = -1, offset = 0) {
    const copy = copySfx(sfx, "preview sfx");
    this.startSfx(PREVIEW_SFX_ID, copy, channel, offset);
  }

  /**
   * Command. Starts an SFX on a layer.
   *
   * @param {number} id - cart id or PREVIEW_SFX_ID
   * @param {object|null} sfx - the SFX object for a preview, null for cart SFX (read live from this.data)
   * @param {number} channel - -1 = auto
   * @param {number} offset - first step
   */
  startSfx(id, sfx, channel, offset) {
    checkIndex("offset", offset, SFX_STEPS);
    if (channel !== -1) checkIndex("channel", channel, CHANNELS);
    else {
      const same = this.layers.findIndex(layer => layer.kind === "sfx" && layer.id === id);
      channel = same >= 0 ? same : pickSfxChannel(this.layers.map(layer => layer.kind !== null), this.layers.map(layer => layer.startedAt));
    }
    const layer = this.layers[channel];
    Object.assign(layer, {kind: "sfx", id, sfx, step: offset, prevStep: offset - 1, pos: 0, time: 0, echoed: false, startedAt: this.clock});
    layer.voice.osc.strike();
    if (offset >= sfxLength(sfx ?? this.data.sfx[id])) layer.stop();
  }

  /**
   * Command. Stops an SFX wherever it plays.
   *
   * @param {number} [id] - cart id, PREVIEW_SFX_ID, or -1 for every SFX
   */
  stopSfx(id = -1) {
    for (const layer of this.layers) if (layer.kind === "sfx" && (id === -1 || layer.id === id)) layer.stop();
  }

  /**
   * Command. Plays a song from an order position; it loops to song.loop.
   *
   * @param {number} id - 0..7
   * @param {number} [orderIndex]
   */
  playSong(id, orderIndex = 0) {
    const song = this.data.songs[checkIndex("song id", id, Math.min(SONG_COUNT, this.data.songs.length))];
    if (!song.order.length) throw new RangeError(`song ${id} has an empty order list`);
    checkIndex("order index", orderIndex, song.order.length);
    this.startSequence({kind: "song", id, order: orderIndex, pattern: song.order[orderIndex], row: 0, bpm: song.bpm});
  }

  /**
   * Command. Loops one pattern (tracker editor preview).
   *
   * @param {number} patternId - 0..63
   * @param {number} [row] - first row 0..31
   * @param {number} [bpm]
   */
  previewPattern(patternId, row = 0, bpm = DEFAULT_BPM) {
    checkIndex("pattern id", patternId, Math.min(PATTERN_COUNT, this.data.patterns.length));
    this.startSequence({kind: "pattern", id: -1, order: -1, pattern: patternId, row: checkIndex("row", row, PATTERN_ROWS), bpm: checkRange("bpm", bpm, 1, 255)});
  }

  /**
   * Command. Plays one pattern row for one row's time, then releases its notes (tracker cursor audition).
   *
   * @param {number} patternId - 0..63
   * @param {number} row - 0..31
   * @param {number} [bpm]
   */
  playPatternRow(patternId, row, bpm = DEFAULT_BPM) {
    checkIndex("pattern id", patternId, Math.min(PATTERN_COUNT, this.data.patterns.length));
    this.startSequence({kind: "row", id: -1, order: -1, pattern: patternId, row: checkIndex("row", row, PATTERN_ROWS), bpm: checkRange("bpm", bpm, 1, 255)});
  }

  /**
   * Command. Resets the music channels and starts the sequencer at its first row.
   *
   * @param {object} seq - {kind, id, order, pattern, row, bpm}
   */
  startSequence(seq) {
    for (const channel of this.music) channel.reset();
    this.seq = {...seq, rowPhase: 0};
    this.playRow();
  }

  /** Command. Stops the music (notes fade out in ~ms). */
  stopSong() {
    this.seq = null;
    for (const channel of this.music) channel.env.kill();
  }

  /**
   * Command. Plays a note directly (live keyboard, Lua note()). It uses the channel's SFX layer.
   *
   * @param {number} channel - 0..3
   * @param {number} midi - MIDI note number (60 = C4), fractional allowed
   * @param {number} instrument - 0..15
   * @param {number} durationTicks - ticks of 1/120 s; <= 0 holds until releaseNote(channel)
   */
  playNote(channel, midi, instrument, durationTicks) {
    checkIndex("channel", channel, CHANNELS);
    checkIndex("instrument", instrument, Math.min(INSTRUMENT_COUNT, this.data.instruments.length));
    if (!Number.isFinite(midi)) throw new RangeError(`midi must be a number, got ${midi}`);
    if (!Number.isFinite(durationTicks)) throw new RangeError(`durationTicks must be a number, got ${durationTicks}`);
    const layer = this.layers[channel];
    if (layer.kind !== "note") layer.env = new Envelope();
    Object.assign(layer, {kind: "note", id: -1, midi, inst: instrument, noteTicks: 0, ticksLeft: durationTicks > 0 ? durationTicks : Infinity, startedAt: this.clock});
    layer.env.gateOn();
    layer.voice.osc.strike();
  }

  /**
   * Command. Releases a held playNote on a channel (its envelope's release plays out).
   *
   * @param {number} channel - 0..3
   */
  releaseNote(channel) {
    const layer = this.layers[checkIndex("channel", channel, CHANNELS)];
    if (layer.kind === "note") layer.env.gateOff();
  }

  /**
   * Command. Silences a channel: stops its SFX or note, and cuts its music note (music returns at its next note).
   *
   * @param {number} channel - 0..3
   */
  stopChannel(channel) {
    this.layers[checkIndex("channel", channel, CHANNELS)].stop();
    this.music[channel].env.kill();
  }

  /** Command. Stops all SFX, notes and music. */
  stopAll() {
    for (const layer of this.layers) layer.stop();
    this.stopSong();
  }

  /**
   * Command. Sets the master volume (glides there without a click).
   *
   * @param {number} volume - 0..1 (1 = full)
   */
  setVolume(volume) {
    if (!Number.isFinite(volume) || volume < 0) throw new RangeError(`volume must be a number >= 0, got ${volume}`);
    this.volume = volume;
  }

  /**
   * Command. Renders audio and advances all playback.
   *
   * @param {Float32Array} left
   * @param {Float32Array} right
   * @param {number} frames - samples to write into each
   */
  render(left, right, frames) {
    const k = this.k;
    for (let start = 0; start < frames; start += CONTROL_SAMPLES) {
      const end = Math.min(frames, start + CONTROL_SAMPLES);
      this.control((end - start) / this.sampleRate);
      for (let i = start; i < end; i++) {
        this.volumeGain += (this.volume - this.volumeGain) * k;
        let l = 0, r = 0;
        for (let c = 0; c < CHANNELS; c++) {
          const sample = this.music[c].voice.next(k) + this.layers[c].voice.next(k);
          this.scopes[c][this.scopeIndex] = sample;
          l += sample * this.panL[c];
          r += sample * this.panR[c];
        }
        this.scopeIndex = (this.scopeIndex + 1) % SCOPE_SIZE;
        const gain = MASTER_GAIN * this.volumeGain;
        left[i] = softClip(this.filters[0].next(l * gain));
        right[i] = softClip(this.filters[1].next(r * gain));
      }
      this.clock += end - start;
    }
  }

  /**
   * Command. Advances sequencers, effects and envelopes by one control step and sets every voice.
   *
   * @param {number} seconds
   */
  control(seconds) {
    const ticks = seconds * TICK_HZ;
    if (this.seq) {
      this.seq.rowPhase += seconds * rowsPerSecond(this.seq.bpm);
      while (this.seq && this.seq.rowPhase >= 1) {
        this.seq.rowPhase -= 1;
        this.advanceRow();
      }
    }
    for (let c = 0; c < CHANNELS; c++) {
      this.updateLayer(this.layers[c], ticks, seconds);
      this.updateMusic(c, ticks, seconds);
    }
  }

  /** Command. Moves the sequencer to the next row (next pattern / loop / stop as its kind says) and plays it. */
  advanceRow() {
    const seq = this.seq;
    if (seq.kind === "row") {
      this.seq = null;
      for (const channel of this.music) channel.env.gateOff();
      return;
    }
    seq.row++;
    if (seq.row >= PATTERN_ROWS) {
      seq.row = 0;
      if (seq.kind === "song") {
        const song = this.data.songs[seq.id];
        seq.order++;
        if (seq.order >= song.order.length) seq.order = song.loop < song.order.length ? song.loop : 0;
        seq.pattern = song.order[seq.order];
      }
    }
    this.playRow();
  }

  /** Command. Applies the cells of the sequencer's current row to the music channels. */
  playRow() {
    const pattern = this.data.patterns[this.seq.pattern];
    if (!pattern) throw new RangeError(`pattern ${this.seq.pattern} does not exist in the loaded data`);
    pattern.rows[this.seq.row].forEach((cell, c) => this.playCell(this.music[c], cell));
  }

  /**
   * Command. Applies one tracker cell to a channel (README tracker cell and effect table).
   *
   * @param {MusicChannel} channel
   * @param {{note:number, inst:number, vol:number, fx:string, param:number}} cell
   */
  playCell(channel, cell) {
    if (cell.inst >= 0) channel.inst = cell.inst;
    channel.fx = cell.fx;
    channel.param = cell.param;
    channel.rowTicks = 0;
    if (cell.note >= 1 && cell.note <= NOTE_MAX) {
      const midi = cell.note + NOTE_BASE_MIDI;
      if (cell.fx === "P" && channel.env.stage !== "off") channel.target = midi;
      else {
        Object.assign(channel, {midi, target: null, noteTicks: 0, vibratoPhase: 0, volume: this.instrument(channel.inst).volume / LEVEL_MAX});
        channel.env.gateOn();
        channel.voice.osc.strike();
      }
    }
    else if (cell.note === NOTE_OFF) channel.env.gateOff();
    if (cell.vol >= 0) channel.volume = cell.vol / LEVEL_MAX;
    if (cell.fx === "P" && cell.param > 0) channel.portaSpeed = cell.param / SLIDE_UNIT;
    if (cell.fx === "T" && cell.param > 0) this.seq.bpm = cell.param;
  }

  /**
   * Query. An instrument of the loaded data (throws if missing, e.g. before load()).
   *
   * @param {number} id
   * @returns {object}
   */
  instrument(id) {
    const inst = this.data.instruments[id];
    if (!inst) throw new RangeError(`instrument ${id} does not exist in the loaded data`);
    return inst;
  }

  /**
   * Command. Advances one channel's tracker state by a control step and sets its voice.
   *
   * @param {number} c - channel
   * @param {number} ticks - time step in ticks
   * @param {number} seconds - the same time step in seconds
   */
  updateMusic(c, ticks, seconds) {
    const channel = this.music[c];
    if (channel.env.stage === "off" && !channel.voice.audible()) return;
    const inst = this.instrument(channel.inst);
    const x = channel.param >> 4, y = channel.param & 0xf;
    channel.rowTicks += ticks;
    channel.noteTicks += ticks;
    if (channel.fx === "U") channel.midi += channel.param / SLIDE_UNIT * ticks;
    else if (channel.fx === "D") channel.midi -= channel.param / SLIDE_UNIT * ticks;
    else if (channel.fx === "F" && this.seq) {
      const ticksPerRow = TICK_HZ / rowsPerSecond(this.seq.bpm);
      channel.volume = Math.min(1, Math.max(0, channel.volume + (x - y) / LEVEL_MAX * ticks / ticksPerRow));  // volume is 0..15 by spec
    }
    else if (channel.fx === "C" && channel.rowTicks >= channel.param) channel.env.kill();
    else if (channel.fx === "V") channel.vibratoPhase += vibratoHz(x) * seconds;
    if (channel.target !== null) {
      const distance = channel.target - channel.midi;
      const move = channel.portaSpeed * ticks;
      if (Math.abs(distance) <= move) { channel.midi = channel.target; channel.target = null; }
      else channel.midi += Math.sign(distance) * move;
    }
    let midi = channel.midi + instrumentPitchOffset(inst, channel.noteTicks);
    if (channel.fx === "V") midi += vibratoSemitones(y) * Math.sin(TAU * channel.vibratoPhase);
    if (channel.fx === "A") midi += [0, x, y][Math.floor(channel.rowTicks) % 3];
    const level = channel.env.advance(seconds, inst);
    const muted = this.layers[c].kind !== null;
    channel.voice.set(inst.wave, midi, midiToHz(midi), muted ? 0 : level * channel.volume);
  }

  /**
   * Command. Advances a channel's SFX or note layer by a control step and sets its voice.
   *
   * @param {Layer} layer
   * @param {number} ticks
   * @param {number} seconds
   */
  updateLayer(layer, ticks, seconds) {
    if (layer.kind === "sfx") {
      const sfx = layer.sfx ?? this.data.sfx[layer.id];
      if (!sfx) { layer.stop(); return; }  // the cart was reloaded without this SFX slot: nothing left to play
      layer.pos += ticks;
      layer.time += ticks;
      while (layer.pos >= sfx.speed) {
        layer.pos -= sfx.speed;
        const next = nextSfxStep(sfx, layer.step);
        if (next < 0) { layer.stop(); return; }
        Object.assign(layer, {prevStep: layer.step, step: next, echoed: false});
        if (sfx.steps[next].fx !== FX.slide) layer.voice.osc.strike();
      }
      if (sfx.steps[layer.step].fx === FX.echo && !layer.echoed && layer.pos >= sfx.speed / 2) {
        layer.echoed = true;
        layer.voice.osc.strike();
      }
      const sound = sfxStepSound(sfx, layer.step, layer.prevStep, nextSfxStep(sfx, layer.step), layer.pos, layer.time, layer.sound);
      layer.voice.set(sound.wave, sound.midi, sound.hz, sound.vol);
    }
    else if (layer.kind === "note") {
      const inst = this.instrument(layer.inst);
      layer.noteTicks += ticks;
      layer.ticksLeft -= ticks;
      if (layer.ticksLeft <= 0) layer.env.gateOff();
      const level = layer.env.advance(seconds, inst);
      if (layer.env.stage === "off") { layer.stop(); return; }
      const midi = layer.midi + instrumentPitchOffset(inst, layer.noteTicks);
      layer.voice.set(inst.wave, midi, midiToHz(midi), level * inst.volume / LEVEL_MAX);
    }
  }

  /**
   * Query. Playback state for the UI: tracker playhead, SFX step cursors, oscilloscopes.
   *
   * @returns {{song: {id:number, order:number, pattern:number, row:number}|null,
   *   channels: {sfx:number, step:number, note:number, active:boolean}[], scope: Float32Array[]}}
   */
  status() {
    const seq = this.seq;
    return {
      song: seq ? {id: seq.id, order: seq.order, pattern: seq.pattern, row: seq.row} : null,
      channels: this.layers.map((layer, c) => {
        const voice = layer.kind ? layer.voice : this.music[c].voice;
        const active = layer.kind !== null || this.music[c].env.stage !== "off";
        return {sfx: layer.kind === "sfx" ? layer.id : -1, step: layer.kind === "sfx" ? layer.step : -1, note: active ? voice.midi : -1, active};
      }),
      scope: this.scopes.map(scope => Float32Array.from({length: SCOPE_SIZE}, (_, i) => scope[(this.scopeIndex + i) % SCOPE_SIZE])),
    };
  }
}
