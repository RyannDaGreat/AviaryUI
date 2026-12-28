// Export: SVG / PNG / PDF per artboard, plus a tiny ZIP writer.
import { svgForArtboard, collectFonts, cullDoc, renderNode } from './render.js';
import { getBounds } from './model.js';
import { fontCssFor, installFonts } from './fonts.js';
import { buildPdf } from './pdf.js';
import { textToSubs } from './text.js';

export function safeName(s) {
  return String(s || 'artboard').replace(/[^a-z0-9._-]+/gi, '_').replace(/^_+|_+$/g, '') || 'artboard';
}

export function svgText(doc, ab, { background = true } = {}) {
  const fontCss = fontCssFor(collectFonts(cullDoc(doc, ab)));
  return svgForArtboard(doc, ab, { fontCss, background });
}
export function svgBlob(doc, ab, o) {
  return new Blob([svgText(doc, ab, o)], { type: 'image/svg+xml' });
}

export async function pngBlob(doc, ab, scale = 2, { background = true } = {}) {
  await installFonts();
  const svg = svgText(doc, ab, { background });
  const W = Math.round(ab.w * scale), H = Math.round(ab.h * scale);
  if (W > 16000 || H > 16000) throw new Error(`Image would be ${W}×${H}px, which is too large. Pick a smaller scale.`);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.width = W; img.height = H;
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = () => rej(new Error('The browser could not rasterize this artboard (SVG image failed to load).'));
      img.src = url;
    });
    // give embedded fonts a moment to decode
    if (img.decode) { try { await img.decode(); } catch (e) { /* ignore */ } }
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, W, H);
    // second pass: fonts in SVG images may only be ready after first paint
    await new Promise((r) => setTimeout(r, 60));
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(img, 0, 0, W, H);
    return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Canvas export failed'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function svgToCanvas(svg, W, H) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('rasterize failed')); img.src = url; });
    if (img.decode) { try { await img.decode(); } catch (e) { /* ignore */ } }
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, W, H);
    await new Promise((r) => setTimeout(r, 30));
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(img, 0, 0, W, H);
    return canvas;
  } finally { URL.revokeObjectURL(url); }
}
const latin1 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return s; };
async function deflate(u8) {
  if (typeof CompressionStream === 'undefined') return null;
  const cs = new CompressionStream('deflate');
  const w = cs.writable.getWriter();
  w.write(u8); w.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}

// PDF cannot express blur / drop-shadow, so objects using them are embedded as bitmaps (with alpha).
async function rasterizeEffects(doc, ab, fontCss) {
  const found = [];
  const visit = (n) => {
    if (n.visible === false) return;
    if ((n.blur || 0) > 0 || n.shadow) { found.push(n); return; }
    if (n.type === 'group') n.children.forEach(visit);
  };
  doc.layers.forEach((l) => l.visible !== false && l.children.forEach(visit));
  const rasters = {};
  for (const n of found) {
    const b = getBounds(n);
    const m = (n.blur || 0) * 3 + (n.shadow ? Math.abs(n.shadow.dx || 0) + Math.abs(n.shadow.dy || 0) + (n.shadow.b || 0) * 2 : 0) + 6;
    let x0 = Math.max(b.x - m, ab.x - 2), y0 = Math.max(b.y - m, ab.y - 2);
    let x1 = Math.min(b.x + b.w + m, ab.x + ab.w + 2), y1 = Math.min(b.y + b.h + m, ab.y + ab.h + 2);
    if (x1 - x0 < 1 || y1 - y0 < 1) continue;
    const w = x1 - x0, h = y1 - y0;
    const scale = Math.min(2, 2600 / Math.max(w, h));
    const W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale));
    const plain = { ...n, opacity: 1, blend: 'normal' };
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="${x0} ${y0} ${w} ${h}"><style>${fontCss}</style>${renderNode(plain, { exp: true })}</svg>`;
    try {
      const canvas = await svgToCanvas(svg, W, H);
      const px = canvas.getContext('2d').getImageData(0, 0, W, H).data;
      const rgb = new Uint8Array(W * H * 3), alpha = new Uint8Array(W * H);
      for (let i = 0, j = 0, k = 0; i < px.length; i += 4, j += 3, k++) { rgb[j] = px[i]; rgb[j + 1] = px[i + 1]; rgb[j + 2] = px[i + 2]; alpha[k] = px[i + 3]; }
      const zr = await deflate(rgb), za = await deflate(alpha);
      rasters[n.id] = { x: x0, y: y0, w, h, pw: W, ph: H, z: !!(zr && za), rgb: latin1(zr || rgb), alpha: latin1(za || alpha) };
    } catch (e) { console.warn('effect raster failed for', n.name, e); }
  }
  return rasters;
}

export async function pdfBlob(doc, ab, { background = true } = {}) {
  const culled = cullDoc(doc, ab);
  const fontCss = fontCssFor(collectFonts(culled));
  let rasters = {};
  try { rasters = await rasterizeEffects(culled, ab, fontCss); } catch (e) { console.warn('effects skipped in PDF', e); }
  const bytes = buildPdf(culled, ab, { textSubs: textToSubs, title: doc.name + ' – ' + ab.name, background, rasters });
  return new Blob([bytes], { type: 'application/pdf' });
}

export function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
}

/* ---------- store-only ZIP ---------- */
let crcTable = null;
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function makeZip(files) {
  // files: [{name, data:Uint8Array}]
  const enc = new TextEncoder();
  const chunks = [], central = [];
  let offset = 0;
  const u16 = (v) => new Uint8Array([v & 255, (v >> 8) & 255]);
  const u32 = (v) => new Uint8Array([v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]);
  const cat = (...a) => { const n = a.reduce((s, x) => s + x.length, 0); const o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const local = cat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(f.data.length), u32(f.data.length), u16(name.length), u16(0), name);
    chunks.push(local, f.data);
    central.push(cat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(f.data.length), u32(f.data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name));
    offset += local.length + f.data.length;
  }
  const cd = cat(...central);
  const end = cat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cd.length), u32(offset), u16(0));
  return new Blob([...chunks, cd, end], { type: 'application/zip' });
}

export async function exportArtboards(doc, abs, fmt, { scale = 2, background = true, zip = false } = {}) {
  const out = [];
  for (const ab of abs) {
    const base = safeName(doc.name) + (abs.length > 1 || doc.artboards.length > 1 ? '-' + safeName(ab.name) : '');
    if (fmt === 'svg') out.push({ name: base + '.svg', blob: svgBlob(doc, ab, { background }) });
    else if (fmt === 'png') out.push({ name: base + (scale !== 1 ? `@${scale}x` : '') + '.png', blob: await pngBlob(doc, ab, scale, { background }) });
    else if (fmt === 'pdf') out.push({ name: base + '.pdf', blob: await pdfBlob(doc, ab, { background }) });
  }
  if (zip && out.length > 1) {
    const files = [];
    for (const o of out) files.push({ name: o.name, data: new Uint8Array(await o.blob.arrayBuffer()) });
    downloadBlob(makeZip(files), safeName(doc.name) + `-${fmt}.zip`);
    return out.length;
  }
  for (const o of out) { downloadBlob(o.blob, o.name); await new Promise((r) => setTimeout(r, 250)); }
  return out.length;
}
