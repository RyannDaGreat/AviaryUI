/**
 * Where a WebSurge channel's engine runs. Two backends with one interface:
 *
 *  - WorkletBackend: the engine inside an AudioWorklet (real-time playback on a secure page: https or localhost).
 *    Events go to the worklet with their frame; the audio thread renders them on time, whatever the page is doing.
 *  - AheadBackend: the engine on the main thread, rendering audio ahead of the clock into AudioBuffers
 *    (the offline render for WAV export, and real-time playback on plain http where there is no AudioWorklet).
 *
 * Interface:  output (AudioNode), ready (Promise), ahead (boolean: renders on the main thread and needs flush calls),
 *             event(time, kind, a, b), patch(bytes, name) -> Promise, dropFrom(time), cut(time), flush(until),
 *             active() -> boolean (still has something to render), dispose().
 * Times are context seconds; they become frames (time x sample rate) for the core.
 */
import {SurgeCore, EVENT} from "./core.js";
import {assetUrl} from "./assets.js";
import {killVoice} from "../instruments/instrument.js";
import {webSurgeStatus} from "./status.js";

/** Shown when the page has no AudioWorklet (plain http): WebSurge still plays and exports, by rendering on the main thread. */
const PLAIN_HTTP_NOTICE = "WebSurge: this page is plain http, which has no AudioWorklet. WebSurge plays and exports anyway; live keys answer a little later. Open the page over https or localhost for the audio-thread engine.";

const WORKLET_NAME = "websurge-processor";
const WORKLET_FILE = "worklet.js";

const workletModules = new WeakMap();  // AudioContext → Promise: the worklet file is added once per context

/**
 * Query. Whether real-time playback can use an AudioWorklet here (a secure page, and an AudioContext rather than an offline one).
 *
 * @param {BaseAudioContext} context
 * @returns {boolean}
 */
export function canUseWorklet(context) {
  const forceAhead = typeof location !== "undefined" && new URLSearchParams(location.search).get("websurge") === "ahead";  // ?websurge=ahead: test the plain-http path on a secure page
  return !forceAhead && !(context instanceof OfflineAudioContext) && Boolean(context.audioWorklet);
}

export class WorkletBackend {
  /**
   * Command. Add the worklet module (once per context) and start a node with its own engine. Messages sent before the node
   * exists are kept and delivered in order.
   *
   * @param {AudioContext} context
   * @param {{wasmBinary: Uint8Array, wavetables: object}} parts
   * @param {(message: string) => void} onError
   */
  constructor(context, parts, onError) {
    this.context = context;
    this.output = new GainNode(context);
    this.node = null;
    this.queue = [];
    this.waiters = new Map();
    this.sequence = 0;
    this.ahead = false;
    this.ready = this.start(parts, onError);
  }

  /**
   * Command, async. Create the node and wait until its engine says it is up (rejects with the engine's own message when it fails).
   *
   * @param {{wasmBinary: Uint8Array, wavetables: object}} parts
   * @param {(message: string) => void} onError
   */
  async start(parts, onError) {
    const {context} = this;
    if (!workletModules.has(context)) workletModules.set(context, context.audioWorklet.addModule(assetUrl(WORKLET_FILE)));
    await workletModules.get(context);
    const node = new AudioWorkletNode(context, WORKLET_NAME, {numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2],
      processorOptions: {wasmBinary: parts.wasmBinary, wavetables: parts.wavetables}});
    node.onprocessorerror = () => onError("The WebSurge audio processor crashed");
    const started = new Promise((resolve, reject) => {
      node.port.onmessage = ({data}) => {
        if (data.type === "ready") resolve();
        else if (data.type === "patch") { this.waiters.get(data.seq)?.(); this.waiters.delete(data.seq); }
        else if (data.type === "error") { onError(data.message); reject(new Error(data.message)); }  // a rejection after "ready" changes nothing
      };
    });
    node.connect(this.output);
    this.node = node;
    for (const message of this.queue.splice(0)) node.port.postMessage(message);
    await started;
  }

  /** Command. Post a message to the worklet (kept until the node exists). */
  post(message) {
    if (this.node) this.node.port.postMessage(message); else this.queue.push(message);
  }

  /** Command. Queue an event for the engine at a time. */
  event(time, kind, a = 0, b = 0) {
    this.post({type: "event", frame: Math.round(time * this.context.sampleRate), kind, a, b, bytes: null, name: ""});
  }

  /**
   * Command, async. Load a patch now; resolves when the engine has loaded it.
   *
   * @param {Uint8Array} bytes
   * @param {string} name
   */
  patch(bytes, name) {
    const seq = ++this.sequence;
    const done = new Promise(resolve => this.waiters.set(seq, resolve));
    this.post({type: "event", frame: 0, kind: EVENT.PATCH, a: seq, b: 0, bytes, name});
    return done;
  }

  /** Command. Forget events at or after a time. */
  dropFrom(time) { this.post({type: "dropFrom", frame: Math.round(time * this.context.sampleRate)}); }

  /** Command. Nothing is rendered ahead, so there is nothing to cut. */
  cut() {}

  /** Command. Nothing to render ahead. */
  flush() {}

  /** Query. The worklet runs by itself: no timer is needed. */
  active() { return false; }

  /** Command. Stop the node. */
  dispose() { this.node?.disconnect(); this.node?.port.close(); this.output.disconnect(); }
}

