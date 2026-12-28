/**
 * Web Audio synthesizer for Penguin Score. Works the same on a live AudioContext and an OfflineAudioContext.
 *
 * Usage:
 *   const master = createMaster(ctx);
 *   master.output.connect(ctx.destination);
 *   const voice = scheduleNote(ctx, master.input, {midi: 60, duration: 0.5, velocity: 0.8, instrument: 'piano'}, ctx.currentTime);
 *   voice.stop(ctx.currentTime + 1); // cuts the sound in about 50 ms
 *
 * Durations: for sustained instruments (strings, organ, brass, winds, choir) `duration` is the held length and the
 * release comes after it, so endTime = when + duration + release (about 0.1 to 0.35 s). Decaying instruments (piano,
 * plucked, mallets) ring after `duration` and are damped by their release; endTime is when they are inaudible.
 */
import { SILENCE, midiToFreq, reverbImpulse, softClipCurve, velocityGain } from './dsp.js';
import { additiveVoice, filteredVoice } from './engines.js';
import { TIMBRES } from './timbres.js';
import { createVoice, finishVoice, playSource, track } from './voice.js';

const REVERB_RT60 = 1.8; // s, reverb tail length (60 dB decay)
const REVERB_SEED = 4242;
const REVERB_WET = 0.18; // share of the reverb in the mix
const REVERB_DRY = 1 - REVERB_WET;
const COMPRESSOR = { threshold: -16, knee: 20, ratio: 3, attack: 0.005, release: 0.2 }; // dB, dB, :1, s, s
const CLIP_KNEE = 0.85; // the soft clipper leaves anything below this level untouched
const CLIP_CEILING = 0.98; // output never passes this level (a WAV or DAC clips at 1.0)
const CLIP_INPUT_RANGE = 2; // the clipper curve covers inputs from -2 to +2
const CLIP_CURVE_LENGTH = 2049; // odd, so zero maps to zero
const VOLUME_SMOOTHING = 0.01; // s, time constant for volume changes
const CLICK_PITCH = { normal: 1200, accent: 1800 }; // Hz of the metronome click
const CLICK_LEVEL = { normal: 0.25, accent: 0.45 };
const CLICK_LENGTH = 0.04; // s, metronome click decay length
const CLICK_ATTACK = 0.001; // s
const MIDI_PROGRAM_COUNT = 128;
const PROGRAMS_PER_GROUP = 8; // General MIDI groups programs in eights (0-7 piano, 8-15 chromatic percussion, ...)

/**
 * The instruments. program is the General MIDI program number, family groups the instruments for a UI.
 *
 * @type {{id: string, label: string, program: number, family: string}[]}
 */
export const INSTRUMENTS = [
  { id: 'piano', label: 'Piano', program: 0, family: 'keyboard' },
  { id: 'music-box', label: 'Music box', program: 10, family: 'mallet' },
  { id: 'marimba', label: 'Marimba', program: 12, family: 'mallet' },
  { id: 'harpsichord', label: 'Harpsichord', program: 6, family: 'keyboard' },
  { id: 'organ', label: 'Organ', program: 19, family: 'organ' },
  { id: 'guitar', label: 'Guitar (nylon)', program: 24, family: 'plucked' },
  { id: 'bass', label: 'Acoustic bass', program: 32, family: 'plucked' },
  { id: 'violin', label: 'Violin', program: 40, family: 'strings' },
  { id: 'viola', label: 'Viola', program: 41, family: 'strings' },
  { id: 'cello', label: 'Cello', program: 42, family: 'strings' },
  { id: 'contrabass', label: 'Contrabass', program: 43, family: 'strings' },
  { id: 'harp', label: 'Harp', program: 46, family: 'plucked' },
  { id: 'strings', label: 'String ensemble', program: 48, family: 'strings' },
  { id: 'choir', label: 'Choir', program: 52, family: 'voice' },
  { id: 'trumpet', label: 'Trumpet', program: 56, family: 'brass' },
  { id: 'horn', label: 'French horn', program: 60, family: 'brass' },
  { id: 'oboe', label: 'Oboe', program: 68, family: 'woodwind' },
  { id: 'clarinet', label: 'Clarinet', program: 71, family: 'woodwind' },
  { id: 'flute', label: 'Flute', program: 73, family: 'woodwind' },
  { id: 'synth-lead', label: 'Synth lead', program: 80, family: 'synth' },
];

