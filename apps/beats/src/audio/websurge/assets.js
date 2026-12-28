/**
 * Loading the WebSurge files (public/websurge/, made by scripts/websurge_pack.mjs): the engine, the preset catalog and the
 * solid zstd packs that hold the patches and wavetables. Everything is fetched on first use and kept; the paths are relative
 * to the page, so the app works from any folder (GitHub Pages serves it below /<repo>/beats/).
 */
import {decompress} from "fzstd";
import {webSurgeStatus} from "./status.js";

const FOLDER = "websurge/";
const FACTORY_BANK = "Factory";
const PACK_PREFIX_BYTES = 4;
/** Decoded packs kept for later presets, up to this many bytes (a pack is up to 32 MB decoded, so memory is the reason for the cap). */
const PACK_CACHE_BYTES = 128 * 1024 * 1024;

/**
 * Pure function. The absolute URL of a file below public/websurge/.
 *
 * @param {string} path
 * @returns {string}
 * @example assetUrl("catalog.json") // "http://host:port/websurge/catalog.json" (relative to the page)
 */
export function assetUrl(path) {
  return new URL(FOLDER + path, document.baseURI).href;
}

/**
 * Pure function. The archive path of a preset in its pack (and in the engine's data folder).
 *
 * @param {string} bank
 * @param {string} rel - category and name, without extension
 * @returns {string}
 * @example archivePath("Factory", "Pads/Bell Pad") // "patches_factory/Pads/Bell Pad.fxp"
 * @example archivePath("A.Liv", "Basses/Sqweird") // "patches_3rdparty/A.Liv/Basses/Sqweird.fxp"
 */
export function archivePath(bank, rel) {
  return bank === FACTORY_BANK ? `patches_factory/${rel}.fxp` : `patches_3rdparty/${bank}/${rel}.fxp`;
}

/**
 * Query, async. A file's bytes, with progress.
 *
 * @param {string} path - below public/websurge/
 * @param {(fraction: number|null) => void} [onProgress] - 0..1, or null when the size is unknown
 * @returns {Promise<Uint8Array>}
 */
export async function fetchBytes(path, onProgress) {
  const url = assetUrl(path);
  const response = await fetch(url).catch(error => { throw new Error(`Could not load ${url}: ${error.message}`); });
  if (!response.ok) throw new Error(`Could not load ${url} (HTTP ${response.status})`);
  const total = Number(response.headers.get("Content-Length")) || 0;
  if (!onProgress || !response.body?.getReader) return new Uint8Array(await response.arrayBuffer());
  const reader = response.body.getReader(), chunks = [];
  let received = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress(total ? received / total : null);
  }
  const bytes = new Uint8Array(received);
  let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
  return bytes;
}

/**
 * Query, async. A .zst file, decompressed.
 *
 * @param {string} path
 * @param {(fraction: number|null) => void} [onProgress]
 * @returns {Promise<Uint8Array>}
 */
export async function fetchZstd(path, onProgress) {
  return decompress(await fetchBytes(path, onProgress));
}

/**
 * Pure function. Split a decoded pack into its file list and the bytes the list points into.
 *
 * @param {Uint8Array} raw - [u32 le: index length][index JSON][bytes]
 * @returns {{files: {p: string, o: number, n: number}[], bytes: Uint8Array}}
 * @example splitPack(packBytes) // for a pack of one 2-byte file "a.fxp": {files: [{p: "a.fxp", o: 0, n: 2}], bytes: Uint8Array [7, 8]}
 */
export function splitPack(raw) {
  const length = new DataView(raw.buffer, raw.byteOffset, raw.byteLength).getUint32(0, true);
  const {files} = JSON.parse(new TextDecoder().decode(raw.subarray(PACK_PREFIX_BYTES, PACK_PREFIX_BYTES + length)));
  if (!Array.isArray(files)) throw new Error("A WebSurge pack has no file list");
  return {files, bytes: raw.subarray(PACK_PREFIX_BYTES + length)};
}

const packs = new Map();  // name → Promise<{files, bytes}>, oldest first
const packSizes = new Map();

/**
 * Query, async. A pack by name ("wavetables", "factory-pads", "a-liv"), fetched once.
 *
 * @param {string} name
 * @param {(fraction: number|null) => void} [onProgress]
 * @returns {Promise<{files: {p: string, o: number, n: number}[], bytes: Uint8Array}>}
 */
