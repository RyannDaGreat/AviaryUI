import { Synth } from './synth.js';

// WebAudio output for the shared synth. AudioWorklet needs a secure context (https), so we use a
// ScriptProcessorNode which also works over plain http on a LAN address.
export class AudioEngine {
  constructor() {
    this.synth = new Synth(44100);
    this.ctx = null;
    this.node = null;
    this.status = 'idle'; // idle | running | unavailable | blocked
    this.error = '';
    this.muted = false;
    this.volume = 0.8;
    this.onStatus = null;
    this.userSuspended = false;
  }
  setCart(c) { this.synth.setCart(c); }
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().then(() => this.set('running')).catch(() => this.set('blocked'));
      return this.status === 'running' || this.status === 'blocked' || this.status === 'idle';
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.error = 'Web Audio is not supported by this browser'; this.set('unavailable'); return false; }
    try {
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.synth.setSampleRate(this.ctx.sampleRate);
      const node = this.ctx.createScriptProcessor(2048, 0, 2);
      node.onaudioprocess = (e) => {
        const L = e.outputBuffer.getChannelData(0), R = e.outputBuffer.getChannelData(1);
        this.synth.master = this.muted ? 0 : this.volume;
        this.synth.render(L, R, L.length);
      };
      node.connect(this.ctx.destination);
      this.node = node;
      if (this.ctx.state === 'suspended') this.ctx.resume().then(() => this.set('running')).catch(() => this.set('blocked'));
      else this.set('running');
      this.ctx.onstatechange = () => this.userSuspended || this.set(this.ctx.state === 'running' ? 'running' : 'blocked');
      return true;
    } catch (e) {
      this.error = 'Audio failed to start: ' + e.message;
      this.set('unavailable');
      return false;
    }
  }
  set(s) { this.status = s; if (this.onStatus) this.onStatus(s, this.error); }
}
