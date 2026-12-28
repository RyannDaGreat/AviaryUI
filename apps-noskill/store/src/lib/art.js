// Procedural vector backdrops for product imagery (SVG data URIs), themed per store motif.
import { hashStr, rng, shade } from './util.js';

const cache = new Map();

function lum(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return 200;
  const n = parseInt(m[1], 16);
  return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
}

const wrap = (inner, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 720" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${inner}</svg>`;

function peaks(r, c0, c1, deep, accent, view) {
  const dark = lum(c0) < 120;
  const bg = `<rect width="720" height="720" fill="url(#g)"/>`;
  const defs = `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>`;
  if (view === 'hero' || view === 'side') {
    const y = view === 'side' ? 520 : 560;
    return wrap(
      `${bg}<circle cx="${180 + r() * 360}" cy="${150 + r() * 80}" r="${120 + r() * 40}" fill="#fff" opacity=".35"/>
       <path d="M0 ${y} Q 180 ${y - 30} 360 ${y - 10} T 720 ${y - 20} V720 H0Z" fill="${deep}" opacity=".07"/>
       <ellipse cx="360" cy="${y + 90}" rx="330" ry="70" fill="#fff" opacity=".35"/>`,
      defs,
    );
  }
  if (view === 'top') {
    let lines = '';
    for (let i = 0; i < 14; i++) {
      const cx = 360 + (r() - 0.5) * 80, cy = 360 + (r() - 0.5) * 80;
      lines += `<ellipse cx="${cx}" cy="${cy}" rx="${40 + i * 26}" ry="${30 + i * 21}" fill="none" stroke="${deep}" stroke-opacity="${0.12 - i * 0.005}" stroke-width="2" transform="rotate(${r() * 40 - 20} 360 360)"/>`;
    }
    return wrap(`${bg}${lines}`, defs);
  }
  if (view === 'detail') {
    let dots = '';
    for (let i = 0; i < 16; i++)
      dots += `<circle cx="${r() * 720}" cy="${r() * 720}" r="${20 + r() * 80}" fill="${i % 3 ? '#fff' : accent}" opacity="${0.12 + r() * 0.18}"/>`;
    return wrap(`${bg}${dots}`, defs);
  }
  // scene: layered mountains, sun, pines
  const layer = (base, amp, col, op) => {
    let d = `M0 720 V${base}`;
    let x = 0;
    while (x < 720) {
      const w = 60 + r() * 90;
      d += ` L${x + w / 2} ${base - amp * (0.4 + r() * 0.8)} L${x + w} ${base + 12 * r()}`;
      x += w;
    }
    return `<path d="${d} V720 Z" fill="${col}" opacity="${op}"/>`;
  };
  let pines = '';
  for (let i = 0; i < 16; i++) {
    const x = r() * 720, h = 40 + r() * 70, y = 640 + r() * 50;
    pines += `<path d="M${x} ${y - h} l${h * 0.28} ${h * 0.55} h${-h * 0.14} l${h * 0.2} ${h * 0.45} h${-h * 0.68} l${h * 0.2} ${-h * 0.45} h${-h * 0.14}z" fill="${deep}" opacity="${0.55 + r() * 0.3}"/>`;
  }
  return wrap(
    `${bg}<circle cx="${480 + r() * 120}" cy="${140 + r() * 60}" r="70" fill="${accent}" opacity="${dark ? 0.9 : 0.75}"/>
     ${layer(430, 190, deep, 0.18)}${layer(500, 150, deep, 0.3)}${layer(570, 110, deep, 0.5)}
     <rect y="620" width="720" height="100" fill="${shade(deep, 0.1)}" opacity=".85"/>${pines}
     <ellipse cx="360" cy="690" rx="260" ry="40" fill="#000" opacity=".12"/>`,
    defs,
  );
}

function steam(r, c0, c1, deep, accent, view) {
  const defs = `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>`;
  const bg = `<rect width="720" height="720" fill="url(#g)"/>`;
  const wisp = (x, y, h, op, w = 8) => {
    const a = 20 + r() * 20;
    return `<path d="M${x} ${y} c${a} ${-h * 0.2} ${-a} ${-h * 0.35} 0 ${-h * 0.5} s${a} ${-h * 0.3} 0 ${-h * 0.5}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" opacity="${op}"/>`;
  };
  const bean = (x, y, s, rot, col, op) =>
    `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" opacity="${op}"><ellipse rx="20" ry="30" fill="${col}"/><path d="M0 -28 C-9 -8 9 8 0 28" fill="none" stroke="${c1}" stroke-width="3" stroke-linecap="round"/></g>`;
  if (view === 'hero' || view === 'side') {
    return wrap(`${bg}<circle cx="360" cy="330" r="250" fill="#fff" opacity=".35"/>${wisp(250, 250, 160, 0.35)}${wisp(480, 220, 130, 0.25)}<ellipse cx="360" cy="${view === 'side' ? 600 : 620}" rx="320" ry="60" fill="${deep}" opacity=".08"/>`, defs);
  }
  if (view === 'top') {
    let s = '';
    for (let i = 0; i < 40; i++) s += bean(r() * 720, r() * 720, 0.7 + r() * 0.8, r() * 360, deep, 0.07 + r() * 0.1);
    for (let i = 0; i < 3; i++) s += `<circle cx="${100 + r() * 520}" cy="${100 + r() * 520}" r="${60 + r() * 50}" fill="none" stroke="${deep}" stroke-width="8" opacity=".08"/>`;
    return wrap(`${bg}${s}`, defs);
  }
  if (view === 'detail') {
    let s = '';
    for (let i = 0; i < 14; i++) s += `<circle cx="${r() * 720}" cy="${r() * 720}" r="${20 + r() * 70}" fill="${i % 3 ? '#fff' : accent}" opacity="${0.12 + r() * 0.18}"/>`;
    return wrap(`${bg}${s}`, defs);
  }
  // scene: arched window, shelf with beans, steam
  let beans = '';
  for (let i = 0; i < 26; i++) beans += bean(30 + r() * 660, 640 + r() * 60, 0.55 + r() * 0.5, r() * 360, deep, 0.5 + r() * 0.4);
  return wrap(
    `${bg}<path d="M130 520 V250 a230 230 0 0 1 460 0 V520z" fill="#fff" opacity=".45"/>
     <path d="M360 20 V520 M130 300 H590" stroke="${c1}" stroke-width="10" opacity=".7"/>
     ${wisp(300, 480, 220, 0.4, 10)}${wisp(430, 470, 180, 0.3, 8)}${wisp(360, 520, 260, 0.2, 12)}
     <rect y="590" width="720" height="130" fill="${deep}" opacity=".78"/>
     <rect y="590" width="720" height="10" fill="${accent}" opacity=".7"/>${beans}`,
    defs,
  );
}

function grid(r, c0, c1, deep, accent, view) {
  const dark = lum(c0) < 140;
  const defs = `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>`;
  const bg = `<rect width="720" height="720" fill="url(#g)"/>`;
  const ink = dark ? '#ffffff' : deep;
  const wave = (y, amp, f, op, col = accent, w = 3) => {
    let d = `M0 ${y}`;
    for (let x = 0; x <= 720; x += 12) d += ` L${x} ${y + Math.sin(x * f + r() * 0.02) * amp}`;
    return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" opacity="${op}"/>`;
  };
  const floor = (y0, op) => {
    let s = '';
    for (let i = -12; i <= 12; i++) s += `<line x1="${360 + i * 24}" y1="${y0}" x2="${360 + i * 140}" y2="720" stroke="${accent}" stroke-opacity="${op}" stroke-width="2"/>`;
    for (let j = 0; j < 9; j++) {
      const y = y0 + (720 - y0) * Math.pow(j / 8, 1.8);
      s += `<line x1="0" y1="${y}" x2="720" y2="${y}" stroke="${accent}" stroke-opacity="${op}" stroke-width="2"/>`;
    }
    return s;
  };
  if (view === 'hero' || view === 'side') {
    return wrap(`${bg}<circle cx="360" cy="340" r="240" fill="${accent}" opacity=".10"/>${wave(view === 'side' ? 200 : 170, 18, 0.02, 0.35)}${floor(560, 0.18)}`, defs);
  }
  if (view === 'top') {
    let s = '';
    for (let i = 1; i < 12; i++) s += `<line x1="${i * 60}" y1="0" x2="${i * 60}" y2="720" stroke="${ink}" stroke-opacity=".07"/><line y1="${i * 60}" x1="0" y2="${i * 60}" x2="720" stroke="${ink}" stroke-opacity=".07"/>`;
    for (let i = 0; i < 6; i++) s += wave(100 + i * 110, 25 + r() * 20, 0.015 + r() * 0.02, 0.25);
    return wrap(`${bg}${s}`, defs);
  }
  if (view === 'detail') {
    let s = '';
    for (let i = 0; i < 12; i++) s += `<circle cx="${r() * 720}" cy="${r() * 720}" r="${20 + r() * 80}" fill="${accent}" opacity="${0.06 + r() * 0.16}"/>`;
    return wrap(`${bg}${s}`, defs);
  }
  // scene: retro sun with stripes + grid floor + waves
  let stripes = '';
  for (let i = 0; i < 6; i++) stripes += `<rect x="190" y="${230 + i * 26}" width="340" height="${3 + i * 2.5}" fill="${c0}"/>`;
  return wrap(
    `${bg}<circle cx="360" cy="300" r="170" fill="${accent}" opacity=".85"/>${stripes}
     <rect y="470" width="720" height="250" fill="${deep}" opacity=".85"/>${floor(470, 0.5)}
     ${wave(120, 20, 0.018, 0.5, ink, 2)}${wave(150, 14, 0.03, 0.3, ink, 2)}`,
    defs,
  );
}

/** Returns a CSS `url("data:...")` value. */
export function backdropURL(motif, bg, view, seed, accent, deep) {
  const key = [motif, bg[0], bg[1], view, seed, accent, deep].join('|');
  if (cache.has(key)) return cache.get(key);
  const r = rng(hashStr(seed + view));
  const fn = motif === 'steam' ? steam : motif === 'grid' ? grid : peaks;
  const svg = fn(r, bg[0], bg[1], deep, accent, view);
  const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  cache.set(key, url);
  return url;
}

/** Fallback "poster" used when WebGL is unavailable: a simple vector monogram. */
export function posterDataURI(color, label) {
  const initials = String(label || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  const svg = wrap(
    `<ellipse cx="360" cy="560" rx="200" ry="30" fill="#000" opacity=".15"/>
     <rect x="170" y="150" width="380" height="400" rx="70" fill="${color}"/>
     <rect x="170" y="150" width="380" height="400" rx="70" fill="url(#s)"/>
     <text x="360" y="395" font-family="system-ui,sans-serif" font-weight="700" font-size="180" text-anchor="middle" fill="#fff" opacity=".9">${initials}</text>`,
    `<linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>`,
  );
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
