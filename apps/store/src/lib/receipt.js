/**
 * The downloadable receipt: one self-contained HTML file (inline styles and images, no links out) that opens and prints
 * anywhere. It says plainly that the order is a demo and that no payment was taken.
 */
import {money, deliveryLabel} from "./pricing.js";
import {esc} from "../art/kit.js";

/**
 * Pure function. A standalone HTML receipt for an order.
 *
 * Args:
 *     order (Object): From placeOrder
 *     thumbs (string[]): One image URL (data: URL) per order line, same order
 *
 * Returns:
 *     string: "<!doctype html>…"
 *
 * Examples:
 *     receiptHtml({id: "PS-ABC123", storeName: "Cairn & Crest Outfitters", lines: [], …}, [])  // '<!doctype html><html lang="en">…PS-ABC123…'
 */
export function receiptHtml(order, thumbs) {
  const placed = new Date(order.placed);
  const date = placed.toLocaleString("en-GB", {dateStyle: "long", timeStyle: "short"});
  const rows = order.lines.map((line, i) => `<tr><td class="img"><img src="${thumbs[i]}" alt=""></td><td><b>${esc(line.name)}</b><br><span class="muted">${esc(line.brand)}${line.label ? ` · ${esc(line.label)}` : ""}</span></td>` +
    `<td class="num">${line.qty}</td><td class="num">${money(line.unit)}</td><td class="num">${money(line.total)}</td></tr>`).join("");
  const sum = (label, value, cls = "") => `<tr class="${cls}"><td colspan="4">${label}</td><td class="num">${value}</td></tr>`;
  const c = order.contact;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Receipt ${esc(order.id)} · ${esc(order.storeName)}</title>
<style>
  body { margin: 0; background: #eeeae3; color: #1d1a16; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  .page { max-width: 760px; margin: 32px auto; background: #fff; border: 1px solid #d8d2c6; }
  .demo { background: #1d1a16; color: #fbf8f2; padding: 10px 28px; font-size: 13px; letter-spacing: .04em; }
  header, section, footer { padding: 24px 28px; border-bottom: 1px solid #e6e0d5; }
  h1 { margin: 0 0 4px; font-size: 24px; font-weight: 600; } h2 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: .1em; color: #6b6359; font-weight: 600; }
  .muted { color: #6b6359; } .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
  table { width: 100%; border-collapse: collapse; } td { padding: 8px 6px; border-bottom: 1px solid #eee8de; vertical-align: middle; }
  td.img { width: 64px; padding-left: 0; } td.img img { width: 64px; height: 64px; display: block; border: 1px solid #e6e0d5; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  th { text-align: left; font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: #6b6359; font-weight: 600; padding: 6px; border-bottom: 1px solid #d8d2c6; }
  th.num { text-align: right; } .total td { font-weight: 700; font-size: 17px; border-bottom: 0; } .discount td { color: #2f7a4b; }
  footer { border-bottom: 0; font-size: 13px; color: #6b6359; }
  @media print { body { background: #fff; } .page { margin: 0; border: 0; } }
</style></head><body><div class="page">
<div class="demo">DEMO RECEIPT · Penguin Store is a demo: the products are fictional, nothing was sold, no payment was asked for or taken.</div>
<header><h1>${esc(order.storeName)}</h1><div class="muted">Order <b>${esc(order.id)}</b> · ${esc(date)}</div></header>
<section class="grid">
  <div><h2>Ship to</h2>${esc(c.name)}<br>${esc(c.address)}<br>${esc(c.city)}${c.postcode ? ` ${esc(c.postcode)}` : ""}<br>${esc(order.zone.label)}${c.email ? `<br><span class="muted">${esc(c.email)}</span>` : ""}</div>
  <div><h2>Delivery</h2>${esc(order.method.label)}<br><span class="muted">Estimated ${esc(deliveryLabel(placed, order.days))}</span>${c.note ? `<br><br><h2>Note</h2>${esc(c.note)}` : ""}</div>
</section>
<section><table><thead><tr><th></th><th>Item</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Total</th></tr></thead><tbody>${rows}
${sum("Subtotal", money(order.sums.subtotal))}
${order.sums.discount ? sum(`Promo ${esc(order.promo?.code ?? "")}`, `−${money(order.sums.discount)}`, "discount") : ""}
${sum(`Shipping (${esc(order.method.label)})`, order.sums.shipping ? money(order.sums.shipping) : "Free")}
${sum("Estimated tax", money(order.sums.tax))}
${sum("Total (not charged)", money(order.sums.total), "total")}
</tbody></table></section>
<footer>Thank you for trying Penguin Store. This receipt was made in your browser from a demo order; keep it as a souvenir. Items: ${order.sums.items} · Weight ${order.sums.weight} kg</footer>
</div></body></html>`;
}

/**
 * Pure function. The receipt file name for an order.
 *
 * Examples:
 *     receiptName({id: "PS-ABC123"})  // "receipt-PS-ABC123.html"
 */
export const receiptName = order => `receipt-${order.id}.html`;
