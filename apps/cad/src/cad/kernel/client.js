/**
 * Main-thread handle of the kernel worker (worker.js).
 *
 *   const kernel = createKernel();
 *   kernel.onprogress(p => ...);         // {stage, fraction?}; returns an unsubscribe function
 *   await kernel.ready;                  // OpenCascade + solver loaded (rejects if loading fails)
 *   const result = await kernel.rebuild(doc);   // null when a newer rebuild superseded this one
 *   const blob = await kernel.exportModel("step", bodyIds);
 *
 * Superseding: while a rebuild runs, only the newest requested rebuild waits; older waiting ones and the running
 * one (when a newer one waits) resolve to null, so stale results are never applied.
 */

/**
 * Command. Starts the kernel worker.
 *
 * @returns {{ready: Promise<{ms: number}>, rebuild: (doc: Object, upTo?: number|null) => Promise<Object|null>,
 *            exportModel: (format: "step"|"stl", bodyIds?: string[]) => Promise<Blob>,
 *            onprogress: (fn: Function) => () => void, terminate: () => void}}
 */
export function createKernel() {
  const worker = new Worker(new URL("./worker.js", import.meta.url), {type: "module"});
  const pending = new Map();  // message id -> {resolve, reject, kind}
  const listeners = new Set();
  let nextId = 1;
  let running = null;  // id of the rebuild the worker is doing
  let waiting = null;  // the newest rebuild request not yet sent: {doc, upTo, resolve, reject}
  let readyResolve, readyReject;
  const ready = new Promise((resolve, reject) => { readyResolve = resolve; readyReject = reject; });

  /** Command. Sends a request and registers its promise callbacks. */
  const send = (message, callbacks) => {
    const id = nextId++;
    pending.set(id, callbacks);
    worker.postMessage({...message, id});
    return id;
  };

  /** Command. Sends the waiting rebuild, if any. */
  const sendWaiting = () => {
    if (!waiting) return;
    const {doc, upTo, resolve, reject} = waiting;
    waiting = null;
    running = send({type: "rebuild", doc, upTo}, {resolve, reject});
  };

  /** Command. Settles the request a reply belongs to. */
  const settle = (id, settleWith) => {
    const callbacks = pending.get(id);
    if (!callbacks) throw new Error(`Kernel reply for unknown request ${id}`);
    pending.delete(id);
    if (id === running) {
      running = null;
      if (waiting) { callbacks.resolve(null); sendWaiting(); return; }  // a newer rebuild waits: this one is stale
    }
    settleWith(callbacks);
  };

  worker.onmessage = ({data}) => {
    if (data.type === "progress") { for (const fn of listeners) fn(data); return; }
    if (data.type === "ready") { readyResolve({ms: data.ms}); return; }
    if (data.type === "result") { settle(data.id, ({resolve}) => resolve(data.result)); return; }
    if (data.type === "error") {
      const error = Object.assign(new Error(data.message), {workerStack: data.stack});
      if (data.id === null) { readyReject(error); return; }
      settle(data.id, ({reject}) => reject(error));
      return;
    }
    throw new Error(`Unknown kernel message type "${data.type}"`);
  };
  worker.onerror = event => {
    const error = new Error(`Kernel worker failed: ${event.message}`);
    readyReject(error);
    for (const {reject} of pending.values()) reject(error);
    pending.clear();
    waiting?.reject(error);
    waiting = null;
  };
  worker.postMessage({type: "init"});

  return {
    ready,
    rebuild(doc, upTo = null) {
      const plain = JSON.parse(JSON.stringify(doc));  // documents are plain JSON (model.js); this also unwraps Svelte state proxies
      return new Promise((resolve, reject) => {
        waiting?.resolve(null);  // superseded before it was sent
        waiting = {doc: plain, upTo, resolve, reject};
        if (running === null) sendWaiting();
      });
    },
    exportModel(format, bodyIds = null) {
      return new Promise((resolve, reject) => {
        send({type: "export", format, bodyIds}, {
          resolve: ({buffer, mime}) => resolve(new Blob([buffer], {type: mime})),
          reject,
        });
      });
    },
    onprogress(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    terminate() {
      worker.terminate();
    },
  };
}
