// Procedural product models for the Penguin Store demo.
// Fully procedural: three.js primitives + canvas textures only. Y up, product front faces +z.
//
//   buildModel(kind, { color, accent?, label? }) -> THREE.Group
//
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const MODEL_KINDS = [
  'tent', 'backpack', 'bottle', 'lantern', 'stove', 'sleepingbag', 'headlamp', 'poles', 'compass', 'mug',
  'bag', 'dripper', 'kettle', 'grinder', 'scale', 'box', 'tin',
  'keys', 'desktop', 'drums', 'pedal', 'module', 'headphones', 'speaker', 'cables', 'mixer',
];

// ---------------------------------------------------------------------------------------------
// colour helpers
// ---------------------------------------------------------------------------------------------
const SRGB = THREE.SRGBColorSpace;
const TAU = Math.PI * 2;
const PI = Math.PI;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const C = (c) => new THREE.Color(c);
const hslOf = (c) => { const o = {}; C(c).getHSL(o, SRGB); return o; };
function tint(c, dl = 0, ds = 0, dh = 0) {
  const o = hslOf(c);
  return new THREE.Color().setHSL((((o.h + dh) % 1) + 1) % 1, clamp01(o.s + ds), clamp01(o.l + dl), SRGB);
}
const mix = (a, b, t) => C(a).lerp(C(b), t);
const css = (c) => '#' + C(c).getHexString(SRGB);
function deriveAccent(color) {
  const o = hslOf(color);
  if (o.s < 0.14) return new THREE.Color().setHSL(0.07, 0.85, o.l > 0.5 ? 0.45 : 0.55, SRGB);
  return new THREE.Color().setHSL((o.h + 0.1) % 1, Math.max(o.s, 0.6), o.l > 0.55 ? 0.3 : 0.68, SRGB);
}

// ---------------------------------------------------------------------------------------------
// material helpers
// ---------------------------------------------------------------------------------------------
const std = (color, rough = 0.6, metal = 0, extra) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const phys = (color, rough, metal, extra) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: metal, ...extra });

/** a bag of commonly used fixed materials (fresh set for each model) */
function fixed() {
  return {
    steel: std('#c3c8cf', 0.32, 1),
    brushed: std('#aeb4bb', 0.45, 1),
    chrome: std('#f0f2f5', 0.12, 1),
    darkMetal: std('#3a3e44', 0.4, 0.9),
    brass: std('#c9a24a', 0.32, 1),
    rubber: std('#17181a', 0.85),
    softRubber: std('#26282b', 0.7),
    plastic: std('#1d1f22', 0.45),
    black: std('#0e0f11', 0.5),
    white: std('#eeeeea', 0.5),
    cream: std('#efe6d2', 0.7),
    glass: std('#dbe9ee', 0.05, 0, { transparent: true, opacity: 0.32, depthWrite: false }),
    wood: std('#8a5a33', 0.65),
    webbing: std('#222428', 0.9),
  };
}

function emissive(color, intensity = 1.6) {
  return new THREE.MeshStandardMaterial({ color: '#000', emissive: C(color), emissiveIntensity: intensity, roughness: 0.4 });
}

// ---------------------------------------------------------------------------------------------
// geometry helpers
// ---------------------------------------------------------------------------------------------
const box = (w, h, d, r = 0, seg) => {
  const m = Math.max(w, h, d);
  const auto = m < 0.14 || Math.min(w, h, d) < 0.02 ? 0 : m < 0.5 ? 1 : 2;
  const sg = Math.min(seg || 9, auto);
  if (r <= 0 || sg === 0) return new THREE.BoxGeometry(w, h, d);
  return new RoundedBoxGeometry(w, h, d, sg, Math.max(0.0005, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)));
};
const cyl = (rt, rb, h, seg = 24, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
const sph = (r, ws = 24, hs = 16) => new THREE.SphereGeometry(r, ws, hs);
const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg);
const torus = (R, r, tubular = 32, radial = 10, arc = TAU) => new THREE.TorusGeometry(R, r, radial, tubular, arc);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function arcPts(cx, cy, r, a0, a1, n = 6) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

function tube(pts, r, seg = 32, rad = 8, closed = false) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(p[0], p[1], p[2]))), closed, 'centripetal');
  return new THREE.TubeGeometry(curve, seg, r, rad, closed);
}

function rrShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** rounded-rectangle slab in the xy plane, thickness d along z (total, including bevel) */
function slab(w, h, d, r = 0.05, bevel = 0.015, curve = 4) {
  bevel = Math.min(bevel, d / 2 - 1e-4);
  const g = new THREE.ExtrudeGeometry(rrShape(w - 2 * bevel, h - 2 * bevel, Math.max(0.001, r - bevel)), {
    depth: d - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: curve,
  });
  g.translate(0, 0, -(d - 2 * bevel) / 2);
  return g;
}

/** side-profile wedge. width along x, depth along z (front = +z), height at front/back. */
function wedge(width, depth, hFront, hBack, r = 0.04, bevel = 0.012) {
  const s = new THREE.Shape();
  const kk = Math.sqrt(1 + ((hBack - hFront) / depth) ** 2);
  s.moveTo(bevel, bevel);
  s.lineTo(depth - bevel, bevel);
  s.lineTo(depth - bevel, hFront - bevel * kk + (bevel * (hBack - hFront)) / depth);
  s.lineTo(bevel, hBack - bevel * kk - (bevel * (hBack - hFront)) / depth);
  s.lineTo(bevel, bevel);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4,
  });
  g.translate(0, 0, bevel);
  g.rotateY(-PI / 2); // shape x -> world z, extrude z -> world -x
  g.translate(width / 2 - bevel, 0, -depth / 2);
  return g;
}

/** rectangular-section ribbon swept along a path. wdir = hint for the width direction. */
function ribbon(pts, w, t, opt = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(p[0], p[1], p[2]))), !!opt.closed, 'centripetal');
  const n = opt.segs || Math.max(8, pts.length * 8);
  const hint = opt.wdir || V(0, 1, 0);
  const frames = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p = curve.getPointAt(u);
    const T = curve.getTangentAt(u);
    const h = typeof hint === 'function' ? hint(u, p, T) : hint;
    const S = h.clone().addScaledVector(T, -h.dot(T)).normalize();
    const N = new THREE.Vector3().crossVectors(T, S).normalize();
    const wu = typeof w === 'function' ? w(u) : w;
    frames.push({ p, S, N, T, wh: wu / 2 });
  }
  const th = t / 2;
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const pos = [], nor = [], uvs = [], idx = [];
  const pushV = (v, nrm, u, vv) => { pos.push(v.x, v.y, v.z); nor.push(nrm.x, nrm.y, nrm.z); uvs.push(u, vv); return pos.length / 3 - 1; };
  const cp = (f, c) => f.p.clone().addScaledVector(f.S, c[0] * f.wh).addScaledVector(f.N, c[1] * th);
  for (let k = 0; k < 4; k++) {
    const c0 = corners[k], c1 = corners[(k + 1) % 4];
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const f = frames[i];
      const nrm = k === 0 ? f.N.clone() : k === 1 ? f.S.clone().negate() : k === 2 ? f.N.clone().negate() : f.S.clone();
      pushV(cp(f, c0), nrm, i / n, 0);
      pushV(cp(f, c1), nrm, i / n, 1);
    }
    for (let i = 0; i < n; i++) {
      const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
  }
  if (!opt.closed) {
    for (const [fi, sgn] of [[0, -1], [n, 1]]) {
      const f = frames[fi];
      const nrm = f.T.clone().multiplyScalar(sgn);
      const b = pos.length / 3;
      corners.forEach((c, i) => pushV(cp(f, c), nrm, i % 2, i < 2 ? 1 : 0));
      if (sgn > 0) idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      else idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return g;
}

function put(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function sub(parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.set(rx, ry, rz);
  parent.add(g);
  return g;
}

// ---------------------------------------------------------------------------------------------
// canvas texture helpers
// ---------------------------------------------------------------------------------------------
function canvasTex(w, h, draw, opt = {}) {
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(w));
  c.height = Math.max(2, Math.round(h));
  const ctx = c.getContext('2d');
  draw(ctx, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opt.linear ? THREE.NoColorSpace : SRGB;
  t.anisotropy = 8;
  if (opt.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}

/** draw text shrunk to fit maxW */
function fitText(ctx, text, x, y, maxW, size, weight = '700', family = 'Helvetica, Arial, sans-serif', align = 'center') {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  const w = ctx.measureText(text).width;
  if (w > maxW) { s = (size * maxW) / w; ctx.font = `${weight} ${s}px ${family}`; }
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  return s;
}

/** A flat printed decal lying on a panel (panel space: normal +y, x right, z toward the user).
 *  fn(ctx, T) with T.X(x), T.Z(z) mapping panel units to pixels and T.s pixels per unit. */
function decal(w, d, fn, opt = {}) {
  const ppu = Math.min(opt.ppu || 320, 2048 / Math.max(w, d));
  const W = Math.round(w * ppu), H = Math.round(d * ppu);
  const tex = canvasTex(W, H, (c) => {
    const T = { s: ppu, w: W, h: H, X: (x) => (x + w / 2) * ppu, Z: (z) => (z + d / 2) * ppu };
    fn(c, T);
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshStandardMaterial({
      map: tex, transparent: true, roughness: opt.rough ?? 0.6, metalness: 0, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    })
  );
  m.rotation.x = -PI / 2;
  m.position.y = opt.y ?? 0.0015;
  m.receiveShadow = true;
  return m;
}

/** tick marks on a ring in a decal. angles in radians from "up" (-z), clockwise. */
function ticks(c, T, x, z, r0, r1, n, a0 = -2.35, a1 = 2.35, lw = 1.4) {
  c.lineWidth = lw;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / (n - 1);
    const sx = Math.sin(a), sz = -Math.cos(a);
    c.moveTo(T.X(x) + sx * r0 * T.s, T.Z(z) + sz * r0 * T.s);
    c.lineTo(T.X(x) + sx * r1 * T.s, T.Z(z) + sz * r1 * T.s);
  }
  c.stroke();
}

function woodTexture(base = '#8a5a33', dark = '#6a4020') {
  return canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      c.strokeStyle = i % 3 ? dark : '#a8774a';
      c.globalAlpha = 0.12 + Math.random() * 0.2;
      c.lineWidth = 0.6 + Math.random() * 2;
      const y = Math.random() * h;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(w * 0.3, y + (Math.random() - 0.5) * 8, w * 0.6, y + (Math.random() - 0.5) * 8, w, y + (Math.random() - 0.5) * 6);
      c.stroke();
    }
    c.globalAlpha = 1;
  });
}

// ---------------------------------------------------------------------------------------------
// shared parts: knobs, jacks, leds, buttons, sliders, screens (panel space: +y is the panel normal)
// ---------------------------------------------------------------------------------------------
function geoCache(o, key, fn) {
  if (!o._g.has(key)) o._g.set(key, fn());
  return o._g.get(key);
}

/** round knob with indicator line. style: 'round' | 'skirt' | 'pointer' | 'cap' */
function knob(o, parent, x, z, opt = {}) {
  const r = opt.r ?? 0.07, h = opt.h ?? 0.08, style = opt.style || 'round';
  const body = opt.mat, cap = opt.cap || opt.mat, line = opt.line;
  const y0 = opt.y ?? 0;
  const key = `knob:${style}:${r}:${h}`;
  const gp = sub(parent, x, y0, z, 0, opt.angle ?? (Math.random() * 4.2 - 2.1) * 0.9, 0);
  if (style === 'skirt') {
    put(gp, geoCache(o, key + 'a', () => cyl(r, r * 1.08, h * 0.35, 16)), body, 0, h * 0.175, 0);
    put(gp, geoCache(o, key + 'b', () => cyl(r * 0.72, r * 0.82, h * 0.65, 16)), cap, 0, h * 0.35 + h * 0.325, 0);
  } else if (style === 'pointer') {
    put(gp, geoCache(o, key + 'a', () => cyl(r * 0.78, r, h, 18)), body, 0, h / 2, 0);
    put(gp, geoCache(o, key + 'b', () => box(r * 0.5, h * 0.6, r * 1.3, r * 0.1, 2)), body, 0, h * 0.8, -r * 0.35);
  } else if (style === 'cap') {
    put(gp, geoCache(o, key + 'a', () => cyl(r, r * 1.04, h, 14)), body, 0, h / 2, 0);
    put(gp, geoCache(o, key + 'b', () => cyl(r * 0.78, r * 0.78, h * 0.08, 14)), cap, 0, h + h * 0.02, 0);
  } else {
    put(gp, geoCache(o, key + 'a', () => cyl(r * 0.86, r, h, 14)), body, 0, h / 2, 0);
    put(gp, geoCache(o, key + 'b', () => cyl(r * 0.8, r * 0.86, h * 0.06, 14)), cap, 0, h + h * 0.01, 0);
  }
  if (line && style !== 'pointer') {
    put(gp, geoCache(o, key + 'l', () => box(r * 0.14, h * 0.06, r * 0.78)), line, 0, h * 1.045, -r * 0.4);
  }
  return gp;
}

function led(o, parent, x, z, color, opt = {}) {
  const r = opt.r ?? 0.018;
  const m = emissive(color, opt.i ?? 2.2);
  return put(parent, geoCache(o, `led:${r}`, () => sph(r, 10, 6)), m, x, opt.y ?? 0.004, z);
}

function hexJack(o, parent, x, z, mats, r = 0.04) {
  put(parent, geoCache(o, `jackn:${r}`, () => cyl(r, r, r * 0.45, 6)), mats.steel, x, r * 0.22, z);
  put(parent, geoCache(o, `jackh:${r}`, () => cyl(r * 0.58, r * 0.58, r * 0.2, 14)), mats.black, x, r * 0.5, z);
}

function pushButton(o, parent, x, z, w, d, mat, h = 0.035, r = 0.012) {
  return put(parent, geoCache(o, `btn:${w}:${d}:${h}`, () => box(w, h, d, r, 2)), mat, x, h / 2 - 0.002, z);
}

function fader(o, parent, x, z, len, mats, opt = {}) {
  const sw = opt.w ?? 0.022, capW = opt.capW ?? 0.07, capD = opt.capD ?? 0.05;
  put(parent, geoCache(o, `slot:${sw}:${len}`, () => box(sw, 0.006, len, 0.003, 2)), mats.black, x, 0.002, z);
  const pos = opt.pos ?? 0.5;
  const cz = z + len * (0.5 - pos);
  put(parent, geoCache(o, `cap:${capW}:${capD}`, () => box(capW, 0.045, capD, 0.01, 2)), opt.cap || mats.plastic, x, 0.022, cz);
  put(parent, geoCache(o, `capl:${capW}`, () => box(capW * 0.9, 0.006, 0.006)), opt.line || mats.white, x, 0.046, cz);
}

function screen(o, parent, x, z, w, d, drawFn, opt = {}) {
  const g = sub(parent, x, 0, z);
  put(g, geoCache(o, `scr:${w}:${d}`, () => box(w + 0.03, 0.014, d + 0.03, 0.006, 2)), o.F.black, 0, 0.005, 0);
  const tex = canvasTex(Math.round(w * 400), Math.round(d * 400), drawFn);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: C('#ffffff'), emissiveIntensity: opt.i ?? 1.1, roughness: 0.25, color: '#000' })
  );
  m.rotation.x = -PI / 2;
  m.position.y = 0.0125;
  g.add(m);
  return g;
}

// ---------------------------------------------------------------------------------------------
// registry
// ---------------------------------------------------------------------------------------------
const BUILDERS = {};

export function buildModel(kind, opts = {}) {
  const fn = BUILDERS[kind];
  if (!fn) throw new Error(`Unknown model kind: ${kind}`);
  const color = C(opts.color || '#c0502e');
  const accent = opts.accent ? C(opts.accent) : deriveAccent(color);
  const o = {
    kind, color, accent,
    label: typeof opts.label === 'string' && opts.label.trim() ? opts.label.trim() : null,
    hasLabel: !!(typeof opts.label === 'string' && opts.label.trim()),
    dark: tint(color, -0.28),
    light: tint(color, 0.22),
    _g: new Map(),
    F: fixed(),
  };
  const g = new THREE.Group();
  g.name = kind;
  fn(g, o);
  g.traverse((m) => {
    if (m.isMesh) {
      const mm = m.material;
      const ghost = mm && !Array.isArray(mm) && mm.transparent && !(mm.userData && mm.userData.castShadow);
      m.castShadow = m.castShadow !== false && !ghost;
      m.receiveShadow = true;
    }
  });
  return g;
}

/** parametric surface; normal = dP/du x dP/dv unless flip */
function surface(nu, nv, fn, flip = false) {
  const pos = [], uv = [], idx = [];
  const t = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      fn(i / nu, j / nv, t);
      pos.push(t.x, t.y, t.z);
      uv.push(i / nu, j / nv);
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** fine ripstop / weave bump texture */
function ripstopTex(repeat = 40) {
  const t = canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#a0a0a0'; c.lineWidth = 2;
    for (let i = 0; i < w; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
    c.strokeStyle = '#606060'; c.lineWidth = 3;
    for (let i = 0; i < w; i += 64) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
  }, { linear: true, repeat: true });
  t.repeat.set(repeat, repeat);
  return t;
}

function sideBuckle(o, parent, x, y, z, w = 0.1, rot = 0, mat) {
  const gp = sub(parent, x, y, z, 0, 0, rot);
  const m = mat || o.F.plastic;
  put(gp, geoCache(o, `bk1:${w}`, () => box(w, w * 0.7, w * 0.25, w * 0.08, 2)), m, 0, w * 0.4, 0);
  put(gp, geoCache(o, `bk2:${w}`, () => box(w * 0.8, w * 0.5, w * 0.2, w * 0.06, 2)), m, 0, -w * 0.3, 0);
  put(gp, geoCache(o, `bk3:${w}`, () => box(w * 0.4, w * 0.2, w * 0.3)), o.F.black, 0, w * 0.4, w * 0.02);
  return gp;
}

