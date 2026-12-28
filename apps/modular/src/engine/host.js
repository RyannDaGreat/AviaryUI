/**
 * Main-thread side of the audio engine: owns the AudioContext and the rack worklet node, forwards patch edits, receives
 * display frames, and records the output to WAV.
 */
import workletUrl from "./worklet.js?worker&url";
import {RackRunner} from "./runner.js";
import {Rack} from "./core.js";

const PREVIEW_BLOCKS = 64;  // blocks rendered silently for the displays while audio is off: 0.17 s, enough for curves, rings and a scope trace
const PREVIEW_SAMPLE_RATE = 48000;  // before the AudioContext exists (its rate is unknown until the first Play)

const FALLBACK_BUFFER = 2048;  // ScriptProcessorNode buffer (a power of two from 256 to 16384): 46 ms at 44.1 kHz gives main-thread rendering slack against UI work

/**
 * Pure function. 16-bit PCM stereo WAV file from two equal-length channels.
 *
 * Args:
 *     left (Float32Array): (N,) samples, ±1
 *     right (Float32Array): (N,) samples, ±1
 *     sampleRate (number)
 *
 * Returns:
 *     ArrayBuffer: 44-byte header + N * 4 bytes
 *
 * Examples:
 *     >>> encodeWav(new Float32Array(10), new Float32Array(10), 48000).byteLength
 *     84
 */
export function encodeWav(left, right, sampleRate) {
  const n = left.length, buffer = new ArrayBuffer(44 + n * 4), view = new DataView(buffer);
  const text = (offset, s) => { for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i)); };
  text(0, "RIFF"); view.setUint32(4, 36 + n * 4, true); text(8, "WAVE"); text(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true); view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true); view.setUint16(32, 4, true); view.setUint16(34, 16, true);
  text(36, "data"); view.setUint32(40, n * 4, true);
  const toInt = x => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  for (let i = 0; i < n; i++) { view.setInt16(44 + i * 4, toInt(left[i]), true); view.setInt16(46 + i * 4, toInt(right[i]), true); }
  return buffer;
}

/**
 * Pure function. Joins Float32Array chunks into one array.
 *
 * @example concat([new Float32Array([1, 2]), new Float32Array([3])]) // Float32Array [1, 2, 3]
 */
function concat(chunks) {
  const out = new Float32Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.length; }
  return out;
}

export class Host {
  /**
   * @param {{onui: (msg: object) => void, onerror: (message: string) => void, onstate: (running: boolean) => void}} handlers
   */
  constructor(handlers) {
    this.handlers = handlers;
    this.context = null; this.node = null; this.patch = null;
    this.mode = null;  // "worklet" or "fallback" once started
    this.fallbackReason = "";  // why the main-thread engine runs, for the status bar
    this.runner = null;  // the main-thread engine's RackRunner (fallback only)
    this.rec = null;  // {left: Float32Array[], right: Float32Array[], done: resolve} while recording
  }

  /** Query. Whether audio is running. */
  get running() { return this.context?.state === "running"; }

  /** Query. The output sample rate, or null before the first start. */
  get sampleRate() { return this.context?.sampleRate ?? null; }

