/**
 * Pure catalogue queries: search, facet options with counts, filtering, sorting and related products.
 */
import {ratingOf, totalStock} from "./model.js";

/** Sort orders for the catalogue, in menu order. */
export const SORTS = [
  {value: "featured", label: "Featured"}, {value: "newest", label: "Newest"}, {value: "price-asc", label: "Price: low to high"},
  {value: "price-desc", label: "Price: high to low"}, {value: "rating", label: "Top rated"}, {value: "name", label: "Name A–Z"},
];

/**
 * Pure function. The values a product has for a facet key ("category", "brand", "tag", "attr:Roast", "option:Colour").
 *
 * Examples:
 *     facetValues({category: "Packs"}, "category")  // ["Packs"]
 *     facetValues({options: [{name: "Colour", values: [{label: "Moss"}, {label: "Slate"}]}]}, "option:Colour")  // ["Moss", "Slate"]
 */
export function facetValues(product, key) {
  if (key === "category") return [product.category];
  if (key === "brand") return [product.brand];
  if (key === "tag") return product.tags;
  if (key.startsWith("attr:")) { const value = product.attrs[key.slice(5)]; return value === undefined ? [] : [value]; }
  if (key.startsWith("option:")) return product.options.find(option => option.name === key.slice(7))?.values.map(value => value.label) ?? [];
  throw new Error(`Unknown facet key "${key}"`);
}

/**
 * Pure function. Lower-case words of a search query.
 *
 * Examples:
 *     terms("  Down  JACKET ")  // ["down", "jacket"]
 */
export const terms = query => query.toLowerCase().split(/\s+/).filter(Boolean);

/**
 * Pure function. True when every search term appears in the product's searchable text.
 *
 * Examples:
 *     matches({name: "Down Jacket", brand: "", category: "", summary: "", tags: [], attrs: {}}, ["down"])  // true
 *     matches({name: "Firn Hoody", art: {kind: "jacket"}, brand: "", category: "", summary: "", tags: [], attrs: {}}, ["jacket"])  // true
 */
export function matches(product, words) {
  if (!words.length) return true;
  // The product kind ("sleeping-bag" -> "sleeping bag") is searched too: a shopper types "jacket" for a hoody or a shell. The long description is not: "boot" would find a tent that mentions boots.
  const text = [product.name, product.brand, product.category, product.summary, (product.art?.kind ?? "").replaceAll("-", " "), ...product.tags, ...Object.values(product.attrs)].join(" ").toLowerCase();
  return words.every(word => text.includes(word));
}

/**
 * Pure function. Products passing the search, the facet selections, the price range, the rating floor and stock.
 *
 * Args:
 *     products (Product[]): Catalogue
 *     filters ({q: string, facets: Object<string, string[]>, min: number|null, max: number|null, rating: number, inStock: boolean})
 *     skip (string|null): A facet key to ignore (counts for that facet's own options)
 *
 * Examples:
 *     filterProducts(products, {q: "", facets: {category: ["Packs"]}, min: null, max: null, rating: 0, inStock: false})  // only packs
 */
export function filterProducts(products, filters, skip = null) {
  const words = terms(filters.q);
  return products.filter(product => matches(product, words)
    && Object.entries(filters.facets).every(([key, chosen]) => key === skip || !chosen.length || facetValues(product, key).some(value => chosen.includes(value)))
    && (filters.min === null || product.price >= filters.min) && (filters.max === null || product.price <= filters.max)
    && (!filters.rating || ratingOf(product).average >= filters.rating) && (!filters.inStock || totalStock(product) > 0));
}

/**
 * Pure function. The options of a facet with how many products match each (other facets applied, this one not).
 * Options are in first-seen catalogue order, except categories (store order).
 *
 * Examples:
 *     facetOptions(products, filters, "category", ["Packs", "Shelter"])  // [{value: "Packs", count: 4}, {value: "Shelter", count: 3}]
 */