// =============================================================================================
// TENT
// =============================================================================================
BUILDERS.tent = (g, o) => {
  const F = o.F;
  const LX = 1.4, DZ = 0.98, H = 1.35;
  const fS = (s) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 4.5)), 1 / 4.5);
  const hS = (s) => H * (1 - 0.16 * s);
  const P = (s, phi, k = 1, t = new THREE.Vector3()) => {
    const f = fS(s);
    return t.set(s * LX * k, hS(s) * f * Math.pow(Math.max(0, Math.sin(phi)), 0.6) * k, DZ * f * Math.cos(phi) * k);
  };
  const bump = ripstopTex(60);
  const flyMat = std(o.color, 0.55, 0, { bumpMap: bump, bumpScale: 0.6 });
  const dark = std(tint(o.color, -0.3, 0, 0), 0.6, 0, { bumpMap: bump, bumpScale: 0.6 });
  const doorMat = std(tint(o.color, -0.16, -0.02), 0.5, 0, { bumpMap: bump, bumpScale: 0.6 });

  // groundsheet peek
  put(g, new THREE.CylinderGeometry(1, 1, 0.012, 48).scale(LX * 1.04, 1, DZ * 1.05), std(tint(o.color, -0.35, -0.1), 0.8), 0, 0.006, 0);

  // main fly
  const flyGeo = surface(44, 22, (u, v, t) => P(u * 2 - 1, v * PI, 1, t));
  put(g, flyGeo, flyMat);
  // skirt bands
  for (const [a, b] of [[0, 0.17], [PI - 0.17, PI]]) {
    put(g, surface(44, 2, (u, v, t) => P(u * 2 - 1, a + (b - a) * v, 1.004, t), a !== 0), dark);
  }
  // door
  const doorW = 0.46;
  const dl = (u) => Math.pow(1 - Math.pow(Math.abs(2 * u - 1), 3), 0.5);
  const doorPt = (u, v, t) => P((u * 2 - 1) * doorW, 0.03 + v * 1.0 * dl(u), 1.006, t);
  put(g, surface(24, 10, doorPt), doorMat);
  const zip = [];
  for (let i = 0; i <= 28; i++) zip.push(doorPt(i / 28, 1, new THREE.Vector3()));
  put(g, tube(zip.map((p) => p.clone().multiplyScalar(1.001)), 0.011, 40, 5), F.black);
  // diagonal door seam + zipper pulls
  const pullPos = zip[8];
  put(g, box(0.02, 0.07, 0.012, 0.004, 1), std(o.accent, 0.5), pullPos.x, pullPos.y - 0.03, pullPos.z + 0.012);
  const pull2 = zip[20];
  put(g, box(0.02, 0.07, 0.012, 0.004, 1), std(o.accent, 0.5), pull2.x, pull2.y - 0.03, pull2.z + 0.012);
  // door awning (visor)
  {
    const awMat = std(tint(o.color, 0.04), 0.55, 0, { side: THREE.DoubleSide, bumpMap: bump, bumpScale: 0.5 });
    const B = new THREE.Vector3();
    const aw = surface(20, 6, (u, v, t) => {
      doorPt(u, 1, B);
      const k = Math.pow(dl(u), 0.6);
      t.set(B.x, B.y - v * 0.2 * k, B.z + v * 0.55 * k);
    });
    put(g, aw, awMat);
    const rim = [];
    for (let i = 0; i <= 20; i++) { const t = new THREE.Vector3(); doorPt(i / 20, 1, B); const k = Math.pow(dl(i / 20), 0.6); rim.push(V(B.x, B.y - 0.2 * k, B.z + 0.55 * k)); }
    put(g, tube(rim, 0.012, 30, 5), std(o.accent, 0.5));
    for (const sx of [0.18, 0.82]) {
      const a = V(0, 0, 0); doorPt(sx, 1, a); const k = Math.pow(dl(sx), 0.6);
      const top = V(a.x, a.y - 0.2 * k, a.z + 0.55 * k);
      put(g, tube([top, V(top.x, top.y * 0.5, top.z + 0.02), V(top.x, 0.0, top.z + 0.03)], 0.011, 8, 5), F.steel);
    }
  }
  // poles (X crossing over the dome) + exposed ends
  const poleMat = std(tint(o.color, -0.38, -0.1), 0.5, 0.2);
  for (const sg of [1, -1]) {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      pts.push(P(sg * (-0.78 + 1.56 * t), 0.02 + t * (PI - 0.04), 1.012));
    }
    put(g, tube(pts, 0.026, 30, 6), poleMat);
    for (const e of [pts[0], pts[24]]) {
      put(g, cyl(0.032, 0.026, 0.1, 10), F.darkMetal, e.x, 0.04, e.z);
    }
  }
  // guy lines & pegs
  const guyMat = std(o.accent, 0.5);
  const anchors = [[-0.93, PI / 2], [0.93, PI / 2], [-0.35, PI - 0.5], [0.35, PI - 0.5]];
  const pegs = [];
  for (const [s, phi] of anchors) {
    const a = P(s, phi, 1.012);
    const dir = V(a.x, 0, a.z * 1.1).normalize();
    const pegPos = V(a.x + dir.x * 0.62, 0, a.z + dir.z * 0.62);
    if (Math.abs(s) > 0.9) pegPos.set(a.x + Math.sign(a.x) * 0.62, 0, a.z * 0.2);
    pegs.push([a, pegPos]);
  }
  for (const [a, p] of pegs) {
    const mid = a.clone().lerp(p, 0.5); mid.y = Math.max(0.05, mid.y * 0.45 + 0.02);
    put(g, tube([a, mid, V(p.x, 0.045, p.z)], 0.007, 14, 4), guyMat);
    put(g, box(0.07, 0.025, 0.03, 0.008, 1), guyMat, mid.x, mid.y + 0.0, mid.z);
    put(g, box(0.05, 0.03, 0.02, 0.006, 1), guyMat, a.x, a.y, a.z);
    const peg = sub(g, p.x, 0.0, p.z, 0, Math.atan2(a.x - p.x, a.z - p.z) , 0);
    peg.rotation.x = -0.55;
    put(peg, cyl(0.016, 0.01, 0.14, 8), F.steel, 0, 0.0, 0);
    put(peg, torus(0.028, 0.007, 10, 4, PI * 1.2), F.steel, 0, 0.07, 0.0, 0, 0, 0);
    peg.position.y = 0.065;
  }
};

// =============================================================================================
// BACKPACK
// =============================================================================================
BUILDERS.backpack = (g, o) => {
  const F = o.F;
  const bump = ripstopTex(14);
  const fab = std(o.color, 0.8, 0, { bumpMap: bump, bumpScale: 0.5 });
  const fabD = std(tint(o.color, -0.2, -0.05), 0.85, 0, { bumpMap: bump, bumpScale: 0.5 });
  const trim = std(o.accent, 0.6);
  const foam = std('#1d1f22', 0.95);
  const W = 1.0, BH = 1.35, D = 0.56, y0 = 0.34;
  const yb = y0 + BH / 2;
  // body + coloured base
  put(g, slab(W, BH, D, 0.22, 0.15), fab, 0, yb, 0);
  put(g, slab(W * 1.005, 0.36, D * 1.012, 0.2, 0.15), fabD, 0, y0 + 0.18, 0);
  // lid
  const lid = sub(g, 0, y0 + BH + 0.03, 0.01, 0.1, 0, 0);
  put(lid, slab(W * 0.96, 0.42, D * 1.16, 0.18, 0.16), fab, 0, 0.0, 0.0);
  put(lid, tube([V(-0.3, 0.2, -0.05), V(-0.1, 0.225, 0.0), V(0.1, 0.225, 0.0), V(0.3, 0.2, -0.05)], 0.008, 12, 5), F.black);
  put(lid, box(0.03, 0.02, 0.06, 0.008, 1), trim, 0.32, 0.2, -0.04);
  // top handle
  put(g, ribbon([V(-0.12, y0 + BH + 0.2, -0.22), V(-0.12, y0 + BH + 0.33, -0.19), V(0.12, y0 + BH + 0.33, -0.19), V(0.12, y0 + BH + 0.2, -0.22)], 0.05, 0.03, { wdir: V(0, 0, 1), segs: 16 }), F.webbing);
  // front pocket
  const fz = D / 2 + 0.07;
  put(g, slab(0.84, 0.74, 0.2, 0.16, 0.09), fabD, 0, y0 + 0.5, fz - 0.02);
  put(g, tube([V(-0.34, y0 + 0.72, fz + 0.085), V(-0.2, y0 + 0.78, fz + 0.09), V(0.2, y0 + 0.78, fz + 0.09), V(0.34, y0 + 0.72, fz + 0.085)], 0.012, 20, 5), F.black);
  put(g, tube([V(0.34, y0 + 0.72, fz + 0.085), V(0.34, y0 + 0.62, fz + 0.1), V(0.3, y0 + 0.55, fz + 0.11)], 0.007, 8, 4), trim);
  put(g, box(0.035, 0.06, 0.012, 0.005, 1), trim, 0.3, y0 + 0.52, fz + 0.11);
  // logo patch
  const patchTex = canvasTex(256, 128, (c, w, h) => {
    c.fillStyle = css(o.accent); c.fillRect(0, 0, w, h);
    c.fillStyle = hslOf(o.accent).l > 0.55 ? '#1a1a1a' : '#ffffff';
    c.beginPath(); c.moveTo(18, 100); c.lineTo(60, 28); c.lineTo(88, 70); c.lineTo(104, 50); c.lineTo(140, 100); c.closePath(); c.fill();
    fitText(c, (o.label || 'TRAILHEAD').toUpperCase(), 190, 64, 100, 34, '800');
  });
  put(g, new THREE.PlaneGeometry(0.36, 0.18), std('#ffffff', 0.7, 0, { map: patchTex }), 0, y0 + 0.31, fz + 0.101);
  // lid straps with buckles
  for (const sx of [-0.27, 0.27]) {
    put(g, ribbon([V(sx, y0 + BH + 0.14, 0.0), V(sx, y0 + BH + 0.2, 0.2), V(sx, y0 + BH + 0.08, 0.38), V(sx, y0 + BH - 0.2, 0.37), V(sx, y0 + 0.98, fz + 0.02)], 0.07, 0.018, { wdir: V(1, 0, 0), segs: 24 }), F.webbing);
    sideBuckle(o, g, sx, y0 + BH - 0.19, 0.405, 0.1, 0, F.plastic);
    put(g, box(0.08, 0.02, 0.015, 0.005, 1), trim, sx, y0 + BH - 0.3, 0.38);
  }
  // side pockets
  for (const sx of [-1, 1]) {
    const pk = put(g, lathe([[0, 0], [0.13, 0], [0.145, 0.03], [0.16, 0.45], [0.17, 0.5]], 20), fabD, sx * 0.56, y0 + 0.08, 0.04);
    pk.material = fabD.clone(); pk.material.side = THREE.DoubleSide;
    put(g, torus(0.168, 0.012, 20, 6), std(o.accent, 0.8), sx * 0.56, y0 + 0.58, 0.04, PI / 2, 0, 0);
  }
  // bottle in right pocket
  put(g, lathe([[0, 0], [0.1, 0], [0.11, 0.03], [0.11, 0.45], [0.075, 0.52], [0.075, 0.6]], 18), std(mix(o.color, '#ccd2d8', 0.7), 0.35, 0.8), 0.56, y0 + 0.2, 0.04);
  put(g, cyl(0.082, 0.082, 0.09, 14), F.plastic, 0.56, y0 + 0.855, 0.04);
  // compression straps on the left
  for (const yy of [y0 + 0.78, y0 + 1.1]) {
    put(g, ribbon([V(-0.42, yy, 0.3), V(-0.52, yy, 0.18), V(-0.545, yy, -0.0), V(-0.52, yy, -0.2), V(-0.4, yy, -0.28)], 0.055, 0.018, { segs: 18 }), F.webbing);
    sideBuckle(o, g, -0.505, yy, 0.2, 0.08, PI / 2, F.plastic).rotation.y = -0.5;
  }
  // back panel & straps
  put(g, slab(0.6, 1.0, 0.12, 0.14, 0.05), foam, 0, y0 + 0.78, -D / 2 - 0.03);
  for (const sx of [-0.1, 0.1]) put(g, box(0.07, 0.8, 0.03, 0.01, 1), std('#2c2f33', 0.9), sx * 1.6, y0 + 0.78, -D / 2 - 0.1);
  for (const s of [-1, 1]) {
    put(g, ribbon([V(s * 0.22, y0 + 1.2, -0.36), V(s * 0.3, y0 + 0.9, -0.4), V(s * 0.4, y0 + 0.55, -0.37), V(s * 0.47, y0 + 0.28, -0.3), V(s * 0.46, y0 + 0.08, -0.22)], (u) => 0.2 - 0.07 * u, 0.1, { wdir: V(1, 0, 0), segs: 28 }), foam);
    put(g, ribbon([V(s * 0.22, y0 + 1.2, -0.36), V(s * 0.3, y0 + 0.9, -0.4), V(s * 0.4, y0 + 0.55, -0.37)], 0.1, 0.108, { wdir: V(1, 0, 0), segs: 12 }), fabD);
    // hip belt wings
    put(g, ribbon([V(s * 0.26, y0 + 0.4, -0.34), V(s * 0.5, y0 + 0.4, -0.3), V(s * 0.6, y0 + 0.4, -0.08), V(s * 0.57, y0 + 0.36, 0.18), V(s * 0.46, y0 + 0.34, 0.34)], 0.18, 0.07, { wdir: V(0, 1, 0), segs: 22 }), fabD);
    sideBuckle(o, g, s * 0.34, y0 + 0.32, 0.4, 0.09, 0, F.plastic);
  }
  // sleeping pad roll under the pack
  const padM = std(tint(o.accent, 0, 0), 0.7);
  const padTex = canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = css(tint(o.accent, -0.12)); c.fillRect(0, 0, w, h);
    c.strokeStyle = css(tint(o.accent, 0.12)); c.lineWidth = 5;
    c.beginPath();
    for (let a = 0; a < 6 * TAU; a += 0.15) { const r = 4 + a * 1.7; const px = w / 2 + Math.cos(a) * r, py = h / 2 + Math.sin(a) * r; if (a === 0) c.moveTo(px, py); else c.lineTo(px, py); }
    c.stroke();
  });
  const pad = new THREE.CylinderGeometry(0.17, 0.17, 1.04, 28);
  put(g, pad, [padM, std('#ffffff', 0.7, 0, { map: padTex }), std('#ffffff', 0.7, 0, { map: padTex })], 0, 0.17, 0.02, 0, 0, PI / 2);
  for (const sx of [-0.3, 0.3]) {
    const pts = [];
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; pts.push(V(sx, 0.17 + Math.sin(a) * 0.182, 0.02 + Math.cos(a) * 0.182)); }
    put(g, ribbon(pts, 0.06, 0.014, { closed: true, wdir: V(1, 0, 0), segs: 40 }), F.webbing);
    sideBuckle(o, g, sx, 0.18, 0.22, 0.07, PI / 2, F.plastic);
  }
};

