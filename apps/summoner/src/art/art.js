/**
 * Procedural card art. cardArt(card) returns an SVG string (viewBox 200 x 150) drawn from the card's id, element, kind and type.
 * The same card always gives the same picture. No image files; every picture is made of paths, gradients and a few filters.
 */

const W = 200, H = 150, CX = 100;
const PALETTES = {
  frost: {dark: '#08213d', mid: '#2e78b8', light: '#a9dcff', glow: '#e6f7ff'},
  ember: {dark: '#2e0a05', mid: '#c93f17', light: '#ffa94a', glow: '#fff0b8'},
  gale: {dark: '#06323a', mid: '#2aa3a0', light: '#b4f2e4', glow: '#f2fffb'},
  stone: {dark: '#2a2118', mid: '#8a6d4c', light: '#d8c2a0', glow: '#fff4dc'},
  spark: {dark: '#2a1245', mid: '#8a46d6', light: '#ffe45c', glow: '#fffbd0'},
  shade: {dark: '#0d0816', mid: '#4b2d79', light: '#b58cf0', glow: '#e9dbff'},
  bloom: {dark: '#0a2a12', mid: '#3d9a43', light: '#c4f07a', glow: '#f4ffd9'},
  radiant: {dark: '#47360d', mid: '#d6a52a', light: '#fff2b3', glow: '#ffffff'},
  neutral: {dark: '#1c2230', mid: '#5f6f8c', light: '#c5d0e6', glow: '#ffffff'},
};

/** Pure function. 32-bit hash of a string. @example hash('a') === hash('a') // true */
export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Pure function. A seeded random function returning numbers in [0, 1). @example const r = rng(5); r() === rng(5)() // true */
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const f = n => Math.round(n * 10) / 10;
const poly = (pts, fill, extra = '') => `<polygon points="${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' ')}" fill="${fill}" ${extra}/>`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}" ${extra}/>`;
const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}" ${extra}/>`;
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (d, stroke, width, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
/** Draws a shape for the left half and mirrors it for the right half. */
const mirror = svg => `${svg}<g transform="translate(${W},0) scale(-1,1)">${svg}</g>`;
const pick = (r, list) => list[Math.floor(r() * list.length)];
const between = (r, a, b) => a + r() * (b - a);

// ---------- backgrounds, one motif per element ----------
function motif(element, r, p) {
  const out = [];
  switch (element) {
    case 'frost':
      for (let i = 0; i < 26; i++) out.push(circ(r() * W, r() * H, between(r, 0.6, 2.2), p.glow, `opacity="${f(between(r, 0.3, 0.9))}"`));
      for (let i = 0; i < 5; i++) { const x = r() * W, h = between(r, 30, 70); out.push(poly([[x, H], [x + 7, H - h], [x + 14, H]], p.light, 'opacity="0.18"')); }
      break;
    case 'ember':
      out.push(`<rect y="${H - 34}" width="${W}" height="34" fill="${p.light}" opacity="0.2"/>`);
      for (let i = 0; i < 30; i++) out.push(circ(r() * W, r() * H, between(r, 0.7, 2.4), p.light, `opacity="${f(between(r, 0.3, 0.9))}"`));
      break;
    case 'gale':
      for (let i = 0; i < 9; i++) { const y = r() * H, x = r() * W * 0.6; out.push(line(`M${f(x)} ${f(y)} q${f(40)} ${f(between(r, -14, 14))} ${f(between(r, 60, 120))} ${f(between(r, -8, 8))}`, p.glow, between(r, 0.8, 2), `opacity="${f(between(r, 0.2, 0.55))}"`)); }
      break;
    case 'stone':
      for (let i = 0; i < 3; i++) { const base = 70 + i * 22, pts = [[0, H]]; for (let x = 0; x <= W; x += 20) pts.push([x, base - r() * 34]); pts.push([W, H]); out.push(poly(pts, p.dark, `opacity="${f(0.35 + i * 0.15)}"`)); }
      for (let i = 0; i < 18; i++) out.push(circ(r() * W, r() * H, between(r, 0.5, 1.4), p.light, 'opacity="0.4"'));
      break;
    case 'spark':
      for (let i = 0; i < 4; i++) { let x = r() * W, y = 0, d = `M${f(x)} 0`; while (y < H) { x += between(r, -18, 18); y += between(r, 12, 26); d += ` L${f(x)} ${f(y)}`; } out.push(line(d, p.light, between(r, 0.8, 1.8), `opacity="${f(between(r, 0.25, 0.6))}"`)); }
      for (let x = 10; x < W; x += 20) for (let y = 10; y < H; y += 20) out.push(circ(x, y, 0.9, p.glow, 'opacity="0.25"'));
      break;
    case 'shade':
      out.push(circ(between(r, 140, 180), between(r, 22, 44), 15, p.glow, 'opacity="0.85"'), circ(between(r, 146, 188), between(r, 18, 40), 13, p.dark, ''));
      for (let i = 0; i < 24; i++) out.push(circ(r() * W, r() * H * 0.8, between(r, 0.4, 1.3), p.glow, `opacity="${f(between(r, 0.3, 0.9))}"`));
      for (let i = 0; i < 3; i++) out.push(line(`M0 ${f(90 + i * 18)} q50 ${f(between(r, -22, 22))} 100 0 t100 0`, p.light, 1.2, 'opacity="0.2"'));
      break;
    case 'bloom':
      for (let i = 0; i < 7; i++) { const x = r() * W; out.push(line(`M${f(x)} ${H} q${f(between(r, -30, 30))} -50 ${f(between(r, -20, 20))} ${f(-between(r, 70, 130))}`, p.light, between(r, 1, 2.4), 'opacity="0.3"')); }
      for (let i = 0; i < 20; i++) out.push(circ(r() * W, r() * H, between(r, 0.7, 1.8), p.glow, 'opacity="0.55"'));
      break;
    case 'radiant':
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, a2 = a + 0.1; out.push(poly([[CX, 70], [CX + Math.cos(a) * 260, 70 + Math.sin(a) * 260], [CX + Math.cos(a2) * 260, 70 + Math.sin(a2) * 260]], p.glow, 'opacity="0.16"')); }
      for (let i = 0; i < 16; i++) { const x = r() * W, y = r() * H, s = between(r, 1.5, 3.5); out.push(poly([[x, y - s * 2], [x + s * 0.5, y], [x, y + s * 2], [x - s * 0.5, y]], p.glow, 'opacity="0.8"')); }
      break;
    default:
      for (let i = 0; i < 20; i++) out.push(circ(r() * W, r() * H, between(r, 0.6, 1.6), p.light, 'opacity="0.3"'));
  }
  return out.join('');
}

