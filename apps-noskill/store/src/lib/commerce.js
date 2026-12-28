// Pricing, promo codes, shipping estimates, tax and receipts. All numbers are DEMO numbers.
import { priceOf, compareOf } from './search.js';
import { round2, money, fmtDate, fmtDateTime } from './util.js';

export const COUNTRIES = [
  { code: 'US', name: 'United States', zone: 'home', tax: 0.07 },
  { code: 'CA', name: 'Canada', zone: 'near', tax: 0.05 },
  { code: 'GB', name: 'United Kingdom', zone: 'eu', tax: 0.2 },
  { code: 'DE', name: 'Germany', zone: 'eu', tax: 0.19 },
  { code: 'FR', name: 'France', zone: 'eu', tax: 0.2 },
  { code: 'NO', name: 'Norway', zone: 'eu', tax: 0.25 },
  { code: 'AU', name: 'Australia', zone: 'far', tax: 0.1 },
  { code: 'NZ', name: 'New Zealand', zone: 'far', tax: 0.15 },
  { code: 'JP', name: 'Japan', zone: 'far', tax: 0.1 },
  { code: 'BR', name: 'Brazil', zone: 'far', tax: 0 },
];
const ZONE = {
  home: { base: 5.5, perKg: 0.9, days: [3, 6], exDays: [1, 2] },
  near: { base: 9, perKg: 1.6, days: [5, 9], exDays: [2, 4] },
  eu: { base: 13, perKg: 2.4, days: [6, 11], exDays: [2, 5] },
  far: { base: 19, perKg: 3.4, days: [9, 16], exDays: [3, 6] },
};

export const METHODS = [
  { id: 'standard', label: 'Standard' },
  { id: 'express', label: 'Express' },
  { id: 'pickup', label: 'Pickup at the Penguin Depot (demo)' },
];

export function addBusinessDays(from, n) {
  const d = new Date(from);
  let left = n;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return d;
}

export function shippingOptions(store, country, weightKg, subtotalAfterDiscount, freeShipPromo, now = new Date()) {
  const c = COUNTRIES.find((x) => x.code === country) || COUNTRIES[0];
  const z = ZONE[c.zone];
  const kg = Math.max(0.2, weightKg);
  const std = z.base + z.perKg * kg;
  const freeStd = freeShipPromo || (c.zone !== 'far' && subtotalAfterDiscount >= (store.freeShipOver || Infinity));
  const opts = [
    {
      id: 'standard',
      label: 'Standard',
      price: freeStd ? 0 : round2(std),
      free: freeStd,
      from: addBusinessDays(now, z.days[0]),
      to: addBusinessDays(now, z.days[1]),
    },
    {
      id: 'express',
      label: 'Express',
      price: round2(std * 2.1 + 4),
      free: false,
      from: addBusinessDays(now, z.exDays[0]),
      to: addBusinessDays(now, z.exDays[1]),
    },
  ];
  if (c.zone === 'home')
    opts.push({ id: 'pickup', label: 'Pickup at the Penguin Depot (imaginary)', price: 0, free: true, from: addBusinessDays(now, 1), to: addBusinessDays(now, 2) });
  return opts;
}

export function applyPromo(store, code, subtotal) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return { ok: false, error: 'Enter a code first.' };
  const p = (store.promos || []).find((x) => x.code.toUpperCase() === c);
  if (!p) return { ok: false, error: `"${c}" isn't a code for this demo store. Try one of the suggestions.` };
  if (p.minSubtotal && subtotal < p.minSubtotal)
    return { ok: false, error: `${p.code} needs a subtotal of at least ${money(p.minSubtotal)} (yours is ${money(subtotal)}).` };
  return { ok: true, promo: p };
}

export function emptyCart() {
  return { items: [], promo: null, ship: { country: 'US', zip: '', method: 'standard' } };
}

/** Resolve cart lines against the catalogue, dropping lines whose product no longer exists. */
export function resolveLines(store, cart) {
  const lines = [];
  for (const it of cart.items) {
    const p = store.products.find((x) => x.id === it.pid);
    if (!p) continue;
    const key = it.colour + '|' + (it.size || '');
    const avail = p.stock && key in p.stock ? Number(p.stock[key]) || 0 : 0;
    const unit = priceOf(p, it.size);
    lines.push({
      ...it,
      product: p,
      key,
      avail,
      unit,
      was: compareOf(p, it.size),
      total: round2(unit * it.qty),
      colourHex: (p.colours.find((c) => c.name === it.colour) || p.colours[0] || {}).hex,
      problem: avail <= 0 ? 'out' : it.qty > avail ? 'short' : null,
    });
  }
  return lines;
}

