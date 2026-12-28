// Penguin Motion - procedurally generated demo scenes.
// Every draw(ctx, t, w, h, p) is a pure, deterministic function of its arguments.
// No imports, no external assets, no Math.random.

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const fract = (x) => x - Math.floor(x);
const mod = (a, n) => ((a % n) + n) % n;
const easeOutBack = (x, s = 1.70158) => {
  x = clamp(x);
  const c = x - 1;
  return 1 + (s + 1) * c * c * c + s * c * c;
};
const easeOutCubic = (x) => 1 - Math.pow(1 - clamp(x), 3);

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function ihash(x) {
  x |= 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
// deterministic hash of up to three integers -> [0,1)
function hash(a, b = 0, c = 0) {
  return ihash(Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177) + 0x1b873593);
}
// smooth 1D value noise -> [0,1)
function vnoise(x, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return lerp(hash(i, seed), hash(i + 1, seed), s);
}
function ridged(x, seed) {
  let v = 0, a = 0.5, f = 1, sum = 0;
  for (let o = 0; o < 4; o++) {
    v += (1 - Math.abs(2 * vnoise(x * f, seed + o * 17) - 1)) * a;
    sum += a;
    a *= 0.5;
    f *= 2.13;
  }
  return v / sum;
}

const _cc = new Map();
function rgbOf(c) {
  let v = _cc.get(c);
  if (v) return v;
  if (_cc.size > 3000) _cc.clear();
  let m;
  if (typeof c === 'string' && c[0] === '#') {
    let s = c.slice(1);
    if (s.length === 3 || s.length === 4) s = s.split('').map((x) => x + x).join('');
    v = [parseInt(s.slice(0, 2), 16) || 0, parseInt(s.slice(2, 4), 16) || 0, parseInt(s.slice(4, 6), 16) || 0, 1];
  } else if (typeof c === 'string' && (m = c.match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?/))) {
    v = [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
  } else v = [255, 255, 255, 1];
  _cc.set(c, v);
  return v;
}
function rgba(c, a = 1) {
  const v = rgbOf(c);
  return `rgba(${v[0]},${v[1]},${v[2]},${a})`;
}
function mixc(a, b, t, al = 1) {
  const A = rgbOf(a), B = rgbOf(b);
  return `rgba(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))},${al})`;
}
function vgrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const s of stops) g.addColorStop(s[0], s[1]);
  return g;
}
function hgrad(ctx, x0, x1, stops) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  for (const s of stops) g.addColorStop(s[0], s[1]);
  return g;
}
// soft radial glow (use with 'lighter' for light, or source-over for haze).
// Built from two stacked 2-stop gradients: multi-stop gradients are ~3x slower in software raster.
function glow(ctx, x, y, r, col, a0 = 1) {
  const v = rgbOf(col);
  const c0 = `rgba(${v[0]},${v[1]},${v[2]},`;
  let g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, c0 + a0 * 0.5 + ')');
  g.addColorStop(1, c0 + '0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const r2 = r * 0.42;
  g = ctx.createRadialGradient(x, y, 0, x, y, r2);
  g.addColorStop(0, c0 + a0 * 0.7 + ')');
  g.addColorStop(1, c0 + '0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r2, y - r2, r2 * 2, r2 * 2);
}
// multi-stop vertical gradient drawn as solid strips (fast, no banding to speak of)
function vfill(ctx, w, y0, y1, stops, x0 = 0) {
  const H = y1 - y0;
  if (H <= 0) return;
  const n = clamp(Math.round(H / 3), 2, 260);
  const sh = H / n;
  let yp = Math.round(y0);
  let si = 0;
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n;
    while (si < stops.length - 2 && f > stops[si + 1][0]) si++;
    const a = stops[si], b = stops[si + 1];
    const k = clamp((f - a[0]) / (b[0] - a[0]));
    const A = rgbOf(a[1]), B = rgbOf(b[1]);
    ctx.fillStyle = `rgba(${Math.round(lerp(A[0], B[0], k))},${Math.round(lerp(A[1], B[1], k))},${Math.round(lerp(A[2], B[2], k))},${lerp(A[3], B[3], k).toFixed(3)})`;
    const yn = Math.round(y0 + (i + 1) * sh);
    if (yn > yp) ctx.fillRect(x0, yp, w, yn - yp);
    yp = yn;
  }
}
// glow squashed into an ellipse
function glowE(ctx, x, y, rx, ry, col, a0 = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  glow(ctx, 0, 0, rx, col, a0);
  ctx.restore();
}
function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

// Reusable low-resolution scratch canvases (cleared on every use, so results stay deterministic).
const _scratch = new Map();
function scratch(key, w, h) {
  let s = _scratch.get(key);
  if (!s || s.c.width !== w || s.c.height !== h) {
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
    c.width = w;
    c.height = h;
    s = { c, x: c.getContext('2d') };
    _scratch.set(key, s);
  }
  s.x.setTransform(1, 0, 0, 1, 0, 0);
  s.x.globalCompositeOperation = 'source-over';
  s.x.globalAlpha = 1;
  s.x.clearRect(0, 0, w, h);
  return s;
}

export const SCENES = {};
function def(s) {
  const dflt = {};
  for (const k of s.params) dflt[k.key] = k.default;
  const inner = s.draw;
  s.draw = function (ctx, t, w, h, p) {
    const q = { ...dflt };
    if (p) for (const k in p) if (p[k] !== undefined && p[k] !== null && p[k] !== '') q[k] = p[k];
    for (const k of s.params) {
      if (k.type === 'number') {
        let v = Number(q[k.key]);
        if (!isFinite(v)) v = k.default;
        if (k.min !== undefined) v = Math.max(k.min, v);
        if (k.max !== undefined) v = Math.min(k.max, v);
        q[k.key] = v;
      }
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setLineDash([]);
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'rgba(0,0,0,0)';
    inner(ctx, t > 0 ? t : 0, w, h, q);
    ctx.restore();
  };
  SCENES[s.id] = s;
  return s;
}

/* ------------------------------------------------------------------ */
/*  LANDSCAPES                                                         */
/* ------------------------------------------------------------------ */

function streakCloud(ctx, x, y, cw, ch, seed, lit, dark, alpha) {
  ctx.globalAlpha = alpha;
  const n = 7;
  for (let pass = 0; pass < 2; pass++) {
    ctx.fillStyle = pass === 0 ? lit : dark;
    ctx.beginPath();
    for (let j = 0; j < n; j++) {
      const f = (j + 0.5) / n;
      const cx = x + (f - 0.5) * cw;
      const env = Math.sin(Math.PI * f) * 0.75 + 0.25;
      const ry = ch * (0.45 + 0.55 * hash(seed, j, 1)) * env;
      const rx = cw * (0.12 + 0.1 * hash(seed, j, 2));
      const dy = pass === 0 ? ry * 0.4 : -ry * 0.1;
      ctx.moveTo(cx + rx, y + dy);
      ctx.ellipse(cx, y + dy, rx, ry * (pass ? 0.85 : 1), 0, 0, TAU);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function gull(ctx, x, y, s, flap) {
  ctx.beginPath();
  ctx.moveTo(x - s, y - flap * s * 0.55);
  ctx.quadraticCurveTo(x - s * 0.5, y - s * (0.35 + flap * 0.35), x, y);
  ctx.quadraticCurveTo(x + s * 0.5, y - s * (0.35 + flap * 0.35), x + s, y - flap * s * 0.55);
  ctx.stroke();
}

def({
  id: 'sunsetCoast',
  name: 'Sunset Coast',
  category: 'Scenes',
  params: [
    { key: 'skyTop', label: 'Sky top', type: 'color', default: '#2a1b5e' },
    { key: 'skyMid', label: 'Sky middle', type: 'color', default: '#e0487c' },
    { key: 'horizon', label: 'Horizon glow', type: 'color', default: '#ffb45e' },
    { key: 'sun', label: 'Sun', type: 'color', default: '#fff0c4' },
    { key: 'sea', label: 'Sea', type: 'color', default: '#14224f' },
  ],
  draw(ctx, t, w, h, q) {
    const u = h / 720;
    const hor = h * 0.58;
    vfill(ctx, w, 0, hor + 2, [[0, q.skyTop], [0.55 * hor / (hor + 2), q.skyMid], [1, q.horizon]]);
    const sx = w * 0.5, sr = h * 0.105;
    const sy = Math.min(hor - h * 0.19 + t * h * 0.006, hor + sr * 0.5);
    // glow
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, sx, sy, h * 0.85, mixc(q.horizon, q.skyMid, 0.3), 0.7);
    glow(ctx, sx, sy, h * 0.38, q.sun, 0.45);
    ctx.globalCompositeOperation = 'source-over';
    // disc
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, hor);
    ctx.clip();
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    g.addColorStop(0, q.sun);
    g.addColorStop(0.75, mixc(q.sun, q.horizon, 0.35));
    g.addColorStop(1, mixc(q.sun, q.horizon, 0.7));
    ctx.fillStyle = g;
    circle(ctx, sx, sy, sr);
    ctx.fill();
    ctx.restore();
    // clouds (lit from below by the sun)
    const lit = mixc(q.horizon, q.sun, 0.25);
    const dark = mixc(q.skyTop, q.skyMid, 0.6);
    const lit2 = mixc(q.skyMid, q.horizon, 0.7);
    for (let i = 0; i < 9; i++) {
      const cw = h * (0.3 + 0.35 * hash(i, 1));
      const sp = (5 + 9 * hash(i, 2)) * u;
      const span = w + cw * 1.4;
      const cx = mod(hash(i, 3) * span + t * sp, span) - cw * 0.7;
      const cy = hor * (0.1 + 0.62 * hash(i, 4));
      const near = 1 - Math.abs(cx - sx) / w;
      streakCloud(ctx, cx, cy, cw, cw * 0.1, i, near > 0.55 ? lit : lit2, dark, 0.9);
    }
    // sea
    vfill(ctx, w, hor, h, [
      [0, mixc(q.horizon, q.sea, 0.45)],
      [0.1, mixc(q.skyMid, q.sea, 0.6)],
      [0.5, mixc(q.sea, q.skyTop, 0.25)],
      [1, mixc(q.sea, '#000000', 0.45)],
    ]);
    ctx.globalCompositeOperation = 'lighter';
    glowE(ctx, sx, hor + h * 0.12, sr * 1.6, h * 0.42, q.horizon, 0.38);
    // wave glints
    for (let i = 0; i < 70; i++) {
      const f = hash(i, 5);
      const ff = f * f;
      const y = hor + 2 + ff * (h - hor);
      const len = (14 + 70 * ff + 20 * hash(i, 6)) * u;
      const sp = (4 + 26 * ff) * u;
      const span = w + len * 2;
      const x = mod(hash(i, 7) * span + t * sp, span) - len;
      const a = (0.1 + 0.2 * hash(i, 8)) * (0.6 + 0.4 * Math.sin(t * 1.3 + i));
      ctx.fillStyle = rgba(q.skyMid, a);
      ctx.fillRect(x, y, len, (0.8 + 2.4 * ff) * u);
    }
    // sun glitter
    for (let i = 0; i < 64; i++) {
      const f = i / 64;
      const y = hor + 2 + f * f * (h - hor);
      const rowH = (1.3 + f * 6) * u;
      const spread = sr * (0.25 + f * 1.1);
      for (let k = 0; k < 4; k++) {
        const hs = hash(i, k, 11);
        const tw = Math.sin(t * (2 + 2 * hs) + i * 1.7 + k * 3.1);
        const a = clamp((0.85 - 0.5 * f) * (0.35 + 0.65 * tw * tw) * (0.4 + 0.6 * hs));
        const cx = sx + (hs - 0.5) * 2 * spread + Math.sin(t * 0.8 + i + k) * 6 * u * (0.3 + f);
        const half = (6 + 26 * hash(i, k, 12)) * u * (0.4 + f * 1.3);
        ctx.fillStyle = rgba(q.sun, a);
        ctx.fillRect(cx - half, y, half * 2, rowH);
      }
    }
    // horizon bloom
    ctx.fillStyle = vgrad(ctx, hor - 4 * u, hor + 14 * u, [[0, rgba(q.horizon, 0)], [0.35, rgba(q.sun, 0.55)], [1, rgba(q.horizon, 0)]]);
    ctx.fillRect(0, hor - 4 * u, w, 18 * u);
    ctx.globalCompositeOperation = 'source-over';
    // gulls
    ctx.strokeStyle = mixc(q.skyTop, '#000000', 0.45);
    ctx.lineWidth = 2.4 * u;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const s = (9 + 8 * hash(i, 20)) * u;
      const span = w + 300 * u;
      const x = mod(hash(i, 21) * span + t * (30 + 12 * hash(i, 22)) * u, span) - 150 * u;
      const y = h * (0.12 + 0.28 * hash(i, 23)) + Math.sin(t * 0.7 + i * 2) * 12 * u;
      gull(ctx, x, y, s, Math.sin(t * (4 + hash(i, 24) * 2) + i * 2));
    }
  },
});

/* ------------------------------------------------------------------ */

function pine(ctx, x, y, s, sway) {
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const yb = y - s * (0.1 + 0.22 * i);
    const yt = yb - s * 0.36;
    const hw = s * 0.21 * (1 - i * 0.18);
    const ax = x + sway * ((i + 1) / 4);
    ctx.moveTo(x - hw, yb);
    ctx.lineTo(ax, yt);
    ctx.lineTo(x + hw, yb);
    ctx.closePath();
  }
  ctx.rect(x - s * 0.025, y - s * 0.12, s * 0.05, s * 0.12);
  ctx.fill();
}

function softCloud(ctx, x, y, r, col, alpha, seed) {
  for (let j = 0; j < 6; j++) {
    const px = x + (j - 2.5) * r * 0.55;
    const pr = r * (0.55 + 0.5 * hash(seed, j));
    const py = y - Math.sin((j / 5) * Math.PI) * r * 0.12;
    glowE(ctx, px, py, pr, pr * 0.4, col, alpha);
  }
}

