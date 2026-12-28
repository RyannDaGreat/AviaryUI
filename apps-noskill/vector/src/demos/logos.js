// Logo Exploration Sheet: twelve directions for a fictional design studio, plus the chosen mark presented large.
import { doc, artboard, layer, rect, circle, ellipse, polygon, star, path, poly, line, text, group, clipGroup, lin, rad } from '../lib/build.js';

export const meta = {
  title: 'Logo Exploration Sheet',
  blurb: 'Twelve logo directions for the fictional Kestrel Studio, plus the chosen mark on dark, brand colour and mono, with a palette strip.',
};

/* ---------- local-coordinate helper: translate + uniform scale (absolute path commands only) ---------- */
const ARITY = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7, Z: 0 };
function tr(d, ox, oy, s) {
  const toks = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)/g);
  let cmd = '', k = 0; const out = [];
  for (const t of toks) {
    if (/[a-zA-Z]/.test(t)) { cmd = t.toUpperCase(); k = 0; out.push(t.toUpperCase()); continue; }
    const v = parseFloat(t); const n = ARITY[cmd]; const p = k % n; k++;
    let r = v;
    if (cmd === 'H') r = ox + v * s;
    else if (cmd === 'V') r = oy + v * s;
    else if (cmd === 'A') r = p < 2 ? v * s : p === 5 ? ox + v * s : p === 6 ? oy + v * s : v;
    else r = p % 2 === 0 ? ox + v * s : oy + v * s;
    out.push(+r.toFixed(2));
  }
  return out.join(' ');
}
function K(ox, oy, s = 1) {
  const so = (o = {}) => {
    const r = { ...o };
    if (r.sw != null) r.sw *= s;
    if (r.dash) r.dash = r.dash.map((v) => v * s);
    if (r.r != null) r.r *= s;
    if (r.blur) r.blur *= s;
    if (r.shadow) r.shadow = { ...r.shadow, dx: (r.shadow.dx || 0) * s, dy: (r.shadow.dy ?? 4) * s, b: (r.shadow.b ?? 8) * s };
    return r;
  };
  return {
    s, ox, oy,
    rect: (x, y, w, h, o) => rect(ox + x * s, oy + y * s, w * s, h * s, so(o)),
    circle: (x, y, r, o) => circle(ox + x * s, oy + y * s, r * s, so(o)),
    ellipse: (x, y, rx, ry, o) => ellipse(ox + x * s, oy + y * s, rx * s, ry * s, so(o)),
    polygon: (x, y, r, n, o) => polygon(ox + x * s, oy + y * s, r * s, n, so(o)),
    star: (x, y, r, n, i, o) => star(ox + x * s, oy + y * s, r * s, n, i, so(o)),
    path: (d, o) => path(tr(d, ox, oy, s), so(o)),
    poly: (pts, closed, o) => poly(pts.map(([x, y]) => [ox + x * s, oy + y * s]), closed, so(o)),
    line: (x1, y1, x2, y2, o) => line(ox + x1 * s, oy + y1 * s, ox + x2 * s, oy + y2 * s, so(o)),
    text: (str, x, y, o = {}) => text(str, ox + x * s, oy + y * s, { ...so(o), size: (o.size || 24) * s, ls: (o.ls || 0) * s, onPath: o.onPath ? tr(o.onPath, ox, oy, s) : undefined }),
  };
}

/* ---------- palette ---------- */
const INK = '#17243a', INK2 = '#223652', RUST = '#d9582b', AMBER = '#f2a93b', MIST = '#cfd9df', CREAM = '#f6f1e7', TEAL = '#2f6f73';
const SHEET = '#ece8df';
const CAP = '#8b8577';

