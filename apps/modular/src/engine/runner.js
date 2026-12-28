/**
 * Runs a Rack for an audio callback and speaks the host's message protocol. Shared by the AudioWorkletProcessor
 * (worklet.js, the low-latency engine) and the main-thread ScriptProcessorNode fallback (host.js), used where
 * AudioWorklet does not exist (plain http on a LAN address is not a secure context, so browsers hide audioWorklet).
 *
 * Messages in (receive):
 *   {t: "patch", patch}            replace the patch (modules keep their state when id and type match)
 *   {t: "param", id, key, value}   one parameter
 *   {t: "msg", id, data}           a UI event for one module (keyboard notes)
 *   {t: "record", on}              start or stop streaming the output to the main thread
 * Messages out (post): {t: "ui", frames, events, load} about 30 times a second; {t: "rec", left, right} while
 * recording, then {t: "recdone"} after the last chunk; {t: "error", message} when a message could not be applied (the
 * patch stays as it was).
 */
import {Rack, BLOCK} from "./core.js";

const RECORD_CHUNK_BLOCKS = 64;  // about 0.17 s of audio per recording message: few messages, little latency
// Chromium's worklet scope has no performance clock. Date.now() ticks in whole milliseconds, but a block's measured
// time is then right on average (the tick lands at a random point), so the load is averaged over LOAD_BLOCKS blocks.
const now = globalThis.performance ? () => globalThis.performance.now() : () => Date.now();
const LOAD_BLOCKS = 375;  // about one second at 48 kHz

export class RackRunner {
  /**
   * @param {number} sampleRate
   * @param {(msg: object) => void} post - sends one message to the host
   */
  constructor(sampleRate, post) {
    this.sr = sampleRate; this.post = post;
    this.rack = new Rack(sampleRate);
    this.recording = false;
    this.rec = {left: new Float32Array(BLOCK * RECORD_CHUNK_BLOCKS), right: new Float32Array(BLOCK * RECORD_CHUNK_BLOCKS), blocks: 0};
    this.busy = 0; this.span = 0; this.blocks = 0; this.load = -1;  // load: fraction of real time spent rendering, -1 until measured
  }

  /** Command. Apply one message from the host; a bad patch is reported back, not applied. */
  receive(msg) {
    try {
      if (msg.t === "patch") this.rack.setPatch(msg.patch);
      else if (msg.t === "param") this.rack.setParam(msg.id, msg.key, msg.value);
      else if (msg.t === "msg") this.rack.message(msg.id, msg.data);
      else if (msg.t === "record") this.setRecording(msg.on);
      else throw new Error(`Unknown message "${msg.t}"`);
    } catch (error) {
      this.post({t: "error", message: String(error?.message ?? error)});  // the host shows it; throwing here would kill the audio callback
    }
  }

  /**
   * Command. Render left.length samples (a whole number of BLOCKs) into the two output channels; post display frames
   * and recorded audio along the way.
   */
  render(left, right) {
    for (let offset = 0; offset < left.length; offset += BLOCK) {
      const start = now();
      this.rack.process();
      left.set(this.rack.master.left, offset);
      right?.set(this.rack.master.right, offset);
      if (this.recording) this.record();
      this.busy += now() - start; this.span += BLOCK / this.sr * 1000;
      if (++this.blocks >= LOAD_BLOCKS) { this.load = this.busy / this.span; this.busy = 0; this.span = 0; this.blocks = 0; }
      if (this.rack.uiDue()) {
        const {frames, events} = this.rack.uiFrame();
        this.post({t: "ui", frames, events, load: this.load});
      }
    }
  }

  /** Command. Start recording, or stop it: send the last partial chunk, then {t: "recdone"}. */
  setRecording(on) {
    const {rec} = this;
    if (!on && this.recording) {
      const length = rec.blocks * BLOCK;
      this.post({t: "rec", left: rec.left.slice(0, length), right: rec.right.slice(0, length)});
      this.post({t: "recdone"});
    }
    this.recording = on; rec.blocks = 0;
  }

  /** Command. Append this block to the recording chunk; send it when full. */
  record() {
    const {rec} = this, offset = rec.blocks * BLOCK;
    rec.left.set(this.rack.master.left, offset); rec.right.set(this.rack.master.right, offset);
    if (++rec.blocks === RECORD_CHUNK_BLOCKS) {
      this.post({t: "rec", left: rec.left.slice(), right: rec.right.slice()});
      rec.blocks = 0;
    }
  }
}