def({
  id: 'alpineMountains',
  name: 'Alpine Peaks',
  category: 'Scenes',
  params: [
    { key: 'skyTop', label: 'Sky top', type: 'color', default: '#2f6fd1' },
    { key: 'skyBottom', label: 'Sky bottom', type: 'color', default: '#cfe8ff' },
    { key: 'snow', label: 'Snow', type: 'color', default: '#ffffff' },
    { key: 'rock', label: 'Rock', type: 'color', default: '#3c4a68' },
    { key: 'pine', label: 'Pines', type: 'color', default: '#12382f' },
    { key: 'speed', label: 'Pan speed', type: 'number', default: 1, min: 0, max: 5, step: 0.1 },
  ],
  draw(ctx, t, w, h, q) {
    const u = h / 720;
    vfill(ctx, w, 0, h, [[0, q.skyTop], [0.8, q.skyBottom], [1, q.skyBottom]]);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, w * 0.2, h * 0.16, h * 0.55, '#fff2c8', 0.6);
    glow(ctx, w * 0.2, h * 0.16, h * 0.09, '#ffffff', 0.7);
    ctx.globalCompositeOperation = 'source-over';
    const cam = t * 22 * u * q.speed;
    const layers = [
      { base: 0.56, amp: 0.34, par: 0.04, per: 560, fog: 0.62, seed: 1, snow: 0.6 },
      { base: 0.64, amp: 0.32, par: 0.1, per: 440, fog: 0.46, seed: 2, snow: 0.58 },
      { base: 0.74, amp: 0.28, par: 0.22, per: 340, fog: 0.28, seed: 3, snow: 0.56 },
      { base: 0.88, amp: 0.2, par: 0.5, per: 250, fog: 0.12, seed: 4, snow: 0 },
      { base: 1.02, amp: 0.14, par: 1.0, per: 190, fog: 0, seed: 5, snow: 0 },
    ];
    const step = Math.max(4, 6 * u);
    const n = Math.ceil(w / step) + 1;
    const ys = new Array(n);
    for (let L = 0; L < layers.length; L++) {
      const l = layers[L];
      const off = cam * l.par;
      let top = h;
      for (let i = 0; i < n; i++) {
        const x = i * step;
        const r = ridged((x + off) / (l.per * u) + l.seed * 7.7, l.seed);
        const y = l.base * h - l.amp * h * (r - 0.3) * 1.35;
        ys[i] = y;
        if (y < top) top = y;
      }
      const rockC = L === 3 ? mixc(q.rock, q.pine, 0.55) : L === 4 ? mixc(q.pine, '#000000', 0.25) : mixc(q.rock, q.skyBottom, l.fog);
      ctx.fillStyle = rockC;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < n; i++) ctx.lineTo(i * step, ys[i]);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      // facets: wedges hanging below the ridge, shaded on right-facing slopes
      if (L < 4) {
        const kf = 1 - l.fog * 0.5;
        const pD = new Path2D(), pM = new Path2D(), pL = new Path2D();
        let cls = 0, i0 = 0;
        const cl = (i) => {
          const dy = ys[i + 1] - ys[i];
          return dy > step * 0.42 ? 1 : dy > step * 0.08 ? 2 : dy < -step * 0.3 ? 3 : 0;
        };
        for (let i = 0; i <= n - 1; i++) {
          const c = i < n - 1 ? cl(i) : -1;
          if (c !== cls || i - i0 >= 14) {
            if (cls > 0 && i > i0) {
              const P = cls === 1 ? pD : cls === 2 ? pM : pL;
              const d = l.amp * h * (0.18 + 0.5 * hash(i0, L, 5));
              P.moveTo(i0 * step, ys[i0]);
              for (let k = i0 + 1; k <= i; k++) P.lineTo(k * step, ys[k]);
              P.lineTo(i * step, ys[i] + d * 0.6);
              P.lineTo(i0 * step - 6 * u, ys[i0] + d);
              P.closePath();
            }
            cls = c;
            i0 = i;
          }
        }
        ctx.fillStyle = `rgba(14,24,64,${0.3 * kf})`;
        ctx.fill(pD);
        ctx.fillStyle = `rgba(14,24,64,${0.15 * kf})`;
        ctx.fill(pM);
        ctx.fillStyle = `rgba(255,236,205,${0.14 * kf})`;
        ctx.fill(pL);
      }
      // snow caps
      if (l.snow > 0) {
        const snowLine = l.base * h - l.amp * h * l.snow;
        const dep = (i) => Math.max(0, snowLine - ys[i]) * (0.5 + 1.0 * vnoise((i * step + off) * 0.05 / u, L + 40)) * (i % 2 ? 1 : 0.8);
        ctx.fillStyle = mixc(q.snow, q.skyBottom, l.fog * 0.8);
        ctx.beginPath();
        ctx.moveTo(0, ys[0]);
        for (let i = 0; i < n; i++) ctx.lineTo(i * step, ys[i]);
        for (let i = n - 1; i >= 0; i--) ctx.lineTo(i * step, ys[i] + dep(i));
        ctx.closePath();
        ctx.fill();
        // shaded right faces of the snow
        const ps = new Path2D();
        let i0 = -1;
        for (let i = 0; i < n; i++) {
          const dn = i < n - 1 && ys[i + 1] > ys[i] + step * 0.12 && dep(i) > 0.5;
          if (dn && i0 < 0) i0 = i;
          if (!dn && i0 >= 0) {
            ps.moveTo(i0 * step, ys[i0]);
            for (let k = i0 + 1; k <= i; k++) ps.lineTo(k * step, ys[k]);
            for (let k = i; k >= i0; k--) ps.lineTo(k * step, ys[k] + dep(k) * (0.4 + 0.6 * (k - i0) / Math.max(1, i - i0)));
            ps.closePath();
            i0 = -1;
          }
        }
        ctx.fillStyle = `rgba(70,90,185,${0.3 * (1 - l.fog * 0.5)})`;
        ctx.fill(ps);
      }
      // pines on near layers
      if (L >= 3) {
        const sp = (L === 3 ? 20 : 34) * u;
        const k0 = Math.floor(off / sp) - 1;
        const kn = Math.ceil(w / sp) + 3;
        for (let k = k0; k < k0 + kn; k++) {
          if (hash(k, L, 70) < 0.35) continue;
          const wx = k * sp + (hash(k, L, 71) - 0.5) * sp * 0.9;
          const sx = wx - off;
          const idx = clamp(Math.round(sx / step), 0, n - 1);
          const sz = (L === 3 ? 34 + 34 * hash(k, L, 72) : 62 + 70 * hash(k, L, 72)) * u;
          ctx.fillStyle = L === 3 ? mixc(q.pine, q.rock, 0.3) : mixc(q.pine, '#000000', 0.1 + 0.4 * hash(k, 73));
          pine(ctx, sx, ys[idx] + sz * 0.08, sz, Math.sin(t * 0.9 + k) * sz * 0.025);
        }
      }
      // haze band at the base of the ridge
      if (L < 4) {
        const hy = l.base * h - 0.02 * h;
        vfill(ctx, w, hy, hy + 0.12 * h, [[0, rgba(q.skyBottom, 0)], [1, rgba(q.skyBottom, 0.32 + 0.08 * L)]]);
      }
      // drifting clouds between layers
      if (L === 0 || L === 2) {
        for (let c = 0; c < 3; c++) {
          const r = h * (0.16 + 0.1 * hash(L, c, 90));
          const span = w + r * 4;
          const cx = mod(hash(L, c, 91) * span + t * (6 + 5 * L + 4 * c) * u, span) - r * 2;
          const cy = l.base * h - l.amp * h * (0.2 + 0.5 * hash(L, c, 92));
          softCloud(ctx, cx, cy, r, '#ffffff', L === 0 ? 0.6 : 0.42, L * 3 + c);
        }
      }
    }
  },
});

/* ------------------------------------------------------------------ */

def({
  id: 'neonCity',
  name: 'Neon City Night',
  category: 'Scenes',
  params: [
    { key: 'skyTop', label: 'Sky top', type: 'color', default: '#080320' },
    { key: 'skyBottom', label: 'Haze', type: 'color', default: '#c2308f' },
    { key: 'neonA', label: 'Neon A', type: 'color', default: '#2ef2ff' },
    { key: 'neonB', label: 'Neon B', type: 'color', default: '#ff2bd6' },
    { key: 'window', label: 'Windows', type: 'color', default: '#ffd98a' },
  ],
  draw(ctx, t, w, h, q) {
    const u = h / 720;
    const ground = h * 0.84;
    ctx.fillStyle = q.skyBottom;
    ctx.fillRect(0, ground, w, h - ground);
    vfill(ctx, w, 0, ground, [[0, q.skyTop], [0.5, mixc(q.skyTop, q.skyBottom, 0.35)], [1, q.skyBottom]]);
    // stars
    for (let i = 0; i < 70; i++) {
      const x = hash(i, 1) * w, y = hash(i, 2) * h * 0.42;
      const a = (0.25 + 0.5 * hash(i, 3)) * (0.6 + 0.4 * Math.sin(t * (1 + 2 * hash(i, 4)) + i)) * (1 - y / (h * 0.5));
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.fillRect(x, y, 1.6 * u, 1.6 * u);
    }
    // moon
    const mx = w * 0.78, my = h * 0.2, mr = h * 0.065;
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, mx, my, mr * 6, '#9fb4ff', 0.35);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#f3f1ff';
    circle(ctx, mx, my, mr);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,150,200,0.35)';
    for (let i = 0; i < 6; i++) {
      circle(ctx, mx + (hash(i, 5) - 0.5) * mr * 1.2, my + (hash(i, 6) - 0.5) * mr * 1.2, mr * (0.1 + 0.15 * hash(i, 7)));
      ctx.fill();
    }
    // thin pink clouds
    for (let i = 0; i < 4; i++) {
      const cw = h * (0.5 + 0.3 * hash(i, 8));
      const span = w + cw * 1.5;
      const x = mod(hash(i, 9) * span + t * 5 * u, span) - cw * 0.75;
      glowE(ctx, x, h * (0.22 + 0.18 * hash(i, 10)), cw * 0.5, cw * 0.045, q.skyBottom, 0.35);
    }
    // blinking aircraft
    {
      const span = w + 200 * u;
      const ax = mod(t * 26 * u + w * 0.1, span) - 100 * u, ay = h * 0.14;
      const bl = Math.sin(t * 6) > 0.6 ? 1 : 0.15;
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, ax, ay, 10 * u, '#ff3030', bl);
      ctx.globalCompositeOperation = 'source-over';
    }
    const layers = [
      { slot: 74, hMin: 0.3, hMax: 0.62, par: 6, col: mixc(q.skyTop, q.skyBottom, 0.42), win: 0.0, seed: 1, wx: 9, wy: 14 },
      { slot: 96, hMin: 0.28, hMax: 0.7, par: 14, col: mixc(q.skyTop, q.skyBottom, 0.16), win: 0.7, seed: 2, wx: 10, wy: 15 },
      { slot: 120, hMin: 0.22, hMax: 0.62, par: 32, col: mixc(q.skyTop, '#000000', 0.55), win: 1.0, seed: 3, wx: 14, wy: 20 },
    ];
    for (let L = 0; L < 3; L++) {
      const l = layers[L];
      const sl = l.slot * u;
      const off = t * l.par * u;
      const k0 = Math.floor(off / sl) - 1;
      const kn = Math.ceil(w / sl) + 3;
      const pw0 = new Path2D(), pw1 = new Path2D(), pw2 = new Path2D();
      const edge = new Path2D();
      const base = ground + (L === 2 ? 4 * u : 0);
      ctx.fillStyle = l.col;
      for (let k = k0; k < k0 + kn; k++) {
        const bw = sl * (0.8 + 0.18 * hash(k, l.seed, 1));
        const bx = k * sl - off + (sl - bw) * 0.5;
        const bh = h * lerp(l.hMin, l.hMax, Math.pow(hash(k, l.seed, 2), 1.4));
        const by = base - bh;
        ctx.fillRect(bx, by, bw, bh + 2);
        // stepped top / antenna
        if (hash(k, l.seed, 3) < 0.5) ctx.fillRect(bx + bw * 0.2, by - bh * 0.07, bw * 0.6, bh * 0.07 + 1);
        if (hash(k, l.seed, 4) < 0.3) {
          ctx.fillRect(bx + bw * 0.5 - u, by - bh * 0.16, 2 * u, bh * 0.16);
          if (L > 0 && Math.sin(t * 3 + k) > 0) {
            ctx.fillStyle = '#ff3b3b';
            ctx.fillRect(bx + bw * 0.5 - 2 * u, by - bh * 0.16 - 3 * u, 4 * u, 4 * u);
            ctx.fillStyle = l.col;
          }
        }
        edge.rect(bx, by, 1.6 * u, bh);
        if (l.win > 0) {
          const px = l.wx * u, py = l.wy * u;
          const cols = Math.max(1, Math.floor((bw - 8 * u) / px));
          const rows = Math.max(1, Math.floor((bh - 14 * u) / py));
          const ox = bx + (bw - cols * px) * 0.5 + px * 0.18;
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const id = hash(k * 13 + r, c, l.seed);
              const fl = hash(k * 13 + r, c + 100, Math.floor(t * 0.7 + id * 20));
              const on = id < 0.5 ? fl > 0.05 : fl < 0.025;
              if (!on) continue;
              const tp = id < 0.5 ? id * 2 : 0.5;
              const path = tp < 0.62 ? pw0 : tp < 0.82 ? pw1 : pw2;
              path.rect(ox + c * px, by + 10 * u + r * py, px * 0.62, py * 0.55);
            }
          }
        }
        // neon sign
        if (L === 2 && hash(k, l.seed, 5) > 0.72) {
          const sx = bx + bw * 0.8, sh = bh * 0.3, sy = by + bh * 0.2 + hash(k, 6) * bh * 0.3;
          const col = hash(k, l.seed, 6) < 0.5 ? q.neonA : q.neonB;
          const flick = Math.sin(t * 40 + k) > -0.9 || Math.sin(t * 0.9 + k) > 0.2 ? 1 : 0.2;
          ctx.globalCompositeOperation = 'lighter';
          glowE(ctx, sx, sy + sh / 2, 40 * u, sh * 0.7, col, 0.55 * flick);
          ctx.fillStyle = rgba('#ffffff', 0.85 * flick);
          ctx.fillRect(sx - 1.5 * u, sy, 3 * u, sh);
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = l.col;
        }
      }
      ctx.fillStyle = rgba(q.window, 0.85);
      ctx.fill(pw0);
      ctx.fillStyle = rgba(q.neonA, 0.8);
      ctx.fill(pw1);
      ctx.fillStyle = rgba(q.neonB, 0.8);
      ctx.fill(pw2);
      ctx.fillStyle = rgba(L === 2 ? q.neonB : q.skyBottom, L === 2 ? 0.35 : 0.3);
      ctx.fill(edge);
      // haze between layers
      vfill(ctx, w, h * 0.5, ground, [[0, rgba(q.skyBottom, 0)], [1, rgba(q.skyBottom, L === 2 ? 0.25 : 0.38)]]);
    }
    // street
    vfill(ctx, w, ground + 3 * u, h, [[0, mixc(q.skyTop, '#000000', 0.6)], [1, '#040208']]);
    ctx.globalCompositeOperation = 'lighter';
    glowE(ctx, w * 0.5, ground + 2 * u, w * 0.6, h * 0.06, q.neonB, 0.3);
    // cars
    for (let lane = 0; lane < 3; lane++) {
      const ly = h * (0.885 + lane * 0.045);
      const dir = lane === 1 ? -1 : 1;
      for (let i = 0; i < 6; i++) {
        const len = (60 + 120 * hash(lane, i, 1)) * u * (1 + lane * 0.4);
        const sp = (160 + 140 * hash(lane, i, 2)) * u * (1 + lane * 0.4);
        const span = w + len * 2 + 200 * u;
        let x = mod(hash(lane, i, 3) * span + t * sp * dir, span) - len - 100 * u;
        const col = dir > 0 ? '#ff3030' : '#fff3d0';
        const hd = dir > 0 ? x : x + len;
        const g = ctx.createLinearGradient(x, 0, x + len, 0);
        if (dir > 0) {
          g.addColorStop(0, rgba(col, 0));
          g.addColorStop(1, rgba(col, 0.9));
        } else {
          g.addColorStop(0, rgba(col, 0.95));
          g.addColorStop(1, rgba(col, 0));
        }
        ctx.fillStyle = g;
        const th = (2.5 + lane * 1.5) * u;
        ctx.fillRect(x, ly, len, th);
        glow(ctx, dir > 0 ? x + len : x, ly + th / 2, (14 + lane * 5) * u, col, 0.5);
        // reflection
        ctx.fillStyle = g;
        ctx.globalAlpha = 0.18;
        ctx.fillRect(x, ly + th + 3 * u, len, th * 2.2);
        ctx.globalAlpha = 1;
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    // foreground haze / vignette
    vfill(ctx, w, h * 0.7, h * 0.86, [[0, rgba(q.skyBottom, 0)], [1, rgba(q.skyBottom, 0.18)]]);
  },
});

/* ------------------------------------------------------------------ */

function duneY(x, L, h, u) {
  const per = L.per * u;
  const warp = x + Math.sin(x / (per * 2.3) + L.seed) * per * 0.35;
  const cell = Math.floor(warp / per);
  const ph = warp / per - cell;
  const amp = 0.55 + 0.45 * hash(cell, L.seed);
  const crest = 0.74;
  let v;
  if (ph < crest) {
    const e = ph / crest;
    v = e * e * (3 - 2 * e) * 0.85 + e * 0.15;
  } else {
    const e = (ph - crest) / (1 - crest);
    v = 1 - Math.pow(e, 0.7);
  }
  return L.base * h - L.amp * h * amp * v + Math.sin(x / (per * 0.6) + L.seed * 3) * 0.006 * h;
}

function camel(ctx, x, y, s, t, ph, col) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  ctx.lineCap = 'round';
  // body
  ctx.beginPath();
  ctx.ellipse(0, -18, 11, 5.5, 0, 0, TAU);
  ctx.ellipse(-3.5, -24.5, 4, 5, 0, 0, TAU);
  ctx.fill();
  // neck + head
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(8, -20);
  ctx.quadraticCurveTo(15, -24, 15.5, -32);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(17.5, -33, 4.2, 2.3, -0.25, 0, TAU);
  ctx.fill();
  // tail
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-10, -19);
  ctx.lineTo(-12.5, -12);
  ctx.stroke();
  // legs
  ctx.lineWidth = 1.9;
  for (let i = 0; i < 4; i++) {
    const lx = i < 2 ? -6.5 : 6.5;
    const sw = Math.sin(t * 5 + ph + (i % 2) * Math.PI) * 3.2;
    ctx.beginPath();
    ctx.moveTo(lx, -15);
    ctx.lineTo(lx + sw * 0.6, -8);
    ctx.lineTo(lx + sw, -0.5 - Math.max(0, Math.cos(t * 5 + ph + (i % 2) * Math.PI)) * 1.2);
    ctx.stroke();
  }
  ctx.restore();
}

