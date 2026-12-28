/**
 * Penguin Voice: the singing voice instrument. Notes carry a lyric syllable (`lyric`, `ph` phonemes) and optional
 * `bend`, `vib`, `breath`, `dyn`. Playing a note renders its phrase with the formant synthesizer (audio/voice/) into a mono
 * buffer, then plays that buffer at the right time, so real-time playback, previews and the offline render sound the same
 * and need no AudioWorklet (it works on plain http).
 *
 * Phrase: a run of notes sung in one breath, where a note that starts with a vowel (or a hold "_") follows a note that
 * ends in one, with no gap. The first note of a phrase renders the whole run; the later notes only claim their place so
 * they are not played twice.
 *
 * Live notes (keyboard, MIDI) sing "ah" and are rendered in 0.1 s chunks just ahead of the audio clock.
 */
import {Instrument, killVoice} from "./instrument.js";
import {renderPhrase, VoiceSynth, VOICE_DEFAULTS} from "../voice/synth.js";
import {planPhrases, compileScore, FIELD_COUNT} from "../voice/score.js";
import {pronounce} from "../voice/pronounce.js";
import {HOLD_LYRIC} from "../../model/lyrics.js";

/** Rendered phrases are kept for replays, up to this many bytes: a cache of mono 32-bit samples, so memory is the reason for the cap. */
const CACHE_BYTES = 96 * 1024 * 1024;
/** Cache keys round times to this many decimals so float noise in a tempo does not miss the cache. */
const KEY_DECIMALS = 4;
/** A later note of a phrase counts as already sung when a claim is within this many seconds of its start. */
const CLAIM_TOLERANCE_SECONDS = 0.05;
/** Claims older than this many seconds before now are dropped. */
const CLAIM_KEEP_SECONDS = 10;
/** Live notes: the compiled sustain (a live note cannot be longer: the control frames are made up front), the chunk, and how far ahead of the clock chunks are kept. */
const LIVE_MAX_SECONDS = 30, LIVE_CHUNK_SECONDS = 0.1, LIVE_AHEAD_SECONDS = 0.25, LIVE_TIMER_MS = 40;
/** The sound of a live note and how fast it fades on release (a time constant). */
const LIVE_PHONEMES = ["AA"], LIVE_RELEASE_SECONDS = 0.05, LIVE_STOP_SECONDS = 0.4;

const phraseCache = new Map();
let cacheBytes = 0;

/**
 * Command. Render a phrase through the cache.
 *
 * @param {{sampleRate: number, params: object, notes: object[]}} spec
 * @returns {{samples: Float32Array, offset: number}}
 */
function cachedPhrase(spec) {
  const round = value => (typeof value === "number" ? Number(value.toFixed(KEY_DECIMALS)) : value);
  const key = JSON.stringify(spec, (_, value) => round(value));
  const hit = phraseCache.get(key);
  if (hit) { phraseCache.delete(key); phraseCache.set(key, hit); return hit; }
  const result = renderPhrase(spec);
  phraseCache.set(key, result);
  cacheBytes += result.samples.byteLength;
  for (const [oldKey, old] of phraseCache) {
    if (cacheBytes <= CACHE_BYTES) break;
    phraseCache.delete(oldKey);
    cacheBytes -= old.samples.byteLength;
  }
  return result;
}

/**
 * Pure function (reads the pronunciation dictionary when it is loaded). The phonemes a note sings: its own `ph`, else
 * the pronunciation of its lyric, else none (the voice sings "la").
 *
 * @param {{lyric?: string, ph?: string[]}|undefined} note
 * @returns {string[]}
 * @example notePhonemes({ph: ["AA"]})        // ["AA"]
 * @example notePhonemes({})                  // []
 */
export function notePhonemes(note) {
  if (note?.ph?.length) return note.ph;
  if (note?.lyric && note.lyric !== HOLD_LYRIC) return pronounce(note.lyric);
  return [];
}

/**
 * Pure function. The synthesizer's view of a note.
 *
 * @param {object|undefined} note - project note (lyric, ph, bend, vib, breath, dyn)
 * @param {{pitch: number, vel: number, start: number, dur: number}} timing - pitch is MIDI with the octave setting added; times in seconds
 * @returns {object}
 */
