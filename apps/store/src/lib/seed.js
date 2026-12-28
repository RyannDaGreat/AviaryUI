/**
 * Dev and audit aid: ?seed=1 in the URL fills an empty browser with a sample cart, wishlist and one past order in every
 * demo store, so every view has content to look at. Does nothing when the shopper already has orders.
 */
import {app, setting, storeIds, lineId} from "./state.svelte.js";
import {firstAvailableChoice, totalStock} from "./model.js";
import {placeOrder} from "./orders.js";

const SAMPLE_CONTACT = {name: "Robin Penguin", email: "robin@example.com", address: "12 Iceberg Lane", city: "Glacier Bay", postcode: "99826", note: "Leave by the igloo door"};  // example.com: reserved, never a real inbox
const CART_LINES = 2;  // products put in each sample cart
const WISHES = 3;  // products saved in each sample wishlist
const DAY_MS = 86400000;
const ORDER_AGES = [26, 9, 1];  // days ago each sample order was placed: one delivered, one shipped, one just placed

/**
 * Command. Fill carts, wishlists and the order history with samples (once: skipped when orders exist).
 */
export function seedDemo() {
  if (app.orders.length) return;
  const start = app.storeId;
  for (const [n, id] of storeIds().entries()) {
    const buyable = app.stores[id].products.filter(p => totalStock(p) > 0);
    setting(() => {
      app.storeId = id;
      app.carts[id] = buyable.slice(0, CART_LINES).map(p => { const choice = firstAvailableChoice(p); return {id: lineId(p.id, choice), productId: p.id, choice, qty: 1}; });
    });
    placeOrder(SAMPLE_CONTACT);
    setting(() => { app.orders[0].placed = new Date(Date.now() - ORDER_AGES[n % ORDER_AGES.length] * DAY_MS).toISOString(); });
    setting(() => {
      app.carts[id] = buyable.slice(CART_LINES, 2 * CART_LINES).map(p => { const choice = firstAvailableChoice(p); return {id: lineId(p.id, choice), productId: p.id, choice, qty: 1}; });
      app.wishlists[id] = buyable.slice(0, WISHES).map(p => p.id);
    });
  }
  setting(() => { app.storeId = start; });
}
