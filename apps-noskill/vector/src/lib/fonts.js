// Browser-side font handling: @font-face injection, export CSS, opentype parsing.
import opentype from 'opentype.js';
import { FONT_FILES } from './fontfiles.js';
import { pickFace, FONT_LIST } from './fontlist.js';

const key = (f, w, i) => `${f}|${w}|${i ? 1 : 0}`;
const URLS = new Map(FONT_FILES.map(([f, w, i, url]) => [key(f, w, i), url]));
const parsed = new Map();
let installed = false;

export function installFonts() {
  if (installed || typeof document === 'undefined') return Promise.resolve();
  installed = true;
  const css = FONT_FILES.map(
    ([f, w, i, url]) => `@font-face{font-family:'${f}';font-weight:${w};font-style:${i ? 'italic' : 'normal'};font-display:block;src:url(${url}) format('woff');}`
  ).join('\n');
  const st = document.createElement('style');
  st.id = 'pv-fonts';
  st.textContent = css;
  document.head.appendChild(st);
  const loads = FONT_FILES.map(([f, w, i]) => document.fonts.load(`${i ? 'italic ' : ''}${w} 16px "${f}"`).catch(() => {}));
  return Promise.all(loads).then(() => {});
}

export function fontCssFor(used) {
  const seen = new Set();
  const out = [];
  for (const u of used) {
    const f = pickFace(u.family, u.weight, u.italic);
    const k = key(f.family, f.weight, f.italic);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(`@font-face{font-family:'${f.family}';font-weight:${f.weight};font-style:${f.italic ? 'italic' : 'normal'};src:url(${URLS.get(k)}) format('woff');}`);
  }
  return out.join('\n');
}

function dataUrlToBuffer(url) {
  const b64 = url.slice(url.indexOf(',') + 1);
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}
export function getFont(family, weight = 400, italic = false) {
  const f = pickFace(family, weight, italic);
  const k = key(f.family, f.weight, f.italic);
  if (parsed.has(k)) return parsed.get(k);
  let font = null;
  try {
    font = opentype.parse(dataUrlToBuffer(URLS.get(k)));
  } catch (e) {
    console.warn('font parse failed', k, e);
  }
  parsed.set(k, font);
  return font;
}
export { FONT_LIST };
