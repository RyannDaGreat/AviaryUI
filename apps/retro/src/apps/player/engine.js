/*
  The tune synthesizer: plays a parsed .tune (tune.js) with Web Audio oscillators and noise, scheduled a little ahead
  of time so it never stutters. One engine per player window; an AnalyserNode feeds the visualizer.
*/
import {audioContext} from "../../os/sfx.js";
import {stepSeconds} from "./tune.js";

const LOOKAHEAD_S = 0.15;   // schedule notes this far ahead of the audio clock
const TICK_MS = 25;         // how often the scheduler wakes
const GAP = 0.9;            // a note sounds for this share of its length, so repeated notes stay separate
const ORGAN_HARMONICS = [0, 1, 0.6, 0.35, 0.25, 0.12, 0.08];
const PULSE_DUTY = 0.25;
const PULSE_TERMS = 32;

/**
 * Pure function. Fourier coefficients of a pulse wave with the given duty cycle, for createPeriodicWave.
 *
 * Examples:
 *   pulseTerms(0.5, 3).imag.length // 4
 *   Math.abs(pulseTerms(0.5, 3).imag[2]) < 1e-9 // true (a square wave has no even harmonics)
 */
export function pulseTerms(duty, count) {
  const real = new Float32Array(count + 1), imag = new Float32Array(count + 1);
  for (let n = 1; n <= count; n++) imag[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty) ** 2 * 2;
  return {real, imag};
}

/** Pure function. Frequency of a MIDI note. Example: frequency(69) // 440 */
export function frequency(note) {
  return 440 * 2 ** ((note - 69) / 12);
}

export class TuneEngine {
  tune = null;
  playing = false;
  loop = false;
  onend = null;     // called when the tune ends (not looping)
  onstep = null;    // called with the step index as it sounds (for displays)

  constructor() {
    const ac = this.ac = audioContext();
    this.master = ac.createGain();
    this.analyser = ac.createAnalyser();
    this.analyser.fftSize = 512;
    this.master.connect(this.analyser).connect(ac.destination);
    this.volume = 0.8;
    const pulse = pulseTerms(PULSE_DUTY, PULSE_TERMS);
    this.pulseWave = ac.createPeriodicWave(pulse.real, pulse.imag);
    this.organWave = ac.createPeriodicWave(new Float32Array(ORGAN_HARMONICS.length), Float32Array.from(ORGAN_HARMONICS));
    this.noise = this.makeNoise();
    this.startStep = 0;
    this.timer = null;
  }

  /** Command. Sets the output volume, 0..1. */
  set volume(value) { this.master.gain.value = value * 0.6; this._volume = value; }
  get volume() { return this._volume; }

