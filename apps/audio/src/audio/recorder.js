/**
 * Microphone input: device list, level monitoring and sample-exact capture with an AudioWorklet. Runs in its own
 * AudioContext at the device's rate (a MediaStream source cannot feed a context at a different rate in every browser);
 * the take is resampled to the project's rate when it stops. Command module: it owns the microphone.
 */

const CHUNK_FRAMES = 2048;  // the worklet posts audio in chunks this long (≈ 43 ms at 48 kHz): live waveform updates often enough
const CAPTURE_WORKLET = `
class Capture extends AudioWorkletProcessor {
  constructor() { super(); this.recording = false; this.buffers = []; this.filled = 0; this.peaks = [0, 0];
    this.port.onmessage = e => { if (e.data === 'start') { this.recording = true; this.filled = 0; } else if (e.data === 'stop') { this.flush(); this.recording = false; } }; }
  flush() { if (this.filled && this.recording) this.port.postMessage({chunk: this.buffers.map(b => b.slice(0, this.filled)), peaks: this.peaks}); this.filled = 0; this.peaks = [0, 0]; }
  process(inputs) {
    const input = inputs[0];
    if (!input.length) return true;
    if (this.buffers.length !== input.length) { this.buffers = input.map(() => new Float32Array(${CHUNK_FRAMES})); this.filled = 0; }
    const n = input[0].length;
    for (let c = 0; c < input.length; c++) { let p = this.peaks[c] || 0; for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(input[c][i])); this.peaks[c] = p; }
    if (this.recording) input.forEach((ch, c) => this.buffers[c].set(ch, this.filled));
    this.filled += n;
    if (this.filled >= ${CHUNK_FRAMES}) { if (this.recording) this.port.postMessage({chunk: this.buffers.map(b => b.slice()), peaks: this.peaks}); else this.port.postMessage({peaks: this.peaks}); this.filled = 0; this.peaks = [0, 0]; }
    return true;
  }
}
registerProcessor('penguin-capture', Capture);`;

/**
 * Query. Why the microphone cannot be used here, or null when it can.
 *
 * @returns {string|null}
 */
export function micUnavailableReason() {
  if (!window.isSecureContext) return "The microphone needs a secure page (https or localhost). Open the https address of this site to record.";
  if (!navigator.mediaDevices?.getUserMedia) return "This browser has no microphone access.";
  if (typeof AudioWorkletNode === "undefined") return "This browser cannot capture audio (no AudioWorklet).";
  return null;
}

/**
 * Query. Audio input devices. Labels are empty until the user has allowed the microphone once.
 *
 * @returns {Promise<{value: string, label: string}[]>}
 */
export async function listInputs() {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter(d => d.kind === "audioinput").map((d, i) => ({value: d.deviceId, label: d.label || `Microphone ${i + 1}`}));
}

/**
 * Pure function. Joins recorded chunks channel by channel.
 *
 * @param {Float32Array[][]} chunks - each [C][n_i]
 * @returns {Float32Array[]} [C][sum n_i]
 * @example joinChunks([[Float32Array.of(1)], [Float32Array.of(2)]]) // [Float32Array [1, 2]]
 */
export function joinChunks(chunks) {
  if (!chunks.length) return [new Float32Array(0)];
  const total = chunks.reduce((sum, chunk) => sum + chunk[0].length, 0);
  return chunks[0].map((_, c) => { const out = new Float32Array(total); let at = 0; for (const chunk of chunks) { out.set(chunk[c], at); at += chunk[c].length; } return out; });
}

/**
 * Command (renders offline). Resamples channels to another rate with the browser's resampler.
 *
 * @param {Float32Array[]} channels - [C][N] at fromRate
 * @returns {Promise<Float32Array[]>} [C][round(N * toRate / fromRate)]
 */
export async function resample(channels, fromRate, toRate) {
  if (fromRate === toRate || !channels[0].length) return channels;
  const length = Math.max(1, Math.round(channels[0].length * toRate / fromRate));
  const context = new OfflineAudioContext({numberOfChannels: channels.length, length, sampleRate: toRate});
  const buffer = new AudioBuffer({numberOfChannels: channels.length, length: channels[0].length, sampleRate: fromRate});
  channels.forEach((channel, c) => buffer.copyToChannel(channel, c));
  const source = new AudioBufferSourceNode(context, {buffer});
  source.connect(context.destination);
  source.start();
  const out = await context.startRendering();
  return channels.map((_, c) => out.getChannelData(c));
}

export class Recorder {
  context = null;
  stream = null;
  node = null;
  chunks = [];
  levels = [0, 0];  // latest input peaks (linear)
  onchunk = () => {};

  /** Command. Opens a microphone (asks permission on first use) and starts level monitoring. */
  async open(deviceId) {
    const reason = micUnavailableReason();
    if (reason) throw new Error(reason);
    await this.close();
    this.stream = await navigator.mediaDevices.getUserMedia({audio: {
      deviceId: deviceId ? {exact: deviceId} : undefined, channelCount: {ideal: 2},
      echoCancellation: false, noiseSuppression: false, autoGainControl: false}});  // a recorder wants the raw signal
    this.context = new AudioContext({latencyHint: "interactive"});
    const url = URL.createObjectURL(new Blob([CAPTURE_WORKLET], {type: "text/javascript"}));
    await this.context.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const source = this.context.createMediaStreamSource(this.stream);
    const channels = Math.min(2, source.channelCount);
    this.node = new AudioWorkletNode(this.context, "penguin-capture", {numberOfInputs: 1, numberOfOutputs: 0, channelCount: channels, channelCountMode: "explicit"});
    this.node.port.onmessage = ({data}) => {
      this.levels = data.peaks.length === 1 ? [data.peaks[0], data.peaks[0]] : data.peaks;
      if (data.chunk) { this.chunks.push(data.chunk); this.onchunk(data.chunk); }
    };
    source.connect(this.node);
    await this.context.resume();
  }

  /** Query. Whether a microphone is open. */
  get isOpen() { return Boolean(this.stream); }

  /** Command. Starts capturing a take. */
  start() { this.chunks = []; this.node.port.postMessage("start"); }

  /** Command. Stops the take and returns it at the given rate. */
  async stop(toRate) {
    this.node.port.postMessage("stop");
    await new Promise(resolve => setTimeout(resolve, CHUNK_FRAMES / this.context.sampleRate * 1000 * 2));  // the worklet's last chunk arrives after stop
    const take = joinChunks(this.chunks);
    this.chunks = [];
    return resample(take, this.context.sampleRate, toRate);
  }

  /** Command. Releases the microphone. */
  async close() {
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    this.node?.disconnect();
    this.node = null;
    await this.context?.close();
    this.context = null;
    this.levels = [0, 0];
  }
}

export const recorder = new Recorder();
