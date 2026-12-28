// Demo 4 - "Polar Twilight": a layered Antarctic twilight illustration (landscape + portrait crop of the same art).
import { doc, artboard, layer, rect, circle, ellipse, star, path, poly, line, text, group, clipGroup, lin, rad } from '../lib/build.js';

export const meta = {
  title: 'Illustrated Scene',
  blurb: 'A polar twilight: aurora ribbons, faceted glaciers, drifting floes, reflections and a penguin colony - with a portrait crop of the same art.',
};

const HZ = 650; // horizon / waterline
const f2 = (n) => +n.toFixed(1);

/** transform absolute path data (M L C S Q Z only) with the affine matrix [a b c d e f] */
function tp(d, m) {
  const [a, b, c, dd, e, f] = m;
  return d.replace(/([MLCSQZ])([^MLCSQZ]*)/g, (_, cmd, args) => {
    const n = (args.match(/-?\d*\.?\d+/g) || []).map(Number);
    const out = [];
    for (let i = 0; i < n.length; i += 2) out.push(f2(a * n[i] + c * n[i + 1] + e), f2(b * n[i] + dd * n[i + 1] + f));
    return cmd + out.join(' ') + ' ';
  });
}
const cd = (cx, cy, r, ry = r) => {
  const k = 0.5523;
  return `M${cx - r} ${cy} C${cx - r} ${cy - ry * k} ${cx - r * k} ${cy - ry} ${cx} ${cy - ry} C${cx + r * k} ${cy - ry} ${cx + r} ${cy - ry * k} ${cx + r} ${cy} C${cx + r} ${cy + ry * k} ${cx + r * k} ${cy + ry} ${cx} ${cy + ry} C${cx - r * k} ${cy + ry} ${cx - r} ${cy + ry * k} ${cx - r} ${cy} Z`;
};
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** smooth closed ribbon between two height functions (catmull-rom -> cubic beziers) */
function ribbonD(topFn, botFn, xa, xb, step = 40) {
  const top = [], bot = [];
  for (let x = xa; x <= xb + 0.1; x += step) { top.push([x, topFn(x)]); bot.push([x, botFn(x)]); }
  bot.reverse();
  const curve = (pts) => {
    let d = '';
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      d += `C${f2(p1[0] + (p2[0] - p0[0]) / 6)} ${f2(p1[1] + (p2[1] - p0[1]) / 6)} ${f2(p2[0] - (p3[0] - p1[0]) / 6)} ${f2(p2[1] - (p3[1] - p1[1]) / 6)} ${f2(p2[0])} ${f2(p2[1])} `;
    }
    return d;
  };
  return `M${f2(top[0][0])} ${f2(top[0][1])} ${curve(top)}L${f2(bot[0][0])} ${f2(bot[0][1])} ${curve(bot)}Z`;
}

/* ------------------------------ geometry constants ------------------------------ */
const FAR = 'M-20 660 L-20 520 C40 500 90 470 150 440 L210 400 L250 430 C300 410 340 440 380 460 L450 420 L520 380 L590 440 C620 400 660 380 700 372 L760 410 L830 350 L890 420 L940 400 C980 440 1010 450 1060 420 L1130 380 L1200 440 L1260 470 C1320 450 1380 480 1440 500 L1520 460 L1620 500 L1620 660 Z';
const MID = 'M-20 660 L-20 540 C60 520 120 500 190 450 L290 380 L330 410 L390 360 L470 300 L540 380 L580 360 C650 410 700 470 790 500 C850 520 900 520 960 480 L1040 400 L1120 330 L1190 250 L1260 330 L1310 300 L1400 400 C1450 440 1520 470 1620 480 L1620 660 Z';
const LIT = [
  'M470 300 L390 360 L430 372 L412 420 L455 395 L470 450 L486 360 Z',
  'M1190 250 L1120 330 L1040 400 L1085 410 L1070 450 L1130 420 L1150 470 L1190 330 Z',
  'M290 380 L190 450 L240 452 L230 500 L282 470 L300 420 Z',
];
const SHADE = [
  'M470 300 L540 380 L575 362 L610 400 L520 470 L480 380 Z',
  'M1190 250 L1260 330 L1310 300 L1360 360 L1300 400 L1280 470 L1230 400 L1200 330 Z',
  'M1310 300 L1400 400 L1450 440 L1380 470 L1340 400 Z',
];
const SNOW = [
  'M470 300 L430 330 L446 326 L458 344 L472 326 L488 346 L500 334 L505 340 Z',
  'M1190 250 L1155 290 L1172 286 L1186 306 L1202 286 L1215 300 L1225 290 Z',
];
const TONGUE = 'M1230 470 C1300 480 1350 520 1420 560 L1330 655 L1180 655 C1210 590 1200 520 1230 470 Z';
const CLIFF_R = 'M1130 656 L1130 604 L1152 596 L1192 600 L1232 584 L1292 588 L1342 572 L1422 578 L1472 564 L1542 570 L1620 560 L1620 656 Z';
const CLIFF_L = 'M-20 656 L-20 612 L30 606 L70 612 L120 598 L180 604 L236 616 L300 612 L330 656 Z';
const SHELF_TOP = 'M330 835 C380 795 470 780 560 786 C640 746 760 736 850 752 C960 730 1090 738 1170 772 C1260 782 1340 802 1384 838 C1300 866 1200 876 1100 878 C980 890 800 896 680 886 C560 892 430 878 330 835 Z';
const SHELF_SIDE = 'M330 835 C430 878 560 892 680 886 C800 896 980 890 1100 878 C1200 876 1300 866 1384 838 L1376 882 C1300 924 1200 942 1090 948 C960 964 800 960 690 950 C560 950 430 930 340 884 Z';