// =============================================================================================
// BOTTLE (insulated flask)
// =============================================================================================
BUILDERS.bottle = (g, o) => {
  const F = o.F;
  const body = phys(o.color, 0.5, 0.15, { clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const capM = std(tint(o.color, -0.25, 0, 0), 0.5, 0.1);
  const prof = [[0, 0.04], [0.26, 0.04]]
    .concat(arcPts(0.26, 0.1, 0.06, -PI / 2, 0, 5))
    .concat([[0.32, 1.35]])
    .concat(arcPts(0.24, 1.35, 0.08, 0, PI / 2, 6))
    .concat([[0.22, 1.46], [0.205, 1.5], [0.2, 1.6], [0, 1.6]]);
  put(g, lathe(prof, 44), body);
  put(g, lathe([[0, 0], [0.31, 0], [0.332, 0.03], [0.332, 0.12], [0.322, 0.13], [0.31, 0.12], [0, 0.12]], 44), F.steel);
  put(g, cyl(0.333, 0.333, 0.05, 44), std(o.accent, 0.45, 0.1), 0, 1.22, 0);
  put(g, torus(0.3325, 0.006, 44, 5), F.steel, 0, 0.14, 0, PI / 2);
  // printed label
  const lab = (o.label || 'SUMMIT 750').toUpperCase();
  const tex = canvasTex(512, 420, (c, w, h) => {
    const light = hslOf(o.color).l < 0.62;
    c.fillStyle = light ? '#f4f1ea' : '#1b1d20';
    c.strokeStyle = c.fillStyle; c.lineWidth = 7; c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath(); c.moveTo(150, 190); c.lineTo(220, 80); c.lineTo(260, 140); c.lineTo(290, 105); c.lineTo(365, 190); c.stroke();
    c.beginPath(); c.arc(300, 70, 16, 0, TAU); c.stroke();
    fitText(c, lab, w / 2, 262, 380, 66, '800');
    c.font = '600 28px Helvetica, Arial, sans-serif'; c.textAlign = 'center';
    c.globalAlpha = 0.8;
    c.fillText('VACUUM INSULATED', w / 2, 330);
    c.fillText('24 H COLD · 12 H HOT', w / 2, 370);
  });
  put(g, new THREE.CylinderGeometry(0.3335, 0.3335, 0.72, 30, 1, true, -0.78, 1.56), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0.72, 0);
  // neck, cap
  put(g, lathe([[0, 1.58], [0.215, 1.58], [0.225, 1.62], [0.225, 1.66], [0, 1.66]], 30), F.steel);
  const capProf = [[0, 1.64], [0.25, 1.64], [0.26, 1.67], [0.26, 1.93], [0.245, 1.97], [0.2, 1.995], [0, 1.995]];
  put(g, lathe(capProf, 40), capM);
  for (const yy of [1.74, 1.8, 1.86]) put(g, torus(0.259, 0.007, 40, 5), F.softRubber, 0, yy, 0, PI / 2);
  put(g, tube([V(-0.17, 1.96, 0), V(-0.19, 2.12, 0), V(-0.09, 2.23, 0), V(0.09, 2.23, 0), V(0.19, 2.12, 0), V(0.17, 1.96, 0)], 0.033, 36, 8), F.softRubber);
  put(g, cyl(0.045, 0.045, 0.1, 10), F.softRubber, -0.17, 1.99, 0);
  put(g, cyl(0.045, 0.045, 0.1, 10), F.softRubber, 0.17, 1.99, 0);
  put(g, cyl(0.04, 0.04, 0.075, 12), std(o.accent, 0.5), 0, 1.99 + 0.035, 0.0);
};

// =============================================================================================
// LANTERN
// =============================================================================================
BUILDERS.lantern = (g, o) => {
  const F = o.F;
  const body = std(o.color, 0.5, 0.1);
  put(g, lathe([[0, 0], [0.4, 0], [0.46, 0.03], [0.47, 0.08], [0.44, 0.2], [0.38, 0.24], [0, 0.24]], 40), body);
  put(g, torus(0.44, 0.02, 40, 6), F.softRubber, 0, 0.02, 0, PI / 2);
  // dial on base
  put(g, cyl(0.1, 0.1, 0.07, 18), std(o.accent, 0.5), 0, 0.12, 0.455, PI / 2);
  put(g, box(0.018, 0.012, 0.08, 0.004, 1), F.black, 0, 0.12, 0.495, 0, 0, PI / 2);
  put(g, sph(0.018, 8, 6), emissive('#ff4a3a'), 0.17, 0.12, 0.43);
  // glass globe
  const glass = new THREE.MeshPhysicalMaterial({ color: '#fff4dc', roughness: 0.42, metalness: 0, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  put(g, lathe([[0.33, 0.23], [0.34, 0.3], [0.345, 0.7], [0.34, 1.14], [0.33, 1.2]], 40), glass);
  // inner glow
  const glow = emissive('#ffd58a', 1.3);
  put(g, cyl(0.07, 0.07, 0.7, 14), glow, 0, 0.7, 0);
  put(g, sph(0.12, 16, 12), emissive('#ffe3a8', 1.8), 0, 0.7, 0);
  put(g, cyl(0.12, 0.2, 0.06, 18), F.brushed, 0, 0.27, 0);
  put(g, cyl(0.2, 0.12, 0.05, 18), F.brushed, 0, 1.17, 0);
  // cage
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + PI / 6;
    put(g, cyl(0.014, 0.014, 1.0, 6), F.steel, Math.sin(a) * 0.39, 0.72, Math.cos(a) * 0.39);
  }
  for (const yy of [0.42, 0.78]) put(g, torus(0.39, 0.012, 40, 5), F.steel, 0, yy, 0, PI / 2);
  // top cap
  put(g, lathe([[0, 1.46], [0.12, 1.45], [0.26, 1.4], [0.38, 1.3], [0.44, 1.22], [0.46, 1.18], [0.43, 1.16], [0.36, 1.2], [0, 1.2]], 40), body);
  for (let i = 0; i < 12; i++) {
    const vg = sub(g, 0, 1.335, 0, 0, (i / 12) * TAU, 0);
    put(vg, box(0.1, 0.012, 0.03, 0.006, 1), F.black, 0.31, 0.0, 0, 0, 0, -0.7);
  }
  put(g, cyl(0.05, 0.06, 0.07, 12), F.steel, 0, 1.49, 0);
  // bail handle
  put(g, torus(0.42, 0.024, 36, 8, PI), F.steel, 0, 1.27, 0);
  put(g, cyl(0.036, 0.036, 0.2, 12), std(o.accent, 0.6), 0, 1.27 + 0.42, 0, 0, 0, PI / 2);
  for (const s of [-1, 1]) put(g, cyl(0.04, 0.04, 0.05, 10), F.darkMetal, s * 0.435, 1.26, 0, 0, 0, PI / 2);
};

// =============================================================================================
// STOVE
// =============================================================================================
BUILDERS.stove = (g, o) => {
  const F = o.F;
  const canX = -0.4;
  const can = sub(g, canX, 0, 0);
  const cMat = std(o.color, 0.45, 0.2);
  put(can, lathe([[0, 0.02], [0.27, 0.02], [0.3, 0.05], [0.3, 0.78]].concat(arcPts(0.24, 0.78, 0.06, 0, PI / 2, 4)).concat([[0.2, 0.9], [0.13, 0.92], [0.11, 0.93], [0, 0.93]]), 40), cMat);
  put(can, lathe([[0, 0], [0.26, 0], [0.285, 0.03], [0.26, 0.05], [0, 0.05]], 36), F.steel);
  const lbl = canvasTex(1024, 320, (c, w, h) => {
    c.fillStyle = css(tint(o.color, 0.05)); c.fillRect(0, 0, w, h);
    c.fillStyle = css(o.accent); c.fillRect(0, 0, w, 44); c.fillRect(0, h - 44, w, 44);
    c.fillStyle = hslOf(o.color).l > 0.6 ? '#1a1a1a' : '#fff';
    fitText(c, (o.label || 'ALPINE GAS').toUpperCase(), w / 2, 130, 340, 92, '800');
    c.font = '600 34px Helvetica, Arial, sans-serif'; c.textAlign = 'center';
    c.fillText('BUTANE / PROPANE  ·  230 g', w / 2, 210);
    c.beginPath(); c.moveTo(110, 262); c.lineTo(150, 190); c.lineTo(178, 235); c.lineTo(198, 210); c.lineTo(235, 262); c.closePath(); c.fill();
  });
  const lblM = std('#ffffff', 0.55, 0, { map: lbl });
  const cylL = put(can, new THREE.CylinderGeometry(0.3015, 0.3015, 0.58, 44, 1, true), lblM, 0, 0.4, 0, 0, PI, 0);
  // valve & burner
  put(can, cyl(0.1, 0.1, 0.07, 16), F.brass, 0, 0.965, 0);
  put(can, cyl(0.045, 0.045, 0.26, 12), F.steel, 0, 1.12, 0);
  put(can, cyl(0.075, 0.075, 0.05, 6), F.brass, 0, 1.02, 0);
  put(can, lathe([[0, 1.22], [0.08, 1.22], [0.12, 1.25], [0.19, 1.28], [0.19, 1.31], [0.17, 1.33], [0, 1.33]], 28), F.brushed);
  put(can, cyl(0.12, 0.12, 0.01, 24), F.black, 0, 1.335, 0);
  put(can, torus(0.15, 0.015, 24, 5), F.darkMetal, 0, 1.33, 0, PI / 2);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI / 4;
    const arm = sub(can, 0, 1.3, 0, 0, a, 0);
    put(arm, box(0.28, 0.018, 0.045, 0.006, 1), F.brushed, 0.17, 0.035, 0, 0, 0, 0.18);
    put(arm, box(0.045, 0.04, 0.06, 0.01, 1), F.darkMetal, 0.31, 0.08, 0);
  }
  // fold-out valve wire
  const wire = [V(0.1, 0.97, 0), V(0.36, 0.96, 0.08), V(0.5, 0.95, 0.0), V(0.36, 0.96, -0.08)];
  put(can, tube(wire, 0.014, 26, 5, true), F.steel);
  put(can, cyl(0.035, 0.035, 0.06, 10), std(o.accent, 0.5), 0.5, 0.95, 0, 0, 0, 0).rotation.set(0, 0, PI / 2);
  // pot
  const pot = sub(g, 0.5, 0, 0.0);
  const potM = std(tint(o.color, 0.0), 0.35, 0.65);
  put(pot, lathe([[0, 0.02], [0.4, 0.02], [0.43, 0.06], [0.43, 0.52], [0.45, 0.545], [0.44, 0.56], [0.4, 0.55]], 44), potM);
  put(pot, lathe([[0.395, 0.55], [0.395, 0.45], [0.36, 0.45], [0.36, 0.5]], 40), potM);
  put(pot, cyl(0.435, 0.435, 0.18, 44), std(o.accent, 0.8, 0), 0, 0.23, 0);
  put(pot, torus(0.445, 0.012, 44, 5), F.softRubber, 0, 0.14, 0, PI / 2);
  put(pot, torus(0.445, 0.012, 44, 5), F.softRubber, 0, 0.32, 0, PI / 2);
  // lid (slightly ajar)
  const lid = sub(pot, 0.0, 0.565, 0.0, 0, 0, 0);
  put(lid, lathe([[0.46, 0.0], [0.455, 0.02], [0.35, 0.04], [0.2, 0.08], [0.06, 0.11], [0.0, 0.11]], 40), F.steel);
  put(lid, sph(0.055, 12, 8), F.softRubber, 0, 0.145, 0);
  put(lid, cyl(0.012, 0.012, 0.07, 8), F.steel, 0, 0.115, 0);
  // pot handle (folded out)
  put(pot, box(0.34, 0.02, 0.1, 0.012, 2), F.darkMetal, 0.58, 0.46, 0);
  put(pot, box(0.2, 0.05, 0.11, 0.02, 3), F.softRubber, 0.76, 0.46, 0);
  put(pot, cyl(0.02, 0.02, 0.12, 8), F.steel, 0.43, 0.46, 0, PI / 2, 0, 0);
  // spoon-lip: small pour spout nub at front
  put(pot, box(0.1, 0.02, 0.04, 0.008, 1), F.steel, 0, 0.545, 0.44);
};

// =============================================================================================
// SLEEPING BAG (mummy, laid out)
// =============================================================================================
BUILDERS.sleepingbag = (g, o) => {
  const F = o.F;
  const L = 2.1;
  const bump = ripstopTex(30);
  const shell = std(o.color, 0.6, 0, { bumpMap: bump, bumpScale: 0.5 });
  const shellD = std(tint(o.color, -0.22, 0), 0.65, 0, { bumpMap: bump, bumpScale: 0.5 });
  const lining = std(tint(o.color, -0.32, -0.1), 0.85);
  const hwF = (s) => {
    // half width: foot -> hips -> shoulders -> hood
    const pts = [[0, 0.27], [0.25, 0.34], [0.5, 0.42], [0.72, 0.52], [0.88, 0.45], [1, 0.25]];
    let w = pts[pts.length - 1][1];
    for (let i = 0; i < pts.length - 1; i++) {
      if (s <= pts[i + 1][0]) { const t = (s - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); const e = t * t * (3 - 2 * t); w = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * e; break; }
    }
    const cap = Math.min(1, s / 0.07, (1 - s) / 0.06);
    return w * Math.sqrt(1 - (1 - cap) * (1 - cap));
  };
  const thF = (s) => {
    const base = 0.2 + 0.07 * Math.sin(Math.min(1, s * 1.15) * PI * 0.8);
    const baffle = 1 + 0.12 * (Math.abs(Math.sin(PI * 13 * s)) - 0.65) * (s > 0.1 && s < 0.9 ? 1 : 0.4);
    const hood = 1 + 0.45 * Math.pow(Math.max(0, (s - 0.82) / 0.18), 1.3);
    return base * baffle * hood;
  };
  const P = (s, phi, k = 1, t = new THREE.Vector3()) => {
    const hw = hwF(s);
    return t.set(Math.cos(phi) * hw * k, thF(s) * Math.pow(Math.max(0, Math.sin(phi)), 0.55) * k, -L / 2 + s * L);
  };
  put(g, surface(34, 18, (u, v, t) => P(0.17 + u * 0.83, v * PI, 1, t), true), shell);
  put(g, surface(10, 18, (u, v, t) => P(u * 0.17, v * PI, 1, t), true), shellD);
  // flat bottom
  put(g, surface(34, 2, (u, v, t) => { const s = u; const hw = hwF(s); t.set((1 - 2 * v) * hw, 0.0, -L / 2 + s * L); }, false), shellD);
  // hood opening: dark lining ellipse on the raised hood + drawcord ring
  {
    const hs = 0.8;
    const c0 = P(hs, PI / 2, 1, new THREE.Vector3());
    const ang = -PI / 2 + 0.28;
    const rx = 0.17, rz = 0.21;
    const lin = new THREE.Mesh(new THREE.CircleGeometry(1, 30), lining);
    lin.scale.set(rx, rz, 1); lin.rotation.x = ang; lin.position.set(0, c0.y - 0.008, c0.z); lin.receiveShadow = true; g.add(lin);
    const ringG = torus(1, 0.1, 10, 36);
    const rg = new THREE.Mesh(ringG, std(o.accent, 0.7));
    rg.scale.set(rx * 1.04, rz * 1.04, 0.28 * 0.2 / 0.1 * 0.5); rg.rotation.x = ang; rg.position.set(0, c0.y, c0.z); rg.castShadow = true; g.add(rg);
    put(g, tube([V(rx * 1.05, c0.y - 0.01, c0.z + 0.04), V(rx * 1.2, c0.y - 0.05, c0.z + 0.16), V(rx * 1.0, 0.07, c0.z + 0.3)], 0.007, 12, 4), std(o.accent, 0.6));
    put(g, cyl(0.02, 0.02, 0.05, 8), F.black, rx * 1.0, 0.06, c0.z + 0.32, PI / 2, 0, 0.3);
  }
  // zipper along the top
  const zp = [];
  for (let i = 0; i <= 30; i++) { const s = 0.06 + (i / 30) * 0.84; const hwv = hwF(s); zp.push(P(s, Math.acos(Math.min(0.95, 0.12 / hwv)), 1.012)); }
  put(g, tube(zp, 0.011, 60, 5), F.black);
  const zt = P(0.62, Math.acos(0.12 / hwF(0.62)), 1.01);
  put(g, box(0.035, 0.012, 0.09, 0.004, 1), std(o.accent, 0.4, 0.4), zt.x, zt.y + 0.012, zt.z);
  // draft tube
  const dt = [];
  for (let i = 0; i <= 24; i++) { const s = 0.08 + (i / 24) * 0.8; const hwv = hwF(s); dt.push(P(s, Math.acos(Math.min(0.95, 0.27 / hwv)), 1.003)); }
  put(g, tube(dt, 0.02, 48, 6), shellD);
  // tag
  const tag = canvasTex(256, 128, (c, w, h) => {
    c.fillStyle = css(o.accent); c.fillRect(0, 0, w, h);
    c.fillStyle = hslOf(o.accent).l > 0.55 ? '#1a1a1a' : '#fff';
    fitText(c, (o.label || 'NIGHT 800').toUpperCase(), w / 2, 48, 220, 46, '800');
    c.font = '600 26px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.fillText('-5 C · DOWN', w / 2, 98);
  });
  const tp = P(0.42, Math.acos(0.3 / hwF(0.42)), 1.004);
  const tg = put(g, new THREE.PlaneGeometry(0.22, 0.11), std('#fff', 0.7, 0, { map: tag }), tp.x - 0.02, tp.y + 0.002, tp.z, -PI / 2 + 0.2, 0, 0);
  tg.rotation.set(-PI / 2 + 0.12, 0, 0.12);
  // stuff sack resting on the foot
  const sack = sub(g, 0.02, 0.0, -0.66, 0, 0.25, 0);
  const sackM = std(o.accent, 0.7, 0, { bumpMap: bump, bumpScale: 0.5 });
  const sr = 0.19, sl = 0.62;
  const sy = thF(0.28) * 0.92 + sr * 0.82;
  put(sack, lathe([[0, -sl / 2], [sr * 0.7, -sl / 2], [sr, -sl / 2 + 0.05], [sr * 1.02, 0], [sr, sl / 2 - 0.06], [sr * 0.55, sl / 2], [sr * 0.3, sl / 2 + 0.03], [0, sl / 2 + 0.03]], 24), sackM, 0, sy, 0, 0, 0, PI / 2);
  put(sack, torus(sr * 0.62, 0.012, 20, 5), F.black, sl / 2 - 0.02, sy, 0, 0, PI / 2, 0);
  put(sack, tube([V(sl / 2 + 0.02, sy, 0.03), V(sl / 2 + 0.12, sy - 0.06, 0.08), V(sl / 2 + 0.1, sy - 0.14, 0.04)], 0.007, 10, 4), F.black);
  put(sack, box(0.03, 0.04, 0.03, 0.006, 1), F.black, sl / 2 + 0.1, sy - 0.15, 0.04);
  // sack stitched seam lines
  put(sack, torus(sr * 1.015, 0.006, 24, 4), shellD, -0.08, sy, 0, 0, PI / 2, 0);
};

// =============================================================================================
// HEADLAMP
// =============================================================================================
BUILDERS.headlamp = (g, o) => {
  const F = o.F;
  const bandTex = canvasTex(8, 64, (c, w, h) => {
    c.fillStyle = css(o.dark); c.fillRect(0, 0, w, h);
    c.fillStyle = css(o.accent); c.fillRect(0, h * 0.4, w, h * 0.2);
    c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(0, h * 0.14, w, 2); c.fillRect(0, h * 0.82, w, 2);
  });
  const band = std('#ffffff', 0.85, 0, { map: bandTex });
  const cz = -0.25, rx = 0.8, rz = 0.95;
  const loop = [];
  for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; loop.push(V(Math.sin(a) * rx, 0.085, cz + Math.cos(a) * rz)); }
  put(g, ribbon(loop, 0.16, 0.03, { closed: true, wdir: V(0, 1, 0), segs: 90 }), band);
  // top strap
  put(g, ribbon([V(-rx + 0.02, 0.085, cz + 0.12), V(-0.55, 0.45, cz + 0.05), V(0, 0.75, cz - 0.1), V(0.55, 0.45, cz + 0.05), V(rx - 0.02, 0.085, cz + 0.12)], 0.1, 0.026, { wdir: V(0, 0, 1), segs: 40 }), band);
  // back battery pack
  const back = sub(g, 0, 0.1, cz - rz + 0.0);
  put(back, box(0.62, 0.34, 0.3, 0.09, 2), std(o.color, 0.45), 0, 0.1, 0.02);
  put(back, box(0.2, 0.05, 0.02, 0.01, 1), F.black, 0, 0.18, 0.18);
  put(back, box(0.5, 0.03, 0.2, 0.01, 1), std(o.dark, 0.5), 0, 0.28, 0.02);
  put(back, sph(0.022, 8, 6), emissive('#ff3322', 2), 0.2, 0.25, 0.14);
  // lamp unit
  const front = sub(g, 0, 0.1, cz + rz + 0.03, -0.38, 0, 0);
  const hm = std(o.color, 0.42, 0.05);
  put(front, box(0.92, 0.5, 0.3, 0.14, 3), hm, 0, 0.28, 0);
  put(front, box(0.5, 0.22, 0.17, 0.05, 2), F.plastic, 0, 0.04, 0.0);
  put(front, box(0.4, 0.06, 0.28, 0.02, 1), F.darkMetal, 0, -0.06, -0.0);
  // lens assembly
  const lens = sub(front, 0, 0.28, 0.25, PI / 2, 0, 0);
  put(lens, lathe([[0.19, -0.105], [0.225, -0.105], [0.225, 0.0], [0.19, 0.0]], 30), std(o.dark, 0.45, 0.05, { side: THREE.DoubleSide }));
  put(lens, torus(0.205, 0.035, 32, 10), F.plastic, 0, 0.0, 0.0, PI / 2, 0, 0);
    put(lens, lathe([[0, -0.09], [0.05, -0.085], [0.1, -0.06], [0.15, -0.025], [0.19, 0.0], [0.19, 0.02]], 30), std('#f4f6f8', 0.08, 1, { side: THREE.DoubleSide }));
  put(lens, cyl(0.07, 0.07, 0.03, 20), emissive('#fff6e0', 3.2), 0, -0.06, 0);
  put(lens, torus(0.1, 0.008, 24, 4), std('#ffd27a', 0.4, 0, { emissive: C('#ffb347'), emissiveIntensity: 0.8 }), 0, -0.05, 0, PI / 2, 0, 0);
  put(lens, cyl(0.195, 0.195, 0.012, 32), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.08, transparent: true, opacity: 0.22, depthWrite: false }), 0, 0.022, 0);
  put(lens, torus(0.19, 0.008, 28, 4), F.chrome, 0, 0.02, 0, PI / 2, 0, 0);
  // side flood leds and button
  for (const sx of [-0.36, 0.36]) {
    put(front, cyl(0.045, 0.045, 0.02, 12), F.black, sx, 0.28, 0.152, PI / 2, 0, 0);
    put(front, sph(0.026, 8, 6), emissive('#ffe9c2', 1.8), sx, 0.28, 0.165);
  }
  put(front, box(0.2, 0.05, 0.1, 0.02, 1), std(o.accent, 0.55), 0, 0.54, 0.0);
  put(front, box(0.14, 0.015, 0.012, 0.004, 1), F.black, 0, 0.568, 0.04);
  // hinge nubs
  for (const sx of [-0.28, 0.28]) put(front, cyl(0.06, 0.06, 0.05, 14), F.darkMetal, sx, 0.0, 0.0, 0, 0, PI / 2);
  // strap slider
  put(g, box(0.1, 0.07, 0.04, 0.012, 1), F.plastic, -rx + 0.02, 0.1, cz + 0.12);
  put(g, box(0.1, 0.07, 0.04, 0.012, 1), F.plastic, rx - 0.02, 0.1, cz + 0.12);
  put(g, box(0.12, 0.08, 0.05, 0.014, 1), F.plastic, rx * 0.55, 0.1, cz - rz * 0.8);
};

