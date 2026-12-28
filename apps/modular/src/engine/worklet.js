/**
 * The AudioWorkletProcessor (the low-latency engine): one RackRunner runs the whole patch at audio rate, talking to
 * host.js over the node's port. The message protocol is in runner.js.
 */
import {RackRunner} from "./runner.js";

class RackProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.runner = new RackRunner(sampleRate, msg => this.port.postMessage(msg));
    this.port.onmessage = event => this.runner.receive(event.data);
  }

  /** Command. Render one 128-sample block. */
  process(inputs, outputs) {
    const [left, right] = outputs[0];
    this.runner.render(left, right);
    return true;
  }
}

registerProcessor("penguin-rack", RackProcessor);
