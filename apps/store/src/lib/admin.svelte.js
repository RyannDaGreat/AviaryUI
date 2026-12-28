/**
 * Admin edits: every change to a catalogue is one undoable step that must leave the store valid; an edit that would
 * break it (a product left in a deleted category, a duplicate id) is rolled back with the reason in the status bar.
 */
import {app, commit, history, notify, undo} from "./state.svelte.js";
import {validateStore, allVariantKeys} from "./model.js";

/**
 * Command. Change the current store as one undoable step; roll it back if the store would be invalid.
 *
 * Args:
 *     label (string): Undo label ("Edit price")
 *     fn (Function): fn(store) mutates the store
 *
 * Returns:
 *     boolean: true when applied
 */
export function editStore(label, fn) {
  const id = app.storeId;
  commit(label, [["stores", id]], () => fn(app.stores[id]));
  try { validateStore($state.snapshot(app.stores[id])); return true; }
  catch (error) {
    undo();
    history.redo.pop();  // the rejected step is not redoable
    notify(`${label} not applied: ${error.message}`, "error");
    return false;
  }
}

/**
 * Command. Change one product of the current store (see editStore).
 */
export function editProduct(productId, label, fn) {
  return editStore(label, store => fn(store.products.find(p => p.id === productId)));
}

/**
 * Pure function. Stock for a product's variants after its options changed: existing counts are kept, new variants get 0.
 *
 * Examples:
 *     restock({options: [{values: [{id: "a"}, {id: "b"}]}], stock: {a: 3}})  // {a: 3, b: 0}
 */
export function restock(product) {
  return Object.fromEntries(allVariantKeys(product).map(key => [key, product.stock[key] ?? 0]));
}

/**
 * Pure function. Parse "Label: value" lines into spec rows (lines without a colon are skipped).
 *
 * Examples:
 *     parseSpecs("Weight: 1.2 kg\nVolume: 38 L")  // [["Weight", "1.2 kg"], ["Volume", "38 L"]]
 */
export function parseSpecs(text) {
  return text.split("\n").map(line => line.match(/^\s*([^:]+?)\s*:\s*(.+?)\s*$/)).filter(Boolean).map(match => [match[1], match[2]]);
}

/**
 * Pure function. Split a comma-separated list, trimmed, without empties.
 *
 * Examples:
 *     splitList(" hiking, waterproof ,, ")  // ["hiking", "waterproof"]
 */
export const splitList = text => text.split(",").map(part => part.trim()).filter(Boolean);

/**
 * Pure function. Non-empty trimmed lines of a text.
 *
 * Examples:
 *     splitLines("a\n\n b ")  // ["a", "b"]
 */
export const splitLines = text => text.split("\n").map(line => line.trim()).filter(Boolean);