function noteSpec(note, {pitch, vel, start, dur}) {
  const hold = note?.lyric === HOLD_LYRIC;
  return {start, dur, pitch, vel, ph: hold ? [] : notePhonemes(note), hold, bend: note?.bend, vib: note?.vib, breath: note?.breath, dyn: note?.dyn};
}

export class Voice extends Instrument {
  /**
   * Command. A voice with no notes sounding.
   *
   * @param {BaseAudioContext} context
   * @param {object} params
   * @param {object} env
   */
  constructor(context, params, env) {
    super(context, params, env);
    this.claims = new Map();
  }

  /** Query. The synthesizer's parameters from the instrument's. */
  synthParams() {
    return Object.fromEntries(Object.keys(VOICE_DEFAULTS).filter(key => key in this.params).map(key => [key, this.params[key]]));
  }

  /**
   * Query. Whether a note at a time was already sung as part of an earlier phrase.
   *
   * @param {string|undefined} id
   * @param {number} time
   * @returns {boolean}
   */
  claimed(id, time) {
    return Boolean(id) && (this.claims.get(id) ?? []).some(at => Math.abs(at - time) < CLAIM_TOLERANCE_SECONDS);
  }

  /**
   * Command. Remember that a note sings at a time inside an earlier phrase.
   *
   * @param {string} id
   * @param {number} time
   */
  claim(id, time) {
    const now = this.context.currentTime;
    const kept = (this.claims.get(id) ?? []).filter(at => at > now - CLAIM_KEEP_SECONDS);
    this.claims.set(id, [...kept, time]);
  }

  /**
   * Query. The notes of the phrase that starts with an event: the event's notes and its followers, timed from the event.
   *
   * @param {object|undefined} event - {note, tick, dur, pitch, vel, next}
   * @param {{pitch: number, vel: number, time: number, duration: number}} head
   * @returns {{notes: object[], events: object[]}} the phrase's notes (with end and connect) and the events they came from
   */
  phrase(event, head) {
    const octave = 12 * (this.params.octave ?? 0), params = {...VOICE_DEFAULTS, ...this.synthParams()};
    const spt = event?.dur > 0 ? head.duration / event.dur : 0;
    const events = [event], specs = [noteSpec(event?.note, {pitch: head.pitch + octave, vel: head.vel, start: 0, dur: head.duration})];
    for (let next = spt ? event.next : null; next; next = next.next) {
      events.push(next);
      specs.push(noteSpec(next.note, {pitch: next.pitch + octave, vel: next.vel, start: (next.tick - event.tick) * spt, dur: next.dur * spt}));
      if (planPhrases(specs, params).length > 1) break;
    }
    const first = planPhrases(specs, params)[0];
    return {notes: first.notes, events: events.slice(0, first.notes.length)};
  }

  /**
   * Command. Sing a note (and the phrase it starts) at `time`; `event` carries the note's lyric and its followers.
   *
   * @param {number} pitch
   * @param {number} vel
   * @param {number} time
   * @param {number} duration - seconds
   * @param {object} [event] - {note, tick, dur, pitch, vel, next} from the scheduler
   */
  playNote(pitch, vel, time, duration, event) {
    if (event?.note && this.claimed(event.note.id, time)) return;
    const {notes, events} = this.phrase(event, {pitch, vel, time, duration});
    notes.forEach((note, index) => { if (index && events[index].note?.id) this.claim(events[index].note.id, time + note.start); });
    const {samples, offset} = cachedPhrase({sampleRate: this.context.sampleRate, params: this.synthParams(), notes});
    this.schedule(samples, time + offset, time);
  }