  /**
   * Command. Create the audio graph on first use (needs a user gesture) and resume it. Uses the AudioWorklet engine;
   * where AudioWorklet is missing (plain http on a LAN address is not a secure context) or fails to load, runs the same
   * engine on the main thread through a ScriptProcessorNode and records why in `fallbackReason`.
   */
  async start() {
    if (!this.context) {
      this.context = new AudioContext({latencyHint: "interactive"});
      this.context.onstatechange = () => this.handlers.onstate(this.running);
      if (!this.context.audioWorklet) this.fallbackReason = window.isSecureContext ? "this browser has no AudioWorklet" : "plain http is not a secure context, so the browser hides AudioWorklet";
      else {
        try {
          await this.context.audioWorklet.addModule(workletUrl);
          this.node = new AudioWorkletNode(this.context, "penguin-rack", {numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2]});
          this.node.port.onmessage = event => this.receive(event.data);
          this.mode = "worklet";
        } catch (error) {
          console.error("AudioWorklet engine failed; using the main-thread engine", error);
          this.fallbackReason = `the AudioWorklet engine failed (${error.message ?? error})`;
        }
      }
      if (!this.node) this.startFallback();
      this.node.connect(this.context.destination);
      if (this.patch) this.post({t: "patch", patch: this.patch});
    }
    await this.context.resume();
  }

  /** Command. The main-thread engine: a RackRunner rendering inside a ScriptProcessorNode callback. */
  startFallback() {
    this.runner = new RackRunner(this.context.sampleRate, msg => this.receive(msg));
    this.node = this.context.createScriptProcessor(FALLBACK_BUFFER, 1, 2);  // one unused input: some browsers refuse a node with none
    this.node.onaudioprocess = event => this.runner.render(event.outputBuffer.getChannelData(0), event.outputBuffer.getChannelData(1));
    this.mode = "fallback";
  }

  /** Command. Suspend audio (the patch keeps its state). */
  async stop() { await this.context?.suspend(); }

  /** Command. Send a message to the worklet, if it exists yet. */
  post(msg) {
    if (this.mode === "worklet") this.node.port.postMessage(msg);
    else if (this.mode === "fallback") this.runner.receive(structuredClone(msg));  // a copy, as postMessage would make: the store keeps editing its own objects
  }

  /** Command. Replace the running patch ({modules: [{id, type, params}], cables}); remembered for the first start. */
  setPatch(patch) {
    this.patch = {modules: patch.modules.map(({id, type, params}) => ({id, type, params: {...params}})), cables: patch.cables.map(({from, to}) => ({from: {...from}, to: {...to}}))};
    this.post({t: "patch", patch: this.patch});
  }

  /** Command. One parameter of one module. */
  setParam(id, key, value) {
    const m = this.patch?.modules.find(mod => mod.id === id);
    if (m) m.params[key] = value;
    this.post({t: "param", id, key, value});
  }

  /** Command. A UI event (note on/off) for one module's DSP. */
  message(id, data) { this.post({t: "msg", id, data}); }

  /**
   * Query (renders a private throwaway Rack). Display frames for the current patch while audio is off, so panels show
   * their envelope shapes, rings and text before the first Play instead of blank screens.
   */
  preview() {
    if (!this.patch) return {};
    const rack = new Rack(this.sampleRate ?? PREVIEW_SAMPLE_RATE);
    rack.setPatch(structuredClone(this.patch));
    for (let i = 0; i < PREVIEW_BLOCKS; i++) rack.process();
    return rack.uiFrame().frames;
  }

  /** Command. Begin recording the output. */
  startRecording() {
    this.rec = {left: [], right: [], done: null};
    this.post({t: "record", on: true});
  }

  /**
   * Command. Stop recording.
   *
   * Returns:
   *     Promise<{wav: ArrayBuffer, seconds: number}>
   */
  stopRecording() {
    return new Promise(resolve => {
      this.rec.done = resolve;
      this.post({t: "record", on: false});
    });
  }

  /** Query. Seconds recorded so far. */
  get recordedSeconds() { return this.rec ? this.rec.left.reduce((s, c) => s + c.length, 0) / this.context.sampleRate : 0; }

  /** Command. Handle one worklet message. */
  receive(msg) {
    if (msg.t === "ui") this.handlers.onui(msg);
    else if (msg.t === "error") this.handlers.onerror(msg.message);
    else if (msg.t === "rec" && this.rec) { this.rec.left.push(msg.left); this.rec.right.push(msg.right); }
    else if (msg.t === "recdone" && this.rec) {
      const left = concat(this.rec.left), right = concat(this.rec.right), done = this.rec.done;
      this.rec = null;
      done({wav: encodeWav(left, right, this.context.sampleRate), seconds: left.length / this.context.sampleRate});
    }
  }
}
