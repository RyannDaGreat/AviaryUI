import { Engine } from './engine.js';

class PenguinProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.eng = new Engine(sampleRate, (msg, tr) => this.port.postMessage(msg, tr || []));
    this.port.onmessage = (e) => {
      try { this.eng.handle(e.data); } catch (err) { this.port.postMessage({ t: 'error', msg: String(err && err.stack || err) }); }
    };
    this.port.postMessage({ t: 'ready', mode: 'worklet', sr: sampleRate });
  }
  process(inputs, outputs) {
    const out = outputs[0];
    try {
      this.eng.render(out[0], out[1] || out[0], out[0].length);
    } catch (err) {
      if (!this.failed) { this.failed = true; this.port.postMessage({ t: 'error', msg: String(err && err.stack || err) }); }
    }
    return true;
  }
}
registerProcessor('penguin-engine', PenguinProcessor);
