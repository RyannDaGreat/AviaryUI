// Usage: node tools/test-svgimport.mjs [--png]   (--png also renders before/after PNGs into out/svgimport)
import { cullDoc } from '../src/lib/render.js';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { importSvg, svgSizeOf, mapFontFamily } from '../src/lib/svgimport.js';
import { svgForArtboard } from '../src/lib/render.js';
import { FONT_LIST } from '../src/lib/fontlist.js';
import { getBounds } from '../src/lib/model.js';

const DOMParser = new JSDOM('').window.DOMParser;
const imp = (s, o = {}) => importSvg(s, { DOMParser, ...o });
const wantPng = process.argv.includes('--png');
const OUT = 'out/svgimport';
fs.mkdirSync(OUT, { recursive: true });

let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); pass++; };
const near = (a, b, msg, eps = 1e-3) => { assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`); pass++; };
const flat = (nodes, out = []) => { for (const n of nodes) { out.push(n); if (n.type === 'group') flat(n.children, out); } return out; };
const count = (nodes) => { const c = {}; for (const n of flat(nodes)) c[n.type] = (c[n.type] || 0) + 1; return c; };

/* ================= 1. basic / error handling ================= */
assert.throws(() => imp('<svg><g></svg>'), /Not a valid SVG file/); pass++;
assert.throws(() => imp('<html xmlns="http://www.w3.org/1999/xhtml"><body/></html>'), /Not a valid SVG file/); pass++;
assert.throws(() => imp('hello'), /Not a valid SVG file/); pass++;
{
  const r = imp('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>');
  eq([r.width, r.height], [800, 600], 'fallback size');
  eq(r.nodes.length, 1, 'one node');
  eq(r.nodes[0].fill, { t: 'solid', c: '#000000', a: 1 }, 'default fill black');
  eq(r.nodes[0].stroke, null, 'default stroke none');
  eq(svgSizeOf('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="30"/>', { DOMParser }), { width: 20, height: 30 }, 'svgSizeOf');
}
eq(mapFontFamily("'Times New Roman', serif"), 'Playfair Display');
eq(mapFontFamily('Courier New'), 'Space Mono');
eq(mapFontFamily('Brush Script MT, cursive'), 'Pacifico');
eq(mapFontFamily('Impact'), 'Bebas Neue');
eq(mapFontFamily('Helvetica, Arial, sans-serif'), 'Inter');
eq(mapFontFamily('Foo, monospace'), 'Space Mono');
eq(mapFontFamily('Caveat'), 'Caveat');

/* ================= 2. substantial hand-written SVG ================= */
const SVG1 = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="400" height="300" viewBox="100 50 400 300">
  <title>Test Scene</title>
  <style>
    .warm { fill: url(#sunset); stroke: #333; stroke-width: 3 }
    #moon { fill: #eef; opacity: .8 }
    circle.dot { fill: crimson }
    text#title { font-family: 'Georgia', serif }
  </style>
  <defs>
    <linearGradient id="base" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ff0000"/><stop offset="100%" style="stop-color:#0000ff;stop-opacity:.5"/>
    </linearGradient>
    <linearGradient id="sunset" xlink:href="#base" x1="0%" x2="100%" y1="0%" y2="0%"/>
    <radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="300" cy="200" r="50">
      <stop offset="0" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="user" gradientUnits="userSpaceOnUse" x1="150" y1="0" x2="250" y2="0" gradientTransform="translate(10 0)">
      <stop offset="0" stop-color="lime"/><stop offset="1" stop-color="hsl(240,100%,50%)"/>
    </linearGradient>
    <clipPath id="cp"><circle cx="400" cy="250" r="40"/></clipPath>
    <clipPath id="cp2" clipPathUnits="objectBoundingBox"><rect x="0" y="0" width="0.5" height="1"/></clipPath>
    <g id="star-shape"><polygon points="0,-10 3,-3 10,-3 4,2 6,9 0,5 -6,9 -4,2 -10,-3 -3,-3" fill="gold" stroke="orange"/></g>
    <symbol id="sym" viewBox="0 0 10 10"><rect width="10" height="10" rx="2" fill="teal"/></symbol>
  </defs>
  <rect id="sky" x="100" y="50" width="400" height="150" class="warm"/>
  <circle id="moon" cx="450" cy="90" r="20"/>
  <g id="hills" transform="translate(0 20) scale(2)" fill-opacity="0.5" fill="#2a2">
    <path d="M50 150 q 50 -60 100 0 t 100 0 V 170 H 50 z"/>
    <g transform="rotate(30 100 100)"><rect x="90" y="90" width="20" height="10" rx="3" fill="purple"/></g>
  </g>
  <rect x="150" y="260" width="100" height="40" fill="url(#user)"/>
  <ellipse cx="300" cy="200" rx="60" ry="30" fill="url(#glow)" transform="rotate(-20 300 200)"/>
  <g clip-path="url(#cp)" id="clipped"><rect x="350" y="200" width="100" height="100" fill="tomato"/><circle class="dot" cx="400" cy="250" r="60"/></g>
  <rect x="120" y="200" width="60" height="60" fill="orchid" clip-path="url(#cp2)"/>
  <use href="#star-shape" x="200" y="100" transform="scale(2)"/>
  <use xlink:href="#sym" x="460" y="300" width="30" height="30"/>
  <line x1="100" y1="340" x2="500" y2="340" stroke="black" stroke-width="2" stroke-dasharray="6 3" stroke-dashoffset="2" stroke-linecap="round"/>
  <polyline points="110,310 130,290 150,310" fill="none" stroke="rgb(10,20,30)" stroke-linejoin="bevel" stroke-opacity=".5"/>
  <g style="display:none"><rect width="500" height="500"/></g>
  <rect visibility="hidden" width="9" height="9"/>
  <text id="title" x="300" y="80" font-size="24" font-weight="bold" font-style="italic" text-anchor="middle" letter-spacing="2" fill="currentColor" color="navy">Hello World</text>
  <text x="120" y="120" font-family="Courier New, monospace" font-size="14"><tspan x="120" dy="0">first</tspan><tspan x="120" dy="18">second</tspan><tspan x="120" dy="18" fill="red">third</tspan></text>
  <image href="x.png" width="10" height="10"/>
  <foo:bar xmlns:foo="urn:foo"/>
</svg>`;
{
  const r = imp(SVG1);
  eq([r.width, r.height], [400, 300], 'viewBox size');
  eq(r.name, 'Test Scene', 'title');
  ok(r.skipped.includes('image'), 'image skipped');
  const top = r.nodes;
  const byName = (n) => flat(top).find((x) => x.name === n);
  const sky = byName('sky');
  eq(sky.type, 'rect', 'sky rect');
  eq([sky.x, sky.y, sky.w, sky.h], [0, 0, 400, 150], 'sky translated to viewBox origin');
  eq(sky.fill.t, 'linear', 'sky gradient via class + href');
  eq(sky.fill.stops.length, 2); near(sky.fill.x2, 1, 'x2'); near(sky.fill.y1, 0, 'y1');
  near(sky.fill.stops[1].a, 0.5, 'stop-opacity via style');
  eq(sky.fill.stops[1].c, '#0000ff');
  eq(sky.stroke.w, 3, 'stroke width from css');
  const moon = byName('moon');
  eq(moon.type, 'ellipse'); eq(moon.fill.c, '#eeeeff'); near(moon.opacity, 0.8, 'opacity');
  near(moon.x, 330, 'moon x'); near(moon.w, 40, 'moon w');
  const hills = byName('hills');
  eq(hills.type, 'group'); eq(hills.children.length, 2);
  const hp = hills.children[0];
  eq(hp.type, 'path'); near(hp.fill.a, 0.5, 'fill-opacity folded');
  near(hp.subs[0].pts[0].x, 50 * 2 - 100, 'scale+translate baked'); near(hp.subs[0].pts[0].y, 150 * 2 + 20 - 50, 'y baked');
  const rr = hills.children[1].children[0];
  eq(rr.type, 'rect', 'rotated rect stays parametric'); near(rr.rot, 30, 'rot'); near(rr.r, 6, 'r scaled'); near(rr.w, 40, 'w scaled');
  const user = flat(top).find((n) => n.fill && n.fill.t === 'linear' && n.fill.stops[0].c === '#00ff00');
  ok(user, 'userSpaceOnUse gradient'); eq(user.type, 'rect');
  near(user.fill.x1, (150 + 10 - 150) / 100, 'user grad x1 (bbox-relative)'); near(user.fill.x2, (250 + 10 - 150) / 100, 'user grad x2');
  eq(user.fill.stops[1].c, '#0000ff', 'hsl colour');
  const glow = flat(top).find((n) => n.fill && n.fill.t === 'radial');
  ok(glow, 'radial'); eq(glow.type, 'ellipse'); near(glow.rot, -20, 'rot ellipse');
  near(glow.fill.cx, 0.5, 'glow cx'); near(glow.fill.cy, 0.5, 'glow cy'); near(glow.fill.r, 50 / 60 / 2 * 1 * 1.2, 'glow r', 0.12);
  const clipped = byName('clipped');
  eq(clipped.type, 'group'); ok(clipped.clip, 'clip flag'); eq(clipped.children.length, 3, 'clip: 2 content + shape');
  const cs = clipped.children[2]; eq(cs.type, 'path');
  const cb = getBounds(cs); near(cb.x, 260, 'clip x'); near(cb.w, 80, 'clip w');
  const bboxClip = flat(top).find((n) => n.clip && n !== clipped);
  ok(bboxClip, 'objectBoundingBox clip'); near(getBounds(bboxClip.children[1]).w, 30, 'bbox clip w half');
  const star = flat(top).find((n) => n.fill && n.fill.c === '#ffd700');
  ok(star, 'use -> polygon'); near(getBounds(star).w, 40, 'use scaled', 0.01); near(getBounds(star).x, 2 * 200 - 20 - 100, 'use x');
  eq(star.stroke.paint.c, '#ffa500'); near(star.stroke.w, 2, 'stroke scaled by use scale');
  const sym = flat(top).find((n) => n.fill && n.fill.c === '#008080');
  ok(sym, 'symbol use'); eq(sym.type, 'rect'); near(sym.w, 30); near(sym.r, 6); near(sym.x, 360);
  const ln = flat(top).find((n) => n.stroke && n.stroke.dash.length);
  eq(ln.type, 'path'); eq(ln.stroke.dash, [6, 3]); eq(ln.stroke.cap, 'round'); eq(ln.fill, null, 'line has no fill'); near(ln.stroke.dashOffset, 2);
  const pl = flat(top).find((n) => n.stroke && n.stroke.join === 'bevel');
  eq(pl.stroke.paint.c, '#0a141e'); near(pl.stroke.paint.a, 0.5); eq(pl.fill, null);
  ok(!flat(top).some((n) => n.type === 'rect' && n.w === 9), 'visibility hidden skipped');
  ok(!flat(top).some((n) => n.type === 'rect' && n.w === 500), 'display none skipped');
  const t1 = byName('title');
  eq(t1.type, 'text'); eq(t1.text, 'Hello World'); eq([t1.x, t1.y], [200, 30]); eq(t1.size, 24); eq(t1.weight, 700); eq(t1.italic, true);
  eq(t1.align, 'center'); eq(t1.ls, 2); eq(t1.fill.c, '#000080', 'currentColor'); eq(t1.font, 'Playfair Display', 'css text rule font');
  const t2 = flat(top).filter((n) => n.type === 'text');
  eq(t2.length, 3, 'multi tspan: 1 + (2 merged lines + 1 differently styled)');
  const ml = t2.find((n) => n.text === 'first\nsecond');
  ok(ml, 'tspans merged to multi-line'); near(ml.lh, 18 / 14, 'lh'); eq(ml.font, 'Space Mono');
  eq(t2.find((n) => n.text === 'third').fill.c, '#ff0000');
  ok(flat(top).some((n) => n.fill && n.fill.c === '#dc143c'), 'named colour crimson via circle.dot');
  fs.writeFileSync(path.join(OUT, 'scene1.json'), JSON.stringify(r, null, 1));
  if (wantPng) await renderPair('scene1', SVG1, r);
}

/* ================= 3. transforms / misc details ================= */
{
  const r = imp(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <g transform="matrix(0 1 -1 0 100 0)"><rect id="a" x="0" y="0" width="10" height="20" fill="#f00"/></g>
    <g transform="skewX(45)"><rect id="b" x="0" y="0" width="10" height="10"/></g>
    <rect id="c" width="10" height="10" transform="translate(5 5) scale(2 3)" stroke="#000" stroke-width="1"/>
    <rect id="d" width="10" height="10" rx="2" ry="4" fill="#0f0"/>
    <g opacity=".5"><g opacity=".5"><circle id="e" r="5" cx="5" cy="5" fill="#00f" stroke="none"/></g></g>
    <path id="f" d="M0 0 A10 10 0 0 1 20 0 Z" fill-rule="evenodd" fill="rgba(255,0,0,.5)"/>
    <rect id="g" width="10" height="10" style="fill:#abc;stroke:red;stroke-width:2px"/>
    <circle id="h" cx="50" cy="50" r="10" fill="url(#missing) #123456"/>
  </svg>`);
  const n = (id) => flat(r.nodes).find((x) => x.name === id);
  const a = n('a'); eq(a.type, 'rect'); near(a.rot, 90, 'rot 90'); near(a.w, 10); near(a.h, 20);
  near(getBounds(a).x, 80, 'a bounds x'); near(getBounds(a).w, 20, 'a bounds w');
  eq(n('b').type, 'path', 'skew -> path'); near(getBounds(n('b')).w, 20, 'skew bounds');
  const c = n('c'); eq(c.type, 'rect'); eq([c.x, c.y, c.w, c.h], [5, 5, 20, 30]); near(c.stroke.w, Math.sqrt(6), 'sqrt(det) stroke');
  eq(n('d').type, 'path', 'elliptical corners -> path');
  const e = flat(r.nodes).find((x) => x.name === 'e');
  eq(r.nodes.find((x) => x.type === 'group' && flat([x]).includes(e)).opacity, 0.5, 'outer group opacity'); eq(e.opacity ?? 1, 1);
  eq(n('f').rule, 'evenodd'); near(n('f').fill.a, 0.5); eq(n('f').fill.c, '#ff0000');
  eq(n('g').fill.c, '#aabbcc'); eq(n('g').stroke.w, 2);
  eq(n('h').fill.c, '#123456', 'fallback colour');
}

/* ================= 4. roundtrip through our own renderer ================= */
async function renderPair(name, origSvg, res) {
  const puppeteer = (await import('puppeteer')).default;
  let css = '';
  for (const f of FONT_LIST) {
    const slug = f.family.toLowerCase().replace(/ /g, '-');
    for (const [w, i] of f.faces) {
      const b64 = fs.readFileSync(`node_modules/@fontsource/${slug}/files/${slug}-latin-${w}-${i ? 'italic' : 'normal'}.woff`).toString('base64');
      css += `@font-face{font-family:'${f.family}';font-weight:${w};font-style:${i ? 'italic' : 'normal'};src:url(data:font/woff;base64,${b64}) format('woff');}\n`;
    }
  }
  const doc = { v: 1, name: name, artboards: [{ id: 'a', name, x: 0, y: 0, w: res.width, h: res.height, bg: '#ffffff' }], layers: [{ id: 'l', type: 'layer', name: 'L', visible: true, locked: false, children: res.nodes }] };
  const back = svgForArtboard(doc, doc.artboards[0], { fontCss: css });
  fs.writeFileSync(path.join(OUT, name + '-reimported.svg'), back);
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    const W = Math.round(res.width), H = Math.round(res.height);
    await page.setViewport({ width: W * 2, height: H });
    const strip = (s) => s.replace(/^<\?xml[^>]*>/, '').replace(/<svg([^>]*?)width="[\d.]+" height="[\d.]+"/, `<svg$1width="${W}" height="${H}"`);
    const orig = origSvg.replace(/^<\?xml[^>]*>/, '').replace(/<svg([^>]*?)(width|height)="[^"]*"/g, '<svg$1').replace(/<svg/, `<svg width="${W}" height="${H}"`);
    await page.setContent(`<body style="margin:0;background:#ccc"><style>${css}</style><div style="display:flex"><div style="width:${W}px;height:${H}px;background:#fff">${orig}</div><div style="width:${W}px;height:${H}px">${strip(back)}</div></div></body>`);
    await new Promise((r) => setTimeout(r, 300));
    await page.screenshot({ path: path.join(OUT, name + '-compare.png') });
    console.log('wrote', path.join(OUT, name + '-compare.png'), '(left = original, right = re-imported)');
  } finally { await browser.close(); }
}

const builtDocs = [];
for (const demo of ['scene', 'icons', 'logos', 'poster']) {
  const mod = await import(`../src/demos/${demo}.js`);
  const doc = (mod.default || mod.build)();
  doc.artboards.forEach((ab, i) => builtDocs.push({ demo, doc, ab, i }));
}
const typeCounts = (nodes) => count(nodes);
for (const { demo, doc, ab, i } of builtDocs) {
  const svg = svgForArtboard(doc, ab, { background: false });
  const r = imp(svg);
  const label = `${demo}#${i}`;
  near(r.width, ab.w, label + ' width'); near(r.height, ab.h, label + ' height');
  // expected: only top-level nodes intersecting this artboard are exported? svgForArtboard exports all layers -> compare to everything
  const expected = {};
  // nodes with arrowheads are exported as <g><path/><path heads/></g>
  const hasArrow = (n) => n.type === 'path' && n.stroke && [n.stroke.start, n.stroke.end].some((v) => v && v !== 'none') && n.subs.some((s) => !s.closed && s.pts.length > 1);
  // returns number of exported leaves below (empty groups and hidden nodes are not exported / dropped on import)
  const walkE = (arr) => {
    let leaves = 0;
    for (const n of arr) {
      if (n.visible === false) continue;
      if (n.type === 'group') {
        const before = { ...expected };
        const sub = walkE(n.children);
        if (sub) { expected.group = (expected.group || 0) + 1; leaves += sub; }
        else for (const k in expected) if (!(k in before)) delete expected[k];
        continue;
      }
      expected[n.type] = (expected[n.type] || 0) + 1; leaves++;
      if (hasArrow(n)) { expected.group = (expected.group || 0) + 1; expected.path++; }
    }
    return leaves;
  };
  for (const l of cullDoc(doc, ab).layers) if (l.visible !== false) walkE(l.children);
  const got = typeCounts(r.nodes);
  // polygons/stars come back as paths; hidden nodes are dropped; text-on-path / arrow heads add nothing but arrow-heads add paths
  const ptot = (c) => (c.path || 0) + (c.polygon || 0) + (c.star || 0);
  eq(got.text || 0, expected.text || 0, label + ' text count');
  eq(got.group || 0, expected.group || 0, label + ' group count');
  eq((got.rect || 0) + (got.ellipse || 0) + ptot(got) >= (expected.rect || 0) + (expected.ellipse || 0) + ptot(expected) - 0, true, label + ' shape count >= expected');
  console.log(label, 'expected', JSON.stringify(expected), 'got', JSON.stringify(got), 'skipped', JSON.stringify(r.skipped));
  if (wantPng && i === 0 && demo !== 'scene') await renderPair(`rt-${demo}-${i}`, svg, r);
  if (wantPng && i === 0 && demo === 'scene') await renderPair('rt-scene-0', svg, r);
}

// precise roundtrip of a small hand-built doc: types + colours
{
  const { rect, ellipse, circle, path: bpath, text, group, clipGroup, lin, rad, doc: mkdoc, layer, artboard } = await import('../src/lib/build.js');
  const nodes = [
    rect(10, 20, 100, 50, { fill: '#ff0000', stroke: '#00ff00', sw: 3, r: 8, opacity: 0.7 }),
    ellipse(200, 100, 40, 20, { fill: lin(['#ff0000', '#0000ff'], 45), rot: 15 }),
    circle(300, 100, 30, { fill: rad([[0, '#ffffff'], [1, '#000000', 0.5]]), stroke: '#123456', sw: 2, dash: [4, 2] }),
    bpath('M10 200 C 50 150 100 250 150 200 L 150 260 Z', { fill: '#336699', rule: 'evenodd' }),
    group([rect(0, 300, 50, 50, { fill: '#aaaaaa' }), circle(80, 325, 20, { fill: '#bbbbbb' })], { opacity: 0.5 }),
    clipGroup([rect(200, 300, 100, 100, { fill: '#ff00ff' })], circle(250, 350, 40, { fill: '#000000' })),
    text('Hello\nWorld', 20, 450, { font: 'Playfair Display', size: 30, weight: 700, italic: true, align: 'center', ls: 1.5, fill: '#112233', lh: 1.3 }),
    ellipse(400, 400, 20, 20, { fill: '#ff8800', blur: 3 }),
    rect(420, 380, 40, 40, { fill: '#00aa88', shadow: { dx: 3, dy: 5, b: 8, c: '#112233', a: 0.6 } }),
    text('On a path', 0, 0, { size: 20, onPath: 'M20 470 C 100 420 200 520 300 470', offset: 0.25, fill: '#000000' }),
    bpath('M0 0', { fill: null }),
  ];
  const d = mkdoc('rt', [artboard('A', 0, 0, 500, 500)], [layer('L', nodes)]);
  const svg = svgForArtboard(d, d.artboards[0], { background: false });
  const r = imp(svg);
  const t = r.nodes;
  eq(t.map((n) => n.type), ['rect', 'ellipse', 'ellipse', 'path', 'group', 'group', 'text', 'ellipse', 'rect', 'text'].concat(t.length > 10 ? ['path'] : []), 'top-level types');
  eq(t[0].fill.c, '#ff0000'); eq(t[0].stroke.paint.c, '#00ff00'); near(t[0].stroke.w, 3); near(t[0].r, 8); near(t[0].opacity, 0.7);
  eq([t[0].x, t[0].y, t[0].w, t[0].h], [10, 20, 100, 50]);
  eq(t[1].fill.t, 'linear'); near(t[1].rot, 15, 'ellipse rot'); near(t[1].fill.x1, 0.5 - Math.cos(Math.PI / 4) / 2, 'grad x1 roundtrip');
  eq(t[2].fill.t, 'radial'); near(t[2].fill.stops[1].a, 0.5); eq(t[2].stroke.dash, [4, 2]); eq(t[2].stroke.paint.c, '#123456');
  eq(t[3].rule, 'evenodd'); eq(t[3].fill.c, '#336699'); eq(t[3].subs[0].pts.length, 3);
  eq(t[4].children.length, 2); near(t[4].opacity, 0.5);
  ok(t[5].clip, 'clip roundtrip'); eq(t[5].children.length, 2); near(getBounds(t[5].children[1]).w, 80, 'clip shape size');
  eq(t[6].text, 'Hello\nWorld'); eq(t[6].font, 'Playfair Display'); eq(t[6].weight, 700); eq(t[6].italic, true); eq(t[6].align, 'center');
  near(t[6].size, 30); near(t[6].ls, 1.5); near(t[6].lh, 1.3); eq([t[6].x, t[6].y], [20, 450]); eq(t[6].fill.c, '#112233');
  near(t[7].blur, 3, 'blur roundtrip'); eq(t[7].fill.c, '#ff8800');
  eq(t[8].shadow, { dx: 3, dy: 5, b: 8, c: '#112233', a: 0.6 }, 'shadow roundtrip');
  eq(t[9].text, 'On a path'); ok(t[9].tpath && t[9].tpath[0].pts.length === 2, 'text on path'); near(t[9].offset, 0.25);
  fs.writeFileSync(path.join(OUT, 'rt-small.svg'), svg);
}

console.log(`svgimport tests passed (${pass} assertions)`);