export class AheadBackend {
  /**
   * Command. Start an engine on the main thread.
   *
   * @param {BaseAudioContext} context
   * @param {{createEngine: Function, wasmBinary: Uint8Array, wavetables: object}} parts
   * @param {(message: string) => void} onError
   */
  constructor(context, parts, onError) {
    this.context = context;
    this.realtime = !(context instanceof OfflineAudioContext);
    this.output = new GainNode(context);
    this.generation = new GainNode(context);
    this.generation.connect(this.output);
    this.sources = new Set();
    this.ahead = true;
    this.core = null;
    this.early = [];
    this.ready = SurgeCore.create(parts.createEngine, {wasmBinary: parts.wasmBinary, sampleRate: context.sampleRate, wavetables: parts.wavetables, onError}).then(core => {
      this.core = core;
      for (const [time, kind, a, b] of this.early.splice(0)) this.event(time, kind, a, b);
    });
  }

  /** Command. Queue an event for the engine at a time (kept until the engine is up). */
  event(time, kind, a = 0, b = 0) {
    if (!this.core) { this.early.push([time, kind, a, b]); return; }
    this.core.push(Math.round(time * this.context.sampleRate), kind, a, b);
  }

  /**
   * Command, async. Load a patch now (between two renders, on the main thread).
   *
   * @param {Uint8Array} bytes
   * @param {string} name
   */
  async patch(bytes, name) {
    await this.ready;
    this.core.loadPatch(bytes, name);
  }

  /** Command. Forget events at or after a time. */
  dropFrom(time) { this.core?.dropFrom(Math.round(time * this.context.sampleRate)); }

  /**
   * Command. The audio already rendered for times after `time` fades out there (a transport stop: notes that were
   * rendered ahead must not play on). Later audio goes through a fresh gain.
   *
   * @param {number} time
   */
  cut(time) {
    killVoice(this.generation.gain, [...this.sources], time);
    this.generation = new GainNode(this.context);
    this.generation.connect(this.output);
  }

  /**
   * Command. Render the audio up to a context time and schedule it. Does nothing when the engine is not up or asleep.
   *
   * @param {number} until - context seconds
   */
  flush(until) {
    const {core, context} = this;
    if (!core) return;
    const rate = context.sampleRate, target = Math.round(until * rate);
    if (this.realtime) core.cursor = Math.max(core.cursor, Math.floor(context.currentTime * rate));  // never render the past
    const start = core.cursor, count = target - start;
    if (count <= 0) return;
    if (core.idle() && !(core.events[0] && core.events[0].frame < target)) { core.cursor = target; return; }  // asleep: nothing to hear
    const left = new Float32Array(count), right = new Float32Array(count);
    core.render(target, left, right);
    this.schedule(left, right, start);
  }

  /**
   * Command. Play rendered samples from a frame on.
   *
   * @param {Float32Array} left
   * @param {Float32Array} right
   * @param {number} start - frame of the first sample
   */
  schedule(left, right, start) {
    const rate = this.context.sampleRate;
    const buffer = new AudioBuffer({length: left.length, numberOfChannels: 2, sampleRate: rate});
    buffer.copyToChannel(left, 0);
    buffer.copyToChannel(right, 1);
    const when = start / rate, now = this.context.currentTime, late = Math.max(0, now - when);
    if (late >= buffer.duration) return;
    const source = new AudioBufferSourceNode(this.context, {buffer});
    source.connect(this.generation);
    source.start(late ? now : when, late);
    this.sources.add(source);
    source.onended = () => { source.disconnect(); this.sources.delete(source); };
  }

  /** Query. Whether the engine still has something to render (a note held, events waiting, or a tail). */
  active() {
    return Boolean(this.core) && (!this.core.idle() || this.core.events.length > 0);
  }

  /** Command. Stop everything. */
  dispose() {
    for (const source of this.sources) { try { source.stop(); } catch { /* already ended */ } }
    this.output.disconnect();
    this.core = null;
  }
}

/**
 * Command, async. The backend that fits the context: a worklet for real-time playback on a secure page, else rendering
 * ahead. The caller awaits `backend.ready` before relying on sound.
 *
 * @param {BaseAudioContext} context
 * @param {{createEngine: Function, wasmBinary: Uint8Array, wavetables: object}} parts
 * @param {(message: string) => void} onError
 * @returns {WorkletBackend|AheadBackend}
 */
export function createBackend(context, parts, onError) {
  if (canUseWorklet(context)) return new WorkletBackend(context, parts, onError);
  if (!(context instanceof OfflineAudioContext) && !context.audioWorklet) webSurgeStatus(PLAIN_HTTP_NOTICE);
  return new AheadBackend(context, parts, onError);
}
