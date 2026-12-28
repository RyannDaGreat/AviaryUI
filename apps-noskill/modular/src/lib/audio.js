// Audio host: owns the AudioContext and the DSP engine.
// Secure contexts (https / localhost): the Engine runs inside an AudioWorklet.
// Insecure contexts (plain http on a LAN IP): AudioWorklet does not exist, so the very same Engine runs
// on the main thread inside a ScriptProcessorNode. Never silent: callers get a clear status + message.
import workletUrl from '../dsp/worklet.js?worker&url';
import { Engine } from '../dsp/engine.js';
import { encodeWav } from './wav.js';

export const audio = {
  ctx: null,
  node: null,
  engine: null,
  mode: 'off', // 'off' | 'worklet' | 'script'
  sampleRate: 48000,
  onMessage: null,
  onStatus: null,
  starting: null,
  recChunksL: [],
  recChunksR: [],
  recFrames: 0,
  recResolve: null,

  get running() { return !!this.ctx && this.ctx.state === 'running'; },

  send(msg) {
    if (this.mode === 'worklet') this.node.port.postMessage(msg);
    else if (this.mode === 'script') {
      try { this.engine.handle(msg); } catch (e) { this.onMessage && this.onMessage({ t: 'error', msg: String(e && e.stack || e) }); }
    }
  },

  async start() {
    if (this.starting) return this.starting;
    if (this.ctx) {
      if (this.ctx.state !== 'running') { try { await this.ctx.resume(); } catch (e) { /* reported below */ } }
      this.onStatus && this.onStatus();
      return;
    }
    this.starting = this._start().finally(() => { this.starting = null; });
    return this.starting;
  },

  async _start() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('This browser has no Web Audio API, so Penguin Modular cannot make sound.');
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.sampleRate = ctx.sampleRate;
    const handle = (m) => this._incoming(m);
    let workletError = null;
    if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
      try {
        await ctx.audioWorklet.addModule(workletUrl);
        const node = new AudioWorkletNode(ctx, 'penguin-engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
        node.port.onmessage = (e) => handle(e.data);
        node.connect(ctx.destination);
        this.node = node;
        this.mode = 'worklet';
      } catch (e) {
        workletError = e;
      }
    }
    if (this.mode === 'off') {
      // Fallback: same engine on the main thread.
      const eng = new Engine(ctx.sampleRate, (m) => handle(m));
      const SIZE = 2048;
      const proc = ctx.createScriptProcessor(SIZE, 0, 2);
      proc.onaudioprocess = (e) => {
        try { eng.render(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1), SIZE); }
        catch (err) { handle({ t: 'error', msg: String(err && err.stack || err) }); }
      };
      proc.connect(ctx.destination);
      this.engine = eng;
      this.node = proc;
      this.mode = 'script';
      this.fallbackReason = workletError ? String(workletError.message || workletError)
        : (window.isSecureContext ? 'AudioWorklet unavailable' : 'insecure context (AudioWorklet needs https or localhost)');
    }
    ctx.onstatechange = () => this.onStatus && this.onStatus();
    if (ctx.state !== 'running') { try { await ctx.resume(); } catch (e) { /* user gesture needed */ } }
    this.onStatus && this.onStatus();
  },

  async suspend() { if (this.ctx) { await this.ctx.suspend(); this.onStatus && this.onStatus(); } },
  async resume() { if (this.ctx) { await this.ctx.resume(); this.onStatus && this.onStatus(); } },

  _incoming(m) {
    if (m.t === 'rec') {
      this.recChunksL.push(m.L); this.recChunksR.push(m.R);
      this.recFrames += m.L.length;
      if (m.final && this.recResolve) {
        const L = concat(this.recChunksL), R = concat(this.recChunksR);
        this.recChunksL = []; this.recChunksR = [];
        const r = this.recResolve; this.recResolve = null;
        r({ L, R, sr: this.sampleRate });
      }
      return;
    }
    this.onMessage && this.onMessage(m);
  },

  startRec() {
    this.recChunksL = []; this.recChunksR = []; this.recFrames = 0;
    this.send({ t: 'rec', on: true });
  },
  stopRec() {
    return new Promise((resolve) => {
      this.recResolve = resolve;
      this.send({ t: 'rec', on: false });
    }).then(({ L, R, sr }) => ({ blob: encodeWav(L, R, sr), seconds: L.length / sr, frames: L.length, L, R, sr }));
  },
};

function concat(chunks) {
  let n = 0;
  for (const c of chunks) n += c.length;
  const out = new Float32Array(n);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