  /**
   * Command. Play rendered samples from `when` (earlier than now: the part that is already past is skipped).
   *
   * @param {Float32Array} samples
   * @param {number} when - audio time of sample 0
   * @param {number} noteTime - the note's own time (used to order stopping)
   */
  schedule(samples, when, noteTime) {
    const now = this.context.currentTime, skip = Math.max(0, now - when);
    if (skip >= samples.length / this.context.sampleRate) return;
    const buffer = new AudioBuffer({length: samples.length, sampleRate: this.context.sampleRate, numberOfChannels: 1});
    buffer.copyToChannel(samples, 0);
    const source = new AudioBufferSourceNode(this.context, {buffer});
    const amp = new GainNode(this.context, {gain: 1});
    source.connect(amp).connect(this.output);
    source.start(Math.max(when, now), skip);
    const voice = {pitch: 0, start: noteTime, peak: 1, sources: [source], nodes: [amp], inbound: []};
    voice.release = () => when + buffer.duration;
    voice.kill = killTime => killVoice(amp.gain, voice.sources, killTime);
    this.track(voice);
  }

  /** Command. Silence everything quickly; forget what phrases claimed. */
  allOff(time) {
    super.allOff(time);
    this.claims.clear();
  }

  /**
   * Command. A live note: "ah" rendered in short chunks while it is held.
   *
   * @param {number} pitch
   * @param {number} vel
   * @param {number} time
   * @returns {object} voice
   */
  startVoice(pitch, vel, time) {
    const sampleRate = this.context.sampleRate, params = {...VOICE_DEFAULTS, ...this.synthParams()};
    const note = {start: 0, end: LIVE_MAX_SECONDS, pitch: pitch + 12 * (this.params.octave ?? 0), vel, ph: LIVE_PHONEMES, connect: false};
    const {frames, frameCount, hop, startTime} = compileScore({notes: [note], params, sampleRate});
    const synth = new VoiceSynth(sampleRate, params);
    const amp = new GainNode(this.context, {gain: 1});
    amp.connect(this.output);
    const sources = new Set();
    const voice = {pitch, start: time, peak: vel, sources: [], nodes: [amp], inbound: [], timer: 0, done: false};
    const chunkFrames = Math.round(LIVE_CHUNK_SECONDS * sampleRate / hop);
    let frame = 0, nextTime = time + startTime;
    const pump = () => {
      while (!voice.done && nextTime < this.context.currentTime + LIVE_AHEAD_SECONDS && frame + chunkFrames + 1 <= frameCount) {
        const samples = synth.renderFrames(frames.subarray(frame * FIELD_COUNT, (frame + chunkFrames + 1) * FIELD_COUNT), chunkFrames + 1, hop);
        this.chunk(samples, nextTime, amp, sources);
        nextTime += samples.length / sampleRate;
        frame += chunkFrames;
      }
    };
    voice.finish = () => {
      voice.done = true;
      clearInterval(voice.timer);
    };
    voice.release = releaseTime => {
      voice.finish();
      amp.gain.cancelScheduledValues(releaseTime);
      amp.gain.setTargetAtTime(0, releaseTime, LIVE_RELEASE_SECONDS);
      for (const source of sources) source.stop(releaseTime + LIVE_STOP_SECONDS);
      setTimeout(() => { amp.disconnect(); this.voices.delete(voice); }, (releaseTime - this.context.currentTime + LIVE_STOP_SECONDS) * 1000 + LIVE_TIMER_MS);
      return releaseTime + LIVE_STOP_SECONDS;
    };
    voice.kill = killTime => {
      voice.finish();
      killVoice(amp.gain, [...sources], killTime);
      setTimeout(() => { amp.disconnect(); this.voices.delete(voice); }, LIVE_STOP_SECONDS * 1000);
    };
    pump();
    voice.timer = setInterval(pump, LIVE_TIMER_MS);
    this.voices.add(voice);
    return voice;
  }

  /**
   * Command. Schedule one chunk of a live note.
   *
   * @param {Float32Array} samples
   * @param {number} when
   * @param {GainNode} amp
   * @param {Set<AudioBufferSourceNode>} sources
   */
  chunk(samples, when, amp, sources) {
    const now = this.context.currentTime, skip = Math.max(0, now - when);
    if (skip >= samples.length / this.context.sampleRate) return;
    const buffer = new AudioBuffer({length: samples.length, sampleRate: this.context.sampleRate, numberOfChannels: 1});
    buffer.copyToChannel(samples, 0);
    const source = new AudioBufferSourceNode(this.context, {buffer});
    source.connect(amp);
    source.onended = () => { source.disconnect(); sources.delete(source); };
    source.start(Math.max(when, now), skip);
    sources.add(source);
  }
}
