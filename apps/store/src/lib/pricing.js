/**
 * Pure money maths for the cart and checkout: resolving cart lines, promo codes, shipping quotes, tax and totals.
 * All prices are USD numbers; rounding to cents happens in `cents`.
 */
import {unitPrice, stockOf, choiceLabel} from "./model.js";

/** Shipping destinations (fictional rates). tax: sales tax / VAT estimate on goods; perKg: weight surcharge per kg. */
export const ZONES = [
  {id: "us", label: "United States", tax: 0.0725, base: 0, perKg: 0, daysExtra: 0, overnight: true},
  {id: "ca", label: "Canada", tax: 0.13, base: 6, perKg: 2.5, daysExtra: 2, overnight: false},
  {id: "eu", label: "Europe", tax: 0.2, base: 14, perKg: 4, daysExtra: 4, overnight: false},
  {id: "uk", label: "United Kingdom", tax: 0.2, base: 12, perKg: 3.5, daysExtra: 3, overnight: false},
  {id: "apac", label: "Asia Pacific", tax: 0.1, base: 18, perKg: 5, daysExtra: 5, overnight: false},
  {id: "row", label: "Rest of world", tax: 0, base: 24, perKg: 6, daysExtra: 7, overnight: false},
];

/** Delivery speeds. price: flat part; days: business days in transit before the zone's extra days. */
export const METHODS = [
  {id: "standard", label: "Standard", price: 6.5, perKg: 0.8, days: [4, 7], freeEligible: true},
  {id: "express", label: "Express", price: 16, perKg: 1.6, days: [2, 3], freeEligible: false},
  {id: "overnight", label: "Overnight", price: 34, perKg: 2.4, days: [1, 1], freeEligible: false},
];

/**
 * Pure function. Round a USD amount to whole cents.
 *
 * Examples:
 *     cents(10.005)  // 10.01
 *     cents(3.333)  // 3.33
 */
export function cents(amount) {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

/**
 * Pure function. Format USD for display.
 *
 * Examples:
 *     money(1234.5)  // "$1,234.50"
 *     money(-5)  // "-$5.00"
 */
export function money(amount) {
  return new Intl.NumberFormat("en-US", {style: "currency", currency: "USD"}).format(amount);
}

/**
 * Pure function. Resolve cart lines against the catalogue: product, unit price, line total, stock and a label.
 * Lines whose product no longer exists come back with `product: null` (the cart shows them as unavailable).
 *
 * Args:
 *     store (Store): The catalogue
 *     cart (Array<{id: string, productId: string, choice: Object, qty: number}>): Cart lines
 *
 * Returns:
 *     Array<{line, product, unit, total, stock, label}>
 *
 * Examples:
 *     resolveLines({products: [{id: "a", price: 5, options: [], stock: {"": 9}}]}, [{id: "1", productId: "a", choice: {}, qty: 2}])
 *     // [{line: {…}, product: {…}, unit: 5, total: 10, stock: 9, label: ""}]
 */
export function resolveLines(store, cart) {
  return cart.map(line => {
    const product = store.products.find(p => p.id === line.productId) ?? null;
    if (!product) return {line, product, unit: 0, total: 0, stock: 0, label: ""};
    const unit = unitPrice(product, line.choice);
    return {line, product, unit, total: cents(unit * line.qty), stock: stockOf(product, line.choice), label: choiceLabel(product, line.choice)};
  });
}

/**
 * Pure function. Look up a promo code (case-insensitive) and say what it does for this subtotal.
 *
 * Returns:
 *     {promo, discount, freeShipping, error}: error is a sentence when the code does not apply, else null
 *
 * Examples:
 *     applyPromo([{code: "SAVE10", type: "percent", value: 10, minSubtotal: 0}], "save10", 80)
 *     // {promo: {…}, discount: 8, freeShipping: false, error: null}
 *     applyPromo([], "NOPE", 80)  // {promo: null, discount: 0, freeShipping: false, error: 'No code "NOPE" in this shop'}
 */
export function applyPromo(promos, code, subtotal) {
  const none = {promo: null, discount: 0, freeShipping: false, error: null};
  if (!code) return none;
  const promo = promos.find(p => p.code.toUpperCase() === code.trim().toUpperCase());
  if (!promo) return {...none, error: `No code "${code.trim().toUpperCase()}" in this shop`};
  if (subtotal < promo.minSubtotal) return {...none, promo, error: `${promo.code} needs a subtotal of ${money(promo.minSubtotal)}`};
  if (promo.type === "shipping") return {...none, promo, freeShipping: true};
  const discount = promo.type === "percent" ? cents(subtotal * promo.value / 100) : Math.min(promo.value, subtotal);
  return {...none, promo, discount};
}

/**
 * Pure function. Price and transit days of one delivery method to one zone.
 *
 * Args:
 *     zone (Object): One of ZONES
 *     method (Object): One of METHODS
 *     weight (number): Total kg
 *     goods (number): Subtotal after discount, USD
 *     freeOver (number): The store's free-standard-shipping threshold
 *     freePromo (boolean): A free-shipping promo applies
 *
 * Returns:
 *     {price: number, days: [number, number], available: boolean, free: boolean}
 *
 * Examples:
 *     shippingQuote(ZONES[0], METHODS[0], 2, 50, 100, false)  // {price: 8.1, days: [4, 7], available: true, free: false}
 *     shippingQuote(ZONES[0], METHODS[0], 2, 150, 100, false)  // {price: 0, days: [4, 7], available: true, free: true}
 */
export function shippingQuote(zone, method, weight, goods, freeOver, freePromo) {
  const available = method.id !== "overnight" || zone.overnight;
  const free = method.freeEligible && zone.id === "us" && (goods >= freeOver || freePromo);
  const price = free ? 0 : cents(method.price + zone.base + (method.perKg + zone.perKg) * weight);
  return {price, days: [method.days[0] + zone.daysExtra, method.days[1] + zone.daysExtra], available, free};
}

/**
 * Pure function. The date a number of business days (Mon–Fri) after a start date.
 *
 * Examples:
 *     addBusinessDays(new Date("2026-12-18"), 1).toISOString().slice(0, 10)  // "2026-12-21" (Fri -> Mon)
 */
export function addBusinessDays(start, days) {
  const date = new Date(start);
  for (let left = days; left > 0;) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0 && date.getDay() !== 6) left--;
  }
  return date;
}

