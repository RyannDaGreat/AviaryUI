// Web worker wrapper around implicit-core.
import { runImplicit } from './implicit-core.js';

self.onmessage = (ev) => {
  const job = ev.data;
  try {
    const out = runImplicit(job);
    self.postMessage({ id: job.id, ok: true, ...out }, [out.positions.buffer, out.normals.buffer, out.index.buffer]);
  } catch (e) {
    self.postMessage({ id: job.id, ok: false, error: String(e && e.message || e) });
  }
};
