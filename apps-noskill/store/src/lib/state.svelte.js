// Central application state (Svelte 5 runes), persistence, undo/redo and actions.
import { DEMO_STORES } from './demos.js';
import { defaultFilters } from './search.js';
import { emptyCart, cartTotals, applyPromo, COUNTRIES } from './commerce.js';
import { generatedReviews, reviewStats } from './reviews.js';
import { vkey, uid, slug, round2 } from './util.js';
import { priceOf } from './search.js';

const KEYS = {
  catalogue: 'penguin-store.catalogue.v1',
  carts: 'penguin-store.carts.v1',
  wishlist: 'penguin-store.wishlist.v1',
  orders: 'penguin-store.orders.v1',
  reviews: 'penguin-store.reviews.v1',
  prefs: 'penguin-store.prefs.v1',
};

export const DEFAULT_VIEWS = ['hero', 'scene', 'side', 'detail'];
export const IMAGE_VIEWS = ['hero', 'scene', 'side', 'top', 'detail'];

// ---------- normalisation ----------
export function normProduct(p, storeDefaults = {}) {
  const colours = (Array.isArray(p.colours) && p.colours.length ? p.colours : [{ name: 'Standard', hex: '#8a9aa8' }]).map((c) => ({
    name: String(c.name || 'Colour'),
    hex: /^#[0-9a-f]{6}$/i.test(c.hex || '') ? c.hex : '#8a9aa8',
  }));
  const sizes = Array.isArray(p.sizes) ? p.sizes.map(String) : [];
  const src = p.stock && typeof p.stock === 'object' ? p.stock : {};
  const def = '*' in src ? Number(src['*']) || 0 : 10;
  const stock = {};
  for (const c of colours)
    for (const s of sizes.length ? sizes : ['']) {
      const k = vkey(c.name, s);
      stock[k] = k in src ? Math.max(0, Math.floor(Number(src[k]) || 0)) : def;
    }
  const images = Array.isArray(p.images) && p.images.length ? p.images.map((i) => ({ ...i })) : DEFAULT_VIEWS.map((view) => ({ view }));
  const sizeMult = {};
  if (p.sizeMult) for (const s of sizes) if (p.sizeMult[s] && p.sizeMult[s] !== 1) sizeMult[s] = Number(p.sizeMult[s]);
  return {
    id: String(p.id || uid('p')),
    name: String(p.name || 'Untitled product'),
    brand: String(p.brand || storeDefaults.brand || 'House brand'),
    category: String(p.category || 'General'),
    tags: Array.isArray(p.tags) ? p.tags.map(String) : [],
    description: String(p.description || ''),
    details: Array.isArray(p.details) ? p.details.map(String) : [],
    specs: p.specs && typeof p.specs === 'object' ? { ...p.specs } : {},
    price: round2(Math.max(0, Number(p.price) || 0)),
    compareAt: p.compareAt && Number(p.compareAt) > Number(p.price) ? round2(Number(p.compareAt)) : null,
    created: p.created || '2026-01-01',
    featured: Number(p.featured) || 50,
    weightKg: Number(p.weightKg) || 0.5,
    model: { kind: (p.model && p.model.kind) || 'box', accent: (p.model && p.model.accent) || '' },
    colours,
    sizes,
    sizeMult,
    stock,
    images,
    bg: Array.isArray(p.bg) && p.bg.length === 2 ? p.bg : null,
  };
}