// ---------- creature bodies, one drawing per kind ----------
const eyes = (x, y, gap, size, p) => circ(x - gap, y, size, p.glow) + circ(x + gap, y, size, p.glow) + circ(x - gap, y, size * 0.45, p.dark) + circ(x + gap, y, size * 0.45, p.dark);

const BODIES = {
  beast(r, p) {
    const bw = between(r, 34, 46), horns = r() < 0.4, tail = between(r, 20, 40);
    const half = path(`M${CX} 66 L${CX - 14} 38 L${CX - 22} 52 Q${CX - 28} 62 ${CX - 22} 74 Q${CX - 30} 88 ${CX - bw} 104 L${CX - bw + 6} 130 L${CX - bw + 18} 130 L${CX - 22} 108 L${CX} 112 Z`, p.mid, `stroke="${p.dark}" stroke-width="2"`)
      + (horns ? line(`M${CX - 12} 44 q-14 -10 -18 -26`, p.light, 3.5) : '') + line(`M${CX - bw} 100 q-${tail} -10 -${tail * 0.6} -${tail}`, p.mid, 6);
    return mirror(half) + ell(CX, 92, bw * 0.6, 26, p.light, 'opacity="0.25"') + eyes(CX, 62, 9, 4.2, p) + path(`M${CX - 6} 74 L${CX + 6} 74 L${CX} 82 Z`, p.dark);
  },
  drake(r, p) {
    const span = between(r, 70, 92), spikes = 3 + Math.floor(r() * 3);
    let wing = path(`M${CX - 16} 78 Q${CX - span * 0.7} ${f(20 + r() * 20)} ${CX - span} ${f(40 + r() * 20)} Q${CX - span * 0.7} 62 ${CX - span * 0.55} 74 Q${CX - span * 0.4} 66 ${CX - span * 0.3} 82 Q${CX - 24} 76 ${CX - 16} 92 Z`, p.mid, `stroke="${p.dark}" stroke-width="2" opacity="0.92"`);
    for (let i = 1; i <= 3; i++) wing += line(`M${CX - 16} 80 L${CX - span * (0.3 * i + 0.1)} ${f(46 + i * 6)}`, p.dark, 1.2, 'opacity="0.6"');
    const body = path(`M${CX - 5} 40 Q${CX - 18} 46 ${CX - 12} 62 Q${CX - 22} 82 ${CX - 8} 104 Q${CX - 2} 124 ${CX + 22} 128 Q${CX + 6} 112 ${CX + 2} 96 Q${CX + 12} 76 ${CX + 6} 60 Q${CX + 12} 44 ${CX + 4} 36 Z`, p.light, `stroke="${p.dark}" stroke-width="2"`);
    let sp = '';
    for (let i = 0; i < spikes; i++) sp += poly([[CX - 6 + i * 2, 50 + i * 14], [CX - 18 + i * 2, 54 + i * 14], [CX - 6 + i * 2, 60 + i * 14]], p.dark);
    return mirror(wing).replace(/<g transform="translate\(200,0\) scale\(-1,1\)">/, '<g transform="translate(200,0) scale(-1,1)">') + body + sp
      + poly([[CX + 4, 38], [CX + 26, 46], [CX + 4, 50]], p.light, `stroke="${p.dark}" stroke-width="2"`) + circ(CX + 8, 42, 2.6, p.glow) + line(`M${CX} 36 l-6 -12 M${CX + 6} 36 l2 -12`, p.dark, 2.4);
  },
  spirit(r, p) {
    const w = between(r, 26, 38);
    const tails = [0, 1, 2, 3].map(i => line(`M${CX - w + i * (w / 1.5)} 110 q${f(between(r, -10, 10))} 18 ${f(between(r, -14, 14))} 34`, p.light, between(r, 3, 6), 'opacity="0.35"')).join('');
    return tails + path(`M${CX} 22 Q${CX + w + 8} 52 ${CX + w} 96 Q${CX + w * 0.5} 124 ${CX} 112 Q${CX - w * 0.5} 124 ${CX - w} 96 Q${CX - w - 8} 52 ${CX} 22 Z`, p.light, 'opacity="0.72"')
      + ell(CX, 62, w * 0.62, 24, p.dark, 'opacity="0.55"') + eyes(CX, 60, 10, 5.2, p) + circ(CX, 24, 15, 'none', `stroke="${p.glow}" stroke-width="2" opacity="0.8"`);
  },
  golem(r, p) {
    const hw = between(r, 18, 26), cracks = line(`M${CX - 8} 64 l6 12 l-6 10 l8 14`, p.dark, 1.6);
    const torso = `<rect x="${CX - 36}" y="64" width="72" height="58" rx="8" fill="${p.mid}" stroke="${p.dark}" stroke-width="2.5"/>`;
    const head = `<rect x="${CX - hw}" y="34" width="${hw * 2}" height="30" rx="6" fill="${p.light}" stroke="${p.dark}" stroke-width="2.5"/>`;
    const arms = `<rect x="${CX - 60}" y="68" width="22" height="50" rx="7" fill="${p.mid}" stroke="${p.dark}" stroke-width="2.5"/><rect x="${CX + 38}" y="68" width="22" height="50" rx="7" fill="${p.mid}" stroke="${p.dark}" stroke-width="2.5"/>`;
    return arms + torso + head + cracks + circ(CX, 90, 9, p.glow, `stroke="${p.dark}" stroke-width="2"`) + eyes(CX, 49, 8, 3.6, p) + circ(CX, 90, 15, p.glow, 'opacity="0.25"');
  },
  sprite(r, p) {
    const wing = ell(CX - 34, 66, 32, 18, p.light, `opacity="0.55" transform="rotate(-24 ${CX - 34} 66)" stroke="${p.glow}" stroke-width="1.2"`) + ell(CX - 30, 94, 24, 12, p.light, `opacity="0.45" transform="rotate(20 ${CX - 30} 94)" stroke="${p.glow}" stroke-width="1.2"`);
    const sparkles = Array.from({length: 7}, () => circ(CX + between(r, -70, 70), between(r, 24, 124), between(r, 0.8, 2.2), p.glow, 'opacity="0.85"')).join('');
    return mirror(wing) + ell(CX, 84, 14, 20, p.mid, `stroke="${p.dark}" stroke-width="2"`) + circ(CX, 54, 16, p.light, `stroke="${p.dark}" stroke-width="2"`) + eyes(CX, 54, 6, 3.2, p)
      + line(`M${CX - 4} 40 q-8 -14 -16 -14 M${CX + 4} 40 q8 -14 16 -14`, p.dark, 1.8) + sparkles;
  },
  wraith(r, p) {
    const hem = [0, 1, 2, 3, 4, 5].map(i => `L${CX - 44 + i * 17.6} ${f(124 + (i % 2) * 12)}`).join(' ');
    return path(`M${CX} 20 Q${CX + 30} 34 ${CX + 34} 70 Q${CX + 52} 100 ${CX + 44} 124 ${hem.split(' ').reverse().join(' ')} Z`, p.mid, 'opacity="0.0"')
      + path(`M${CX} 20 Q${CX + 28} 32 ${CX + 32} 68 Q${CX + 50} 100 ${CX + 44} 128 L${CX + 28} 118 L${CX + 14} 134 L${CX} 120 L${CX - 14} 134 L${CX - 28} 118 L${CX - 44} 128 Q${CX - 50} 100 ${CX - 32} 68 Q${CX - 28} 32 ${CX} 20 Z`, p.dark, `stroke="${p.light}" stroke-width="2"`)
      + ell(CX, 58, 17, 21, '#000', 'opacity="0.85"') + eyes(CX, 56, 7, 3.6, p) + line(`M${CX - 34} 78 q-18 14 -16 34 M${CX + 34} 78 q18 14 16 34`, p.light, 3, 'opacity="0.7"');
  },
  knight(r, p) {
    const plume = r() < 0.6;
    return path(`M${CX - 34} 70 L${CX - 40} 128 L${CX + 40} 128 L${CX + 34} 70 Z`, p.mid, `stroke="${p.dark}" stroke-width="2.5"`)
      + ell(CX - 36, 70, 14, 10, p.light, `stroke="${p.dark}" stroke-width="2"`) + ell(CX + 36, 70, 14, 10, p.light, `stroke="${p.dark}" stroke-width="2"`)
      + `<rect x="${CX - 17}" y="32" width="34" height="38" rx="14" fill="${p.light}" stroke="${p.dark}" stroke-width="2.5"/><rect x="${CX - 12}" y="48" width="24" height="5" rx="2" fill="${p.dark}"/>`
      + (plume ? line(`M${CX} 32 q12 -22 28 -12`, p.glow, 5) : poly([[CX - 3, 32], [CX + 3, 32], [CX, 18]], p.glow))
      + `<rect x="${CX + 40}" y="36" width="6" height="78" fill="${p.glow}" stroke="${p.dark}" stroke-width="1.6"/>` + poly([[CX + 38, 114], [CX + 48, 114], [CX + 43, 124]], p.dark)
      + path(`M${CX - 60} 82 L${CX - 36} 82 L${CX - 36} 108 Q${CX - 48} 122 ${CX - 60} 108 Z`, p.light, `stroke="${p.dark}" stroke-width="2.2"`) + circ(CX - 48, 96, 4, p.mid);
  },
  mage(r, p) {
    const hat = r() < 0.5;
    return path(`M${CX} 44 L${CX - 42} 130 L${CX + 42} 130 Z`, p.mid, `stroke="${p.dark}" stroke-width="2.5"`) + path(`M${CX} 44 L${CX - 24} 130 L${CX + 24} 130 Z`, p.dark, 'opacity="0.35"')
      + circ(CX, 42, 14, p.light, `stroke="${p.dark}" stroke-width="2"`) + (hat ? poly([[CX - 22, 34], [CX + 22, 34], [CX + 4, 4]], p.dark) + `<rect x="${CX - 26}" y="32" width="52" height="5" rx="2" fill="${p.dark}"/>` : path(`M${CX - 16} 38 Q${CX} 12 ${CX + 16} 38 Z`, p.dark))
      + eyes(CX, 44, 5, 2.6, p) + line(`M${CX + 40} 36 L${CX + 40} 128`, p.light, 3.5) + circ(CX + 40, 30, 10, p.glow, `stroke="${p.mid}" stroke-width="2"`) + circ(CX + 40, 30, 17, p.glow, 'opacity="0.28"')
      + line(`M${CX + 18} 76 L${CX + 38} 66`, p.light, 5);
  },
  swarm(r, p) {
    return Array.from({length: 20}, () => {
      const x = between(r, 18, 182), y = between(r, 20, 132), s = between(r, 5, 12), a = between(r, -50, 50);
      return `<g transform="rotate(${f(a)} ${f(x)} ${f(y)})">${ell(x - s * 0.9, y - s * 0.5, s * 0.9, s * 0.45, p.light, 'opacity="0.55"')}${ell(x + s * 0.9, y - s * 0.5, s * 0.9, s * 0.45, p.light, 'opacity="0.55"')}${ell(x, y, s * 0.4, s, p.mid, `stroke="${p.dark}" stroke-width="1.2"`)}${circ(x, y - s, s * 0.34, p.dark)}${circ(x - s * 0.15, y - s * 1.05, s * 0.1, p.glow)}</g>`;
    }).join('');
  },
  machine(r, p) {
    const gear = (x, y, R, teeth) => {
      const pts = [];
      for (let i = 0; i < teeth * 2; i++) { const a = (i / (teeth * 2)) * Math.PI * 2, rad = i % 2 ? R * 0.82 : R; pts.push([x + Math.cos(a) * rad, y + Math.sin(a) * rad]); }
      return poly(pts, p.mid, `stroke="${p.dark}" stroke-width="2"`) + circ(x, y, R * 0.4, p.dark) + circ(x, y, R * 0.2, p.light);
    };
    return `<rect x="${CX - 38}" y="42" width="76" height="62" rx="9" fill="${p.mid}" stroke="${p.dark}" stroke-width="2.5"/>`
      + gear(CX - 50, 100, 24, 9) + gear(CX + 54, 108, 18, 7) + `<rect x="${CX - 26}" y="52" width="52" height="30" rx="6" fill="${p.dark}"/>` + circ(CX, 67, 11, p.glow, `stroke="${p.light}" stroke-width="2"`) + circ(CX, 67, 4.5, p.dark)
      + `<rect x="${CX - 5}" y="22" width="10" height="20" fill="${p.light}" stroke="${p.dark}" stroke-width="2"/>` + circ(CX, 20, 6, p.glow) + `<rect x="${CX - 30}" y="104" width="60" height="22" rx="5" fill="${p.light}" stroke="${p.dark}" stroke-width="2.5"/>`;
  },
  aqua(r, p) {
    const jelly = r() < 0.4;
    if (jelly) {
      return path(`M${CX - 38} 70 Q${CX - 38} 22 ${CX} 22 Q${CX + 38} 22 ${CX + 38} 70 Z`, p.light, 'opacity="0.7"') + [0, 1, 2, 3, 4].map(i => line(`M${CX - 30 + i * 15} 70 q${i % 2 ? 8 : -8} 28 0 54`, p.light, 3, 'opacity="0.6"')).join('') + eyes(CX, 52, 12, 4, p);
    }
    return path(`M${CX - 60} 82 Q${CX - 22} 40 ${CX + 34} 60 L${CX + 62} 38 L${CX + 56} 82 L${CX + 62} 126 L${CX + 34} 104 Q${CX - 22} 124 ${CX - 60} 82 Z`, p.mid, `stroke="${p.dark}" stroke-width="2.5"`)
      + path(`M${CX - 6} 52 L${CX + 6} 26 L${CX + 22} 58 Z`, p.light, 'opacity="0.8"') + circ(CX - 34, 76, 5.5, p.glow, `stroke="${p.dark}" stroke-width="1.6"`) + circ(CX - 34, 76, 2.2, p.dark)
      + [0, 1, 2, 3].map(i => circ(CX - 70 + i * 5, 54 - i * 9, 2 + i * 0.6, p.glow, 'opacity="0.6"')).join('');
  },
  plant(r, p) {
    const leaf = (x, y, a, s) => `<g transform="rotate(${a} ${x} ${y})">${path(`M${x} ${y} q${s} -${s * 0.7} ${s * 1.8} 0 q-${s * 0.8} ${s * 0.7} -${s * 1.8} 0`, p.mid, `stroke="${p.dark}" stroke-width="1.6"`)}</g>`;
    const petals = Array.from({length: 7}, (_, i) => `<g transform="rotate(${i * (360 / 7)} ${CX} 52)">${ell(CX, 36, 8, 15, p.light, `stroke="${p.dark}" stroke-width="1.6"`)}</g>`).join('');
    return line(`M${CX} 132 q-12 -34 0 -62`, p.mid, 7) + leaf(CX, 112, -30, 22) + leaf(CX, 96, 210, 24) + leaf(CX, 80, -40, 18) + petals + circ(CX, 52, 12, p.glow, `stroke="${p.dark}" stroke-width="2"`)
      + eyes(CX, 52, 4, 2.4, {...p, glow: p.dark, dark: p.glow}) + (r() < 0.5 ? path(`M${CX - 8} 54 Q${CX} 64 ${CX + 8} 54`, 'none', `stroke="${p.dark}" stroke-width="1.8"`) : '');
  },
};

