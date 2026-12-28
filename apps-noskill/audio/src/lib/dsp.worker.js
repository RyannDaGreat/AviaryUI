import { runEffect, getNoiseProfile } from './dsp/effects.js';

self.onmessage = (e) => {
  const { id, op, chans, sr, params, effect } = e.data;
  try {
    let result;
    if (op === 'profile') {
      result = getNoiseProfile(chans, sr);
      self.postMessage({ id, ok: true, result });
      return;
    }
    const out = runEffect(effect, chans, sr, params, {
      progress: (p) => self.postMessage({ id, progress: p }),
    });
    self.postMessage({ id, ok: true, result: out }, out.map((c) => c.buffer));
  } catch (err) {
    self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
  }
};
