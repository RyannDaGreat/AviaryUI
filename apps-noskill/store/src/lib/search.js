// Search, faceted filtering and sorting.

export const SORTS = [
  { id: 'relevance', label: 'Best match', onlySearch: true },
  { id: 'featured', label: 'Featured' },
  { id: 'newest', label: 'Newest' },
  { id: 'price-asc', label: 'Price: low to high' },
  { id: 'price-desc', label: 'Price: high to low' },
  { id: 'rating', label: 'Top rated' },
  { id: 'discount', label: 'Biggest discount' },
  { id: 'name', label: 'Name A to Z' },
];

export function defaultFilters() {
  return {
    q: '',
    cats: [],
    brands: [],
    colours: [],
    sizes: [],
    min: null,
    max: null,
    rating: 0,
    inStock: false,
    onSale: false,
    sort: 'featured',
    view: 'grid',
  };
}

export function tokenize(q) {
  return String(q || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

const fold = (s) => String(s || '').toLowerCase();

// Score a product against search tokens. 0 means "no match" (every token must hit something).
export function searchScore(p, tokens) {
  if (!tokens.length) return 1;
  const name = fold(p.name), brand = fold(p.brand), cat = fold(p.category);
  const tags = (p.tags || []).map(fold);
  const desc = fold(p.description);
  const cols = (p.colours || []).map((c) => fold(c.name));
  const specs = fold(Object.values(p.specs || {}).join(' '));
  let total = 0;
  for (const t of tokens) {
    let s = 0;
    if (name.split(/[^a-z0-9]+/).some((w) => w === t)) s = 10;
    else if (name.includes(t)) s = 7;
    else if (brand.includes(t)) s = 6;
    else if (tags.some((g) => g.includes(t))) s = 5;
    else if (cat.includes(t)) s = 4;
    else if (cols.some((c) => c.includes(t))) s = 3;
    else if (desc.includes(t)) s = 2;
    else if (specs.includes(t)) s = 1;
    else if (t.length > 3 && fuzzy(name, t)) s = 1.5;
    if (!s) return 0;
    total += s;
  }
  return total;
}

// tolerate a single typo: any word in the name within edit distance 1
function fuzzy(name, t) {
  return name.split(/[^a-z0-9]+/).some((w) => w.length > 3 && Math.abs(w.length - t.length) <= 1 && lev1(w, t));
}
function lev1(a, b) {
  if (a === b) return true;
  if (a.length === b.length) {
    // adjacent transposition ("tnet" -> "tent")
    for (let i = 0; i < a.length - 1; i++) {
      if (a[i] !== b[i]) {
        if (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)) return true;
        break;
      }
    }
  }
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  if (a.length + 1 === b.length) return a.slice(i) === b.slice(i + 1);
  if (a.length === b.length + 1) return a.slice(i + 1) === b.slice(i);
  return false;
}

export function priceOf(p, size) {
  const m = (p.sizeMult && size && p.sizeMult[size]) || 1;
  return Math.round(p.price * m * 100) / 100;
}
export function compareOf(p, size) {
  if (!p.compareAt) return null;
  const m = (p.sizeMult && size && p.sizeMult[size]) || 1;
  return Math.round(p.compareAt * m * 100) / 100;
}
export const fromPrice = (p) => Math.min(priceOf(p), ...(p.sizes || []).map((s) => priceOf(p, s)));
export function stockTotal(p) {
  return Object.values(p.stock || {}).reduce((a, b) => a + (Number(b) || 0), 0);
}
export const discountPct = (p) => (p.compareAt && p.compareAt > p.price ? 1 - p.price / p.compareAt : 0);

function passes(p, f, tokens, ratingOf, skip) {
  if (skip !== 'cats' && f.cats.length && !f.cats.includes(p.category)) return false;
  if (skip !== 'brands' && f.brands.length && !f.brands.includes(p.brand)) return false;
  if (skip !== 'colours' && f.colours.length && !p.colours.some((c) => f.colours.includes(c.name))) return false;
  if (skip !== 'sizes' && f.sizes.length && !(p.sizes || []).some((s) => f.sizes.includes(s))) return false;
  if (skip !== 'price') {
    const fp = fromPrice(p);
    if (f.min != null && fp < f.min) return false;
    if (f.max != null && fp > f.max) return false;
  }
  if (skip !== 'rating' && f.rating && ratingOf(p) < f.rating) return false;
  if (skip !== 'inStock' && f.inStock && stockTotal(p) <= 0) return false;
  if (skip !== 'onSale' && f.onSale && !(p.compareAt && p.compareAt > p.price)) return false;
  return true;
}

export function runQuery(products, f, ratingOf) {
  const tokens = tokenize(f.q);
  const scored = [];
  const scores = new Map();
  for (const p of products) {
    const s = searchScore(p, tokens);
    if (s > 0) {
      scored.push(p);
      scores.set(p.id, s);
    }
  }
  const items = scored.filter((p) => passes(p, f, tokens, ratingOf));
  const sort = f.sort === 'relevance' && !tokens.length ? 'featured' : f.sort;
  const cmp = {
    relevance: (a, b) => scores.get(b.id) - scores.get(a.id) || b.featured - a.featured,
    featured: (a, b) => b.featured - a.featured,
    newest: (a, b) => (a.created < b.created ? 1 : -1),
    'price-asc': (a, b) => fromPrice(a) - fromPrice(b),
    'price-desc': (a, b) => fromPrice(b) - fromPrice(a),
    rating: (a, b) => ratingOf(b) - ratingOf(a) || b.featured - a.featured,
    discount: (a, b) => discountPct(b) - discountPct(a) || b.featured - a.featured,
    name: (a, b) => a.name.localeCompare(b.name),
  }[sort];
  items.sort(cmp);

  // Facet counts: each facet counts products that match everything EXCEPT its own selection.
  const count = (skip, keysOf) => {
    const m = new Map();
    for (const p of scored) {
      if (!passes(p, f, tokens, ratingOf, skip)) continue;
      for (const k of new Set(keysOf(p))) m.set(k, (m.get(k) || 0) + 1);
    }
    return m;
  };
  const facets = {
    cats: count('cats', (p) => [p.category]),
    brands: count('brands', (p) => [p.brand]),
    colours: count('colours', (p) => p.colours.map((c) => c.name)),
    sizes: count('sizes', (p) => p.sizes || []),
  };
  return { items, facets, total: scored.length };
}

export function highlight(text, tokens) {
  // returns array of {t, hit}
  if (!tokens.length) return [{ t: text, hit: false }];
  const re = new RegExp('(' + tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'ig');
  return String(text)
    .split(re)
    .filter((x) => x !== '')
    .map((t) => ({ t, hit: tokens.includes(t.toLowerCase()) }));
}