// ---------- non-creature cards ----------
function sigil(card, r, p) {
  const n = 3 + Math.floor(r() * 5), out = [];
  for (let k = 0; k < 3; k++) out.push(circ(CX, 75, 20 + k * 17, 'none', `stroke="${p.light}" stroke-width="${1.2 + (2 - k) * 0.5}" opacity="${f(0.85 - k * 0.2)}"`));
  const pts = Array.from({length: n * 2}, (_, i) => { const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, rad = i % 2 ? 22 : 54; return [CX + Math.cos(a) * rad, 75 + Math.sin(a) * rad]; });
  out.push(poly(pts, p.mid, `stroke="${p.glow}" stroke-width="1.8" opacity="0.9"`));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, x = CX + Math.cos(a) * 71, y = 75 + Math.sin(a) * 71; out.push(line(`M${f(x)} ${f(y)} l${f(Math.cos(a + 1.2) * 5)} ${f(Math.sin(a + 1.2) * 5)}`, p.glow, 1.6)); }
  out.push(circ(CX, 75, 9, p.glow), circ(CX, 75, 18, p.glow, 'opacity="0.35"'));
  if (card.sub === 'quick') out.push(line(`M${CX + 6} 30 L${CX - 8} 78 L${CX + 4} 76 L${CX - 10} 124`, p.glow, 3.5));
  if (card.sub === 'aura') for (let k = 0; k < 3; k++) out.push(circ(CX, 75, 78 + k * 12, 'none', `stroke="${p.glow}" stroke-width="1" opacity="${f(0.4 - k * 0.1)}"`));
  if (card.sub === 'gear') out.push(poly([[CX - 3, 18], [CX + 3, 18], [CX + 5, 112], [CX, 124], [CX - 5, 112]], p.glow, `stroke="${p.dark}" stroke-width="2"`), `<rect x="${CX - 20}" y="110" width="40" height="6" rx="3" fill="${p.light}" stroke="${p.dark}" stroke-width="1.6"/>`);
  if (card.sub === 'terrain') { out.length = 0; for (let i = 0; i < 4; i++) { const pts = [[0, H]]; for (let x = 0; x <= W; x += 25) pts.push([x, 78 + i * 16 - r() * 28]); pts.push([W, H]); out.push(poly(pts, i % 2 ? p.mid : p.dark, `opacity="${f(0.55 + i * 0.12)}"`)); } out.push(circ(r() * 120 + 40, 40, 20, p.glow, 'opacity="0.9"'), circ(0, 0, 0, 'none')); }
  return out.join('');
}

