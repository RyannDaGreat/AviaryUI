// Fillet / chamfer cutter generation: sweeps a 2D cross-section along a sharp-edge chain.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function avgFrame(A, B) {
  const t = norm(add(A.t, B.t));
  const n1 = norm(add(A.n1, B.n1)), n2 = norm(add(A.n2, B.n2));
  const ortho = (v) => norm(sub(v, mul(t, dot(v, t))));
  const in1 = ortho(add(A.in1, B.in1)), in2 = ortho(add(A.in2, B.in2));
  return { t, n1, n2, in1, in2 };
}

function ringFor(v, f, size, mode, convex, segsPerArc) {
  const cosPhi = Math.max(-1, Math.min(1, dot(f.in1, f.in2)));
  const phi = Math.acos(cosPhi);
  if (phi < 0.05 || phi > Math.PI - 0.05) return null;
  const half = phi / 2;
  const L = mode === 'chamfer' ? size : size / Math.tan(half);
  const w = norm(add(f.n1, f.n2));
  const ext = Math.max(L, size) * 1.0 + 0.05;
  const apex = convex ? add(v, mul(w, ext)) : sub(v, mul(w, ext));
  const A = add(v, mul(f.in1, L)), B = add(v, mul(f.in2, L));
  const poly = [];
  if (mode === 'chamfer') {
    poly.push(A, B);
  } else {
    const bis = norm(add(f.in1, f.in2));
    const C = add(v, mul(bis, size / Math.sin(half)));
    const uA = mul(sub(A, C), 1 / size), uB = mul(sub(B, C), 1 / size);
    const ang = Math.acos(Math.max(-1, Math.min(1, dot(uA, uB))));
    const K = Math.max(3, Math.ceil(((ang * 180) / Math.PI) / 11));
    for (let j = 0; j <= K; j++) {
      const s = j / K;
      const sa = Math.sin((1 - s) * ang) / Math.sin(ang), sb = Math.sin(s * ang) / Math.sin(ang);
      const u = add(mul(uA, sa), mul(uB, sb));
      poly.push(add(C, mul(u, size)));
    }
  }
  poly.push(apex);
  return poly;
}

/** Build cutter mesh data {verts:Float32Array, tris:Uint32Array, add:boolean} for a chain, or null */
export function edgeToolMesh(chain, size, mode) {
  const n = chain.pts.length;
  const nseg = chain.segInfo.length;
  const rings = [];
  const frames = [];
  for (let i = 0; i < n; i++) {
    let f;
    if (chain.closed) f = avgFrame(chain.segInfo[(i - 1 + nseg) % nseg], chain.segInfo[i % nseg]);
    else if (i === 0) f = avgFrame(chain.segInfo[0], chain.segInfo[0]);
    else if (i === n - 1) f = avgFrame(chain.segInfo[nseg - 1], chain.segInfo[nseg - 1]);
    else f = avgFrame(chain.segInfo[i - 1], chain.segInfo[i]);
    frames.push(f);
  }
  const convex = chain.convex;
  const extEnd = Math.max(0.05, size * 0.25);
  for (let i = 0; i < n; i++) {
    let v = chain.pts[i];
    if (!chain.closed && i === 0) v = sub(v, mul(frames[i].t, extEnd));
    if (!chain.closed && i === n - 1) v = add(v, mul(frames[i].t, extEnd));
    const ring = ringFor(v, frames[i], size, mode, convex, 6);
    if (!ring) return null;
    rings.push(ring);
  }
  const k = rings[0].length;
  if (rings.some((r) => r.length !== k)) return null;
  const R = rings.length;
  const verts = new Float32Array(R * k * 3);
  rings.forEach((ring, r) => ring.forEach((p, j) => verts.set(p, (r * k + j) * 3)));
  const tris = [];
  const idx = (r, j) => r * k + (((j % k) + k) % k);
  const lastR = chain.closed ? R : R - 1;
  for (let r = 0; r < lastR; r++) {
    const r2 = (r + 1) % R;
    for (let j = 0; j < k; j++) {
      tris.push(idx(r, j), idx(r, j + 1), idx(r2, j + 1));
      tris.push(idx(r, j), idx(r2, j + 1), idx(r2, j));
    }
  }
  if (!chain.closed) {
    const apex = k - 1;
    for (let j = 0; j < k - 2; j++) {
      tris.push(idx(0, apex), idx(0, j + 1), idx(0, j));
      tris.push(idx(R - 1, apex), idx(R - 1, j), idx(R - 1, j + 1));
    }
  }
  // orientation by signed volume
  let vol = 0;
  const g = (i) => [verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]];
  for (let t = 0; t < tris.length; t += 3) vol += dot(g(tris[t]), cross(g(tris[t + 1]), g(tris[t + 2]))) / 6;
  if (vol < 0) for (let t = 0; t < tris.length; t += 3) { const x = tris[t + 1]; tris[t + 1] = tris[t + 2]; tris[t + 2] = x; }
  return { verts, tris: new Uint32Array(tris), add: !convex };
}