// General MIDI program groups (program >> 3) that have no instrument of their own, and the instrument that stands in
const EMPTY_GROUP_INSTRUMENT = { 11: 'strings', 12: 'synth-lead', 13: 'guitar', 14: 'marimba', 15: 'synth-lead' };
// Single programs that the nearest-program rule would map badly (electric pianos, tremolo and pizzicato strings, synth strings)
const PROGRAM_OVERRIDES = { 2: 'piano', 3: 'piano', 4: 'piano', 5: 'piano', 44: 'strings', 45: 'harp', 49: 'strings', 50: 'strings', 51: 'strings' };

const ENGINES = { additive: additiveVoice, filtered: filteredVoice };

for (const { id } of INSTRUMENTS) {
  if (!TIMBRES[id]) throw new Error('INSTRUMENTS has "' + id + '" but timbres.js has no sound for it');
}

/**
 * Pure function. The instrument id for a General MIDI program number: exact match, else the override table,
 * else the nearest program in the same group of eight (ties go to the lower program), else the stand-in of an empty group.
 *
 * @param {number} program - Integer 0 to 127
 * @returns {string} an id from INSTRUMENTS
 *
 * @example instrumentForProgram(0) // 'piano'
 * @example instrumentForProgram(40) // 'violin'
 * @example instrumentForProgram(4) // 'piano'
 * @example instrumentForProgram(58) // 'trumpet'
 * @example instrumentForProgram(90) // 'strings'
 */
export function instrumentForProgram(program) {
  if (!Number.isInteger(program) || program < 0 || program >= MIDI_PROGRAM_COUNT) {
    throw new Error('MIDI program must be an integer from 0 to 127, got ' + program);
  }
  if (PROGRAM_OVERRIDES[program]) return PROGRAM_OVERRIDES[program];
  const group = Math.floor(program / PROGRAMS_PER_GROUP);
  const candidates = INSTRUMENTS.filter(instrument => Math.floor(instrument.program / PROGRAMS_PER_GROUP) === group);
  if (candidates.length === 0) return EMPTY_GROUP_INSTRUMENT[group];
  const distance = instrument => Math.abs(instrument.program - program);
  const nearest = candidates.reduce((best, c) => (distance(c) < distance(best) || (distance(c) === distance(best) && c.program < best.program) ? c : best));
  return nearest.id;
}

/**
 * Pure function. Checks a note object and returns it with the fields the engines need. Throws a clear Error on bad input.
 *
 * @param {{midi: number, duration: number, velocity: number, instrument: string}} note
 * @param {number} when - AudioContext time in seconds
 * @returns {{when: number, duration: number, midi: number, freq: number, velocity: number, amp: number, timbre: object}}
 *
 * @example validateNote({midi: 69, duration: 1, velocity: 1, instrument: 'piano'}, 0).freq // 440
 * @example validateNote({midi: 69, duration: 1, velocity: 0, instrument: 'piano'}, 0).amp // 0
 */
export function validateNote(note, when) {
  const { midi, duration, velocity, instrument } = note;
  if (!Number.isFinite(midi)) throw new Error('note.midi must be a finite number, got ' + midi);
  if (!(duration > 0) || !Number.isFinite(duration)) throw new Error('note.duration must be a positive number of seconds, got ' + duration);
  if (!(velocity >= 0 && velocity <= 1)) throw new Error('note.velocity must be from 0 to 1, got ' + velocity);
  if (!Number.isFinite(when)) throw new Error('when must be a finite AudioContext time, got ' + when);
  const timbre = TIMBRES[instrument];
  if (!timbre) throw new Error('Unknown instrument "' + instrument + '". Known: ' + INSTRUMENTS.map(i => i.id).join(', '));
  return { when, duration, midi, freq: midiToFreq(midi), velocity, amp: timbre.trim * velocityGain(velocity), timbre };
}

