/**
 * The world store: every world on this device, by id. The working copy of each world is in the browser's IndexedDB (works in every browser; the backend is a small interface so the
 * tests can use a Map). A world can also be mirrored to a folder on disk (folder.js, Chromium only, opt-in per world) and given away as a zip (layout.js, any browser).
 *
 * The store never throws a folder problem away: a folder that needs permission, or a write that failed, is `folderIssue` (words for the screen) and is logged; a write that failed
 * for any other reason is thrown.
 */
import {metaOf, forkMeta, forkName, newestFirst, folderNameOf, slug} from "./record.js";
import {zipWorld, unzipWorlds, looksLikeZip} from "./layout.js";
import {StorageFolder, permissionOf} from "./folder.js";
import {fromSaveObject, SAVE_FORMAT} from "../save.js";
import {newWorldId, isWorldId} from "../net/invite.js";

const DB_NAME = "penguin-voxel-worlds", DB_VERSION = 1, META = "meta", SAVES = "saves", SETTINGS = "settings", FOLDER_SETTING = "folder";

/** Query/Command (IndexedDB). A backend over the browser's IndexedDB: three object stores (records, save texts, settings such as the folder handle). @returns {object} a backend (the same methods as `memoryBackend`) */
export function idbBackend(indexedDb = globalThis.indexedDB, name = DB_NAME) {
  let opening = null;
  const open = () => opening ??= new Promise((resolve, reject) => {
    const req = indexedDb.open(name, DB_VERSION);
    req.onupgradeneeded = () => { const db = req.result; db.createObjectStore(META, {keyPath: "id"}); db.createObjectStore(SAVES); db.createObjectStore(SETTINGS); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  /** Command/Query. Runs requests in one transaction over some stores; resolves when the transaction is complete, with the last request's result. */
  const run = async (stores, mode, fn) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      const result = fn(...stores.map(s => tx.objectStore(s)));
      tx.oncomplete = () => resolve(result.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };
  return {
    metas: () => run([META], "readonly", m => m.getAll()),
    meta: id => run([META], "readonly", m => m.get(id)),
    text: id => run([SAVES], "readonly", s => s.get(id)),
    put: (meta, text) => run([META, SAVES], "readwrite", (m, s) => { s.put(text, meta.id); return m.put(meta); }),
    putMeta: meta => run([META], "readwrite", m => m.put(meta)),
    del: id => run([META, SAVES], "readwrite", (m, s) => { s.delete(id); return m.delete(id); }),
    setting: key => run([SETTINGS], "readonly", s => s.get(key)),
    setSetting: (key, value) => run([SETTINGS], "readwrite", s => value === undefined ? s.delete(key) : s.put(value, key)),
  };
}

/** Query/Command. A backend in memory (the tests, and nothing else). @returns {object} a backend */
export function memoryBackend() {
  const metas = new Map(), texts = new Map(), settings = new Map();
  return {
    metas: async () => structuredClone([...metas.values()]),
    meta: async id => structuredClone(metas.get(id)),
    text: async id => texts.get(id),
    put: async (meta, text) => { metas.set(meta.id, structuredClone(meta)); texts.set(meta.id, text); },
    putMeta: async meta => { metas.set(meta.id, structuredClone(meta)); },
    del: async id => { metas.delete(id); texts.delete(id); },
    setting: async key => settings.get(key),
    setSetting: async (key, value) => { if (value === undefined) settings.delete(key); else settings.set(key, value); },
  };
}

/**
 * Command (asks the browser). Asks the browser not to delete this site's storage when it runs low on space. Without this a browser may evict IndexedDB.
 *
 * @param {{persist?: Function, persisted?: Function}} [storage] - navigator.storage
 * @returns {Promise<{supported: boolean, persisted: boolean}>}
 */
export async function requestPersistence(storage = globalThis.navigator?.storage) {
  if (!storage?.persist) return {supported: false, persisted: false};
  return {supported: true, persisted: (await storage.persisted()) || (await storage.persist())};
}

export class WorldStore {
  /**
   * @param {object} backend - idbBackend() or memoryBackend()
   * @param {{now?: () => number, newId?: () => string}} [options] - for the tests
   */
  constructor(backend, {now = Date.now, newId = newWorldId} = {}) {
    this.db = backend; this.now = now; this.newId = newId;
    /** The storage folder, or null. */
    this.folder = null;
    /** "none" (no folder), "granted", "prompt" (the browser asks again on a click) or "denied". */
    this.folderState = "none";
    /** Words for the screen when a world could not be mirrored to the folder, else "". */
    this.folderIssue = "";
    this.listeners = new Set();
  }

  /** Command. Calls `fn` whenever the folder state or issue changes. Returns the function that stops it. */
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  /** Command. Tells the listeners. */
  changed() { for (const fn of this.listeners) fn(this); }

  /** Query (IndexedDB). Every world's record, the most recently played first. @returns {Promise<object[]>} */
  async list() { return newestFirst(await this.db.metas()); }

  /** Query (IndexedDB). One world: its record and its save text. Throws when there is no such world. @returns {Promise<{meta: object, text: string}>} */
  async get(id) {
    const [meta, text] = await Promise.all([this.db.meta(id), this.db.text(id)]);
    if (!meta || text === undefined) throw new Error("This world is not on this device any more.");
    return {meta, text};
  }

  /**
   * Query (IndexedDB). The game's start spec of a world. The list's name wins over the name inside the save (a rename only changes the record).
   * @returns {Promise<{spec: object, meta: object}>}
   */
  async spec(id) {
    const {meta, text} = await this.get(id);
    return {spec: {...fromSaveObject(JSON.parse(text)), name: meta.name}, meta};
  }

  /**
   * Command (writes IndexedDB, and the folder when the world is in one). Saves a world under its id: makes the record the first time, keeps its created time, invite link, parent
   * and folder afterwards.
   *
   * @param {{id: string, save: object, text: string}} world - save: the save object (game/save.js toSaveObject); text: the same as JSON
   * @returns {Promise<object>} the record
   */
  async save({id, save, text}) {
    const old = await this.db.meta(id) ?? {};
    const meta = metaOf({id, save, bytes: text.length, now: this.now(), old});
    await this.db.put(meta, text);
    await this.mirror(meta, text);
    return meta;
  }

  /** Command. Renames a world (only the record; the world's own files are not touched). Throws when the name is empty. */
  async rename(id, name) {
    const clean = name.trim().replace(/\s+/g, " ");
    if (!clean) throw new Error("A world needs a name.");
    const {meta, text} = await this.get(id);
    const next = {...meta, name: clean};
    await this.db.putMeta(next);
    await this.mirror(next, text);
    return next;
  }

  /** Command. Deletes a world, and its folder in the storage folder when it has one. Throws when the folder cannot be reached: the world is then NOT deleted (it would come back from the folder). */
  async remove(id) {
    const meta = await this.db.meta(id);
    if (meta?.folderName && this.folder) {
      this.requireFolder();
      await this.folder.remove(meta.folderName);
    }
    await this.db.del(id);
  }

  /** Command. Forks a world: a copy that diverges (its own id and name, the same seed, era, edits and state; the parent is remembered; no invite link, no folder). @returns {Promise<object>} the new record */
  async fork(id) {
    const {meta, text} = await this.get(id);
    const names = (await this.db.metas()).map(m => m.name);
    const copy = forkMeta(meta, {id: this.newId(), name: forkName(meta.name, names), now: this.now()});
    await this.db.put(copy, text);
    return copy;
  }

  /** Command. Keeps the invite link id of a hosted world with the world, so the same link works after a reload. `inviteId` undefined forgets it. */
  async setInvite(id, inviteId) {
    const meta = await this.db.meta(id);
    if (!meta) throw new Error("This world is not on this device any more.");
    const {inviteId: dropped, ...rest} = meta;
    await this.db.putMeta(inviteId === undefined ? rest : {...rest, inviteId});
  }

  /**
   * Command. Adds a world from outside (a zip, a file, a folder). The save is checked (a damaged or foreign world throws and nothing is added). A world whose id is already here is added
   * as another world with a new id and "(imported)" in its name: it never replaces a world you have.
   *
   * @param {{meta?: object, text: string}} world
   * @param {{keepFolder?: boolean}} [options] - keepFolder: the world came from the storage folder and stays in it
   * @returns {Promise<{meta: object, copied: boolean}>}
   */
  async add({meta = {}, text}, {keepFolder = false} = {}) {
    const save = JSON.parse(text);
    if (save.format !== SAVE_FORMAT) throw new Error("This is not a Penguin Voxel world.");
    fromSaveObject(save); // throws for a newer version or a damaged world
    const known = isWorldId(meta.id) && !!(await this.db.meta(meta.id)), usable = isWorldId(meta.id) && !known;
    const id = usable ? meta.id : this.newId(), name = (meta.name ?? save.name ?? "World") + (known ? " (imported)" : "");
    const old = {createdAt: meta.createdAt, forkedFrom: meta.forkedFrom, ...(keepFolder && usable && meta.folderName ? {folderName: meta.folderName} : {})};
    const next = metaOf({id, save: {...save, name}, bytes: text.length, now: meta.savedAt ?? this.now(), old});
    await this.db.put(next, text);
    return {meta: next, copied: !!known};
  }

  /** Command (reads bytes). Adds every world in a file: a zip of world folders, or one save file (`.json`). @returns {Promise<Array<{meta: object, copied: boolean}>>} */
  async addFile(bytes) {
    if (looksLikeZip(bytes)) {
      const added = [];
      for (const world of unzipWorlds(bytes)) added.push(await this.add(world));
      return added;
    }
    return [await this.add({text: new TextDecoder().decode(bytes)})];
  }

  /** Query. A world as a zip, for the player to keep or give away. @returns {Promise<{fileName: string, bytes: Uint8Array}>} */
  async zip(id) {
    const {meta, text} = await this.get(id);
    const folderName = meta.folderName ?? folderNameOf(meta);
    return {fileName: `${slug(meta.name)}.penguin-world.zip`, bytes: zipWorld(meta, text, folderName)};
  }

  // ---- the storage folder ----

  /** Command (reads IndexedDB, asks the browser). Picks up the folder saved on an earlier visit. Its permission may have lapsed: `folderState` then says "prompt". */
  async restoreFolder() {
    const handle = await this.db.setting(FOLDER_SETTING);
    this.folder = handle ? new StorageFolder(handle) : null;
    await this.refreshFolder();
  }

  /** Command. Looks at the folder's permission again and tells the listeners. */
  async refreshFolder() {
    this.folderState = this.folder ? await permissionOf(this.folder.root) : "none";
    this.changed();
  }

  /** Command (writes IndexedDB). Remembers a folder the player picked. */
  async useFolder(handle) {
    await this.db.setSetting(FOLDER_SETTING, handle);
    this.folder = new StorageFolder(handle);
    this.folderIssue = "";
    await this.refreshFolder();
  }

  /** Command. Stops using the folder: every world leaves it (its files stay on the disk, untouched). */
  async forgetFolder() {
    for (const meta of await this.db.metas()) if (meta.folderName) { const {folderName, ...rest} = meta; await this.db.putMeta(rest); }
    await this.db.setSetting(FOLDER_SETTING, undefined);
    this.folder = null; this.folderIssue = "";
    await this.refreshFolder();
  }

  /** Query. Throws, in plain words, when the folder cannot be written now. */
  requireFolder() {
    if (!this.folder) throw new Error("No storage folder is chosen.");
    if (this.folderState !== "granted") throw new Error(`The browser has not given this page access to the folder "${this.folder.name}" yet. Press "Allow folder access".`);
  }

  /** Command (writes files). Puts a world in the folder: it is written now and on every save after. Throws, saying why, when it cannot. @returns {Promise<object>} the record */
  async putInFolder(id) {
    this.requireFolder();
    const {meta, text} = await this.get(id);
    const taken = new Set((await this.db.metas()).map(m => m.folderName));
    const next = {...meta, folderName: meta.folderName ?? folderNameOf(meta)};
    if (!meta.folderName && taken.has(next.folderName)) throw new Error(`The folder name ${next.folderName} is taken by another world.`);
    await this.folder.write(next, text);
    await this.db.putMeta(next);
    return next;
  }

  /** Command. A world stops being kept in the folder (its files stay there). */
  async leaveFolder(id) {
    const {folderName, ...rest} = await this.db.meta(id);
    await this.db.putMeta(rest);
  }

  /** Command (writes files). Writes every world that is in the folder, now (after the page was reloaded or the permission came back). @returns {Promise<number>} worlds written */
  async syncFolder() {
    this.requireFolder();
    let count = 0;
    for (const meta of await this.db.metas()) if (meta.folderName) { await this.folder.write(meta, await this.db.text(meta.id)); count++; }
    this.folderIssue = ""; this.changed();
    return count;
  }

  /**
   * Command (reads files, writes IndexedDB). Brings in the worlds that are in the folder and not on this device (after a browser wipe, or on another computer). A world already here is left as it is.
   *
   * @returns {Promise<{added: object[], already: number, broken: Array<{folderName: string, error: string}>}>}
   */
  async loadFolder() {
    this.requireFolder();
    const {worlds, broken} = await this.folder.list(), added = [];
    let already = 0;
    for (const found of worlds) {
      if (await this.db.meta(found.id)) { already++; continue; }
      const {meta, text} = await this.folder.read(found.folderName);
      added.push((await this.add({meta, text}, {keepFolder: true})).meta);
    }
    return {added, already, broken};
  }

  /** Command. Mirrors a saved world to the folder when it is in one. A lapsed permission is an expected state: it is reported (folderIssue, console) and the browser copy is already safe. Any other failure throws. */
  async mirror(meta, text) {
    if (!meta.folderName || !this.folder) return;
    await this.refreshFolder();
    if (this.folderState !== "granted") {
      const issue = `The folder "${this.folder.name}" needs your permission again, so "${meta.name}" was saved in this browser only. Open Worlds and press "Allow folder access".`;
      if (issue !== this.folderIssue) console.error(issue);
      this.folderIssue = issue; this.changed();
      return;
    }
    await this.folder.write(meta, text);
    if (this.folderIssue) { this.folderIssue = ""; this.changed(); }
  }
}
