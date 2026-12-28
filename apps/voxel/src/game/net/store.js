/**
 * The online world on this computer: the change log (see log.js) and the player's own state (pack, position, atlas ...), in IndexedDB.
 * Every online player keeps a full copy of the changes they have seen, so any of them can pass the world on to the next one.
 *
 * Object stores: `columns` (column key -> flat cell list), `crates` (name -> record), `meta` (one record, key "log": {author, clock};
 * another, key "profile": the player's save object without edits).
 * Errors are thrown with a clear message. Nothing here is silent, and there is no fallback to memory: a world that cannot be kept must say so.
 */
import {ChangeLog} from "./log.js";

const DB_NAME = "penguin-voxel-online";
const DB_VERSION = 1;
const COLUMNS = "columns", CRATES = "crates", META = "meta";
const META_LOG = "log", META_PROFILE = "profile";
/** Length of the random author id (base 36 characters). It is kept in the database so it lasts across visits. */
const AUTHOR_LENGTH = 10;

/**
 * Pure function. A random author id.
 *
 * @param {() => number} [random]
 * @returns {string}
 *
 * @example newAuthor(() => 0) // "0000000000"
 */
export const newAuthor = (random = Math.random) => Array.from({length: AUTHOR_LENGTH}, () => Math.floor(random() * 36).toString(36)).join("");

/** Query. Wraps an IDBRequest in a promise. */
const asPromise = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });

/** Query. Resolves when a transaction has completed, rejects when it failed or was aborted. */
const finished = tx => new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error ?? new Error("the database transaction was aborted")); });

export class OnlineStore {
  /** Command. Opens (and on first use creates) the database. Throws when IndexedDB is missing or refuses. */
  static async open(name = DB_NAME) {
    if (!globalThis.indexedDB) throw new Error("This browser has no IndexedDB, so the online world cannot be kept on this computer.");
    const request = indexedDB.open(name, DB_VERSION);
    request.onupgradeneeded = () => { for (const store of [COLUMNS, CRATES, META]) request.result.createObjectStore(store); };
    const db = await asPromise(request).catch(err => { throw new Error(`Could not open the online world database: ${err?.message ?? err}`); });
    return new OnlineStore(db);
  }

  constructor(db) { this.db = db; }

  /**
   * Command. Reads everything: the change log and the saved player state.
   *
   * @returns {Promise<{log: ChangeLog, profile: object|null}>}
   */
  async load() {
    const tx = this.db.transaction([COLUMNS, CRATES, META], "readonly");
    const columns = tx.objectStore(COLUMNS), crates = tx.objectStore(CRATES), meta = tx.objectStore(META);
    const [keys, flats, crateKeys, crateRecords, logMeta, profile] = await Promise.all([
      asPromise(columns.getAllKeys()), asPromise(columns.getAll()), asPromise(crates.getAllKeys()), asPromise(crates.getAll()), asPromise(meta.get(META_LOG)), asPromise(meta.get(META_PROFILE)),
    ]);
    const log = new ChangeLog({author: logMeta?.author ?? newAuthor(), clock: logMeta?.clock ?? 0});
    keys.forEach((key, i) => log.mergeFlat(key, flats[i]));
    crateKeys.forEach((name, i) => log.mergeCrate(name, crateRecords[i].slots, crateRecords[i].clock, crateRecords[i].author));
    log.dirty.clear(); log.dirtyCrates.clear();
    return {log, profile: profile ?? null};
  }

  /**
   * Command. Writes what changed since the last save: the columns and crates marked dirty, the clock and author, and the profile when given.
   *
   * @param {ChangeLog} log
   * @param {object|null} [profile] - the player's save object (without edits), or null to leave the saved one as it is
   */
  async save(log, profile = null) {
    const dirty = [...log.dirty], dirtyCrates = [...log.dirtyCrates];
    log.dirty.clear(); log.dirtyCrates.clear();
    try {
      const tx = this.db.transaction([COLUMNS, CRATES, META], "readwrite");
      const done = finished(tx);
      const columns = tx.objectStore(COLUMNS), crates = tx.objectStore(CRATES), meta = tx.objectStore(META);
      for (const key of dirty) columns.put(log.flat(key), key);
      for (const name of dirtyCrates) crates.put(log.crates.get(name), name);
      meta.put({author: log.author, clock: log.clock}, META_LOG);
      if (profile) meta.put(profile, META_PROFILE);
      await done;
    } catch (err) {
      for (const key of dirty) log.dirty.add(key);
      for (const name of dirtyCrates) log.dirtyCrates.add(name);
      throw err; // the caller reports it; the changes stay marked so the next save tries again
    }
  }

  /** Command. Closes the connection. */
  close() { this.db.close(); }
}