function trap(card, r, p) {
  const out = [];
  for (let i = 0; i < 7; i++) out.push(poly([[i * 30 - 10, H], [i * 30 + 5, H - between(r, 24, 50)], [i * 30 + 20, H]], p.dark, `stroke="${p.light}" stroke-width="1.3" opacity="0.9"`));
  if (card.sub === 'counter') out.push(path(`M${CX} 18 L${CX + 46} 34 L${CX + 40} 92 Q${CX + 30} 116 ${CX} 128 Q${CX - 30} 116 ${CX - 40} 92 L${CX - 46} 34 Z`, p.dark, `stroke="${p.light}" stroke-width="3"`), line(`M${CX - 22} 52 L${CX + 22} 100 M${CX + 22} 52 L${CX - 22} 100`, p.glow, 5));
  else {
    out.push(path(`M${CX - 56} 74 Q${CX} 20 ${CX + 56} 74 Q${CX} 128 ${CX - 56} 74 Z`, p.dark, `stroke="${p.light}" stroke-width="3"`), circ(CX, 74, 24, p.mid, `stroke="${p.glow}" stroke-width="2"`), ell(CX, 74, 6, 20, '#000'), circ(CX - 6, 66, 4, p.glow, 'opacity="0.9"'));
    if (card.sub === 'lingering') for (let k = 0; k < 3; k++) out.push(circ(CX, 74, 62 + k * 10, 'none', `stroke="${p.light}" stroke-width="1.4" stroke-dasharray="6 5" opacity="${f(0.7 - k * 0.2)}"`));
  }
  out.push(line(`M0 30 q40 20 80 6 M120 14 q40 24 80 8`, p.light, 2, 'opacity="0.4"'));
  return out.join('');
}