// =============================================================================================
// TREKKING POLES
// =============================================================================================
BUILDERS.poles = (g, o) => {
  const F = o.F;
  const shaftU = std(o.color, 0.35, 0.65);
  const shaftL = std(tint(o.color, -0.12, -0.05), 0.35, 0.65);
  const cork = std('#c39a68', 0.9);
  const strapM = std(o.accent, 0.7);
  const markTex = canvasTex(32, 256, (c, w, h) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#222';
    for (let i = 0; i < 12; i++) { c.fillRect(w * 0.2, i * (h / 12) + 2, w * 0.6, 2); if (i % 5 === 0) c.fillRect(w * 0.05, i * (h / 12) + 1, w * 0.9, 4); }
  });
  const shaftMarked = std(tint(o.color, -0.12, -0.05), 0.4, 0.5, { map: markTex });
  const one = (flip) => {
    const p = new THREE.Group();
    // tip + basket
    put(p, cyl(0.0125, 0.004, 0.08, 10), F.steel, 0, 0.04, 0);
    put(p, cyl(0.02, 0.0125, 0.12, 10), F.darkMetal, 0, 0.14, 0);
    put(p, lathe([[0.02, 0.05], [0.07, 0.025], [0.115, 0.012], [0.125, 0.026]], 24), std('#202225', 0.7, 0, { side: THREE.DoubleSide }), 0, 0.1, 0);
    put(p, torus(0.118, 0.008, 24, 5), F.softRubber, 0, 0.115, 0, PI / 2);
    for (let i = 0; i < 4; i++) put(p, box(0.1, 0.01, 0.014), F.softRubber, Math.cos(i * PI / 2 + 0.4) * 0.07, 0.12, Math.sin(i * PI / 2 + 0.4) * 0.07).rotation.y = -(i * PI / 2 + 0.4);
    // sections
    put(p, cyl(0.016, 0.016, 0.52, 14), shaftMarked, 0, 0.36, 0);
    put(p, cyl(0.02, 0.02, 0.5, 16), shaftL, 0, 0.8, 0);
    put(p, cyl(0.0235, 0.0235, 0.4, 16), shaftU, 0, 1.2, 0);
    // flip locks
    for (const [yy, r] of [[0.6, 0.027], [1.04, 0.031]]) {
      put(p, cyl(r, r, 0.07, 14), F.darkMetal, 0, yy, 0);
      const lv = sub(p, 0, yy + 0.0, r, 0, 0, 0);
      put(lv, box(0.036, 0.085, 0.016, 0.006, 1), strapM, 0, 0.0, 0.006);
      put(lv, cyl(0.007, 0.007, 0.04, 8), F.steel, 0, 0.032, 0.004, 0, 0, PI / 2);
    }
    // grip
    const gripP = [[0.026, 1.38], [0.033, 1.42], [0.04, 1.5], [0.042, 1.58], [0.04, 1.65], [0.036, 1.7], [0.028, 1.72], [0, 1.725]];
    put(p, lathe([[0, 1.36]].concat(gripP), 20), cork);
    put(p, lathe([[0.028, 1.36], [0.037, 1.37], [0.0415, 1.44], [0.04, 1.5], [0.027, 1.505]], 20), F.softRubber);
    for (const yy of [1.53, 1.6]) put(p, torus(0.0415, 0.004, 20, 4), std('#8a6a43', 0.9), 0, yy, 0, PI / 2);
    put(p, cyl(0.022, 0.026, 0.05, 14), F.plastic, 0, 1.33, 0);
    // wrist strap loop
    const lp = [V(0, 1.7, -0.04), V(0, 1.55, -0.12), V(0, 1.32, -0.15), V(0, 1.12, -0.1), V(0, 1.14, -0.02), V(0, 1.3, 0.0), V(0, 1.55, -0.04)];
    put(p, ribbon(lp, 0.045, 0.01, { wdir: V(1, 0, 0), closed: true, segs: 40 }), strapM);
    put(p, box(0.05, 0.06, 0.03, 0.01, 1), F.plastic, 0, 1.36, -0.15);
    return p;
  };
  const a = one(false); a.position.set(-0.3, 0.0, 0.07); a.rotation.set(-0.03, 0, -0.13); a.scale.set(1.35, 1, 1.35); g.add(a);
  const b = one(true); b.position.set(0.3, 0.0, -0.07); b.rotation.set(0.03, PI, 0.13); b.scale.set(1.35, 1, 1.35); g.add(b);
};

// =============================================================================================
// COMPASS (baseplate)
// =============================================================================================
BUILDERS.compass = (g, o) => {
  const F = o.F;
  const W = 1.0, Lp = 1.6;
  const plateGeo = slab(W, Lp, 0.05, 0.1, 0.012);
  plateGeo.rotateX(-PI / 2);
  const plate = put(g, plateGeo, phys(tint(o.color, 0, 0), 0.18, 0, { transparent: true, opacity: 0.78, clearcoat: 0.4, userData: { castShadow: true } }), 0, 0.025, 0);
  plate.castShadow = true;
  // printed scales
  g.add(decal(W, Lp, (c, T) => {
    c.strokeStyle = 'rgba(15,15,15,0.9)'; c.fillStyle = 'rgba(15,15,15,0.9)';
    c.lineWidth = 1.2;
    for (let i = 0; i <= 56; i++) {
      const z = -0.76 + i * 0.0272;
      const len = i % 10 === 0 ? 0.075 : i % 5 === 0 ? 0.055 : 0.035;
      c.beginPath(); c.moveTo(T.X(-0.47), T.Z(z)); c.lineTo(T.X(-0.47 + len), T.Z(z)); c.stroke();
      c.beginPath(); c.moveTo(T.X(0.47), T.Z(z)); c.lineTo(T.X(0.47 - len), T.Z(z)); c.stroke();
    }
    c.font = `${T.s * 0.045}px Helvetica, Arial, sans-serif`; c.textAlign = 'left';
    for (let i = 1; i <= 5; i++) c.fillText(String(i), T.X(-0.37), T.Z(-0.76 + i * 0.272) + T.s * 0.015);
    // direction-of-travel arrow
    c.fillStyle = css(o.accent); c.strokeStyle = css(o.accent); c.lineWidth = T.s * 0.025;
    c.beginPath(); c.moveTo(T.X(0), T.Z(0.7)); c.lineTo(T.X(0), T.Z(0.46)); c.stroke();
    c.beginPath(); c.moveTo(T.X(-0.07), T.Z(0.5)); c.lineTo(T.X(0), T.Z(0.7 + 0.04)); c.lineTo(T.X(0.07), T.Z(0.5)); c.closePath(); c.fill();
    c.fillStyle = 'rgba(15,15,15,0.85)';
    fitText(c, (o.label || 'NAV BASE').toUpperCase(), T.X(-0.26), T.Z(0.52), T.s * 0.34, T.s * 0.05, '700');
    // lanyard hole ring
    c.lineWidth = 2; c.beginPath(); c.arc(T.X(0), T.Z(-0.69), T.s * 0.045, 0, TAU); c.stroke();
  }, { y: 0.0515 }));
  // magnifier
  put(g, torus(0.15, 0.012, 24, 6), F.plastic, 0, 0.058, 0.62 - 0.0, PI / 2, 0, 0).position.set(0.27, 0.06, 0.43);
  put(g, new THREE.CylinderGeometry(0.15, 0.15, 0.012, 28), new THREE.MeshPhysicalMaterial({ color: '#dff', roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }), 0.27, 0.062, 0.43);
  // housing
  const hz = -0.12;
  const toothed = new THREE.CylinderGeometry(0.47, 0.47, 0.075, 64, 1);
  const pos = toothed.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const a = Math.atan2(x, z);
    const k = Math.floor(((a + PI) / TAU) * 32) % 2 ? 1 : 0.972;
    if (Math.abs(pos.getY(i)) < 1) { pos.setX(i, x * k); pos.setZ(i, z * k); }
  }
  toothed.computeVertexNormals();
  const bez = put(g, toothed, std('#1d1f22', 0.5, 0.05), 0, 0.055 + 0.0375, hz);
  // bezel scale
  const bezTex = canvasTex(512, 512, (c, w, h) => {
    const cx = w / 2, R = w / 2;
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#1d1f22'; c.beginPath(); c.arc(cx, cx, R, 0, TAU); c.fill();
    c.strokeStyle = '#f2f2f2'; c.fillStyle = '#f2f2f2';
    for (let d = 0; d < 360; d += 2) {
      const a = (d / 360) * TAU, len = d % 10 === 0 ? 30 : 16;
      c.lineWidth = d % 10 === 0 ? 3 : 1.6;
      c.beginPath(); c.moveTo(cx + Math.sin(a) * (R - 6), cx - Math.cos(a) * (R - 6)); c.lineTo(cx + Math.sin(a) * (R - 6 - len), cx - Math.cos(a) * (R - 6 - len)); c.stroke();
    }
    c.font = '700 26px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let d = 0; d < 360; d += 30) {
      const a = (d / 360) * TAU; const r = R - 54;
      c.save(); c.translate(cx + Math.sin(a) * r, cx - Math.cos(a) * r); c.rotate(a);
      c.fillStyle = d === 0 ? '#ff5a3c' : '#f2f2f2';
      c.fillText(d === 0 ? 'N' : d === 90 ? 'E' : d === 180 ? 'S' : d === 270 ? 'W' : String(d / 10), 0, 0); c.restore();
    }
  });
  const bezTop = new THREE.Mesh(new THREE.RingGeometry(0.335, 0.455, 64, 1), std('#ffffff', 0.45, 0, { map: bezTex }));
  bezTop.rotation.x = -PI / 2; bezTop.position.set(0, 0.1315, hz); g.add(bezTop);
  // dial inside bezel
  const dialTex = canvasTex(512, 512, (c, w, h) => {
    const cx = w / 2;
    c.fillStyle = '#f4f1e6'; c.beginPath(); c.arc(cx, cx, cx, 0, TAU); c.fill();
    c.strokeStyle = css(o.accent); c.lineWidth = 6;
    c.beginPath(); c.arc(cx, cx, cx - 10, 0, TAU); c.stroke();
    // orienting lines
    c.strokeStyle = '#222'; c.lineWidth = 3;
    for (const dx of [-60, -20, 20, 60]) { c.beginPath(); c.moveTo(cx + dx, 40); c.lineTo(cx + dx, h - 40); c.stroke(); }
    // orienting arrow outline
    c.fillStyle = css(o.accent);
    c.beginPath(); c.moveTo(cx, 60); c.lineTo(cx - 40, 130); c.lineTo(cx - 14, 130); c.lineTo(cx - 14, 190); c.lineTo(cx + 14, 190); c.lineTo(cx + 14, 130); c.lineTo(cx + 40, 130); c.closePath(); c.globalAlpha = 0.9; c.fill(); c.globalAlpha = 1;
    c.fillStyle = '#222'; c.font = '700 34px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.fillText('N', cx, 250 + 0); 
  });
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.335, 48), std('#fff', 0.5, 0, { map: dialTex }));
  dial.rotation.x = -PI / 2; dial.position.set(0, 0.1312, hz); g.add(dial);
  put(g, new THREE.CylinderGeometry(0.34, 0.34, 0.01, 48), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.03, transparent: true, opacity: 0.12, depthWrite: false }), 0, 0.1375, hz);
  put(g, torus(0.337, 0.01, 48, 6), F.plastic, 0, 0.1315, hz, PI / 2, 0, 0);
  // needle
  const needle = sub(g, 0, 0.1385, hz, 0, 0.4, 0);
  const redM = std('#e03a2a', 0.4, 0, { side: THREE.DoubleSide }), whtM = std('#f4f4f2', 0.4, 0, { side: THREE.DoubleSide });
  const nGeo = (len) => { const sh = new THREE.Shape(); sh.moveTo(0, len); sh.lineTo(-0.05, 0); sh.lineTo(0.05, 0); sh.closePath(); const gg = new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: false }); gg.rotateX(PI / 2); return gg; };
  put(needle, nGeo(-0.29), redM, 0, 0.004, 0);
  put(needle, nGeo(0.29), whtM, 0, 0.004, 0);
  put(needle, cyl(0.014, 0.014, 0.02, 10), F.brass, 0, 0.006, 0);
  // lanyard
  const cord = [V(0, 0.05, -0.69), V(0.07, 0.03, -0.92), V(0.2, 0.025, -1.2), V(0.0, 0.025, -1.42), V(-0.2, 0.025, -1.2), V(-0.07, 0.03, -0.92)];
  put(g, tube(cord, 0.016, 60, 6, true), std(o.accent, 0.75));
  put(g, cyl(0.03, 0.03, 0.12, 10), F.plastic, 0, 0.032, -1.1, PI / 2, 0, 0).position.set(0.0, 0.034, -1.0);
};

// =============================================================================================
// MUG (enamel)
// =============================================================================================
BUILDERS.mug = (g, o) => {
  const F = o.F;
  const speck = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = css(o.color); c.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) {
      c.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.75)' : 'rgba(0,0,0,0.35)';
      const r = Math.random() * 1.6 + 0.6;
      c.beginPath(); c.arc(Math.random() * w, Math.random() * h, r, 0, TAU); c.fill();
    }
  }, { repeat: true });
  speck.repeat.set(3, 1);
  const enamel = phys('#ffffff', 0.28, 0.0, { map: speck, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const inner = std('#f3f0e8', 0.3);
  const rimM = std(tint(o.dark, -0.15, -0.1), 0.35, 0.3);
  const H = 0.8, Rt = 0.46, Rb = 0.41;
  const outer = [[0, 0.0], [Rb - 0.05, 0.0]].concat(arcPts(Rb - 0.05, 0.05, 0.05, -PI / 2, 0, 5));
  for (let i = 1; i <= 8; i++) outer.push([Rb + (Rt - Rb) * ((0.05 + (i / 8) * (H - 0.06)) / H), 0.05 + (i / 8) * (H - 0.06)]);
  put(g, lathe(outer, 44), enamel);
  put(g, lathe([[Rt - 0.03, H], [Rb - 0.08, 0.07], [Rb - 0.12, 0.05], [0, 0.05]], 44), std('#f3f0e8', 0.3, 0, { side: THREE.DoubleSide }));
  put(g, torus(Rt - 0.0, 0.026, 44, 8), rimM, 0, H, 0, PI / 2);
  put(g, torus(Rb - 0.0, 0.012, 44, 6), rimM, 0, 0.016, 0, PI / 2);
  put(g, tube([V(Rt - 0.01, 0.66, 0), V(Rt + 0.2, 0.67, 0), V(Rt + 0.35, 0.5, 0), V(Rt + 0.34, 0.3, 0), V(Rt + 0.2, 0.15, 0), V(Rt - 0.04, 0.14, 0)], 0.048, 40, 10), enamel);
  put(g, sph(0.07, 12, 8), enamel, Rt - 0.03, 0.66, 0).scale.set(1, 1.1, 1.0);
  put(g, sph(0.07, 12, 8), enamel, Rt - 0.04, 0.14, 0).scale.set(1, 1.1, 1.0);
  // enamel chip
  put(g, sph(0.022, 8, 6), F.darkMetal, -Rt * 0.82, H - 0.005, -Rt * 0.48).scale.set(1, 0.3, 1);
  // print
  const pr = canvasTex(512, 512, (c, w, h) => {
    const dk = hslOf(o.color).l > 0.62;
    c.fillStyle = dk ? '#20211f' : '#fbf8f0'; c.strokeStyle = c.fillStyle;
    c.lineWidth = 8; c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath(); c.moveTo(150, 230); c.lineTo(215, 130); c.lineTo(255, 190); c.lineTo(285, 150); c.lineTo(360, 230); c.stroke();
    c.beginPath(); c.arc(300, 108, 16, 0, TAU); c.fill();
    fitText(c, (o.label || 'CAMP').toUpperCase(), w / 2, 300, 380, 78, '800');
    c.fillRect(120, 360, 270, 5);
  });
  put(g, new THREE.CylinderGeometry(Rt - 0.0015 - (Rt - Rb) * 0.5, Rt - 0.0015 - (Rt - Rb) * 0.5, 0.5, 30, 1, true, -0.65, 1.3), new THREE.MeshStandardMaterial({ map: pr, transparent: true, roughness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0.42, 0).scale.set(1.0, 1, 1);
};

// =============================================================================================
// COFFEE BAG (stand-up pouch) - also used by the gift box
// =============================================================================================
function smoothstep(a, b, x) { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }

function smoothProfile(pts, n = 40) {
  const c = new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  return c.getPoints(n).map((p) => [Math.max(0, p.x), p.y]);
}

function wrapLines(text, maxChars) {
  const words = text.split(/\s+/);
  const lines = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if ((cur + ' ' + w).trim().length <= maxChars || !cur) lines[lines.length - 1] = (cur + ' ' + w).trim();
    else lines.push(w);
  }
  return lines.slice(0, 3);
}

function coffeeLabelTex(o, text, tone, opt = {}) {
  const W = 576, H = 512;
  return canvasTex(W, H, (c) => {
    const paper = opt.paper || (hslOf(o.color).l > 0.74 ? '#dccfae' : '#f2e9d4');
    c.fillStyle = paper; c.fillRect(0, 0, W, H);
    c.strokeStyle = css(tone); c.lineWidth = 7; c.strokeRect(18, 18, W - 36, H - 36);
    c.lineWidth = 2; c.strokeRect(30, 30, W - 60, H - 60);
    c.fillStyle = css(tone);
    c.font = '700 30px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(opt.top || 'SMALL BATCH ROASTERS', W / 2, 72);
    const lines = wrapLines(text.toUpperCase(), 10);
    const size = lines.length > 1 ? 88 : 104;
    c.fillStyle = '#231a14';
    lines.forEach((ln, i) => fitText(c, ln, W / 2, 150 + i * (size * 0.95) + (lines.length > 1 ? 0 : 18), W - 110, size, '900', 'Georgia, "Times New Roman", serif'));
    const yb = 150 + lines.length * size * 0.95 + 14;
    // sun + hills
    c.fillStyle = css(opt.accent || o.accent);
    c.beginPath(); c.arc(W / 2, yb + 46, 24, 0, TAU); c.fill();
    c.fillStyle = css(tone);
    c.beginPath(); c.moveTo(150, yb + 94); c.lineTo(230, yb + 46); c.lineTo(285, yb + 84); c.lineTo(340, yb + 40); c.lineTo(430, yb + 94); c.closePath(); c.fill();
    // roast dots
    for (let i = 0; i < 5; i++) {
      c.beginPath(); c.arc(W / 2 - 80 + i * 40, H - 118, 11, 0, TAU);
      if (i < (opt.roast ?? 3)) { c.fillStyle = '#231a14'; c.fill(); } else { c.strokeStyle = '#231a14'; c.lineWidth = 3; c.stroke(); }
    }
    c.fillStyle = '#231a14';
    c.font = '700 28px Helvetica, Arial, sans-serif';
    c.fillText(opt.sub || 'WHOLE BEAN  ·  250 g', W / 2, H - 70);
  });
}

function makeBag(parent, o, opt = {}) {
  const F = o.F;
  const hw = opt.hw ?? 0.5, H = opt.H ?? 1.75, D = opt.D ?? 0.29, sh = opt.sh ?? 0.2 * H * 0.7;
  const seg = opt.seg ?? 1;
  const col = opt.color || o.color;
  const bag = sub(parent, opt.x || 0, opt.y || 0, opt.z || 0, opt.rx || 0, opt.ry || 0, opt.rz || 0);
  const film = std(col, 0.42, 0.22);
  const crimp = canvasTex(64, 64, (c, w, h) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) { c.fillStyle = '#c0c0c0'; c.fillRect(0, i * 8 + 1, w, 3); c.fillStyle = '#505050'; c.fillRect(0, i * 8 + 5, w, 2); }
  }, { linear: true, repeat: true });
  crimp.repeat.set(1, 3);
  const sealM = std(col, 0.5, 0.2, { bumpMap: crimp, bumpScale: 1.2 });
  const g = (y) => {
    const bot = 0.5 + 0.5 * smoothstep(0, 0.32 * H, y);
    const top = 1 - smoothstep(0.55 * H, H - sh, y);
    return Math.max(0.025 / D, bot * Math.pow(top, 0.75));
  };
  const bulge = (x, y) => D * Math.pow(Math.max(0, 1 - (x / hw) * (x / hw)), 0.6) * g(y);
  const nu = Math.max(6, Math.round(18 * seg)), nv = Math.max(8, Math.round(24 * seg));
  const mk = (y0, y1, sgn, nvv) => surface(nu, nvv, (u, v, t) => {
    const x = (u * 2 - 1) * hw, y = y0 + (y1 - y0) * v;
    t.set(x, y, sgn * bulge(x, y));
  }, sgn < 0);
  put(bag, mk(0, H - sh, 1, nv), film);
  put(bag, mk(0, H - sh, -1, nv), film);
  put(bag, mk(H - sh, H, 1, 4), sealM);
  put(bag, mk(H - sh, H, -1, 4), sealM);
  // bottom
  put(bag, surface(nu, 2, (u, v, t) => { const x = (u * 2 - 1) * hw; t.set(x, 0.0, (v * 2 - 1) * bulge(x, 0)); }, true), std(tint(col, -0.1), 0.6), 0, 0, 0).material.side = THREE.DoubleSide;
  // fold roll + tin tie
  const rollM = std(tint(col, 0.0), 0.5, 0.2);
  put(bag, box(hw * 2 + 0.01, 0.13, 0.085, 0.04, 2), rollM, 0, H + 0.01, 0);
  put(bag, box(hw * 2 + 0.1, 0.034, 0.03, 0.01, 1), std('#b88a54', 0.6), 0, H + 0.01, 0.0).scale.set(1, 1, 3.4);
  for (const sx of [-1, 1]) put(bag, box(0.05, 0.034, 0.11, 0.01, 1), std('#b88a54', 0.6), sx * (hw + 0.06), H + 0.01, 0);
  // front label
  const tone = opt.tone || tint(o.color, -0.15, 0.1);
  const lw = hw * 0.74, y0 = H * 0.2, y1 = H * 0.6;
  const labTex = opt.labelTex || coffeeLabelTex(o, opt.text || o.label || 'MORNING BLEND', tone);
  const lab = surface(10, 10, (u, v, t) => {
    const x = (u * 2 - 1) * lw, y = y0 + (y1 - y0) * v;
    t.set(x, y, bulge(x, y) + 0.004);
  });
  put(bag, lab, std('#ffffff', 0.7, 0, { map: labTex }));
  if (!opt.noValve) {
    const vy = H * 0.74, vx = hw * 0.42, vz = bulge(vx, vy);
    put(bag, cyl(0.06, 0.06, 0.02, 20), F.white, vx, vy, vz + 0.006, PI / 2 - 0.1, 0, 0);
    put(bag, cyl(0.035, 0.035, 0.03, 16), std('#d8d4c8', 0.4), vx, vy, vz + 0.014, PI / 2 - 0.1, 0, 0);
    put(bag, torus(0.06, 0.007, 20, 5), std('#cfcabb', 0.5), vx, vy, vz + 0.014, -0.1, 0, 0);
  }
  return bag;
}

