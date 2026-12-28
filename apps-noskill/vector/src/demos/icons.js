// Demo 3 - "Floe Icons": 32 original UI icons on a 48px grid, 2.5px round-cap outline style.
import { doc, artboard, layer, rect, circle, path, text, group, lin, rad, line } from '../lib/build.js';

export const meta = {
  title: 'Icon Set',
  blurb: '32 original UI icons on a 48px grid with a consistent 2.5px round outline style, a gradient-chip variant and a style guide.',
};

/* ---------- path helpers (all icon data is absolute, authored on a 48x48 grid) ---------- */
const ARGN = { M: 2, L: 2, T: 2, C: 6, S: 4, Q: 4, A: 7, H: 1, V: 1, Z: 0 };
const f = (n) => +n.toFixed(2);
/** scale + translate absolute svg path data */
function xf(d, x, y, s) {
  return d.replace(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/g, (_, c, args) => {
    const nums = (args.match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
    const out = [];
    const n = ARGN[c];
    for (let i = 0; i < nums.length; i += n || 1) {
      const a = nums.slice(i, i + n);
      if (c === 'H') out.push(f(x + a[0] * s));
      else if (c === 'V') out.push(f(y + a[0] * s));
      else if (c === 'A') out.push(f(a[0] * s), f(a[1] * s), a[2], a[3], a[4], f(x + a[5] * s), f(y + a[6] * s));
      else for (let k = 0; k < a.length; k += 2) out.push(f(x + a[k] * s), f(y + a[k + 1] * s));
    }
    return c + out.join(' ') + ' ';
  });
}
const C = (cx, cy, r) => `M${cx - r} ${cy} A${r} ${r} 0 1 1 ${cx + r} ${cy} A${r} ${r} 0 1 1 ${cx - r} ${cy} Z`;
const dot = (x, y) => `M${x} ${y} H${x + 0.1}`;
const pt = (cx, cy, r, a) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)];
const P2 = ([x, y]) => `${f(x)} ${f(y)}`;

function starD() {
  const pts = [];
  for (let i = 0; i < 10; i++) pts.push(pt(24, 25, i % 2 ? 8.2 : 18, -90 + i * 36));
  return 'M' + pts.map(P2).join(' L') + ' Z';
}
function sunRays() {
  let d = '';
  for (let i = 0; i < 8; i++) d += `M${P2(pt(24, 24, 14.5, i * 45))} L${P2(pt(24, 24, 19.5, i * 45))} `;
  return d;
}
function gearD() {
  const pts = [];
  for (let k = 0; k < 8; k++) {
    const b = k * 45;
    pts.push(pt(24, 24, 13.5, b - 15), pt(24, 24, 18, b - 9), pt(24, 24, 18, b + 9), pt(24, 24, 13.5, b + 15));
  }
  return 'M' + pts.map(P2).join(' L') + ' Z';
}
function flakeD() {
  let d = '';
  for (let i = 0; i < 6; i++) {
    const a = i * 60;
    d += `M24 24 L${P2(pt(24, 24, 18.5, a))} `;
    const m = pt(24, 24, 11.5, a);
    d += `M${P2(pt(m[0], m[1], 5, a - 55))} L${P2(m)} L${P2(pt(m[0], m[1], 5, a + 55))} `;
  }
  return d;
}