const PEN = {
  body: 'M0 -152 C-34 -152 -54 -120 -56 -82 C-58 -44 -52 -16 -38 -5 C-20 5 20 5 38 -5 C52 -16 58 -44 56 -82 C54 -120 34 -152 0 -152 Z',
  belly: 'M0 -102 C-26 -102 -41 -82 -42 -58 C-43 -34 -35 -14 -22 -7 C-10 -2 10 -2 22 -7 C35 -14 43 -34 42 -58 C41 -82 26 -102 0 -102 Z',
  wing: 'M-50 -98 C-68 -84 -76 -54 -70 -30 C-66 -20 -56 -26 -54 -38 C-50 -58 -47 -78 -44 -96 Z',
  foot: 'M-8 -3 C-18 -7 -36 -4 -40 4 C-38 11 -22 11 -8 7 Z',
  ear: 'M-34 -134 C-43 -124 -43 -108 -36 -98 C-30 -106 -28 -122 -34 -134 Z',
  rim: 'M-52 -112 C-57 -80 -55 -42 -41 -12 C-47 -42 -49 -80 -44 -118 Z',
  sheen: 'M-28 -146 C-18 -152 -6 -153 4 -152 C-10 -150 -22 -144 -30 -134 Z',
  beak: 'M-9 -119 C-6 -126 6 -126 9 -119 C7 -108 3 -101 0 -98 C-3 -101 -7 -108 -9 -119 Z',
  mouth: 'M-7 -117 C-3 -115 3 -115 7 -117 L7 -116.5 C3 -114 -3 -114 -7 -116.5 Z',
  scarf: 'M-44 -96 C-22 -86 22 -86 44 -96 L46 -83 C24 -72 -24 -72 -46 -83 Z',
  tail: 'M20 -80 C26 -66 34 -52 38 -38 L28 -34 C24 -48 16 -62 10 -76 Z',
  tuft: 'M-7 -150 C-10 -162 -2 -166 0 -157 C2 -166 10 -162 7 -150 Z',
};

export default function build() {
  const views = [
    { name: 'Landscape', ab: artboard('Illustrated Scene', 0, 0, 1600, 1000, '#0b1030'), x0: 0, x1: 1600 },
    { name: 'Portrait', ab: artboard('Portrait Crop', 1800, 0, 800, 1000, '#0b1030'), x0: 540, x1: 1340, portrait: true },
  ];
  const L = { Sky: [], Aurora: [], Mountains: [], Water: [], Ice: [], Penguins: [], 'Foreground FX': [], Title: [] };
  views.forEach((v) => {
    const r = scene(v);
    for (const k in L) L[k].push(...r[k]);
  });
  return doc('Polar Twilight', views.map((v) => v.ab), Object.keys(L).map((k) => layer(k, L[k])));
}