BUILDERS.bag = (g, o) => {
  makeBag(g, o, { seg: 1.3 });
};

// =============================================================================================
// DRIPPER on carafe
// =============================================================================================
BUILDERS.dripper = (g, o) => {
  const F = o.F;
  // carafe
  const prof = smoothProfile([[0, 0.03], [0.4, 0.03], [0.5, 0.09], [0.55, 0.25], [0.55, 0.42], [0.49, 0.6], [0.37, 0.76], [0.27, 0.88], [0.25, 1.0], [0.27, 1.06], [0.28, 1.1]], 22);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#e8f2f4', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1 });
  put(g, lathe(prof, 32), glass);
  put(g, lathe(smoothProfile([[0, 0.06], [0.36, 0.06], [0.46, 0.11], [0.51, 0.25], [0.51, 0.4], [0.45, 0.5]], 10).concat([[0, 0.5]]), 30), std('#2b160b', 0.18, 0, { }));
  put(g, lathe([[0, 0.0], [0.38, 0.0], [0.4, 0.04], [0.4, 0.07], [0, 0.07]], 36), glass);
  // wooden collar with leather tie
  put(g, lathe([[0.24, 0.8], [0.34, 0.8], [0.36, 0.84], [0.36, 1.0], [0.3, 1.04], [0.27, 1.04], [0.255, 1.0], [0.24, 0.9]], 36), std('#8b5a34', 0.6, 0, { side: THREE.DoubleSide }));
  put(g, torus(0.375, 0.016, 36, 5), std('#2a1c12', 0.7), 0, 0.93, 0, PI / 2);
  put(g, tube([V(0.375, 0.93, 0.02), V(0.42, 0.84, 0.1), V(0.4, 0.74, 0.14)], 0.012, 8, 4), std('#2a1c12', 0.7));
  // dripper cone
  const dr = sub(g, 0, 1.07, 0);
  const cone = [[0.0, 0.0], [0.21, 0.0], [0.23, 0.1], [0.6, 0.78], [0.66, 0.86], [0.69, 0.9], [0.66, 0.93], [0.62, 0.9], [0.58, 0.85], [0.1, 0.17], [0.0, 0.15]];
  const ceramic = phys(o.color, 0.18, 0.0, { clearcoat: 0.8, clearcoatRoughness: 0.1, side: THREE.DoubleSide });
  put(dr, lathe(cone, 36), ceramic);
  put(dr, cyl(0.235, 0.235, 0.1, 30), std(tint(o.color, -0.1), 0.4), 0, 0.03, 0);
  for (let k = 0; k < 4; k++) {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, r = 0.235 + (0.64 - 0.235) * t, y = 0.1 + t * 0.7, a = (k / 4) * TAU + t * 3.0;
      pts.push(V(Math.cos(a) * (r + 0.01), y, Math.sin(a) * (r + 0.01)));
    }
    put(dr, tube(pts, 0.014, 16, 4), ceramic);
  }
  put(dr, torus(0.675, 0.03, 48, 8), ceramic, 0, 0.9, 0, PI / 2);
  // ear handle
  const hd = put(dr, torus(0.16, 0.036, 20, 10), ceramic, 0.85, 0.66, 0);
  hd.scale.set(0.9, 1.35, 1);
  // paper filter with crinkled edge
  const fgeo = lathe([[0.12, 0.2], [0.35, 0.5], [0.58, 0.86], [0.61, 0.95], [0.62, 0.99], [0.6, 1.02]], 42);
  const fp = fgeo.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    if (fp.getY(i) > 0.95) { const a = Math.atan2(fp.getZ(i), fp.getX(i)); fp.setY(i, fp.getY(i) + Math.sin(a * 14) * 0.018); }
  }
  fgeo.computeVertexNormals();
  put(dr, fgeo, std('#f6f2e8', 0.95, 0, { side: THREE.DoubleSide }));
  // coffee bed
  put(dr, lathe([[0, 0.52], [0.3, 0.5], [0.38, 0.54], [0, 0.57]], 30), std('#2a1409', 0.9));
};

// =============================================================================================
// KETTLE (electric gooseneck)
// =============================================================================================
BUILDERS.kettle = (g, o) => {
  const F = o.F;
  const bodyM = phys(o.color, 0.38, 0.25, { clearcoat: 0.3, clearcoatRoughness: 0.3 });
  const baseM = std('#1a1b1d', 0.5, 0.1);
  // base
  put(g, lathe([[0, 0], [0.56, 0], [0.6, 0.02], [0.6, 0.08], [0.56, 0.11], [0, 0.11]], 48), baseM);
  put(g, torus(0.575, 0.01, 48, 5), emissive(o.accent, 1.6), 0, 0.1, 0, PI / 2);
  // control strip with display
  const strip = sub(g, 0, 0.055, 0.55);
  put(strip, box(0.52, 0.09, 0.1, 0.03, 2), std('#101113', 0.4), 0, 0, 0);
  const lcd = canvasTex(256, 64, (c, w, h) => {
    c.fillStyle = '#080c0a'; c.fillRect(0, 0, w, h);
    c.fillStyle = css(o.accent); c.font = '700 40px "Courier New", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = css(o.accent); c.shadowBlur = 10; c.fillText('205°F', w / 2 - 18, h / 2 + 2);
    c.font = '700 14px Helvetica, Arial, sans-serif'; c.shadowBlur = 0; c.fillText('HOLD', w - 28, 14);
  });
  const lcdM = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.058), new THREE.MeshStandardMaterial({ map: lcd, emissiveMap: lcd, emissive: C('#fff'), emissiveIntensity: 1.0, color: '#000', roughness: 0.3 }));
  lcdM.position.set(-0.05, 0.0, 0.0505); strip.add(lcdM);
  put(strip, cyl(0.032, 0.032, 0.025, 16), F.steel, 0.19, 0, 0.052, PI / 2, 0, 0);
  // body
  put(g, lathe([[0, 0.12], [0.44, 0.12], [0.48, 0.16], [0.49, 0.2], [0.49, 0.55], [0.47, 0.62], [0.42, 0.66], [0.4, 0.68], [0.38, 0.68]], 48), bodyM);
  put(g, lathe([[0.4, 0.12], [0.47, 0.12], [0.48, 0.18], [0.485, 0.27], [0.405, 0.27]], 48), F.steel);
  put(g, torus(0.395, 0.018, 40, 6), F.steel, 0, 0.675, 0, PI / 2);
  // lid
  put(g, lathe([[0.0, 0.8], [0.12, 0.79], [0.26, 0.76], [0.35, 0.72], [0.385, 0.68], [0.36, 0.67], [0, 0.67]], 40), F.steel);
  put(g, cyl(0.045, 0.06, 0.07, 14), std('#6a4a2a', 0.55), 0, 0.82, 0);
  put(g, sph(0.065, 14, 8), std('#6a4a2a', 0.55), 0, 0.875, 0).scale.set(1, 0.8, 1);
  // gooseneck spout
  const sp = [V(0.42, 0.2, 0), V(0.58, 0.22, 0), V(0.72, 0.34, 0), V(0.77, 0.55, 0), V(0.85, 0.73, 0), V(0.99, 0.82, 0), V(1.15, 0.82, 0)];
  put(g, tube(sp, 0.04, 40, 10), bodyM);
  put(g, lathe([[0.055, -0.05], [0.04, 0.06], [0.038, 0.075], [0.02, 0.075]], 12), F.steel, 1.15, 0.82, 0, 0, 0, -PI / 2);
  put(g, torus(0.043, 0.012, 14, 5), F.steel, 0.62, 0.23, 0, 0, PI / 2, 0).rotation.set(0, PI / 2, 0);
  // handle
  const hp = [V(-0.4, 0.6, 0), V(-0.55, 0.7, 0), V(-0.72, 0.62, 0), V(-0.76, 0.42, 0), V(-0.68, 0.25, 0), V(-0.47, 0.2, 0)];
  put(g, tube(hp, 0.04, 40, 8), F.plastic);
  put(g, tube([V(-0.68, 0.64, 0), V(-0.74, 0.55, 0), V(-0.76, 0.42, 0), V(-0.72, 0.31, 0)], 0.055, 16, 8), std('#7a5230', 0.6));
  put(g, cyl(0.055, 0.055, 0.06, 12), F.steel, -0.43, 0.6, 0, 0, 0, PI / 2);
  put(g, cyl(0.055, 0.055, 0.06, 12), F.steel, -0.45, 0.2, 0, 0, 0, PI / 2);
};

// =============================================================================================
// GRINDER (hand burr)
// =============================================================================================
BUILDERS.grinder = (g, o) => {
  const F = o.F;
  const bodyM = std(o.color, 0.36, 0.72);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#e9f1f3', roughness: 0.05, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1 });
  // glass jar + grounds
  put(g, lathe([[0.37, 0.0], [0.4, 0.04], [0.4, 0.5], [0.37, 0.54], [0.36, 0.54]], 40), glass);
  put(g, lathe([[0, 0.03], [0.35, 0.03], [0.36, 0.1], [0.3, 0.2], [0.1, 0.27], [0, 0.28]], 32), std('#2d1a0d', 0.95));
  put(g, lathe([[0.3, 0.0], [0.4, 0.0], [0.42, 0.03], [0.42, 0.1], [0.38, 0.12]], 40), F.softRubber);
  // toothed adjust ring
  const ring = new THREE.CylinderGeometry(0.37, 0.37, 0.13, 72, 1);
  const rp = ring.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const a = Math.atan2(rp.getX(i), rp.getZ(i));
    const k = Math.floor(((a + PI) / TAU) * 36) % 2 ? 1 : 0.965;
    rp.setX(i, rp.getX(i) * k); rp.setZ(i, rp.getZ(i) * k);
  }
  ring.computeVertexNormals();
  put(g, ring, std(o.accent, 0.4, 0.5), 0, 0.605, 0);
  put(g, box(0.02, 0.14, 0.02, 0.004, 1), F.white, 0, 0.605, 0.38);
  // body
  put(g, lathe([[0.0, 0.67], [0.3, 0.67], [0.31, 0.7], [0.3, 0.74], [0.285, 1.2], [0.31, 1.26], [0.31, 1.3], [0.0, 1.3]], 40), bodyM);
  put(g, torus(0.3, 0.012, 48, 5), F.steel, 0, 0.76, 0, PI / 2);
  put(g, torus(0.296, 0.012, 48, 5), F.steel, 0, 1.12, 0, PI / 2);
  put(g, cyl(0.304, 0.304, 0.03, 48), std(tint(o.color, -0.3), 0.5, 0.5), 0, 0.94, 0);
  // lid + shaft
  put(g, lathe([[0, 1.3], [0.29, 1.3], [0.3, 1.33], [0.28, 1.38], [0.12, 1.4], [0, 1.4]], 40), F.plastic);
  put(g, cyl(0.045, 0.045, 0.12, 14), F.steel, 0, 1.45, 0);
  // crank
  const crank = sub(g, 0, 1.5, 0, 0, 0.0, 0);
  put(crank, box(0.7, 0.05, 0.1, 0.02, 2), F.brushed, 0.28, 0.0, 0);
  put(crank, cyl(0.06, 0.06, 0.06, 6), F.steel, 0, 0.04, 0);
  put(crank, cyl(0.035, 0.035, 0.26, 12), F.steel, 0.56, 0.12, 0);
  put(crank, lathe([[0, 0.0], [0.055, 0.0], [0.075, 0.05], [0.082, 0.12], [0.07, 0.19], [0.04, 0.23], [0, 0.24]], 20), std('#9a6a3c', 0.55), 0.56, 0.22, 0);
  put(crank, cyl(0.05, 0.05, 0.03, 12), F.steel, 0.56, 0.2, 0);
  // little printed band
  put(g, new THREE.CylinderGeometry(0.2935, 0.2935, 0.08, 40, 1, true, -0.55, 1.1), new THREE.MeshStandardMaterial({ map: canvasTex(256, 64, (c, w, h) => {
    c.fillStyle = hslOf(o.color).l > 0.6 ? '#222' : '#f4f4ef'; fitText(c, (o.label || 'HAND MILL').toUpperCase(), w / 2, h / 2, w - 30, 44, '800');
  }), transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }), 0, 1.03, 0);
};

// =============================================================================================
// SCALE
// =============================================================================================
BUILDERS.scale = (g, o) => {
  const F = o.F;
  const W = 1.6, D = 1.25, H = 0.13;
  const bodyM = std(o.color, 0.4, 0.1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, cyl(0.055, 0.06, 0.03, 14), F.rubber, sx * (W / 2 - 0.12), 0.015, sz * (D / 2 - 0.12));
  put(g, box(W, H, D, 0.08, 3), bodyM, 0, 0.03 + H / 2, 0);
  const top = 0.03 + H;
  // platform
  const plat = sub(g, 0, top, -0.13);
  put(plat, box(W - 0.14, 0.035, D - 0.52, 0.03, 2), F.brushed, 0, 0.012, 0);
  const matTex = canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = '#26282b'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#3a3d41';
    for (let y = 8; y < h; y += 16) for (let x = 8; x < w; x += 16) { c.beginPath(); c.arc(x, y, 3.2, 0, TAU); c.fill(); }
  }, { repeat: true });
  matTex.repeat.set(7, 4);
  put(plat, box(W - 0.3, 0.014, D - 0.68, 0.02, 1), std('#ffffff', 0.85, 0, { map: matTex }), 0, 0.037, 0);
  // front control strip
  const fp = sub(g, 0, top, D / 2 - 0.2);
  fp.add(decal(W - 0.2, 0.3, (c, T) => {
    c.fillStyle = hslOf(o.color).l > 0.6 ? 'rgba(20,20,20,0.85)' : 'rgba(255,255,255,0.85)';
    c.font = `700 ${T.s * 0.045}px Helvetica, Arial, sans-serif`; c.textAlign = 'center';
    c.fillText('TARE', T.X(0.32), T.Z(0.125)); c.fillText('TIMER', T.X(0.6), T.Z(0.125));
    c.font = `700 ${T.s * 0.05}px Helvetica, Arial, sans-serif`; c.textAlign = 'left';
    c.fillText((o.label || 'POUR SCALE').toUpperCase(), T.X(-0.58), T.Z(0.135));
  }, { y: 0.0015 }));
  screen(o, fp, -0.28, -0.02, 0.62, 0.2, (c, w, h) => {
    c.fillStyle = '#060908'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffd39a'; c.shadowColor = '#ff9c3a'; c.shadowBlur = 12;
    c.font = '700 70px "Courier New", monospace'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText('18.5', w - 70, h * 0.5);
    c.font = '700 26px "Courier New", monospace'; c.textAlign = 'left'; c.fillText('g', w - 62, h * 0.62);
    c.font = '700 20px "Courier New", monospace'; c.fillText('0:42', 12, 24);
  });
  for (const [bx, lab] of [[0.32, 'T'], [0.6, 'C']]) {
    put(fp, cyl(0.082, 0.09, 0.03, 24), std(o.accent, 0.55), bx, 0.015, -0.03);
    put(fp, cyl(0.062, 0.062, 0.008, 24), std(tint(o.accent, 0.06), 0.6), bx, 0.033, -0.03);
  }
  // status LED
  put(fp, sph(0.014, 8, 6), emissive('#5cff9a', 2), 0.9 - 0.03, 0.01, -0.12);
};

// =============================================================================================
// GIFT / SAMPLER BOX
// =============================================================================================
function rrPath(w, d, r, y, n = 5) {
  const pts = [];
  const cs = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, PI / 2], [-w / 2 + r, -d / 2 + r, PI], [w / 2 - r, -d / 2 + r, PI * 1.5]];
  cs.forEach(([cx, cz, a0]) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * (PI / 2); pts.push(V(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r)); } });
  return pts;
}