def({
  id: 'desertDunes',
  name: 'Desert Dunes',
  category: 'Scenes',
  params: [
    { key: 'skyTop', label: 'Sky top', type: 'color', default: '#5d3a8e' },
    { key: 'skyBottom', label: 'Sky horizon', type: 'color', default: '#ffc98a' },
    { key: 'sand', label: 'Sand (lit)', type: 'color', default: '#f2b45f' },
    { key: 'shade', label: 'Sand (shade)', type: 'color', default: '#a4452c' },
    { key: 'sun', label: 'Sun', type: 'color', default: '#fff3d2' },
  ],
  draw(ctx, t, w, h, q) {
    const u = h / 720;
    const hor = h * 0.56;
    ctx.fillStyle = q.skyBottom;
    ctx.fillRect(0, 0, w, h);
    vfill(ctx, w, 0, hor + 20 * u, [[0, q.skyTop], [0.45, mixc(q.skyTop, '#ff7a55', 0.6)], [0.8, mixc('#ff9a6a', q.skyBottom, 0.6)], [1, q.skyBottom]]);
    const sx = w * 0.3, sy = h * 0.39, sr = h * 0.085;
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, sx, sy, h * 0.72, '#ff9a5a', 0.7);
    glow(ctx, sx, sy, h * 0.3, q.sun, 0.5);
    ctx.globalCompositeOperation = 'source-over';
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.6, q.sun);
    g.addColorStop(1, mixc(q.sun, q.skyBottom, 0.6));
    ctx.fillStyle = g;
    circle(ctx, sx, sy, sr);
    ctx.fill();
    // wispy cirrus
    for (let i = 0; i < 6; i++) {
      const cw = h * (0.5 + 0.5 * hash(i, 1));
      const span = w + cw * 1.2;
      const x = mod(hash(i, 2) * span + t * (3 + 3 * hash(i, 3)) * u, span) - cw * 0.6;
      glowE(ctx, x, h * (0.08 + 0.3 * hash(i, 4)), cw * 0.5, cw * 0.03, mixc('#ffd0a8', '#ffffff', 0.3), 0.3);
    }
    // distant mountain ranges
    for (let r = 0; r < 2; r++) {
      ctx.fillStyle = mixc(q.skyBottom, q.skyTop, 0.5 - r * 0.22, 1);
      ctx.beginPath();
      ctx.moveTo(0, hor + 140 * u);
      for (let x = 0; x <= w + 8; x += 8) {
        const wx = x + t * (0.6 + r * 0.6) * u + 300 + r * 977;
        const m = ridged(wx / ((260 - r * 80) * u), 30 + r);
        ctx.lineTo(x, hor + 4 * u - r * 0 - (m - 0.25) * (70 - r * 25) * u * 0.9 + r * 10 * u);
      }
      ctx.lineTo(w, hor + 140 * u);
      ctx.fill();
    }
    // heat shimmer
    ctx.lineWidth = 1.6 * u;
    for (let i = 0; i < 5; i++) {
      const y0 = hor - 6 * u + i * 7 * u;
      ctx.strokeStyle = rgba('#fff0cf', 0.1 + 0.05 * (i % 3));
      ctx.beginPath();
      for (let x = 0; x <= w; x += 14) {
        const y = y0 + Math.sin(x * 0.018 / u + t * 2.6 + i * 1.9) * 2 * u + Math.sin(x * 0.047 / u - t * 1.7 + i) * 1.2 * u;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    const layers = [
      { base: 0.7, amp: 0.1, per: 560, seed: 1, fog: 0.55, par: 1.5 },
      { base: 0.78, amp: 0.14, per: 460, seed: 2, fog: 0.38, par: 3.5 },
      { base: 0.88, amp: 0.17, per: 380, seed: 3, fog: 0.2, par: 7 },
      { base: 1.0, amp: 0.2, per: 330, seed: 4, fog: 0, par: 14 },
    ];
    const step = Math.max(4, 5 * u);
    const n = Math.ceil(w / step) + 1;
    const ys = new Array(n);
    for (let L = 0; L < 4; L++) {
      const l = layers[L];
      const off = t * l.par * u + 1000;
      let top = h;
      for (let i = 0; i < n; i++) {
        ys[i] = duneY(i * step + off, l, h, u);
        if (ys[i] < top) top = ys[i];
      }
      const litC = mixc(mixc(q.sand, q.shade, L * 0.07), q.skyBottom, l.fog);
      const shC = mixc(mixc(q.shade, q.skyTop, l.fog * 0.5), q.skyBottom, l.fog * 0.7);
      ctx.fillStyle = litC;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < n; i++) ctx.lineTo(i * step, ys[i]);
      ctx.lineTo(w, h);
      ctx.fill();
      // shadow wedges on the leeward faces
      ctx.fillStyle = shC;
      ctx.beginPath();
      let i0 = -1;
      for (let i = 0; i < n; i++) {
        const desc = i < n - 1 && ys[i + 1] > ys[i] + 0.15;
        if (desc && i0 < 0) i0 = i;
        if (!desc && i0 >= 0) {
          const x0 = i0 * step, y0 = ys[i0], x1 = i * step, y1 = ys[i];
          ctx.moveTo(x0, y0);
          for (let k = i0 + 1; k <= i; k++) ctx.lineTo(k * step, ys[k]);
          ctx.quadraticCurveTo(x0 + (x1 - x0) * 0.2, y1 + (y1 - y0) * 0.7, x0, y0);
          i0 = -1;
        }
      }
      ctx.fill();
      // wind ripples on lit slopes
      if (L >= 3) {
        ctx.lineWidth = 1.2 * u;
        for (let k = 1; k <= 3; k++) {
          ctx.strokeStyle = rgba('#fff0c8', 0.11);
          ctx.beginPath();
          let pen = false;
          for (let i = 0; i < n - 1; i++) {
            if (ys[i + 1] <= ys[i] + 0.15) {
              const y = ys[i] + k * 11 * u * (0.5 + 0.5 * L / 3) + Math.sin(i * 0.6 + k) * 0.8 * u;
              if (!pen) { ctx.moveTo(i * step, y); pen = true; } else ctx.lineTo(i * step, y);
            } else pen = false;
          }
          ctx.stroke();
        }
      }
      // caravan on layer 2
      if (L === 2) {
        const col = mixc(q.shade, '#000000', 0.75);
        for (let c = 0; c < 6; c++) {
          const wx = hash(c, 5) * 6 * 40 * u + c * 46 * u + t * 9 * u;
          const span = w + 400 * u;
          const sx2 = mod(wx - off * 0.0 - 100 * u + (c * 0) , span) - 150 * u;
          const idx = clamp(Math.round(sx2 / step), 0, n - 1);
          const y = idx > 0 && idx < n - 1 ? ys[idx] : ys[clamp(idx, 0, n - 1)];
          camel(ctx, sx2, y + 1.5 * u, 1.5 * u, t, c * 0.9, col);
        }
      }
    }
    // warm bloom + vignette
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, sx, sy, h * 0.6, '#ff8a4a', 0.12);
    ctx.globalCompositeOperation = 'source-over';
    vfill(ctx, w, h * 0.7, h, [[0, 'rgba(60,15,30,0)'], [1, 'rgba(60,15,30,0.3)']]);
  },
});

/* ------------------------------------------------------------------ */

function hillY(x, L, h, u) {
  const per = L.per * u;
  return (
    L.base * h -
    L.amp * h * (0.5 + 0.32 * Math.sin(x / per + L.ph) + 0.2 * Math.sin(x / (per * 0.43) + L.ph * 2.3) + 0.25 * (vnoise(x / (per * 0.25), L.seed) - 0.5))
  );
}