export function loadPack(name, onProgress) {
  const known = packs.get(name);
  if (known) { packs.delete(name); packs.set(name, known); return known; }  // most recently used goes last
  const job = fetchZstd(`packs/${name}.zst`, onProgress).then(splitPack).then(pack => {
    packSizes.set(name, pack.bytes.byteLength);
    let total = [...packSizes.values()].reduce((sum, size) => sum + size, 0);
    for (const oldName of packs.keys()) {
      if (total <= PACK_CACHE_BYTES || oldName === name || oldName === "wavetables") continue;
      packs.delete(oldName);
      total -= packSizes.get(oldName);
      packSizes.delete(oldName);
    }
    return pack;
  });
  job.catch(() => packs.delete(name));
  packs.set(name, job);
  return job;
}

/**
 * Query, async. One patch file from a remote data folder (the third-party banks of the production build).
 *
 * @param {string} base - folder URL ending in "/"
 * @param {string} path - archive path, e.g. "patches_3rdparty/A.Liv/Basses/Sqweird.fxp"
 * @returns {Promise<Uint8Array>} throws naming the URL when it cannot be fetched
 */
async function fetchRemotePatch(base, path) {
  const url = base + path.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(url).catch(error => { throw new Error(`Could not fetch the preset from ${url}: ${error.message} (this bank is loaded from the internet)`); });
  if (!response.ok) throw new Error(`Could not fetch the preset from ${url} (HTTP ${response.status})`);
  return new Uint8Array(await response.arrayBuffer());
}

let catalogJob = null;

/**
 * Query, async. The preset catalog: every WebSurge preset.
 *
 * @returns {Promise<{presets: object[], byId: Map<string, object>, banks: string[], remote: {base: string, banks: string[]}|null}>} a preset is {id, name, bank, category, sub, path, pack}: id "Factory/Pads/Bell Pad", path its file in the pack; `remote` (written by scripts/websurge_prune.mjs for the production build) names banks whose patches are fetched one by one from `base` instead of from a pack
 */
export function loadCatalog() {
  catalogJob ??= fetchBytes("catalog.json").then(bytes => {
    const raw = JSON.parse(new TextDecoder().decode(bytes));
    const presets = raw.presets.map(([bankIndex, rel, packIndex]) => {
      const bank = raw.banks[bankIndex], parts = rel.split("/");
      return {id: `${bank}/${rel}`, name: parts.at(-1), bank, category: parts[0], sub: parts.slice(1, -1).join("/"), path: archivePath(bank, rel), pack: raw.packs[packIndex]};
    });
    return {presets, byId: new Map(presets.map(preset => [preset.id, preset])), banks: raw.banks, remote: raw.remote ?? null};
  }).catch(error => { catalogJob = null; throw error; });
  return catalogJob;
}

/**
 * Query, async. The .fxp bytes of a preset (a copy, so the pack can be dropped from the cache).
 *
 * @param {string} id - preset id
 * @returns {Promise<{bytes: Uint8Array, name: string}>} throws a clear error for an id the catalog does not know
 */
export async function presetBytes(id) {
  const catalog = await loadCatalog();
  const preset = catalog.byId.get(id);
  if (!preset) throw new Error(`WebSurge has no preset "${id}"`);
  if (catalog.remote?.banks.includes(preset.bank)) return {bytes: await fetchRemotePatch(catalog.remote.base, preset.path), name: preset.name};
  const pack = await loadPack(preset.pack);
  const file = pack.files.find(each => each.p === preset.path);
  if (!file) throw new Error(`The pack ${preset.pack} does not hold ${preset.path}`);
  return {bytes: pack.bytes.slice(file.o, file.o + file.n), name: preset.name};
}

let engineJob = null;

/**
 * Query, async. What an engine needs, loaded once and shared by every channel: the Emscripten factory, the WebAssembly bytes
 * and the wavetables.
 *
 * @returns {Promise<{createEngine: Function, wasmBinary: Uint8Array, wavetables: {files: object[], bytes: Uint8Array}}>}
 */
export function loadEngineParts() {
  engineJob ??= (async () => {
    const [createEngine, wasmBinary, wavetables] = await Promise.all([loadEngineScript(), fetchZstd("engine/surge-engine.wasm.zst"), loadPack("wavetables")]);
    return {createEngine, wasmBinary, wavetables};
  })().catch(error => { engineJob = null; webSurgeStatus(`The engine could not load: ${error.message}`, true); throw error; });
  return engineJob;
}

/**
 * Command, async. Load the Emscripten glue as a classic script (it defines the global createSurgeEngine).
 *
 * @returns {Promise<Function>}
 */
function loadEngineScript() {
  if (globalThis.createSurgeEngine) return Promise.resolve(globalThis.createSurgeEngine);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = assetUrl("engine/surge-engine.js");
    script.onload = () => globalThis.createSurgeEngine ? resolve(globalThis.createSurgeEngine) : reject(new Error("engine/surge-engine.js did not define createSurgeEngine"));
    script.onerror = () => reject(new Error(`Could not load ${script.src}`));
    document.head.append(script);
  });
}
