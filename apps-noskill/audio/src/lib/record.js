// Microphone capture: device list, input metering, recording through an AudioWorklet
// (ScriptProcessor fallback). Uses its own AudioContext at the device's native rate.

const workletCode = `
class PgRec extends AudioWorkletProcessor {
  constructor() { super(); this.n = 0; this.bufs = null; this.N = 4096; }
  process(inputs) {
    const inp = inputs[0];
    if (!inp || !inp.length) return true;
    const nch = inp.length;
    if (!this.bufs || this.bufs.length !== nch) { this.bufs = []; for (let k = 0; k < nch; k++) this.bufs.push(new Float32Array(this.N)); this.n = 0; }
    const len = inp[0].length;
    for (let k = 0; k < nch; k++) this.bufs[k].set(inp[k], this.n);
    this.n += len;
    if (this.n + 128 > this.N) {
      const out = this.bufs.map((b) => b.slice(0, this.n));
      this.port.postMessage(out, out.map((b) => b.buffer));
      this.n = 0;
    }
    return true;
  }
}
registerProcessor('pg-rec', PgRec);
`;

export const rec = {
  ctx: null,
  stream: null,
  src: null,
  analyser: null,
  anaL: null,
  anaR: null,
  node: null,
  mute: null,
  monitorGain: null,
  active: false,
  paused: false,
  chunks: [],
  nch: 1,
  rate: 44100,
  onChunk: null,
  bufL: null,
  bufR: null,
  deviceId: '',
  label: '',
};

export function micAvailable() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

export async function listInputs() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return [];
  const all = await navigator.mediaDevices.enumerateDevices();
  return all.filter((d) => d.kind === 'audioinput').map((d, i) => ({ deviceId: d.deviceId, label: d.label || 'Microphone ' + (i + 1) }));
}
export async function listOutputs() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return [];
  const all = await navigator.mediaDevices.enumerateDevices();
  return all.filter((d) => d.kind === 'audiooutput').map((d, i) => ({ deviceId: d.deviceId, label: d.label || 'Speaker ' + (i + 1) }));
}

export function isMonitoring() {
  return !!rec.stream;
}

export async function startMonitor(opts = {}) {
  if (!micAvailable()) {
    const e = new Error(window.isSecureContext
      ? 'This browser does not expose a microphone API.'
      : 'Microphone access is blocked because this page is not a secure context (plain http on a network address). Open the app via https:// or http://localhost, or import a recording instead.');
    e.code = window.isSecureContext ? 'UNSUPPORTED' : 'INSECURE';
    throw e;
  }
  stopMonitor();
  const audio = {
    echoCancellation: !!opts.echoCancel,
    noiseSuppression: !!opts.noiseSuppress,
    autoGainControl: !!opts.autoGain,
  };
  if (opts.deviceId) audio.deviceId = { exact: opts.deviceId };
  if (opts.channels) audio.channelCount = { ideal: opts.channels };
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio });
  } catch (err) {
    if (opts.deviceId && err && err.name === 'OverconstrainedError') {
      delete audio.deviceId;
      stream = await navigator.mediaDevices.getUserMedia({ audio });
    } else throw err;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC({ latencyHint: 'interactive' });
  if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
  const track = stream.getAudioTracks()[0];
  const st = track ? track.getSettings() : {};
  rec.ctx = ctx;
  rec.stream = stream;
  rec.rate = ctx.sampleRate;
  rec.nch = Math.max(1, Math.min(2, opts.channels === 1 ? 1 : st.channelCount || 1));
  rec.deviceId = st.deviceId || opts.deviceId || '';
  rec.label = track ? track.label : '';
  const src = ctx.createMediaStreamSource(stream);
  rec.src = src;
  const split = ctx.createChannelSplitter(2);
  const aL = ctx.createAnalyser(), aR = ctx.createAnalyser();
  aL.fftSize = aR.fftSize = 1024;
  aL.smoothingTimeConstant = aR.smoothingTimeConstant = 0;
  src.connect(split);
  split.connect(aL, 0);
  split.connect(aR, rec.nch > 1 ? 1 : 0);
  rec.anaL = aL; rec.anaR = aR;
  rec.bufL = new Float32Array(1024); rec.bufR = new Float32Array(1024);
  rec.mute = ctx.createGain();
  rec.mute.gain.value = 0;
  rec.mute.connect(ctx.destination);
  rec.monitorGain = ctx.createGain();
  rec.monitorGain.gain.value = 0;
  src.connect(rec.monitorGain);
  rec.monitorGain.connect(ctx.destination);
  // capture node
  let node = null;
  if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
    try {
      const url = URL.createObjectURL(new Blob([workletCode], { type: 'text/javascript' }));
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      node = new AudioWorkletNode(ctx, 'pg-rec', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: rec.nch, channelCountMode: 'explicit', outputChannelCount: [rec.nch] });
      node.port.onmessage = (e) => handleChunk(e.data);
    } catch { node = null; }
  }
  if (!node) {
    const sp = ctx.createScriptProcessor(4096, rec.nch, rec.nch);
    sp.onaudioprocess = (e) => {
      const out = [];
      for (let k = 0; k < rec.nch; k++) out.push(new Float32Array(e.inputBuffer.getChannelData(k)));
      handleChunk(out);
    };
    node = sp;
  }
  src.connect(node);
  node.connect(rec.mute);
  rec.node = node;
  return { label: rec.label, rate: rec.rate, channels: rec.nch };
}

