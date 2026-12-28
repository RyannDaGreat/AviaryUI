// Microphone capture as 16 kHz mono samples, growing while recording (for live transcription and the waveform).
import {WHISPER_SAMPLE_RATE} from "./audio.js";

// An AudioWorklet that forwards each 128-frame block of the first input channel to the page.
const CAPTURE_WORKLET = `registerProcessor("capture", class extends AudioWorkletProcessor {
  process(inputs) { const channel = inputs[0][0]; if (channel) this.port.postMessage(channel.slice()); return true; }
});`;

/**
 * Pure function. Downsamples by averaging each output sample's window of input (a box filter, which also removes most
 * content above the new Nyquist rate).
 *
 * @param {Float32Array} input - Float32Array [N] samples at `fromRate`
 * @param {number} fromRate - Input rate (Hz), at least `toRate`
 * @param {number} toRate - Output rate (Hz)
 * @returns {Float32Array} Float32Array [floor(N * toRate / fromRate)]
 *
 * @example Array.from(downsample(Float32Array.from([1, 3, 5, 7]), 32000, 16000)) // [2, 6]
 * @example downsample(new Float32Array(48000), 48000, 16000).length // 16000
 */
export function downsample(input, fromRate, toRate) {
  if (toRate > fromRate) throw new Error(`downsample: ${toRate} Hz is above the input rate ${fromRate} Hz`);
  const ratio = fromRate / toRate, output = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < output.length; i++) {
    const from = Math.floor(i * ratio), to = Math.max(from + 1, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = from; j < to; j++) sum += input[j];
    output[i] = sum / (to - from);
  }
  return output;
}

export class LiveRecorder {
  recording = $state(false);
  level = $state(0);  // peak of the last block, 0..1, for the input meter
  #context = null;
  #stream = null;
  #blocks = [];  // Float32Array blocks at the context's rate
  #length = 0;
  #converted = new Float32Array(0);  // 16 kHz samples of the blocks converted so far
  #convertedBlocks = 0;

  /**
   * Command. Asks for the microphone and starts capturing. Throws a readable error when the browser cannot record.
   */
  async start() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error("Recording needs a secure page (https or localhost)");
    try {
      this.#stream = await navigator.mediaDevices.getUserMedia({audio: {channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true}});
    } catch (error) {
      throw new Error(error.name === "NotAllowedError" ? "Microphone access was refused" : `No microphone: ${error.message}`, {cause: error});
    }
    this.#context = new AudioContext();
    const url = URL.createObjectURL(new Blob([CAPTURE_WORKLET], {type: "text/javascript"}));
    await this.#context.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const source = this.#context.createMediaStreamSource(this.#stream);
    const node = new AudioWorkletNode(this.#context, "capture");
    node.port.onmessage = ({data}) => {
      this.#blocks.push(data);
      this.#length += data.length;
      let peak = 0;
      for (const value of data) peak = Math.max(peak, Math.abs(value));
      this.level = peak;
    };
    source.connect(node);
    Object.assign(this, {recording: true});
    this.#blocks = []; this.#length = 0; this.#converted = new Float32Array(0); this.#convertedBlocks = 0;
  }

  /** Command. Stops capture and releases the microphone. */
  stop() {
    this.#stream?.getTracks().forEach(track => track.stop());
    this.#context?.close();
    this.recording = false;
    this.level = 0;
  }

  /**
   * Command. All samples so far at 16 kHz (converts only the blocks that arrived since the last call).
   *
   * @returns {Float32Array} Float32Array [N] mono 16 kHz
   */
  samples() {
    const fresh = this.#blocks.slice(this.#convertedBlocks);
    if (!fresh.length) return this.#converted;
    const joined = new Float32Array(fresh.reduce((sum, block) => sum + block.length, 0));
    fresh.reduce((offset, block) => (joined.set(block, offset), offset + block.length), 0);
    const added = downsample(joined, this.#context.sampleRate, WHISPER_SAMPLE_RATE);  // block edges drop under one sample each: inaudible, and timings stay within a millisecond
    const next = new Float32Array(this.#converted.length + added.length);
    next.set(this.#converted);
    next.set(added, this.#converted.length);
    this.#converted = next;
    this.#convertedBlocks += fresh.length;
    return next;
  }
}
