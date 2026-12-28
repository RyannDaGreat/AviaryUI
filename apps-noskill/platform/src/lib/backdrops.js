// Parallax backdrops, procedurally pre-rendered once into cached canvases.
// drawBackdrop(ctx, id, camX, camY, viewW, viewH, levelPxW, levelPxH, time, strength = 1)
// ctx is in LOGICAL pixels (1 unit = 1 art pixel). No other transform is applied or required.

const SKY_COLORS = {
  ice: '#cfe6f8', forest: '#8fd0e8', cave: '#120a22', volcano: '#5a1c1e', night: '#0c1430', none: '#bfe0f8',
};
export function backdropSkyColor(id) { return SKY_COLORS[id] || SKY_COLORS.none; }

// ---------------------------------------------------------------- helpers
function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [c, g];
}
function hash(x, y = 0, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((s | 0) + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const mod = (a, n) => ((a % n) + n) % n;
const TAU = Math.PI * 2;
const frac = (u) => u - Math.floor(u);
const ridge = (u) => 1 - Math.abs(2 * frac(u) - 1); // peak 1 at integers+0.5.. smooth triangle wave

function rgb(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function toHex(r, g, b) { const q = (v) => Math.max(0, Math.min(255, Math.round(v))); return '#' + (0x1000000 + (q(r) << 16) + (q(g) << 8) + q(b)).toString(16).slice(1); }
function mix(a, b, t) { const A = rgb(a), B = rgb(b); return toHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }

// periodic smooth value noise: returns f(u) for u in [0,1) with `n` lattice points
function pnoise(seed, n) {
  const a = []; for (let i = 0; i < n; i++) a.push(hash(i, 7, seed));
  return (u) => {
    const x = frac(u) * n, i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f);
    return a[i % n] * (1 - s) + a[(i + 1) % n] * s;
  };
}

function skyStrip(stops, n = 96) {
  const [c, g] = mk(1, n);
  const gr = g.createLinearGradient(0, 0, 0, n);
  for (const [t, col] of stops) gr.addColorStop(t, col);
  g.fillStyle = gr; g.fillRect(0, 0, 1, n);
  return c;
}
// banded (dithered-looking) sky strip: quantise to N bands for chunky pixel feel
function bandedStrip(stops, bands = 24, n = 96) {
  const [c0, g0] = mk(1, n);
  const gr = g0.createLinearGradient(0, 0, 0, n);
  for (const [t, col] of stops) gr.addColorStop(t, col);
  g0.fillStyle = gr; g0.fillRect(0, 0, 1, n);
  const d = g0.getImageData(0, 0, 1, n).data;
  const [c, g] = mk(1, n);
  for (let b = 0; b < bands; b++) {
    const y0 = Math.floor((b * n) / bands), y1 = Math.floor(((b + 1) * n) / bands);
    const yy = Math.min(n - 1, Math.floor((y0 + y1) / 2));
    g.fillStyle = toHex(d[yy * 4], d[yy * 4 + 1], d[yy * 4 + 2]);
    g.fillRect(0, y0, 1, y1 - y0);
  }
  return c;
}

function tileX(ctx, cv, x0, y, viewW) {
  const W = cv.width;
  let x = -mod(Math.round(x0), W);
  for (; x < viewW; x += W) ctx.drawImage(cv, x, Math.round(y));
}

// column-profile layer: top(x) -> fill colour function
function profileLayer(W, H, topFn, colFn) {
  const [c, g] = mk(W, H);
  for (let x = 0; x < W; x++) {
    const top = Math.max(0, Math.round(topFn(x)));
    for (let y = top; y < H; y++) { g.fillStyle = colFn(x, y, top); g.fillRect(x, y, 1, 1); }
  }
  return [c, g];
}

function pine(g, x, base, h, col, colHi, snow) {
  // stacked-triangle pine silhouette
  const tiers = Math.max(3, Math.round(h / 8));
  const trunk = Math.max(1, Math.round(h / 14));
  g.fillStyle = col;
  g.fillRect(Math.round(x - trunk / 2), base - Math.round(h * 0.18), trunk, Math.round(h * 0.18) + 1);
  for (let t = 0; t < tiers; t++) {
    const y1 = base - Math.round(h * 0.12) - Math.round((t * h * 0.88) / tiers);
    const th = Math.round((h * 0.88) / tiers) + 3;
    const wBase = Math.round((h * 0.36) * (1 - t / (tiers + 0.5)) + 2);
    for (let r = 0; r < th; r++) {
      const w = Math.max(1, Math.round((wBase * (r + 1)) / th));
      g.fillStyle = col;
      g.fillRect(Math.round(x - w / 2), y1 - th + r + 1, w, 1);
      if (colHi && r < th - 1 && w > 2) { g.fillStyle = colHi; g.fillRect(Math.round(x - w / 2), y1 - th + r + 1, 1, 1); }
      if (snow && r < 2) { g.fillStyle = snow; g.fillRect(Math.round(x - w / 2) + 1, y1 - th + r + 1, Math.max(1, w - 2), 1); }
    }
  }
}

function progress(camY, viewH, levelPxH) {
  const span = levelPxH - viewH;
  if (!(span > 0)) return 0;
  return Math.max(0, Math.min(1, camY / span));
}

// ---------------------------------------------------------------- builders
// each builder returns { sky, layers:[{cv,speed,range,anchor}], dyn(ctx, st) }
const BUILD = {};

// ---- ICE
BUILD.ice = () => {
  const sky = bandedStrip([[0, '#7fa8e0'], [0.35, '#a9c9ee'], [0.7, '#d6e8f8'], [1, '#f6fbff']], 26);
  const W = 512, H = 190;
  const mountains = (seed, base, A, F, lit, shade, snowC, snowShade, snowFrom) => {
    const n1 = pnoise(seed, 11);
    const top = (x) => {
      const u = x / W;
      return base - (A[0] * ridge(F[0] * u + 0.13 * seed) + A[1] * ridge(F[1] * u + 0.37 * seed) + A[2] * ridge(F[2] * u) + 8 * n1(u));
    };
    const tops = []; for (let x = -3; x < W + 3; x++) tops[x + 3] = top(mod(x, W));
    return profileLayer(W, H, top, (x, y, t) => {
      const tl = tops[mod(x - 2, W) + 3];
      const sd = y - t;
      const isLit = tl >= t;
      let c = isLit ? lit : shade;
      const sn = 2 + Math.min(14, Math.max(0, base - snowFrom - t) * 0.3);
      if (base - snowFrom > t && sd < sn + (hash(x, 5, seed) * 2 | 0)) c = isLit ? snowC : snowShade;
      else if (sd > 5 && hash(x, y, seed) > 0.95) c = mix(c, '#ffffff', 0.18);
      return c;
    });
  };
  const L1 = mountains(1, 168, [58, 26, 10], [2, 5, 9], '#bcd3ee', '#a2bde2', '#ffffff', '#dcebfa', 52);
  const L2 = mountains(2, 176, [50, 22, 9], [3, 7, 13], '#8aaedc', '#7496c8', '#f2f8ff', '#c4d8f0', 34);
  const L3 = mountains(3, 186, [34, 16, 7], [4, 9, 17], '#6688ba', '#5478ae', '#e6f0fc', '#b0c8e8', 22);
  const strip = (() => { // aurora vertical gradient strip
    const [c, g] = mk(1, 64);
    const gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(110,255,200,0)'); gr.addColorStop(0.25, 'rgba(110,255,200,0.9)'); gr.addColorStop(0.6, 'rgba(70,220,230,0.7)'); gr.addColorStop(0.85, 'rgba(190,120,255,0.45)'); gr.addColorStop(1, 'rgba(190,120,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 1, 64);
    return c;
  })();
  const strip2 = (() => {
    const [c, g] = mk(1, 64);
    const gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(255,150,230,0)'); gr.addColorStop(0.3, 'rgba(255,150,230,0.8)'); gr.addColorStop(0.7, 'rgba(160,140,255,0.6)'); gr.addColorStop(1, 'rgba(120,200,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 1, 64);
    return c;
  })();
  const dyn = (ctx, st) => {
    const { viewW, viewH, time, camX, s } = st;
    // aurora ribbons
    const ribbons = [[strip, 0.10, 0.24, 0.0], [strip2, 0.20, 0.17, 2.1], [strip, 0.04, 0.30, 4.2]];
    const prev = ctx.globalAlpha;
    for (const [img, by, hf, ph] of ribbons) {
      for (let x = 0; x < viewW; x += 3) {
        const wx = x + camX * 0.05 * s;
        const top = viewH * by + Math.sin(wx * 0.021 + time * 0.45 + ph) * 16 + Math.sin(wx * 0.053 - time * 0.7 + ph) * 6;
        const h = viewH * hf + Math.sin(wx * 0.031 + time * 0.3 + ph * 2) * 12 + 20;
        ctx.globalAlpha = Math.max(0, Math.min(1, 0.3 + 0.22 * Math.sin(wx * 0.11 + time * 1.4 + ph)));
        ctx.drawImage(img, 0, 0, 1, 64, x, Math.round(top), 3, Math.round(h));
      }
    }
    ctx.globalAlpha = prev;
  };
  const snow = (ctx, st) => {
    const { viewW, viewH, time, camX, s } = st;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 44; i++) {
      const sp = 14 + hash(i, 1, 5) * 16, layer = 0.5 + hash(i, 2, 5) * 0.5;
      const x = mod(hash(i, 3, 5) * viewW + Math.sin(time * 0.6 + i) * 5 - time * 5 * layer - camX * 0.3 * layer * s, viewW);
      const y = mod(hash(i, 4, 5) * viewH + time * sp * layer, viewH);
      const sz = layer > 0.8 ? 2 : 1;
      ctx.globalAlpha = 0.55 + 0.4 * layer;
      ctx.fillRect(Math.round(x), Math.round(y), sz, sz);
    }
    ctx.globalAlpha = 1;
  };
  return {
    sky,
    layers: [
      { cv: L1[0], speed: 0.08, range: 18 }, { cv: L2[0], speed: 0.16, range: 26 }, { cv: L3[0], speed: 0.3, range: 34 },
    ],
    pre: dyn, post: snow,
  };
};

// ---- FOREST
BUILD.forest = () => {
  const sky = bandedStrip([[0, '#4a98d8'], [0.5, '#8cd0ec'], [1, '#d8f4f0']], 24);
  const W = 512, H = 170;
  const hills = (seed, base, a1, a2, col, colHi, pcol, pcolHi, pineH, pineN, topShade) => {
    const n1 = pnoise(seed, 9);
    const top = (x) => { const u = x / W; return base - (a1 * (0.5 + 0.5 * Math.sin(TAU * (2 * u + seed * 0.21))) + a2 * (0.5 + 0.5 * Math.sin(TAU * (5 * u + seed * 0.57))) + 6 * n1(u)); };
    const [c, g] = profileLayer(W, H, top, (x, y, t) => {
      const d = y - t;
      let cc = d < 2 ? colHi : col;
      if (d > 4 && hash(x, y, seed) > 0.93) cc = mix(col, '#000000', 0.12);
      return cc;
    });
    for (let i = 0; i < pineN; i++) {
      const px0 = Math.round(hash(i, 11, seed) * W), hh = pineH[0] + hash(i, 12, seed) * (pineH[1] - pineH[0]);
      const b = Math.round(top(px0)) + 3;
      for (const off of [0, -W, W]) pine(g, px0 + off, b, hh, pcol, pcolHi, null);
    }
    void topShade;
    return [c, g];
  };
  const L1 = hills(1, 120, 20, 8, '#79c0a8', '#9ad4b8', '#62ab98', '#78c0a8', [14, 20], 30);
  const L2 = hills(2, 138, 22, 9, '#47a070', '#62b886', '#2f8160', '#43986f', [22, 32], 22);
  const L3 = hills(3, 156, 16, 7, '#26704c', '#3c8c5e', '#165038', '#246e4c', [34, 48], 13);
  // clouds
  const mkCloud = (w, h, seed) => {
    const [c, g] = mk(w, h);
    const bs = [];
    const n = 4 + (seed % 3);
    for (let i = 0; i < n; i++) bs.push([w * (0.18 + 0.64 * i / (n - 1)), h * (0.62 - 0.22 * Math.sin(Math.PI * i / (n - 1)) - 0.1 * hash(i, 1, seed)), h * (0.26 + 0.22 * Math.sin(Math.PI * (i + 0.5) / n)), 0]);
    for (const [cx, cy, r] of bs) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = x + 0.5 - cx, dy = (y + 0.5 - cy) * 1.1;
        if (dx * dx + dy * dy <= r * r && y < h * 0.82) {
          const l = (dx * -0.4 + dy * -0.9) / r;
          g.fillStyle = l > 0.1 ? '#ffffff' : l > -0.55 ? '#f0f8ff' : '#cfe4f4';
          g.fillRect(x, y, 1, 1);
        }
      }
    }
    // flat-ish base
    for (let x = 0; x < w; x++) { for (let y = Math.floor(h * 0.7); y < Math.floor(h * 0.82); y++) { const id = g.getImageData(x, y, 1, 1).data; if (id[3]) { g.fillStyle = y > h * 0.78 ? '#bcd6ee' : '#d8e8f6'; g.fillRect(x, y, 1, 1); } } }
    return c;
  };
  const clouds = [mkCloud(64, 26, 1), mkCloud(90, 32, 2), mkCloud(48, 20, 3), mkCloud(72, 28, 4)];
  const pre = (ctx, st) => {
    const { viewW, viewH, time, camX, s } = st;
    for (let i = 0; i < 7; i++) {
      const cv = clouds[i % 4];
      const sp = 2 + hash(i, 2, 8) * 4;
      const span = viewW + cv.width + 40;
      const x = mod(hash(i, 1, 8) * span + time * sp - camX * (0.03 + 0.02 * (i % 3)) * s, span) - cv.width - 20;
      const y = viewH * (0.05 + 0.4 * hash(i, 3, 8));
      ctx.drawImage(cv, Math.round(x), Math.round(y));
    }
  };
  return { sky, layers: [{ cv: L1[0], speed: 0.07, range: 14 }, { cv: L2[0], speed: 0.16, range: 22 }, { cv: L3[0], speed: 0.3, range: 30 }], pre };
};

