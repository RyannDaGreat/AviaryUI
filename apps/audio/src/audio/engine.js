/**
 * Live playback: one AudioContext at the project's rate, the shared graph from graph.js, a master bus with stereo level
 * meters, looping, and preview of rendered buffers (effect preview). Command module: it owns audio device state.
 */
import {playProject, audioBufferOf, dbToGain} from "./graph.js";

const START_LEAD = 0.05;  // s: schedule the first sample a little ahead so no source starts late and clicks
const LOOP_LOOKAHEAD = 0.25;  // s: schedule the next loop pass this long before the current one ends (timer jitter margin)
const TICK_MS = 50;  // how often the loop scheduler wakes
const METER_FFT = 2048;  // analyser window: about 40 ms at 48 kHz, long enough to catch a peak between animation frames

/**
 * Pure function. Timeline position heard at context time t, given the scheduled passes (each plays [from, to) from when).
 *
 * @param {{when: number, from: number, to: number}[]} passes - in order
 * @param {number} t - context time (s)
 * @param {number} rate - Hz
 * @returns {number} samples
 * @example positionAt([{when: 1, from: 0, to: 48000}], 1.5, 48000) // 24000
 */
export function positionAt(passes, t, rate) {
  let pass = passes[0];
  for (const each of passes) if (each.when <= t) pass = each;
  return Math.min(pass.to, pass.from + Math.max(0, t - pass.when) * rate);
}

export class Engine {
  context = null;
  rate = 0;
  passes = [];  // scheduled passes of the current playback
  graphs = [];
  loop = null;  // {from, to} while looping
  timer = 0;
  project = null;
  onend = () => {};

  /** Command. Makes (or remakes, when the rate changes) the AudioContext and master bus with meters. */
  ensure(rate) {
    if (this.context && this.rate === rate) return this.context;
    this.context?.close();
    this.rate = rate;
    this.context = new AudioContext({sampleRate: rate, latencyHint: "interactive"});
    this.master = new GainNode(this.context);
    const split = new ChannelSplitterNode(this.context, {numberOfChannels: 2});
    this.meters = [0, 1].map(() => new AnalyserNode(this.context, {fftSize: METER_FFT}));
    this.master.connect(this.context.destination);
    this.master.connect(split);
    this.meters.forEach((meter, c) => split.connect(meter, c));
    this.meterData = new Float32Array(METER_FFT);
    return this.context;
  }

  /** Command. Plays [from, to) of a project; with loop, repeats [loopFrom, loopTo) after reaching loopTo. */
  async play(project, from, to, loop = null) {
    this.stop();
    const context = this.ensure(project.sampleRate);
    await context.resume();
    this.project = project;
    this.loop = loop;
    this.schedule(from, to, context.currentTime + START_LEAD);
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  /** Command. Schedules one pass. */
  schedule(from, to, when) {
    this.passes.push({when, from, to});
    this.graphs.push(playProject(this.context, this.project, {from, to, when, destination: this.master}));
  }

  /** Command. Queues the next loop pass, or ends playback after the last pass. */
  tick() {
    const last = this.passes.at(-1), end = last.when + (last.to - last.from) / this.rate, now = this.context.currentTime;
    if (this.loop && now > end - LOOP_LOOKAHEAD) this.schedule(this.loop.from, this.loop.to, end);
    else if (!this.loop && now >= end) { this.stop(); this.onend(); }
  }

  /** Query. Timeline position now playing (samples), or null when stopped. */
  position() {
    return this.passes.length ? positionAt(this.passes, this.context.currentTime, this.rate) : null;
  }

  /** Command. Plays a rendered buffer alone (effect preview); stops the project. Resolves when it ends. */
  async preview(channels, rate, from) {
    this.stop();
    const context = this.ensure(rate);
    await context.resume();
    const source = new AudioBufferSourceNode(context, {buffer: audioBufferOf(context, channels, rate)});
    source.connect(this.master);
    const when = context.currentTime + START_LEAD;
    source.start(when);
    this.passes = [{when, from, to: from + channels[0].length}];
    this.graphs = [{tracks: new Map(), stop: () => { source.onended = null; source.stop(); source.disconnect(); }}];
    return new Promise(resolve => { source.onended = () => { this.stop(); this.onend(); resolve(); }; });
  }

  /** Command. Changes a track's volume (dB) or pan while it plays. */
  setTrackParams(track) {
    for (const graph of this.graphs) {
      const nodes = graph.tracks.get(track.id);
      if (!nodes) continue;
      nodes.volume.gain.setTargetAtTime(dbToGain(track.volume), this.context.currentTime, TICK_MS / 1000 / 4);
      nodes.pan.pan.setTargetAtTime(track.pan, this.context.currentTime, TICK_MS / 1000 / 4);
    }
  }

  /** Command. Stops playback. */
  stop() {
    clearInterval(this.timer);
    for (const graph of this.graphs) graph.stop();
    this.graphs = [];
    this.passes = [];
  }

  /** Query. Peak level of each output channel over the last analyser window (linear), [left, right]. */
  levels() {
    if (!this.context) return [0, 0];
    return this.meters.map(meter => {
      meter.getFloatTimeDomainData(this.meterData);
      let peak = 0;
      for (const x of this.meterData) peak = Math.max(peak, Math.abs(x));
      return peak;
    });
  }
}

export const engine = new Engine();