/**
 * Pure function. A short delivery window label.
 *
 * Examples:
 *     deliveryLabel(new Date("2026-12-21"), [4, 7])  // "Fri 25 Dec – Wed 30 Dec"
 */
export function deliveryLabel(start, days) {
  const fmt = date => date.toLocaleDateString("en-GB", {weekday: "short", day: "numeric", month: "short"});
  const [a, b] = days.map(d => addBusinessDays(start, d));
  return days[0] === days[1] ? fmt(a) : `${fmt(a)} – ${fmt(b)}`;
}

/**
 * Pure function. Every number of an order summary.
 *
 * Args:
 *     lines (Array): From resolveLines (lines without a product are skipped)
 *     promoResult (Object): From applyPromo
 *     quote (Object): From shippingQuote
 *     zone (Object): One of ZONES (its tax rate)
 *
 * Returns:
 *     {items: number, subtotal, discount, shipping, tax, total, weight}
 *
 * Examples:
 *     totals([{product: {weight: 1}, line: {qty: 2}, total: 40}], {discount: 4}, {price: 5}, {tax: 0.1})
 *     // {items: 2, subtotal: 40, discount: 4, shipping: 5, tax: 3.6, total: 44.6, weight: 2}
 */
export function totals(lines, promoResult, quote, zone) {
  const live = lines.filter(l => l.product);
  const subtotal = cents(live.reduce((sum, l) => sum + l.total, 0));
  const discount = cents(promoResult.discount);
  const tax = cents((subtotal - discount) * zone.tax);
  return {
    items: live.reduce((sum, l) => sum + l.line.qty, 0), subtotal, discount, shipping: quote.price, tax,
    total: cents(subtotal - discount + quote.price + tax), weight: cents(live.reduce((sum, l) => sum + l.product.weight * l.line.qty, 0)),
  };
}

/**
 * Pure function. Cart weight in kg (for quotes before totals exist).
 *
 * Examples:
 *     cartWeight([{product: {weight: 1.5}, line: {qty: 2}}])  // 3
 */
export function cartWeight(lines) {
  return cents(lines.filter(l => l.product).reduce((sum, l) => sum + l.product.weight * l.line.qty, 0));
}