// ---- CAVE
BUILD.cave = () => {
  const sky = bandedStrip([[0, '#0a0614'], [0.45, '#170f30'], [0.8, '#12283a'], [1, '#0e3a44']], 20);
  const W = 512;
  const spikes = (seed, len, amp, F, colA, colB, edge, fromTop, H) => {
    const n1 = pnoise(seed, 13);
    const top = (x) => { const u = x / W; return len + amp * (0.6 * Math.pow(ridge(F[0] * u + seed * 0.31), 1.6) + 0.5 * Math.pow(ridge(F[1] * u + seed * 0.7), 2) + 0.35 * n1(u)); };
    const [c, g] = mk(W, H);
    for (let x = 0; x < W; x++) {
      const l = Math.round(top(x)); const lp = Math.round(top(mod(x - 1, W)));
      for (let y = 0; y < l; y++) {
        const yy = fromTop ? y : H - 1 - y;
        const d = l - y; // distance to tip
        let col = (x + y) % 9 === 0 ? colB : colA;
        if (x % 7 < 1) col = colB;
        if (l < lp && d < 9) col = edge; // lit slope (left edge)
        if (d <= 1) col = mix(colA, edge, 0.3);
        g.fillStyle = col; g.fillRect(x, yy, 1, 1);
      }
    }
    return c;
  };
  const sA = spikes(1, 6, 70, [3, 8], '#150d2c', '#1a1236', '#2a2052', true, 150);
  const sB = spikes(2, 4, 60, [4, 10], '#0f0a22', '#150d2c', '#25305a', false, 150);
  const sC = spikes(3, 8, 56, [5, 11], '#0b071a', '#10081f', '#1c4a5a', true, 140);
  const sD = spikes(4, 3, 34, [6, 13], '#080514', '#0c0818', '#2a5a6a', false, 100);
  // crystal glints baked as positions
  const glints = [];
  for (let i = 0; i < 22; i++) glints.push([hash(i, 1, 21), hash(i, 2, 21), hash(i, 3, 21)]);
  const spores = [];
  for (let i = 0; i < 34; i++) spores.push(i);
  const post = (ctx, st) => {
    const { viewW, viewH, time, camX, s } = st;
    // crystal glints
    for (let i = 0; i < glints.length; i++) {
      const [a, b, ph] = glints[i];
      const x = mod(a * viewW * 1.6 - camX * 0.2 * s, viewW), y = 12 + b * (viewH - 24);
      const tw = Math.sin(time * 2 + ph * 20);
      if (tw > 0.55) {
        const col = i % 3 === 0 ? '#c8a8ff' : i % 3 === 1 ? '#7ff7e6' : '#ff9ae8';
        ctx.fillStyle = col; ctx.globalAlpha = (tw - 0.5) * 1.6;
        const X = Math.round(x), Y = Math.round(y);
        ctx.fillRect(X, Y, 1, 1);
        if (tw > 0.8) { ctx.fillRect(X - 1, Y, 3, 1); ctx.fillRect(X, Y - 1, 1, 3); }
      }
    }
    // spores
    for (const i of spores) {
      const layer = 0.4 + hash(i, 9, 22) * 0.6;
      const x = mod(hash(i, 1, 22) * viewW + Math.sin(time * 0.5 + i * 1.7) * 9 - camX * 0.35 * layer * s, viewW);
      const y = mod(hash(i, 2, 22) * viewH - time * (3 + 5 * layer) + Math.sin(time * 0.8 + i) * 3, viewH);
      const fl = 0.55 + 0.45 * Math.sin(time * 2.2 + i * 2.3);
      const teal = i % 3 !== 0;
      ctx.fillStyle = teal ? '#7ff7e6' : '#ff9ae8';
      ctx.globalAlpha = 0.2 * fl;
      ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
      ctx.globalAlpha = 0.55 + 0.45 * fl;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
    ctx.globalAlpha = 1;
  };
  return {
    sky,
    layers: [
      { cv: sA, speed: 0.06, range: 10, anchor: 'top' }, { cv: sB, speed: 0.1, range: 16 },
      { cv: sC, speed: 0.2, range: 14, anchor: 'top' }, { cv: sD, speed: 0.32, range: 20 },
    ],
    post,
  };
};

// ---- VOLCANO
BUILD.volcano = () => {
  const sky = bandedStrip([[0, '#1c0a1c'], [0.35, '#5a1a28'], [0.7, '#c4402a'], [1, '#ff9a3c']], 28);
  const W = 512, H = 200;
  const ridgeLayer = (seed, base, amp, col, colHi) => {
    const n1 = pnoise(seed, 8);
    return profileLayer(W, H, (x) => { const u = x / W; return base - amp * (0.55 * ridge(3 * u + seed) + 0.3 * ridge(7 * u + seed * 0.3) + 0.4 * n1(u)); }, (x, y, t) => (y - t < 2 ? colHi : col));
  };
  const far = ridgeLayer(1, 150, 55, '#6a2030', '#8a3038');
  // volcanoes with lava streaks
  const volcanoes = (seed, cols, peaks, baseY, glowCanvas) => {
    const [c, g] = mk(W, H);
    const [gc, gg] = mk(W, H); // glow layer (lava)
    for (const [px0, h, wBase] of peaks) {
      for (const off of [0, -W, W]) {
        const cx = px0 + off;
        const topW = 14;
        for (let y = 0; y < h; y++) {
          const t = y / h;
          const half = topW / 2 + (wBase / 2 - topW / 2) * Math.pow(t, 0.8);
          const yy = baseY - h + y;
          const x0 = Math.round(cx - half), x1 = Math.round(cx + half);
          for (let x = x0; x < x1; x++) {
            if (x < 0 || x >= W) continue;
            const side = (x - cx) / half;
            let col = side < -0.3 ? cols[1] : cols[0];
            if (hash(x, yy, seed) > 0.94) col = cols[2];
            g.fillStyle = col; g.fillRect(x, yy, 1, 1);
          }
        }
        // crater rim
        g.fillStyle = cols[2]; g.fillRect(Math.round(cx - topW / 2), baseY - h, topW, 1);
        // glowing crater
        gg.fillStyle = '#ffb040'; gg.fillRect(Math.round(cx - topW / 2 + 1), baseY - h, topW - 2, 2);
        gg.fillStyle = '#fff0a0'; gg.fillRect(Math.round(cx - 3), baseY - h, 6, 1);
        // lava streaks
        for (let k = 0; k < 3; k++) {
          let x = cx + (k - 1) * 3 + (hash(k, 4, seed) - 0.5) * 3;
          for (let y = 1; y < h * (0.45 + 0.2 * hash(k, 6, seed)); y++) {
            x += (hash(y, k, seed) - 0.5) * 1.1 + (k - 1) * 0.28;
            const yy = baseY - h + y;
            gg.fillStyle = y % 7 < 3 ? '#ff9a2a' : '#ff5a1a';
            gg.fillRect(Math.round(x), yy, 1, 1);
            if (k === 1 && y % 3 === 0) { gg.fillStyle = '#ffd860'; gg.fillRect(Math.round(x), yy, 1, 1); }
          }
        }
      }
    }
    return [c, gc];
  };
  const [vFar, vFarGlow] = volcanoes(5, ['#3a1424', '#2a0e1a', '#4a1c2a'], [[130, 100, 190], [390, 76, 150]], 190);
  const [vNear, vNearGlow] = volcanoes(6, ['#24101a', '#180a12', '#341624'], [[250, 112, 230], [30, 70, 150], [480, 62, 130]], 200);
  const foreground = profileLayer(W, H, (x) => { const u = x / W; return 178 - 14 * (0.5 + 0.5 * Math.sin(TAU * (3 * u + 0.1))) - 8 * ridge(9 * u) - 4 * ridge(17 * u); }, (x, y, t) => (y - t < 1 ? '#4a2430' : y - t < 3 ? '#2a1420' : hash(x, y, 9) > 0.992 ? '#ff6a1a' : '#1a0a14'));
  // smoke blobs
  const smokeStrip = (seed) => {
    const [c0, g0] = mk(W, 64);
    for (let i = 0; i < 34; i++) {
      const cx = hash(i, 1, seed) * W, cy = 20 + hash(i, 2, seed) * 26, r = 6 + hash(i, 3, seed) * 12;
      for (const off of [0, -W, W]) { g0.fillStyle = 'rgba(0,0,0,0.38)'; g0.beginPath(); g0.ellipse(cx + off, cy, r * 1.6, r * 0.75, 0, 0, TAU); g0.fill(); }
    }
    const id = g0.getImageData(0, 0, W, 64), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3] / 255;
      if (a > 0.6) { d[i] = 0x2a; d[i + 1] = 0x12; d[i + 2] = 0x1c; d[i + 3] = 255; }
      else if (a > 0.3) { d[i] = 0x44; d[i + 1] = 0x1c; d[i + 2] = 0x28; d[i + 3] = 255; }
      else d[i + 3] = 0;
    }
    const [c, g] = mk(W, 64); g.putImageData(id, 0, 0);
    return c;
  };
  const smoke1 = smokeStrip(1), smoke2 = smokeStrip(4);
  const pre = (ctx, st) => { // smoke band behind far volcanoes handled in layers; glow drawn in post
    void ctx; void st;
  };
  const glowDraw = (ctx, st, cv, speed, range, t0) => {
    const { viewH, viewW, camX, s, p, time } = st;
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(time * 1.7 + t0);
    tileX(ctx, cv, camX * speed * s, viewH - cv.height + range * (1 - p), viewW);
    ctx.globalAlpha = 1;
  };
  const post = (ctx, st) => {
    const { viewW, viewH, time, camX, s, p } = st;
    // embers
    for (let i = 0; i < 46; i++) {
      const layer = 0.5 + hash(i, 1, 31) * 0.5;
      const x = mod(hash(i, 2, 31) * viewW + Math.sin(time * 0.9 + i * 1.3) * 8 + time * 3 - camX * 0.4 * layer * s, viewW);
      const y = mod(hash(i, 3, 31) * viewH - time * (10 + 18 * layer), viewH);
      const fl = 0.5 + 0.5 * Math.sin(time * 6 + i * 4.1);
      ctx.globalAlpha = 0.5 + 0.5 * fl;
      ctx.fillStyle = fl > 0.6 ? '#ffd860' : (i % 2 ? '#ff7a2a' : '#ff9a3a');
      ctx.fillRect(Math.round(x), Math.round(y), layer > 0.8 ? 2 : 1, 1 + (layer > 0.9 ? 1 : 0));
    }
    ctx.globalAlpha = 1;
    void p;
  };
  return {
    sky,
    layers: [
      { cv: far[0], speed: 0.05, range: 12 },
      { cv: smoke1, speed: 0.07, range: 20, drift: 4, alpha: 0.8, lift: 70 },
      { cv: vFar, speed: 0.1, range: 16, glow: vFarGlow },
      { cv: smoke2, speed: 0.12, range: 22, drift: -7, alpha: 0.7, lift: 50 },
      { cv: vNear, speed: 0.22, range: 22, glow: vNearGlow },
      { cv: foreground[0], speed: 0.38, range: 28 },
    ],
    pre, post, glowDraw,
  };
};