function scene(view) {
  const { ab, x0, x1 } = view;
  const T = ab.x - x0;
  const vis = (x, pad = 30) => x >= x0 - pad && x <= x1 + pad;
  const M0 = [1, 0, 0, 1, T, 0];
  const P = (d, o) => path(tp(d, M0), o);
  const PM = (d, m, o) => path(tp(d, m), o);
  const REFL = [1, 0, 0, -0.7, T, HZ * 1.7];
  const vr = () => rect(ab.x, 0, ab.w, ab.h, { fill: '#000000' });
  const wrap = (kids, name, o = {}) => clipGroup(kids, vr(), { name: `${name} - ${view.name}`, ...o });
  const waterClip = () => rect(ab.x, HZ, ab.w, ab.h - HZ, { fill: '#000000' });
  const R = rng(7);
  const out = { Sky: [], Aurora: [], Mountains: [], Water: [], Ice: [], Penguins: [], 'Foreground FX': [], Title: [] };

  /* ================= SKY ================= */
  const sky = [
    rect(ab.x, 0, ab.w, HZ + 10, { fill: lin([[0, '#040922'], [0.4, '#0f1a52'], [0.7, '#2f3b8a'], [0.88, '#8a5fa8'], [1, '#f2a3a6']], 90), name: 'Sky Gradient' }),
    ellipse(800 + T, HZ - 20, 980, 250, { fill: rad([[0, '#ffcf9c', 0.75], [0.4, '#ff8fa0', 0.4], [1, '#c26ab0', 0]]), name: 'Horizon Glow' }),
    ellipse(900 + T, HZ - 10, 420, 90, { fill: rad([[0, '#fff0c4', 0.7], [1, '#ffd19c', 0]]), blur: 6, name: 'Sun Afterglow' }),
  ];
  const stars = [], sparkles = [];
  for (let i = 0; i < 70; i++) {
    const x = R() * 1600, y = Math.pow(R(), 1.35) * 470, s = 0.5 + R() * 1.4, a = 0.35 + R() * 0.65, tint = R();
    if (!vis(x) || (i % 3 === 0 && view.portrait)) continue;
    stars.push(circle(x + T, y, s, { fill: tint < 0.2 ? '#ffd9c2' : tint < 0.45 ? '#c7d7ff' : '#ffffff', opacity: a * (1 - y / 560), name: 'Star' }));
  }
  [[120, 60, 7], [380, 200, 6], [700, 48, 8], [980, 130, 6], [1330, 70, 9], [1500, 210, 6], [560, 140, 5]].forEach(([x, y, s]) => {
    if (vis(x)) sparkles.push(star(x + T, y, s, 4, 0.2, { fill: '#ffffff', opacity: 0.9, shadow: { dx: 0, dy: 0, b: 8, c: '#bcd0ff', a: 0.9 }, name: 'Sparkle' }));
  });
  const moon = [];
  if (vis(190, 160)) {
    moon.push(circle(190 + T, 130, 130, { fill: rad([[0, '#dfe8ff', 0.5], [0.4, '#9fb4ff', 0.18], [1, '#9fb4ff', 0]]), name: 'Moon Halo' }));
    moon.push(circle(190 + T, 130, 36, { fill: rad([[0, '#ffffff'], [0.7, '#eef2ff'], [1, '#c8d3f6']], 0.38, 0.35, 0.75), name: 'Moon Disc' }));
    moon.push(circle(178 + T, 120, 8, { fill: '#b9c5ee', opacity: 0.45, name: 'Crater' }));
    moon.push(circle(204 + T, 142, 6, { fill: '#b9c5ee', opacity: 0.4, name: 'Crater' }));
    moon.push(circle(200 + T, 112, 4, { fill: '#b9c5ee', opacity: 0.4, name: 'Crater' }));
  }
  out.Sky.push(wrap([...sky, group(stars, { name: 'Stars' }), group(sparkles, { name: 'Sparkles' }), group(moon, { name: 'Moon' })], 'Sky'));

  /* ================= AURORA ================= */
  const env = (x, a, b) => Math.pow(Math.max(0, Math.sin((Math.PI * (x - a)) / (b - a))), 0.7);
  const bands = [
    { a: 280, b: 1580, base: (x) => 190 + 55 * Math.sin(x / 240 + 0.6) + 22 * Math.sin(x / 83 + 1), up: 40, down: 150, c1: '#2dffb0', c2: '#18c8e0', n: 18 },
    { a: 520, b: 1500, base: (x) => 305 + 40 * Math.sin(x / 200 + 2) + 16 * Math.sin(x / 70), up: 24, down: 110, c1: '#d46bff', c2: '#6b5cff', n: 10 },
    { a: 640, b: 1560, base: (x) => 105 + 34 * Math.sin(x / 300 + 1), up: 30, down: 90, c1: '#4dffe0', c2: '#3b8bff', n: 0 },
  ];
  const auroraNodes = [], auroraRefl = [];
  bands.forEach((bd, bi) => {
    const top = (x) => bd.base(x) - bd.up * env(x, bd.a, bd.b);
    const bot = (x) => bd.base(x) + bd.down * env(x, bd.a, bd.b) * (0.85 + 0.15 * Math.sin(x / 150));
    const d = ribbonD(top, bot, bd.a, bd.b);
    const fill = lin([[0, bd.c2, 0], [0.55, bd.c1, bi === 2 ? 0.35 : 0.6], [0.88, bd.c1, bi === 2 ? 0.55 : 0.9], [1, bd.c2, 0]], 90);
    auroraNodes.push(P(d, { fill, blur: 9, name: `Ribbon ${bi + 1}` }));
    auroraRefl.push(PM(d, REFL, { fill, blur: 8, name: `Ribbon ${bi + 1} Reflection` }));
    for (let i = 0; i < bd.n; i++) {
      const x = bd.a + 40 + (i * (bd.b - bd.a - 80)) / bd.n + R() * 20, yb = bot(x) - 6, len = (60 + R() * 120) * env(x, bd.a, bd.b) + 20, w = 8 + R() * 14, k = (R() - 0.5) * 16;
      if (!vis(x, 60)) continue;
      const sd = `M${f2(x)} ${f2(yb)} C${f2(x + w * 0.1)} ${f2(yb - len * 0.4)} ${f2(x + w * 0.4 + k)} ${f2(yb - len * 0.8)} ${f2(x + w * 0.5 + k)} ${f2(yb - len)} C${f2(x + w * 0.6 + k)} ${f2(yb - len * 0.8)} ${f2(x + w * 0.9)} ${f2(yb - len * 0.4)} ${f2(x + w)} ${f2(yb)} Z`;
      auroraNodes.push(P(sd, { fill: lin([[0, bd.c1, 0], [1, bd.c1, 0.6]], 90), blur: 2.2, name: 'Curtain Ray' }));
    }
  });
  out.Aurora.push(wrap(auroraNodes, 'Aurora', { blend: 'screen' }));

  /* ================= MOUNTAINS ================= */
  const far = P(FAR, { fill: lin([[0, '#6a68ac'], [0.6, '#9a7cb8'], [1, '#e5a2b5']], 90), name: 'Far Range' });
  const farSnow = ['M210 400 L195 420 L206 417 L214 430 L226 415 L240 422 L250 430 Z', 'M520 380 L497 410 L510 405 L520 420 L534 402 L552 414 L560 410 Z', 'M830 350 L806 385 L820 380 L830 396 L844 378 L858 390 L866 380 Z']
    .map((d) => P(d, { fill: '#f0e4ff', opacity: 0.6, name: 'Far Snow Cap' }));
  const fog1 = ellipse(800 + T, 612, 900, 36, { fill: '#e8b8e0', opacity: 0.5, blur: 20, name: 'Fog Band Far' });
  const mid = P(MID, { fill: lin([[0, '#38418c'], [0.5, '#2b3477'], [1, '#6a68ae']], 90), name: 'Mid Range' });
  const lit = LIT.map((d) => P(d, { fill: lin([[0, '#cfe0ff', 0.85], [1, '#7f93e0', 0.1]], 90), name: 'Lit Facet' }));
  const shade = SHADE.map((d) => P(d, { fill: lin([[0, '#0f1647', 0.65], [1, '#1b2260', 0.1]], 90), name: 'Shade Facet' }));
  const snow = SNOW.map((d) => P(d, { fill: lin(['#ffffff', '#cfd9ff'], 90), join: 'round', stroke: '#ffffff', sw: 1, name: 'Snow Cap' }));
    const fog2 = ellipse(700 + T, 640, 800, 26, { fill: '#d9c4ff', opacity: 0.45, blur: 16, name: 'Fog Band Near' });
  out.Mountains.push(wrap([far, group(farSnow, { name: 'Far Snow Caps' }), fog1, mid, group([...lit, ...shade, ...snow], { name: 'Faceting & Snow' }), fog2], 'Mountains'));

  /* ================= WATER ================= */
  const reflMounts = [
    PM(FAR, REFL, { fill: lin([[0, '#e5a2b5'], [1, '#6a68ac']], 90), opacity: 0.5, blur: 1.5, name: 'Far Range Reflection' }),
    PM(MID, REFL, { fill: lin([[0, '#6a68ae'], [1, '#2b3477']], 90), opacity: 0.6, blur: 1.5, name: 'Mid Range Reflection' }),
    PM(CLIFF_R, REFL, { fill: '#7fa6e0', opacity: 0.45, blur: 1.5, name: 'Cliff Reflection' }),
    PM(CLIFF_L, REFL, { fill: '#7fa6e0', opacity: 0.45, blur: 1.5, name: 'Cliff Reflection' }),
  ];
  const ripples = [], glitter = [];
  for (let i = 0; i < 16; i++) {
    const x = R() * 1700 - 50, y = HZ + 8 + Math.pow(R(), 1.6) * 330, w = 30 + (y - HZ) * 0.35 * (0.5 + R());
    if (!vis(x, 80)) continue;
    ripples.push(path(`M${f2(x + T)} ${f2(y)} Q${f2(x + w / 4 + T)} ${f2(y - 2.5)} ${f2(x + w / 2 + T)} ${f2(y)} T${f2(x + w + T)} ${f2(y)}`, { stroke: i % 3 ? '#cdd8ff' : '#ffc6d8', sw: 1.4, cap: 'round', opacity: 0.1 + 0.25 * (1 - (y - HZ) / 340), name: 'Ripple' }));
  }
  for (let i = 0; i < 9; i++) {
    const y = HZ + 14 + i * 20, w = 70 - i * 5 + R() * 20;
    if (vis(190, 100)) glitter.push(line(190 + T - w / 2 + (R() - 0.5) * 20, y, 190 + T + w / 2, y, { stroke: '#eef2ff', sw: 2.4, cap: 'round', opacity: 0.7 - i * 0.06, name: 'Moon Glitter' }));
  }
  out.Water.push(clipGroup([
    rect(ab.x, HZ, ab.w, ab.h - HZ, { fill: lin([[0, '#c58bb0'], [0.05, '#7a62ac'], [0.25, '#2f3a86'], [0.65, '#131c55'], [1, '#080d2e']], 90), name: 'Water Base' }),
    group(reflMounts, { name: 'Reflections', opacity: 0.9 }),
    ellipse(800 + T, HZ + 40, 700, 36, { fill: rad([[0, '#ffd2a8', 0.55], [1, '#ff9bb0', 0]]), blur: 8, name: 'Horizon Shimmer' }),
    group(glitter, { name: 'Moon Glitter' }),
    group(ripples, { name: 'Ripples' }),
  ], waterClip(), { name: `Water - ${view.name}` }));
  out.Water.push(clipGroup(auroraRefl, waterClip(), { name: `Aurora Reflection - ${view.name}`, blend: 'screen', opacity: 0.4 }));

  /* ================= ICE ================= */
  const cliffR = [P(CLIFF_R, { fill: lin([[0, '#d9e9ff'], [0.2, '#a9c8f0'], [1, '#3f68ad']], 90), name: 'Glacier Cliff Right' })];
  const cliffL = [P(CLIFF_L, { fill: lin([[0, '#d9e9ff'], [0.2, '#a9c8f0'], [1, '#3f68ad']], 90), name: 'Glacier Cliff Left' })];
  [1170, 1230, 1290, 1360, 1430, 1490, 1560, 1590].forEach((x, i) => cliffR.push(line(x + T, 610 + (i % 3) * 4, x + 6 * (i % 2) + T, 654, { stroke: '#2d4f94', sw: 1.4, cap: 'round', opacity: 0.5, name: 'Crevasse' })));
  [40, 100, 170, 240, 290].forEach((x, i) => cliffL.push(line(x + T, 614, x + 5 * (i % 2) + T, 654, { stroke: '#2d4f94', sw: 1.4, cap: 'round', opacity: 0.5, name: 'Crevasse' })));
  const cliffTop = [P('M1130 604 L1152 596 L1192 600 L1232 584 L1292 588 L1342 572 L1422 578 L1472 564 L1542 570 L1620 560 L1620 566 L1542 576 L1472 570 L1422 584 L1342 578 L1292 594 L1232 590 L1192 606 L1152 602 L1130 610 Z', { fill: '#ffffff', opacity: 0.8, name: 'Cliff Top Snow' }),
    line(1130 + T, 655, 1620 + T, 655, { stroke: '#f6e4ff', sw: 1.5, opacity: 0.6, name: 'Waterline Foam' })];

  const floes = [], floeShadow = [];
  const floe = (cx, cy, w, h, seed) => {
    const Rf = rng(seed), th = h * 0.55;
    const tpl = [[-1, 0], [-0.82, -0.42], [-0.4, -0.55], [0.15, -0.5], [0.62, -0.46], [1, -0.05], [0.8, 0.34], [0.2, 0.5], [-0.45, 0.42]];
    const pts = tpl.map(([a, b]) => [cx + a * w * (0.94 + Rf() * 0.12) + T, cy + b * h * (0.9 + Rf() * 0.2)]);
    const side = [[pts[0][0], pts[0][1]], ...pts.slice(5).map((p) => [p[0], p[1]]), ...[...pts.slice(5)].reverse().map((p) => [p[0] + (Rf() - 0.5) * 4, p[1] + th * (0.9 + Rf() * 0.3)]), [pts[0][0] + 2, pts[0][1] + th * 0.8]];
    const sideFull = [pts[0], pts[8], pts[7], pts[6], pts[5], [pts[5][0] - 3, pts[5][1] + th], [pts[6][0], pts[6][1] + th * 1.15], [pts[7][0], pts[7][1] + th * 1.2], [pts[8][0], pts[8][1] + th * 1.05], [pts[0][0] + 2, pts[0][1] + th * 0.85]];
    void side;
    floeShadow.push(ellipse(cx + T, cy + th + h * 0.5, w * 1.05, h * 0.45, { fill: '#050a28', opacity: 0.5, blur: 5, name: 'Floe Shadow' }));
    floes.push(group([
      poly(sideFull, true, { fill: lin(['#86a9e4', '#2f4a96'], 90), name: 'Floe Side' }),
      poly(pts, true, { fill: lin(['#f6faff', '#b8cdf0'], 90), stroke: '#ffffff', sw: 1, join: 'round', name: 'Floe Top' }),
      ellipse(cx + T - w * 0.2, cy - h * 0.15, w * 0.35, h * 0.12, { fill: '#ffffff', opacity: 0.7, blur: 1.5, name: 'Floe Highlight' }),
    ], { name: 'Ice Floe' }));
  };
  [[130, 724, 120, 26, 3], [610, 692, 70, 14, 4], [1420, 704, 95, 18, 5], [1500, 850, 150, 30, 6], [1010, 700, 46, 9, 9], [420, 705, 38, 8, 12]].forEach(([cx, cy, w, h, s]) => { if (vis(cx, w + 40)) floe(cx, cy, w, h, s); });

  // main ice shelf
  const shelfCracks = [['M560 810 L600 826 L590 842', 1], ['M1020 780 L1050 800 L1040 822 L1075 836', 1], ['M760 800 L742 826', 1], ['M1230 810 L1262 826', 1]]
    .map(([d]) => P(d, { stroke: '#7e97cf', sw: 1.8, cap: 'round', join: 'round', opacity: 0.65, name: 'Crack' }));
  const drifts = [[500, 800, 70, 10], [900, 770, 90, 9], [1210, 800, 60, 8], [700, 765, 50, 7]].map(([x, y, w, h]) => ellipse(x + T, y, w, h, { fill: '#ffffff', opacity: 0.55, blur: 2, name: 'Snow Drift' }));
  const shelf = group([
    ellipse(860 + T, 960, 560, 30, { fill: '#04081f', opacity: 0.6, blur: 10, name: 'Shelf Shadow in Water' }),
    P(SHELF_SIDE, { fill: lin([[0, '#8fb0e8'], [0.5, '#4a68b4'], [1, '#26397c']], 90), name: 'Shelf Side' }),
    P(SHELF_TOP, { fill: lin([[0, '#f8fbff'], [1, '#bccdf0']], 90), name: 'Shelf Top' }),
    P(SHELF_TOP, { fill: rad([[0, '#ff9f7a', 0.5], [1, '#ff9f7a', 0]], 0.5, 0.2, 0.7), name: 'Horizon Tint' }),
    ...drifts, ...shelfCracks,
  ], { name: 'Ice Shelf' });

  // igloo with a warm glowing doorway
  const igloo = group([
    ellipse(458 + T, 818, 80, 10, { fill: '#2b3d82', opacity: 0.4, blur: 3, name: 'Igloo Shadow' }),
    P('M384 818 C384 772 414 754 458 754 C502 754 532 772 532 818 Z', { fill: lin(['#ffffff', '#b6c9ee'], 70), shadow: { dx: 0, dy: 2, b: 4, c: '#2a3a80', a: 0.3 }, name: 'Igloo Dome' }),
    P('M392 800 C440 792 480 792 524 800 M400 784 C440 776 480 776 516 784 M418 768 C444 762 472 762 498 768 M458 754 V768 M436 800 V784 M480 800 V784 M422 784 V768 M494 784 V768', { stroke: '#8da6d8', sw: 1.4, cap: 'round', opacity: 0.8, name: 'Ice Block Seams' }),
    P('M432 819 L432 796 C432 784 444 780 458 780 C472 780 484 784 484 796 L484 819 Z', { fill: lin(['#ffe2a6', '#ff9a4a'], 90), stroke: '#8da6d8', sw: 2, join: 'round', name: 'Igloo Doorway' }),
  ], { name: 'Igloo' });
  const glowIgloo = ellipse(458 + T, 812, 110, 40, { fill: rad([[0, '#ffc477', 0.55], [1, '#ffc477', 0]]), name: 'Doorway Glow' });

  // lantern on a pole
  const lantern = group([
    line(1226 + T, 804, 1226 + T, 724, { stroke: '#5b4a56', sw: 3, cap: 'round', name: 'Lantern Pole' }),
    path(`M${1226 + T} 726 C${1226 + T} 716 ${1240 + T} 716 ${1240 + T} 726`, { stroke: '#5b4a56', sw: 2.4, cap: 'round', name: 'Lantern Hook' }),
    rect(1236 + T, 726, 14, 20, { r: 4, fill: lin(['#fff2bd', '#ffa94d'], 90), stroke: '#5b4a56', sw: 2, name: 'Lantern Body' }),
    ellipse(1226 + T, 804, 12, 3, { fill: '#2b3d82', opacity: 0.35, name: 'Pole Shadow' }),
  ], { name: 'Lantern' });
  const lanternGlow = [
    circle(1243 + T, 736, 92, { fill: rad([[0, '#ffd28a', 0.8], [0.3, '#ffa95a', 0.35], [1, '#ff8a4a', 0]]), name: 'Lantern Halo' }),
    ellipse(1243 + T, 800, 100, 18, { fill: rad([[0, '#ffc477', 0.5], [1, '#ffc477', 0]]), name: 'Lantern Ground Glow' }),
  ];
  out.Ice.push(wrap([...cliffR, ...cliffL, ...cliffTop], 'Glaciers'));
  out.Ice.push(wrap([...floeShadow, ...floes, shelf, igloo, lantern], 'Floes & Shelf'));
  out.Ice.push(wrap([glowIgloo, ...lanternGlow], 'Warm Light', { blend: 'screen' }));

  /* ================= PENGUINS ================= */
  function penguin(x, y, s, o = {}) {
    if (!vis(x, 80)) return;
    const fx = o.flip ? -1 : 1, rt = ((o.rot || 0) * Math.PI) / 180, cs = Math.cos(rt), sn = Math.sin(rt);
    const M = [fx * s * cs, fx * s * sn, -s * sn, s * cs, x + T, y];
    const flipL = (m) => [-m[0], -m[1], m[2], m[3], m[4], m[5]];
    const rotAbout = (m, deg, px, py) => { // local rotation about pivot, composed with m
      const a = (deg * Math.PI) / 180, c = Math.cos(a), si = Math.sin(a);
      const rl = [c, si, -si, c, px - c * px + si * py, py - si * px - c * py];
      return mul(m, rl);
    };
    const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
    const MR = flipL(M);
    const chick = !!o.chick;
    const col = chick ? { b: ['#a6a2c4', '#6e6a96'], bel: ['#fbf8ff', '#d7d2ee'] } : { b: ['#2c3660', '#0d1230'], bel: ['#ffffff', '#cbd8f6'] };
    const kids = [];
    kids.push(PM('M-46 0 C-30 -9 30 -9 46 0 C30 9 -30 9 -46 0 Z', M, { fill: '#0a1244', opacity: 0.5, blur: 3 * s, name: 'Cast Shadow' }));
    const feet = PM(PEN.foot, M, {});
    kids.push(path(tp(PEN.foot, M) + tp(PEN.foot, MR), { fill: lin(['#ffb04a', '#ff7a22'], 90), name: 'Feet' }));
    void feet;
    const wl = o.wl ?? 4, wr = o.wr ?? 4;
    kids.push(path(tp(PEN.wing, rotAbout(M, wl, -48, -98)) + tp(PEN.wing, rotAbout(MR, wr, -48, -98)), { fill: lin(col.b, 90), name: 'Flippers' }));
    kids.push(PM(PEN.body, M, { fill: lin(col.b, 70), name: 'Body' }));
    kids.push(PM(PEN.rim, M, { fill: '#a8b9ff', opacity: chick ? 0.25 : 0.38, name: 'Moonlight Rim' }));
    kids.push(PM(PEN.belly, M, { fill: lin(col.bel, 90), name: 'Belly' }));
    kids.push(PM('M-34 -40 C-20 -30 20 -30 34 -40 C32 -22 20 -8 0 -6 C-20 -8 -32 -22 -34 -40 Z', M, { fill: '#9fb4e8', opacity: 0.25, name: 'Belly Shade' }));
    if (!chick) kids.push(path(tp(PEN.ear, M) + tp(PEN.ear, MR), { fill: lin(['#ffe27a', '#ff9d3a'], 90), name: 'Ear Patches' }));
    else kids.push(PM(PEN.tuft, M, { fill: lin(col.b, 90), name: 'Down Tuft' }));
    kids.push(PM(PEN.sheen, M, { fill: '#ffffff', opacity: 0.28, name: 'Head Sheen' }));
    kids.push(PM(PEN.beak, M, { fill: lin(['#ffb25a', '#ff6a2a'], 90), name: 'Beak' }));
    kids.push(PM(PEN.mouth, M, { fill: '#a8381a', opacity: 0.8, name: 'Mouth' }));
    const ex = chick ? 17 : 19, er = chick ? 8 : 6.6, ey = -127;
    const gx = o.look ?? 1.2;
    kids.push(path(tp(cd(-ex, ey, er), M) + tp(cd(ex, ey, er), M), { fill: '#ffffff', name: 'Eyes' }));
    kids.push(path(tp(cd(-ex + gx, ey + 0.5, er * 0.58), M) + tp(cd(ex + gx, ey + 0.5, er * 0.58), M), { fill: '#0b0f26', name: 'Pupils' }));
    kids.push(path(tp(cd(-ex + gx + 1.4, ey - 1.6, er * 0.2), M) + tp(cd(ex + gx + 1.4, ey - 1.6, er * 0.2), M), { fill: '#ffffff', name: 'Eye Glints' }));
    if (o.scarf) {
      const [c1, c2] = o.scarf;
      kids.push(PM(PEN.scarf, M, { fill: lin([c1, c2], 90), name: 'Scarf' }));
      let st = '';
      for (let sx = -33; sx <= 33; sx += 16.5) { const yt = -96 + 9 * (1 - (sx / 44) ** 2); st += `M${sx - 2} ${f2(yt)} L${sx + 2} ${f2(yt + 13)} L${sx + 6} ${f2(yt + 13)} L${sx + 2} ${f2(yt)} Z `; }
      kids.push(path(tp(st, M), { fill: '#ffe9c9', opacity: 0.85, name: 'Scarf Stripes' }));
      kids.push(PM(PEN.tail, M, { fill: lin([c1, c2], 90), name: 'Scarf Tail' }));
    }
    out.Penguins.push(group(kids, { name: o.name || 'Penguin' }));
  }
  const crew = [
    // back row (smaller, further away)
    [1290, 818, 0.46, { flip: true, rot: -3, name: 'Penguin - Far Right', wl: 8, wr: 6 }],
    [590, 802, 0.5, { rot: 3, name: 'Penguin - Far Left' }],
    [1090, 772, 0.52, { flip: true, name: 'Penguin - Back Right', wl: 10 }],
    [745, 770, 0.5, { name: 'Penguin - Back Left', wr: 14, look: -1 }],
    // middle row
    [655, 830, 0.92, { rot: -4, name: 'Penguin - Elder', wl: 6, wr: 6, look: 2.2 }],
    [1005, 836, 0.98, { flip: true, rot: 3, name: 'Penguin - Scarf Blue', scarf: ['#46d6ff', '#1f7fd8'], wl: 12, wr: 6 }],
    // hero
    [850, 846, 1.2, { name: 'Penguin - Hero (scarf)', scarf: ['#ff6b6b', '#c4284f'], wl: 6, wr: 118, look: 0 }],
    // chicks
    [930, 878, 0.4, { chick: true, flip: true, name: 'Chick - Tiny', look: -1.5 }],
    [770, 880, 0.34, { chick: true, rot: -6, name: 'Chick - Little', look: 1.5 }],
  ];
  crew.forEach(([x, y, s, o]) => penguin(x, y, s, o));
  out.Penguins = [wrap(out.Penguins, 'Colony')];

  /* ================= FOREGROUND FX ================= */
  const fgIce = [];
  fgIce.push(P('M-20 1020 L-20 884 C30 872 74 908 124 902 C172 898 196 934 252 944 C304 954 330 990 380 1020 Z', { fill: lin([[0, '#3d5aa8'], [0.4, '#1d2c6b'], [1, '#0a1038']], 70), stroke: '#8ba8ec', sw: 1.5, join: 'round', name: 'Foreground Ice Left' }));
  fgIce.push(P('M1620 1020 L1620 900 C1560 892 1520 930 1460 928 C1410 926 1390 960 1330 972 C1290 982 1270 1004 1240 1020 Z', { fill: lin([[0, '#3d5aa8'], [0.4, '#1d2c6b'], [1, '#0a1038']], 110), stroke: '#8ba8ec', sw: 1.5, join: 'round', name: 'Foreground Ice Right' }));
  fgIce.push(P('M20 905 C60 898 90 920 130 914', { stroke: '#d6e4ff', sw: 2, cap: 'round', opacity: 0.6, name: 'Ice Edge Light' }));
  const fogLow = [ellipse(800 + T, 960, 900, 50, { fill: '#b9a6ee', opacity: 0.28, blur: 26, name: 'Ground Fog' }), ellipse(500 + T, 700, 500, 22, { fill: '#e6c4ee', opacity: 0.3, blur: 18, name: 'Mid Fog' })];
  const snowflakes = [], bokeh = [];
  for (let i = 0; i < 42; i++) {
    const x = R() * 1650 - 25, y = R() * 1000, r = 0.9 + R() * 2.3, a = 0.35 + R() * 0.55;
    if (!vis(x)) continue;
    snowflakes.push(circle(x + T, y, r, { fill: '#ffffff', opacity: a, name: 'Snow' }));
  }
  for (let i = 0; i < 9; i++) {
    const x = R() * 1650 - 25, y = R() * 1000, r = 5 + R() * 6;
    if (!vis(x)) continue;
    bokeh.push(circle(x + T, y, r, { fill: '#ffffff', opacity: 0.2 + R() * 0.2, blur: 2.5, name: 'Near Snow Bokeh' }));
  }
  out['Foreground FX'].push(wrap([...fogLow, ...fgIce, group(snowflakes, { name: 'Snowfall' }), group(bokeh, { name: 'Bokeh Flakes' })], 'Atmosphere'));
  out['Foreground FX'].push(wrap([rect(ab.x - 20, -20, ab.w + 40, ab.h + 40, { fill: rad([[0, '#000000', 0], [0.55, '#000000', 0], [1, '#02041a', 0.85]], 0.5, 0.5, 0.75), name: 'Vignette' })], 'Vignette', { blend: 'multiply' }));

  /* ================= TITLE ================= */
  const tx = view.portrait ? ab.x + ab.w / 2 : 56, al = view.portrait ? 'center' : 'left';
  out.Title.push(wrap([
    text('Polar Twilight', tx, view.portrait ? 940 : 944, { font: 'Pacifico', size: view.portrait ? 54 : 46, fill: '#ffffff', align: al, opacity: 0.95, shadow: { dx: 0, dy: 2, b: 12, c: '#6b5cff', a: 0.7 }, name: 'Title' }),
    text('a colony at the edge of the world', tx + (view.portrait ? 0 : 4), view.portrait ? 976 : 974, { font: 'Playfair Display', italic: true, size: view.portrait ? 20 : 16, fill: '#cfd8ff', align: al, ls: 1.5, opacity: 0.85, name: 'Caption' }),
  ], 'Title'));
  return out;
}
