// FLOE-8 chip as an AudioWorkletProcessor ("floe8-chip"). Loaded by audio.js via Vite's "?worker&url" so it is bundled
// with chip.js. Messages in: {op, args} with op one of CHIP_METHODS (1:1 with Chip methods).
// Messages out: {type: "status", status} about STATUS_HZ times a second, {type: "error", message, stack} when a call
// fails (the error is also re-thrown here so it shows in the console).
import {Chip, CHIP_METHODS, STATUS_HZ} from "./chip.js";

class Floe8ChipProcessor extends AudioWorkletProcessor {
  /** Command. Creates the chip at the context's sample rate and listens for calls. */
  constructor() {
    super();
    this.chip = new Chip(sampleRate);
    this.framesPerStatus = Math.round(sampleRate / STATUS_HZ);
    this.framesUntilStatus = 0;
    this.port.onmessage = event => this.call(event.data);
  }

  /**
   * Command. Runs one chip method; a failure is posted to the main thread and re-thrown.
   *
   * @param {{op: string, args: any[]}} message
   */
  call({op, args}) {
    try {
      if (!CHIP_METHODS.includes(op)) throw new Error(`floe8-chip: unknown op "${op}"`);
      this.chip[op](...args);
    }
    catch (error) {
      this.port.postMessage({type: "error", message: error.message, stack: error.stack});
      throw error;
    }
  }

  /**
   * Command. Renders one block (stereo) and posts the status when due.
   *
   * @param {Float32Array[][]} inputs - unused
   * @param {Float32Array[][]} outputs - outputs[0] = [left, right]
   * @returns {boolean} true: keep the processor alive
   */
  process(inputs, outputs) {
    const [left, right] = outputs[0];
    this.chip.render(left, right, left.length);
    this.framesUntilStatus -= left.length;
    if (this.framesUntilStatus <= 0) {
      this.framesUntilStatus += this.framesPerStatus;
      const status = this.chip.status();
      this.port.postMessage({type: "status", status}, status.scope.map(scope => scope.buffer));
    }
    return true;
  }
}

registerProcessor("floe8-chip", Floe8ChipProcessor);
