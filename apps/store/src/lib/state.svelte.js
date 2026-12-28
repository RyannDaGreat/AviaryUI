/**
 * The app's one reactive state: catalogues, carts, wishlists, promo codes, orders and preferences, kept in this browser
 * (localStorage), with undo/redo for every edit the shopper or the admin makes.
 *
 * Edits go through `commit(label, slices, fn)`: it records the named slices before and after `fn`, so undo/redo restore
 * exactly what changed (a cart edit never snapshots the whole catalogue).
 */
import {DEMO_STORES} from "../data/stores/index.js";
import {validateStore} from "./model.js";

const STORAGE_KEY = "penguin-store/v1";
const SAVE_DELAY_MS = 250;  // batches rapid edits (typing in the admin) into one localStorage write
const STATUS_MS = 4000;  // a status message stays this long, unless replaced

/**
 * Pure function. A deep copy of JSON data.
 *
 * Examples:
 *     clone({a: [1]})  // {a: [1]} (a new object)
 */
export const clone = value => JSON.parse(JSON.stringify(value));

/** Query (reads the bundled demo data). Fresh, editable copies of the demo stores by id. */
export const demoStores = () => Object.fromEntries(DEMO_STORES.map(store => [store.id, validateStore(clone(store))]));

/** Query (reads localStorage). The saved state, or null when nothing was saved. */
function loadSaved() {
  const text = localStorage.getItem(STORAGE_KEY);
  return text ? JSON.parse(text) : null;
}

const saved = loadSaved();
const demos = demoStores();

export const app = $state({
  storeId: saved?.storeId in demos || saved?.stores?.[saved?.storeId] ? saved.storeId : DEMO_STORES[0].id,
  stores: {...demos, ...saved?.stores},  // edited stores replace their demo; untouched demos stay fresh from the build
  edited: saved?.edited ?? {},  // store id -> true once the admin changed it (only edited stores are saved)
  carts: saved?.carts ?? {},  // store id -> [{id, productId, choice, qty}]
  wishlists: saved?.wishlists ?? {},  // store id -> [productId]
  promos: saved?.promos ?? {},  // store id -> applied promo code
  orders: saved?.orders ?? [],  // newest first
  recent: saved?.recent ?? {},  // store id -> product ids viewed, most recent first
  prefs: {family: null, theme: "light", zone: "us", method: "standard", density: "grid", ...saved?.prefs},
  admin: false,  // admin mode: edit buttons on product pages
});

/** Store ids in menu order: the demos first, then stores loaded from files. */
export const storeIds = () => [...DEMO_STORES.map(store => store.id), ...Object.keys(app.stores).filter(id => !DEMO_STORES.some(store => store.id === id))];

/** Query. The current store. */
export const store = () => app.stores[app.storeId];
/** Query. The current store's cart lines. */
export const cart = () => app.carts[app.storeId] ?? [];
/** Query. The current store's wishlist (product ids). */
export const wishlist = () => app.wishlists[app.storeId] ?? [];

// ---- status line ---------------------------------------------------------------------------------------------------

export const status = $state({text: "", kind: "info", serial: 0});
let statusTimer = 0;
/**
 * Command. Show a message in the status bar; errors stay until replaced and also go to the console.
 *
 * Examples:
 *     notify("Added to cart")  // status bar reads "Added to cart" for 4 s
 */
export function notify(text, kind = "info") {
  clearTimeout(statusTimer);
  Object.assign(status, {text, kind, serial: status.serial + 1});
  if (kind === "error") console.error(text);
  else statusTimer = setTimeout(() => { status.text = ""; }, STATUS_MS);
}

// ---- persistence ---------------------------------------------------------------------------------------------------

let saveTimer = 0;
/** Command. Write the state to localStorage soon (debounced); a full quota is reported in the status bar. */
export function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const stores = Object.fromEntries(Object.keys(app.stores).filter(id => app.edited[id]).map(id => [id, app.stores[id]]));
    const data = {storeId: app.storeId, stores, edited: app.edited, carts: app.carts, wishlists: app.wishlists, promos: app.promos, orders: app.orders, recent: app.recent, prefs: app.prefs};
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch (error) { notify(`Could not save in this browser: ${error.message}`, "error"); }  // quota full or storage blocked: the edit still works this session
  }, SAVE_DELAY_MS);
}

// ---- undo / redo ---------------------------------------------------------------------------------------------------

export const history = $state({undo: [], redo: []});

/** Pure function. Read a nested value by path. Examples: getIn({a: {b: 2}}, ["a", "b"])  // 2 */
const getIn = (object, path) => path.reduce((value, key) => value?.[key], object);

