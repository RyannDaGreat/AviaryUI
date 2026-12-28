// "Aurora Nights" festival poster (1200x1700) plus a square social variant that reuses the same scene.
import { doc, artboard, layer, rect, circle, ellipse, polygon, star, path, poly, line, text, group, clipGroup, lin, rad } from '../lib/build.js';

export const meta = {
  title: 'Aurora Nights Poster',
  blurb: 'A winter light festival poster: aurora curtains, halftone moon, layered peaks, a scarfed penguin, big type and a ticket footer. Includes a 1080 social variant.',
};

/* ---------- helpers ---------- */
const ARITY = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7, Z: 0 };
function tr(d, ox, oy, s) {
  const toks = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)/g);
  let cmd = '', k = 0; const out = [];
  for (const t of toks) {
    if (/[a-zA-Z]/.test(t)) { cmd = t.toUpperCase(); k = 0; out.push(cmd); continue; }
    const v = parseFloat(t); const n = ARITY[cmd]; const p = k % n; k++;
    let r;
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
    star: (x, y, r, n, i, o) => star(ox + x * s, oy + y * s, r * s, n, i, so(o)),
    path: (d, o) => path(tr(d, ox, oy, s), so(o)),
    poly: (pts, closed, o) => poly(pts.map(([x, y]) => [ox + x * s, oy + y * s]), closed, so(o)),
    line: (x1, y1, x2, y2, o) => line(ox + x1 * s, oy + y1 * s, ox + x2 * s, oy + y2 * s, so(o)),
    text: (str, x, y, o = {}) => text(str, ox + x * s, oy + y * s, { ...so(o), size: (o.size || 24) * s, ls: (o.ls || 0) * s, onPath: o.onPath ? tr(o.onPath, ox, oy, s) : undefined }),
  };
}
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- palette ---------- */
const NAVY = '#070b24', INDIGO = '#161a55', VIOLET = '#5a2f99', MAGENTA = '#e5489b', PINK = '#ff7fb0';
const EMERALD = '#3df2b0', TEAL = '#1fc8d4', ICE = '#d8ecff', MOON = '#fff1d6', AMBER = '#ffc27a', CREAM = '#f5efe3';