// ---- NIGHT
BUILD.night = () => {
  const sky = bandedStrip([[0, '#04061a'], [0.5, '#111c46'], [1, '#2c4a80']], 26);
  const W = 512, H = 170;
  const hills = (seed, base, a1, a2, col, colHi) => {
    const n1 = pnoise(seed, 9);
    return profileLayer(W, H, (x) => { const u = x / W; return base - (a1 * (0.5 + 0.5 * Math.sin(TAU * (2 * u + seed * 0.3))) + a2 * (0.5 + 0.5 * Math.sin(TAU * (4 * u + seed * 0.8))) + 5 * n1(u)); },
      (x, y, t) => (y - t < 1 ? colHi : hash(x, y, seed) > 0.985 ? colHi : col));
  };
  const h1 = hills(1, 140, 40, 14, '#162552', '#34508c');
  const h2 = hills(2, 154, 34, 12, '#0e1838', '#243a72');
  const h3 = hills(3, 166, 22, 8, '#060c22', '#162450');
  // moon
  const [moon, mg] = mk(48, 48);
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    const dx = x + 0.5 - 24, dy = y + 0.5 - 24, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 13) {
      let col = '#fff7d8';
      const l = (dx * -0.5 + dy * -0.5) / 13;
      if (l > 0.35) col = '#e0d4a8';
      for (const [cx, cy, r] of [[19, 19, 3], [28, 25, 4], [22, 30, 2.4], [29, 17, 2]]) { const q = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (q < r) col = q > r - 1 ? '#fff0c0' : '#d8c898'; }
      mg.fillStyle = col; mg.fillRect(x, y, 1, 1);
    } else if (d < 22) {
      const a = 1 - (d - 13) / 9; if (a > 0.05 && (x + y) % 2 === 0) { mg.fillStyle = 'rgba(255,244,200,' + (0.18 * a).toFixed(2) + ')'; mg.fillRect(x, y, 1, 1); }
      if (d < 16) { mg.fillStyle = 'rgba(255,244,200,0.18)'; mg.fillRect(x, y, 1, 1); }
    }
  }
  const stars = [];
  for (let i = 0; i < 90; i++) stars.push([hash(i, 1, 41), hash(i, 2, 41) * 0.8, hash(i, 3, 41)]);
  const pre = (ctx, st) => {
    const { viewW, viewH, time, camX, s, p } = st;
    for (let i = 0; i < stars.length; i++) {
      const [a, b, ph] = stars[i];
      const x = mod(a * viewW * 1.4 - camX * 0.02 * s * (0.5 + ph), viewW), y = b * viewH * 0.78 - p * 3 * ph;
      const tw = 0.5 + 0.5 * Math.sin(time * (1 + ph * 2.5) + ph * 30);
      const big = ph > 0.86;
      ctx.globalAlpha = 0.35 + 0.65 * tw;
      ctx.fillStyle = ph > 0.7 ? '#ffe9c0' : ph < 0.2 ? '#bcd8ff' : '#ffffff';
      const X = Math.round(x), Y = Math.round(y);
      ctx.fillRect(X, Y, 1, 1);
      if (big) { ctx.globalAlpha = (0.3 + 0.7 * tw) * 0.8; ctx.fillRect(X - 1, Y, 3, 1); ctx.fillRect(X, Y - 1, 1, 3); }
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(moon, Math.round(viewW * 0.72 - camX * 0.03 * s - 24), Math.round(viewH * 0.12 - p * 4));
  };
  return { sky, layers: [{ cv: h1[0], speed: 0.07, range: 14 }, { cv: h2[0], speed: 0.16, range: 22 }, { cv: h3[0], speed: 0.32, range: 30 }], pre };
};