BUILDERS.box = (g, o) => {
  const F = o.F;
  const W = 1.7, Dp = 1.2, H = 0.6, T = 0.05;
  const kraft = std(o.color, 0.62, 0, { bumpMap: ripstopTex(10), bumpScale: 0.2 });
  const inner = std(tint(o.color, -0.32, -0.05), 0.8);
  const ribbonM = std(o.accent, 0.4, 0.05);
  // base (hollow)
  put(g, box(W, T, Dp, 0.01, 1), inner, 0, T / 2, 0);
  put(g, box(W, H, T, 0.012, 1), kraft, 0, H / 2, Dp / 2 - T / 2);
  put(g, box(W, H, T, 0.012, 1), kraft, 0, H / 2, -Dp / 2 + T / 2);
  put(g, box(T, H, Dp - 2 * T, 0.012, 1), kraft, W / 2 - T / 2, H / 2, 0);
  put(g, box(T, H, Dp - 2 * T, 0.012, 1), kraft, -W / 2 + T / 2, H / 2, 0);
  // inner liner (darker) so the interior reads
  put(g, box(W - 2 * T - 0.005, 0.012, Dp - 2 * T, 0, 1), inner, 0, T + 0.006, 0);
  // ribbon band around the base
  put(g, ribbon(rrPath(W + 0.012, Dp + 0.012, 0.02, H * 0.48, 3), 0.14, 0.014, { closed: true, wdir: V(0, 1, 0), segs: 80 }), ribbonM);
  // tissue paper
  const tissue = surface(14, 10, (u, v, t) => {
    const x = (u * 2 - 1) * (W / 2 - T - 0.01), z = (v * 2 - 1) * (Dp / 2 - T - 0.01);
    t.set(x, H * 0.62 + Math.sin(u * 22) * 0.02 + Math.cos(v * 17) * 0.015, z);
  });
  put(g, tissue, std('#f4ede0', 0.95, 0, { side: THREE.DoubleSide }));
  // mini bags
  const hues = [o.color, o.accent, tint(o.color, 0.05, 0, 0.33)];
  const texts = ['ETHIOPIA', 'COLOMBIA', 'BRAZIL'];
  [[-0.5, 0.0, -0.1, -0.07], [0.0, 0.03, -0.18, 0.0], [0.5, -0.02, -0.08, 0.08]].forEach(([x, rz2, z, rzz], i) => {
    const col = hues[i];
    const labelT = coffeeLabelTex(o, texts[i], tint(col, -0.1, 0.1), { top: 'SAMPLER', sub: '3 x 100 g', roast: 2 + i });
    makeBag(g, o, { hw: 0.22, H: 0.82, D: 0.13, color: col, x, y: T + 0.01, z, rz: rzz, ry: i === 1 ? 0 : (i - 1) * 0.1, labelTex: labelT, seg: 0.5, noValve: true });
  });
  // lid ajar, pivoting about the back edge
  const hinge = sub(g, 0, H, -Dp / 2 - 0.01, -0.5, 0, 0);
  const LH = 0.26, lw = W + 0.1, ld = Dp + 0.1;
  put(hinge, box(lw, T, ld, 0.012, 1), kraft, 0, LH - T / 2, ld / 2);
  put(hinge, box(lw, LH, T, 0.012, 1), kraft, 0, LH / 2, ld - T / 2);
  put(hinge, box(lw, LH, T, 0.012, 1), kraft, 0, LH / 2, T / 2);
  put(hinge, box(T, LH, ld - 2 * T, 0.012, 1), kraft, lw / 2 - T / 2, LH / 2, ld / 2);
  put(hinge, box(T, LH, ld - 2 * T, 0.012, 1), kraft, -lw / 2 + T / 2, LH / 2, ld / 2);
  put(hinge, box(0.2, LH + 0.004, 1.0 * ld + 0.012, 0.01, 1), ribbonM, 0, LH / 2 + 0.002, ld / 2).scale.set(1, 1, 1);
  const lt = canvasTex(512, 384, (c, w, h) => {
    c.fillStyle = '#f3ead6'; c.fillRect(0, 0, w, h);
    c.strokeStyle = css(o.dark); c.lineWidth = 6; c.strokeRect(14, 14, w - 28, h - 28);
    c.fillStyle = '#231a14';
    fitText(c, (o.label || 'TASTING SET').toUpperCase(), w / 2, h * 0.45, w - 80, 74, '900', 'Georgia, serif');
    c.font = '700 26px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.fillText('THREE ORIGINS · FRESHLY ROASTED', w / 2, h * 0.7);
    c.fillStyle = css(o.accent); c.beginPath(); c.arc(w / 2, h * 0.17, 14, 0, TAU); c.fill();
  });
  const lp = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.46), std('#fff', 0.7, 0, { map: lt }));
  lp.rotation.x = -PI / 2; lp.position.set(0.28, LH + 0.0015, ld / 2 + 0.05); hinge.add(lp);
  // little bow
  const bow = sub(hinge, -0.0, LH + 0.0, ld / 2 - 0.35);
  for (const s of [-1, 1]) put(bow, torus(0.07, 0.018, 12, 6), ribbonM, s * 0.075, 0.03, 0, 0, 0, 0).scale.set(1.0, 1.0, 1.0);
  put(bow, sph(0.032, 8, 6), ribbonM, 0, 0.03, 0);
};

// =============================================================================================
// TIN
// =============================================================================================
BUILDERS.tin = (g, o) => {
  const F = o.F;
  const R = 0.52, H = 1.0;
  const bodyM = phys(o.color, 0.32, 0.45, { clearcoat: 0.5, clearcoatRoughness: 0.2 });
  put(g, lathe([[0, 0.0], [R - 0.03, 0.0], [R - 0.0, 0.03], [R, H - 0.06], [R + 0.01, H - 0.03], [R, H], [R - 0.04, H]], 50), bodyM);
  put(g, torus(R + 0.002, 0.014, 50, 6), F.steel, 0, 0.06, 0, PI / 2);
  put(g, torus(R + 0.002, 0.014, 50, 6), F.steel, 0, H - 0.1, 0, PI / 2);
  // label band
  const tone = tint(o.color, -0.2, 0.1);
  const bandH = 0.52;
  const bt = canvasTex(1536, 256, (c, w, h) => {
    c.fillStyle = '#f2e9d4'; c.fillRect(0, 0, w, h);
    c.fillStyle = css(o.accent); c.fillRect(0, 0, w, 16); c.fillRect(0, h - 16, w, 16);
    c.strokeStyle = css(tone); c.lineWidth = 3; c.strokeRect(0, 26, w, h - 52);
    c.fillStyle = '#231a14';
    for (const cx of [w / 2, 0, w]) {
      fitText(c, (o.label || 'HOUSE BLEND').toUpperCase(), cx, h * 0.45, 360, 92, '900', 'Georgia, "Times New Roman", serif');
      c.font = '700 26px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.fillText('FRESH ROASTED COFFEE  ·  AIRTIGHT TIN', cx, h * 0.76);
      c.fillStyle = css(o.accent);
      for (const sx of [-250, 250]) { c.beginPath(); c.ellipse(cx + sx, h * 0.45, 18, 28, 0.5, 0, TAU); c.fill(); }
      c.fillStyle = '#231a14';
    }
    // repeating dots
    c.fillStyle = css(tone);
    for (let x = 80; x < w; x += 120) if (Math.abs(x - w / 2) > 420 && x > 140 && x < w - 140) { c.beginPath(); c.arc(x, h * 0.45, 8, 0, TAU); c.fill(); }
  });
  put(g, new THREE.CylinderGeometry(R + 0.004, R + 0.004, bandH, 60, 1, true), std('#ffffff', 0.55, 0, { map: bt }), 0, 0.47, 0, 0, PI, 0);
  // lid
  const lidM = std(tint(o.color, -0.05), 0.35, 0.5);
  put(g, lathe([[0, H + 0.2], [R - 0.06, H + 0.2], [R + 0.02, H + 0.17], [R + 0.04, H + 0.12], [R + 0.04, H - 0.03], [R + 0.02, H - 0.05], [R - 0.01, H - 0.03], [R - 0.01, H + 0.1], [0, H + 0.1]], 50), lidM);
  put(g, torus(R - 0.15, 0.012, 40, 6), F.steel, 0, H + 0.2, 0, PI / 2);
  put(g, cyl(0.055, 0.075, 0.06, 18), F.steel, 0, H + 0.24, 0);
  put(g, sph(0.1, 20, 10), F.steel, 0, H + 0.27, 0).scale.set(1, 0.45, 1);
  put(g, torus(R + 0.04, 0.012, 50, 6), std(tint(o.color, -0.05), 0.35, 0.5), 0, H + 0.12, 0, PI / 2);
};

// =============================================================================================
// SYNTH-FAMILY SHARED HELPERS
// =============================================================================================
const inkOf = (c) => (hslOf(c).l > 0.58 ? '#16171a' : '#f3f3ef');

/** extrude a (z, y) polygon sideways, centred on x=0 with total width `width` */
function sideExtrude(pts, width, bevel = 0.012) {
  const s = new THREE.Shape();
  pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
  g.translate(0, 0, bevel);
  g.rotateY(-PI / 2);
  g.translate(width / 2 - bevel, 0, 0);
  return g;
}

/** slanted-top body. returns the panel group (panel space: +y normal, x right, z toward the user) */
function slantedBody(g, mat, W, D, hF, hB, zc = 0, lift = 0) {
  put(g, wedge(W, D, hF, hB, 0.04, 0.014), mat, 0, lift, zc);
  const ang = Math.atan2(hB - hF, D);
  const pg = sub(g, 0, lift + (hF + hB) / 2 + 0.0, zc, ang, 0, 0);
  return { pg, len: Math.sqrt(D * D + (hB - hF) * (hB - hF)), ang };
}

function synthKnobMats(o) {
  return {
    k: std('#1b1c1f', 0.42, 0.1),
    kLight: std('#d9dadc', 0.4, 0.3),
    kAcc: std(o.accent, 0.45),
    kCol: std(tint(o.color, -0.1), 0.45),
    line: std('#f6f6f2', 0.4),
    lineDark: std('#101010', 0.5),
  };
}

function knobRing(c, T, x, z, r, a0 = -2.35, a1 = 2.35, n = 11) {
  c.strokeStyle = c.fillStyle;
  ticks(c, T, x, z, r * 1.25, r * 1.5, n, a0, a1, 1.6);
}

function rubberFeet(g, F, W, D, inset = 0.12, r = 0.045) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, cyl(r, r * 1.05, 0.03, 12), F.rubber, sx * (W / 2 - inset), 0.015, sz * (D / 2 - inset));
}

// =============================================================================================
// KEYS (61-key synthesizer)
// =============================================================================================
BUILDERS.keys = (g, o) => {
  const F = o.F, K = synthKnobMats(o);
  const wk = 0.09, nW = 36, span = wk * nW, x0 = -span / 2;
  const body = std(o.color, 0.5, 0.05);
  const wood = std('#ffffff', 0.55, 0, { map: woodTexture('#7b4a2b', '#5a3118') });
  const ink = inkOf(o.color);
  const lift = 0.025;
  // case: key bed + slanted panel + cheeks
  put(g, box(span, 0.3, 0.84, 0.03, 2), body, 0, lift + 0.15, 0.52);
  const { pg } = slantedBody(g, body, span, 1.0, 0.335, 0.6, -0.38, lift);
  const cheek = sideExtrude([[-0.88, 0], [0.93, 0], [0.93, 0.4], [0.12, 0.4], [-0.88, 0.66]], 0.24, 0.02);
  for (const sx of [-1, 1]) put(g, cheek, wood, sx * (span / 2 + 0.12), lift, 0);
  // front rail
  put(g, box(span, 0.1, 0.04, 0.012, 1), std(tint(o.color, -0.2), 0.5), 0, lift + 0.15, 0.94);
  // keys
  const whiteM = std('#f2efe6', 0.32), blackM = std('#141416', 0.25, 0.1);
  const wG = box(wk - 0.006, 0.065, 0.78), bG = box(0.054, 0.055, 0.5);
  for (let i = 0; i < nW; i++) put(g, wG, whiteM, x0 + wk * (i + 0.5), lift + 0.3 + 0.0325, 0.52 + 0.01);
  for (let i = 0; i < nW - 1; i++) {
    if ([0, 1, 3, 4, 5].includes(i % 7)) put(g, bG, blackM, x0 + wk * (i + 1) + ((i % 7) === 0 || (i % 7) === 3 ? -0.006 : (i % 7) === 1 || (i % 7) === 5 ? 0.006 : 0), lift + 0.3 + 0.065 + 0.012, 0.52 - 0.14);
  }
  // panel decals + controls (panel space; z<0 is the back)
  pg.add(decal(span - 0.04, 1.06, (c, T) => {
    c.fillStyle = ink; c.strokeStyle = ink; c.lineWidth = 2;
    c.font = `700 ${T.s * 0.04}px Helvetica, Arial, sans-serif`; c.textAlign = 'center';
    const groups = [['OSCILLATORS', -1.17, -0.14, -0.45], ['MASTER', 0.0, 0.8, -0.45], ['MIXER', 0.82, 1.5, -0.45]];
    for (const [n, a, b, z] of groups) {
      c.beginPath(); c.moveTo(T.X(a), T.Z(z)); c.lineTo(T.X(b), T.Z(z)); c.stroke();
      c.fillText(n, (T.X(a) + T.X(b)) / 2, T.Z(z - 0.035));
    }
    c.textAlign = 'left';
    c.font = `800 ${T.s * 0.085}px Helvetica, Arial, sans-serif`;
    c.fillText((o.label || 'POLYSYNTH 61').toUpperCase(), T.X(-1.17), T.Z(0.43));
    c.fillStyle = css(o.accent); c.fillRect(T.X(-1.17), T.Z(0.47), T.s * 1.1, T.s * 0.014);
    c.fillStyle = ink;
    c.font = `700 ${T.s * 0.03}px Helvetica, Arial, sans-serif`; c.textAlign = 'center';
    const n1 = ['TUNE', 'WAVE', 'PWM', 'SUB', 'NOISE', 'LEVEL'], n2 = ['CUTOFF', 'RES', 'ENV', 'ATTACK', 'DECAY', 'SUSTAIN'];
    for (let i = 0; i < 6; i++) {
      const x = -1.1 + i * 0.19;
      knobRing(c, T, x, -0.3, 0.06, -2.35, 2.35, 9); knobRing(c, T, x, -0.04, 0.06, -2.35, 2.35, 9);
      c.fillText(n1[i], T.X(x), T.Z(-0.205)); c.fillText(n2[i], T.X(x), T.Z(0.06));
    }
    for (let i = 0; i < 6; i++) c.fillText(['A', 'D', 'S', 'R', 'LFO', 'VCF'][i], T.X(0.92 + i * 0.12), T.Z(0.1));
    c.fillText('VOLUME', T.X(1.42), T.Z(0.33));
    knobRing(c, T, 1.42, 0.2, 0.1, -2.35, 2.35, 11);
  }, { y: 0.002 }));
  for (let i = 0; i < 6; i++) {
    const x = -1.1 + i * 0.19;
    knob(o, pg, x, -0.3, { r: 0.06, h: 0.06, mat: K.k, cap: i % 3 === 0 ? K.kAcc : K.k, line: K.line });
    knob(o, pg, x, -0.04, { r: 0.06, h: 0.06, mat: K.kLight, line: K.lineDark });
  }
  for (let i = 0; i < 6; i++) fader(o, pg, 0.92 + i * 0.12, -0.2, 0.4, F, { pos: [0.7, 0.4, 0.55, 0.3, 0.8, 0.5][i], capW: 0.07, capD: 0.05, cap: i === 2 ? K.kAcc : K.k });
  screen(o, pg, 0.4, -0.18, 0.72, 0.3, (c, w, h) => {
    c.fillStyle = '#071018'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#7fe3ff'; c.shadowColor = '#4ac8ff'; c.shadowBlur = 8;
    c.font = '700 32px "Courier New", monospace'; c.textAlign = 'left'; c.fillText('A017 BRASS PAD', 14, 40);
    c.font = '700 24px "Courier New", monospace'; c.fillText('CUT 64  RES 18', 14, 80);
    c.fillRect(14, 104, 190, 6); c.fillRect(14, 104, 120, 6);
    c.strokeStyle = '#7fe3ff'; c.lineWidth = 3; c.beginPath(); c.moveTo(w - 120, h - 20); c.lineTo(w - 90, 20); c.lineTo(w - 60, 70); c.lineTo(w - 20, h - 20); c.stroke();
  });
  for (let i = 0; i < 8; i++) pushButton(o, pg, -1.1 + i * 0.14, 0.2, 0.1, 0.07, i % 3 === 0 ? K.kAcc : K.kLight);
  for (let i = 0; i < 4; i++) led(o, pg, 0.0 + i * 0.14, 0.16, i === 1 ? '#ff5544' : '#47e07a', { r: 0.016 });
  for (let i = 0; i < 4; i++) pushButton(o, pg, 0.0 + i * 0.14, 0.24, 0.1, 0.06, K.kLight);
  knob(o, pg, 1.42, 0.2, { r: 0.1, h: 0.09, mat: K.k, cap: K.kAcc, line: K.line, style: 'skirt', angle: 0.6 });
  // wheels
  for (const [wx, ph] of [[-1.5, 0.2], [-1.39, 0.2]]) {
    put(pg, box(0.09, 0.012, 0.42, 0.004, 1), F.black, wx - 0.0, 0.003, 0.17);
    const wh = put(pg, cyl(0.17, 0.17, 0.07, 28), std('#1c1d20', 0.55), wx, -0.03, 0.17, 0, 0, PI / 2);
    put(pg, box(0.075, 0.003, 0.34, 0.001, 1), F.softRubber, wx, 0.136, 0.17);
  }
};

// =============================================================================================
// DESKTOP SYNTH MODULE
// =============================================================================================
BUILDERS.desktop = (g, o) => {
  const F = o.F, K = synthKnobMats(o);
  const W = 2.0, D = 1.5, hF = 0.2, hB = 0.62;
  const body = std(o.color, 0.5, 0.1);
  const wood = std('#ffffff', 0.55, 0, { map: woodTexture('#8a5530', '#5c3519') });
  const ink = inkOf(o.color);
  const lift = 0.03;
  const { pg } = slantedBody(g, body, W, D, hF, hB, 0, lift);
  const ch = sideExtrude([[-D / 2 - 0.02, 0], [D / 2 + 0.02, 0], [D / 2 + 0.02, hF + 0.03], [-D / 2 - 0.02, hB + 0.03]], 0.17, 0.025);
  for (const sx of [-1, 1]) put(g, ch, wood, sx * (W / 2 + 0.085), lift - 0.0, 0);
  rubberFeet(g, F, W + 0.3, D, 0.14, 0.045);
  const L = Math.sqrt(D * D + (hB - hF) ** 2);
  pg.add(decal(W - 0.06, L - 0.06, (c, T) => {
    c.fillStyle = ink; c.strokeStyle = ink; c.lineWidth = 2;
    c.font = `700 ${T.s * 0.032}px Helvetica, Arial, sans-serif`; c.textAlign = 'center';
    const secs = [['OSC 1', -0.88, -0.3], ['OSC 2', -0.25, 0.33], ['FILTER', 0.4, 0.88]];
    for (const [n, a, b] of secs) { c.beginPath(); c.moveTo(T.X(a), T.Z(-0.6)); c.lineTo(T.X(b), T.Z(-0.6)); c.stroke(); c.fillText(n, (T.X(a) + T.X(b)) / 2, T.Z(-0.625)); }
    c.fillText('ENV', T.X(-0.55), T.Z(-0.035)); c.fillText('LFO', T.X(0.05), T.Z(-0.035)); c.fillText('FX', T.X(0.6), T.Z(-0.035));
    c.beginPath(); c.moveTo(T.X(-0.88), T.Z(-0.0)); c.lineTo(T.X(-0.2), T.Z(0)); c.moveTo(T.X(-0.1), T.Z(0)); c.lineTo(T.X(0.35), T.Z(0)); c.moveTo(T.X(0.4), T.Z(0)); c.lineTo(T.X(0.88), T.Z(0)); c.stroke();
    c.textAlign = 'left';
    c.font = `800 ${T.s * 0.075}px Helvetica, Arial, sans-serif`;
    c.fillText((o.label || 'DESKTOP VOICE').toUpperCase(), T.X(-0.92), T.Z(0.62));
    c.fillStyle = css(o.accent); c.fillRect(T.X(-0.92), T.Z(0.655), T.s * 1.0, T.s * 0.014);
    c.fillStyle = ink;
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
      knobRing(c, T, -0.8 + i * 0.17 + 0.0, -0.45 + r * 0.22, 0.055, -2.35, 2.35, 9);
      knobRing(c, T, -0.15 + i * 0.17, -0.45 + r * 0.22, 0.055, -2.35, 2.35, 9);
      knobRing(c, T, 0.5 + (i % 3) * 0.17, -0.45 + r * 0.22, 0.055, -2.35, 2.35, 9);
    }
    for (let i = 0; i < 4; i++) { knobRing(c, T, -0.7 + i * 0.17, 0.2, 0.055); knobRing(c, T, -0.0 + i * 0.17, 0.2, 0.055); }
  }, { y: 0.002 }));
  // knob field
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
    knob(o, pg, -0.8 + i * 0.17, -0.45 + r * 0.22, { r: 0.055, h: 0.06, mat: K.k, cap: r === 0 && i === 0 ? K.kAcc : K.k, line: K.line, style: 'cap' });
    knob(o, pg, -0.15 + i * 0.17, -0.45 + r * 0.22, { r: 0.055, h: 0.06, mat: K.k, cap: K.k, line: K.line, style: 'cap' });
    if (i < 3) knob(o, pg, 0.5 + i * 0.17, -0.45 + r * 0.22, { r: 0.055, h: 0.06, mat: r ? K.kLight : K.k, cap: r ? K.kLight : K.k, line: r ? K.lineDark : K.line, style: 'cap' });
  }
  for (let i = 0; i < 4; i++) { knob(o, pg, -0.7 + i * 0.17, 0.2, { r: 0.05, h: 0.05, mat: K.kCol, line: K.line }); knob(o, pg, 0.0 + i * 0.17, 0.2, { r: 0.05, h: 0.05, mat: K.kCol, line: K.line }); }
  knob(o, pg, 0.78, 0.2, { r: 0.075, h: 0.07, mat: K.k, cap: K.kAcc, line: K.line, style: 'skirt' });
  screen(o, pg, -0.45, 0.4, 0.62, 0.2, (c, w, h) => {
    c.fillStyle = '#12090a'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffb347'; c.shadowColor = '#ff8a1a'; c.shadowBlur = 8;
    c.font = '700 40px "Courier New", monospace'; c.textAlign = 'left'; c.fillText('PATCH 24', 14, 48);
    c.font = '700 24px "Courier New", monospace'; c.fillText('SAW > LPF > DLY', 14, 82);
  });
  for (let i = 0; i < 6; i++) pushButton(o, pg, 0.1 + i * 0.14, 0.4, 0.1, 0.08, i === 2 ? K.kAcc : K.kLight);
  for (let i = 0; i < 6; i++) led(o, pg, 0.1 + i * 0.14, 0.33, i === 2 ? '#ff5a3c' : i === 4 ? '#47e07a' : '#4a3a38', { r: 0.014 });
  // side jacks on the front edge
  const fj = sub(g, 0, lift + hF * 0.55, D / 2 + 0.0);
  for (let i = 0; i < 3; i++) put(fj, cyl(0.03, 0.03, 0.04, 10), F.steel, -0.7 + i * 0.12, 0.0, 0.012, PI / 2, 0, 0);
};