/* ---------- the scene, drawn in "poster coordinates" through a K context ---------- */
function scene(k, lite = false) {
  const R = rng(lite ? 7 : 11);
  const out = { sky: [], stars: [], aurora: [], moon: [], peaks: [], penguin: [], ground: [] };

  out.sky.push(
    k.rect(-60, -300, 1320, 2100, { fill: lin([NAVY, '#10154a', '#2a1c72', '#8a3a98', '#e8668f'], 90), name: 'Night sky' }),
    k.ellipse(600, 1010, 760, 150, { fill: rad([[0, PINK, 0.7], [1, PINK, 0]]), blend: 'screen', name: 'Horizon glow' }),
  );

  // stars
  const ns = lite ? 18 : 56;
  for (let i = 0; i < ns; i++) {
    const x = R() * 1200, y = 40 + Math.pow(R(), 1.4) * 900, r = 0.8 + R() * 1.8;
    out.stars.push(k.circle(x, y, r, { fill: i % 7 === 0 ? AMBER : '#ffffff', opacity: 0.35 + R() * 0.6 }));
  }
  for (let i = 0; i < (lite ? 3 : 7); i++) {
    out.stars.push(k.star(60 + R() * 1080, 70 + R() * 520, 5 + R() * 8, 4, 0.18, { fill: '#ffffff', opacity: 0.85, name: 'Twinkle' }));
  }

  // aurora curtains
  out.aurora.push(
    k.path('M-40 470 C 140 270 330 420 480 270 S 800 150 1000 300 S 1180 350 1260 280 L1260 800 C 1060 860 900 720 700 800 S 330 860 160 780 S -20 720 -40 760Z',
      { fill: lin([[0, EMERALD, 0], [0.3, EMERALD, 0.85], [0.7, TEAL, 0.3], [1, TEAL, 0]], 90), blend: 'screen', blur: 10, name: 'Curtain emerald' }),
    k.path('M-40 330 C 180 210 300 160 520 210 S 860 330 1000 190 S 1180 150 1260 190 L1260 600 C 1040 640 900 520 700 590 S 340 640 150 560 S -20 520 -40 540Z',
      { fill: lin([[0, VIOLET, 0], [0.35, MAGENTA, 0.7], [0.75, VIOLET, 0.25], [1, VIOLET, 0]], 90), blend: 'screen', blur: 14, name: 'Curtain magenta' }),
    k.path('M120 560 C 260 400 420 470 560 380 S 860 380 1060 520 L1060 860 C 900 800 760 860 600 820 S 280 830 120 880Z',
      { fill: lin([[0, TEAL, 0], [0.4, TEAL, 0.55], [1, EMERALD, 0]], 90), blend: 'screen', blur: 18, name: 'Curtain teal' }),
  );
  const rays = lite ? 7 : 18;
  for (let i = 0; i < rays; i++) {
    const x = 40 + R() * 1120, w = 2 + R() * 5, y0 = 200 + R() * 220, h = 200 + R() * 300;
    out.aurora.push(k.rect(x, y0, w, h, { fill: lin([[0, EMERALD, 0], [0.5, i % 3 ? EMERALD : '#b8ffe6', 0.55], [1, TEAL, 0]], 90), blend: 'screen', blur: 1.5, name: 'Light ray' }));
  }

  // moon with halftone + ring text
  const mx = 600, my = 900, mr = 232;
  out.moon.push(
    k.circle(mx, my, mr + 90, { fill: rad([[0, '#ffe3b8', 0.45], [1, '#ffe3b8', 0]]), blend: 'screen', name: 'Moon halo' }),
    k.circle(mx, my, mr, { fill: rad([[0, '#fffbee'], [0.7, MOON], [1, '#ffbd8a']], 0.42, 0.38, 0.85), name: 'Moon' }),
    k.circle(mx - 70, my - 80, 34, { fill: '#e8c9a0', opacity: 0.35, name: 'Crater' }),
    k.circle(mx + 90, my - 20, 22, { fill: '#e8c9a0', opacity: 0.3, name: 'Crater' }),
    k.circle(mx - 20, my + 30, 48, { fill: '#e8c9a0', opacity: 0.22, name: 'Crater' }),
  );
  const dots = [];
  const step = lite ? 40 : 26;
  for (let y = my - 20; y < my + mr; y += step) {
    const t = (y - (my - 20)) / (mr + 20);
    for (let x = mx - mr; x <= mx + mr; x += step) {
      const xx = x + (Math.round((y - my) / step) % 2 ? step / 2 : 0);
      dots.push(k.circle(xx, y, 1.5 + t * 7, { fill: '#e2527f' }));
    }
  }
  out.moon.push(clipGroup(dots, k.circle(mx, my, mr, {}), { name: 'Halftone shading', opacity: 0.55 }));
  out.moon.push(
    k.text('THREE NIGHTS OF LIGHT, SOUND & ICE', 0, 0, { font: 'Space Mono', weight: 700, size: 17, ls: 7, align: 'center', fill: ICE, opacity: 0.95, onPath: `M${mx - 258} ${my} A258 258 0 0 1 ${mx + 258} ${my}`, offset: 0.5, name: 'Moon ring text' }),
    k.circle(mx, my, 280, { stroke: ICE, sw: 1, opacity: 0.4, dash: [2, 8], cap: 'round', name: 'Moon dotted ring' }),
  );

  // peaks
  const snow = (pts) => k.poly(pts, true, { fill: '#f1f6ff', opacity: 0.9 });
  out.peaks.push(
    k.path('M-20 1010 L120 930 L190 975 L330 850 L440 960 L520 915 L640 1020 L780 895 L880 955 L1010 840 L1220 990 L1220 1340 L-20 1340Z', { fill: lin(['#6a45b0', '#2c2a78'], 90), name: 'Far range' }),
    k.poly([[330, 850], [292, 888], [318, 880], [336, 902], [352, 876], [372, 890]], true, { fill: '#f1f6ff', opacity: 0.85, name: 'Snow cap' }),
    k.poly([[1010, 840], [966, 886], [996, 876], [1014, 900], [1034, 872], [1060, 886]], true, { fill: '#f1f6ff', opacity: 0.85, name: 'Snow cap' }),
    k.poly([[330, 850], [440, 960], [380, 1100], [300, 1000]], true, { fill: '#ffffff', opacity: 0.07, name: 'Facet light' }),
    k.poly([[1010, 840], [1120, 940], [1060, 1100], [960, 960]], true, { fill: '#ffffff', opacity: 0.07, name: 'Facet light' }),
    k.path('M-20 1090 L150 1004 L260 1062 L400 962 L560 1096 L700 1034 L830 1104 L980 992 L1220 1104 L1220 1340 L-20 1340Z', { fill: lin(['#2d2b78', '#10163f'], 90), name: 'Mid range' }),
    k.poly([[400, 962], [470, 1030], [430, 1130], [360, 1040]], true, { fill: '#9fb8ff', opacity: 0.1, name: 'Facet light' }),
    k.poly([[980, 992], [1060, 1060], [1010, 1140], [930, 1050]], true, { fill: '#9fb8ff', opacity: 0.1, name: 'Facet light' }),
    snow([[400, 962], [372, 992], [394, 986], [408, 1004], [424, 984], [440, 992]]),
    snow([[980, 992], [950, 1022], [972, 1016], [986, 1034], [1002, 1014], [1020, 1022]]),
    k.path('M-20 1240 C 160 1180 330 1236 520 1250 S 900 1190 1220 1170 L1220 1340 L-20 1340Z', { fill: lin(['#1a2468', '#0a1034'], 90), name: 'Front hills' }),
    k.path('M-20 1240 C 160 1180 330 1236 520 1250 S 900 1190 1220 1170', { stroke: '#a9c4ff', sw: 2.5, opacity: 0.55, cap: 'round', name: 'Hill rim light' }),
  );
  // pine trees
  [[110, 1244, 1.1], [175, 1230, 0.8], [1040, 1196, 1.0], [1110, 1190, 1.3], [250, 1252, 0.6], [985, 1206, 0.7]].forEach(([x, y, s]) => {
    out.peaks.push(k.path(`M${x} ${y - 90 * s} L${x + 26 * s} ${y - 36 * s} L${x + 14 * s} ${y - 36 * s} L${x + 34 * s} ${y + 4 * s} L${x - 34 * s} ${y + 4 * s} L${x - 14 * s} ${y - 36 * s} L${x - 26 * s} ${y - 36 * s}Z`, { fill: '#060a26', name: 'Pine' }));
  });

  // ground (ice)
  out.ground.push(
    k.path('M-60 1288 C 200 1264 420 1300 600 1296 S 1000 1270 1260 1290 L1260 1800 L-60 1800Z', { fill: lin(['#26357f', '#0b1138', '#070b24'], 90), name: 'Ice shelf' }),
    k.ellipse(600, 1302, 270, 18, { fill: '#000010', opacity: 0.55, blur: 10, name: 'Penguin shadow' }),
  );
  [[250, 1330, 120], [880, 1346, 170], [520, 1374, 90], [720, 1368, 140]].forEach(([x, y, w]) => {
    out.ground.push(k.line(x, y, x + w, y, { stroke: EMERALD, sw: 2, opacity: 0.28, cap: 'round', name: 'Aurora reflection' }));
  });
  const nsp = lite ? 5 : 14;
  for (let i = 0; i < nsp; i++) out.ground.push(k.circle(R() * 1200, 1290 + R() * 100, 1 + R() * 1.6, { fill: '#ffffff', opacity: 0.3 + R() * 0.5, name: 'Snow sparkle' }));

  // penguin, built around base-centre (0,0); scaled 1.18 about (600,1318)
  const p = K(k.ox + 600 * k.s, k.oy + 1298 * k.s, k.s * 1.12);
  out.penguin.push(
    group([
      p.path('M-118 -170 C -158 -140 -172 -80 -156 -34 C -134 -64 -122 -100 -108 -130Z', { fill: '#0d1236', name: 'Left flipper' }),
      p.path('M118 -170 C 162 -192 192 -224 198 -258 C 170 -244 140 -218 112 -196Z', { fill: '#0d1236', name: 'Right flipper (waving)' }),
      p.ellipse(-34, -2, 34, 12, { fill: '#ff9a3c', name: 'Left foot' }),
      p.ellipse(34, -2, 34, 12, { fill: '#ff9a3c', name: 'Right foot' }),
      p.path('M0 -300 C -80 -300 -122 -220 -124 -130 C -126 -55 -80 -4 0 -2 C 80 -4 126 -55 124 -130 C 122 -220 80 -300 0 -300Z', { fill: lin(['#1a2160', '#0a0e2c'], 90), name: 'Body' }),
      p.path('M-124 -130 C -122 -220 -80 -300 0 -300', { stroke: EMERALD, sw: 3.5, opacity: 0.8, cap: 'round', name: 'Rim light green' }),
      p.path('M0 -300 C 80 -300 122 -220 124 -130', { stroke: MAGENTA, sw: 3.5, opacity: 0.8, cap: 'round', name: 'Rim light magenta' }),
      p.path('M0 -212 C -52 -212 -80 -150 -78 -80 C -76 -24 -44 -6 0 -4 C 44 -6 76 -24 78 -80 C 80 -150 52 -212 0 -212Z', { fill: lin(['#ffffff', '#bcd2f2'], 90), name: 'Belly' }),
      p.path('M-46 -232 C -46 -258 -20 -260 0 -244 C 20 -260 46 -258 46 -232 C 46 -208 20 -196 0 -196 C -20 -196 -46 -208 -46 -232Z', { fill: '#ffffff', name: 'Face patch' }),
      p.circle(-22, -234, 8, { fill: '#0a0e2c', name: 'Left eye' }),
      p.circle(22, -234, 8, { fill: '#0a0e2c', name: 'Right eye' }),
      p.circle(-19.5, -237, 2.8, { fill: '#ffffff' }),
      p.circle(24.5, -237, 2.8, { fill: '#ffffff' }),
      p.circle(-36, -216, 6, { fill: PINK, opacity: 0.5, name: 'Blush' }),
      p.circle(36, -216, 6, { fill: PINK, opacity: 0.5, name: 'Blush' }),
      p.path('M-13 -222 Q0 -212 13 -222 Q9 -204 0 -200 Q-9 -204 -13 -222Z', { fill: '#ff9a3c', stroke: '#c9661a', sw: 1.2, join: 'round', name: 'Beak' }),
      p.path('M54 -138 L90 -142 L102 -64 L68 -58Z', { fill: lin([MAGENTA, VIOLET], 90), name: 'Scarf tail' }),
      p.path('M-92 -176 C -50 -154 50 -154 92 -176 L 98 -146 C 50 -120 -50 -120 -98 -146Z', { fill: lin([TEAL, EMERALD, MAGENTA], 0), name: 'Scarf' }),
      p.path('M-70 -152 L-66 -128 M-30 -142 L-28 -118 M10 -142 L12 -118 M50 -146 L52 -122', { stroke: '#ffffff', sw: 3, opacity: 0.55, cap: 'round', name: 'Scarf stripes' }),
    ], { name: 'Penguin', shadow: { dx: 0, dy: 0, b: 30, c: '#6a7bff', a: 0.35 } }),
  );
  return out;
}

