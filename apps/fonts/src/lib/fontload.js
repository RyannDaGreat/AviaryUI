/**
 * Lazy font loading with the FontFace API. A family's CSS name is "pt-<id>" (`cssFamily`). Each bundled file becomes one
 * FontFace of that name with the right weight/style descriptors, so the browser picks the best loaded face by itself.
 * Nothing loads until `ensure*` is called; the library calls it only for cards in view.
 */
import {DATA_URL, parseKey} from "./catalogue.js";

const loaded = new Map();  // "id/key" -> Promise<FontFace>
const bytes = new Map();   // "id/key" -> Promise<ArrayBuffer> (woff2 bytes, also used by the editor and Download)

/** Pure function. CSS family name of a catalogue entry. @example cssFamily({id: "lobster"}) // "pt-lobster" */
export const cssFamily = entry => `pt-${entry.id}`;

/** Pure function. CSS font-family value with a fallback: `"pt-lobster", sans-serif`. */
export const cssStack = entry => `"${cssFamily(entry)}", ${entry.cat === "serif" ? "serif" : entry.cat === "mono" ? "monospace" : entry.cat === "handwriting" ? "cursive" : "sans-serif"}`;

/** Pure function. The bundled style key that best matches a wanted weight and slant.
 * Variable files win (exact weight). Otherwise the nearest bundled weight of the wanted slant; a family with no italic bundled falls back to upright.
 * @example bestKey({files: {"400": "a", "700": "b"}}, 600, false) // "700"
 * @example bestKey({files: {var: "a", vari: "b"}}, 300, true) // "vari"
 * @example bestKey({files: {"400": "a"}}, 700, true) // "400"
 */
export function bestKey(entry, weight, italic) {
  const keys = Object.keys(entry.files);
  const pool = keys.filter(key => parseKey(key).italic === italic);
  const candidates = pool.length ? pool : keys.filter(key => !parseKey(key).italic);
  const usable = candidates.length ? candidates : keys;
  return usable.reduce((best, key) => {
    const {weight: w} = parseKey(key), {weight: bw} = parseKey(best);
    if (w === null) return key;
    if (bw === null) return best;
    return Math.abs(w - weight) < Math.abs(bw - weight) ? key : best;
  });
}

/** Command. Fetches the woff2 bytes of one bundled file (cached). Rejects on a network error. */
export function fetchBytes(entry, key) {
  const id = `${entry.id}/${key}`;
  if (!bytes.has(id)) {
    bytes.set(id, fetch(`${DATA_URL}${entry.files[key]}`).then(response => {
      if (!response.ok) throw new Error(`${entry.files[key]}: HTTP ${response.status}`);
      return response.arrayBuffer();
    }));
    bytes.get(id).catch(() => bytes.delete(id));  // a failed fetch may be retried; the caller still sees the rejection
  }
  return bytes.get(id);
}

/** Command. Loads one bundled style as a FontFace and adds it to the document (cached). Resolves with the face. */
export function ensureKey(entry, key) {
  const id = `${entry.id}/${key}`;
  if (!loaded.has(id)) {
    const {weight, italic} = parseKey(key);
    const range = weight === null && entry.axes?.wght ? `${entry.axes.wght[0]} ${entry.axes.wght[1]}` : String(weight ?? 400);
    const promise = fetchBytes(entry, key).then(async data => {
      const face = new FontFace(cssFamily(entry), data, {weight: range, style: italic ? "italic" : "normal", display: "swap"});
      await face.load();
      document.fonts.add(face);
      return face;
    });
    loaded.set(id, promise);
    promise.catch(() => loaded.delete(id));
  }
  return loaded.get(id);
}

/** Command. Loads the style that best matches a weight and slant (see `bestKey`). Resolves with the key used. */
export async function ensureBest(entry, weight = 400, italic = false) {
  const key = bestKey(entry, weight, italic);
  await ensureKey(entry, key);
  return key;
}

/** Command. Loads every bundled style of a family (used by the detail view and compare). */
export const ensureAll = entry => Promise.all(Object.keys(entry.files).map(key => ensureKey(entry, key)));

/** Pure function. The CSS weight to ask for, given the wanted weight and what is bundled: exact for variable files, else the weight of the nearest bundled file.
 * @example effectiveWeight({files: {"400": "a", "700": "b"}, axes: null}, 600, false) // 700
 */
export function effectiveWeight(entry, weight, italic) {
  const key = bestKey(entry, weight, italic);
  const {weight: fileWeight} = parseKey(key);
  if (fileWeight !== null) return fileWeight;
  const [low, high] = entry.axes.wght;
  return Math.min(high, Math.max(low, weight));
}

/** Pure function. Does the key chosen for (weight, italic) have the slant that was asked for? A family with no italic bundled returns false for italic. */
export const hasSlant = (entry, italic) => Object.keys(entry.files).some(key => parseKey(key).italic === italic);