export function normStore(s) {
  const theme = {
    accent: '#e4572e',
    accentInk: '#ffffff',
    deep: '#0e2233',
    soft: '#eaf2f6',
    font: 'sans',
    bg: ['#dbe9f0', '#f4f9fb'],
    ...(s.theme || {}),
  };
  return {
    id: String(s.id || uid('store')),
    name: String(s.name || 'Untitled store'),
    tagline: String(s.tagline || ''),
    blurb: String(s.blurb || ''),
    heroTitle: String(s.heroTitle || s.name || ''),
    heroSub: String(s.heroSub || s.tagline || ''),
    motif: ['peaks', 'steam', 'grid'].includes(s.motif) ? s.motif : 'peaks',
    theme,
    currency: 'USD',
    freeShipOver: Number(s.freeShipOver) || 100,
    shipFrom: String(s.shipFrom || 'the Penguin Depot'),
    promos: Array.isArray(s.promos) ? s.promos.map((p) => ({ ...p, code: String(p.code).toUpperCase() })) : [],
    products: (Array.isArray(s.products) ? s.products : []).map((p) => normProduct(p)),
  };
}

function demoCatalogue() {
  return { stores: JSON.parse(JSON.stringify(DEMO_STORES)).map(normStore) };
}

// ---------- storage ----------
let storageOK = true;
function lsGet(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch (e) {
    storageOK = false;
    return fallback;
  }
}
function lsSet(key, value) {
  try {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
    return true;
  } catch (e) {
    storageOK = false;
    app.storageError =
      e && e.name === 'QuotaExceededError'
        ? 'Browser storage is full, so your latest changes are not being remembered. Save the catalogue to a file to keep them.'
        : 'This browser is blocking local storage, so your cart, orders and edits will be lost when you close the tab.';
    return false;
  }
}

// ---------- the state ----------
function loadCatalogue() {
  const saved = lsGet(KEYS.catalogue, null);
  if (saved && Array.isArray(saved.stores) && saved.stores.length) {
    try {
      return { stores: saved.stores.map(normStore), customised: true };
    } catch (e) {
      /* fall through */
    }
  }
  return { ...demoCatalogue(), customised: false };
}

const cat0 = loadCatalogue();
const prefs0 = lsGet(KEYS.prefs, {});

export const app = $state({
  catalogue: { stores: cat0.stores },
  customised: cat0.customised,
  carts: lsGet(KEYS.carts, {}),
  wishlist: lsGet(KEYS.wishlist, []),
  orders: lsGet(KEYS.orders, []),
  userReviews: lsGet(KEYS.reviews, {}),
  prefs: { lastStore: null, recent: [], dark: false, ...prefs0 },
  admin: false,
  filters: {},
  toasts: [],
  storageError: '',
  undoLabel: null,
  redoLabel: null,
  ui: { demos: false, shortcuts: false, filters: false, editor: null, saveDialog: false, tour: false },
});

export const route = $state({ name: 'start', store: null, pid: null, oid: null, query: {} });

// ---------- lookups ----------
export const stores = () => app.catalogue.stores;
export function getStore(id) {
  return app.catalogue.stores.find((s) => s.id === id) || null;
}
export function getProduct(pid) {
  for (const s of app.catalogue.stores) {
    const p = s.products.find((x) => x.id === pid);
    if (p) return { store: s, product: p };
  }
  return null;
}
export function currentStore() {
  return getStore(route.store) || getStore(app.prefs.lastStore) || app.catalogue.stores[0] || null;
}
const FALLBACK_FILTERS = defaultFilters();
const FALLBACK_CART = emptyCart();
/** Read-only-safe lookups (never mutate state, so they can be used while rendering). */
export function filtersFor(storeId) {
  return app.filters[storeId] || FALLBACK_FILTERS;
}
export function cartFor(storeId) {
  return app.carts[storeId] || FALLBACK_CART;
}
/** Creating accessors, only call from event handlers / actions. */
export function ensureFilters(storeId) {
  if (!app.filters[storeId]) app.filters[storeId] = defaultFilters();
  return app.filters[storeId];
}
export function ensureCart(storeId) {
  if (!app.carts[storeId]) app.carts[storeId] = emptyCart();
  return app.carts[storeId];
}
export function cartCount(storeId) {
  const s = getStore(storeId);
  const c = app.carts[storeId];
  if (!s || !c) return 0;
  return c.items.reduce((a, i) => a + (s.products.some((p) => p.id === i.pid) ? i.qty : 0), 0);
}
export function totalsFor(storeId) {
  const s = getStore(storeId);
  return cartTotals(s, cartFor(storeId));
}