def({
  id: 'auroraNight',
  name: 'Aurora Night',
  category: 'Scenes',
  params: [
    { key: 'skyTop', label: 'Sky top', type: 'color', default: '#02071c' },
    { key: 'skyBottom', label: 'Sky bottom', type: 'color', default: '#10305a' },
    { key: 'auroraA', label: 'Aurora A', type: 'color', default: '#3dffb0' },
    { key: 'auroraB', label: 'Aurora B', type: 'color', default: '#9a5bff' },
    { key: 'cabinGlow', label: 'Cabin light', type: 'color', default: '#ffbe5c' },
    { key: 'snow', label: 'Snow', type: 'color', default: '#cfe3ff' },
  ],
  draw(ctx, t, w, h, q) {
    const u = h / 720;
    const drift = Math.sin(t * 0.22) * 16 * u;
    vfill(ctx, w, 0, h, [[0, q.skyTop], [0.65, mixc(q.skyTop, q.skyBottom, 0.75)], [1, q.skyBottom]]);
    // stars
    ctx.save();
    ctx.translate(w * 0.72, -h * 0.1);
    ctx.rotate(t * 0.0035);
    ctx.translate(-w * 0.72 + drift * 0.15, h * 0.1);
    for (let i = 0; i < 260; i++) {
      const x = hash(i, 1) * w * 1.5 - w * 0.25, y = hash(i, 2) * h * 1.05 - h * 0.2;
      if (y > h * 0.75) continue;
      const big = hash(i, 3) > 0.93;
      const tw = 0.55 + 0.45 * Math.sin(t * (1 + 3 * hash(i, 4)) + hash(i, 5) * 20);
      const a = (0.35 + 0.6 * hash(i, 6)) * tw;
      ctx.fillStyle = `rgba(${220 + Math.round(35 * hash(i, 7))},${230 + Math.round(25 * hash(i, 8))},255,${a})`;
      const s = (big ? 2.4 : 1.3 + hash(i, 9)) * u;
      ctx.fillRect(x, y, s, s);
      if (big) {
        ctx.fillStyle = `rgba(255,255,255,${a * 0.5})`;
        ctx.fillRect(x - 4 * u, y + s * 0.4, 10 * u, 0.8 * u);
        ctx.fillRect(x + s * 0.4, y - 4 * u, 0.8 * u, 10 * u);
      }
    }
    ctx.restore();
    // shooting star every ~9 s
    {
      const idx = Math.floor(t / 9), tt = t - idx * 9 - 2;
      if (tt > 0 && tt < 0.7) {
        const f = tt / 0.7;
        const x0 = w * (0.2 + 0.5 * hash(idx, 40)), y0 = h * (0.05 + 0.15 * hash(idx, 41));
        const dx = 260 * u * f, dy = 110 * u * f;
        const g = ctx.createLinearGradient(x0 + dx - 140 * u, y0 + dy - 60 * u, x0 + dx, y0 + dy);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(1, `rgba(255,255,255,${1 - f * f})`);
        ctx.strokeStyle = g;
        ctx.lineWidth = 2 * u;
        ctx.beginPath();
        ctx.moveTo(x0 + dx - 140 * u, y0 + dy - 60 * u);
        ctx.lineTo(x0 + dx, y0 + dy);
        ctx.stroke();
      }
    }
    // aurora curtains
    const ribbons = [
      { col: q.auroraB, base: 0.4, amp: 0.05, k1: 0.0042, s1: 0.35, seed: 3, A: 0.75, Hs: 0.28 },
      { col: mixc(q.auroraA, q.auroraB, 0.4), base: 0.33, amp: 0.06, k1: 0.0058, s1: -0.28, seed: 2, A: 0.8, Hs: 0.31 },
      { col: q.auroraA, base: 0.37, amp: 0.07, k1: 0.0035, s1: 0.22, seed: 1, A: 0.95, Hs: 0.34 },
    ];
    // curtains are drawn at 1/3 resolution then smoothed up (soft look)
    const S = 0.25;
    const sc = scratch('aurora', Math.ceil(w * S), Math.ceil(h * 0.64 * S));
    const c2 = sc.x;
    c2.globalCompositeOperation = 'lighter';
    c2.setTransform(S, 0, 0, S, 0, 0);
    glowE(c2, w * 0.5, h * 0.32, w * 0.55, h * 0.22, q.auroraA, 0.22);
    glowE(c2, w * 0.35, h * 0.3, w * 0.4, h * 0.16, q.auroraB, 0.18);
    const sx = Math.max(3, Math.round(5 * u));
    for (const r of ribbons) {
      const Hs = r.Hs * h;
      const v = rgbOf(r.col);
      const g = c2.createLinearGradient(0, 0, 0, Hs);
      g.addColorStop(0, `rgba(${v[0]},${v[1]},${v[2]},0)`);
      g.addColorStop(1, `rgba(${Math.min(255, v[0] + 60)},${Math.min(255, v[1] + 40)},${Math.min(255, v[2] + 60)},1)`);
      c2.fillStyle = g;
      for (let x = -sx; x < w + sx; x += sx) {
        const xx = (x + drift * 0.3) / u;
        const bottom =
          r.base * h + r.amp * h * (Math.sin(xx * r.k1 * 2 + t * r.s1 + r.seed) + 0.5 * Math.sin(xx * r.k1 * 5.3 - t * r.s1 * 1.7 + r.seed * 2.1));
        const env = Math.pow(clamp(vnoise(xx / 260 + t * 0.12 * (r.seed % 2 ? 1 : -1), r.seed + 9) * 1.5 - 0.15), 1.4);
        const rays = 0.45 + 0.55 * vnoise(xx / 24 + t * 0.7, r.seed + 5);
        const a = env * rays * r.A;
        if (a < 0.02) continue;
        const sy = 0.55 + 0.9 * vnoise(xx / 80 + t * 0.25, r.seed + 3);
        c2.globalAlpha = a;
        c2.setTransform(S, 0, 0, S * sy, 0, S * (bottom - Hs * sy));
        c2.fillRect(x, 0, sx, Hs);
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(sc.c, 0, 0, sc.c.width, sc.c.height, 0, 0, sc.c.width / S, sc.c.height / S);
    ctx.globalCompositeOperation = 'source-over';
    // distant peaks
    {
      const o0 = drift * 0.15;
      const pk = [];
      for (let x = -8; x <= w + 8; x += 6) pk.push([x, h * 0.78 - (ridged((x - o0) / (230 * u) + 5, 21) - 0.25) * h * 0.2]);
      ctx.fillStyle = mixc('#142c58', q.skyBottom, 0.35);
      ctx.beginPath();
      ctx.moveTo(-8, h);
      for (const p of pk) ctx.lineTo(p[0], p[1]);
      ctx.lineTo(w + 8, h);
      ctx.fill();
      ctx.strokeStyle = rgba(mixc(q.auroraA, q.snow, 0.5), 0.4);
      ctx.lineWidth = 1.4 * u;
      ctx.beginPath();
      pk.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.stroke();
    }
    // hills
    const hills = [
      { base: 0.8, amp: 0.1, per: 150, ph: 1.0, seed: 1, par: 0.3, col: mixc('#1a3a6a', q.skyBottom, 0.3), rim: 0.5 },
      { base: 0.87, amp: 0.1, per: 120, ph: 3.0, seed: 2, par: 0.6, col: mixc('#2a4f86', q.snow, 0.12), rim: 0.35 },
      { base: 0.97, amp: 0.15, per: 200, ph: 5.2, seed: 3, par: 1.0, col: mixc(q.snow, '#20386a', 0.45), rim: 0.0 },
    ];
    const step = Math.max(4, Math.round(8 * u));
    const n = Math.ceil(w / step) + 2;
    let cabinX = w * 0.27, cabinY = 0;
    for (let L = 0; L < 3; L++) {
      const l = hills[L];
      const off = drift * l.par;
      const ys = [];
      ctx.beginPath();
      ctx.moveTo(-step, h);
      for (let i = -1; i < n; i++) {
        const y = hillY(i * step - off + 400 * u, l, h, u);
        ys.push(y);
        ctx.lineTo(i * step, y);
      }
      ctx.lineTo(w + step, h);
      ctx.closePath();
      if (L === 2) {
        ctx.save();
        ctx.clip();
        vfill(ctx, w, h * 0.66, h, [[0, mixc(q.snow, q.auroraA, 0.18)], [0.5, mixc(q.snow, '#2a4a86', 0.5)], [1, mixc(q.snow, '#101c48', 0.7)]]);
        ctx.restore();
      } else {
        ctx.fillStyle = l.col;
        ctx.fill();
      }
      if (l.rim > 0) {
        ctx.strokeStyle = rgba(mixc(q.auroraA, q.snow, 0.5), l.rim);
        ctx.lineWidth = 1.6 * u;
        ctx.beginPath();
        for (let i = 0; i < ys.length; i++) {
          if (i === 0) ctx.moveTo(-step, ys[i]);
          else ctx.lineTo((i - 1) * step, ys[i]);
        }
        ctx.stroke();
      }
      // pines
      const sp = (L === 0 ? 17 : L === 1 ? 26 : 70) * u;
      const k0 = Math.floor((400 * u - off) / sp) - 1;
      const kn = Math.ceil(w / sp) + 3;
      for (let k = k0; k < k0 + kn; k++) {
        if (hash(k, L, 60) < (L === 2 ? 0.55 : 0.3)) continue;
        const sz = (L === 0 ? 28 + 22 * hash(k, 62) : L === 1 ? 44 + 36 * hash(k, 62) : 90 + 90 * hash(k, 62)) * u;
        const wx = k * sp + (hash(k, L, 61) - 0.5) * sp;
        const yy = hillY(wx, l, h, u);
        const scx = wx + off - 400 * u;
        if (scx < -sz || scx > w + sz) continue;
        ctx.fillStyle = L === 0 ? mixc('#0e2448', q.skyBottom, 0.35) : L === 1 ? '#0a1a3a' : '#050d24';
        pine(ctx, scx, yy + sz * 0.05, sz, Math.sin(t * 0.8 + k) * sz * 0.02);
        if (L === 2) {
          // snow on branches
          ctx.fillStyle = rgba(q.snow, 0.55);
          for (let i = 0; i < 3; i++) {
            const yb = yy - sz * (0.1 + 0.22 * i) - sz * 0.35;
            ctx.beginPath();
            ctx.moveTo(scx - sz * 0.05, yb - sz * 0.02);
            ctx.lineTo(scx, yb - sz * 0.02 - sz * 0.07);
            ctx.lineTo(scx + sz * 0.1, yb + 0.01 * sz);
            ctx.fill();
          }
        }
      }
      if (L === 2) {
        cabinX = w * 0.27;
        const wx = cabinX - off + 400 * u;
        // find flattest nearby: use ridge at cabin
        cabinY = hillY(wx, l, h, u) + 4 * u;
      }
    }
    // cabin (on foreground hill)
    {
      const cx = cabinX, cy = cabinY;
      const bw = 96 * u, bh = 50 * u;
      // glow on the snow
      ctx.globalCompositeOperation = 'lighter';
      glowE(ctx, cx + 4 * u, cy + 8 * u, 120 * u, 26 * u, q.cabinGlow, 0.35);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#1b1220';
      ctx.fillRect(cx - bw / 2, cy - bh, bw, bh);
      ctx.fillStyle = '#2b1d2c';
      ctx.fillRect(cx - bw / 2, cy - bh, bw, 5 * u);
      // roof
      ctx.fillStyle = '#0d0f22';
      ctx.beginPath();
      ctx.moveTo(cx - bw * 0.62, cy - bh + 2 * u);
      ctx.lineTo(cx, cy - bh - 38 * u);
      ctx.lineTo(cx + bw * 0.62, cy - bh + 2 * u);
      ctx.fill();
      ctx.fillStyle = rgba(q.snow, 0.95);
      ctx.beginPath();
      ctx.moveTo(cx - bw * 0.62, cy - bh + 2 * u);
      ctx.lineTo(cx, cy - bh - 38 * u);
      ctx.lineTo(cx + bw * 0.62, cy - bh + 2 * u);
      ctx.lineTo(cx + bw * 0.55, cy - bh - 3 * u);
      ctx.lineTo(cx, cy - bh - 31 * u);
      ctx.lineTo(cx - bw * 0.55, cy - bh - 3 * u);
      ctx.fill();
      // chimney
      ctx.fillStyle = '#150f1d';
      ctx.fillRect(cx + bw * 0.22, cy - bh - 38 * u, 10 * u, 28 * u);
      ctx.fillStyle = rgba(q.snow, 0.9);
      ctx.fillRect(cx + bw * 0.22 - 1 * u, cy - bh - 40 * u, 12 * u, 4 * u);
      // window
      const fl = 0.9 + 0.1 * Math.sin(t * 7) * Math.sin(t * 3.1);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, cx - bw * 0.15, cy - bh * 0.5, 54 * u, q.cabinGlow, 0.55 * fl);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = mixc(q.cabinGlow, '#ffffff', 0.35);
      ctx.fillRect(cx - bw * 0.15 - 11 * u, cy - bh * 0.5 - 9 * u, 22 * u, 18 * u);
      ctx.fillStyle = '#1b1220';
      ctx.fillRect(cx - bw * 0.15 - 0.8 * u, cy - bh * 0.5 - 9 * u, 1.6 * u, 18 * u);
      ctx.fillRect(cx - bw * 0.15 - 11 * u, cy - bh * 0.5 - 0.8 * u, 22 * u, 1.6 * u);
      // door
      ctx.fillStyle = '#0e0a14';
      ctx.fillRect(cx + bw * 0.2, cy - bh * 0.62, 14 * u, bh * 0.62);
      // smoke
      for (let i = 0; i < 7; i++) {
        const f = fract(t * 0.18 + i / 7);
        const px = cx + bw * 0.22 + 5 * u + Math.sin(f * 5 + i) * 6 * u + f * 36 * u;
        const py = cy - bh - 42 * u - f * 110 * u;
        ctx.fillStyle = `rgba(190,205,240,${0.3 * (1 - f) * Math.min(1, f * 6)})`;
        circle(ctx, px, py, (5 + 20 * f) * u);
        ctx.fill();
      }
    }
  },
});

/* ------------------------------------------------------------------ */

function palm(ctx, bx, by, ht, lean, t, ph, leaf, u) {
  // trunk
  const tx = bx + lean, ty = by - ht;
  const cxp = bx + lean * 0.15, cyp = by - ht * 0.55;
  const N = 14;
  let px = bx, py = by;
  for (let i = 1; i <= N; i++) {
    const f = i / N;
    const x = (1 - f) * (1 - f) * bx + 2 * (1 - f) * f * cxp + f * f * tx;
    const y = (1 - f) * (1 - f) * by + 2 * (1 - f) * f * cyp + f * f * ty;
    ctx.strokeStyle = i % 2 ? '#6b4426' : '#7c5230';
    ctx.lineWidth = (11 - 5 * f) * u;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(x, y);
    ctx.stroke();
    px = x;
    py = y;
  }
  // fronds
  const nf = 9;
  for (let i = 0; i < nf; i++) {
    const a = (i / nf) * TAU + 0.3 + Math.sin(t * 1.1 + ph + i) * 0.05;
    const dir = Math.cos(a);
    const len = (62 + 28 * hash(i, 77)) * u * (0.8 + 0.2 * Math.abs(dir) + 0.0);
    const droop = (0.55 + 0.35 * hash(i, 78)) * (1 + Math.sin(t * 1.4 + ph + i * 1.3) * 0.12);
    const ca = Math.cos(a), sa = Math.sin(a);
    const M = 10;
    const top = [], bot = [];
    for (let k = 0; k <= M; k++) {
      const f = k / M;
      const x = tx + ca * len * f * 1.05;
      const y = ty + sa * len * f * 0.45 + droop * len * f * f * 0.7 - len * 0.18 * Math.sin(f * Math.PI);
      const wd = Math.sin(Math.PI * Math.pow(f, 0.7)) * 9 * u * (k % 2 ? 1 : 0.55);
      top.push([x, y - wd]);
      bot.push([x, y + wd * 0.9]);
    }
    ctx.fillStyle = i % 2 ? leaf : mixc(leaf, '#0a3a20', 0.35);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    for (const p of top) ctx.lineTo(p[0], p[1]);
    for (let k = M; k >= 0; k--) ctx.lineTo(bot[k][0], bot[k][1]);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#5a3418';
  circle(ctx, tx - 3 * u, ty + 6 * u, 4.5 * u);
  ctx.fill();
  circle(ctx, tx + 4 * u, ty + 7 * u, 4.5 * u);
  ctx.fill();
}

function puff(ctx, x, y, s, seed, col, shade) {
  const pts = [];
  for (let i = 0; i < 7; i++) pts.push([x + (i - 3) * s * 0.42, y - Math.sin((i / 6) * Math.PI) * s * 0.28 - hash(seed, i) * s * 0.12, s * (0.35 + 0.2 * Math.sin((i / 6) * Math.PI) + 0.1 * hash(seed, i, 2))]);
  ctx.fillStyle = shade;
  ctx.beginPath();
  for (const p of pts) {
    ctx.moveTo(p[0] + p[2], p[1] + p[2] * 0.3);
    ctx.arc(p[0], p[1] + p[2] * 0.3, p[2], 0, TAU);
  }
  ctx.moveTo(x - s * 1.5, y + s * 0.12);
  ctx.ellipse(x, y + s * 0.12, s * 1.5, s * 0.2, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath();
  for (const p of pts) {
    ctx.moveTo(p[0] + p[2], p[1]);
    ctx.arc(p[0], p[1], p[2], 0, TAU);
  }
  ctx.fill();
}

def({
  id: 'tropicalIsland',
  name: 'Tropical Island',
  category: 'Scenes',
  params: [
    { key: 'sky', label: 'Sky', type: 'color', default: '#1f9dff' },
    { key: 'water', label: 'Water', type: 'color', default: '#12d2c6' },
    { key: 'sand', label: 'Sand', type: 'color', default: '#f8e4a8' },
    { key: 'leaf', label: 'Palm leaves', type: 'color', default: '#25a652' },
    { key: 'sun', label: 'Sun', type: 'color', default: '#fff6c4' },
  ],
  draw(ctx, t, w, h, q) {
    const u = h / 720;
    const hor = h * 0.44;
    vfill(ctx, w, 0, hor + 2, [[0, q.sky], [1, mixc(q.sky, '#e8fbff', 0.8)]]);
    const sx = w * 0.82, sy = h * 0.15;
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, sx, sy, h * 0.55, q.sun, 0.55);
    // sun rays
    ctx.fillStyle = rgba(q.sun, 0.07);
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + t * 0.05;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a - 0.06) * h * 1.6, sy + Math.sin(a - 0.06) * h * 1.6);
      ctx.lineTo(sx + Math.cos(a + 0.06) * h * 1.6, sy + Math.sin(a + 0.06) * h * 1.6);
    }
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffffff';
    circle(ctx, sx, sy, h * 0.05);
    ctx.fill();
    // clouds
    for (let i = 0; i < 5; i++) {
      const s = h * (0.07 + 0.05 * hash(i, 1));
      const span = w + s * 6;
      const x = mod(hash(i, 2) * span + t * (5 + 5 * hash(i, 3)) * u, span) - s * 3;
      const y = hor * (0.2 + 0.55 * hash(i, 4));
      puff(ctx, x, y, s, i, '#ffffff', mixc(q.sky, '#ffffff', 0.7));
    }
    // far island
    ctx.fillStyle = mixc(q.leaf, q.sky, 0.55);
    ctx.beginPath();
    ctx.moveTo(w * 0.04, hor + 1);
    ctx.bezierCurveTo(w * 0.1, hor - 38 * u, w * 0.16, hor - 36 * u, w * 0.24, hor + 1);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * 0.16, hor + 1);
    ctx.bezierCurveTo(w * 0.2, hor - 20 * u, w * 0.26, hor - 22 * u, w * 0.31, hor + 1);
    ctx.fill();
    // sea
    vfill(ctx, w, hor, h, [
      [0, mixc(q.water, '#e6ffff', 0.6)],
      [0.2, mixc(q.water, '#7ff5ea', 0.35)],
      [0.55, q.water],
      [1, mixc(q.water, '#06407f', 0.6)],
    ]);
    const ix = w * 0.5, iy = h * 0.74;
    glowE(ctx, ix, iy + 6 * u, w * 0.42, h * 0.16, '#b6fff2', 0.75);
    glowE(ctx, ix, iy + 6 * u, w * 0.22, h * 0.07, '#e6fffb', 0.55);
    // wave lines
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineCap = 'round';
    for (let k = 0; k < 18; k++) {
      const f = k / 18;
      const y0 = hor + 6 * u + Math.pow(f, 1.8) * (h - hor);
      ctx.lineWidth = (1.1 + 2.6 * f) * u;
      ctx.globalAlpha = 0.2 + 0.45 * f;
      const len = (30 + 90 * f) * u;
      ctx.setLineDash([len, len * (1.4 + hash(k, 1))]);
      ctx.lineDashOffset = -t * (10 + 40 * f) * u * (k % 2 ? 1 : -1) + hash(k, 2) * 500;
      ctx.beginPath();
      for (let x = -20; x <= w + 20; x += 24) {
        const yy = y0 + Math.sin(x * 0.012 / u + t * 1.2 + k * 2) * (1.5 + 3 * f) * u;
        if (x === -20) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    // foam
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    for (let r = 0; r < 2; r++) {
      const pr = Math.sin(t * 1.0 + r * 2.1);
      ctx.lineWidth = (3.5 - r) * u;
      ctx.globalAlpha = 0.5 - 0.15 * r + 0.15 * pr;
      ctx.beginPath();
      ctx.ellipse(ix, iy + 14 * u, w * (0.205 + 0.012 * r + 0.006 * pr), h * (0.047 + 0.004 * r + 0.002 * pr), 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // island sand
    {
      const rx = w * 0.19, hh = h * 0.085, ry = h * 0.05;
      const g = ctx.createLinearGradient(0, iy - hh, 0, iy + ry);
      g.addColorStop(0, mixc(q.sand, '#ffffff', 0.4));
      g.addColorStop(1, mixc(q.sand, '#d89a50', 0.55));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(ix - rx, iy);
      ctx.bezierCurveTo(ix - rx * 0.55, iy - hh * 1.35, ix + rx * 0.5, iy - hh * 1.4, ix + rx, iy);
      ctx.bezierCurveTo(ix + rx * 0.6, iy + ry * 1.25, ix - rx * 0.6, iy + ry * 1.25, ix - rx, iy);
      ctx.fill();
      // wet sand rim
      ctx.strokeStyle = rgba('#b88a4a', 0.35);
      ctx.lineWidth = 3 * u;
      ctx.beginPath();
      ctx.moveTo(ix + rx, iy);
      ctx.bezierCurveTo(ix + rx * 0.6, iy + ry * 1.25, ix - rx * 0.6, iy + ry * 1.25, ix - rx, iy);
      ctx.stroke();
      // tufts of grass
      ctx.fillStyle = mixc(q.leaf, '#0a3a20', 0.3);
      for (let i = 0; i < 9; i++) {
        const gx = ix + (hash(i, 90) - 0.5) * rx * 1.0, gy = iy - hh * 0.55 + (hash(i, 91) - 0.3) * hh * 0.4;
        ctx.beginPath();
        ctx.moveTo(gx - 6 * u, gy);
        ctx.lineTo(gx - 2 * u + Math.sin(t * 2 + i) * 1.5 * u, gy - 14 * u);
        ctx.lineTo(gx + 1 * u, gy);
        ctx.lineTo(gx + 5 * u + Math.sin(t * 2.3 + i) * 1.5 * u, gy - 11 * u);
        ctx.lineTo(gx + 8 * u, gy);
        ctx.fill();
      }
      // palms
      const base = iy - hh * 0.62;
      palm(ctx, ix - rx * 0.42, base + 8 * u, 170 * u, -46 * u, t, 0.5, q.leaf, u);
      palm(ctx, ix + rx * 0.3, base + 12 * u, 205 * u, 34 * u, t, 2.0, q.leaf, u);
      palm(ctx, ix - rx * 0.05, base + 18 * u, 135 * u, 26 * u, t, 4.0, mixc(q.leaf, '#7bd34a', 0.25), u);
    }
    // sailboat
    {
      const bx = w * 0.18 + Math.sin(t * 0.07) * w * 0.02, by = h * 0.58 + Math.sin(t * 1.3) * 2 * u;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(Math.sin(t * 1.1) * 0.035);
      const s = u;
      ctx.fillStyle = '#e2493f';
      ctx.beginPath();
      ctx.moveTo(-34 * s, 0);
      ctx.lineTo(34 * s, 0);
      ctx.lineTo(24 * s, 10 * s);
      ctx.lineTo(-24 * s, 10 * s);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-2 * s, -4 * s);
      ctx.lineTo(-2 * s, -62 * s);
      ctx.lineTo(-28 * s, -6 * s);
      ctx.fill();
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath();
      ctx.moveTo(2 * s, -4 * s);
      ctx.lineTo(2 * s, -50 * s);
      ctx.lineTo(26 * s, -6 * s);
      ctx.fill();
      ctx.restore();
    }
    // sparkles
    ctx.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const f = Math.pow(hash(i, 100), 0.7);
      const x = hash(i, 101) * w, y = hor + 14 * u + f * (h - hor - 14 * u);
      const tw = Math.pow(Math.max(0, Math.sin(t * (1.6 + 2 * hash(i, 102)) + hash(i, 103) * TAU)), 4);
      if (tw < 0.05) continue;
      const s = (4 + 12 * hash(i, 104)) * u * (0.4 + f) * tw;
      ctx.strokeStyle = `rgba(255,255,255,${tw})`;
      ctx.lineWidth = 1.5 * u;
      ctx.beginPath();
      ctx.moveTo(x - s, y);
      ctx.lineTo(x + s, y);
      ctx.moveTo(x, y - s * 0.8);
      ctx.lineTo(x, y + s * 0.8);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${tw * 0.9})`;
      circle(ctx, x, y, s * 0.18);
      ctx.fill();
    }
  },
});

/* ------------------------------------------------------------------ */

def({
  id: 'forestMorning',
  name: 'Misty Forest Morning',
  category: 'Scenes',
  params: [
    { key: 'fog', label: 'Mist', type: 'color', default: '#e4f3dc' },
    { key: 'light', label: 'Sunlight', type: 'color', default: '#fff0b0' },
    { key: 'trunk', label: 'Trunks', type: 'color', default: '#2c261f' },
    { key: 'leaf', label: 'Foliage', type: 'color', default: '#3f8b3c' },
    { key: 'ground', label: 'Ground', type: 'color', default: '#1a3a1f' },
  ],
  draw(ctx, t, w, h, q) {
    const u = h / 720;
    vfill(ctx, w, 0, h, [[0, mixc(q.leaf, q.fog, 0.45)], [0.55, q.fog], [1, mixc(q.fog, q.leaf, 0.35)]]);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, w * 0.78, -h * 0.05, h * 1.0, q.light, 0.55);
    ctx.globalCompositeOperation = 'source-over';
    const layers = [
      { slot: 58, tw: 9, par: 3, fog: 0.8, gy: 0.7 },
      { slot: 88, tw: 15, par: 8, fog: 0.62, gy: 0.76 },
      { slot: 140, tw: 26, par: 18, fog: 0.36, gy: 0.86 },
      { slot: 230, tw: 46, par: 38, fog: 0.08, gy: 1.04 },
    ];
    const shaft = (alphaMul, seed) => {
      ctx.globalCompositeOperation = 'lighter';
      const n = 4;
      for (let i = 0; i < n; i++) {
        const x0 = w * (0.05 + 0.95 * (i / n)) + Math.sin(t * 0.12 + i * 2.3 + seed) * 40 * u + (hash(i, seed) - 0.5) * 80 * u;
        const tw0 = (18 + 30 * hash(i, seed + 1)) * u, tw1 = tw0 * 3.4;
        const sl = h * 0.42;
        const a = alphaMul * (0.55 + 0.45 * Math.sin(t * 0.5 + i * 1.7 + seed * 3)) * (0.5 + 0.5 * hash(i, seed + 2));
        const g = ctx.createLinearGradient(0, 0, 0, h * 0.95);
        g.addColorStop(0, rgba(q.light, a * 0.55));
        g.addColorStop(1, rgba(q.light, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x0 - tw0, -10);
        ctx.lineTo(x0 + tw0, -10);
        ctx.lineTo(x0 - sl + tw1, h);
        ctx.lineTo(x0 - sl - tw1, h);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    };
    for (let d = 0; d < 4; d++) {
      const l = layers[d];
      const sl = l.slot * u, off = t * l.par * u;
      const k0 = Math.floor(off / sl) - 1, kn = Math.ceil(w / sl) + 3;
      const gy = h * l.gy;
      const trunkC = mixc(q.trunk, q.fog, l.fog);
      const pT = new Path2D(), pL = new Path2D();
      for (let k = k0; k < k0 + kn; k++) {
        if (hash(k, d, 1) < 0.18) continue;
        const bx = k * sl + (hash(k, d, 2) - 0.5) * sl * 0.8 - off;
        const tw = l.tw * u * (0.7 + 0.6 * hash(k, d, 3));
        const sw = Math.sin(t * 0.35 + k + d) * 2.5 * u * (d + 1) * 0.5;
        const fl = tw * 0.4 + 6 * u * d;
        pT.moveTo(bx - tw * 0.42 + sw, -12);
        pT.lineTo(bx + tw * 0.42 + sw, -12);
        pT.lineTo(bx + tw * 0.5, gy - fl * 0.4);
        pT.lineTo(bx + tw * 0.5 + fl, gy + 2);
        pT.lineTo(bx - tw * 0.5 - fl, gy + 2);
        pT.lineTo(bx - tw * 0.5, gy - fl * 0.4);
        pT.closePath();
        pL.moveTo(bx - tw * 0.42 + sw, -12);
        pL.lineTo(bx - tw * 0.2 + sw, -12);
        pL.lineTo(bx - tw * 0.2, gy - fl * 0.4);
        pL.lineTo(bx - tw * 0.5, gy - fl * 0.4);
        pL.closePath();
      }
      ctx.fillStyle = trunkC;
      ctx.fill(pT);
      ctx.fillStyle = rgba(q.light, 0.28 * (1 - l.fog * 0.7));
      ctx.fill(pL);
      // foliage clumps up high
      if (d >= 1) {
        const cs = (d === 1 ? 46 : d === 2 ? 70 : 110) * u;
        ctx.fillStyle = mixc(mixc(q.leaf, '#06210e', 0.55), q.fog, l.fog);
        ctx.beginPath();
        const m0 = Math.floor(off / (cs * 0.8)) - 1, mn = Math.ceil(w / (cs * 0.8)) + 3;
        for (let k = m0; k < m0 + mn; k++) {
          const x = k * cs * 0.8 - off * 0.8 + (hash(k, d, 10) - 0.5) * cs;
          const y = (hash(k, d, 11) * 0.1 - 0.02) * h + Math.sin(t * 0.5 + k) * 3 * u;
          const r = cs * (0.5 + 0.6 * hash(k, d, 12));
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, TAU);
        }
        ctx.fill();
      }
      // ground
      ctx.fillStyle = mixc(q.ground, q.fog, l.fog);
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w + 20; x += 20) ctx.lineTo(x, gy + Math.sin((x + off * 0.5) * 0.006 / u + d * 2) * 6 * u * (d + 1) * 0.5 - 1 * u);
      ctx.lineTo(w, h);
      ctx.fill();
      // mist between layers
      if (d < 3) vfill(ctx, w, 0, h, [[0, rgba(q.fog, 0)], [0.45, rgba(q.fog, 0.06)], [1, rgba(q.fog, d === 2 ? 0.3 : 0.4)]]);
      if (d === 1) shaft(0.5, 1);
    }
    shaft(0.7, 7);
    // dust motes
    for (let i = 0; i < 80; i++) {
      const z = hash(i, 200);
      const x = mod(hash(i, 201) * w + Math.sin(t * 0.3 + i) * 30 * u + t * (3 + 6 * z) * u, w);
      const y = mod(hash(i, 202) * h - t * (4 + 8 * z) * u, h);
      const r = (0.8 + 2.4 * z) * u;
      const tw = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * (0.8 + 2 * hash(i, 203)) + i * 7), 2);
      ctx.fillStyle = rgba(q.light, 0.12 * tw);
      circle(ctx, x, y, r * 3);
      ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.75 * tw);
      circle(ctx, x, y, r);
      ctx.fill();
    }
    // foreground grass blades
    ctx.fillStyle = mixc(q.ground, '#000000', 0.45);
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = (i / 90) * w + (hash(i, 300) - 0.5) * 20 * u;
      const hgt = (30 + 70 * hash(i, 301)) * u;
      const sw = Math.sin(t * 1.3 + i * 0.7) * 6 * u;
      ctx.moveTo(x - 6 * u, h + 2);
      ctx.quadraticCurveTo(x - 1 * u, h - hgt * 0.5, x + sw, h - hgt);
      ctx.quadraticCurveTo(x + 3 * u, h - hgt * 0.5, x + 7 * u, h + 2);
    }
    ctx.fill();
  },
});

/* ------------------------------------------------------------------ */
/*  ABSTRACT                                                           */
/* ------------------------------------------------------------------ */

// draw `fn(c2)` at reduced resolution (coords stay in full-res units) and smooth it up
function lowres(ctx, key, w, h, S, fn) {
  const sc = scratch(key, Math.max(1, Math.ceil(w * S)), Math.max(1, Math.ceil(h * S)));
  sc.x.setTransform(S, 0, 0, S, 0, 0);
  fn(sc.x);
  ctx.drawImage(sc.c, 0, 0, sc.c.width, sc.c.height, 0, 0, sc.c.width / S, sc.c.height / S);
}

def({
  id: 'synthGrid',
  name: 'Synthwave Grid',
  category: 'Abstract',
  params: [
    { key: 'sky', label: 'Sky', type: 'color', default: '#12003a' },
    { key: 'sunTop', label: 'Sun top', type: 'color', default: '#ffe14d' },
    { key: 'sunBottom', label: 'Sun bottom', type: 'color', default: '#ff2a9d' },
    { key: 'grid', label: 'Grid', type: 'color', default: '#ff3df2' },
    { key: 'speed', label: 'Speed', type: 'number', default: 1, min: 0, max: 4, step: 0.1 },
  ],
  draw(ctx, t, w, h, q) {
    const u = h / 720;
    const hor = h * 0.56;
    const skyBot = mixc(q.sky, q.sunBottom, 0.5);
    vfill(ctx, w, 0, hor + 1, [[0, q.sky], [0.7, mixc(q.sky, q.grid, 0.18)], [1, skyBot]]);
    // stars
    for (let i = 0; i < 60; i++) {
      const y = hash(i, 2) * hor * 0.8;
      const a = (0.3 + 0.6 * hash(i, 3)) * (0.6 + 0.4 * Math.sin(t * (1 + 2 * hash(i, 4)) + i)) * (1 - y / hor);
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.fillRect(hash(i, 1) * w, y, 1.8 * u, 1.8 * u);
    }
    const cx = w / 2, cy = hor - h * 0.16, r = h * 0.21;
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, cx, cy, h * 0.7, q.sunBottom, 0.55);
    ctx.globalCompositeOperation = 'source-over';
    // far mountains
    const mtn = (seed, hh, par, col, edge) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, hor);
      const pts = [];
      for (let x = 0; x <= w + 10; x += 10) {
        const m = ridged((x + t * par * u) / (190 * u) + seed * 5, seed);
        const edgeFade = sstep(0.0, 0.3, Math.abs(x / w - 0.5) * 2 - 0.15); // mountains only at the sides
        const y = hor - hh * h * (m - 0.2) * 1.3 * edgeFade;
        pts.push([x, y]);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w + 10, hor);
      ctx.fill();
      ctx.strokeStyle = edge;
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.stroke();
    };
    // sun disc with stripes
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.clip();
    const g = ctx.createLinearGradient(0, cy - r, 0, cy + r);
    g.addColorStop(0, q.sunTop);
    g.addColorStop(1, q.sunBottom);
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    const ph = fract(t * 0.18 * q.speed);
    for (let k = 0; k < 9; k++) {
      const f = (k + ph) / 9;
      const y = cy - r * 0.2 + r * 1.3 * Math.pow(f, 1.25);
      const th = r * (0.01 + 0.1 * f * f);
      const fy = clamp((y - 0) / (hor + 1));
      const sk = fy < 0.7 ? mixc(q.sky, mixc(q.sky, q.grid, 0.18), fy / 0.7) : mixc(mixc(q.sky, q.grid, 0.18), skyBot, (fy - 0.7) / 0.3);
      ctx.fillStyle = sk;
      ctx.fillRect(cx - r, y, r * 2, th);
    }
    ctx.restore();
    mtn(1, 0.13, 3, '#1b0845', rgba(q.grid, 0.8));
    mtn(2, 0.08, 6, '#230a52', rgba(q.sunTop, 0.55));
    // floor
    vfill(ctx, w, hor, h, [[0, mixc(q.sky, q.grid, 0.22)], [0.25, mixc(q.sky, '#000000', 0.2)], [1, mixc(q.sky, '#000000', 0.55)]]);
    ctx.globalCompositeOperation = 'lighter';
    const H = h - hor;
    const ph2 = fract(t * 0.5 * q.speed);
    const core = mixc(q.grid, '#ffffff', 0.35);
    // horizontal lines
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? rgba(q.grid, 0.22) : core;
      ctx.lineWidth = pass === 0 ? 7 * u : 1.8 * u;
      ctx.beginPath();
      for (let k = 0; k < 20; k++) {
        const d = k + 1 - ph2;
        const y = hor + H / (1 + d * d * 0.16 + d * 0.5) + 0;
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
    }
    // vertical lines (vanishing point at the horizon)
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? rgba(q.grid, 0.22) : core;
      ctx.lineWidth = pass === 0 ? 7 * u : 1.8 * u;
      ctx.beginPath();
      for (let i = -14; i <= 14; i++) {
        ctx.moveTo(cx + i * w * 0.011, hor);
        ctx.lineTo(cx + i * w * 0.15, h);
      }
      ctx.stroke();
    }
    // fade lines near the horizon
    ctx.globalCompositeOperation = 'source-over';
    vfill(ctx, w, hor, hor + H * 0.22, [[0, mixc(q.sky, q.grid, 0.22)], [1, rgba(mixc(q.sky, q.grid, 0.22), 0)]]);
    ctx.globalCompositeOperation = 'lighter';
    glowE(ctx, cx, hor, w * 0.5, h * 0.05, q.grid, 0.5);
    ctx.globalCompositeOperation = 'source-over';
  },
});

def({
  id: 'bokehGlow',
  name: 'Bokeh Glow',
  category: 'Abstract',
  params: [
    { key: 'bg', label: 'Background', type: 'color', default: '#160a3a' },
    { key: 'c1', label: 'Light 1', type: 'color', default: '#ff4d9a' },
    { key: 'c2', label: 'Light 2', type: 'color', default: '#4d8dff' },
    { key: 'c3', label: 'Light 3', type: 'color', default: '#ffc24d' },
    { key: 'count', label: 'Count', type: 'number', default: 42, min: 6, max: 120, step: 1 },
  ],
  draw(ctx, t, w, h, q) {
    const u = h / 720;
    vfill(ctx, w, 0, h, [[0, q.bg], [1, mixc(q.bg, q.c2, 0.4)]]);
    lowres(ctx, 'bokehBack', w, h, 0.125, (c) => {
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const x = w * (0.5 + 0.35 * Math.sin(t * 0.17 + i * 2.1)), y = h * (0.5 + 0.3 * Math.cos(t * 0.13 + i * 1.7));
        glow(c, x, y, h * 0.7, [q.c1, q.c2, q.c3][i], 0.35);
      }
    });
    ctx.globalCompositeOperation = 'lighter';
    const cols = [q.c1, q.c2, q.c3];
    const n = Math.round(q.count);
    for (let i = 0; i < n; i++) {
      const z = hash(i, 1);
      const r = h * (0.025 + 0.1 * z * z);
      const span = w + r * 4;
      const x = mod(hash(i, 2) * span + t * (6 + 18 * z) * u + Math.sin(t * 0.4 + i) * 26 * u, span) - r * 2;
      const hspan = h + r * 4;
      const y = mod(hash(i, 3) * hspan - t * (4 + 12 * z) * u + Math.cos(t * 0.3 + i * 1.3) * 18 * u, hspan) - r * 2;
      const pulse = 0.65 + 0.35 * Math.sin(t * (0.5 + hash(i, 4)) + i * 3);
      const col = mixc(cols[i % 3], cols[(i + 1) % 3], hash(i, 5) * 0.6);
      const a = (0.1 + 0.2 * (1 - z)) * pulse;
      ctx.fillStyle = rgba(col, a);
      circle(ctx, x, y, r);
      ctx.fill();
      ctx.strokeStyle = rgba(mixc(col, '#ffffff', 0.4), a * 1.3);
      ctx.lineWidth = Math.max(1, r * 0.06);
      ctx.stroke();
      if (hash(i, 6) > 0.7) {
        ctx.fillStyle = rgba('#ffffff', 0.5 * pulse);
        circle(ctx, x - r * 0.3, y - r * 0.3, r * 0.1);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  },
});

def({
  id: 'flowGradient',
  name: 'Flowing Gradient',
  category: 'Abstract',
  params: [
    { key: 'c1', label: 'Colour 1', type: 'color', default: '#ff5f6d' },
    { key: 'c2', label: 'Colour 2', type: 'color', default: '#ffc371' },
    { key: 'c3', label: 'Colour 3', type: 'color', default: '#3fa7ff' },
    { key: 'c4', label: 'Colour 4', type: 'color', default: '#8b5cf6' },
    { key: 'speed', label: 'Speed', type: 'number', default: 1, min: 0, max: 4, step: 0.1 },
  ],
  draw(ctx, t, w, h, q) {
    const T = t * q.speed;
    ctx.fillStyle = mixc(mixc(q.c4, q.c1, 0.5), '#000000', 0.15);
    ctx.fillRect(0, 0, w, h);
    lowres(ctx, 'flow', w, h, 0.125, (c) => {
      const cols = [q.c1, q.c3, q.c2, q.c4, q.c1, q.c3];
      for (let i = 0; i < 6; i++) {
        const x = w * (0.5 + 0.5 * Math.sin(T * (0.23 + 0.05 * i) + i * 1.9) * (0.7 + 0.2 * Math.cos(T * 0.11 + i)));
        const y = h * (0.5 + 0.5 * Math.cos(T * (0.19 + 0.04 * i) + i * 2.7) * 0.8);
        const r = h * (0.7 + 0.3 * Math.sin(T * 0.2 + i * 1.3));
        const v = rgbOf(cols[i]);
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${v[0]},${v[1]},${v[2]},0.95)`);
        g.addColorStop(1, `rgba(${v[0]},${v[1]},${v[2]},0)`);
        c.fillStyle = g;
        c.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // silky highlights
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 2; i++) {
        glowE(c, w * (0.3 + 0.4 * i + 0.1 * Math.sin(T * 0.3 + i)), h * (0.35 + 0.3 * i), w * 0.5, h * 0.2, '#ffffff', 0.09);
      }
    });
  },
});

