/**
 * Orders: placing a demo order from the cart (a snapshot of lines, totals, address and delivery), the order's status
 * over time, and the order history file format.
 */
import {app, setting, notify, clone} from "./state.svelte.js";
import {resolveLines, applyPromo, shippingQuote, totals, ZONES, METHODS, addBusinessDays, cartWeight} from "./pricing.js";
import {variantKey} from "./model.js";

/** Format tag of an exported order history file. */
export const ORDERS_FORMAT = "penguin-store-orders/1";
const PACK_DAYS = 1;  // business days from placing to packed in the demo timeline

/**
 * Pure function. A short order number from a time and a seed: "PS-" + 6 base-36 characters.
 *
 * Examples:
 *     orderNumber(1766300000000, 0.5)  // "PS-OHKAF4"
 */
export function orderNumber(time, seed) {
  return `PS-${(Math.floor(time / 1000) * 7 + Math.floor(seed * 1e6)).toString(36).toUpperCase().slice(-6).padStart(6, "0")}`;
}

/**
 * Pure function. Everything a checkout shows and an order stores, for a store's cart and the shopper's choices.
 *
 * Args:
 *     store (Store): Catalogue
 *     cart (Array): Cart lines of that store
 *     code (string|null): Applied promo code
 *     zoneId (string): ZONES id
 *     methodId (string): METHODS id
 *
 * Returns:
 *     {lines, promo, zone, method, quote, sums}: lines from resolveLines, promo from applyPromo, sums from totals
 */
export function quoteCart(store, cart, code, zoneId, methodId) {
  const lines = resolveLines(store, cart);
  const subtotal = lines.reduce((sum, l) => sum + l.total, 0);
  const promo = applyPromo(store.promos, code, subtotal);
  const zone = ZONES.find(z => z.id === zoneId) ?? ZONES[0];
  const chosen = METHODS.find(m => m.id === methodId) ?? METHODS[0];
  const method = shippingQuote(zone, chosen, 0, 0, 0, false).available ? chosen : METHODS[0];  // overnight is not offered everywhere
  const quote = shippingQuote(zone, method, cartWeight(lines), subtotal - promo.discount, store.freeShippingOver, promo.freeShipping);
  return {lines, promo, zone, method, quote, sums: totals(lines, promo, quote, zone)};
}

/**
 * Pure function. The stage of an order at a moment, from its placed date and delivery window (a demo timeline).
 *
 * Returns:
 *     {step: 0..3, label}: 0 placed, 1 packed, 2 shipped, 3 delivered
 *
 * Examples:
 *     orderStage({placed: "2026-12-01T10:00:00Z", days: [4, 7]}, new Date("2026-12-21"))  // {step: 3, label: "Delivered"}
 */
export function orderStage(order, now) {
  const placed = new Date(order.placed);
  const dates = [placed, addBusinessDays(placed, PACK_DAYS), addBusinessDays(placed, PACK_DAYS + 1), addBusinessDays(placed, order.days[1])];
  const step = dates.filter(date => date <= now).length - 1;
  return {step, label: ["Placed", "Packed", "Shipped", "Delivered"][step], dates};
}

/**
 * Command. Place a demo order from the current store's cart: snapshot it into the history, take the units out of
 * stock, empty the cart and its promo. Returns the order. Nothing is charged; no payment details exist.
 *
 * Args:
 *     contact ({name, email, address, city, postcode, note}): What the shopper typed (all fictional is fine)
 */
export function placeOrder(contact) {
  const store = app.stores[app.storeId], cart = app.carts[app.storeId] ?? [];
  const {lines, promo, zone, method, quote, sums} = quoteCart(store, cart, app.promos[app.storeId] ?? null, app.prefs.zone, app.prefs.method);
  const live = lines.filter(l => l.product && l.stock >= l.line.qty);
  if (!live.length || live.length !== lines.length) throw new Error("Some items are no longer available in that quantity; check the cart.");
  const now = new Date();
  const order = {
    id: orderNumber(now.getTime(), Math.random()), storeId: store.id, storeName: store.name, placed: now.toISOString(),
    lines: live.map(l => ({productId: l.product.id, name: l.product.name, brand: l.product.brand, choice: clone(l.line.choice), label: l.label, unit: l.unit, qty: l.line.qty, total: l.total,
      art: clone(l.product.art), attrs: clone(l.product.attrs), options: clone(l.product.options)})),
    promo: promo.promo && !promo.error ? {code: promo.promo.code, description: promo.promo.description} : null,
    zone: {id: zone.id, label: zone.label}, method: {id: method.id, label: method.label}, days: quote.days, sums: clone(sums),
    contact: {...contact},
  };
  setting(() => {
    for (const l of live) {
      const product = store.products.find(p => p.id === l.product.id);
      product.stock[variantKey(product, l.line.choice)] -= l.line.qty;
    }
    app.edited[store.id] = true;
    app.orders.unshift(order);
    app.carts[store.id] = [];
    app.promos[store.id] = null;
  });
  return order;
}

/** Command. Delete an order from the history. */
export function deleteOrder(id) {
  setting(() => { app.orders = app.orders.filter(order => order.id !== id); });
  notify(`Deleted order ${id}`);
}

/**
 * Pure function. The order history as a file (JSON text).
 *
 * Examples:
 *     ordersFile([])  // '{\n  "format": "penguin-store-orders/1",\n  "orders": []\n}'
 */
export function ordersFile(orders) {
  return JSON.stringify({format: ORDERS_FORMAT, orders}, null, 2);
}

/**
 * Pure function. Orders from an order history file's text; throws a clear Error for anything else.
 *
 * Examples:
 *     parseOrdersFile('{"format": "penguin-store-orders/1", "orders": []}')  // []
 */
export function parseOrdersFile(text) {
  const data = JSON.parse(text);
  if (data.format !== ORDERS_FORMAT || !Array.isArray(data.orders)) throw new Error(`Not a Penguin Store order history (expected format "${ORDERS_FORMAT}")`);
  for (const order of data.orders) for (const key of ["id", "storeId", "storeName", "placed", "lines", "sums", "days", "zone", "method", "contact"]) if (order[key] === undefined) throw new Error(`Order ${order.id ?? "?"}: missing "${key}"`);
  return data.orders;
}
