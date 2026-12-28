/**
 * Catalogue files: a store's whole catalogue (products, prices, stock, promos, art parameters) plus the uploaded images it
 * uses, as one JSON file the admin saves to and loads from the computer.
 */
import {CATALOGUE_FORMAT, validateStore} from "./model.js";
import {ART} from "../data/stores/index.js";

/**
 * Pure function. The image ids a store's products use.
 *
 * Examples:
 *     usedImages({products: [{images: ["img-a"]}, {images: ["img-a", "img-b"]}]})  // ["img-a", "img-b"]
 */
export function usedImages(store) {
  return [...new Set(store.products.flatMap(product => product.images))];
}

/**
 * Pure function. A catalogue file's text.
 *
 * Args:
 *     store (Store): The catalogue
 *     images (Object<string, string>): Image id -> data URL, for the ids the store uses
 *     savedAt (string): ISO time stamp
 *
 * Examples:
 *     catalogueFile({id: "cairn", products: []}, {}, "2026-12-21T12:00:00Z")  // '{\n  "format": "penguin-store-catalogue/1", …'
 */
export function catalogueFile(store, images, savedAt) {
  return JSON.stringify({format: CATALOGUE_FORMAT, savedAt, store, images}, null, 2);
}

/**
 * Pure function. Read a catalogue file's text; throws an Error saying what is wrong with it.
 * The store id must be one of the built-in art sets (its drawings and 3D models live in code).
 *
 * Returns:
 *     {store: Store, images: Object<string, string>}
 *
 * Examples:
 *     parseCatalogueFile('{"format": "something-else"}')  // throws Error('Not a Penguin Store catalogue …')
 */
export function parseCatalogueFile(text) {
  let data;
  try { data = JSON.parse(text); }
  catch (error) { throw new Error(`Not JSON: ${error.message}`); }  // rethrown with a clearer message
  if (data?.format !== CATALOGUE_FORMAT) throw new Error(`Not a Penguin Store catalogue (expected format "${CATALOGUE_FORMAT}")`);
  if (!ART[data.store?.id]) throw new Error(`Store id "${data.store?.id}" has no art set; use one of ${Object.keys(ART).join(", ")}`);
  validateStore(data.store);
  const images = data.images ?? {};
  for (const id of usedImages(data.store)) if (typeof images[id] !== "string") throw new Error(`Image "${id}" is used but not in the file`);
  return {store: data.store, images};
}

/**
 * Pure function. A file name for a store's catalogue.
 *
 * Examples:
 *     catalogueName({id: "cairn"}, "2026-12-21T12:00:00Z")  // "cairn-catalogue-2026-12-21.json"
 */
export const catalogueName = (store, savedAt) => `${store.id}-catalogue-${savedAt.slice(0, 10)}.json`;

/**
 * Pure function. A kebab-case id from a name, unique among existing ids (adds -2, -3…).
 *
 * Examples:
 *     uniqueId("Trail Mug", ["trail-mug"])  // "trail-mug-2"
 *     uniqueId("  ", [])  // "item"
 */
export function uniqueId(name, taken) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
}