def({
  id: 'particleField',
  name: 'Particle Field',
  category: 'Abstract',
  params: [
    { key: 'bg', label: 'Background', type: 'color', default: '#050818' },
    { key: 'c1', label: 'Particles 1', type: 'color', default: '#7df9ff' },
    { key: 'c2', label: 'Particles 2', type: 'color', default: '#ff6bd6' },
    { key: 'count', label: 'Count', type: 'number', default: 260, min: 20, max: 800, step: 10 },
    { key: 'speed', label: 'Speed', type: 'number', default: 1, min: 0, max: 4, step: 0.1 },
  ],
  draw(ctx, t, w, h, q) {
    const u = h / 720;
    vfill(ctx, w, 0, h, [[0, q.bg], [1, mixc(q.bg, q.c2, 0.14)]]);
    const cx = w / 2, cy = h / 2;
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, cx, cy, h * 0.55, mixc(q.c1, q.c2, 0.5), 0.3);
    const n = Math.round(q.count);
    const T = t * q.speed;
    const alpha = 0.4 + 0.25 * Math.sin(T * 0.1);
    const halo = [new Path2D(), new Path2D()], core = [new Path2D(), new Path2D()], trail = [new Path2D(), new Path2D()];
    const pos = (i, tt) => {
      const z = hash(i, 1);
      const rr = h * (0.04 + 0.62 * Math.pow(hash(i, 2), 1.3));
      const om = ((0.35 + 0.8 * hash(i, 3)) / (0.35 + rr / h)) * (hash(i, 4) < 0.5 ? 1 : -1) * 0.5;
      const th = hash(i, 5) * TAU + om * tt;
      const tilt = 0.5 + 0.35 * Math.sin(tt * 0.07 + hash(i, 6) * 6);
      const ex = Math.cos(th) * rr * 1.5, ey = Math.sin(th) * rr * 0.75;
      const ca = Math.cos(tilt), sa = Math.sin(tilt);
      const x = cx + ex * ca - ey * sa + Math.sin(tt * 0.3 + i) * 10 * u;
      const y = cy + ex * sa + ey * ca + Math.cos(tt * 0.27 + i) * 10 * u;
      return [x, y, z];
    };
    for (let i = 0; i < n; i++) {
      const p = pos(i, T);
      const g = i % 2;
      const r = (0.8 + 2.6 * p[2] * p[2]) * u;
      halo[g].moveTo(p[0] + r * 4, p[1]);
      halo[g].arc(p[0], p[1], r * 4, 0, TAU);
      core[g].moveTo(p[0] + r, p[1]);
      core[g].arc(p[0], p[1], r, 0, TAU);
      if (p[2] > 0.35) {
        const p2 = pos(i, T - 0.16);
        trail[g].moveTo(p2[0], p2[1]);
        trail[g].lineTo(p[0], p[1]);
      }
    }
    const cs = [q.c1, q.c2];
    for (let g = 0; g < 2; g++) {
      ctx.fillStyle = rgba(cs[g], 0.07);
      ctx.fill(halo[g]);
      ctx.strokeStyle = rgba(cs[g], alpha);
      ctx.lineWidth = 1.4 * u;
      ctx.stroke(trail[g]);
      ctx.fillStyle = rgba(mixc(cs[g], '#ffffff', 0.55), 0.95);
      ctx.fill(core[g]);
    }
    ctx.globalCompositeOperation = 'source-over';
  },
});

