/**
 * The AudioWorklet side of a WebSurge channel. This file is not imported by the app: scripts/websurge_pack.mjs
 * concatenates the engine glue (createSurgeEngine), core.js (SurgeCore) and this file into public/websurge/worklet.js,
 * which the page loads with audioWorklet.addModule. `AudioWorkletProcessor`, `registerProcessor`, `currentFrame` and
 * `sampleRate` are globals of the worklet scope.
 *
 * Messages in (from WebSurgeWorkletBackend in backend.js):
 *   {type: "event", frame, kind, a, b, bytes, name}   queue an event (SurgeCore.push); frames are context time x sample rate
 *   {type: "dropFrom", frame}                          forget queued events at or after a frame
 * Messages out:  {type: "ready", params}  and  {type: "error", message}.
 */
class SurgeProcessor extends AudioWorkletProcessor {
  /**
   * Command. Start the engine; messages that arrive before it is up are kept and applied in order.
   *
   * @param {{processorOptions: {wasmBinary: Uint8Array, wavetables: object}}} options
   */
  constructor(options) {
    super();
    const {wasmBinary, wavetables} = options.processorOptions;
    this.core = null;
    this.pending = [];
    this.port.onmessage = ({data}) => this.message(data);
    const onError = message => this.port.postMessage({type: "error", message});
    SurgeCore.create(createSurgeEngine, {wasmBinary, sampleRate, wavetables, onError})
      .then(core => {
        this.core = core;
        core.onPatch = seq => this.port.postMessage({type: "patch", seq});
        for (const data of this.pending) this.message(data);
        this.pending = [];
        this.port.postMessage({type: "ready", params: core.sh.paramCount()});
      })
      // A failure inside a worklet constructor reaches neither onprocessorerror nor the console: it is sent to the page.
      .catch(error => onError(`The WebSurge engine did not start: ${describeError(error)}`));
  }

  /**
   * Command. Apply one message from the page.
   *
   * @param {object} data
   */
  message(data) {
    if (!this.core) { this.pending.push(data); return; }
    if (data.type === "event") this.core.push(data.frame, data.kind, data.a, data.b, data.bytes, data.name);
    else if (data.type === "dropFrom") this.core.dropFrom(data.frame);
    else throw new Error(`WebSurge worklet: unknown message ${data.type}`);
  }

  /**
   * Command. Render one quantum (called on the audio thread). Returns true so the node stays alive while silent.
   *
   * @param {Float32Array[][]} inputs
   * @param {Float32Array[][]} outputs
   * @returns {boolean}
   */
  process(inputs, outputs) {
    const core = this.core;
    if (!core) return true;
    const [left, right] = outputs[0];
    if (core.cursor < currentFrame) core.cursor = currentFrame;  // the first quantum, or the page stalled: queued events up to now apply at once
    core.render(currentFrame + left.length, left, right);
    return true;
  }
}

registerProcessor("websurge-processor", SurgeProcessor);