/* ---------- the icons: [name, [path parts]]; a leading '*' marks a part that takes a fill in duotone style ---------- */
const ICONS = [
  ['home', ['*M9 21 L24 8 L39 21 V37 Q39 40 36 40 H12 Q9 40 9 37 Z', 'M20 40 V30 H28 V40']],
  ['search', ['*' + C(21, 21, 12.5), 'M30.5 30.5 L40 40']],
  ['heart', ['*M24 40 C10 30 6 24 6 17 C6 11 10 8 15 8 C19 8 22 10 24 14 C26 10 29 8 33 8 C38 8 42 11 42 17 C42 24 38 30 24 40 Z']],
  ['star', ['*' + starD()]],
  ['bell', ['*M11 34 C14 31 14 27 14 21 C14 14 18 9 24 9 C30 9 34 14 34 21 C34 27 34 31 37 34 Z', 'M24 9 V6', 'M20 39 Q24 43 28 39']],
  ['camera', ['*M6 16 Q6 13 9 13 H15 L18 8 H30 L33 13 H39 Q42 13 42 16 V35 Q42 39 38 39 H10 Q6 39 6 35 Z', C(24, 25, 7), dot(36, 19)]],
  ['cloud', ['*M14 37 C9 37 6 33.500 6 29.500 C6 25.500 9 22.500 13 22.200 C14 15.500 19 11 25 11 C31 11 35.500 15 36.500 21 C40.500 21.600 43 25 43 29 C43 33.500 39.500 37 35 37 Z']],
  ['sun', ['*' + C(24, 24, 8), sunRays()]],
  ['moon', ['*M39 29.500 A16 16 0 1 1 16 10.100 A18 18 0 0 0 39 29.500 Z', 'M37 7 V13 M34 10 H40']],
  ['mail', ['*M8 11 H40 Q43 11 43 14 V34 Q43 37 40 37 H8 Q5 37 5 34 V14 Q5 11 8 11 Z', 'M7 15 L24 27 L41 15']],
  ['chat', ['*M9 9 H39 Q43 9 43 13 V28 Q43 32 39 32 H25 L16 40 V32 H9 Q5 32 5 28 V13 Q5 9 9 9 Z', dot(15, 20.500), dot(24, 20.500), dot(33, 20.500)]],
  ['lock', ['*M10 21 H38 Q40 21 40 23 V38 Q40 40 38 40 H10 Q8 40 8 38 V23 Q8 21 10 21 Z', 'M15 21 V15 A9 9 0 0 1 33 15 V21', 'M24 28 V33']],
  ['key', ['*' + C(15, 33, 8), 'M20.500 27.500 L40 8', 'M33 15 L38 20', 'M27.500 20.500 L31.500 24.500']],
  ['gear', ['*' + gearD(), C(24, 24, 6)]],
  ['pin', ['*M24 42 C24 42 10 30 10 19 A14 14 0 0 1 38 19 C38 30 24 42 24 42 Z', C(24, 19, 5)]],
  ['calendar', ['*M8 11 H40 Q42 11 42 13 V38 Q42 40 40 40 H8 Q6 40 6 38 V13 Q6 11 8 11 Z', 'M6 21 H42', 'M16 6 V14 M32 6 V14', dot(15, 29), dot(24, 29), dot(33, 29), dot(15, 35), dot(24, 35)]],
  ['clock', ['*' + C(24, 24, 18), 'M24 13 V24 L31 28']],
  ['folder', ['*M6 14 Q6 10 10 10 H19 L23 15 H38 Q42 15 42 19 V35 Q42 39 38 39 H10 Q6 39 6 35 Z']],
  ['file', ['*M12 6 H28 L38 16 V40 Q38 42 36 42 H12 Q10 42 10 40 V8 Q10 6 12 6 Z', 'M28 6 V16 H38', 'M16 26 H32 M16 33 H27']],
  ['download', ['M8 30 V38 Q8 40 10 40 H38 Q40 40 40 38 V30', 'M24 8 V31 M15 22 L24 31 L33 22']],
  ['upload', ['M8 30 V38 Q8 40 10 40 H38 Q40 40 40 38 V30', 'M24 32 V9 M15 18 L24 9 L33 18']],
  ['trash', ['M7 12 H41', 'M18 12 V8 Q18 7 19 7 H29 Q30 7 30 8 V12', '*M11 12 L13 39 Q13 41 15 41 H33 Q35 41 35 39 L37 12', 'M20 20 V33 M28 20 V33']],
  ['pencil', ['*M31 8 L40 17 L16 41 L6 42 L7 32 Z', 'M25 14 L34 23', 'M7 32 L16 41']],
  ['bookmark', ['*M13 6 H35 Q37 6 37 8 V41 L24 32 L11 41 V8 Q11 6 13 6 Z']],
  ['bag', ['*M9 16 H39 L41 38 Q41 41 38 41 H10 Q7 41 7 38 Z', 'M17 21 V13 A7 7 0 0 1 31 13 V21']],
  ['play', ['*M15 9 L38 24 L15 39 Z']],
  ['pause', ['*M13 10 H20 V38 H13 Z', '*M28 10 H35 V38 H28 Z']],
  ['wifi', ['M6 19 A26 26 0 0 1 42 19', 'M12 26 A17 17 0 0 1 36 26', 'M18 33 A8 8 0 0 1 30 33', dot(24, 40)]],
  ['battery', ['*M7 14 H35 Q38 14 38 17 V31 Q38 34 35 34 H7 Q4 34 4 31 V17 Q4 14 7 14 Z', 'M43 21 V27', 'M11 21 V27 M17 21 V27 M23 21 V27']],
  ['music', ['M18 35 V10 L38 6 V31', '*' + C(13, 35, 5), '*' + C(33, 31, 5)]],
  ['leaf', ['*M10 38 C8 20 20 8 40 8 C40 28 30 40 10 38 Z', 'M6 42 C14 32 20 26 30 18']],
  ['snowflake', [flakeD()]],
];