// =============================================================================================
// DRUM MACHINE
// =============================================================================================
BUILDERS.drums = (g, o) => {
  const F = o.F, K = synthKnobMats(o);
  const W = 2.4, D = 1.75, hF = 0.2, hB = 0.3;
  const body = std(o.color, 0.45, 0.1);
  const ink = inkOf(o.color);
  const lift = 0.03;
  const { pg } = slantedBody(g, body, W, D, hF, hB, 0, lift);
  rubberFeet(g, F, W, D, 0.16, 0.05);
  put(g, box(W - 0.02, 0.05, 0.03, 0.01, 1), std(tint(o.color, -0.25), 0.5), 0, lift + 0.085, D / 2 - 0.005);
  const L = Math.sqrt(D * D + (hB - hF) ** 2);
  const padX = (i) => -0.12 + i * 0.32, padZ = (j) => -0.55 + j * 0.37;
  const LED = ['#ff4d4d', '#ffae1a', '#4ee08a', '#41a8ff'];
  pg.add(decal(W - 0.06, L - 0.06, (c, T) => {
    c.fillStyle = ink; c.strokeStyle = ink; c.lineWidth = 2;
    c.font = `700 ${T.s * 0.034}px Helvetica, Arial, sans-serif`; c.textAlign = 'center';
    ['VOL', 'TEMPO', 'SWING', 'TUNE', 'DECAY', 'FILTER'].forEach((n, i) => c.fillText(n, T.X(-0.9 + (i % 2) * 0.32), T.Z(-0.13 + Math.floor(i / 2) * 0.27)));
    ['PLAY', 'STOP', 'REC'].forEach((n, i) => c.fillText(n, T.X(-0.98 + i * 0.28), T.Z(0.84)));
    for (let i = 0; i < 6; i++) knobRing(c, T, -0.9 + (i % 2) * 0.32, -0.25 + Math.floor(i / 2) * 0.27, 0.06, -2.35, 2.35, 9);
    c.textAlign = 'left';
    c.font = `800 ${T.s * 0.085}px Helvetica, Arial, sans-serif`;
    c.fillText((o.label || 'BEAT BOX 16').toUpperCase(), T.X(-1.07), T.Z(0.5));
    c.fillStyle = css(o.accent); c.fillRect(T.X(-1.07), T.Z(0.53), T.s * 1.0, T.s * 0.014);
    // pad numbers
    c.fillStyle = ink; c.font = `700 ${T.s * 0.028}px Helvetica, Arial, sans-serif`; c.textAlign = 'center';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) c.fillText(String(13 - j * 4 + i), T.X(padX(i) + 0.12), T.Z(padZ(j) + 0.15));
  }, { y: 0.002 }));
  // pads
  const padG = box(0.29, 0.05, 0.29, 0.05, 2);
  const padM = std('#2a2c30', 0.55, 0.0);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const lit = (i + j * 2) % 5 === 0;
    put(pg, padG, padM, padX(i), 0.0, padZ(j) + 0.02);
    put(pg, box(0.25, 0.004, 0.25, 0.04, 1), std(lit ? tint(LED[3 - j], -0.2, 0) : '#3a3d42', 0.35, 0, lit ? { emissive: C(LED[3 - j]), emissiveIntensity: 0.55 } : {}), padX(i), 0.0265, padZ(j) + 0.02);
    // led bar
    put(pg, box(0.2, 0.012, 0.022, 0.004, 1), emissive(LED[j], lit ? 2.8 : 0.5), padX(i), 0.006, padZ(j) - 0.17);
  }
  // knobs
  for (let i = 0; i < 6; i++) knob(o, pg, -0.9 + (i % 2) * 0.32, -0.25 + Math.floor(i / 2) * 0.27, { r: 0.06, h: 0.06, mat: K.k, cap: i === 0 ? K.kAcc : K.k, line: K.line, style: 'cap' });
  screen(o, pg, -0.75, -0.58, 0.62, 0.19, (c, w, h) => {
    c.fillStyle = '#0a1210'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#6dffb0'; c.shadowColor = '#2dff8a'; c.shadowBlur = 8;
    c.font = '700 42px "Courier New", monospace'; c.textAlign = 'left'; c.fillText('120.0', 14, 46);
    c.font = '700 20px "Courier New", monospace'; c.fillText('BPM', 140, 30); c.fillText('P04', 140, 52);
    c.fillRect(14, 74, 20, 8); c.fillRect(44, 74, 20, 8); c.fillRect(74, 74, 20, 8);
  });
  // transport buttons
  ['#47e07a', '#e9e9e4', '#ff4a3c'].forEach((cl, i) => {
    put(pg, cyl(0.07, 0.075, 0.04, 20), std(i === 2 ? o.accent : '#2a2c30', 0.5), -0.98 + i * 0.28, 0.02, 0.7);
    put(pg, cyl(0.045, 0.045, 0.006, 20), i === 2 ? emissive('#ff4a3c', 1.2) : std('#d8d8d3', 0.5), -0.98 + i * 0.28, 0.043, 0.7);
  });
  knob(o, pg, 1.065, 0.64, { r: 0.075, h: 0.08, mat: K.k, cap: K.kAcc, line: K.line, style: 'skirt', angle: 0.4 });
  // sockets on the back edge
  const bj = sub(g, 0, lift + hB * 0.6, -D / 2);
  for (let i = 0; i < 4; i++) put(bj, cyl(0.032, 0.032, 0.04, 10), F.steel, -0.5 + i * 0.35, 0, -0.01, PI / 2, 0, 0);
};