export function userReviewsFor(pid) {
  return app.userReviews[pid] || [];
}
export function allReviews(pid) {
  const f = getProduct(pid);
  if (!f) return [];
  return [...userReviewsFor(pid).map((r) => ({ ...r, sample: false })), ...generatedReviews(f.product, f.store.id)];
}
export function ratingOf(p, storeId) {
  const gen = generatedReviews(p, storeId);
  const mine = userReviewsFor(p.id);
  if (!mine.length) return reviewStats(gen);
  return reviewStats([...mine, ...gen]);
}

export function stockOf(p, colour, size) {
  const k = vkey(colour, size);
  return p.stock && k in p.stock ? Number(p.stock[k]) || 0 : 0;
}
export const totalStock = (p) => Object.values(p.stock || {}).reduce((a, b) => a + (Number(b) || 0), 0);
export const isWished = (pid) => app.wishlist.includes(pid);

// ---------- persistence ----------
function persist(domains) {
  for (const d of domains) {
    if (d === 'catalogue') lsSet(KEYS.catalogue, { stores: app.catalogue.stores });
    if (d === 'carts') lsSet(KEYS.carts, app.carts);
    if (d === 'wishlist') lsSet(KEYS.wishlist, app.wishlist);
    if (d === 'orders') lsSet(KEYS.orders, app.orders);
    if (d === 'reviews') lsSet(KEYS.reviews, app.userReviews);
    if (d === 'prefs') lsSet(KEYS.prefs, app.prefs);
  }
}
export function savePrefs() {
  persist(['prefs']);
}
if (!storageOK) {
  app.storageError = 'This browser is blocking local storage, so your cart, orders and edits will be lost when you close the tab.';
}

// ---------- toasts ----------
export function toast(msg, opts = {}) {
  const dup = app.toasts.findIndex((x) => x.msg === msg);
  if (dup >= 0) app.toasts.splice(dup, 1);
  const t = { id: uid('t'), msg, kind: opts.kind || 'info', action: opts.action || null, link: opts.link || null };
  app.toasts.push(t);
  if (app.toasts.length > 4) app.toasts.shift();
  const ms = opts.timeout ?? (opts.kind === 'error' ? 9000 : opts.action || opts.link ? 7000 : 3600);
  if (ms) setTimeout(() => dismissToast(t.id), ms);
  return t.id;
}
export function dismissToast(id) {
  const i = app.toasts.findIndex((t) => t.id === id);
  if (i >= 0) app.toasts.splice(i, 1);
}
export const toastError = (msg) => toast(msg, { kind: 'error' });

// ---------- undo / redo ----------
const hist = { undo: [], redo: [] };
const MAX_HIST = 60;
function snap(domains) {
  const o = {};
  for (const d of domains) o[d] = JSON.stringify(d === 'catalogue' ? { stores: app.catalogue.stores } : d === 'carts' ? app.carts : app.wishlist);
  return o;
}
function restore(s) {
  for (const [d, json] of Object.entries(s)) {
    const v = JSON.parse(json);
    if (d === 'catalogue') {
      app.catalogue = { stores: v.stores };
      app.customised = true;
    } else if (d === 'carts') app.carts = v;
    else if (d === 'wishlist') app.wishlist = v;
  }
  persist(Object.keys(s));
}
function syncHist() {
  app.undoLabel = hist.undo.length ? hist.undo[hist.undo.length - 1].label : null;
  app.redoLabel = hist.redo.length ? hist.redo[hist.redo.length - 1].label : null;
}
export function act(label, domains, fn) {
  const before = snap(domains);
  fn();
  const after = snap(domains);
  if (domains.every((d) => before[d] === after[d])) return false;
  hist.undo.push({ label, before, after });
  if (hist.undo.length > MAX_HIST) hist.undo.shift();
  hist.redo.length = 0;
  if (domains.includes('catalogue')) app.customised = true;
  persist(domains);
  syncHist();
  return true;
}
export function undo() {
  const e = hist.undo.pop();
  if (!e) return toast('Nothing to undo.');
  restore(e.before);
  hist.redo.push(e);
  syncHist();
  toast('Undid: ' + e.label);
}
export function redo() {
  const e = hist.redo.pop();
  if (!e) return toast('Nothing to redo.');
  restore(e.after);
  hist.undo.push(e);
  syncHist();
  toast('Redid: ' + e.label);
}
export function clearHistory() {
  hist.undo.length = 0;
  hist.redo.length = 0;
  syncHist();
}

