/**
 * Saving and opening decks on the user's computer. Uses the File System Access API where it exists (Save writes back
 * to the same file), else a download link and a file input, so it works over plain http and in every browser.
 */
import {app, loadDeck, toast} from "../lib/state/app.svelte.js";
import {FORMAT, FORMAT_VERSION} from "../lib/model/deck.js";
import {pickWithInput} from "./assets.js";

const EXTENSION = ".pslides";
const FILE_TYPES = [{description: "Penguin Slides deck", accept: {"application/json": [EXTENSION]}}];

/**
 * Pure function. Every asset id an element tree refers to (image elements and image fills, groups included).
 *
 * @param {object[]} elements
 * @returns {Set<string>}
 *
 * @example usedAssets([{type: "image", assetId: "a"}, {type: "shape", fill: {type: "image", assetId: "b"}}]) // Set {"a", "b"}
 */
export function usedAssets(elements) {
  const ids = new Set();
  const visit = el => {
    if (el.assetId) ids.add(el.assetId);
    if (el.fill?.assetId) ids.add(el.fill.assetId);
    el.children?.forEach(visit);
    el.rows?.forEach(row => row.cells.forEach(cell => cell.fill?.assetId && ids.add(cell.fill.assetId)));
  };
  elements.forEach(visit);
  return ids;
}

/**
 * Pure function. The deck as file text: JSON with unused assets dropped.
 *
 * @param {object} deck
 * @returns {string}
 *
 * @example JSON.parse(serializeDeck({slides: [], masters: [], assets: {x: {}}})).assets // {}
 */
export function serializeDeck(deck) {
  const all = [...deck.slides.flatMap(s => [...s.elements, ...(s.background ? [{fill: s.background}] : [])]),
    ...deck.masters.flatMap(m => [...m.elements, {fill: m.background}, ...m.layouts.flatMap(l => [...l.elements, ...(l.background ? [{fill: l.background}] : [])])])];
  const keep = usedAssets(all);
  return JSON.stringify({...deck, assets: Object.fromEntries(Object.entries(deck.assets).filter(([id]) => keep.has(id)))});
}

/**
 * Pure function. Parse and check deck file text; throws a clear error for anything that is not a deck.
 *
 * @param {string} text
 * @returns {object}
 *
 * @example parseDeck('{"format":"penguin-slides","version":1,"slides":[{}],"masters":[{}],"theme":{},"size":{}}').version // 1
 */
export function parseDeck(text) {
  let deck;
  try { deck = JSON.parse(text); } catch (error) { throw new Error(`This file is not a deck (not JSON: ${error.message})`); }
  if (deck?.format !== FORMAT) throw new Error("This file is not a Penguin Slides deck");
  if (deck.version > FORMAT_VERSION) throw new Error(`This deck was saved by a newer version (format ${deck.version})`);
  if (!Array.isArray(deck.slides) || !deck.slides.length || !Array.isArray(deck.masters) || !deck.theme || !deck.size) throw new Error("This deck file is damaged (missing slides, masters or theme)");
  deck.assets ??= {};
  return deck;
}

/**
 * Pure function. A safe file name for the deck title.
 *
 * @param {string} title
 * @returns {string}
 *
 * @example fileNameFor("Q3: Launch / plan") // "Q3 Launch plan.pslides"
 */
export function fileNameFor(title) {
  return `${(title || "Untitled deck").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim()}${EXTENSION}`;
}

/**
 * Command. Offer a Blob as a download (the fallback where files cannot be written directly).
 *
 * @param {Blob} blob
 * @param {string} name
 */
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {href: url, download: name});
  document.body.append(link);
  link.click();
  link.remove();
  const REVOKE_MS = 10000;  // the browser has started the download long before this
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_MS);
}

/**
 * Command. Save the deck. Save writes back to the file it came from when the browser allows; Save As (or no file yet)
 * asks where. Without the File System Access API it downloads the file.
 *
 * @param {boolean} [saveAs]
 */
export async function saveDeck(saveAs = false) {
  const blob = new Blob([serializeDeck($state.snapshot(app.deck))], {type: "application/json"});
  if (window.showSaveFilePicker) {
    let handle = saveAs ? null : app.fileHandle;
    if (!handle) {
      try { handle = await showSaveFilePicker({suggestedName: app.fileName || fileNameFor(app.deck.title), types: FILE_TYPES}); }
      catch (error) { if (error.name === "AbortError") return; throw error; }
    }
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    app.fileHandle = handle;
    app.fileName = handle.name;
  } else {
    app.fileName = app.fileName || fileNameFor(app.deck.title);
    download(blob, app.fileName);
  }
  app.dirty = false;
  toast(`Saved ${app.fileName}`);
}

/**
 * Command. Open a deck from the computer (replaces the current one; the caller asks about unsaved changes first).
 */
export async function openDeck() {
  let file, handle = null;
  if (window.showOpenFilePicker) {
    try { [handle] = await showOpenFilePicker({types: FILE_TYPES}); }
    catch (error) { if (error.name === "AbortError") return; throw error; }
    file = await handle.getFile();
  } else {
    [file] = await pickWithInput(`${EXTENSION},application/json`, false);
    if (!file) return;
  }
  await openDeckFile(file, handle);
}

/**
 * Command. Load a deck from a File (from the picker, or dropped on the window).
 *
 * @param {File} file
 * @param {object|null} [handle] - its File System Access handle, so Save writes back to it
 */
export async function openDeckFile(file, handle = null) {
  loadDeck(parseDeck(await file.text()), file.name, handle);
  toast(`Opened ${file.name}`);
}