/* ---------- reusable marks ---------- */
// The chosen mark: a "K" whose arms are a kestrel's swept wing and tail feathers. Drawn in a 100x100 box.
function markK(cx, cy, size, c = {}) {
  const k = K(cx - size / 2, cy - size / 2, size / 100);
  const stem = c.stem ?? INK, wingA = c.wingA ?? RUST, wingB = c.wingB ?? AMBER, tail = c.tail ?? RUST, eye = c.eye ?? AMBER;
  const wing = typeof wingA === 'string' && wingA === wingB ? wingA : lin([wingA, wingB], 40);
  return group([
    k.path('M24 12 L30 12 C34 12 38 15 38 19 L38 81 C38 85 34 88 30 88 L24 88 C19 88 16 85 16 81 L16 19 C16 15 19 12 24 12Z', { fill: stem, name: 'Stem' }),
    k.path('M38 54 C54 50 74 34 92 5 C94 40 74 68 38 74Z', { fill: wing, name: 'Wing' }),
    k.path('M38 71 C62 70 80 78 93 95 C66 100 48 94 38 85Z', { fill: tail, name: 'Tail' }),
    k.circle(27, 25, 3.4, { fill: eye, name: 'Eye' }),
  ], { name: 'Kestrel K mark' });
}
// Flying kestrel silhouette seen from above, 100x100 box.
const BIRD = 'M50 24 C54 24 57 28 57 33 C57 35 57 36 58 38 C72 34 88 38 99 50 C86 48 76 50 66 56 C72 58 78 63 84 72 C74 68 66 66 59 66 L55 82 L50 92 L45 82 L41 66 C34 66 26 68 16 72 C22 63 28 58 34 56 C24 50 14 48 1 50 C12 38 28 34 42 38 C43 36 43 35 43 33 C43 28 46 24 50 24Z';
function birdAt(k, cx, cy, size, fill) {
  return K(k.ox + (cx - size / 2) * k.s, k.oy + (cy - size / 2) * k.s, (k.s * size) / 100).path(BIRD, { fill, name: 'Bird' });
}
const circleD = (cx, cy, r) => `M${cx - r} ${cy} A${r} ${r} 0 1 0 ${cx + r} ${cy} A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;

export default function build() {
  const W = 1600, H = 1100;
  const sheet = artboard('Exploration Sheet', 0, 0, W, H, SHEET);
  const final = artboard('Chosen Mark', 0 + W + 200, 0, 1200, 800, '#0f1826');

  /* ================= ARTBOARD 1 ================= */
  const bg = [], tiles = [], marks = [], caps = [], notes = [];
  bg.push(rect(0, 0, W, H, { fill: SHEET, name: 'Paper' }));
  // header
  bg.push(
    text('KESTREL STUDIO', 60, 104, { font: 'Bebas Neue', size: 66, ls: 4, fill: INK, name: 'Sheet title' }),
    text('Logo exploration, round one', 62, 140, { font: 'Playfair Display', italic: true, size: 22, fill: '#5d584d', name: 'Sheet subtitle' }),
    text('12 DIRECTIONS  /  REV A  /  DESIGN & MOTION STUDIO', W - 60, 84, { font: 'Space Mono', size: 12, ls: 1.5, align: 'right', fill: CAP, name: 'Sheet meta' }),
    line(60, 160, W - 60, 160, { stroke: INK, sw: 1.5, name: 'Header rule' }),
    line(W - 60 - 260, 100, W - 60, 100, { stroke: INK, sw: 1, dash: [2, 5], cap: 'round', name: 'Header dots' }),
    text('Dashed rust ring: chosen direction', W - 60, 124, { font: 'Space Mono', size: 11, align: 'right', fill: RUST, name: 'Legend' }),
    circle(W - 60 - 262, 120, 5, { stroke: RUST, sw: 2, name: 'Legend dot' }),
  );

  const TW = 355, TH = 265, GX = 20, GY = 20, X0 = 60, Y0 = 182;
  const defs = [];
  const W2 = TW / 2;

  // 01 monogram
  defs.push({ cap: 'Monogram', bg: '#fbfaf6', ink: INK, f: (k) => [
    k.circle(W2, 112, 56, { stroke: INK, sw: 3 }),
    k.circle(W2, 112, 49, { stroke: INK, sw: 1 }),
    k.text('K', W2, 140, { font: 'Playfair Display', weight: 700, size: 86, align: 'center', fill: INK }),
    k.circle(W2 + 40, 78, 5, { fill: AMBER }),
    k.text('KESTREL', W2, 218, { font: 'Inter', weight: 600, size: 16, ls: 7, align: 'center', fill: INK }),
    k.text('STUDIO', W2, 238, { font: 'Space Mono', size: 10, ls: 5, align: 'center', fill: RUST }),
  ] });

  // 02 wing K (chosen)
  defs.push({ cap: 'Wing K', bg: '#fbfaf6', ink: INK, chosen: true, f: (k) => [
    k.circle(W2, 112, 66, { fill: '#f3ede2', name: 'Halo' }),
    markK(k.ox + W2, k.oy + 112, 104),
    k.text('KESTREL', W2, 222, { font: 'Inter', weight: 700, size: 20, ls: 9, align: 'center', fill: INK }),
    k.text('STUDIO', W2, 242, { font: 'Space Mono', size: 10, ls: 6, align: 'center', fill: RUST }),
  ] });

  // 03 badge
  defs.push({ cap: 'Seal', bg: INK, ink: '#fff', f: (k) => {
    const cx = W2, cy = 112, R = 47;
    return [
      k.circle(cx, cy, 70, { stroke: AMBER, sw: 2.5 }),
      k.circle(cx, cy, 64, { stroke: AMBER, sw: 1, dash: [1, 4], cap: 'round' }),
      k.circle(cx, cy, 36, { stroke: AMBER, sw: 1.5 }),
      k.text('KESTREL STUDIO  ★  EST. 2024  ★  ', 0, 0, { font: 'Space Mono', weight: 700, size: 12, ls: 2.4, fill: CREAM, onPath: `M${cx - R} ${cy} A${R} ${R} 0 1 1 ${cx + R} ${cy} A${R} ${R} 0 1 1 ${cx - R} ${cy}`, offset: 0.0, name: 'Ring text' }),
      birdAt(k, cx, cy + 2, 56, AMBER),
      k.text('BRAND & MOTION', cx, 232, { font: 'Space Mono', size: 10, ls: 4, align: 'center', fill: MIST }),
    ];
  } });

  // 04 script wordmark
  defs.push({ cap: 'Script wordmark', bg: '#fbfaf6', ink: INK, f: (k) => [
    k.text('kestrel', W2, 132, { font: 'Pacifico', size: 76, align: 'center', fill: RUST }),
    k.path('M62 156 C120 170 210 170 292 140 C300 137 304 140 298 146', { stroke: INK, sw: 3, cap: 'round', join: 'round', name: 'Swoosh' }),
    k.circle(298, 143, 4, { fill: AMBER }),
    k.text('DESIGN STUDIO', W2, 208, { font: 'Inter', weight: 500, size: 12, ls: 8, align: 'center', fill: INK }),
  ] });

  // 05 line art perched kestrel
  defs.push({ cap: 'Line art', bg: '#fbfaf6', ink: INK, f: (k) => {
    const o = { stroke: INK, sw: 3, cap: 'round', join: 'round' };
    return [
      k.path('M118 176 C150 170 210 172 252 168', { ...o, name: 'Branch' }),
      k.path('M236 168 C246 160 256 158 266 160', { ...o, sw: 2 }),
      k.path('M205 70 C186 62 166 72 164 92 C163 104 168 112 176 118 C164 130 160 150 168 166 C176 172 196 172 214 166 C232 152 244 128 242 108 C240 86 226 72 205 70Z', { ...o, name: 'Body' }),
      k.path('M242 120 C262 138 276 160 284 192 C262 184 246 178 226 166', { ...o, name: 'Tail' }),
      k.path('M168 90 C158 92 150 96 144 104 C152 104 160 104 166 102', { ...o, name: 'Beak' }),
      k.circle(180, 88, 3, { fill: INK, name: 'Eye' }),
      k.path('M212 100 C226 112 226 136 214 152', { ...o, sw: 2, name: 'Wing line' }),
      k.path('M186 126 C190 132 194 136 196 142 M198 124 C202 130 204 136 206 142', { ...o, sw: 1.5, name: 'Spots' }),
      k.path('M190 172 L188 182 M204 170 L204 182', { ...o, sw: 2 }),
      k.text('kestrel', W2, 232, { font: 'Inter', weight: 300, size: 24, ls: 6, align: 'center', fill: INK }),
    ];
  } });

  // 06 gradient sun orb
  defs.push({ cap: 'Gradient orb', bg: '#f1ebe0', ink: INK, f: (k) => [
    k.circle(W2, 112, 78, { fill: rad([[0, AMBER, 0.35], [1, AMBER, 0]]), name: 'Glow' }),
    k.circle(W2, 112, 54, { fill: lin([AMBER, '#ee7a2e', '#c8402e'], 60), shadow: { dx: 0, dy: 10, b: 20, c: '#c8402e', a: 0.4 }, name: 'Orb' }),
    k.ellipse(W2 - 14, 84, 26, 14, { fill: '#ffffff', opacity: 0.22, rot: -20, blur: 4, name: 'Highlight' }),
    birdAt(k, W2, 114, 60, CREAM),
    k.ellipse(W2, 112, 76, 20, { stroke: INK, sw: 1.2, rot: -18, dash: [3, 4], name: 'Orbit' }),
    k.circle(W2 + 70, 85, 5, { fill: INK }),
    k.text('kestrel', W2, 228, { font: 'Inter', weight: 300, size: 28, ls: 4, align: 'center', fill: INK }),
  ] });

  // 07 negative space
  defs.push({ cap: 'Negative space', bg: RUST, ink: CREAM, f: (k) => [
    k.path(circleD(W2, 112, 62) + ' ' + tr(BIRD, W2 - 36, 112 - 38, 0.72), { fill: CREAM, rule: 'evenodd', name: 'Disc with bird cut-out' }),
    k.text('KESTREL', W2, 232, { font: 'Bebas Neue', size: 40, ls: 9, align: 'center', fill: CREAM }),
  ] });

  // 08 mascot
  defs.push({ cap: 'Mascot', bg: MIST, ink: INK, f: (k) => {
    const cx = W2;
    const dots = [];
    [[-20, 100], [-8, 108], [6, 102], [18, 110], [-14, 120], [2, 122], [14, 128]].forEach(([dx, y], i) => dots.push(k.circle(cx + dx, y, 2.2, { fill: '#d9a56d', opacity: 0.9 })));
    return [
      k.ellipse(cx, 200, 62, 6, { fill: INK, opacity: 0.12, name: 'Ground shadow' }),
      k.path(`M${cx - 20} 190 L${cx - 20} 200 M${cx - 26} 200 L${cx - 12} 200 M${cx + 20} 190 L${cx + 20} 200 M${cx + 14} 200 L${cx + 28} 200`, { stroke: AMBER, sw: 4, cap: 'round', join: 'round', name: 'Feet' }),
      k.path(`M${cx + 40} 150 C${cx + 70} 170 ${cx + 72} 196 ${cx + 60} 212 C${cx + 46} 200 ${cx + 30} 184 ${cx + 24} 168Z`, { fill: '#a8401f', name: 'Tail' }),
      k.ellipse(cx, 138, 52, 56, { fill: lin(['#e2693a', '#c04a22'], 90), name: 'Body' }),
      k.ellipse(cx, 150, 34, 38, { fill: '#f7e6cc', name: 'Belly' }),
      ...dots,
      k.path(`M${cx - 52} 128 C${cx - 70} 140 ${cx - 66} 170 ${cx - 46} 176 C${cx - 40} 160 ${cx - 42} 142 ${cx - 40} 128Z`, { fill: '#a8401f', name: 'Left wing' }),
      k.path(`M${cx + 52} 128 C${cx + 70} 140 ${cx + 66} 170 ${cx + 46} 176 C${cx + 40} 160 ${cx + 42} 142 ${cx + 40} 128Z`, { fill: '#a8401f', name: 'Right wing' }),
      k.ellipse(cx, 78, 44, 40, { fill: lin(['#e2693a', '#cf5127'], 90), name: 'Head' }),
      k.path(`M${cx - 36} 84 C${cx - 30} 108 ${cx + 30} 108 ${cx + 36} 84 C${cx + 24} 92 ${cx - 24} 92 ${cx - 36} 84Z`, { fill: '#f7e6cc', name: 'Cheeks' }),
      k.path(`M${cx - 26} 90 L${cx - 30} 108 M${cx + 26} 90 L${cx + 30} 108`, { stroke: INK, sw: 3, cap: 'round', name: 'Malar stripes' }),
      k.circle(cx - 18, 76, 11, { fill: '#fff', stroke: INK, sw: 2.5 }),
      k.circle(cx + 18, 76, 11, { fill: '#fff', stroke: INK, sw: 2.5 }),
      k.circle(cx - 16, 77, 6, { fill: INK }),
      k.circle(cx + 20, 77, 6, { fill: INK }),
      k.circle(cx - 14, 74.5, 2, { fill: '#fff' }),
      k.circle(cx + 22, 74.5, 2, { fill: '#fff' }),
      k.path(`M${cx - 7} 88 C${cx - 8} 82 ${cx + 8} 82 ${cx + 7} 88 C${cx + 6} 96 ${cx + 1} 102 ${cx} 103 C${cx - 1} 102 ${cx - 6} 96 ${cx - 7} 88Z`, { fill: AMBER, stroke: '#b9701a', sw: 1.5, join: 'round', name: 'Beak' }),
      k.path(`M${cx - 30} 62 C${cx - 24} 54 ${cx - 12} 54 ${cx - 6} 60 M${cx + 30} 62 C${cx + 24} 54 ${cx + 12} 54 ${cx + 6} 60`, { stroke: '#7d2f14', sw: 3.5, cap: 'round', name: 'Brows' }),
      k.text('Kes', 40, 242, { font: 'Caveat', weight: 700, size: 40, fill: INK }),
      k.text('the kestrel', 98, 242, { font: 'Caveat', weight: 400, size: 26, fill: INK2 }),
    ];
  } });

  // 09 stacked type
  defs.push({ cap: 'Stacked lockup', bg: AMBER, ink: INK, f: (k) => [
    k.text('KES', 44, 116, { font: 'Bebas Neue', size: 96, ls: 2, fill: INK }),
    k.text('TREL', 44, 196, { font: 'Bebas Neue', size: 96, ls: 2, fill: INK }),
    k.line(44, 218, 311, 218, { stroke: INK, sw: 2, name: 'Rule' }),
    k.text('DESIGN & MOTION', 44, 241, { font: 'Space Mono', weight: 700, size: 11, ls: 4, fill: INK }),
    markK(k.ox + 262, k.oy + 90, 100, { stem: INK, wingA: '#ffffff', wingB: '#ffffff', tail: '#ffffff', eye: RUST }),
  ] });

  // 10 isometric cube
  defs.push({ cap: 'Isometric cube', bg: '#fbfaf6', ink: INK, f: (k) => {
    const cx = W2, cy = 104, r = 54, h = r / 2, w = r * 0.866;
    return [
      k.poly([[cx, cy - r], [cx + w, cy - h], [cx, cy], [cx - w, cy - h]], true, { fill: AMBER, stroke: '#fbfaf6', sw: 2, join: 'round', name: 'Top face' }),
      k.poly([[cx - w, cy - h], [cx, cy], [cx, cy + r], [cx - w, cy + h]], true, { fill: RUST, stroke: '#fbfaf6', sw: 2, join: 'round', name: 'Left face' }),
      k.poly([[cx + w, cy - h], [cx + w, cy + h], [cx, cy + r], [cx, cy]], true, { fill: INK, stroke: '#fbfaf6', sw: 2, join: 'round', name: 'Right face' }),
      k.path(`M${cx - 20} ${cy - 26} L${cx} ${cy - 14} L${cx + 20} ${cy - 26}`, { stroke: INK, sw: 3, cap: 'round', join: 'round', name: 'Chevron' }),
      k.path(`M${cx - 26} ${cy + 22} L${cx - 26} ${cy + 4}`, { stroke: CREAM, sw: 3, cap: 'round', name: 'Facet mark' }),
      k.path(`M${cx + 20} ${cy + 10} L${cx + 20} ${cy + 36}`, { stroke: AMBER, sw: 3, cap: 'round', name: 'Facet mark' }),
      k.text('kestrel', 76, 218, { font: 'Space Mono', weight: 700, size: 24, fill: INK }),
      k.text('.studio', 76 + 100.8, 218, { font: 'Space Mono', size: 24, fill: RUST }),
      k.text('ISOMETRIC / PRODUCT', W2, 242, { font: 'Space Mono', size: 9, ls: 4, align: 'center', fill: CAP }),
    ];
  } });

  // 11 stamp
  defs.push({ cap: 'Stamp / label', bg: '#f1ebe0', ink: INK, f: (k) => [
    k.rect(48, 52, 260, 164, { r: 18, stroke: INK, sw: 4, name: 'Outer border' }),
    k.rect(58, 62, 240, 144, { r: 12, stroke: INK, sw: 2, dash: [0.1, 6], cap: 'round', name: 'Dotted border' }),
    k.star(88, 92, 8, 5, 0.45, { fill: RUST }),
    k.star(268, 92, 8, 5, 0.45, { fill: RUST }),
    k.text('EST  *  2024', W2, 96, { font: 'Space Mono', weight: 700, size: 11, ls: 4, align: 'center', fill: INK }),
    k.text('KESTREL', W2, 160, { font: 'Bebas Neue', size: 68, ls: 6, align: 'center', fill: INK }),
    k.line(86, 174, 270, 174, { stroke: RUST, sw: 2 }),
    k.text('DESIGN & MOTION', W2, 194, { font: 'Space Mono', weight: 700, size: 11, ls: 4, align: 'center', fill: RUST }),
  ] });

  // 12 flight path
  defs.push({ cap: 'Flight path', bg: lin([INK2, '#0d1727'], 60), ink: CREAM, dark: true, f: (k) => [
    k.ellipse(W2, 118, 120, 52, { stroke: '#ffffff', sw: 1, opacity: 0.12, rot: -12 }),
    k.ellipse(W2, 118, 86, 32, { stroke: '#ffffff', sw: 1, opacity: 0.18, rot: -12 }),
    k.path('M56 160 C110 60 170 180 240 100 C262 76 290 66 304 62', { stroke: AMBER, sw: 4, cap: 'round', join: 'round', dash: [0.1, 9], end: 'arrow', as: 0.6, name: 'Flight path' }),
    k.circle(56, 160, 7, { fill: RUST, stroke: CREAM, sw: 2 }),
    k.circle(240, 100, 3.5, { fill: CREAM }),
    k.text('KESTREL', W2, 220, { font: 'Inter', weight: 800, size: 22, ls: 10, align: 'center', fill: CREAM }),
    k.text('GO BEYOND THE FRAME', W2, 242, { font: 'Space Mono', size: 9, ls: 4, align: 'center', fill: AMBER }),
  ] });

  defs.forEach((d, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const tx = X0 + col * (TW + GX), ty = Y0 + row * (TH + GY);
    const k = K(tx, ty, 1);
    const num = String(i + 1).padStart(2, '0');
    const dark = d.dark || d.bg === INK || d.bg === RUST;
    tiles.push(rect(tx, ty, TW, TH, { r: 14, fill: d.bg, shadow: { dx: 0, dy: 6, b: 16, c: '#3b3220', a: 0.14 }, name: `Tile ${num}` }));
    caps.push(text(`${num} — ${d.cap}`, tx + 18, ty + 28, { font: 'Space Mono', size: 11, ls: 0.5, fill: dark ? '#e8e2d4' : CAP, opacity: dark ? 0.8 : 1, name: `Caption ${num}` }));
    marks.push(group(d.f(k).filter(Boolean), { name: `${num} ${d.cap}` }));
    if (d.chosen) {
      caps.push(
        rect(tx - 5, ty - 5, TW + 10, TH + 10, { r: 18, stroke: RUST, sw: 2.5, dash: [8, 6], cap: 'round', name: 'Shortlist ring' }),
        rect(tx + TW - 104, ty + 14, 90, 22, { r: 11, fill: RUST, name: 'Chosen pill' }),
        text('CHOSEN', tx + TW - 59, ty + 29, { font: 'Space Mono', weight: 700, size: 10.5, ls: 2, align: 'center', fill: '#fff', name: 'Chosen label' }),
      );
    }
  });

  // footer notes
  notes.push(
    text('All marks are original concept art for a fictional studio. Colour: ink, rust, amber.', 60, 1066, { font: 'Space Mono', size: 11, fill: CAP, name: 'Footnote' }),
    text('Sheet 1 / 2', W - 60, 1066, { font: 'Space Mono', size: 11, align: 'right', fill: CAP, name: 'Page' }),
  );


  /* ================= ARTBOARD 2 ================= */
  const fx = final.x, fy = final.y;
  const f = K(fx, fy, 1);
  const fbg = [], hero = [], vars = [], pal = [], guides = [];
  fbg.push(
    rect(fx, fy, 1200, 800, { fill: '#0f1826', name: 'Midnight' }),
    circle(fx + 400, fy + 300, 420, { fill: rad([[0, '#1d3354', 0.9], [1, '#0f1826', 0]]), name: 'Vignette glow' }),
    f.text('THE CHOSEN MARK', 60, 72, { font: 'Bebas Neue', size: 46, ls: 4, fill: CREAM, name: 'Title' }),
    f.text('Wing K: a letter, a bird in flight, a direction of travel.', 62, 102, { font: 'Playfair Display', italic: true, size: 16, fill: '#9fb0c6', name: 'Subtitle' }),
    f.text('SHEET 2 / 2   CONCEPT 02', 1140, 70, { font: 'Space Mono', size: 11, ls: 1.5, align: 'right', fill: '#7e8fa8', name: 'Meta' }),
    f.line(60, 120, 1140, 120, { stroke: '#2a3e5c', sw: 1, name: 'Rule' }),
  );

  // hero card
  hero.push(
    f.rect(60, 136, 660, 424, { r: 18, fill: rad(['#1f3556', '#111c2e'], 0.5, 0.45, 0.75), stroke: '#2a3e5c', sw: 1.5, shadow: { dy: 14, b: 30, a: 0.45 }, name: 'Hero card' }),
    clipGroup([
      f.circle(390, 300, 150, { stroke: '#ffffff', sw: 1, opacity: 0.09, name: 'Ring 1' }),
      f.circle(390, 300, 210, { stroke: '#ffffff', sw: 1, opacity: 0.07, name: 'Ring 2' }),
      f.circle(390, 300, 270, { stroke: '#ffffff', sw: 1, opacity: 0.05, name: 'Ring 3' }),
    ], f.rect(60, 136, 660, 424, { r: 18 }), { name: 'Orbit rings (clipped)' }),
    group([markK(fx + 390, fy + 280, 190, { stem: CREAM, eye: INK })], { name: 'Hero mark', shadow: { dx: 0, dy: 16, b: 30, c: '#000000', a: 0.4 } }),
    f.text('KESTREL', 390 + 9, 436, { font: 'Inter', weight: 700, size: 46, ls: 18, align: 'center', fill: CREAM, name: 'Wordmark' }),
    f.text('STUDIO', 390 + 6, 474, { font: 'Space Mono', size: 17, ls: 14, align: 'center', fill: AMBER, name: 'Descriptor' }),
  );
  // clear-space guides
  guides.push(
    f.rect(158, 168, 464, 340, { stroke: '#6fb7d9', sw: 1.2, dash: [5, 5], name: 'Clear-space boundary' }),
    f.rect(158, 168, 36, 36, { fill: '#6fb7d9', opacity: 0.18, name: 'x unit' }),
    f.text('x', 176, 193, { font: 'Space Mono', size: 15, weight: 700, align: 'center', fill: '#9fd6ef', name: 'x label' }),
    f.line(158, 532, 622, 532, { stroke: '#6fb7d9', sw: 1.2, start: 'bar', end: 'bar', as: 0.7, name: 'Width dimension' }),
    f.text('CLEAR SPACE = STEM WIDTH x 2', 390, 550, { font: 'Space Mono', size: 10, ls: 2, align: 'center', fill: '#6fb7d9', name: 'Guide caption' }),
    f.line(120, 300, 172, 300, { stroke: '#6fb7d9', sw: 1.2, end: 'arrow', as: 0.7, name: 'Margin arrow' }),
  );

  // variation cards
  const cardH = 128, cardGap = 20;
  const cards = [
    { y: 136, bg: '#16233a', tag: 'A   ON MIDNIGHT', stroke: '#2a3e5c', mark: { stem: CREAM, eye: INK }, ink: CREAM, sub: AMBER },
    { y: 136 + cardH + cardGap, bg: lin([RUST, '#b9431b'], 60), tag: 'B   ON BRAND RUST', mark: { stem: INK, wingA: CREAM, wingB: '#ffffff', tail: CREAM, eye: CREAM }, ink: '#ffffff', sub: INK },
    { y: 136 + (cardH + cardGap) * 2, bg: CREAM, tag: 'C   MONO', mark: { stem: INK, wingA: INK, wingB: INK, tail: INK, eye: CREAM }, ink: INK, sub: INK },
  ];
  cards.forEach((c, i) => {
    const cy = c.y + cardH / 2;
    vars.push(group([
      f.rect(750, c.y, 390, cardH, { r: 16, fill: c.bg, stroke: c.stroke, sw: 1.5, shadow: { dy: 8, b: 20, a: 0.35 }, name: 'Card' }),
      markK(fx + 812, fy + cy + 4, 70, c.mark),
      f.text('KESTREL', 862, cy + 6, { font: 'Inter', weight: 700, size: 29, ls: 9, fill: c.ink, name: 'Wordmark' }),
      f.text('STUDIO', 864, cy + 28, { font: 'Space Mono', size: 12, ls: 9, fill: c.sub, name: 'Descriptor' }),
      f.text(c.tag, 770, c.y + 26, { font: 'Space Mono', size: 9.5, ls: 2, fill: c.ink, opacity: 0.6, name: 'Tag' }),
    ], { name: `Variation ${'ABC'[i]}` }));
  });

  // palette strip
  const sw = [
    ['Ink Navy', INK, '#17243A'], ['Kestrel Rust', RUST, '#D9582B'], ['Amber', AMBER, '#F2A93B'], ['Mist', MIST, '#CFD9DE'], ['Cream', CREAM, '#F6F1E7'],
  ];
  pal.push(f.text('PALETTE', 60, 592, { font: 'Space Mono', size: 11, ls: 4, fill: '#7e8fa8', name: 'Palette label' }),
    f.line(140, 588, 1140, 588, { stroke: '#2a3e5c', sw: 1, name: 'Palette rule' }));
  sw.forEach(([name, col, hex], i) => {
    const x = 60 + i * 220;
    pal.push(group([
      f.rect(x, 606, 200, 80, { r: 12, fill: i === 1 ? lin([RUST, '#e2703a'], 45) : col, stroke: i === 0 ? '#3a5073' : undefined, sw: 1.5, name: 'Chip' }),
      f.text(name, x + 2, 714, { font: 'Inter', weight: 600, size: 14, fill: CREAM, name: 'Name' }),
      f.text(hex, x + 2, 734, { font: 'Space Mono', size: 12, fill: '#9fb0c6', name: 'Hex' }),
    ], { name: `Swatch ${name}` }));
  });
  pal.push(f.text('Typeface pairing: Inter Bold (wordmark) + Space Mono (descriptor)', 60, 776, { font: 'Space Mono', size: 10.5, fill: '#5f718b', name: 'Footnote' }));

  return doc('Kestrel Studio Logo Sheet', [sheet, final], [
    layer('Backdrop', [...bg, ...fbg]),
    layer('Tiles', tiles),
    layer('Marks', marks),
    layer('Captions', caps),
    layer('Chosen: hero', hero),
    layer('Chosen: variations', vars),
    layer('Chosen: palette', pal),
    layer('Guides', guides),
    layer('Notes', notes),
  ]);
}
