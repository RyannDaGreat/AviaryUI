// Text measuring and outlining (opentype.js based).
import { getFont } from './fonts.js';
import { subsFromD, transformSubs, mRotate, mTranslate, mMul, subLengths, pointAtLength } from './geom.js';
import { setTextMeasurer } from './model.js';
import { rad } from './util.js';

function advance(font, text, size, ls) {
  let w = 0;
  const glyphs = font.stringToGlyphs(text);
  for (let i = 0; i < glyphs.length; i++) {
    w += (glyphs[i].advanceWidth || 0) * (size / font.unitsPerEm);
    if (i < glyphs.length - 1) w += font.getKerningValue(glyphs[i], glyphs[i + 1]) * (size / font.unitsPerEm);
    w += ls;
  }
  return w - (glyphs.length ? ls : 0);
}

export function measure(n) {
  const font = getFont(n.font, n.weight, n.italic);
  const lines = String(n.text).split('\n');
  const lh = n.size * (n.lh || 1.2);
  let widths;
  if (font) widths = lines.map((l) => advance(font, l, n.size, n.ls || 0));
  else widths = lines.map((l) => l.length * n.size * 0.55);
  const ascent = font ? (font.ascender / font.unitsPerEm) * n.size : n.size * 0.9;
  const descent = font ? (-font.descender / font.unitsPerEm) * n.size : n.size * 0.25;
  const w = Math.max(...widths, 1);
  // block spans from first-line ascent top to last-line descent bottom
  const h = ascent + descent + (lines.length - 1) * lh;
  return { w, h, ascent, descent, lines: widths };
}
setTextMeasurer(measure);

function glyphSubs(font, ch, size) {
  const g = font.charToGlyph(ch);
  const p = g.getPath(0, 0, size);
  const d = p.toPathData(3);
  return d ? subsFromD(d) : [];
}

// Outline of a text node in world coordinates -> subs
export function textToSubs(n) {
  const font = getFont(n.font, n.weight, n.italic);
  if (!font) return [];
  const ls = n.ls || 0;
  const out = [];
  if (n.tpath && n.tpath.length) {
    const sub = n.tpath[0];
    const lens = subLengths(sub);
    const total = lens.reduce((a, b) => a + b, 0);
    const text = String(n.text).replace(/\n/g, ' ');
    const w = advance(font, text, n.size, ls);
    let start = (n.offset || 0) * total;
    if (n.align === 'center') start -= w / 2;
    else if (n.align === 'right') start -= w;
    const glyphs = font.stringToGlyphs(text);
    let cur = start;
    for (let i = 0; i < glyphs.length; i++) {
      const adv = (glyphs[i].advanceWidth || 0) * (n.size / font.unitsPerEm);
      const mid = cur + adv / 2;
      if (mid >= 0 && mid <= total) {
        const pt = pointAtLength(sub, mid, lens);
        const gs = glyphSubs(font, text[i] ?? '', n.size);
        const m = mMul(mTranslate(pt.x, pt.y), mMul(mRotate((pt.angle * 180) / Math.PI), mTranslate(-adv / 2, 0)));
        out.push(...transformSubs(gs, m));
      }
      cur += adv + ls;
      if (i < glyphs.length - 1) cur += font.getKerningValue(glyphs[i], glyphs[i + 1]) * (n.size / font.unitsPerEm);
    }
    return out;
  }
  const lines = String(n.text).split('\n');
  const lh = n.size * (n.lh || 1.2);
  lines.forEach((line, li) => {
    const w = advance(font, line, n.size, ls);
    let x = n.x;
    if (n.align === 'center') x -= w / 2;
    else if (n.align === 'right') x -= w;
    const y = n.y + li * lh;
    // place glyph by glyph to honour letter spacing & kerning
    const glyphs = font.stringToGlyphs(line);
    let cx = x;
    for (let i = 0; i < glyphs.length; i++) {
      const p = glyphs[i].getPath(cx, y, n.size);
      const d = p.toPathData(3);
      if (d) out.push(...subsFromD(d));
      cx += (glyphs[i].advanceWidth || 0) * (n.size / font.unitsPerEm) + ls;
      if (i < glyphs.length - 1) cx += font.getKerningValue(glyphs[i], glyphs[i + 1]) * (n.size / font.unitsPerEm);
    }
  });
  if (n.rot) return transformSubs(out, mRotate(n.rot, n.x, n.y));
  return out;
}
export { rad };
