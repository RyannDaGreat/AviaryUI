/**
 * The world list: what the device remembers about each world besides the world itself. A world is a save file (game/save.js: seed, era, what the player changed, the state of
 * the systems) plus a small record of facts about it (`meta`). Pure helpers only, no storage and no DOM: `store.js` keeps the records, `folder.js` and `layout.js` write them out.
 *
 * meta = {id, name, seed, era, mode, cells, bytes, createdAt, savedAt, inviteId?, forkedFrom?, folderName?}
 *   id        - the world's own id, 22 base64url characters (same kind as the invite id); never changes
 *   savedAt   - epoch ms of the last save ("last played")
 *   cells     - how many blocks the player changed
 *   inviteId  - the id of the world's invite link while it is hosted (kept so the same link works after a reload); never copied into a fork or a zip
 *   forkedFrom - {id, name} of the world this one was copied from
 *   folderName - the world's folder inside the storage folder (kept stable when the world is renamed)
 */

/**
 * Pure function. How many blocks a save's edit list changes.
 *
 * @param {Array<[number, number[]]>} edits - [[columnKey, [index, id, ...]], ...]
 * @returns {number}
 *
 * @example countCells([[5, [10, 3, 11, 4]], [6, [1, 1]]]) // 3
 * @example countCells([]) // 0
 */
export const countCells = edits => edits.reduce((sum, [, flat]) => sum + flat.length / 2, 0);

/**
 * Pure function. The record of a world from its parsed save and the facts the save does not hold.
 *
 * @param {{id: string, save: object, bytes: number, now: number, old?: object}} input - `old`: the world's earlier record (keeps its created time, link, parent and folder)
 * @returns {object} meta
 *
 * @example metaOf({id: "a", save: {name: "Home", seed: "s", era: 8, mode: "survival", edits: [[0, [1, 2]]]}, bytes: 100, now: 5}).cells // 1
 * @example metaOf({id: "a", save: {name: "B", seed: "s", edits: []}, bytes: 1, now: 9, old: {id: "a", createdAt: 2, inviteId: "x"}}).inviteId // "x"
 */
export function metaOf({id, save, bytes, now, old = {}}) {
  const meta = {id, name: save.name, seed: save.seed, era: save.era ?? 1, mode: save.mode ?? "survival", cells: countCells(save.edits ?? []), bytes, createdAt: old.createdAt ?? now, savedAt: now};
  for (const key of ["inviteId", "forkedFrom", "folderName"]) if (old[key] !== undefined) meta[key] = old[key];
  return meta;
}

/**
 * Pure function. A name for a copy of a world that no other world in the list has: "Home fork", then "Home fork 2".
 *
 * @param {string} name - the world being copied
 * @param {string[]} taken - names already in the list
 * @returns {string}
 *
 * @example forkName("Home", ["Home"]) // "Home fork"
 * @example forkName("Home", ["Home", "Home fork", "Home fork 2"]) // "Home fork 3"
 */
export function forkName(name, taken) {
  const used = new Set(taken);
  let candidate = `${name} fork`, n = 2;
  while (used.has(candidate)) candidate = `${name} fork ${n++}`;
  return candidate;
}

/**
 * Pure function. The record of a fork: a copy that diverges from its parent. It has its own id, its own created and saved time, remembers its parent, and has no invite link
 * (a link opens one world: two worlds must never share a room) and no folder (it gets its own).
 *
 * @param {object} meta - the parent's record
 * @param {{id: string, name: string, now: number}} fork
 * @returns {object} meta
 *
 * @example forkMeta({id: "p", name: "Home", seed: "s", inviteId: "x", folderName: "home-p"}, {id: "c", name: "Home fork", now: 7}).forkedFrom // {id: "p", name: "Home"}
 * @example "inviteId" in forkMeta({id: "p", name: "Home", inviteId: "x"}, {id: "c", name: "F", now: 7}) // false
 */
export function forkMeta(meta, {id, name, now}) {
  const {inviteId, folderName, ...rest} = meta;
  return {...rest, id, name, createdAt: now, savedAt: now, forkedFrom: {id: meta.id, name: meta.name}};
}

/**
 * Pure function. The list, the most recently played world first (the one Continue opens).
 *
 * @example newestFirst([{id: "a", savedAt: 1}, {id: "b", savedAt: 9}]).map(m => m.id) // ["b", "a"]
 */
export const newestFirst = metas => [...metas].sort((a, b) => b.savedAt - a.savedAt);

/**
 * Pure function. How long ago, in words.
 *
 * @param {number} savedAt - epoch ms
 * @param {number} now - epoch ms
 * @returns {string}
 *
 * @example agoText(0, 10 * 1000) // "just now"
 * @example agoText(0, 90 * 1000) // "1 min ago"
 * @example agoText(0, 3 * 3600 * 1000) // "3 h ago"
 * @example agoText(0, 2 * 86400 * 1000) // "2 d ago"
 */
export function agoText(savedAt, now) {
  const s = Math.max(0, (now - savedAt) / 1000);
  return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`;
}

/**
 * Pure function. A size in words.
 *
 * @example sizeText(900) // "900 B"
 * @example sizeText(4608) // "4.5 KB"
 * @example sizeText(5 * 1024 * 1024) // "5.0 MB"
 */
export const sizeText = bytes => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/**
 * Pure function. The words for the Continue button: the newest world's name and how long ago it was saved.
 *
 * @example continueLabel({name: "Kyoto", savedAt: 0}, 3 * 3600 * 1000) // "Continue Kyoto, saved 3 h ago"
 */
export const continueLabel = ({name, savedAt}, now) => `Continue ${name}, saved ${agoText(savedAt, now)}`;

/**
 * Pure function. A name that is safe as a folder or file name: lower case letters and digits, one dash between words. Never empty.
 *
 * @example slug("Home World!") // "home-world"
 * @example slug("***") // "world"
 */
export const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "world";

/**
 * Pure function. The folder name of a world: its slug and the first letters of its id (two worlds with one name must not share a folder).
 *
 * @example folderNameOf({id: "AbCdEfGhIjKlMnOpQrStUv", name: "Home World"}) // "home-world-abcdefgh"
 */
export const folderNameOf = ({id, name}) => `${slug(name)}-${id.slice(0, 8).toLowerCase()}`;