function handleChunk(chs) {
  if (!rec.active || rec.paused) return;
  rec.chunks.push(chs);
  if (rec.onChunk) rec.onChunk(chs);
}

export function setMonitorThrough(on) {
  if (rec.monitorGain) rec.monitorGain.gain.value = on ? 1 : 0;
}

export function stopMonitor() {
  rec.active = false;
  rec.paused = false;
  try { rec.node && rec.node.disconnect(); } catch { /* ignore */ }
  if (rec.node && rec.node.port) rec.node.port.onmessage = null;
  if (rec.node && 'onaudioprocess' in rec.node) rec.node.onaudioprocess = null;
  if (rec.stream) rec.stream.getTracks().forEach((t) => t.stop());
  if (rec.ctx) { try { rec.ctx.close(); } catch { /* ignore */ } }
  rec.ctx = rec.stream = rec.src = rec.node = rec.anaL = rec.anaR = null;
}

export function beginRecording(onChunk) {
  rec.chunks = [];
  rec.onChunk = onChunk;
  rec.paused = false;
  rec.active = true;
}
export function pauseRecording(p) { rec.paused = p; }

export function endRecording() {
  rec.active = false;
  rec.paused = false;
  const nch = rec.nch;
  let total = 0;
  for (const c of rec.chunks) total += c[0].length;
  const out = [];
  for (let k = 0; k < nch; k++) out.push(new Float32Array(total));
  let o = 0;
  for (const c of rec.chunks) {
    for (let k = 0; k < nch; k++) out[k].set(c[Math.min(k, c.length - 1)], o);
    o += c[0].length;
  }
  rec.chunks = [];
  rec.onChunk = null;
  return { chans: out, rate: rec.rate };
}

const lv = { l: 0, r: 0, rmsL: 0, rmsR: 0, on: false };
export function readInputLevel() {
  if (!rec.anaL) { lv.l = lv.r = lv.rmsL = lv.rmsR = 0; lv.on = false; return lv; }
  rec.anaL.getFloatTimeDomainData(rec.bufL);
  rec.anaR.getFloatTimeDomainData(rec.bufR);
  const calc = (b) => { let pk = 0, sq = 0; for (let i = 0; i < b.length; i++) { const a = Math.abs(b[i]); if (a > pk) pk = a; sq += b[i] * b[i]; } return [pk, Math.sqrt(sq / b.length)]; };
  const [lp, lr] = calc(rec.bufL), [rp, rr] = calc(rec.bufR);
  lv.l = lp; lv.r = rp; lv.rmsL = lr; lv.rmsR = rr; lv.on = true;
  return lv;
}