export function cartTotals(store, cart, now = new Date()) {
  const lines = resolveLines(store, cart);
  const subtotal = round2(lines.reduce((a, l) => a + l.total, 0));
  const count = lines.reduce((a, l) => a + l.qty, 0);
  const weight = lines.reduce((a, l) => a + (l.product.weightKg || 0.5) * l.qty, 0);
  let discount = 0;
  let freeShipPromo = false;
  let promo = null;
  if (cart.promo) {
    const r = applyPromo(store, cart.promo, subtotal);
    if (r.ok) {
      promo = r.promo;
      if (promo.type === 'percent') discount = round2((subtotal * promo.value) / 100);
      else if (promo.type === 'amount') discount = Math.min(subtotal, round2(promo.value));
      else if (promo.type === 'freeship') freeShipPromo = true;
    }
  }
  const afterDiscount = round2(subtotal - discount);
  const options = shippingOptions(store, cart.ship.country, weight, afterDiscount, freeShipPromo, now);
  const method = options.find((o) => o.id === cart.ship.method) || options[0];
  const shipping = lines.length ? method.price : 0;
  const c = COUNTRIES.find((x) => x.code === cart.ship.country) || COUNTRIES[0];
  const tax = round2(afterDiscount * c.tax);
  const total = round2(afterDiscount + shipping + tax);
  const toFree = c.zone !== 'far' && store.freeShipOver ? Math.max(0, round2(store.freeShipOver - afterDiscount)) : null;
  return { lines, subtotal, count, weight, discount, promo, freeShipPromo, afterDiscount, options, method, shipping, tax, taxRate: c.tax, country: c, total, toFree };
}

// ---------- receipts ----------
export function receiptText(o) {
  const L = [];
  const rule = '-'.repeat(60);
  L.push('PENGUIN STORE  -  DEMO RECEIPT');
  L.push('*** THIS IS A DEMO. NO PAYMENT WAS TAKEN. NOTHING WILL BE SHIPPED. ***');
  L.push(rule);
  L.push(`Store:        ${o.storeName} (fictional)`);
  L.push(`Order number: ${o.id}`);
  L.push(`Placed:       ${fmtDateTime(o.createdAt)}`);
  L.push(`Customer:     ${o.contact.name} <${o.contact.email}>`);
  L.push(`Ship to:      ${o.address.line1}, ${o.address.city} ${o.address.zip}, ${o.address.countryName}`);
  L.push(`Delivery:     ${o.method.label}, estimated ${fmtDate(o.method.from)} to ${fmtDate(o.method.to)}`);
  L.push(rule);
  for (const it of o.items) {
    const v = [it.colour, it.size].filter(Boolean).join(' / ');
    L.push(`${String(it.qty).padStart(2)} x ${it.name}${v ? ' (' + v + ')' : ''}`);
    L.push(`${' '.repeat(8)}${money(it.unit)} each${' '.repeat(Math.max(1, 38 - money(it.unit).length))}${money(it.unit * it.qty).padStart(10)}`);
  }
  L.push(rule);
  const row = (a, b) => L.push(a.padEnd(46) + b.padStart(14));
  row('Subtotal', money(o.totals.subtotal));
  if (o.totals.discount) row(`Discount (${o.promo})`, '-' + money(o.totals.discount));
  else if (o.promo) row(`Promo ${o.promo}`, 'free shipping');
  row(`Shipping (${o.method.label})`, o.totals.shipping ? money(o.totals.shipping) : 'FREE');
  row(`Estimated tax (demo ${(o.totals.taxRate * 100).toFixed(0)}%)`, money(o.totals.tax));
  row('TOTAL (imaginary)', money(o.totals.total));
  L.push(rule);
  L.push('Payment: none. This demo never collects card numbers, bank details or passwords.');
  L.push('All brands, products and reviews are fictional sample content.');
  return L.join('\n') + '\n';
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function receiptHTML(o) {
  const rows = o.items
    .map((it) => {
      const v = [it.colour, it.size].filter(Boolean).join(' / ');
      return `<tr><td>${it.qty} &times; ${esc(it.name)}${v ? `<br><small>${esc(v)}</small>` : ''}</td><td class="r">${money(it.unit * it.qty)}</td></tr>`;
    })
    .join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Demo receipt ${esc(o.id)}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:560px;margin:2rem auto;padding:0 1rem;color:#14222e}
.demo{background:#fff3cd;border:2px dashed #c98a00;padding:.6rem 1rem;border-radius:8px;font-weight:600}
table{width:100%;border-collapse:collapse}td{padding:.4rem 0;border-bottom:1px solid #ddd}.r{text-align:right}h1{margin-bottom:0}</style>
<h1>Penguin Store: receipt</h1><p>${esc(o.storeName)} (fictional) &middot; Order <b>${esc(o.id)}</b> &middot; ${esc(fmtDateTime(o.createdAt))}</p>
<p class="demo">DEMO ONLY: no payment was taken and nothing will be shipped.</p>
<p>${esc(o.contact.name)} &lt;${esc(o.contact.email)}&gt;<br>${esc(o.address.line1)}, ${esc(o.address.city)} ${esc(o.address.zip)}, ${esc(o.address.countryName)}<br>
${esc(o.method.label)}: est. ${esc(fmtDate(o.method.from))} to ${esc(fmtDate(o.method.to))}</p>
<table>${rows}
<tr><td>Subtotal</td><td class="r">${money(o.totals.subtotal)}</td></tr>
${o.totals.discount ? `<tr><td>Discount (${esc(o.promo)})</td><td class="r">-${money(o.totals.discount)}</td></tr>` : ''}
<tr><td>Shipping</td><td class="r">${o.totals.shipping ? money(o.totals.shipping) : 'FREE'}</td></tr>
<tr><td>Estimated tax (demo)</td><td class="r">${money(o.totals.tax)}</td></tr>
<tr><td><b>Total (imaginary)</b></td><td class="r"><b>${money(o.totals.total)}</b></td></tr></table>
<p><small>This demo never collects card numbers, bank details or passwords. All brands, products and reviews are fictional.</small></p></html>`;
}