/**
 * Pure function (deterministic). The art of a card as an SVG string.
 * @param {{id: string, type: string, sub: string, element?: string, kind?: string, level?: number}} card
 * @returns {string} A complete <svg> element with viewBox 0 0 200 150.
 * @example cardArt({id: 'x', type: 'creature', sub: 'normal', element: 'frost', kind: 'beast'}).startsWith('<svg') // true
 */
export function cardArt(card) {
  const r = rng(hash(card.id));
  const element = card.element ?? (card.type === 'ambush' ? 'shade' : pick(rng(hash(card.id + 'e')), ['frost', 'ember', 'gale', 'stone', 'spark', 'bloom', 'radiant']));
  const p = PALETTES[element] ?? PALETTES.neutral;
  const uid = `g${hash(card.id).toString(36)}`;
  let subject;
  if (card.type === 'creature') subject = (BODIES[card.kind] ?? BODIES.beast)(r, p);
  else subject = card.type === 'ambush' ? trap(card, r, p) : sigil(card, r, p);
  const scale = card.type === 'creature' && card.kind !== 'swarm' ? 1 + (card.level ?? 4) * 0.012 : 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">`
    + `<defs><linearGradient id="${uid}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.mid}"/><stop offset="1" stop-color="${p.dark}"/></linearGradient>`
    + `<radialGradient id="${uid}r" cx="0.5" cy="0.5" r="0.6"><stop offset="0" stop-color="${p.glow}" stop-opacity="0.55"/><stop offset="1" stop-color="${p.glow}" stop-opacity="0"/></radialGradient>`
    + `<radialGradient id="${uid}v" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></radialGradient></defs>`
    + `<rect width="${W}" height="${H}" fill="url(#${uid}b)"/><rect width="${W}" height="${H}" fill="url(#${uid}r)"/>`
    + motif(element, r, p)
    + `<g transform="translate(${CX} 75) scale(${f(scale)}) translate(${-CX} -75)">${subject}</g>`
    + `<rect width="${W}" height="${H}" fill="url(#${uid}v)"/></svg>`;
}

