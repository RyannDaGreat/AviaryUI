// Runs DSP effects in a Web Worker (falls back to the main thread if workers are unavailable).
import { runEffect, getNoiseProfile } from './dsp/effects.js';

let worker = null;
let workerFailed = false;
let seq = 1;
const pending = new Map();

function getWorker() {
  if (worker || workerFailed) return worker;
  try {
    worker = new Worker(new URL('./dsp.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const d = e.data;
      const p = pending.get(d.id);
      if (!p) return;
      if (d.progress != null) { p.onProgress && p.onProgress(d.progress); return; }
      pending.delete(d.id);
      if (d.ok) p.resolve(d.result); else p.reject(new Error(d.error));
    };
    worker.onerror = (e) => {
      const msg = e.message || 'worker error';
      for (const p of pending.values()) p.reject(new Error(msg));
      pending.clear();
      worker = null;
      workerFailed = true;
    };
  } catch {
    workerFailed = true;
    worker = null;
  }
  return worker;
}

function copyChans(chans) {
  return chans.map((c) => c.slice());
}

export function runEffectAsync(effect, chans, sr, params, onProgress) {
  const w = getWorker();
  if (!w) {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        try { resolve(runEffect(effect, chans, sr, params, { progress: onProgress })); } catch (e) { reject(e); }
      }, 20);
    });
  }
  return new Promise((resolve, reject) => {
    const id = seq++;
    pending.set(id, { resolve, reject, onProgress });
    const copies = copyChans(chans);
    w.postMessage({ id, op: 'effect', effect, chans: copies, sr, params }, copies.map((c) => c.buffer));
  });
}

export function noiseProfileAsync(chans, sr) {
  const w = getWorker();
  if (!w) return Promise.resolve(getNoiseProfile(chans, sr));
  return new Promise((resolve, reject) => {
    const id = seq++;
    pending.set(id, { resolve, reject });
    const copies = copyChans(chans);
    w.postMessage({ id, op: 'profile', chans: copies, sr }, copies.map((c) => c.buffer));
  });
}
