/**
 * Draws product art: picks the store's art module by store id and the drawing by the product's art kind.
 * Views 0..2 are studio shots on the store's backdrop; view 3 ("In use") is a full scene drawn by the kind itself.
 */
import {ART} from "../data/stores/index.js";
import {hashString, seeded} from "./kit.js";
import {choiceColour} from "../lib/model.js";

/** Names of the drawn views, in gallery order. */
export const VIEWS = ["Front", "Angle", "Detail", "In use"];
/** Product shots are square: 800 x 800 user units. */
export const SHOT = 800;
/** The store banner: 1600 x 600 user units. */
export const HERO = {w: 1600, h: 600};

/**
 * Query (reads the art registry). The art module of a store; throws for an unknown store.
 *
 * Examples:
 *     artOf("cairn").kinds.backpack.label  // "Backpack"
 */
export function artOf(storeId) {
  const art = ART[storeId];
  if (!art) throw new Error(`No art module for store "${storeId}"`);
  return art;
}

/**
 * Query (reads the art registry). The drawing of a kind, or null when the store's art set has no such kind (productSvg
 * then draws a red placeholder naming it, so a catalogue naming a kind this build lacks shows the problem in place).
 */
function kindOf(storeId, kind) {
  return artOf(storeId).kinds[kind] ?? null;
}

/**
 * Pure function. A short id prefix safe for SVG ids, unique per product, view and colour.
 *
 * Examples:
 *     uidFor("switchback-38", 2, "#5a6b3c")  // "p10i5r8z-2"
 */
export function uidFor(productId, view, colour) {
  return `p${hashString(`${productId}|${colour}`).toString(36)}-${view}`;
}

/**
 * Query (reads the art registry). The full SVG markup of one view of a product.
 *
 * Args:
 *     storeId (string): Store whose art module draws it
 *     product (Product): The product (its art kind/params, name and attrs)
 *     choice (Object<string,string>): Chosen options; the Colour option recolours the art
 *     view (number): 0..3, see VIEWS
 *
 * Returns:
 *     string: "<svg …>…</svg>", viewBox 0 0 800 800
 */
export function productSvg(storeId, product, choice, view) {
  const art = artOf(storeId), entry = kindOf(storeId, product.art.kind);
  const colour = choiceColour(product, choice) ?? entry?.defaults.colour ?? "#888888";
  const params = {...entry?.defaults, ...product.art.params, colour};
  const uid = uidFor(product.id, view, colour);
  const ctx = {view, colour, uid, rng: seeded(hashString(product.id) + view), product: {id: product.id, name: product.name, brand: product.brand, category: product.category, attrs: product.attrs}};
  let body;
  if (!entry) body = `<rect width="${SHOT}" height="${SHOT}" fill="#c4453c"/><text x="400" y="400" fill="#fff" font-size="32" text-anchor="middle" font-family="sans-serif">No art kind "${product.art.kind}"</text>`;
  else body = (view < 3 ? art.backdrop(ctx) : "") + entry.draw(params, ctx);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SHOT} ${SHOT}" width="${SHOT}" height="${SHOT}">${body}</svg>`;
}

/**
 * Query (reads the art registry). The store's banner as SVG markup, viewBox 0 0 1600 600.
 */
export function heroSvg(storeId) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${HERO.w} ${HERO.h}" width="${HERO.w}" height="${HERO.h}" preserveAspectRatio="xMidYMid slice">${artOf(storeId).hero({uid: `hero-${storeId}`, rng: seeded(hashString(storeId))})}</svg>`;
}

/**
 * Query (reads the art registry). The store's logo mark as SVG markup, viewBox 0 0 120 120.
 */
export function logoSvg(storeId) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">${artOf(storeId).logo({uid: `logo-${storeId}`})}</svg>`;
}

const urls = new Map();
/**
 * Query (memoised; the cache only grows by distinct inputs). An SVG markup string as a data: URL for <img src>.
 * Images keep each drawing's gradient ids private, unlike inline SVG.
 *
 * Examples:
 *     svgUrl("<svg …/>")  // "data:image/svg+xml;charset=utf-8,%3Csvg%20…"
 */
export function svgUrl(svg) {
  let url = urls.get(svg);
  if (!url) { url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; urls.set(svg, url); }
  return url;
}

const shots = new Map();
/**
 * Query (memoised by everything the drawing reads). Data URL of one product view (see productSvg).
 */
export function productUrl(storeId, product, choice, view) {
  const key = JSON.stringify([storeId, product.id, product.name, product.brand, product.attrs, product.art, choiceColour(product, choice), view]);
  let url = shots.get(key);
  if (!url) { url = svgUrl(productSvg(storeId, product, choice, view)); shots.set(key, url); }
  return url;
}