  /** Command. A second of white noise, reused by every drum hit. */
  makeNoise() {
    const buffer = this.ac.createBuffer(1, this.ac.sampleRate, this.ac.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** Query. Length of the loaded tune in seconds. */
  get duration() { return this.tune ? this.tune.length * stepSeconds(this.tune) : 0; }

  /** Query. Playback position in seconds. */
  get position() {
    if (!this.tune) return 0;
    if (!this.playing) return this.startStep * stepSeconds(this.tune);
    return Math.min(this.duration, (this.ac.currentTime - this.startTime) + this.startStep * stepSeconds(this.tune));
  }

  /** Command. Loads a parsed tune and stops playback. */
  load(tune) {
    this.stop();
    this.tune = tune;
  }

  /** Command. Starts playing from the current position. */
  play() {
    if (!this.tune || this.playing) return;
    if (this.ac.state === "suspended") this.ac.resume();
    if (this.startStep >= this.tune.length) this.startStep = 0;
    this.playing = true;
    this.startTime = this.ac.currentTime + 0.05;
    this.nextStep = this.startStep;
    this.nextTime = this.startTime;
    this.voices = [];
    this.timer = setInterval(() => this.schedule(), TICK_MS);
    this.schedule();
  }

  /** Command. Pauses, keeping the position. */
  pause() {
    if (!this.playing) return;
    this.startStep = Math.floor(this.position / stepSeconds(this.tune));
    this.halt();
  }

  /** Command. Stops and rewinds. */
  stop() {
    this.halt();
    this.startStep = 0;
  }

  /** Command. Jumps to a position in seconds (keeps playing if it was). */
  seek(seconds) {
    const was = this.playing;
    this.halt();
    this.startStep = Math.max(0, Math.min(this.tune.length - 1, Math.floor(seconds / stepSeconds(this.tune))));
    if (was) this.play();
  }

  /** Command. Silences every sounding voice and stops the scheduler. */
  halt() {
    clearInterval(this.timer);
    this.playing = false;
    const now = this.ac.currentTime;
    for (const voice of this.voices ?? []) { voice.gain.cancelScheduledValues(now); voice.gain.setTargetAtTime(0, now, 0.01); voice.source.stop(now + 0.05); }
    this.voices = [];
  }

  /** Command. Schedules every step that falls inside the look-ahead window. */
  schedule() {
    const step = stepSeconds(this.tune);
    while (this.nextTime < this.ac.currentTime + LOOKAHEAD_S) {
      if (this.nextStep >= this.tune.length) {
        if (!this.loop) {
          const endIn = Math.max(0, this.nextTime - this.ac.currentTime) * 1000;
          clearInterval(this.timer);
          setTimeout(() => { if (this.playing) { this.halt(); this.startStep = this.tune.length; this.onend?.(); } }, endIn);
          return;
        }
        this.nextStep = 0;
        this.startStep = 0;
        this.startTime = this.nextTime;
      }
      for (const track of this.tune.tracks) {
        for (const event of track.events) if (event.step === this.nextStep) this.voice(track, event, this.nextTime, event.length * step);
      }
      const at = this.nextStep, when = (this.nextTime - this.ac.currentTime) * 1000;
      setTimeout(() => this.onstep?.(at), Math.max(0, when));
      this.nextStep += 1;
      this.nextTime += step;
    }
    this.voices = this.voices.filter(voice => voice.end > this.ac.currentTime);
  }

  /** Command. Plays one note or drum hit. */
  voice(track, event, time, length) {
    if (event.drum) return this.drum(event.drum, time, track.volume);
    const ac = this.ac, osc = ac.createOscillator(), gain = ac.createGain();
    if (track.wave === "pulse") osc.setPeriodicWave(this.pulseWave);
    else if (track.wave === "organ") osc.setPeriodicWave(this.organWave);
    else osc.type = track.wave;
    osc.frequency.value = frequency(event.note);
    const level = track.volume * (track.wave === "sawtooth" || track.wave === "square" ? 0.35 : 0.6);
    const sound = length * GAP, release = Math.min(0.12, sound / 2);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.008);
    gain.gain.setTargetAtTime(level * 0.7, time + 0.02, sound / 3);
    gain.gain.setTargetAtTime(0, time + sound - release, release / 3);
    let output = gain;
    if (track.wave === "sawtooth") {
      const filter = ac.createBiquadFilter();
      filter.type = "lowpass"; filter.frequency.value = 2400;
      gain.connect(filter); output = filter;
    }
    osc.connect(gain);
    output.connect(this.master);
    osc.start(time);
    osc.stop(time + sound + 0.1);
    this.voices.push({source: osc, gain: gain.gain, end: time + sound + 0.1});
  }

  /** Command. A synthesized drum: kick (pitch-swept sine), snare and hats (filtered noise), crash (long noise). */
  drum(kind, time, volume) {
    const ac = this.ac;
    if (kind === "k") {
      const osc = ac.createOscillator(), gain = ac.createGain();
      osc.frequency.setValueAtTime(150, time);
      osc.frequency.exponentialRampToValueAtTime(40, time + 0.15);
      gain.gain.setValueAtTime(volume * 1.2, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
      osc.connect(gain).connect(this.master);
      osc.start(time); osc.stop(time + 0.3);
      this.voices.push({source: osc, gain: gain.gain, end: time + 0.3});
      return;
    }
    const shapes = {s: {type: "bandpass", f: 1800, d: 0.16, g: 0.8}, h: {type: "highpass", f: 7000, d: 0.05, g: 0.4},
      o: {type: "highpass", f: 6500, d: 0.3, g: 0.35}, c: {type: "highpass", f: 4000, d: 1.2, g: 0.45}}[kind];
    const source = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
    source.buffer = this.noise;
    filter.type = shapes.type; filter.frequency.value = shapes.f;
    gain.gain.setValueAtTime(volume * shapes.g, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + shapes.d);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(time, Math.random() * 0.5); source.stop(time + shapes.d + 0.05);
    this.voices.push({source, gain: gain.gain, end: time + shapes.d + 0.05});
    if (kind === "s") this.voice({wave: "triangle", volume: volume * 0.5}, {note: 50}, time, 0.08);
  }

  /** Command. Stops everything for good (window closed). */
  dispose() {
    this.halt();
    this.master.disconnect();
  }
}