/** icon(parts, x, y, o) -> group of paths; o: s (scale), c stroke colour, fillc (fill for '*' parts), fo (fill opacity), name */
function icon(parts, x, y, o = {}) {
  const s = o.s || 1;
  const kids = parts.map((p, i) => {
    const filled = p[0] === '*';
    const d = xf(filled ? p.slice(1) : p, x, y, s);
    return path(d, {
      stroke: o.c || '#1d2748', sw: 2.5 * s * (o.k || 1), cap: 'round', join: 'round',
      ...(filled && o.fillc ? { fill: o.fillc } : {}), ...(filled && o.fo != null ? { opacity: 1 } : {}),
      name: i === 0 ? 'Glyph' : 'Detail ' + i,
    });
  });
  return group(kids, { name: o.name || 'Icon' });
}

const TILE = [
  ['#ff7a59', '#ff3d81'], ['#ffb347', '#ff6a3d'], ['#38d996', '#0ea5a4'], ['#4cc9ff', '#3b6bff'],
  ['#9b7bff', '#5a3dff'], ['#ff6ec7', '#a23dff'], ['#ffd44d', '#ff9a1f'], ['#43e0c3', '#2a8cff'],
];
const COLS = 8;

function board1() {
  const ab = artboard('Icon Set - Outline', 0, 0, 1400, 900, '#f3f5fb');
  const bg = [rect(0, 0, 1400, 900, { fill: lin(['#f8f9fd', '#eceff8'], 90), name: 'Background' })];
  const blob = [
    circle(1250, 70, 220, { fill: rad([[0, '#b9c6ff', 0.55], [1, '#b9c6ff', 0]]), name: 'Glow Blue' }),
    circle(90, 880, 260, { fill: rad([[0, '#ffc7b5', 0.5], [1, '#ffc7b5', 0]]), name: 'Glow Peach' }),
  ];
  const head = group([
    text('Floe Icons', 60, 82, { font: 'Playfair Display', weight: 700, size: 46, fill: '#18214a', name: 'Title' }),
    text('32 ORIGINAL UI GLYPHS  /  48PX GRID  /  2.5PX ROUND STROKE', 62, 112, { font: 'Space Mono', size: 12.5, fill: '#6b7597', ls: 1.6, name: 'Subtitle' }),
    rect(1180, 56, 160, 44, { r: 22, fill: '#18214a', name: 'Badge' }),
    text('v1.0 outline', 1260, 84, { font: 'Space Mono', size: 13, weight: 700, fill: '#ffffff', align: 'center', name: 'Badge Label' }),
  ], { name: 'Header' });
  const cw = 160, ch = 158, x0 = 60, y0 = 150;
  const cards = [], glyphs = [], labels = [];
  ICONS.forEach(([name, parts], i) => {
    const cx = x0 + (i % COLS) * cw, cy = y0 + Math.floor(i / COLS) * (ch + 6);
    cards.push(rect(cx + 6, cy, cw - 12, ch, { r: 18, fill: '#ffffff', stroke: '#e3e7f3', sw: 1, shadow: { dy: 6, b: 16, c: '#2a3a8a', a: 0.07 }, name: 'Card ' + name }));
    glyphs.push(icon(parts, cx + cw / 2 - 36, cy + 28, { s: 1.5, c: '#1d2748', name: 'Icon / ' + name }));
    labels.push(text(name, cx + cw / 2, cy + 132, { font: 'Space Mono', size: 12, fill: '#4b5578', align: 'center', name: 'Label ' + name }));
    labels.push(text(String(i + 1).padStart(2, '0'), cx + 20, cy + 26, { font: 'Space Mono', size: 10, fill: '#a4acc6', name: 'Index ' + (i + 1) }));
  });
  const foot = text('Drawn with round caps and round joins. Accent-free by design: colour comes from context.', 60, 872, { font: 'Inter', size: 13, fill: '#7d86a6', name: 'Footnote' });
  return [ab, [layer('Background', [...bg, ...blob]), layer('Header', [head]), layer('Cards', cards), layer('Glyphs', glyphs), layer('Labels', [...labels, foot])]];
}

