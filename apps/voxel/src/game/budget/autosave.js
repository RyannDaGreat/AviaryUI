/**
 * Autosave: a copy of the running solo world in the world store (worlds/store.js: IndexedDB, and the storage folder when the world is in one), written every AUTOSAVE_EVERY_S seconds,
 * when the page goes to the background (iOS may end it there), when the memory governor is about to refuse more land and when the player leaves the world. The title screen lists the
 * worlds (ui/Worlds.svelte) and offers the newest back (ui/Title.svelte, "Continue"). A world file saved by the player is unaffected.
 */
/** Seconds between two copies while playing: a killed tab loses at most this much. The copy is the same JSON a world file holds (edits, pack, containers: small), written off the frame in one transaction. */
export const AUTOSAVE_EVERY_S = 60;

const LEGACY_DB = "penguin-voxel-autosave", LEGACY_STORE = "saves", LEGACY_SLOT = "latest";

export class Autosave {
  /**
   * @param {import("../worlds/store.js").WorldStore} store
   * @param {() => {id: string, save: object, text: string}|null} read - the world as a save object and its JSON, or null when nothing is being stored (the page builds it: it knows the save format, the world's id and whether play is online)
   */
  constructor(store, read) { this.store = store; this.read = read; this.timer = 0; this.lastAt = 0; }

  /** Command. Starts the timer. */
  start() { this.timer = setInterval(() => this.now("timer").catch(err => console.error("autosave failed", err)), AUTOSAVE_EVERY_S * 1000); }

  /** Command. Stops the timer. */
  stop() { clearInterval(this.timer); }

  /**
   * Command (writes IndexedDB, and the folder). Writes the copy now. Returns when it is stored; nothing is written when no world is being stored.
   * @param {string} why - for the console ("timer", "hidden", "memory", "context lost", "leave")
   * @returns {Promise<boolean>} whether a copy was written
   */
  async now(why) {
    const world = this.read();
    if (!world) return false;
    await this.store.save(world);
    this.lastAt = Date.now();
    return true;
  }
}

/**
 * Command (reads and deletes the old database). The one-slot autosave of earlier versions (database `penguin-voxel-autosave`) becomes a world in the list, once, then the old database
 * is deleted. Returns the new record, or null when there was no old autosave.
 *
 * @param {import("../worlds/store.js").WorldStore} store
 * @param {IDBFactory} [indexedDb]
 * @returns {Promise<object|null>}
 */
export async function adoptLegacyAutosave(store, indexedDb = globalThis.indexedDB) {
  const old = await new Promise((resolve, reject) => {
    const req = indexedDb.open(LEGACY_DB);
    let existed = true;
    req.onupgradeneeded = () => { existed = false; }; // opening a database that is not there makes it: it is deleted again below
    req.onsuccess = () => {
      const db = req.result;
      if (!existed || !db.objectStoreNames.contains(LEGACY_STORE)) { db.close(); resolve(null); return; }
      const get = db.transaction(LEGACY_STORE, "readonly").objectStore(LEGACY_STORE).get(LEGACY_SLOT);
      get.onsuccess = () => { db.close(); resolve(get.result ?? null); };
      get.onerror = () => { db.close(); reject(get.error); };
    };
    req.onerror = () => reject(req.error);
  });
  await new Promise((resolve, reject) => { const req = indexedDb.deleteDatabase(LEGACY_DB); req.onsuccess = resolve; req.onerror = () => reject(req.error); });
  if (!old) return null;
  return (await store.add({meta: {name: old.name, savedAt: old.savedAt}, text: old.text})).meta;
}
