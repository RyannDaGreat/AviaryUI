// Whisper worker: loads the model from files shipped with the site and runs recognition off the main thread.
import wasmAsyncify from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url';
import mjsAsyncify from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs?url';
import wasmPlain from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';
import mjsPlain from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url';
import { configureEnv, loadTranscriber, transcribePcm, detectLanguage, MODELS } from './asr-core.js';

let transcriber = null;
let loaded = { model: null, device: null };
let configured = false;
let stopFlag = { stopped: false, stop: null };
let chain = Promise.resolve();
let gpuBroken = false; // set when the WebGPU engine failed once; we stay on WASM afterwards

const post = (msg) => self.postMessage(msg);

async function pickDevice(pref) {
  if (gpuBroken) return { device: 'wasm', note: 'The WebGPU engine failed on this machine — using the WASM (CPU) engine.' };
  if (pref === 'wasm') return { device: 'wasm', note: 'WASM (CPU) selected.' };
  if (!('gpu' in navigator)) {
    return {
      device: 'wasm',
      note: self.isSecureContext
        ? 'WebGPU is not available in this browser — using the WASM (CPU) engine.'
        : 'WebGPU needs a secure context (https or localhost). This page is on plain http, so the WASM (CPU) engine is used.',
    };
  }
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return { device: 'wasm', note: 'No WebGPU adapter found — using the WASM (CPU) engine.' };
    if (!adapter.features.has('shader-f16')) return { device: 'wasm', note: 'This GPU lacks shader-f16 support — using the WASM (CPU) engine.' };
    return { device: 'webgpu', note: 'WebGPU available.' };
  } catch (e) {
    return { device: 'wasm', note: 'WebGPU failed to initialise (' + (e.message || e) + ') — using the WASM (CPU) engine.' };
  }
}

async function ensureModel({ model, devicePref, baseUrl }) {
  if (!configured) {
    // Safari before 26 without WebGPU needs the plain (non-asyncify) build.
    const ua = self.navigator.userAgent;
    const oldSafari = /Safari\//.test(ua) && !/Chrome|Chromium|Edg|Android/.test(ua) && !('gpu' in navigator) && (+(/Version\/(\d+)/.exec(ua) || [])[1] || 0) < 26;
    configureEnv({
      // a same-origin *path* (not a full URL) makes transformers.js treat it as local files
      modelBase: new URL(__MODELS_PATH__, baseUrl).pathname,
      wasmUrls: oldSafari ? { mjs: mjsPlain, wasm: wasmPlain } : { mjs: mjsAsyncify, wasm: wasmAsyncify },
    });
    configured = true;
  }
  if (transcriber && loaded.model === model && (devicePref === 'auto' || devicePref === loaded.device)) return loaded;
  if (transcriber) {
    try { await transcriber.dispose?.(); } catch {}
    transcriber = null;
  }
  let { device, note } = await pickDevice(devicePref === 'auto' ? 'auto' : devicePref);
  post({ type: 'status', stage: 'loading', device, note, model });
  const files = new Map();
  const onProgress = (p) => {
    if (p.file && (p.status === 'progress' || p.status === 'download' || p.status === 'initiate' || p.status === 'done')) {
      const f = files.get(p.file) || { loaded: 0, total: 0 };
      if (p.total) f.total = p.total;
      if (p.status === 'progress' && p.loaded != null) f.loaded = p.loaded;
      if (p.status === 'done') f.loaded = f.total || f.loaded;
      files.set(p.file, f);
      let l = 0, t = 0;
      for (const v of files.values()) { l += v.loaded; t += v.total; }
      post({ type: 'load-progress', loaded: l, total: t, file: p.file });
    }
  };
  try {
    transcriber = await loadTranscriber({ model, device, onProgress });
  } catch (e) {
    if (device === 'webgpu') {
      note = 'WebGPU engine failed to start (' + (e.message || e) + ') — falling back to the WASM (CPU) engine.';
      device = 'wasm';
      files.clear();
      post({ type: 'status', stage: 'loading', device, note, model });
      transcriber = await loadTranscriber({ model, device, onProgress });
    } else throw e;
  }
  loaded = { model, device, note };
  post({ type: 'status', stage: 'ready', device, note, model });
  return loaded;
}

async function runJob(msg) {
  const { id } = msg;
  try {
    try {
      await runJobOnce(msg);
    } catch (e) {
      // A WebGPU engine that loads but then fails mid-run: switch to WASM and try once more.
      if (loaded.device === 'webgpu' && !stopFlag.stopped) {
        console.warn('WebGPU run failed, retrying on WASM:', e);
        gpuBroken = true;
        try { await transcriber?.dispose?.(); } catch {}
        transcriber = null;
        post({ type: 'notice', text: 'The WebGPU engine failed (' + ((e && e.message) || e) + ') — retrying on the WASM (CPU) engine.' });
        await runJobOnce({ ...msg, devicePref: 'wasm' });
      } else throw e;
    }
  } catch (e) {
    console.error(e);
    post({ type: 'result', id, ok: false, error: (e && e.message) || String(e) });
  }
}

async function runJobOnce(msg) {
  const { id, kind } = msg;
  {
    if (kind === 'load') {
      const l = await ensureModel(msg);
      post({ type: 'result', id, ok: true, device: l.device, note: l.note });
      return;
    }
    const l = await ensureModel(msg);
    stopFlag = { stopped: false, stop: null };
    if (kind === 'detect') {
      const langs = await detectLanguage(transcriber, msg.pcm);
      post({ type: 'result', id, ok: true, langs });
      return;
    }
    if (kind === 'draft') {
      const r = await transcriber(msg.pcm, { task: 'transcribe', ...(msg.language ? { language: msg.language } : {}) });
      post({ type: 'result', id, ok: true, text: (r.text || '').trim() });
      return;
    }
    if (kind === 'transcribe') {
      let language = msg.language;
      let langs = null;
      if (!language || language === 'auto') {
        post({ type: 'phase', id, phase: 'detect' });
        langs = await detectLanguage(transcriber, msg.pcm);
        language = langs[0].code;
        post({ type: 'language', id, langs });
      }
      const t0 = performance.now();
      const dur = msg.pcm.length / 16000;
      const res = await transcribePcm(transcriber, msg.pcm, {
        language,
        task: msg.task || 'transcribe',
        signal: stopFlag,
        shouldStop: () => stopFlag.stopped,
        onStart: (info) => post({ type: 'window-start', id, ...info }),
        onStream: (text, info, ts) => post({ type: 'stream', id, text, index: info.index, at: Math.min(info.to, info.from + ts) }),
        onWindow: (words, info) => {
          const done = info.to;
          const elapsed = (performance.now() - t0) / 1000;
          post({ type: 'window', id, words, ...info, audioDone: done, duration: dur, elapsed });
        },
      });
      post({ type: 'result', id, ok: true, words: res.words, language, langs, stopped: stopFlag.stopped, device: l.device, elapsed: (performance.now() - t0) / 1000 });
      return;
    }
    throw new Error('Unknown job ' + kind);
  }
}

self.onmessage = (ev) => {
  const msg = ev.data;
  if (msg.kind === 'cancel') {
    stopFlag.stopped = true;
    stopFlag.stop?.();
    return;
  }
  chain = chain.then(() => runJob(msg));
};

post({ type: 'hello', models: Object.keys(MODELS) });
