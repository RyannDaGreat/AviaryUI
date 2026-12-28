// Main-thread wrapper around the Whisper worker.
let worker = null;
let seq = 1;
const pending = new Map();
const listeners = new Set();

export const baseUrl = () => new URL(import.meta.env.BASE_URL, location.href).href;

export function onWorkerEvent(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./asr.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (ev) => {
    const m = ev.data;
    if (m.type === 'result') {
      const p = pending.get(m.id);
      if (p) {
        pending.delete(m.id);
        m.ok ? p.resolve(m) : p.reject(new Error(m.error || 'Recognition failed'));
      }
      return;
    }
    const p = m.id && pending.get(m.id);
    if (p && p.on) p.on(m);
    for (const l of listeners) l(m);
  };
  worker.onerror = (e) => {
    const err = new Error('The recognition worker crashed: ' + (e.message || 'unknown error'));
    for (const [, p] of pending) p.reject(err);
    pending.clear();
    worker = null;
    for (const l of listeners) l({ type: 'crash', error: err.message });
  };
  return worker;
}

export function request(msg, { on, transfer } = {}) {
  const w = ensureWorker();
  const id = seq++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, on });
    w.postMessage({ ...msg, id, baseUrl: baseUrl() }, transfer || []);
  }).finally(() => {});
}

let cancelTimer = 0;
/**
 * Ask the worker to stop. The worker checks between windows; WASM inference is one long synchronous
 * stretch that cannot receive messages, so if it has not stopped shortly we terminate the worker
 * (the model is simply reloaded from the site's files on the next run).
 */
export function cancelJobs() {
  if (!worker) return;
  worker.postMessage({ kind: 'cancel' });
  clearTimeout(cancelTimer);
  cancelTimer = setTimeout(() => {
    if (!pending.size || !worker) return;
    worker.terminate();
    worker = null;
    for (const [, p] of pending) p.resolve({ ok: true, stopped: true, words: [], terminated: true });
    pending.clear();
    for (const l of listeners) l({ type: 'terminated' });
  }, 1500);
}

export function loadModel(model, devicePref) {
  return request({ kind: 'load', model, devicePref });
}

export function detect(pcm, model, devicePref) {
  return request({ kind: 'detect', pcm, model, devicePref }, { transfer: [pcm.buffer] });
}

export function transcribe(pcm, { model, devicePref, language, task }, on) {
  return request({ kind: 'transcribe', pcm, model, devicePref, language, task }, { on, transfer: [pcm.buffer] });
}

export function draft(pcm, { model, devicePref, language }) {
  return request({ kind: 'draft', pcm, model, devicePref, language }, { transfer: [pcm.buffer] });
}
