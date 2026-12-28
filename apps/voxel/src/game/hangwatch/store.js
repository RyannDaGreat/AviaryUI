/**
 * Where the hang watchdog keeps its report: one IndexedDB record, written by the worker (a frozen page cannot write) and read by the page after a reload. IndexedDB works in workers and
 * survives a killed tab; localStorage is not reachable from a worker.
 */

const DB_NAME = "penguin-voxel-freeze";
const STORE = "reports";
/** The one record: the last stall (a new stall replaces it). */
const LAST = "last";
/** The record of the stall the player has seen: its `startedAt`. Separate from LAST because the worker rewrites LAST every second while a page stays frozen. */
const SEEN = "seen";

/** Query. Opens the database (made on first use). @returns {Promise<IDBDatabase>} */
const open = () => new Promise((resolve, reject) => {
  const req = indexedDB.open(DB_NAME, 1);
  req.onupgradeneeded = () => req.result.createObjectStore(STORE);
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

/** Command/Query (IndexedDB). Runs `fn(store)` in one transaction and resolves with the request's result. */
async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally { db.close(); }
}

/** Command. Saves the last report. @param {object} report @returns {Promise<void>} */
export const saveReport = report => run("readwrite", s => s.put(report, LAST));

/** Query. The last report ({..., seen: boolean}), or undefined when the game never froze. @returns {Promise<object|undefined>} */
export async function loadReport() {
  const [r, seen] = await Promise.all([run("readonly", s => s.get(LAST)), run("readonly", s => s.get(SEEN))]);
  return r && {...r, seen: seen === r.startedAt};
}

/** Command. Marks the last report as shown to the player (so the banner does not come again). @returns {Promise<void>} */
export async function markSeen() {
  const r = await run("readonly", s => s.get(LAST));
  if (r) await run("readwrite", s => s.put(r.startedAt, SEEN));
}