export function facetOptions(products, filters, key, order = null) {
  const pool = filterProducts(products, filters, key), seen = new Map();
  for (const product of products) for (const value of facetValues(product, key)) if (!seen.has(value)) seen.set(value, 0);
  for (const product of pool) for (const value of new Set(facetValues(product, key))) seen.set(value, seen.get(value) + 1);
  const values = order ? [...order.filter(value => seen.has(value)), ...[...seen.keys()].filter(value => !order.includes(value))] : [...seen.keys()];
  return values.map(value => ({value, count: seen.get(value)}));
}

/**
 * Pure function. Sort products (returns a new array). "featured" keeps catalogue order.
 *
 * Examples:
 *     sortProducts([{price: 5}, {price: 2}], "price-asc")  // [{price: 2}, {price: 5}]
 */
export function sortProducts(products, sort) {
  const list = [...products];
  const by = {
    featured: () => 0, newest: (a, b) => b.added.localeCompare(a.added), "price-asc": (a, b) => a.price - b.price,
    "price-desc": (a, b) => b.price - a.price, rating: (a, b) => ratingOf(b).average - ratingOf(a).average || ratingOf(b).count - ratingOf(a).count,
    name: (a, b) => a.name.localeCompare(b.name),
  }[sort];
  if (!by) throw new Error(`Unknown sort "${sort}"`);
  return list.sort(by);
}

/**
 * Pure function. Products most like one product: same category first, then shared tags and attrs.
 *
 * Examples:
 *     related(products, tent, 4)  // four products, other tents first
 */
export function related(products, product, count) {
  const score = other => (other.category === product.category ? 4 : 0) + other.tags.filter(tag => product.tags.includes(tag)).length
    + Object.entries(other.attrs).filter(([key, value]) => product.attrs[key] === value).length;
  return products.filter(other => other.id !== product.id).map(other => ({other, s: score(other)})).sort((a, b) => b.s - a.s).slice(0, count).map(({other}) => other);
}

/**
 * Pure function. Read catalogue filters from a route query: q, sort, min, max, rating, stock and one "f.<facet key>"
 * entry per facet (values joined by "|").
 *
 * Examples:
 *     filtersFromQuery({q: "tent", "f.category": "Shelter|Packs", stock: "1"})
 *     // {q: "tent", sort: "featured", facets: {category: ["Shelter", "Packs"]}, min: null, max: null, rating: 0, inStock: true}
 */
export function filtersFromQuery(query) {
  const facets = Object.fromEntries(Object.entries(query).filter(([key]) => key.startsWith("f.")).map(([key, value]) => [key.slice(2), value.split("|").filter(Boolean)]));
  const number = text => text === undefined || text === "" || Number.isNaN(Number(text)) ? null : Number(text);
  return {q: query.q ?? "", sort: query.sort ?? "featured", facets, min: number(query.min), max: number(query.max), rating: Number(query.rating ?? 0), inStock: query.stock === "1"};
}

/**
 * Pure function. The inverse of filtersFromQuery (empty filters are left out).
 *
 * Examples:
 *     queryFromFilters({q: "", sort: "featured", facets: {category: ["Shelter"]}, min: null, max: 200, rating: 0, inStock: false})
 *     // {"f.category": "Shelter", max: "200"}
 */
export function queryFromFilters(filters) {
  const query = {};
  if (filters.q) query.q = filters.q;
  if (filters.sort !== "featured") query.sort = filters.sort;
  for (const [key, values] of Object.entries(filters.facets)) if (values.length) query[`f.${key}`] = values.join("|");
  if (filters.min !== null) query.min = String(filters.min);
  if (filters.max !== null) query.max = String(filters.max);
  if (filters.rating) query.rating = String(filters.rating);
  if (filters.inStock) query.stock = "1";
  return query;
}

/**
 * Pure function. How many filters are active (search not counted).
 *
 * Examples:
 *     activeCount({facets: {a: ["x", "y"]}, min: 5, max: null, rating: 4, inStock: false})  // 4
 */
export function activeCount(filters) {
  return Object.values(filters.facets).reduce((sum, values) => sum + values.length, 0) + (filters.min !== null) + (filters.max !== null) + (filters.rating > 0) + filters.inStock;
}