def({
  id: 'waveLines',
  name: 'Wave Lines',
  category: 'Abstract',
  params: [
    { key: 'bg', label: 'Background', type: 'color', default: '#0a0f2c' },
    { key: 'c1', label: 'Line colour 1', type: 'color', default: '#ff4fd8' },
    { key: 'c2', label: 'Line colour 2', type: 'color', default: '#4fd8ff' },
    { key: 'lines', label: 'Lines', type: 'number', default: 22, min: 4, max: 60, step: 1 },
    { key: 'speed', label: 'Speed', type: 'number', default: 1, min: 0, max: 4, step: 0.1 },
  ],
  draw(ctx, t, w, h, q) {
    const u = h / 720;
    vfill(ctx, w, 0, h, [[0, mixc(q.bg, q.c1, 0.1)], [1, q.bg]]);
    const n = Math.round(q.lines);
    const T = t * q.speed;
    const step = Math.max(6, 8 * u);
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1);
      const y0 = h * (0.22 + 0.68 * f);
      const A = h * (0.05 + 0.07 * Math.sin(f * 3.1 + T * 0.25) * 0.5 + 0.04 + 0.04 * f);
      const col = mixc(q.c1, q.c2, f);
      ctx.beginPath();
      ctx.moveTo(-step, h + 2);
      for (let x = -step; x <= w + step; x += step) {
        const xn = x / w;
        const env = 0.55 + 0.45 * Math.sin(xn * 3.1 + T * 0.3 + f * 2);
        const y = y0 + A * env * (0.65 * Math.sin(xn * 7.0 + T * 0.8 + f * 3.3) + 0.35 * Math.sin(xn * 15.0 - T * 1.1 + f * 7.1));
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w + step, h + 2);
      ctx.closePath();
      ctx.fillStyle = mixc(q.bg, col, 0.05 + 0.09 * f);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.35 + 0.6 * f);
      ctx.lineWidth = (1.2 + 2.4 * f) * u;
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    glowE(ctx, w * 0.5, h * 0.95, w * 0.6, h * 0.25, q.c2, 0.2);
    glowE(ctx, w * 0.2, h * 0.2, w * 0.4, h * 0.3, q.c1, 0.15);
    ctx.globalCompositeOperation = 'source-over';
  },
});

def({
  id: 'testBars',
  name: 'Colour Bars + Timecode',
  category: 'Abstract',
  params: [
    { key: 'fps', label: 'Timecode FPS', type: 'number', default: 30, min: 1, max: 120, step: 1 },
    { key: 'marker', label: 'Marker', type: 'color', default: '#ffffff' },
  ],
  draw(ctx, t, w, h, q) {
    const u = h / 720;
    const topH = Math.round(h * 0.67), midH = Math.round(h * 0.08), botY = topH + midH;
    const top = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
    const mid = ['#0000c0', '#131313', '#c000c0', '#131313', '#00c0c0', '#131313', '#c0c0c0'];
    const bw = w / 7;
    for (let i = 0; i < 7; i++) {
      const x0 = Math.round(i * bw), x1 = Math.round((i + 1) * bw);
      ctx.fillStyle = top[i];
      ctx.fillRect(x0, 0, x1 - x0, topH);
      ctx.fillStyle = mid[i];
      ctx.fillRect(x0, topH, x1 - x0, midH);
    }
    const bot = [['#00214c', 5 / 28], ['#ffffff', 5 / 28], ['#32006a', 5 / 28], ['#131313', 5 / 28], ['#090909', 1 / 21], ['#131313', 1 / 21], ['#1d1d1d', 1 / 21], ['#131313', 1 / 21 * 0.0 + 1 / 42 + 1 / 42]];
    let x = 0;
    for (const b of bot) {
      const x1 = x + b[1] * w;
      ctx.fillStyle = b[0];
      ctx.fillRect(Math.round(x), botY, Math.round(x1) - Math.round(x), h - botY);
      x = x1;
    }
    ctx.fillStyle = '#131313';
    ctx.fillRect(Math.round(x), botY, w - Math.round(x), h - botY);
    // centre circle + crosshair
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3 * u;
    circle(ctx, w / 2, h * 0.34, h * 0.28);
    ctx.stroke();
    ctx.lineWidth = 1.5 * u;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, topH);
    ctx.moveTo(w * 0.5 - h * 0.34, h * 0.34);
    ctx.lineTo(w * 0.5 + h * 0.34, h * 0.34);
    ctx.stroke();
    // moving marker
    const per = 6;
    const mx = (mod(t, per) / per) * w;
    const mg = ctx.createLinearGradient(mx - 80 * u, 0, mx, 0);
    mg.addColorStop(0, rgba(q.marker, 0));
    mg.addColorStop(1, rgba(q.marker, 0.35));
    ctx.fillStyle = mg;
    ctx.fillRect(mx - 80 * u, 0, 80 * u, topH);
    ctx.fillStyle = q.marker;
    ctx.fillRect(mx - 1.5 * u, 0, 3 * u, h);
    ctx.beginPath();
    ctx.moveTo(mx - 12 * u, 0);
    ctx.lineTo(mx + 12 * u, 0);
    ctx.lineTo(mx, 18 * u);
    ctx.moveTo(mx - 12 * u, h);
    ctx.lineTo(mx + 12 * u, h);
    ctx.lineTo(mx, h - 18 * u);
    ctx.fill();
    // timecode
    const fps = Math.max(1, Math.round(q.fps));
    const fr = Math.floor(t * fps + 1e-6);
    const pad = (n) => String(n).padStart(2, '0');
    const tc = `${pad(Math.floor(fr / (fps * 3600)))}:${pad(Math.floor(fr / (fps * 60)) % 60)}:${pad(Math.floor(fr / fps) % 60)}:${pad(fr % fps)}`;
    const fs = Math.round(h * 0.115);
    ctx.font = `bold ${fs}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText('00:00:00:00').width;
    const bx = w / 2 - tw / 2 - fs * 0.45, by = h * 0.34 - fs * 0.75, bwid = tw + fs * 0.9, bh = fs * 1.5;
    ctx.fillStyle = 'rgba(0,0,0,0.88)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(bx, by, bwid, bh, fs * 0.2) : ctx.rect(bx, by, bwid, bh);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(tc, w / 2, h * 0.34 + fs * 0.04);
    ctx.font = `bold ${Math.round(h * 0.03)}px sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(`PENGUIN MOTION  -  ${w}x${h}  -  ${fps} FPS`, w / 2, h * 0.34 + fs * 1.1);
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
  },
});