/**
 * Command. Schedules one note. Creates oscillators, filters and gains, connects them to destination, and
 * disconnects them again when the note has ended.
 *
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} destination - Usually createMaster(ctx).input
 * @param {{midi: number, duration: number, velocity: number, instrument: string}} note - duration is the notated length in seconds; velocity 0 plays nothing
 * @param {number} when - AudioContext time in seconds
 * @returns {{endTime: number, stop: function(number): void}} endTime: last audible time; stop(at): fades the voice out in about 50 ms
 */
export function scheduleNote(ctx, destination, note, when) {
  const checked = validateNote(note, when);
  if (checked.amp === 0) return { endTime: when, stop() {} }; // velocity 0 is a rest: nothing to play, no nodes made
  const voice = createVoice(ctx, destination);
  const endTime = ENGINES[checked.timbre.engine](voice, checked, checked.timbre);
  return finishVoice(voice, when, endTime);
}

/**
 * Command. Schedules a metronome click: a short decaying sine, higher and louder when accented.
 *
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} destination
 * @param {number} when - AudioContext time in seconds
 * @param {boolean} accent - true for the first beat of a bar
 * @returns {{endTime: number, stop: function(number): void}}
 */
export function scheduleClick(ctx, destination, when, accent) {
  if (!Number.isFinite(when)) throw new Error('when must be a finite AudioContext time, got ' + when);
  const kind = accent ? 'accent' : 'normal';
  const voice = createVoice(ctx, destination);
  const gain = track(voice, ctx.createGain());
  gain.connect(voice.out);
  gain.gain.setValueAtTime(0, when);
  gain.gain.linearRampToValueAtTime(CLICK_LEVEL[kind], when + CLICK_ATTACK);
  gain.gain.setTargetAtTime(0, when + CLICK_ATTACK, CLICK_LENGTH / Math.log(1 / SILENCE));
  const osc = ctx.createOscillator();
  osc.frequency.value = CLICK_PITCH[kind];
  osc.connect(gain);
  const endTime = when + CLICK_ATTACK + CLICK_LENGTH;
  playSource(voice, osc, when, endTime);
  return finishVoice(voice, when, endTime);
}

/**
 * Command. Builds the master chain: input -> (dry + reverb) -> compressor -> soft clipper -> volume -> output.
 * The caller connects output to the destination.
 *
 * @param {BaseAudioContext} ctx
 * @returns {{input: GainNode, output: GainNode, setVolume: function(number): void}} setVolume(v): linear gain, 1 = unchanged
 */
export function createMaster(ctx) {
  const input = ctx.createGain();
  const dry = ctx.createGain();
  dry.gain.value = REVERB_DRY;
  const reverb = ctx.createConvolver();
  const [left, right] = reverbImpulse(ctx.sampleRate, REVERB_RT60, REVERB_SEED);
  const impulse = ctx.createBuffer(2, left.length, ctx.sampleRate);
  impulse.copyToChannel(left, 0);
  impulse.copyToChannel(right, 1);
  reverb.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = REVERB_WET;
  const compressor = ctx.createDynamicsCompressor();
  Object.entries(COMPRESSOR).forEach(([name, value]) => { compressor[name].value = value; });
  const clipper = ctx.createWaveShaper();
  clipper.curve = softClipCurve(CLIP_CURVE_LENGTH, CLIP_INPUT_RANGE, CLIP_KNEE, CLIP_CEILING);
  clipper.oversample = '2x';
  const preClip = ctx.createGain();
  preClip.gain.value = 1 / CLIP_INPUT_RANGE;
  const output = ctx.createGain();
  input.connect(dry).connect(compressor);
  input.connect(reverb).connect(wet).connect(compressor);
  compressor.connect(preClip).connect(clipper).connect(output);
  const setVolume = volume => {
    if (!(volume >= 0)) throw new Error('volume must be a number of at least 0, got ' + volume);
    output.gain.setTargetAtTime(volume, ctx.currentTime, VOLUME_SMOOTHING);
  };
  return { input, output, setVolume };
}