/** Pure function. A data: URL for the art, for <img src>. */
const ART_URLS = new Map();
/** Query (memoised per card id). The card's art as a data: URL for an <img>. */
export const cardArtUrl = card => {
  if (!ART_URLS.has(card.id)) ART_URLS.set(card.id, `data:image/svg+xml;utf8,${encodeURIComponent(cardArt(card))}`);
  return ART_URLS.get(card.id);
};

/** Pure function. The face-down pattern of a card back, as an SVG string. */
export const cardBackSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="bk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b2a4a"/><stop offset="1" stop-color="#0a1020"/></linearGradient></defs>`
  + `<rect width="100" height="140" fill="url(#bk)"/><rect x="6" y="6" width="88" height="128" rx="6" fill="none" stroke="#7aa2f7" stroke-width="1.5" opacity="0.7"/>`
  + `<path d="M50 28c-10 0-15 8-15 18 0 5-8 10-8 22 0 8 8 13 23 13s23-5 23-13c0-12-8-17-8-22 0-10-5-18-15-18z" fill="#e4e8f0"/><path d="M50 46c-8 0-11 8-11 18s3 18 11 18 11-8 11-18-3-18-11-18z" fill="#0a1020"/>`
  + `<circle cx="44" cy="40" r="2.4" fill="#0a1020"/><circle cx="56" cy="40" r="2.4" fill="#0a1020"/><path d="M47 46l3 5 3-5z" fill="#ffb347"/>`
  + `<g stroke="#7aa2f7" stroke-width="1" opacity="0.5"><path d="M14 112l72 0M14 120l72 0M20 16l60 0"/></g></svg>`;