// =============================================================================================
// GUITAR PEDAL
// =============================================================================================
BUILDERS.pedal = (g, o) => {
  const F = o.F, K = synthKnobMats(o);
  const W = 0.78, D = 1.32, H = 0.42;
  const shell = phys(o.color, 0.4, 0.55, { clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const ink = inkOf(o.color);
  // pan + enclosure
  put(g, box(W + 0.004, 0.09, D + 0.004, 0.03, 2), F.darkMetal, 0, 0.065, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, cyl(0.04, 0.045, 0.03, 10), F.rubber, sx * (W / 2 - 0.1), 0.015, sz * (D / 2 - 0.12));
  put(g, box(W, H - 0.08, D, 0.07, 3), shell, 0, 0.08 + (H - 0.08) / 2 + 0.01, 0);
  const top = sub(g, 0, H + 0.01, 0);
  top.add(decal(W - 0.08, D - 0.1, (c, T) => {
    c.fillStyle = ink; c.strokeStyle = ink; c.lineWidth = 2;
    c.font = `700 ${T.s * 0.046}px Helvetica, Arial, sans-serif`; c.textAlign = 'center';
    ['GAIN', 'TONE', 'LEVEL'].forEach((n, i) => { c.fillText(n, T.X(-0.22 + i * 0.22), T.Z(-0.27)); knobRing(c, T, -0.22 + i * 0.22, -0.43, 0.085, -2.35, 2.35, 9); });
    c.font = `900 ${T.s * 0.11}px Helvetica, Arial, sans-serif`;
    fitText(c, (o.label || 'FUZZ FACE').toUpperCase(), T.X(0), T.Z(0.0), T.s * 0.56, T.s * 0.1, '900');
    c.fillStyle = css(o.accent); c.fillRect(T.X(-0.25), T.Z(0.045), T.s * 0.5, T.s * 0.012);
    c.fillStyle = ink; c.font = `700 ${T.s * 0.028}px Helvetica, Arial, sans-serif`; c.fillText('ANALOG EFFECT · BYPASS', T.X(0), T.Z(0.095));
    // lightning mark
    c.fillStyle = css(o.accent);
    c.beginPath(); c.moveTo(T.X(0.03), T.Z(-0.19)); c.lineTo(T.X(-0.03), T.Z(-0.14)); c.lineTo(T.X(0.0), T.Z(-0.14)); c.lineTo(T.X(-0.03), T.Z(-0.09)); c.lineTo(T.X(0.04), T.Z(-0.15)); c.lineTo(T.X(0.01), T.Z(-0.15)); c.closePath(); c.fill();
  }, { y: 0.001 }));
  // knobs
  const kn = std('#cfd2d6', 0.28, 0.9);
  for (let i = 0; i < 3; i++) {
    put(top, cyl(0.06, 0.06, 0.02, 6), F.steel, -0.22 + i * 0.22, 0.012, -0.43);
    knob(o, top, -0.22 + i * 0.22, -0.43, { r: 0.075, h: 0.09, mat: K.k, cap: kn, line: K.line, style: 'skirt', y: 0.02, angle: [-0.9, 0.3, 1.1][i] });
  }
  // led
  put(top, torus(0.04, 0.012, 18, 6), F.chrome, 0, 0.007, -0.22, PI / 2, 0, 0);
  put(top, new THREE.SphereGeometry(0.032, 14, 8, 0, TAU, 0, PI / 2), emissive('#ff3322', 2.5), 0, 0.005, -0.22);
  // footswitch
  put(top, cyl(0.1, 0.1, 0.035, 6), F.steel, 0, 0.018, 0.4);
  put(top, cyl(0.07, 0.074, 0.11, 24), F.chrome, 0, 0.09, 0.4);
  put(top, new THREE.SphereGeometry(0.07, 20, 8, 0, TAU, 0, PI / 2), F.chrome, 0, 0.145, 0.4).scale.set(1, 0.45, 1);
  put(top, torus(0.07, 0.007, 24, 5), F.softRubber, 0, 0.1, 0.4, PI / 2, 0, 0);
  // jacks on the side walls and rear
  const sj = (x, z, dir) => {
    const gj = sub(g, x, 0.25, z, 0, 0, dir * PI / 2);
    put(gj, cyl(0.055, 0.055, 0.04, 6), F.steel, 0, 0.0, 0).position.set(0, 0.02, 0);
    put(gj, cyl(0.035, 0.035, 0.07, 14), F.brushed, 0, 0.065, 0);
    put(gj, cyl(0.02, 0.02, 0.005, 12), F.black, 0, 0.1, 0);
  };
  sj(W / 2, -0.4, -1);
  sj(-W / 2, -0.4, 1);
  put(g, cyl(0.04, 0.04, 0.05, 12), F.black, 0.2, 0.25, -D / 2 - 0.02, PI / 2, 0, 0);
  put(g, cyl(0.02, 0.02, 0.006, 12), F.brushed, 0.2, 0.25, -D / 2 - 0.047, PI / 2, 0, 0);
};

// =============================================================================================
// EURORACK MODULES
// =============================================================================================
BUILDERS.module = (g, o) => {
  const F = o.F, K = synthKnobMats(o);
  const HP = 0.1, Hh = 2.53;
  const w1 = 12 * HP, w2 = 8 * HP, gap = 0.012;
  const wood = std('#ffffff', 0.55, 0, { map: woodTexture('#7d4c2a', '#56321a') });
  const totalW = w1 + w2 + gap;
  const x1 = -totalW / 2 + w1 / 2, x2 = totalW / 2 - w2 / 2;
  // case: cheeks + top / bottom bars + back
  const cd = 0.55;
  for (const sx of [-1, 1]) put(g, box(0.2, Hh + 0.4, cd, 0.02, 1), wood, sx * (totalW / 2 + 0.1), (Hh + 0.4) / 2, -cd / 2 + 0.05);
  put(g, box(totalW + 0.4, 0.2, cd, 0.02, 1), wood, 0, Hh + 0.3, -cd / 2 + 0.05);
  put(g, box(totalW + 0.4, 0.2, cd, 0.02, 1), wood, 0, 0.1, -cd / 2 + 0.05);
  put(g, box(totalW, Hh, 0.04), F.black, 0, 0.2 + Hh / 2, -cd + 0.07);
  put(g, box(totalW, 0.05, 0.1), F.brushed, 0, 0.2 + 0.03, -0.04);
  put(g, box(totalW, 0.05, 0.1), F.brushed, 0, 0.2 + Hh - 0.03, -0.04);
  const Y0 = 0.2;
  const makeModule = (cx, w, mat, title, build, inkc) => {
    const m = sub(g, cx, Y0 + Hh / 2, 0.0);
    put(m, box(w - 0.004, Hh, 0.035, 0.0), mat, 0, 0, -0.0);
    put(m, box(w - 0.06, Hh - 0.3, 0.34), std('#17181a', 0.7), 0, 0, -0.2);
    const pan = sub(m, 0, 0, 0.0175, PI / 2, 0, 0); // panel space: +y normal(front), local z = -world y
    pan.add(decal(w - 0.01, Hh - 0.01, (c, T) => {
      c.fillStyle = inkc; c.strokeStyle = inkc; c.lineWidth = 2;
      c.font = `900 ${T.s * 0.1}px Helvetica, Arial, sans-serif`; c.textAlign = 'center';
      fitText(c, title.toUpperCase(), T.X(0), T.Z(-Hh / 2 + 0.2), T.s * (w - 0.2), T.s * 0.1, '900');
      c.fillRect(T.X(-w / 2 + 0.08), T.Z(-Hh / 2 + 0.29), T.s * (w - 0.16), 3);
      c.font = `700 ${T.s * 0.034}px Helvetica, Arial, sans-serif`;
      build.decal(c, T);
    }, { y: 0.0012 }));
    build.parts(pan);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      put(pan, cyl(0.032, 0.032, 0.014, 14), F.steel, sx * (w / 2 - 0.07), 0.006, sy * (Hh / 2 - 0.065));
      put(pan, box(0.036, 0.004, 0.007), F.black, sx * (w / 2 - 0.07), 0.014, sy * (Hh / 2 - 0.065));
    }
    return m;
  };
  const inkA = inkOf(o.color), panelB = std('#1d1f23', 0.5, 0.3);
  const Z = (yy) => -yy; // world-up coordinate -> panel z
  const jackLab = (c, T, x, yy, text, w = 0.2) => { c.textAlign = 'center'; c.fillText(text, T.X(x), T.Z(Z(yy) + 0.095)); c.strokeRect(T.X(x - 0.08), T.Z(Z(yy) - 0.075), T.s * 0.16, T.s * 0.16); };
  // module 1: oscillator
  makeModule(x1, w1, std(o.color, 0.45, 0.2), o.label || 'VCO-1', {
    decal: (c, T) => {
      c.fillText('FREQ', T.X(0), T.Z(Z(0.62) + 0.25)); c.fillText('FINE', T.X(-0.38), T.Z(Z(0.12) + 0.14)); c.fillText('PWM', T.X(0), T.Z(Z(0.12) + 0.14)); c.fillText('SYNC', T.X(0.38), T.Z(Z(0.12) + 0.14));
      knobRing(c, T, 0, Z(0.62), 0.19, -2.35, 2.35, 13);
      for (let i = 0; i < 3; i++) knobRing(c, T, -0.38 + i * 0.38, Z(0.12), 0.08, -2.35, 2.35, 9);
      c.fillText('V/OCT', T.X(-0.38), T.Z(Z(-0.45) + 0.1)); c.fillText('FM', T.X(0), T.Z(Z(-0.45) + 0.1)); c.fillText('PWM', T.X(0.38), T.Z(Z(-0.45) + 0.1));
      c.fillText('SAW', T.X(-0.38), T.Z(Z(-0.9) + 0.1)); c.fillText('SQR', T.X(0), T.Z(Z(-0.9) + 0.1)); c.fillText('OUT', T.X(0.38), T.Z(Z(-0.9) + 0.1));
      c.fillText('SIN', T.X(-0.38), T.Z(Z(-1.05) + 0.0 + 0.05));
      c.beginPath(); c.moveTo(T.X(-0.5), T.Z(Z(-0.3))); c.lineTo(T.X(0.5), T.Z(Z(-0.3))); c.stroke();
    },
    parts: (pan) => {
      knob(o, pan, 0, Z(0.62), { r: 0.15, h: 0.11, mat: K.k, cap: K.kLight, line: K.line, style: 'skirt', angle: -0.4, y: 0.0 });
      for (let i = 0; i < 3; i++) knob(o, pan, -0.38 + i * 0.38, Z(0.12), { r: 0.065, h: 0.07, mat: K.k, cap: i === 1 ? K.kAcc : K.k, line: K.line, style: 'cap' });
      for (let i = 0; i < 3; i++) { hexJack(o, pan, -0.38 + i * 0.38, Z(-0.45), F, 0.05); hexJack(o, pan, -0.38 + i * 0.38, Z(-0.9), F, 0.05); }
      led(o, pan, 0.45, Z(-0.2), '#ff5a3c', { r: 0.02 }); led(o, pan, 0.38, Z(-0.2), '#47e07a', { r: 0.02 });
      // toggle switch
      put(pan, cyl(0.03, 0.03, 0.03, 8), F.steel, -0.38, 0.015, Z(-0.2));
      put(pan, cyl(0.012, 0.014, 0.08, 8), F.chrome, -0.38, 0.065, Z(-0.2), 0.3, 0, 0);
      for (let i = 0; i < 3; i++) hexJack(o, pan, -0.38 + i * 0.38, Z(-1.05), F, 0.05);
    },
  }, inkA);
  // module 2: envelope with sliders
  makeModule(x2, w2, std('#e8e9e6', 0.4, 0.5), 'ADSR', {
    decal: (c, T) => {
      ['A', 'D', 'S', 'R'].forEach((n, i) => c.fillText(n, T.X(-0.255 + i * 0.17), T.Z(Z(0.95) - 0.31)));
      c.fillText('GATE', T.X(-0.2), T.Z(Z(-0.5) + 0.1)); c.fillText('OUT', T.X(0.2), T.Z(Z(-0.5) + 0.1));
      c.fillText('INV', T.X(-0.2), T.Z(Z(-0.95) + 0.1)); c.fillText('EOC', T.X(0.2), T.Z(Z(-0.95) + 0.1));
      c.fillText('LEVEL', T.X(0), T.Z(Z(0.0) + 0.14)); knobRing(c, T, 0, Z(0.0), 0.08, -2.35, 2.35, 9);
    },
    parts: (pan) => {
      [0.7, 0.35, 0.55, 0.25].forEach((pos, i) => fader(o, pan, -0.255 + i * 0.17, Z(0.95) + 0.28 - 0.0 + 0.0, 0.7, F, { pos, capW: 0.1, capD: 0.06, cap: i === 0 ? K.kAcc : K.k, w: 0.03 }));
      knob(o, pan, 0, Z(0.0), { r: 0.065, h: 0.07, mat: K.k, cap: K.kAcc, line: K.line, style: 'cap' });
      for (const [x, yy] of [[-0.2, -0.5], [0.2, -0.5], [-0.2, -0.95], [0.2, -0.95]]) hexJack(o, pan, x, Z(yy), F, 0.05);
      led(o, pan, 0, Z(-0.2), '#47e07a', { r: 0.02 }); led(o, pan, 0, Z(-0.3), '#ff5a3c', { r: 0.02 });
    },
  }, '#1a1b1e');
};

// =============================================================================================
// HEADPHONES
// =============================================================================================
BUILDERS.headphones = (g, o) => {
  const F = o.F;
  const shell = phys(o.color, 0.35, 0.1, { clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const leather = std('#1b1b1d', 0.55);
  const pad = std('#222224', 0.5, 0, { bumpMap: ripstopTex(14), bumpScale: 0.4 });
  const accM = std(o.accent, 0.35, 0.2);
  const cy = 0.52, cx = 1.02;
  // headband
  const arc = (rx, ry, a0, a1, n, y0) => { const pts = []; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; pts.push(V(Math.cos(a) * rx, y0 + Math.sin(a) * ry, 0)); } return pts; };
  put(g, ribbon(arc(cx, 0.95, 0.05, PI - 0.05, 20, 1.0), 0.24, 0.07, { wdir: V(0, 0, 1), segs: 36 }), shell);
  put(g, ribbon(arc(cx - 0.1, 0.84, 0.42, PI - 0.42, 14, 0.98), 0.2, 0.08, { wdir: V(0, 0, 1), segs: 24 }), pad);
  // adjuster stems + yokes + cups
  for (const s of [-1, 1]) {
    put(g, box(0.07, 0.34, 0.1, 0.01, 1), F.brushed, s * (cx + 0.0), 0.92, 0);
    for (let i = 0; i < 4; i++) put(g, box(0.075, 0.012, 0.102, 0.002, 1), F.black, s * cx, 0.82 + i * 0.06, 0);
    // yoke ring (in yz plane)
    const yk = put(g, torus(0.55, 0.035, 22, 6, PI), F.brushed, s * (cx + 0.1), cy + 0.0, 0, 0, PI / 2, 0);
    yk.position.y = cy;
    put(g, box(0.09, 0.05, 0.12, 0.01, 1), F.brushed, s * (cx + 0.06), cy + 0.52, 0);
    // cup
    const cup = sub(g, s * cx, cy, 0, 0, 0, s > 0 ? -PI / 2 : PI / 2);
    put(cup, lathe([[0.3, 0.0], [0.46, 0.0], [0.5, 0.05], [0.5, 0.18], [0.46, 0.29], [0.36, 0.36], [0.0, 0.37]], 30), shell);
    put(cup, lathe([[0.0, 0.372], [0.3, 0.37], [0.33, 0.385], [0.31, 0.4], [0, 0.405]], 32), F.brushed);
    put(cup, torus(0.325, 0.014, 36, 6), accM, 0, 0.393, 0, PI / 2, 0, 0);
    for (let i = 0; i < 3; i++) put(cup, torus(0.07 + i * 0.07, 0.004, 28, 4), F.black, 0, 0.407, 0, PI / 2, 0, 0);
    put(cup, torus(0.38, 0.12, 14, 24), pad, 0, -0.03, 0, PI / 2, 0, 0).scale.set(1, 1, 0.85);
    put(cup, cyl(0.27, 0.27, 0.04, 28), std('#0f0f10', 0.9), 0, 0.0, 0);
    // hinge pins
    for (const sz of [-1, 1]) put(g, cyl(0.045, 0.045, 0.06, 12), F.darkMetal, s * (cx + 0.08), cy, sz * 0.55, PI / 2, 0, 0);
  }
  // cable stub
  const cb = [V(-cx - 0.2, 0.18, 0.1), V(-cx - 0.34, 0.07, 0.3), V(-cx - 0.2, 0.035, 0.55), V(-cx + 0.1, 0.035, 0.7), V(-0.2, 0.035, 0.68), V(0.1, 0.035, 0.6)];
  put(g, tube(cb, 0.024, 50, 6), F.softRubber);
  put(g, cyl(0.04, 0.03, 0.1, 10), F.black, -cx - 0.16, 0.22, 0.04, 0.3, 0, 0.4);
  put(g, cyl(0.04, 0.045, 0.16, 10), F.chrome, 0.16, 0.04, 0.6, 0, 0, PI / 2 - 0.15);
};

// =============================================================================================
// STUDIO MONITOR SPEAKER
// =============================================================================================
BUILDERS.speaker = (g, o) => {
  const F = o.F;
  const W = 1.0, H = 1.5, Dc = 1.0;
  const vinylBump = canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { c.fillStyle = Math.random() > 0.5 ? '#9a9a9a' : '#6a6a6a'; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }, { linear: true, repeat: true });
  vinylBump.repeat.set(10, 10);
  const cab = std(o.color, 0.72, 0.0, { bumpMap: vinylBump, bumpScale: 0.6 });
  const baffleM = std(tint(o.color, -0.16, 0), 0.5, 0.05);
  const ink = inkOf(tint(o.color, -0.16));
  const y0 = 0.05;
  rubberFeet(g, F, W, Dc, 0.14, 0.055);
  const cz = -0.1;
  put(g, box(W, H, Dc, 0.08, 3), cab, 0, y0 + H / 2, cz);
  // baffle plate with real openings
  const BT = 0.16, plateBack = cz + Dc / 2 - 0.02, plateFront = plateBack + BT;
  const wy = 0.64, ty = 1.22, py = 0.16;
  const shape = rrShape(W - 0.04, H - 0.04, 0.1);
  for (const [hy, hr] of [[wy, 0.33], [ty, 0.19], [py, 0.1]]) {
    const hp = new THREE.Path();
    hp.absarc(0, hy - H / 2, hr, 0, TAU, true);
    shape.holes.push(hp);
  }
  const plateGeo = new THREE.ExtrudeGeometry(shape, { depth: BT - 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 20 });
  put(g, plateGeo, baffleM, 0, y0 + H / 2, plateBack + 0.02);
  const fr = plateFront;
  // woofer
  const wf = sub(g, 0, y0 + wy, fr - 0.01, PI / 2, 0, 0);
  put(wf, torus(0.34, 0.03, 32, 8), F.darkMetal, 0, 0.0, 0, PI / 2, 0, 0);
  put(wf, torus(0.285, 0.038, 32, 8), F.rubber, 0, -0.03, 0, PI / 2, 0, 0);
  put(wf, lathe([[0.27, -0.04], [0.22, -0.08], [0.16, -0.13], [0.1, -0.15]], 32), std('#2b2d31', 0.5, 0.1, { side: THREE.DoubleSide }));
  put(wf, lathe([[0.31, -0.04], [0.3, -0.12], [0.0, -0.13]], 24), F.black);
  put(wf, new THREE.SphereGeometry(0.105, 24, 8, 0, TAU, 0, PI / 2), std(o.accent, 0.4, 0.3), 0, -0.15, 0).scale.set(1, 0.75, 1);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; put(wf, cyl(0.014, 0.014, 0.02, 8), F.steel, Math.cos(a) * 0.335, 0.0, Math.sin(a) * 0.335); }
  // tweeter
  const tw = sub(g, 0, y0 + ty, fr - 0.01, PI / 2, 0, 0);
  put(tw, torus(0.19, 0.022, 28, 8), F.darkMetal, 0, 0, 0, PI / 2, 0, 0);
  put(tw, lathe([[0.19, -0.01], [0.14, -0.04], [0.09, -0.07], [0.06, -0.08]], 28), std('#1c1d20', 0.4, 0.3, { side: THREE.DoubleSide }));
  put(tw, lathe([[0.19, -0.01], [0.18, -0.1], [0, -0.1]], 20), F.black);
  put(tw, new THREE.SphereGeometry(0.058, 20, 8, 0, TAU, 0, PI / 2), std('#e5e0d2', 0.45), 0, -0.08, 0).scale.set(1, 0.6, 1);
  // bass port
  const pt = sub(g, 0, y0 + py, fr - 0.01, PI / 2, 0, 0);
  put(pt, lathe([[0.1, 0.0], [0.095, -0.16], [0.0, -0.16]], 28), std('#0e0f11', 0.6, 0, { side: THREE.DoubleSide }));
  put(pt, torus(0.105, 0.018, 24, 8), baffleM, 0, 0.0, 0, PI / 2, 0, 0);
  // led + printed logo
  put(g, sph(0.022, 10, 8), emissive('#47ffa0', 2.2), 0.36, y0 + 0.16, fr + 0.0);
  put(g, torus(0.026, 0.006, 14, 4), F.chrome, 0.36, y0 + 0.16, fr + 0.0);
  const lg = canvasTex(512, 128, (c, w, h) => {
    c.fillStyle = ink; c.textAlign = 'center';
    fitText(c, (o.label || 'STUDIO 5').toUpperCase(), w / 2, h * 0.45, w - 40, 70, '800');
    c.font = '600 22px Helvetica, Arial, sans-serif'; c.fillText('ACTIVE NEARFIELD MONITOR', w / 2, h * 0.82);
  });
  put(g, new THREE.PlaneGeometry(0.4, 0.1), new THREE.MeshStandardMaterial({ map: lg, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), -0.25, y0 + 0.17, fr + 0.0015);
};

// =============================================================================================
// PATCH CABLES
// =============================================================================================
BUILDERS.cables = (g, o) => {
  const F = o.F;
  const cols = [o.color, o.accent, tint(o.color, 0.06, 0.0, 0.35)];
  const plug = (parent, pos, dir, col) => {
    const p = sub(parent, pos.x, pos.y, pos.z);
    p.quaternion.setFromUnitVectors(V(0, 1, 0), dir.clone().normalize());
    put(p, lathe([[0.034, 0.0], [0.04, 0.05], [0.065, 0.2]], 12), std(col, 0.55));
    put(p, cyl(0.066, 0.066, 0.3, 14), F.chrome, 0, 0.35, 0);
    put(p, cyl(0.07, 0.07, 0.05, 14), std(col, 0.45), 0, 0.22, 0);
    put(p, cyl(0.07, 0.07, 0.025, 14), F.black, 0, 0.505, 0);
    put(p, cyl(0.036, 0.04, 0.14, 12), F.steel, 0, 0.59, 0);
    put(p, sph(0.036, 10, 6), F.steel, 0, 0.66, 0);
    put(p, cyl(0.041, 0.041, 0.012, 12), F.black, 0, 0.56, 0);
  };
  const coil = (cx, cy, cz, R, turns, pitch, col, ry, tiltX, tiltZ, a0, a1extra) => {
    const gr = sub(g, cx, cy, cz, tiltX, ry, tiltZ);
    const pts = [];
    const total = turns * TAU + a1extra;
    const n = Math.round(turns * 13);
    const H = (a) => V(Math.cos(a0 + a) * R, (a / TAU) * pitch, Math.sin(a0 + a) * R);
    const tan = (a) => V(-Math.sin(a0 + a), 0, Math.cos(a0 + a));
    const t0 = tan(0), t1 = tan(total);
    const h0 = H(0), h1 = H(total);
    pts.push(h0.clone().addScaledVector(t0, -0.5).add(V(0, -0.0, 0)));
    pts.push(h0.clone().addScaledVector(t0, -0.2));
    for (let i = 0; i <= n; i++) pts.push(H((i / n) * total));
    pts.push(h1.clone().addScaledVector(t1, 0.2));
    pts.push(h1.clone().addScaledVector(t1, 0.5));
    put(gr, tube(pts, 0.04, pts.length * 2, 6), std(col, 0.55));
    plug(gr, pts[0].clone().addScaledVector(t0, -0.0), t0.clone().negate(), col);
    plug(gr, pts[pts.length - 1].clone(), t1, col);
    // tie
    const tp = [];
    const tc = H(2 * TAU + 0.0);
    const rad = V(Math.cos(a0 + 2 * TAU), 0, Math.sin(a0 + 2 * TAU));
    const tcn = tc.clone();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      tp.push(tcn.clone().addScaledVector(rad, Math.cos(a) * (turns * pitch * 0.14 + 0.07)).add(V(0, Math.sin(a) * (turns * pitch * 0.5 + 0.05) + turns * pitch * 0.5 - 0.0 - turns * pitch * 0.45, 0)));
    }
    put(gr, ribbon(tp, 0.08, 0.016, { closed: true, wdir: tan(2 * TAU), segs: 30 }), std('#17181a', 0.8));
    return gr;
  };
  coil(0, 0.045, 0, 0.64, 4, 0.1, cols[0], 0, 0, 0, 0.3, PI);
  coil(0.02, 0.5, 0.0, 0.6, 4, 0.1, cols[1], 0.9, 0.0, 0, 2.2, PI);
  coil(-0.03, 0.95, 0.0, 0.56, 4, 0.1, cols[2], 1.8, 0.0, 0, 4.2, PI);
};

// =============================================================================================
// MIXER
// =============================================================================================
BUILDERS.mixer = (g, o) => {
  const F = o.F, K = synthKnobMats(o);
  const W = 2.5, D = 1.8, hF = 0.2, hB = 0.38;
  const body = std(o.color, 0.5, 0.15);
  const ink = inkOf(o.color);
  const lift = 0.03;
  const { pg } = slantedBody(g, body, W, D, hF, hB, 0, lift);
  rubberFeet(g, F, W, D, 0.14, 0.05);
  const wood = std('#ffffff', 0.55, 0, { map: woodTexture('#7d4c2a', '#56321a') });
  const ch = sideExtrude([[-D / 2 - 0.01, 0], [D / 2 + 0.01, 0], [D / 2 + 0.01, hF + 0.02], [-D / 2 - 0.01, hB + 0.02]], 0.12, 0.02);
  for (const sx of [-1, 1]) put(g, ch, wood, sx * (W / 2 + 0.06), lift, 0);
  const L = Math.sqrt(D * D + (hB - hF) ** 2);
  const xs = Array.from({ length: 6 }, (_, i) => -1.0 + i * 0.255);
  const eqRows = [[-0.52, 'HI'], [-0.36, 'MID'], [-0.2, 'LOW']];
  pg.add(decal(W - 0.06, L - 0.06, (c, T) => {
    c.fillStyle = ink; c.strokeStyle = ink; c.lineWidth = 1.5;
    c.font = `700 ${T.s * 0.028}px Helvetica, Arial, sans-serif`; c.textAlign = 'center';
    xs.forEach((x, i) => {
      c.fillText('GAIN', T.X(x), T.Z(-0.69 - 0.075)); knobRing(c, T, x, -0.69, 0.052, -2.35, 2.35, 7);
      c.fillText('PAN', T.X(x), T.Z(0.0 + 0.075)); knobRing(c, T, x, 0.0 - 0.0, 0.052, -2.35, 2.35, 7);
      eqRows.forEach(([z, n]) => knobRing(c, T, x, z, 0.052, -2.35, 2.35, 7));
      c.fillText(String(i + 1), T.X(x), T.Z(0.15)); 
      c.globalAlpha = 0.35; c.beginPath(); c.moveTo(T.X(x + 0.127), T.Z(-0.78)); c.lineTo(T.X(x + 0.127), T.Z(0.82)); c.stroke(); c.globalAlpha = 1;
    });
    c.textAlign = 'right';
    c.fillText('HI', T.X(-1.14), T.Z(-0.5)); c.fillText('MID', T.X(-1.14), T.Z(-0.34)); c.fillText('LOW', T.X(-1.14), T.Z(-0.18));
    c.textAlign = 'center';
    c.fillText('L', T.X(0.88), T.Z(0.2)); c.fillText('R', T.X(1.05), T.Z(0.2)); c.fillText('MASTER', T.X(0.96), T.Z(0.84));
    c.textAlign = 'left';
    c.font = `800 ${T.s * 0.06}px Helvetica, Arial, sans-serif`;
    c.fillText((o.label || 'DESK MIX 6').toUpperCase(), T.X(0.7), T.Z(-0.74));
    c.fillStyle = css(o.accent); c.fillRect(T.X(0.7), T.Z(-0.71), T.s * 0.5, T.s * 0.01);
  }, { y: 0.002 }));
  xs.forEach((x, i) => {
    knob(o, pg, x, -0.69, { r: 0.052, h: 0.055, mat: K.k, cap: K.kAcc, line: K.line, style: 'cap', angle: 0.3 + i * 0.2 });
    eqRows.forEach(([z], r) => knob(o, pg, x, z, { r: 0.05, h: 0.05, mat: K.k, cap: r === 0 ? K.kCol : r === 1 ? K.kLight : K.kCol, line: K.line, style: 'cap', angle: 0.2 * (r + i) - 0.5 }));
    knob(o, pg, x, 0.0, { r: 0.05, h: 0.05, mat: K.kLight, cap: K.kLight, line: K.lineDark, style: 'cap', angle: 0.1 * i - 0.3 });
    pushButton(o, pg, x, 0.22, 0.1, 0.06, i % 2 ? K.kAcc : K.kLight);
    led(o, pg, x, 0.31, i === 2 ? '#ff4433' : '#47e07a', { r: 0.014 });
    fader(o, pg, x, 0.55, 0.5, F, { pos: [0.7, 0.55, 0.8, 0.4, 0.6, 0.75][i], capW: 0.09, capD: 0.06, cap: i % 3 === 0 ? K.kAcc : K.k });
  });
  // master
  for (const [x, p] of [[0.88, 0.7], [1.05, 0.7]]) {
    fader(o, pg, x, 0.55, 0.5, F, { pos: p, capW: 0.1, capD: 0.065, cap: K.kAcc });
    for (let k = 0; k < 9; k++) led(o, pg, x, -0.55 + k * 0.077, k > 6 ? '#ff4433' : k > 4 ? '#ffc233' : '#47e07a', { r: 0.017, i: k < 6 ? 2.4 : 0.8 });
  }
  knob(o, pg, 0.96, -0.1 - 0.0, { r: 0.075, h: 0.075, mat: K.k, cap: K.kAcc, line: K.line, style: 'skirt', angle: 0.7 });
  knob(o, pg, 1.17, 0.05, { r: 0.045, h: 0.05, mat: K.kLight, line: K.lineDark, style: 'cap' });
  // headphone socket on the front edge
  const fj = sub(g, 1.1, lift + hF * 0.55, D / 2);
  put(fj, cyl(0.035, 0.035, 0.04, 12), F.steel, 0, 0, 0.012, PI / 2, 0, 0);
};

// @@NEXT@@