function board2() {
  const ab = artboard('Icon Set - Gradient Chips', 1500, 0, 1400, 900, '#0f1226');
  const X = 1500;
  const bg = [
    rect(X, 0, 1400, 900, { fill: lin(['#171b3a', '#0b0d1c'], 90), name: 'Background' }),
    circle(X + 200, 120, 300, { fill: rad([[0, '#5a3dff', 0.35], [1, '#5a3dff', 0]]), name: 'Violet Glow' }),
    circle(X + 1250, 820, 340, { fill: rad([[0, '#ff3d81', 0.28], [1, '#ff3d81', 0]]), name: 'Rose Glow' }),
  ];
  const head = group([
    text('Floe Icons', X + 60, 82, { font: 'Playfair Display', weight: 700, size: 46, fill: '#ffffff', name: 'Title' }),
    text('DUOTONE CHIPS  /  GRADIENT TILES  /  WHITE GLYPHS', X + 62, 112, { font: 'Space Mono', size: 12.5, fill: '#8b93c4', ls: 1.6, name: 'Subtitle' }),
    rect(X + 1160, 56, 180, 44, { r: 22, fill: 'none', stroke: '#8b93c4', sw: 1.5, name: 'Badge' }),
    text('v1.0 filled', X + 1250, 84, { font: 'Space Mono', size: 13, weight: 700, fill: '#ffffff', align: 'center', name: 'Badge Label' }),
  ], { name: 'Header' });
  const cw = 160, x0 = 60, y0 = 172, rh = 178;
  const tiles = [], glyphs = [], labels = [];
  ICONS.forEach(([name, parts], i) => {
    const col = i % COLS, row = Math.floor(i / COLS);
    const tx = X + x0 + col * cw + 24, ty = y0 + row * rh + 6;
    const [a, b] = TILE[(col + row * 3) % TILE.length];
    tiles.push(group([
      rect(tx, ty, 100, 100, { r: 30, fill: lin([a, b], 45), shadow: { dy: 10, b: 22, c: b, a: 0.45 }, name: 'Chip' }),
      rect(tx + 1.5, ty + 1.5, 97, 48, { r: 28.5, fill: lin([[0, '#ffffff', 0.28], [1, '#ffffff', 0]], 90), name: 'Gloss' }),
    ], { name: 'Tile / ' + name }));
    glyphs.push(icon(parts, tx + 50 - 30, ty + 50 - 30, { s: 1.25, c: '#ffffff', fillc: '#ffffff', k: 0.95, name: 'Icon / ' + name }));
    labels.push(text(name, tx + 50, ty + 128, { font: 'Space Mono', size: 12, fill: '#c3c9ee', align: 'center', name: 'Label ' + name }));
  });
  // filled parts are drawn with translucent white to get the duotone look
  glyphs.forEach((g) => g.children.forEach((p) => { if (p.fill) p.fill = { t: 'solid', c: '#ffffff', a: 0.28 }; }));
  return [ab, [layer('Background', bg), layer('Header', [head]), layer('Chips', tiles), layer('Glyphs', glyphs), layer('Labels', labels)]];
}

