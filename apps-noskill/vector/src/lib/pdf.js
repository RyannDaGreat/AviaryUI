// Minimal vector PDF writer: one artboard -> one page. Pure (Node-safe).
// Text must be outlined by the caller through opts.textSubs(node) -> subs (world coords).
import { nodeSubs, segCount, segBez, subsBounds } from './geom.js';
import { hexToRgb } from './util.js';
import { strokeGeometry, paintFirstColor, cullDoc } from './render.js';

const f = (n) => {
  const s = (Math.round(n * 1000) / 1000).toString();
  return s === '-0' ? '0' : s;
};
const col = (hex) => hexToRgb(hex).map((v) => f(v / 255)).join(' ');

const BLEND = { multiply: 'Multiply', screen: 'Screen', overlay: 'Overlay', darken: 'Darken', lighten: 'Lighten', 'color-dodge': 'ColorDodge', 'color-burn': 'ColorBurn', 'hard-light': 'HardLight', 'soft-light': 'SoftLight', difference: 'Difference', exclusion: 'Exclusion', hue: 'Hue', saturation: 'Saturation', color: 'Color', luminosity: 'Luminosity' };

export function buildPdf(doc0, ab, opts = {}) {
  const doc = cullDoc(doc0, ab);
  const textSubs = opts.textSubs || (() => []);
  const objs = []; // index = objnum-1; each entry string or {dict, stream}
  const alloc = () => { objs.push(null); return objs.length; };
  const set = (id, body) => { objs[id - 1] = body; };

  const res = { gs: [], pat: [], xo: [] };
  const gsMap = new Map();
  const resId = alloc();
  const X = (x) => x - ab.x;
  const Y = (y) => ab.h - (y - ab.y);

  function gsFor(opacityFill, opacityStroke, blend, smaskId) {
    const key = [opacityFill, opacityStroke, blend, smaskId].join('|');
    if (gsMap.has(key)) return gsMap.get(key);
    const name = 'GS' + (res.gs.length + 1);
    let d = `<< /Type /ExtGState /ca ${f(opacityFill)} /CA ${f(opacityStroke)}`;
    if (blend && BLEND[blend]) d += ` /BM /${BLEND[blend]}`;
    if (smaskId) d += ` /SMask << /Type /Mask /S /Luminosity /G ${smaskId} 0 R >>`;
    d += ' >>';
    const id = alloc();
    set(id, d);
    res.gs.push([name, id]);
    gsMap.set(key, name);
    return name;
  }

  function fn(stops, alphaOnly) {
    // stitching function over stops (sorted)
    const st = [...stops].sort((a, b) => a.o - b.o);
    const comp = (s) => (alphaOnly ? f(s.a ?? 1) : col(s.c));
    if (st.length === 1) st.push({ ...st[0], o: 1 });
    if (st[0].o > 0) st.unshift({ ...st[0], o: 0 });
    if (st[st.length - 1].o < 1) st.push({ ...st[st.length - 1], o: 1 });
    const fns = [], bounds = [], enc = [];
    for (let i = 0; i < st.length - 1; i++) {
      const id = alloc();
      set(id, `<< /FunctionType 2 /Domain [0 1] /C0 [${comp(st[i])}] /C1 [${comp(st[i + 1])}] /N 1 >>`);
      fns.push(`${id} 0 R`);
      if (i > 0) bounds.push(f(st[i].o));
      enc.push('0 1');
    }
    if (fns.length === 1) return fns[0];
    const id = alloc();
    set(id, `<< /FunctionType 3 /Domain [0 1] /Functions [${fns.join(' ')}] /Bounds [${bounds.join(' ')}] /Encode [${enc.join(' ')}] >>`);
    return `${id} 0 R`;
  }

  function shadingPattern(paint, bb, alphaOnly) {
    const w = bb.w || 1e-3, h = bb.h || 1e-3;
    const mat = `[${f(w)} 0 0 ${f(-h)} ${f(X(bb.x))} ${f(Y(bb.y))}]`;
    const cs = alphaOnly ? '/DeviceGray' : '/DeviceRGB';
    const func = fn(paint.stops, alphaOnly);
    let sh;
    if (paint.t === 'linear') sh = `<< /ShadingType 2 /ColorSpace ${cs} /Coords [${f(paint.x1)} ${f(paint.y1)} ${f(paint.x2)} ${f(paint.y2)}] /Function ${func} /Extend [true true] >>`;
    else sh = `<< /ShadingType 3 /ColorSpace ${cs} /Coords [${f(paint.fx ?? paint.cx)} ${f(paint.fy ?? paint.cy)} 0 ${f(paint.cx)} ${f(paint.cy)} ${f(paint.r)}] /Function ${func} /Extend [true true] >>`;
    const id = alloc();
    set(id, `<< /Type /Pattern /PatternType 2 /Matrix ${mat} /Shading ${sh} >>`);
    const name = 'P' + (res.pat.length + 1);
    res.pat.push([name, id]);
    return name;
  }

  const hasAlpha = (p) => p && p.t !== 'solid' && p.stops.some((s) => (s.a ?? 1) < 1);

  function pathOps(subs) {
    let s = '';
    for (const sub of subs) {
      if (!sub.pts.length) continue;
      const p0 = sub.pts[0];
      s += `${f(X(p0.x))} ${f(Y(p0.y))} m\n`;
      const n = sub.pts.length;
      for (let i = 0; i < segCount(sub); i++) {
        const b = segBez(sub, i);
        if (b[2] === b[0] && b[3] === b[1] && b[4] === b[6] && b[5] === b[7]) s += `${f(X(b[6]))} ${f(Y(b[7]))} l\n`;
        else s += `${f(X(b[2]))} ${f(Y(b[3]))} ${f(X(b[4]))} ${f(Y(b[5]))} ${f(X(b[6]))} ${f(Y(b[7]))} c\n`;
      }
      if (sub.closed && n > 1) s += 'h\n';
    }
    return s;
  }

  // Paint soft mask for gradient alpha. Returns smask gs name part (id of form) or 0
  function alphaMask(paint, bb, subs) {
    const pat = shadingPattern(paint, bb, true);
    const b = subsBounds(subs);
    const pad = 2;
    const content = `/Pattern cs /${pat} scn ${f(X(b.x - pad))} ${f(Y(b.y + b.h + pad))} ${f(b.w + pad * 2)} ${f(b.h + pad * 2)} re f`;
    const id = alloc();
    set(id, { dict: `<< /Type /XObject /Subtype /Form /BBox [0 0 ${f(ab.w)} ${f(ab.h)}] /Group << /S /Transparency /CS /DeviceGray >> /Resources ${resId} 0 R`, stream: content });
    return id;
  }

  function emitFillStroke(n, subs, out, o) {
    const fill = n.fill, stroke = n.stroke;
    const hasFill = !!fill && subs.length > 0;
    const hasStroke = !!(stroke && stroke.paint && stroke.w > 0);
    const op = n.opacity ?? 1;
    const bb = subsBounds(subs.length ? subs : []);
    out.push('q');
    let fillAlpha = hasFill && fill.t === 'solid' ? (fill.a ?? 1) : 1;
    let strokeAlpha = hasStroke && stroke.paint.t === 'solid' ? (stroke.paint.a ?? 1) : 1;
    let smask = 0;
    if (hasFill && hasAlpha(fill)) smask = alphaMask(fill, bb, subs);
    const useOp = o.skipOpacity ? 1 : op;
    const gs = gsFor(fillAlpha * useOp, strokeAlpha * useOp, o.skipBlend ? null : n.blend, smask);
    out.push(`/${gs} gs`);
    if (hasFill) {
      if (fill.t === 'solid') out.push(`${col(fill.c)} rg`);
      else out.push(`/Pattern cs /${shadingPattern(fill, bb, false)} scn`);
    }
    if (hasStroke) {
      const sp = stroke.paint;
      if (sp.t === 'solid') out.push(`${col(sp.c)} RG`);
      else out.push(`/Pattern CS /${shadingPattern(sp, bb, false)} SCN`);
      out.push(`${f(stroke.w)} w ${({ butt: 0, round: 1, square: 2 })[stroke.cap || 'butt']} J ${({ miter: 0, round: 1, bevel: 2 })[stroke.join || 'miter']} j ${f(stroke.miter || 4)} M`);
      if (stroke.dash && stroke.dash.length && stroke.dash.some((d) => d > 0)) out.push(`[${stroke.dash.map(f).join(' ')}] ${f(stroke.dashOffset || 0)} d`);
    }
    if (hasFill || hasStroke) {
      out.push(pathOps(subs).trimEnd());
      const eo = n.rule === 'evenodd' ? '*' : '';
      out.push(hasFill && hasStroke ? `B${eo}` : hasFill ? `f${eo}` : 'S');
    }
    out.push('Q');
  }

  function leaf(n, out, o) {
    let subs;
    if (n.type === 'text') {
      subs = textSubs(n);
      const t = { ...n, rule: 'nonzero' };
      emitFillStroke(t, subs, out, o);
      return;
    }
    subs = nodeSubs(n);
    if (!subs) return;
    const hasArrows = n.stroke && ((n.stroke.start && n.stroke.start !== 'none') || (n.stroke.end && n.stroke.end !== 'none'));
    if (hasArrows && n.type === 'path') {
      const g = strokeGeometry(subs, n.stroke);
      emitFillStroke(n, g.subs, out, o);
      if (g.heads.length) emitFillStroke({ ...n, fill: { t: 'solid', c: paintFirstColor(n.stroke.paint), a: 1 }, stroke: null, rule: 'nonzero' }, g.heads, out, o);
      return;
    }
    emitFillStroke(n, subs, out, o);
  }

  function emitRaster(n, out) {
    const r = opts.rasters[n.id];
    const smId = alloc(), imId = alloc();
    const flt = r.z ? ' /Filter /FlateDecode' : '';
    set(smId, { dict: `<< /Type /XObject /Subtype /Image /Width ${r.pw} /Height ${r.ph} /ColorSpace /DeviceGray /BitsPerComponent 8${flt}`, stream: r.alpha });
    set(imId, { dict: `<< /Type /XObject /Subtype /Image /Width ${r.pw} /Height ${r.ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /SMask ${smId} 0 R${flt}`, stream: r.rgb });
    const name = 'Im' + (res.xo.length + 1);
    res.xo.push([name, imId]);
    const gs = gsFor(n.opacity ?? 1, n.opacity ?? 1, n.blend, 0);
    out.push(`q /${gs} gs ${f(r.w)} 0 0 ${f(r.h)} ${f(X(r.x))} ${f(Y(r.y + r.h))} cm /${name} Do Q`);
  }

  function node(n, out) {
    if (n.visible === false) return;
    if (opts.rasters && opts.rasters[n.id]) { emitRaster(n, out); return; }
    const needsForm = n.type === 'group' && ((n.opacity ?? 1) < 1 || (n.blend && n.blend !== 'normal'));
    if (n.type === 'group') {
      const inner = [];
      const body = (target) => {
        if (n.clip && n.children.length > 1) {
          const clipper = n.children[n.children.length - 1];
          const cs = nodeSubs(clipper);
          target.push('q');
          if (cs) target.push(pathOps(cs).trimEnd(), 'W n');
          n.children.slice(0, -1).forEach((c) => node(c, target));
          target.push('Q');
        } else n.children.forEach((c) => node(c, target));
      };
      if (needsForm) {
        body(inner);
        const id = alloc();
        set(id, { dict: `<< /Type /XObject /Subtype /Form /BBox [0 0 ${f(ab.w)} ${f(ab.h)}] /Group << /S /Transparency /I true >> /Resources ${resId} 0 R`, stream: inner.join('\n') });
        const name = 'Fm' + (res.xo.length + 1);
        res.xo.push([name, id]);
        const gs = gsFor(n.opacity ?? 1, n.opacity ?? 1, n.blend, 0);
        out.push(`q /${gs} gs /${name} Do Q`);
      } else body(out);
      return;
    }
    leaf(n, out, {});
  }

  const content = [];
  if (ab.bg && opts.background !== false) content.push(`q ${col(ab.bg)} rg 0 0 ${f(ab.w)} ${f(ab.h)} re f Q`);
  for (const l of doc.layers) {
    if (l.visible === false) continue;
    l.children.forEach((n) => node(n, content));
  }

  const contentId = alloc();
  set(contentId, { dict: '<<', stream: content.join('\n') });
  const catalogId = alloc(), pagesId = alloc(), pageId = alloc(), infoId = alloc();
  set(catalogId, `<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  set(pagesId, `<< /Type /Pages /Kids [${pageId} 0 R] /Count 1 >>`);
  set(pageId, `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${f(ab.w)} ${f(ab.h)}] /Contents ${contentId} 0 R /Resources ${resId} 0 R /Group << /S /Transparency /CS /DeviceRGB >> >>`);
  const title = String(opts.title || ab.name || 'Penguin Vector').replace(/[^\x20-\x7e]/g, '?').replace(/[()\\]/g, '');
  set(infoId, `<< /Title (${title}) /Producer (Penguin Vector) /Creator (Penguin Vector) >>`);
  set(resId, `<< /ProcSet [/PDF] /ExtGState << ${res.gs.map(([n, id]) => `/${n} ${id} 0 R`).join(' ')} >> /Pattern << ${res.pat.map(([n, id]) => `/${n} ${id} 0 R`).join(' ')} >> /XObject << ${res.xo.map(([n, id]) => `/${n} ${id} 0 R`).join(' ')} >> >>`);

  // serialise (latin1)
  const parts = ['%PDF-1.5\n%\xE2\xE3\xCF\xD3\n'];
  let len = parts[0].length;
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(len);
    let s;
    if (typeof o === 'string') s = `${i + 1} 0 obj\n${o}\nendobj\n`;
    else {
      const body = o.stream;
      s = `${i + 1} 0 obj\n${o.dict === '<<' ? '<<' : o.dict} /Length ${body.length} >>\nstream\n${body}\nendstream\nendobj\n`;
    }
    parts.push(s);
    len += s.length;
  });
  const xref = len;
  let x = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) x += String(off).padStart(10, '0') + ' 00000 n \n';
  x += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  parts.push(x);
  const str = parts.join('');
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i) & 255;
  return bytes;
}