export default function build() {
  const W = 1200, H = 1700;
  const poster = artboard('Poster 1200x1700', 0, 0, W, H, NAVY);
  const social = artboard('Social 1080x1080', 1400, 0, 1080, 1080, NAVY);

  /* ===== POSTER ===== */
  const k = K(0, 0, 1);
  const S = scene(k, false);

  const title = [
    k.text('A WINTER LIGHT FESTIVAL', 600, 96, { font: 'Space Mono', weight: 700, size: 22, ls: 14, align: 'center', fill: ICE, name: 'Kicker' }),
    k.line(110, 88, 250, 88, { stroke: ICE, sw: 1.5, opacity: 0.6, name: 'Kicker rule L' }),
    k.line(950, 88, 1090, 88, { stroke: ICE, sw: 1.5, opacity: 0.6, name: 'Kicker rule R' }),
    k.text('AURORA', 600, 408, { font: 'Bebas Neue', size: 400, ls: 8, align: 'center', fill: lin(['#ffffff', '#cfe6ff', '#9be8ff'], 90), shadow: { dy: 6, b: 40, c: '#3df2b0', a: 0.45 }, name: 'AURORA' }),
    k.text('Nights', 610, 540, { font: 'Pacifico', size: 150, align: 'center', rot: -6, fill: lin([AMBER, PINK, MAGENTA], 0), shadow: { dy: 4, b: 26, c: '#e5489b', a: 0.6 }, name: 'Nights' }),
    k.text('Nights', 610, 540, { font: 'Pacifico', size: 150, align: 'center', rot: -6, fill: null, stroke: '#ffffff', sw: 1.6, opacity: 0.8, name: 'Nights outline' }),
  ];

  // lineup band over the ice
  const lineup = [
    k.text('NORTHERN SKY ORCHESTRA', 600, 1372, { font: 'Playfair Display', weight: 700, size: 34, align: 'center', fill: CREAM, ls: 2, name: 'Headliner' }),
    k.text('Lyra Vance   ·   The Cold Meridian   ·   Halden & Moss   ·   Velvet Glacier', 600, 1408, { font: 'Playfair Display', italic: true, size: 22, align: 'center', fill: ICE, opacity: 0.9, name: 'Lineup' }),
    k.star(300, 1330, 7, 4, 0.25, { fill: AMBER }), k.star(900, 1330, 7, 4, 0.25, { fill: AMBER }),
    k.line(330, 1330, 570, 1330, { stroke: AMBER, sw: 1.2, opacity: 0.7 }), k.line(630, 1330, 870, 1330, { stroke: AMBER, sw: 1.2, opacity: 0.7 }),
    k.text('LIVE', 600, 1336, { font: 'Space Mono', weight: 700, size: 15, ls: 6, align: 'center', fill: AMBER, name: 'Live tag' }),
  ];

  // ticket footer
  const foot = [];
  const fy = 1442;
  foot.push(
    k.rect(70, fy, 1060, 186, { r: 14, fill: '#050820', opacity: 0.82, stroke: ICE, sw: 1.2, name: 'Ticket panel' }),
    k.circle(70, fy + 95, 16, { fill: '#0b1138', stroke: ICE, sw: 1.2, name: 'Ticket notch L' }),
    k.circle(1130, fy + 95, 16, { fill: '#0b1138', stroke: ICE, sw: 1.2, name: 'Ticket notch R' }),
    k.line(860, fy + 16, 860, fy + 174, { stroke: ICE, sw: 2, dash: [2, 8], cap: 'round', opacity: 0.7, name: 'Perforation' }),
    k.text('WHEN', 106, fy + 52, { font: 'Space Mono', size: 13, ls: 5, fill: AMBER }),
    k.text('JAN 16 — 18', 106, fy + 100, { font: 'Bebas Neue', size: 58, ls: 2, fill: '#ffffff', name: 'Date' }),
    k.text('2027 · GATES 6 PM', 106, fy + 134, { font: 'Inter', weight: 500, size: 17, ls: 1.5, fill: ICE }),
    k.text('WHERE', 420, fy + 52, { font: 'Space Mono', size: 13, ls: 5, fill: AMBER }),
    k.text('THE GLASSHOUSE ARENA', 420, fy + 100, { font: 'Bebas Neue', size: 46, ls: 2, fill: '#ffffff', name: 'Venue' }),
    k.text('14 Frostline Quay, Northhaven', 420, fy + 134, { font: 'Inter', weight: 500, size: 17, ls: 1, fill: ICE }),
    k.text('TICKETS FROM', 890, fy + 52, { font: 'Space Mono', size: 11, ls: 3, fill: AMBER }),
    k.text('$48', 890, fy + 112, { font: 'Bebas Neue', size: 76, fill: '#ffffff', name: 'Price' }),
    k.text('auroranights.example', 890, fy + 150, { font: 'Space Mono', size: 12, fill: ICE }),
  );
  const bars = [];
  { const rb = rng(5); let x = 1000;
    for (let i = 0; i < 16; i++) { const w = 1 + Math.floor(rb() * 3); bars.push(k.rect(x, fy + 62, w, 36, { fill: ICE, opacity: 0.85 })); x += w + 2 + Math.floor(rb() * 3); } }
  foot.push(group(bars, { name: 'Barcode' }));

  // frame
  const frame = [
    k.rect(28, 28, W - 56, H - 56, { r: 6, stroke: CREAM, sw: 3, name: 'Frame outer' }),
    k.rect(44, 44, W - 88, H - 88, { r: 2, stroke: CREAM, sw: 1, opacity: 0.7, name: 'Frame inner' }),
  ];
  [[28, 28], [W - 28, 28], [28, H - 28], [W - 28, H - 28]].forEach(([x, y]) => {
    frame.push(k.star(x, y, 14, 4, 0.3, { fill: AMBER, stroke: NAVY, sw: 3, name: 'Corner star' }));
  });

  /* ===== SOCIAL ===== */
  const sx = 1400, sk = K(sx, -180, 0.9);
  const S2 = scene(sk, true);
  const clipBox = () => rect(sx, 0, 1080, 1080, {});
  const socialArt = clipGroup([
    group(S2.sky, { name: 'Sky' }), group(S2.stars, { name: 'Stars' }), group(S2.aurora, { name: 'Aurora' }), group(S2.moon, { name: 'Moon' }),
    group(S2.peaks, { name: 'Peaks' }), group(S2.ground, { name: 'Ice' }), ...S2.penguin,
  ], clipBox(), { name: 'Social art (clipped)' });
  const kk = K(sx, 0, 1);
  const socialType = [
    kk.text('AURORA', 540, 246, { font: 'Bebas Neue', size: 240, ls: 6, align: 'center', fill: lin(['#ffffff', '#9be8ff'], 90), shadow: { dy: 4, b: 30, c: '#3df2b0', a: 0.45 }, name: 'AURORA' }),
    kk.text('Nights', 552, 330, { font: 'Pacifico', size: 100, align: 'center', rot: -6, fill: lin([AMBER, PINK, MAGENTA], 0), shadow: { dy: 4, b: 20, c: '#e5489b', a: 0.6 }, name: 'Nights' }),
    kk.text('A WINTER LIGHT FESTIVAL', 540, 58, { font: 'Space Mono', weight: 700, size: 17, ls: 10, align: 'center', fill: ICE, name: 'Kicker' }),
    kk.rect(0, 1010, 1080, 70, { fill: '#050820', opacity: 0.85, name: 'Date band' }),
    kk.text('JAN 16 — 18, 2027', 54, 1056, { font: 'Bebas Neue', size: 40, ls: 3, fill: '#ffffff', name: 'Date' }),
    kk.text('THE GLASSHOUSE ARENA · NORTHHAVEN', 1026, 1054, { font: 'Space Mono', size: 14, ls: 2, align: 'right', fill: AMBER, name: 'Venue' }),
    kk.rect(20, 20, 1040, 1040, { r: 4, stroke: CREAM, sw: 2, name: 'Frame' }),
  ];

  return doc('Aurora Nights Poster', [poster, social], [
    layer('Sky', S.sky),
    layer('Stars', S.stars),
    layer('Aurora', S.aurora),
    layer('Moon', S.moon),
    layer('Mountains', S.peaks),
    layer('Ice & Ground', S.ground),
    layer('Penguin', S.penguin),
    layer('Title', title),
    layer('Lineup', lineup),
    layer('Ticket footer', foot),
    layer('Frame', frame.filter(Boolean)),
    layer('Social: art', [socialArt]),
    layer('Social: type', socialType),
  ]);
}
