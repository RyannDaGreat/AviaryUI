/**
 * Web Worker: runs AI decisions off the page's thread. Receives `{id, state, level}`, answers `{id, action, why, stats, ms}`
 * or `{id, error}`. The card pool is registered by the import below.
 */
import '../cards/index.js';
import {decide} from './index.js';

self.onmessage = ({data: {id, state, level}}) => {
  const started = performance.now();
  try {
    const result = decide(state, level);
    self.postMessage({id, ...result, ms: performance.now() - started});
  } catch (e) {
    self.postMessage({id, error: e.stack || String(e)});
  }
};