def({
  id: 'gridPaper',
  name: 'Grid Paper Backdrop',
  category: 'Abstract',
  params: [
    { key: 'bg', label: 'Background', type: 'color', default: '#5a616d' },
    { key: 'line', label: 'Lines', type: 'color', default: '#ffffff' },
    { key: 'cell', label: 'Cell size', type: 'number', default: 40, min: 10, max: 200, step: 1 },
  ],
  draw(ctx, t, w, h, q) {
    const u = h / 720;
    ctx.fillStyle = q.bg;
    ctx.fillRect(0, 0, w, h);
    const cx = w * (0.5 + 0.04 * Math.sin(t * 0.2)), cy = h * 0.45;
    ctx.globalCompositeOperation = 'lighter';
    {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.7);
      g.addColorStop(0, 'rgba(255,255,255,0.13)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'source-over';
    const cs = q.cell * u;
    const ox = w / 2, oy = h / 2;
    const v = rgbOf(q.line);
    const minor = new Path2D(), major = new Path2D();
    const nx = Math.ceil(w / 2 / cs), ny = Math.ceil(h / 2 / cs);
    for (let i = -nx; i <= nx; i++) {
      const x = Math.round(ox + i * cs);
      (i % 5 === 0 ? major : minor).rect(x, 0, Math.max(1, Math.round(u)), h);
    }
    for (let j = -ny; j <= ny; j++) {
      const y = Math.round(oy + j * cs);
      (j % 5 === 0 ? major : minor).rect(0, y, w, Math.max(1, Math.round(u)));
    }
    ctx.fillStyle = `rgba(${v[0]},${v[1]},${v[2]},0.07)`;
    ctx.fill(minor);
    ctx.fillStyle = `rgba(${v[0]},${v[1]},${v[2]},0.16)`;
    ctx.fill(major);
    // soft darker edges
    ctx.fillStyle = vgrad(ctx, h * 0.75, h, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.12)']]);
    ctx.fillRect(0, h * 0.75, w, h * 0.25);
  },
});

/* ------------------------------------------------------------------ */
/*  SUBJECTS (green screen)                                            */
/* ------------------------------------------------------------------ */

function greenBackdrop(ctx, w, h, bg) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const v = rgbOf(bg);
  // cyclorama floor: a touch darker towards the bottom
  vfill(ctx, w, h * 0.72, h, [[0, 'rgba(0,30,0,0)'], [1, 'rgba(0,30,0,0.09)']]);
  // light falls off a little towards the left edge
  const lg = ctx.createLinearGradient(0, 0, w * 0.4, 0);
  lg.addColorStop(0, 'rgba(0,40,10,0.07)');
  lg.addColorStop(1, 'rgba(0,40,10,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(0, 0, w * 0.4, h);
  // vignette: corners go to about rgb(0,225,20) for the default screen colour
  const cx = w / 2, cy = h / 2, R = Math.hypot(cx, cy);
  const vc = `${Math.round(v[0] * 0.88)},${Math.round(v[1] * 0.8824)},${Math.min(255, Math.round(v[2] + 20))}`;
  const g = ctx.createRadialGradient(cx, cy, R * 0.55, cx, cy, R);
  g.addColorStop(0, `rgba(${vc},0)`);
  g.addColorStop(1, `rgba(${vc},1)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function pBodyPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(0, -436);
  ctx.bezierCurveTo(98, -436, 152, -336, 156, -226);
  ctx.bezierCurveTo(160, -94, 102, -8, 0, -8);
  ctx.bezierCurveTo(-102, -8, -160, -94, -156, -226);
  ctx.bezierCurveTo(-152, -336, -98, -436, 0, -436);
  ctx.closePath();
}
function pFlipperPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.bezierCurveTo(-30, 18, -46, 100, -24, 170);
  ctx.bezierCurveTo(-14, 188, 6, 178, 13, 150);
  ctx.bezierCurveTo(24, 100, 26, 40, 16, 4);
  ctx.closePath();
}
function pFlipper(ctx, sx, sy, side, ang, col, spill) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(side, 1);
  ctx.rotate(ang);
  pFlipperPath(ctx);
  ctx.fillStyle = col;
  ctx.fill();
  if (spill > 0) {
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = `rgba(0,255,0,${0.5 * spill})`;
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(8,14,36,0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}
function pFoot(ctx, x, rot, col, spill) {
  ctx.save();
  ctx.translate(x, -9);
  ctx.rotate(rot);
  ctx.fillStyle = mixc(col, '#7a3200', 0.45);
  ctx.beginPath();
  ctx.ellipse(0, 3, 46, 13, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.ellipse(0, 0, 46, 13, 0, 0, TAU);
  for (let k = -1; k <= 1; k++) {
    ctx.moveTo(k * 26 + 12, 7);
    ctx.arc(k * 26, 7, 12, 0, TAU);
  }
  ctx.fill();
  if (spill > 0) {
    ctx.strokeStyle = `rgba(0,255,0,${0.35 * spill})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 46, 13, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

def({
  id: 'greenPenguin',
  name: 'Dancing Penguin (Green Screen)',
  category: 'Subjects',
  params: [
    { key: 'bg', label: 'Screen colour', type: 'color', default: '#00ff00' },
    { key: 'spill', label: 'Green spill', type: 'number', default: 0.25, min: 0, max: 1, step: 0.01 },
    { key: 'body', label: 'Body', type: 'color', default: '#16224a' },
    { key: 'belly', label: 'Belly', type: 'color', default: '#ffffff' },
    { key: 'accent', label: 'Beak and feet', type: 'color', default: '#ff9a1f' },
    { key: 'scarf', label: 'Scarf', type: 'color', default: '#e0364f' },
  ],
  draw(ctx, t, w, h, q) {
    greenBackdrop(ctx, w, h, q.bg);
    const s = h / 720, gx = w * 0.5, gy = h * 0.87;
    const spill = q.spill;
    const ph = t / 0.5; // 120 bpm
    const hop = Math.abs(Math.sin(Math.PI * ph));
    const air = hop * 30;
    const sq = Math.pow(1 - hop, 10) * 0.07 - hop * 0.02;
    const sway = Math.sin(Math.PI * ph * 0.5) * 0.06;
    const wl = sstep(-0.25, 0.25, Math.cos((Math.PI * t) / 4)); // which flipper waves
    const bt = mod(t, 3.4);
    const blink = bt > 3.25 ? 1 - Math.abs(bt - 3.325) / 0.075 : 0;
    const look = Math.sin(t * 0.9) * 0.8;
    // floor shadow
    {
      const k = 1 - hop * 0.22;
      glowE(ctx, gx, gy + 4 * s, 190 * s * k, 30 * s * k, '#003200', (0.2 + 0.8 * spill) * (1 - hop * 0.35) * 0.9);
    }
    ctx.save();
    ctx.translate(gx, gy - air * s);
    ctx.rotate(sway);
    ctx.scale(s * (1 + sq), s * (1 - sq));
    // feet (behind the body)
    pFoot(ctx, -62, -0.1 - hop * 0.18, q.accent, spill);
    pFoot(ctx, 62, 0.1 + hop * 0.18, q.accent, spill);
    // body
    const bodyHi = mixc(q.body, '#ffffff', 0.2), bodyLo = mixc(q.body, '#000000', 0.4);
    pBodyPath(ctx);
    let g = ctx.createLinearGradient(-156, 0, 156, 0);
    g.addColorStop(0, bodyHi);
    g.addColorStop(0.4, q.body);
    g.addColorStop(1, bodyLo);
    ctx.fillStyle = g;
    ctx.fill();
    // sheen
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.beginPath();
    ctx.ellipse(-84, -330, 30, 80, -0.25, 0, TAU);
    ctx.fill();
    // belly
    ctx.beginPath();
    ctx.moveTo(0, -318);
    ctx.bezierCurveTo(88, -318, 128, -232, 124, -140);
    ctx.bezierCurveTo(116, -50, 72, -22, 0, -22);
    ctx.bezierCurveTo(-72, -22, -116, -50, -124, -140);
    ctx.bezierCurveTo(-128, -232, -88, -318, 0, -318);
    ctx.closePath();
    g = ctx.createLinearGradient(0, -318, 0, -22);
    g.addColorStop(0, q.belly);
    g.addColorStop(1, mixc(q.belly, '#aab8d8', 0.55));
    ctx.fillStyle = g;
    ctx.fill();
    // face mask
    ctx.fillStyle = q.belly;
    ctx.beginPath();
    ctx.arc(-44, -352, 52, 0, TAU);
    ctx.moveTo(96, -352);
    ctx.arc(44, -352, 52, 0, TAU);
    ctx.moveTo(70, -322);
    ctx.ellipse(0, -322, 70, 40, 0, 0, TAU);
    ctx.fill();
    // scarf (clipped to the body), tail outside
    ctx.save();
    pBodyPath(ctx);
    ctx.clip();
    const sc = q.scarf;
    ctx.fillStyle = mixc(sc, '#000000', 0.22);
    ctx.beginPath();
    ctx.moveTo(-170, -286);
    ctx.quadraticCurveTo(0, -240, 170, -286);
    ctx.lineTo(170, -256);
    ctx.quadraticCurveTo(0, -206, -170, -256);
    ctx.fill();
    ctx.fillStyle = sc;
    ctx.beginPath();
    ctx.moveTo(-170, -296);
    ctx.quadraticCurveTo(0, -250, 170, -296);
    ctx.lineTo(170, -272);
    ctx.quadraticCurveTo(0, -226, -170, -272);
    ctx.fill();
    ctx.strokeStyle = mixc(sc, '#ffffff', 0.35);
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = -4; i <= 4; i++) {
      ctx.moveTo(i * 34, -273 + Math.abs(i) * 0);
    }
    ctx.restore();
    {
      const fl = Math.sin(t * 7) * 6 + Math.sin(t * 3.1) * 4;
      ctx.fillStyle = mixc(sc, '#000000', 0.15);
      ctx.beginPath();
      ctx.moveTo(52, -262);
      ctx.quadraticCurveTo(78 + fl * 0.5, -222, 86 + fl, -176);
      ctx.lineTo(112 + fl, -182);
      ctx.quadraticCurveTo(104 + fl * 0.5, -230, 90, -272);
      ctx.fill();
      ctx.fillStyle = mixc(sc, '#ffffff', 0.25);
      ctx.beginPath();
      ctx.moveTo(86 + fl, -176);
      ctx.lineTo(112 + fl, -182);
      ctx.lineTo(116 + fl, -170 - 0);
      ctx.lineTo(90 + fl, -162);
      ctx.fill();
    }
    // eyes
    const eye = (x) => {
      ctx.save();
      ctx.translate(x, -352 - hop * 2);
      ctx.scale(1, 1 - 0.92 * blink);
      ctx.fillStyle = '#0a1024';
      circle(ctx, 0, 0, 21);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      circle(ctx, look * 3 - 7, -8, 7.5);
      ctx.fill();
      circle(ctx, look * 3 + 7, 7, 3.2);
      ctx.fill();
      ctx.restore();
    };
    eye(-44);
    eye(44);
    // brows
    ctx.strokeStyle = '#0a1024';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sd * 44 - 18, -386 - hop * 6);
      ctx.quadraticCurveTo(sd * 44, -398 - hop * 8, sd * 44 + 18, -386 - hop * 4 - (sd < 0 ? 0 : 0));
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    // cheeks
    ctx.fillStyle = 'rgba(255,130,160,0.8)';
    ctx.beginPath();
    ctx.ellipse(-82, -318, 15, 10, 0, 0, TAU);
    ctx.moveTo(97, -318);
    ctx.ellipse(82, -318, 15, 10, 0, 0, TAU);
    ctx.fill();
    // beak
    const open = hop * 7;
    ctx.fillStyle = mixc(q.accent, '#9a3a00', 0.35);
    ctx.beginPath();
    ctx.ellipse(0, -312 + open * 0.6, 20, 8 + open * 0.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = q.accent;
    ctx.beginPath();
    ctx.moveTo(-28, -327);
    ctx.quadraticCurveTo(0, -348, 28, -327);
    ctx.quadraticCurveTo(0, -300 - open * 0.0, -28, -327);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(-8, -333, 8, 3, -0.2, 0, TAU);
    ctx.fill();
    // flippers
    const fcol = mixc(q.body, '#ffffff', 0.08);
    const wob = Math.sin(t * 12);
    const swingA = 0.45 + 0.3 * Math.sin(Math.PI * ph * 1.0 + 0.5);
    const swingB = 0.45 + 0.3 * Math.sin(Math.PI * ph * 1.0 + 0.5 + Math.PI);
    const raised = 2.45 + 0.3 * wob;
    pFlipper(ctx, -144, -268, 1, lerp(swingA, raised, wl), fcol, spill);
    pFlipper(ctx, 144, -268, 1 * -1, lerp(swingB, raised, 1 - wl), fcol, spill);
    // spill light on the body edge
    if (spill > 0) {
      ctx.save();
      pBodyPath(ctx);
      ctx.clip();
      const sg = ctx.createLinearGradient(0, -150, 0, 0);
      sg.addColorStop(0, 'rgba(0,255,0,0)');
      sg.addColorStop(1, `rgba(0,255,0,${0.28 * spill})`);
      ctx.fillStyle = sg;
      ctx.fillRect(-200, -150, 400, 160);
      ctx.strokeStyle = `rgba(0,255,0,${0.6 * spill})`;
      ctx.lineWidth = 18;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  },
});

def({
  id: 'greenOrbs',
  name: 'Bouncing Orbs (Green Screen)',
  category: 'Subjects',
  params: [
    { key: 'bg', label: 'Screen colour', type: 'color', default: '#00ff00' },
    { key: 'spill', label: 'Green spill', type: 'number', default: 0.25, min: 0, max: 1, step: 0.01 },
    { key: 'c1', label: 'Orb 1', type: 'color', default: '#ff2bd6' },
    { key: 'c2', label: 'Orb 2', type: 'color', default: '#ff8a00' },
    { key: 'c3', label: 'Orb 3', type: 'color', default: '#2f6bff' },
    { key: 'c4', label: 'Orb 4', type: 'color', default: '#ffd400' },
  ],
  draw(ctx, t, w, h, q) {
    greenBackdrop(ctx, w, h, q.bg);
    const gy = h * 0.86;
    const orbs = [
      { c: q.c3, r: 0.1, f: 0.62, ph: 0.1, vx: 0.07, x0: 0.15, H: 0.46 },
      { c: q.c1, r: 0.082, f: 0.85, ph: 0.55, vx: 0.11, x0: 0.62, H: 0.36 },
      { c: q.c2, r: 0.115, f: 0.5, ph: 0.3, vx: 0.05, x0: 0.4, H: 0.5 },
      { c: q.c4, r: 0.065, f: 1.05, ph: 0.8, vx: 0.14, x0: 0.85, H: 0.3 },
      { c: mixc(q.c1, q.c3, 0.5), r: 0.05, f: 1.3, ph: 0.2, vx: 0.18, x0: 0.3, H: 0.24 },
    ];
    const info = orbs.map((o) => {
      const r = o.r * h;
      const tri = 1 - Math.abs(2 * fract(t * o.vx + o.x0) - 1);
      const x = w * (0.1 + 0.8 * tri);
      const b = Math.abs(Math.sin(Math.PI * (t * o.f + o.ph)));
      return { o, r, x, b, y: gy - r - b * o.H * h, sq: Math.pow(1 - b, 14) * 0.2 };
    });
    for (const i of info) {
      const k = 1 - i.b * 0.45;
      glowE(ctx, i.x, gy + 3, i.r * 1.5 * k, i.r * 0.26 * k, '#003200', (0.25 + 0.7 * q.spill) * (1 - i.b * 0.4) * 0.9);
    }
    info.sort((a, b) => b.r - a.r);
    for (const i of info) {
      const { r, x } = i;
      const c = i.o.c;
      ctx.save();
      ctx.translate(x, i.y + r * i.sq);
      ctx.scale(1 + i.sq, 1 - i.sq);
      const g = ctx.createRadialGradient(-0.35 * r, -0.4 * r, r * 0.05, 0, 0, r);
      g.addColorStop(0, mixc(c, '#ffffff', 0.85));
      g.addColorStop(0.25, mixc(c, '#ffffff', 0.3));
      g.addColorStop(0.7, c);
      g.addColorStop(1, mixc(c, '#000000', 0.55));
      ctx.fillStyle = g;
      circle(ctx, 0, 0, r);
      ctx.fill();
      // bounce light from below
      ctx.strokeStyle = rgba(mixc(c, '#ffffff', 0.4), 0.4);
      ctx.lineWidth = r * 0.07;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.9, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
      // green spill rim
      if (q.spill > 0) {
        ctx.strokeStyle = `rgba(0,255,0,${0.45 * q.spill})`;
        ctx.lineWidth = r * 0.08;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.96, Math.PI * 0.55, Math.PI * 1.1);
        ctx.stroke();
      }
      // specular
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.ellipse(-0.36 * r, -0.46 * r, 0.26 * r, 0.14 * r, -0.65, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      circle(ctx, 0.42 * r, 0.3 * r, r * 0.06);
      ctx.fill();
      ctx.restore();
    }
  },
});

/* ------------------------------------------------------------------ */
/*  LOGO                                                               */
/* ------------------------------------------------------------------ */

function star4(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

def({
  id: 'penguinLogo',
  name: 'Penguin Logo Reveal',
  category: 'Logo',
  transparent: true,
  params: [
    { key: 'primary', label: 'Primary', type: 'color', default: '#1f5bff' },
    { key: 'accent', label: 'Accent', type: 'color', default: '#ffb12a' },
    { key: 'wordmark', label: 'Show wordmark (0/1)', type: 'number', default: 1, min: 0, max: 1, step: 1 },
  ],
  draw(ctx, t, w, h, q) {
    ctx.clearRect(0, 0, w, h);
    const R = h * 0.2, cx = w / 2;
    const word = q.wordmark >= 0.5;
    const cy = (word ? h * 0.42 : h * 0.5) + Math.sin(t * 2.2) * h * 0.006 * sstep(2.2, 3.2, t);
    const dark = mixc(q.primary, '#000000', 0.78);
    const light = mixc(q.primary, '#ffffff', 0.45);
    // soft glow behind
    const gl = easeOutCubic((t - 0.2) / 1.2);
    if (gl > 0) {
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, cx, cy, R * 2.1, q.primary, 0.3 * gl);
      ctx.globalCompositeOperation = 'source-over';
    }
    // rings drawing on
    const p1 = easeOutCubic(t / 1.1);
    ctx.lineCap = 'round';
    if (p1 > 0) {
      ctx.strokeStyle = q.accent;
      ctx.lineWidth = R * 0.085;
      ctx.beginPath();
      ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + TAU * p1);
      ctx.stroke();
      ctx.strokeStyle = rgba('#ffffff', 0.7);
      ctx.lineWidth = R * 0.025;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.13, -Math.PI / 2, -Math.PI / 2 - TAU * p1 * 0.98, true);
      ctx.stroke();
    }
    // disc
    const p2 = easeOutBack((t - 0.3) / 0.8);
    const r2 = R * 0.915 * Math.max(0, p2);
    if (r2 > 0.5) {
      const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.4, R * 0.05, cx, cy, r2);
      g.addColorStop(0, light);
      g.addColorStop(1, mixc(q.primary, '#000000', 0.3));
      ctx.fillStyle = g;
      circle(ctx, cx, cy, r2);
      ctx.fill();
      ctx.save();
      circle(ctx, cx, cy, r2);
      ctx.clip();
      // ice floor
      ctx.fillStyle = rgba('#ffffff', 0.22);
      ctx.beginPath();
      ctx.moveTo(cx - R, cy + R * 0.52);
      for (let i = 0; i <= 12; i++) {
        const x = cx - R + (i / 12) * R * 2;
        ctx.lineTo(x, cy + R * 0.56 + Math.sin(i * 1.3 + t * 1.5) * R * 0.02 + (i % 2) * R * 0.015);
      }
      ctx.lineTo(cx + R, cy + R);
      ctx.lineTo(cx - R, cy + R);
      ctx.fill();
      // rays
      ctx.fillStyle = rgba('#ffffff', 0.06);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + t * 0.06;
        ctx.moveTo(cx, cy - R * 0.1);
        ctx.lineTo(cx + Math.cos(a - 0.09) * R * 1.4, cy - R * 0.1 + Math.sin(a - 0.09) * R * 1.4);
        ctx.lineTo(cx + Math.cos(a + 0.09) * R * 1.4, cy - R * 0.1 + Math.sin(a + 0.09) * R * 1.4);
      }
      ctx.fill();
      // penguin
      const Rp = R * 1.0;
      ctx.translate(cx, cy + R * 0.1);
      const P = (v) => v * Rp;
      const sb = easeOutBack((t - 0.85) / 0.7);
      const sbel = easeOutBack((t - 1.05) / 0.6);
      const sfl = easeOutBack((t - 1.15) / 0.6);
      const sh = clamp((t - 1.3) / 0.35);
      const sft = easeOutBack((t - 1.35) / 0.5);
      const blink = (() => { const b = mod(t, 3.3); return t > 2.4 && b > 3.18 ? 1 - Math.abs(b - 3.24) / 0.06 : 0; })();
      // feet
      if (sft > 0) {
        ctx.fillStyle = q.accent;
        for (const sd of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(P(sd * 0.17), P(0.64), P(0.14 * sft), P(0.05 * sft), sd * 0.15, 0, TAU);
          ctx.fill();
        }
      }
      // flippers
      if (sfl > 0) {
        for (const sd of [-1, 1]) {
          ctx.save();
          ctx.translate(P(sd * 0.4), P(-0.16));
          ctx.scale(sd, 1);
          const wv = t > 2.6 ? Math.sin(t * 1.6 + (sd > 0 ? 0 : 2)) * 0.05 : 0;
          ctx.rotate(0.28 + (1 - sfl) * 1.4 + wv);
          ctx.scale(sfl, sfl);
          ctx.fillStyle = mixc(dark, '#ffffff', 0.06);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.bezierCurveTo(P(-0.14), P(0.1), P(-0.2), P(0.34), P(-0.1), P(0.5));
          ctx.bezierCurveTo(P(-0.05), P(0.55), P(0.03), P(0.5), P(0.05), P(0.4));
          ctx.bezierCurveTo(P(0.09), P(0.25), P(0.09), P(0.1), P(0.04), P(0));
          ctx.fill();
          ctx.restore();
        }
      }
      // body
      if (sb > 0) {
        ctx.save();
        ctx.translate(0, P(0.66));
        ctx.scale(sb, sb);
        ctx.translate(0, P(-0.66));
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.ellipse(0, P(0.05), P(0.43), P(0.62), 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = rgba(light, 0.35);
        ctx.lineWidth = R * 0.012;
        ctx.beginPath();
        ctx.arc(0, P(0.05), P(0.43) - R * 0.006, Math.PI * 1.05, Math.PI * 1.45);
        ctx.stroke();
        ctx.restore();
      }
      // belly
      if (sbel > 0) {
        ctx.save();
        ctx.translate(0, P(0.6));
        ctx.scale(sbel, sbel);
        ctx.translate(0, P(-0.6));
        ctx.fillStyle = '#f6f9ff';
        ctx.beginPath();
        ctx.ellipse(0, P(0.19), P(0.29), P(0.43), 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      if (sh > 0) {
        const e = easeOutBack(sh);
        ctx.save();
        ctx.translate(0, P(-0.3));
        ctx.scale(e, e);
        ctx.translate(0, P(0.3));
        // face mask
        ctx.fillStyle = '#f6f9ff';
        ctx.beginPath();
        ctx.arc(P(-0.13), P(-0.33), P(0.155), 0, TAU);
        ctx.moveTo(P(0.285), P(-0.33));
        ctx.arc(P(0.13), P(-0.33), P(0.155), 0, TAU);
        ctx.moveTo(P(0.2), P(-0.25));
        ctx.ellipse(0, P(-0.25), P(0.2), P(0.12), 0, 0, TAU);
        ctx.fill();
        // scarf in the accent colour
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, P(0.05), P(0.43), P(0.62), 0, 0, TAU);
        ctx.clip();
        ctx.fillStyle = q.accent;
        ctx.beginPath();
        ctx.moveTo(P(-0.5), P(-0.17));
        ctx.quadraticCurveTo(0, P(-0.04), P(0.5), P(-0.17));
        ctx.lineTo(P(0.5), P(-0.08));
        ctx.quadraticCurveTo(0, P(0.06), P(-0.5), P(-0.08));
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = q.accent;
        ctx.beginPath();
        ctx.moveTo(P(0.14), P(-0.05));
        ctx.lineTo(P(0.26), P(0.1) + Math.sin(t * 3) * P(0.01));
        ctx.lineTo(P(0.15), P(0.12));
        ctx.lineTo(P(0.08), P(-0.03));
        ctx.fill();
        // eyes
        ctx.fillStyle = dark;
        for (const sd of [-1, 1]) {
          ctx.save();
          ctx.translate(P(sd * 0.13), P(-0.35));
          ctx.scale(1, 1 - 0.9 * blink);
          circle(ctx, 0, 0, P(0.05));
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          circle(ctx, P(-0.015), P(-0.015), P(0.016));
          ctx.fill();
          ctx.fillStyle = dark;
          ctx.restore();
        }
        // beak
        ctx.fillStyle = q.accent;
        ctx.beginPath();
        ctx.moveTo(P(-0.08), P(-0.275));
        ctx.quadraticCurveTo(0, P(-0.32), P(0.08), P(-0.275));
        ctx.quadraticCurveTo(0, P(-0.19), P(-0.08), P(-0.275));
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      // shine sweep
      if (t > 2.6) {
        const sp = fract((t - 2.6) / 5.0);
        if (sp < 0.22) {
          const f = sp / 0.22;
          const x = cx + lerp(-1.3, 1.3, f) * R;
          ctx.save();
          circle(ctx, cx, cy, r2);
          ctx.clip();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = `rgba(255,255,255,${0.28 * Math.sin(Math.PI * f)})`;
          ctx.beginPath();
          ctx.moveTo(x - R * 0.12, cy - R);
          ctx.lineTo(x + R * 0.12, cy - R);
          ctx.lineTo(x - R * 0.32, cy + R);
          ctx.lineTo(x - R * 0.56, cy + R);
          ctx.fill();
          ctx.restore();
        }
      }
    }
    // sparkle burst
    if (t > 0.95 && t < 2.1) {
      const f = (t - 0.95) / 1.15;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + 0.2 + hash(i, 1) * 0.3;
        const d = R * (1.12 + (0.35 + 0.5 * hash(i, 2)) * easeOutCubic(f));
        const sz = R * (0.03 + 0.05 * hash(i, 3)) * (1 - f) * 1.4;
        ctx.fillStyle = i % 2 ? q.accent : '#ffffff';
        ctx.globalAlpha = clamp(1.4 - f * 1.4);
        star4(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d, sz * 2.2);
      }
      ctx.globalAlpha = 1;
    }
    // wordmark
    if (word) {
      const txt = 'PENGUIN MOTION';
      const fs = Math.round(R * 0.36);
      ctx.font = `bold ${fs}px sans-serif`;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      const sp = fs * 0.14;
      const ws = [];
      let total = 0;
      for (const ch of txt) {
        const cw = ctx.measureText(ch).width;
        ws.push(cw);
        total += cw + sp;
      }
      total -= sp;
      let x = cx - total / 2;
      const y0 = cy + R * 1.68;
      let idx = 0;
      ctx.lineJoin = 'round';
      for (const ch of txt) {
        const lp = easeOutCubic((t - 1.6 - idx * 0.05) / 0.5);
        if (lp > 0 && ch !== ' ') {
          const yy = y0 + (1 - lp) * R * 0.25;
          ctx.globalAlpha = lp;
          ctx.lineWidth = fs * 0.16;
          ctx.strokeStyle = 'rgba(0,0,0,0.38)';
          ctx.strokeText(ch, x, yy);
          ctx.fillStyle = idx >= 8 ? q.accent : '#ffffff';
          ctx.fillText(ch, x, yy);
        }
        x += ws[idx] + sp;
        idx++;
      }
      ctx.globalAlpha = 1;
      const pu = easeOutCubic((t - 2.1) / 0.7);
      if (pu > 0) {
        ctx.fillStyle = q.accent;
        const uw = total * pu;
        ctx.fillRect(cx - uw / 2, y0 + fs * 0.35, uw, Math.max(2, fs * 0.07));
      }
    }
  },
});

/* ------------------------------------------------------------------ */
/*  OVERLAYS                                                           */
/* ------------------------------------------------------------------ */

def({
  id: 'sparks',
  name: 'Rising Sparks',
  category: 'Overlays',
  transparent: true,
  params: [
    { key: 'color', label: 'Spark colour', type: 'color', default: '#ffa836' },
    { key: 'count', label: 'Count', type: 'number', default: 110, min: 10, max: 400, step: 5 },
    { key: 'wind', label: 'Wind', type: 'number', default: 0.4, min: -2, max: 2, step: 0.1 },
  ],
  draw(ctx, t, w, h, q) {
    ctx.clearRect(0, 0, w, h);
    const u = h / 720;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const n = Math.round(q.count);
    for (let i = 0; i < n; i++) {
      const period = 2.2 + 3.2 * hash(i, 1);
      const tt = t / period + hash(i, 2);
      const cyc = Math.floor(tt);
      const f = tt - cyc;
      const x0 = hash(i, cyc, 3) * w * 1.1 - w * 0.05;
      const rise = (0.7 + 0.5 * hash(i, 4)) * 1.2 * h;
      const y = h * 1.05 - f * rise;
      const x = x0 + Math.sin(f * (3 + 5 * hash(i, 5)) + i) * 34 * u * (0.4 + f) + q.wind * f * 160 * u;
      const life = Math.pow(Math.sin(Math.PI * f), 0.6);
      const fl = 0.65 + 0.35 * Math.sin(t * (14 + 10 * hash(i, 6)) + i * 5);
      const a = life * fl;
      if (a < 0.03) continue;
      const sz = (1.9 + 3.4 * hash(i, 7)) * u * (1 - f * 0.5);
      const col = mixc('#fff4d0', q.color, clamp(f * 2.4));
      ctx.fillStyle = rgba(q.color, 0.16 * a);
      circle(ctx, x, y, sz * 5);
      ctx.fill();
      ctx.fillStyle = col.replace(/,[\d.]+\)$/, `,${a})`);
      circle(ctx, x, y, sz);
      ctx.fill();
      ctx.strokeStyle = rgba(q.color, 0.45 * a);
      ctx.lineWidth = sz * 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - q.wind * 8 * u, y + 24 * u * (1 + 2 * hash(i, 8)) * (1 - f * 0.5));
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  },
});