function board3() {
  const X = 3000;
  const ab = artboard('Style Guide', X, 0, 600, 400, '#fbfaf6');
  const gx = X + 28, gy = 84, S = 6; // enlarged 48-grid: 288 px square
  const grid = [];
  for (let i = 0; i <= 48; i += 2) {
    const major = i % 12 === 0;
    const st = { stroke: major ? '#c9cfe3' : '#e6e9f4', sw: major ? 1 : 0.6, name: 'Grid ' + i };
    grid.push(line(gx + i * S, gy, gx + i * S, gy + 48 * S, st), line(gx, gy + i * S, gx + 48 * S, gy + i * S, st));
  }
  const key = [
    rect(gx + 3 * S, gy + 3 * S, 42 * S, 42 * S, { r: 6, stroke: '#ff5a7a', sw: 1.2, dash: [5, 4], name: 'Live Area 42' }),
    circle(gx + 24 * S, gy + 24 * S, 21 * S, { stroke: '#3b6bff', sw: 1.2, dash: [6, 4], name: 'Keyline Circle' }),
    rect(gx + 6 * S, gy + 6 * S, 36 * S, 36 * S, { r: 4, stroke: '#18a999', sw: 1.2, dash: [2, 4], cap: 'round', name: 'Keyline Square' }),
    line(gx + 24 * S, gy, gx + 24 * S, gy + 48 * S, { stroke: '#ffb347', sw: 1, dash: [8, 4], name: 'Centre V' }),
    line(gx, gy + 24 * S, gx + 48 * S, gy + 24 * S, { stroke: '#ffb347', sw: 1, dash: [8, 4], name: 'Centre H' }),
  ];
  const hero = icon(ICONS[0][1], gx, gy, { s: S, c: '#18214a', fillc: '#ffd9c9', name: 'Hero / home' });
  hero.children.forEach((p) => { if (p.fill) p.fill = { t: 'solid', c: '#ffcfbd', a: 0.55 }; });
  const sx = X + 350;
  const specs = [
    ['Grid', '48 x 48 px', '#3b6bff'],
    ['Stroke', '2.5 px, round cap + join', '#18214a'],
    ['Live area', '42 x 42 px', '#ff5a7a'],
    ['Keylines', 'circle 42 / square 36', '#18a999'],
  ];
  const specNodes = [];
  specs.forEach(([k, v, c], i) => {
    const y = 128 + i * 38;
    specNodes.push(circle(sx + 6, y - 4, 5, { fill: c, name: 'Bullet ' + k }));
    specNodes.push(text(k.toUpperCase(), sx + 22, y, { font: 'Space Mono', size: 10.5, weight: 700, fill: '#7b83a6', ls: 1.2, name: k }));
    specNodes.push(text(v, sx + 22, y + 15, { font: 'Inter', size: 13, weight: 600, fill: '#18214a', name: k + ' Value' }));
  });
  const sizes = [[1, '48'], [0.75, '36'], [0.5, '24']];
  const sizeNodes = [text('SCALES', sx, 300, { font: 'Space Mono', size: 10.5, weight: 700, fill: '#7b83a6', ls: 1.2, name: 'Scales Heading' })];
  let px = sx;
  sizes.forEach(([s, lab], i) => {
    sizeNodes.push(rect(px - 4, 312, 48 * s + 8, 48 * s + 8, { r: 8, fill: '#ffffff', stroke: '#e4e6f0', name: 'Size Tile ' + lab }));
    sizeNodes.push(icon(ICONS[i === 0 ? 7 : i === 1 ? 2 : 17][1], px, 316, { s, c: '#18214a', name: 'Size ' + lab }));
    sizeNodes.push(text(lab, px + 24 * s, 312 + 48 * s + 22, { font: 'Space Mono', size: 10, fill: '#7b83a6', align: 'center', name: 'Size Label ' + lab }));
    px += 48 * s + 30;
  });
  const callout = group([
    line(X + 322, 86, X + 228, 160, { stroke: '#ff5a7a', sw: 1.4, cap: 'round', end: 'arrow', dash: [4, 3], name: 'Leader' }),
    text('2.5 px', X + 296, 78, { font: 'Caveat', size: 24, weight: 700, fill: '#ff5a7a', name: 'Callout' }),
  ], { name: 'Annotation' });
  const title = group([
    text('Style guide', X + 28, 44, { font: 'Playfair Display', weight: 700, size: 28, fill: '#18214a', name: 'Title' }),
    text('48PX GRID / 2.5PX STROKE / ROUND CAPS', X + 29, 64, { font: 'Space Mono', size: 10, fill: '#7b83a6', ls: 1.2, name: 'Subtitle' }),
  ], { name: 'Header' });
  return [ab, [
    layer('Background', [rect(X, 0, 600, 400, { fill: '#fbfaf6', name: 'Paper' }), rect(gx, gy, 48 * S, 48 * S, { fill: '#ffffff', stroke: '#c9cfe3', sw: 1, shadow: { dy: 4, b: 14, a: 0.08 }, name: 'Grid Plate' })]),
    layer('Grid', grid), layer('Keylines', key), layer('Hero Icon', [hero]),
    layer('Specs', [title, ...specNodes, ...sizeNodes, callout]),
  ]];
}

export default function build() {
  const parts = [board1(), board2(), board3()];
  const names = [['Background', 'Header', 'Cards', 'Glyphs', 'Labels'], ['Background', 'Header', 'Chips', 'Glyphs', 'Labels'], null];
  // merge per-board layers into document layers, keeping names unique per board for a tidy Layers panel
  const layers = [];
  parts.forEach(([, ls], bi) => ls.forEach((l) => { l.name = ['Outline', 'Chips', 'Guide'][bi] + ' / ' + l.name; layers.push(l); }));
  void names;
  return doc('Floe Icons', parts.map((p) => p[0]), layers);
}
