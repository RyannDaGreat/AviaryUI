/**
 * Autosave: a copy of the running solo world in IndexedDB (the browser's own store, no file picker, survives a tab the OS killed), written every AUTOSAVE_EVERY_S seconds, when the page goes to the
 * background (iOS may end it there) and when the memory governor is about to refuse more land. The title screen offers it back (ui/Title.svelte, "Continue"). A world file saved by the player is
 * unaffected: this is one slot, the newest copy, not a save system.
 */

/** Seconds between two copies while playing: a killed tab loses at most this much. The copy is the same JSON a world file holds (edits, pack, containers: small), written off the frame in one transaction. */
export const AUTOSAVE_EVERY_S = 60;

const DB_NAME = "penguin-voxel-autosave", STORE = "saves", SLOT = "latest";

/** Query. Opens the database (made on first use). @returns {Promise<IDBDatabase>} */
const open = () => new Promise((resolve, reject) => {
  const req = indexedDB.open(DB_NAME, 1);
  req.onupgradeneeded = () => req.result.createObjectStore(STORE);
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

/** Command/Query (IndexedDB). Runs one request in a transaction and resolves with its result. */
async function run(mode, fn) {
  const db = await open();
  try { return await new Promise((resolve, reject) => { const req = fn(db.transaction(STORE, mode).objectStore(STORE)); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); }); }
  finally { db.close(); }
}

/**
 * Pure function. The words for the Continue button: the world's name and how long ago it was saved.
 *
 * @param {{name: string, savedAt: number}} save
 * @param {number} now - Date.now()
 * @returns {string}
 *
 * @example continueLabel({name: "New world", savedAt: 1000000}, 1000000 + 90 * 1000) // "Continue New world, saved 1 min ago"
 * @example continueLabel({name: "Kyoto", savedAt: 0}, 3 * 3600 * 1000) // "Continue Kyoto, saved 3 h ago"
 * @example continueLabel({name: "Kyoto", savedAt: 0}, 10 * 1000) // "Continue Kyoto, saved just now"
 */
export function continueLabel({name, savedAt}, now) {
  const s = Math.max(0, (now - savedAt) / 1000), ago = s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`;
  return `Continue ${name}, saved ${ago}`;
}

export class Autosave {
  /**
   * @param {() => {name: string, text: string}|null} read - the world as a save file's text, or null when nothing is being played (the page builds it: it knows the save format and whether play is online)
   */
  constructor(read) { this.read = read; this.timer = 0; this.lastAt = 0; }

  /** Command. Starts the timer. */
  start() { this.timer = setInterval(() => this.now("timer"), AUTOSAVE_EVERY_S * 1000); }

  /** Command. Stops the timer. */
  stop() { clearInterval(this.timer); }

  /**
   * Command (writes IndexedDB). Writes the copy now. Returns when it is stored; nothing is written when no world is being played.
   * @param {string} why - for the console ("timer", "hidden", "memory", "context lost")
   * @returns {Promise<boolean>} whether a copy was written
   */
  async now(why) {
    const save = this.read();
    if (!save) return false;
    await run("readwrite", s => s.put({name: save.name, text: save.text, savedAt: Date.now(), why}, SLOT));
    this.lastAt = Date.now();
    return true;
  }

  /** Query (IndexedDB). The newest copy, or undefined. @returns {Promise<{name: string, text: string, savedAt: number, why: string}|undefined>} */
  static latest() { return run("readonly", s => s.get(SLOT)); }
}