// ---- NONE
BUILD.none = () => ({ sky: bandedStrip([[0, '#a6d4f4'], [0.6, '#d4ecfb'], [1, '#f1f9ff']], 22), layers: [] });

// ---------------------------------------------------------------- draw
const _built = {};
export function drawBackdrop(ctx, id, camX, camY, viewW, viewH, levelPxW, levelPxH, time, strength = 1) {
  const key = BUILD[id] ? id : 'none';
  const B = _built[key] || (_built[key] = BUILD[key]());
  const s = Math.max(0, Math.min(1.5, +strength || 0));
  const p = progress(camY || 0, viewH, levelPxH || viewH);
  const st = { camX: camX || 0, viewW, viewH, time: time || 0, s, p };
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  ctx.drawImage(B.sky, 0, 0, 1, B.sky.height, 0, 0, viewW, viewH);
  if (B.pre) B.pre(ctx, st);
  for (const L of B.layers) {
    const cv = L.cv;
    const range = L.range * Math.min(1, s + 0.0);
    const x0 = (camX || 0) * L.speed * s + (L.drift ? (time || 0) * L.drift : 0);
    let y;
    if (L.anchor === 'top') y = -L.range * 0.5 - p * range * 0.6;
    else y = viewH - cv.height + (L.lift ? -L.lift + L.lift * 0 : 0) + range * (1 - p);
    if (L.alpha) ctx.globalAlpha = L.alpha;
    tileX(ctx, cv, x0, L.lift ? viewH - cv.height - L.lift + range * (1 - p) + cv.height * 0.35 : y, viewW);
    ctx.globalAlpha = 1;
    if (L.glow && B.glowDraw) B.glowDraw(ctx, st, L.glow, L.speed, range, L.speed * 40);
  }
  if (B.post) B.post(ctx, st);
  ctx.restore();
}
