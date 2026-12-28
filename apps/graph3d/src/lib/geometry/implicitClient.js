/**
 * Command module: runs marching-cubes jobs in a small pool of implicit.worker.js workers. The latest job per key
 * (one key per implicit row) wins: older jobs for the same key resolve {stale: true} at once, and a job still waiting
 * in the queue is never run. A superseded job that is already running finishes (its result is dropped), so while a
 * slider is dragged the row still updates with intermediate results instead of freezing until the drag ends.
 */

// One core stays free for the main thread (rendering, UI). At most 4 workers: the latest-job-per-row rule means
// only rows that change at the same moment run together (rarely more than a few), and each extra worker costs a
// module load plus up to ~25 MB of field and edge maps at 96^3, so more workers would mostly sit idle.
const MAX_WORKERS = 4;
const POOL_SIZE = Math.max(1, Math.min((globalThis.navigator?.hardwareConcurrency ?? 2) - 1, MAX_WORKERS));

const slots = [];       // {worker, entry|null}
const queue = [];       // entries waiting for a free worker
const latest = new Map(); // key -> newest entry
let nextId = 1;

/**
 * Command (creates a Worker). A pool slot with a fresh module worker.
 */
function makeSlot() {
  const slot = { worker: new Worker(new URL('./implicit.worker.js', import.meta.url), { type: 'module' }), entry: null };
  slot.worker.onmessage = ({ data }) => finish(slot, data);
  slot.worker.onerror = (event) => {
    const entry = slot.entry;
    slot.entry = null;
    if (entry && !entry.stale) entry.reject(new Error(`implicit worker failed: ${event.message ?? 'unknown error'}`));
    pump();
  };
  return slot;
}

/**
 * Command (mutates the pool and resolves the job's promise). Handles a worker's reply.
 */
function finish(slot, data) {
  const entry = slot.entry;
  slot.entry = null;
  if (entry && !entry.stale) {
    latest.delete(entry.key);
    const { id: _replyId, ...result } = data;
    entry.resolve(result);
  }
  pump();
}

/**
 * Command (posts queued jobs to idle workers, creating workers up to POOL_SIZE).
 */
function pump() {
  while (queue.length) {
    let slot = slots.find((s) => !s.entry);
    if (!slot && slots.length < POOL_SIZE) slots.push(slot = makeSlot());
    if (!slot) return;
    const entry = queue.shift();
    slot.entry = entry;
    slot.worker.postMessage({ id: entry.id, ...entry.job });
  }
}

/**
 * Command (queues work on the worker pool). Triangulates an implicit surface off the main thread.
 * untested (needs a browser Worker; the worker's marchingCubes and buildFieldFn are tested in Node).
 *
 * @param {string} key - one per row; a newer request with the same key supersedes this one
 * @param {{src: string, P: object, bounds: object, res: number[], colorSrc?: string|null}} job - see implicit.worker.js
 * @returns {Promise<{positions, normals, indices, values, ms} | {error: string} | {stale: true}>}
 *   rejects only when the worker itself fails to load or crashes
 */
export function requestImplicit(key, job) {
  return new Promise((resolve, reject) => {
    const previous = latest.get(key);
    if (previous) {
      previous.stale = true;
      const queued = queue.indexOf(previous);
      if (queued >= 0) queue.splice(queued, 1);
      previous.resolve({ stale: true });
    }
    const entry = { key, id: nextId++, job, resolve, reject, stale: false };
    latest.set(key, entry);
    queue.push(entry);
    pump();
  });
}