def({
  id: 'confetti',
  name: 'Confetti',
  category: 'Overlays',
  transparent: true,
  params: [
    { key: 'c1', label: 'Colour 1', type: 'color', default: '#ff3d71' },
    { key: 'c2', label: 'Colour 2', type: 'color', default: '#ffd23f' },
    { key: 'c3', label: 'Colour 3', type: 'color', default: '#3fa9ff' },
    { key: 'c4', label: 'Colour 4', type: 'color', default: '#7c5cff' },
    { key: 'count', label: 'Count', type: 'number', default: 130, min: 10, max: 400, step: 5 },
  ],
  draw(ctx, t, w, h, q) {
    ctx.clearRect(0, 0, w, h);
    const u = h / 720;
    const cols = [q.c1, q.c2, q.c3, q.c4, '#ffffff'];
    const n = Math.round(q.count);
    for (let i = 0; i < n; i++) {
      const pw = (12 + 12 * hash(i, 1)) * u, ph = pw * (0.45 + 0.4 * hash(i, 2));
      const sp = (90 + 130 * hash(i, 3)) * u;
      const H = h + 60 * u;
      const y = mod(hash(i, 4) * H + t * sp, H) - 30 * u;
      const x = hash(i, 5) * w + Math.sin(t * (0.8 + 1.5 * hash(i, 6)) + hash(i, 7) * TAU) * (30 + 60 * hash(i, 8)) * u;
      const th = hash(i, 9) * TAU + t * (1.5 + 4 * hash(i, 10)) * (hash(i, 11) < 0.5 ? 1 : -1);
      const fl = Math.cos(t * (2 + 4 * hash(i, 12)) + hash(i, 13) * TAU);
      const f = Math.abs(fl) < 0.12 ? 0.12 * Math.sign(fl || 1) : fl;
      const c = Math.cos(th), s = Math.sin(th);
      ctx.setTransform(c, s, -s * f, c * f, x, y);
      ctx.globalAlpha = 0.6 + 0.4 * Math.abs(fl);
      ctx.fillStyle = cols[Math.floor(hash(i, 14) * 5)];
      ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  },
});

def({
  id: 'lightLeak',
  name: 'Warm Light Leak',
  category: 'Overlays',
  transparent: true,
  params: [
    { key: 'c1', label: 'Hot colour', type: 'color', default: '#ff7a2f' },
    { key: 'c2', label: 'Pink colour', type: 'color', default: '#ff2f6e' },
    { key: 'c3', label: 'Glow colour', type: 'color', default: '#ffd27a' },
    { key: 'speed', label: 'Speed', type: 'number', default: 1, min: 0, max: 4, step: 0.1 },
  ],
  draw(ctx, t, w, h, q) {
    ctx.clearRect(0, 0, w, h);
    const T = t * q.speed;
    lowres(ctx, 'leak', w, h, 0.125, (c) => {
      const blob = (x, y, r, col, a) => {
        const v = rgbOf(col);
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${v[0]},${v[1]},${v[2]},${a})`);
        g.addColorStop(1, `rgba(${v[0]},${v[1]},${v[2]},0)`);
        c.fillStyle = g;
        c.fillRect(x - r, y - r, r * 2, r * 2);
      };
      const e1 = 0.5 + 0.5 * Math.sin(T * 0.7);
      const e2 = 0.5 + 0.5 * Math.sin(T * 0.45 + 2);
      blob(w * (0.05 + 0.5 * e1), h * (0.3 + 0.3 * Math.sin(T * 0.4)), h * 0.6, q.c1, 0.85 * (0.3 + 0.7 * e1));
      blob(w * (0.95 - 0.45 * e2), h * (0.7 + 0.2 * Math.sin(T * 0.33 + 1)), h * 0.5, q.c2, 0.7 * (0.2 + 0.8 * e2));
      blob(w * (0.5 + 0.45 * Math.sin(T * 0.3 + 4)), h * 0.1, h * 0.4, q.c3, 0.55 * (0.3 + 0.7 * e1 * e2 * 2));
      // diagonal sweeping band
      c.save();
      c.translate(w * (-0.3 + 1.6 * fract(T * 0.1)), h * 0.5);
      c.rotate(-0.5);
      const bg = c.createLinearGradient(-w * 0.18, 0, w * 0.18, 0);
      const v3 = rgbOf(q.c3);
      bg.addColorStop(0, `rgba(${v3[0]},${v3[1]},${v3[2]},0)`);
      bg.addColorStop(0.5, `rgba(${v3[0]},${v3[1]},${v3[2]},0.55)`);
      bg.addColorStop(1, `rgba(${v3[0]},${v3[1]},${v3[2]},0)`);
      c.fillStyle = bg;
      c.fillRect(-w * 0.18, -h * 1.2, w * 0.36, h * 2.4);
      c.restore();
      // warm edge
      const eg = c.createLinearGradient(0, 0, w * 0.3, 0);
      const v2 = rgbOf(q.c2);
      eg.addColorStop(0, `rgba(${v2[0]},${v2[1]},${v2[2]},${0.55 * (0.4 + 0.6 * e2)})`);
      eg.addColorStop(1, `rgba(${v2[0]},${v2[1]},${v2[2]},0)`);
      c.fillStyle = eg;
      c.fillRect(0, 0, w * 0.3, h);
    });
  },
});

def({
  id: 'filmDust',
  name: 'Film Dust and Scratches',
  category: 'Overlays',
  transparent: true,
  params: [
    { key: 'color', label: 'Light specks', type: 'color', default: '#ffffff' },
    { key: 'dark', label: 'Dark specks', type: 'color', default: '#0c0c0c' },
    { key: 'amount', label: 'Amount', type: 'number', default: 1, min: 0.1, max: 4, step: 0.1 },
  ],
  draw(ctx, t, w, h, q) {
    ctx.clearRect(0, 0, w, h);
    const u = h / 720;
    const f = Math.floor(t * 24 + 1e-6);
    const n = Math.round(24 * q.amount);
    for (let i = 0; i < n; i++) {
      const x = hash(f, i, 1) * w, y = hash(f, i, 2) * h;
      const r = (0.8 + 3.2 * Math.pow(hash(f, i, 3), 3)) * u;
      const lightOne = hash(f, i, 4) < 0.65;
      ctx.fillStyle = rgba(lightOne ? q.color : q.dark, (lightOne ? 0.35 : 0.55) + 0.5 * hash(f, i, 5));
      ctx.beginPath();
      const k = 4 + Math.floor(hash(f, i, 6) * 3);
      for (let j = 0; j < k; j++) {
        const a = (j / k) * TAU + hash(f, i, 7) * 3;
        const rr = r * (0.6 + 0.8 * hash(f, i, 8 + j));
        if (j === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.fill();
    }
    // hairs
    ctx.lineCap = 'round';
    const hairs = hash(f, 99, 1) < 0.35 * q.amount ? 1 + Math.floor(hash(f, 99, 2) * 2) : 0;
    for (let i = 0; i < hairs; i++) {
      const x = hash(f, 100 + i, 1) * w, y = hash(f, 100 + i, 2) * h, L = (20 + 50 * hash(f, 100 + i, 3)) * u;
      const a = hash(f, 100 + i, 4) * TAU;
      ctx.strokeStyle = rgba(hash(f, 100 + i, 5) < 0.5 ? q.color : q.dark, 0.55);
      ctx.lineWidth = (0.8 + 0.5 * hash(f, 100 + i, 6)) * u;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + Math.cos(a + 1.5) * L * 0.3, y + Math.sin(a) * L * 0.5 + Math.sin(a + 1.5) * L * 0.3, x + Math.cos(a) * L, y + Math.sin(a) * L);
      ctx.stroke();
    }
    // vertical scratch lasting a few frames
    const sg = Math.floor(f / 3);
    if (hash(sg, 200, 1) < 0.3 * q.amount) {
      const x = hash(sg, 200, 2) * w + (hash(f, 201, 1) - 0.5) * 2 * u;
      const y0 = hash(sg, 200, 3) * h * 0.3, y1 = h * (0.6 + 0.4 * hash(sg, 200, 4));
      ctx.strokeStyle = rgba(q.color, 0.2 + 0.2 * hash(sg, 200, 5));
      ctx.lineWidth = (0.8 + hash(sg, 200, 6)) * u;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x + (hash(sg, 200, 7) - 0.5) * 6 * u, y1);
      ctx.stroke();
    }
    // soft out-of-focus dust blobs
    if (hash(f, 300, 1) < 0.25 * q.amount) {
      const x = hash(f, 300, 2) * w, y = hash(f, 300, 3) * h, r = (8 + 18 * hash(f, 300, 4)) * u;
      ctx.fillStyle = rgba(q.color, 0.08);
      circle(ctx, x, y, r);
      ctx.fill();
      ctx.fillStyle = rgba(q.color, 0.05);
      circle(ctx, x, y, r * 1.5);
      ctx.fill();
    }
  },
});

def({
  id: 'snowfall',
  name: 'Snowfall',
  category: 'Overlays',
  transparent: true,
  params: [
    { key: 'color', label: 'Snow colour', type: 'color', default: '#ffffff' },
    { key: 'count', label: 'Flakes', type: 'number', default: 200, min: 20, max: 800, step: 10 },
    { key: 'wind', label: 'Wind', type: 'number', default: 0.6, min: -3, max: 3, step: 0.1 },
  ],
  draw(ctx, t, w, h, q) {
    ctx.clearRect(0, 0, w, h);
    const u = h / 720;
    const n = Math.round(q.count);
    const buckets = [new Path2D(), new Path2D(), new Path2D()];
    const big = [];
    for (let i = 0; i < n; i++) {
      const z = hash(i, 0);
      const r = (1.5 + 4.2 * Math.pow(z, 1.8)) * u;
      const sp = (28 + 95 * z) * u;
      const H = h + 60 * u;
      const y = mod(hash(i, 1) * H + t * sp, H) - 30 * u;
      const W = w + 80 * u;
      const x = mod(hash(i, 2) * W + Math.sin(t * (0.5 + 0.9 * hash(i, 3)) + i) * (10 + 26 * z) * u + q.wind * t * (14 + 42 * z) * u, W) - 40 * u;
      if (z > 0.9) big.push([x, y, r * 2.2, z]);
      else {
        const b = buckets[z < 0.4 ? 0 : z < 0.7 ? 1 : 2];
        b.moveTo(x + r, y);
        b.arc(x, y, r, 0, TAU);
      }
    }
    const v = rgbOf(q.color);
    ctx.fillStyle = `rgba(${v[0]},${v[1]},${v[2]},0.45)`;
    ctx.fill(buckets[0]);
    ctx.fillStyle = `rgba(${v[0]},${v[1]},${v[2]},0.7)`;
    ctx.fill(buckets[1]);
    ctx.fillStyle = `rgba(${v[0]},${v[1]},${v[2]},0.92)`;
    ctx.fill(buckets[2]);
    for (const b of big) {
      const g = ctx.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]);
      g.addColorStop(0, `rgba(${v[0]},${v[1]},${v[2]},0.85)`);
      g.addColorStop(1, `rgba(${v[0]},${v[1]},${v[2]},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(b[0] - b[2], b[1] - b[2], b[2] * 2, b[2] * 2);
    }
  },
});

export const SCENE_LIST = Object.values(SCENES);