// ---------- routing ----------
export function parseHash(h = location.hash) {
  const raw = h.replace(/^#/, '') || '/';
  const [path, qs] = raw.split('?');
  const seg = path.split('/').filter(Boolean).map(decodeURIComponent);
  const query = {};
  if (qs) for (const [k, v] of new URLSearchParams(qs)) query[k] = v;
  const r = { name: 'start', store: null, pid: null, oid: null, query };
  if (seg[0] === 's' && seg[1]) {
    r.store = seg[1];
    if (!seg[2]) r.name = 'catalogue';
    else if (seg[2] === 'p' && seg[3]) (r.name = 'product'), (r.pid = seg[3]);
    else if (seg[2] === 'cart') r.name = 'cart';
    else if (seg[2] === 'checkout') r.name = 'checkout';
    else if (seg[2] === 'order' && seg[3]) (r.name = 'order'), (r.oid = seg[3]);
    else if (seg[2] === 'admin') r.name = 'admin';
    else r.name = 'catalogue';
  } else if (seg[0] === 'wishlist') r.name = 'wishlist';
  else if (seg[0] === 'orders') r.name = 'orders';
  return r;
}
export function syncRoute() {
  const r = parseHash();
  if (r.store && getStore(r.store)) ensureFilters(r.store);
  Object.assign(route, r);
  if (r.store && getStore(r.store)) {
    if (app.prefs.lastStore !== r.store) {
      app.prefs.lastStore = r.store;
      savePrefs();
    }
  }
  if (r.name === 'catalogue' && r.store && (r.query.q != null || r.query.cat)) {
    const f = ensureFilters(r.store);
    if (r.query.q != null) f.q = r.query.q;
    if (r.query.cat) f.cats = [r.query.cat];
  }
  if (r.name === 'product') {
    const hit = getProduct(r.pid);
    if (hit) {
      const rec = app.prefs.recent.filter((x) => x !== r.pid);
      rec.unshift(r.pid);
      app.prefs.recent = rec.slice(0, 12);
      savePrefs();
    }
  }
}
export function go(path) {
  const target = '#' + path;
  if (location.hash === target) syncRoute();
  else location.hash = target;
}
export const storePath = (storeId, rest = '') => `/s/${encodeURIComponent(storeId)}${rest}`;
export const productPath = (storeId, pid) => `/s/${encodeURIComponent(storeId)}/p/${encodeURIComponent(pid)}`;

// ---------- cart ----------
function lineMatch(it, pid, colour, size) {
  return it.pid === pid && it.colour === colour && (it.size || '') === (size || '');
}
export function addToCart(pid, colour, size, qty = 1, opts = {}) {
  const f = getProduct(pid);
  if (!f) return toastError('That product no longer exists.');
  const { store, product } = f;
  const avail = stockOf(product, colour, size);
  if (avail <= 0) return toastError(`${product.name} (${[colour, size].filter(Boolean).join(', ')}) is sold out.`);
  const cart = ensureCart(store.id);
  const existing = cart.items.find((i) => lineMatch(i, pid, colour, size));
  const have = existing ? existing.qty : 0;
  const add = Math.min(qty, avail - have);
  if (add <= 0) return toast(`You already have all ${avail} in stock in your cart.`, { kind: 'warn', link: { label: 'View cart', href: '#' + storePath(store.id, '/cart') } });
  act(`Add ${product.name} to cart`, ['carts'], () => {
    if (existing) existing.qty += add;
    else cart.items.push({ pid, colour, size: size || '', qty: add });
  });
  const note = add < qty ? ` (only ${avail} in stock)` : '';
  if (!opts.silent) toast(`Added ${add} × ${product.name} to your cart${note}`, { kind: 'ok', link: { label: 'View cart', href: '#' + storePath(store.id, '/cart') } });
  return true;
}
export function setQty(storeId, idx, qty) {
  const cart = ensureCart(storeId);
  const it = cart.items[idx];
  if (!it) return;
  const f = getProduct(it.pid);
  const avail = f ? stockOf(f.product, it.colour, it.size) : 0;
  const q = Math.max(1, Math.min(Math.floor(qty) || 1, Math.max(avail, 1)));
  if (q === it.qty) return;
  act(`Change quantity of ${f ? f.product.name : 'item'}`, ['carts'], () => {
    it.qty = q;
  });
}
export function removeLine(storeId, idx) {
  const cart = ensureCart(storeId);
  const it = cart.items[idx];
  if (!it) return;
  const f = getProduct(it.pid);
  act(`Remove ${f ? f.product.name : 'item'} from cart`, ['carts'], () => {
    cart.items.splice(idx, 1);
  });
}
export function clearCart(storeId) {
  act('Empty the cart', ['carts'], () => {
    app.carts[storeId] = emptyCart();
  });
}
export function setPromo(storeId, code) {
  const s = getStore(storeId);
  const cart = ensureCart(storeId);
  if (!code) {
    if (cart.promo) act('Remove promo code', ['carts'], () => (cart.promo = null));
    return { ok: true };
  }
  const totals = cartTotals(s, { ...cart, promo: null });
  const r = applyPromo(s, code, totals.subtotal);
  if (!r.ok) return r;
  act(`Apply promo code ${r.promo.code}`, ['carts'], () => (cart.promo = r.promo.code));
  return r;
}
export function setShip(storeId, patch) {
  const cart = ensureCart(storeId);
  Object.assign(cart.ship, patch);
  const c = COUNTRIES.find((x) => x.code === cart.ship.country);
  if (c && c.zone !== 'home' && cart.ship.method === 'pickup') cart.ship.method = 'standard';
  persist(['carts']);
}

// ---------- wishlist ----------
export function toggleWish(pid) {
  const f = getProduct(pid);
  const name = f ? f.product.name : 'item';
  const had = isWished(pid);
  act(had ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`, ['wishlist'], () => {
    if (had) app.wishlist.splice(app.wishlist.indexOf(pid), 1);
    else app.wishlist.push(pid);
  });
  toast(had ? `Removed ${name} from your wishlist` : `Saved ${name} to your wishlist`, {
    kind: 'ok',
    link: had ? null : { label: 'View wishlist', href: '#/wishlist' },
  });
}

// ---------- reviews ----------
export function addReview(pid, r) {
  if (!app.userReviews[pid]) app.userReviews[pid] = [];
  const list = app.userReviews[pid];
  list.unshift({ id: uid('ur'), ...r, date: new Date().toISOString().slice(0, 10), helpful: 0 });
  persist(['reviews']);
  toast('Thanks! Your review was saved in this browser only.', { kind: 'ok' });
}
export function deleteReview(pid, id) {
  const list = app.userReviews[pid];
  if (!list) return;
  const i = list.findIndex((x) => x.id === id);
  if (i >= 0) list.splice(i, 1);
  persist(['reviews']);
}

// ---------- orders ----------
export function placeOrder(storeId, form) {
  const store = getStore(storeId);
  const cart = cartFor(storeId);
  const t = cartTotals(store, cart);
  if (!t.lines.length) return null;
  const bad = t.lines.find((l) => l.problem === 'out');
  if (bad) {
    toastError(`${bad.product.name} sold out while you were checking out. Please update your cart.`);
    return null;
  }
  const d = new Date();
  const id = `PGS-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(1000 + Math.floor(Math.random() * 9000))}`;
  const order = {
    id,
    storeId,
    storeName: store.name,
    createdAt: d.toISOString(),
    contact: { name: form.name, email: form.email },
    address: { line1: form.line1, city: form.city, zip: form.zip, country: t.country.code, countryName: t.country.name },
    method: { id: t.method.id, label: t.method.label, from: t.method.from.toISOString(), to: t.method.to.toISOString(), price: t.method.price },
    promo: t.promo ? t.promo.code : null,
    items: t.lines.map((l) => ({
      pid: l.pid,
      name: l.product.name,
      brand: l.product.brand,
      colour: l.colour,
      size: l.size,
      qty: Math.min(l.qty, l.avail),
      unit: l.unit,
      hex: l.colourHex,
    })),
    totals: { subtotal: t.subtotal, discount: t.discount, shipping: t.shipping, tax: t.tax, taxRate: t.taxRate, total: t.total },
    demo: true,
  };
  // decrement stock (demo inventory is kept in the catalogue, so it persists)
  for (const l of t.lines) {
    const p = store.products.find((x) => x.id === l.pid);
    if (p && l.key in p.stock) p.stock[l.key] = Math.max(0, p.stock[l.key] - l.qty);
  }
  app.orders.unshift(order);
  app.carts[storeId] = emptyCart();
  app.customised = true;
  persist(['orders', 'carts', 'catalogue']);
  clearHistory();
  return order;
}
export function deleteOrder(id) {
  const i = app.orders.findIndex((o) => o.id === id);
  if (i >= 0) app.orders.splice(i, 1);
  persist(['orders']);
  toast('Order removed from this browser.');
}
export function reorder(id) {
  const o = app.orders.find((x) => x.id === id);
  if (!o) return;
  let n = 0;
  for (const it of o.items) if (addToCart(it.pid, it.colour, it.size, it.qty, { silent: true })) n++;
  toast(n ? `Added ${n} item${n > 1 ? 's' : ''} from ${o.id} to your cart.` : 'None of those items are in stock right now.', {
    kind: n ? 'ok' : 'warn',
    link: n ? { label: 'View cart', href: '#' + storePath(o.storeId, '/cart') } : null,
  });
}

// ---------- admin edits ----------
export function updateProduct(pid, patch, label) {
  const f = getProduct(pid);
  if (!f) return;
  act(label || `Edit ${f.product.name}`, ['catalogue'], () => {
    const i = f.store.products.findIndex((x) => x.id === pid);
    f.store.products[i] = normProduct({ ...JSON.parse(JSON.stringify(f.product)), ...patch });
  });
}
export function addProduct(storeId) {
  const s = getStore(storeId);
  const id = storeId.slice(0, 2) + '-new-' + Math.random().toString(36).slice(2, 6);
  const base = s.products[0];
  act('Add a product', ['catalogue'], () => {
    s.products.unshift(
      normProduct({
        id,
        name: 'New product',
        brand: base ? base.brand : 'House brand',
        category: base ? base.category : 'General',
        description: 'Describe this product.',
        price: 49,
        created: new Date().toISOString().slice(0, 10),
        featured: 70,
        model: { kind: base ? base.model.kind : 'box' },
        colours: [
          { name: 'Slate', hex: '#5d7186' },
          { name: 'Sand', hex: '#cdb892' },
        ],
        tags: ['new'],
      }),
    );
  });
  return id;
}
export function duplicateProduct(pid) {
  const f = getProduct(pid);
  if (!f) return;
  const id = f.product.id.replace(/-copy-\w+$/, '') + '-copy-' + Math.random().toString(36).slice(2, 5);
  act(`Duplicate ${f.product.name}`, ['catalogue'], () => {
    const c = normProduct({ ...JSON.parse(JSON.stringify(f.product)), id, name: f.product.name + ' (copy)' });
    f.store.products.unshift(c);
  });
  return id;
}
export function deleteProduct(pid) {
  const f = getProduct(pid);
  if (!f) return;
  act(`Delete ${f.product.name}`, ['catalogue', 'wishlist'], () => {
    f.store.products.splice(f.store.products.findIndex((x) => x.id === pid), 1);
    const i = app.wishlist.indexOf(pid);
    if (i >= 0) app.wishlist.splice(i, 1);
  });
}
export function updateStore(storeId, patch, label) {
  const s = getStore(storeId);
  if (!s) return;
  act(label || `Edit store ${s.name}`, ['catalogue'], () => {
    const { theme, promos, ...rest } = patch;
    Object.assign(s, rest);
    if (theme) s.theme = { ...s.theme, ...theme };
    if (promos) s.promos = promos;
  });
}
export function resetCatalogue() {
  act('Reset catalogue to the built-in demos', ['catalogue'], () => {
    app.catalogue = demoCatalogue();
  });
  app.customised = false;
  try {
    localStorage.removeItem(KEYS.catalogue);
  } catch (e) {
    /* ignore */
  }
}
export function createStore(name) {
  const id = slug(name) + '-' + Math.random().toString(36).slice(2, 4);
  act('Create store ' + name, ['catalogue'], () => {
    app.catalogue.stores.push(
      normStore({
        id,
        name,
        tagline: 'A brand new demo store',
        blurb: 'Edit this store in Admin mode: change colours, add products and promo codes.',
        theme: { accent: '#2b7de9', deep: '#14213d', soft: '#e9eefb' },
        promos: [{ code: 'HELLO10', type: 'percent', value: 10, minSubtotal: 0, label: '10% off' }],
        products: [],
      }),
    );
  });
  addProduct(id);
  return id;
}

// ---------- catalogue file ----------
export const FILE_FORMAT = 'penguin-store-catalogue';
export function catalogueToFile(storeId) {
  const list = storeId ? app.catalogue.stores.filter((s) => s.id === storeId) : app.catalogue.stores;
  return JSON.stringify(
    { format: FILE_FORMAT, version: 1, savedAt: new Date().toISOString(), note: 'Penguin Store demo catalogue. Fictional content.', stores: list },
    null,
    2,
  );
}
/** Parse + validate catalogue file text. Returns { stores } or throws Error with a helpful message. */
export function parseCatalogueFile(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error('That file is not valid JSON, so it is not a Penguin Store catalogue.');
  }
  if (!data || data.format !== FILE_FORMAT) throw new Error('This file is not a Penguin Store catalogue (missing format marker "' + FILE_FORMAT + '").');
  if (!Array.isArray(data.stores) || !data.stores.length) throw new Error('The catalogue file contains no stores.');
  const out = [];
  data.stores.forEach((s, i) => {
    if (!s || typeof s !== 'object' || !s.name || !Array.isArray(s.products)) throw new Error(`Store #${i + 1} in the file is malformed (needs a name and a products list).`);
    out.push(normStore(s));
  });
  return { stores: out, savedAt: data.savedAt };
}
export function mergeStores(list) {
  let added = 0, replaced = 0;
  act(`Load catalogue (${list.length} store${list.length > 1 ? 's' : ''})`, ['catalogue'], () => {
    const cur = app.catalogue.stores;
    for (const s of list) {
      const i = cur.findIndex((x) => x.id === s.id);
      if (i >= 0) (cur[i] = s), replaced++;
      else cur.push(s), added++;
    }
  });
  return { added, replaced };
}

export { priceOf };