/** Command. Write a nested value by path (creating nothing: the parent must exist); undefined deletes the key. */
function setIn(object, path, value) {
  const parent = getIn(object, path.slice(0, -1)), key = path.at(-1);
  if (value === undefined) delete parent[key];
  else parent[key] = value;
}

/** Query. JSON text of each slice (undefined for a missing one). */
const capture = slices => slices.map(path => { const value = $state.snapshot(getIn(app, path)); return value === undefined ? undefined : JSON.stringify(value); });

/** Command. Put captured slice texts back into the state. */
const restore = (slices, texts) => slices.forEach((path, i) => setIn(app, path, texts[i] === undefined ? undefined : JSON.parse(texts[i])));

/**
 * Command. Apply an edit as one undoable step and save.
 *
 * Args:
 *     label (string): What the step did, shown in the undo/redo tooltips ("Add to cart")
 *     slices (string[][]): State paths the edit may change, e.g. [["carts", "cairn"]]
 *     fn (Function): Makes the change (mutates `app`)
 *
 * Examples:
 *     commit("Clear cart", [["carts", app.storeId]], () => { app.carts[app.storeId] = []; })
 */
export function commit(label, slices, fn) {
  const before = capture(slices);
  fn();
  const after = capture(slices);
  if (after.every((text, i) => text === before[i])) return;
  for (const path of slices) if (path[0] === "stores") app.edited[path[1]] = true;
  history.undo.push({label, slices, before, after});
  history.redo.length = 0;
  scheduleSave();
}

/** Command. Undo the last step, if any. */
export function undo() {
  const step = history.undo.pop();
  if (!step) return notify("Nothing to undo");
  restore(step.slices, step.before);
  history.redo.push(step);
  scheduleSave();
  notify(`Undid: ${step.label}`);
}

/** Command. Redo the last undone step, if any. */
export function redo() {
  const step = history.redo.pop();
  if (!step) return notify("Nothing to redo");
  restore(step.slices, step.after);
  history.undo.push(step);
  scheduleSave();
  notify(`Redid: ${step.label}`);
}

/**
 * Command. Change something that is not an undoable edit (current store, preferences, placing an order) and save.
 *
 * Examples:
 *     setting(() => { app.prefs.theme = "dark"; })
 */
export function setting(fn) {
  fn();
  scheduleSave();
}

// ---- cart and wishlist ---------------------------------------------------------------------------------------------

/**
 * Pure function. A cart line id from product and choice, so the same variant merges into one line.
 *
 * Examples:
 *     lineId("pack", {Colour: "moss", Size: "m"})  // 'pack|{"Colour":"moss","Size":"m"}'
 */
export const lineId = (productId, choice) => `${productId}|${JSON.stringify(Object.fromEntries(Object.entries(choice).sort()))}`;

/** Command. Add units of a variant to the current cart (merging with an existing line). */
export function addToCart(product, choice, qty = 1) {
  const id = lineId(product.id, choice), storeId = app.storeId;
  commit(`Add ${product.name}`, [["carts", storeId]], () => {
    app.carts[storeId] ??= [];
    const lines = app.carts[storeId];  // read back: the stored array is the reactive proxy, not the [] assigned
    const line = lines.find(l => l.id === id);
    if (line) line.qty += qty;
    else lines.push({id, productId: product.id, choice: {...choice}, qty});
  });
  notify(`Added ${qty} × ${product.name} to the cart`);
}

/** Command. Set a cart line's quantity (0 removes it). */
export function setQty(id, qty) {
  const storeId = app.storeId;
  commit(qty > 0 ? "Change quantity" : "Remove from cart", [["carts", storeId]], () => {
    const lines = app.carts[storeId] ?? [];
    app.carts[storeId] = qty > 0 ? lines.map(l => l.id === id ? {...l, qty} : l) : lines.filter(l => l.id !== id);
  });
}

/** Command. Add or remove a product from the current wishlist. */
export function toggleWish(product) {
  const storeId = app.storeId, has = wishlist().includes(product.id);
  commit(has ? "Remove from wishlist" : "Add to wishlist", [["wishlists", storeId]], () => {
    const list = app.wishlists[storeId] ?? [];
    app.wishlists[storeId] = has ? list.filter(id => id !== product.id) : [...list, product.id];
  });
  notify(has ? `Removed ${product.name} from the wishlist` : `Saved ${product.name} to the wishlist`);
}

/** Command. Apply (or with null, remove) a promo code on the current store. */
export function setPromo(code) {
  const storeId = app.storeId;
  commit(code ? `Apply ${code}` : "Remove promo code", [["promos", storeId]], () => { app.promos[storeId] = code; });
}
