// Mesh analysis: planar face clusters, sharp edges, edge chains, smooth normals. Pure JS.
const CREASE = (35 * Math.PI) / 180;
const COS_CREASE = Math.cos(CREASE);

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/**
 * @param positions Float32Array xyz (shared vertices)
 * @param indices Uint32Array
 * returns { nTri, triNormals, triFace:Int32Array, faces:[{id,tris,normal,d,centroid,area}], smoothNormals:Float32Array (non-indexed, 9 per tri),
 *           flatPositions:Float32Array (non-indexed), edges:[{a,b,...}], chains:[...], edgeLines:Float32Array }
 */
export function analyzeMesh(positions, indices) {
  const nTri = indices.length / 3;
  const P = (i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
  const triN = new Float32Array(nTri * 3);
  const triA = new Float32Array(nTri);
  for (let t = 0; t < nTri; t++) {
    const a = P(indices[t * 3]), b = P(indices[t * 3 + 1]), c = P(indices[t * 3 + 2]);
    const n = cross(sub(b, a), sub(c, a));
    const l = len(n);
    triA[t] = l / 2;
    if (l > 1e-20) { triN[t * 3] = n[0] / l; triN[t * 3 + 1] = n[1] / l; triN[t * 3 + 2] = n[2] / l; }
  }
  // edge -> tris
  const emap = new Map();
  const NV = positions.length / 3;
  for (let t = 0; t < nTri; t++) {
    for (let k = 0; k < 3; k++) {
      const a = indices[t * 3 + k], b = indices[t * 3 + ((k + 1) % 3)];
      const key = a < b ? a * NV + b : b * NV + a;
      let e = emap.get(key);
      if (!e) { e = { a: Math.min(a, b), b: Math.max(a, b), tris: [] }; emap.set(key, e); }
      e.tris.push(t);
    }
  }
  const nbrs = Array.from({ length: nTri }, () => []);
  for (const e of emap.values()) {
    if (e.tris.length === 2) { nbrs[e.tris[0]].push(e.tris[1]); nbrs[e.tris[1]].push(e.tris[0]); }
  }
  const nd = (t) => [triN[t * 3], triN[t * 3 + 1], triN[t * 3 + 2]];
  // planar clusters
  const triFace = new Int32Array(nTri).fill(-1);
  const faces = [];
  for (let s = 0; s < nTri; s++) {
    if (triFace[s] >= 0) continue;
    const id = faces.length;
    const sn = nd(s);
    const stack = [s];
    triFace[s] = id;
    const tris = [];
    while (stack.length) {
      const t = stack.pop();
      tris.push(t);
      for (const u of nbrs[t]) {
        if (triFace[u] >= 0) continue;
        if (dot(nd(u), sn) > 0.99996) { triFace[u] = id; stack.push(u); }
      }
    }
    let area = 0;
    const cen = [0, 0, 0];
    for (const t of tris) {
      area += triA[t];
      for (let k = 0; k < 3; k++) {
        const p = P(indices[t * 3 + k]);
        cen[0] += (p[0] * triA[t]) / 3; cen[1] += (p[1] * triA[t]) / 3; cen[2] += (p[2] * triA[t]) / 3;
      }
    }
    if (area > 0) { cen[0] /= area; cen[1] /= area; cen[2] /= area; }
    faces.push({ id, tris, normal: sn, centroid: cen, d: dot(sn, cen), area });
  }
  // sharp edges
  const sharp = [];
  for (const e of emap.values()) {
    if (e.tris.length !== 2) continue;
    const d = dot(nd(e.tris[0]), nd(e.tris[1]));
    if (d < COS_CREASE) sharp.push(e);
  }
  // normals: smooth with crease (area weighted, per vertex per triangle corner)
  const vTris = Array.from({ length: NV }, () => []);
  for (let t = 0; t < nTri; t++) for (let k = 0; k < 3; k++) vTris[indices[t * 3 + k]].push(t);
  const flatPositions = new Float32Array(nTri * 9);
  const smoothNormals = new Float32Array(nTri * 9);
  for (let t = 0; t < nTri; t++) {
    const nt = nd(t);
    for (let k = 0; k < 3; k++) {
      const v = indices[t * 3 + k];
      flatPositions[t * 9 + k * 3] = positions[v * 3];
      flatPositions[t * 9 + k * 3 + 1] = positions[v * 3 + 1];
      flatPositions[t * 9 + k * 3 + 2] = positions[v * 3 + 2];
      let nx = 0, ny = 0, nz = 0;
      for (const u of vTris[v]) {
        const nu = nd(u);
        if (dot(nu, nt) >= COS_CREASE) { nx += nu[0] * triA[u]; ny += nu[1] * triA[u]; nz += nu[2] * triA[u]; }
      }
      const l = Math.hypot(nx, ny, nz) || 1;
      smoothNormals[t * 9 + k * 3] = nx / l; smoothNormals[t * 9 + k * 3 + 1] = ny / l; smoothNormals[t * 9 + k * 3 + 2] = nz / l;
    }
  }
  // edge geometry for sharp edges, with in-face vectors
  const sedges = [];
  const edgeLines = new Float32Array(sharp.length * 6);
  sharp.forEach((e, i) => {
    const pa = P(e.a), pb = P(e.b);
    edgeLines.set([...pa, ...pb], i * 6);
    const t = norm(sub(pb, pa));
    const faceInfo = e.tris.map((tr) => {
      // opposite vertex
      let opp = -1;
      for (let k = 0; k < 3; k++) { const v = indices[tr * 3 + k]; if (v !== e.a && v !== e.b) opp = v; }
      const po = P(opp);
      const m = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2];
      let w = sub(po, m);
      const dt = dot(w, t);
      w = norm([w[0] - t[0] * dt, w[1] - t[1] * dt, w[2] - t[2] * dt]);
      return { n: nd(tr), inn: w, tri: tr };
    });
    sedges.push({ i, a: e.a, b: e.b, pa, pb, t, f: faceInfo });
  });
  const chains = buildChains(sedges, P);
  return { nTri, triNormals: triN, triFace, faces, flatPositions, smoothNormals, edgeLines, sedges, chains };
}

function buildChains(sedges, P) {
  const vmap = new Map();
  for (const e of sedges) {
    for (const v of [e.a, e.b]) {
      if (!vmap.has(v)) vmap.set(v, []);
      vmap.get(v).push(e);
    }
  }
  const used = new Set();
  const chains = [];
  const other = (e, v) => (e.a === v ? e.b : e.a);
  const dirFrom = (e, v) => (e.a === v ? e.t : [-e.t[0], -e.t[1], -e.t[2]]); // direction leaving v along e
  const cont = (e, v) => {
    // next edge continuing through v (not e) if exactly two sharp edges meet and turn is gentle
    const list = vmap.get(v);
    if (list.length !== 2) return null;
    const nx = list[0] === e ? list[1] : list[0];
    if (used.has(nx) && nx !== null) return nx;
    const d1 = dirFrom(e, v), d2 = dirFrom(nx, v);
    if (-dot(d1, d2) < Math.cos((45 * Math.PI) / 180)) return null;
    return nx;
  };
  for (const e0 of sedges) {
    if (used.has(e0)) continue;
    used.add(e0);
    // extend forward from b, backward from a
    const fwd = [{ e: e0, from: e0.a, to: e0.b }];
    let cur = e0, v = e0.b, closed = false;
    for (;;) {
      const nx = cont(cur, v);
      if (!nx) break;
      if (nx === e0) { closed = true; break; }
      if (used.has(nx)) break;
      used.add(nx);
      fwd.push({ e: nx, from: v, to: other(nx, v) });
      v = other(nx, v);
      cur = nx;
    }
    let back = [];
    if (!closed) {
      cur = e0; v = e0.a;
      for (;;) {
        const nx = cont(cur, v);
        if (!nx || used.has(nx)) break;
        used.add(nx);
        back.push({ e: nx, from: other(nx, v), to: v });
        v = other(nx, v);
        cur = nx;
      }
    }
    const segs = back.reverse().concat(fwd);
    const verts = [segs[0].from, ...segs.map((s) => s.to)];
    if (closed) verts.pop();
    const pts = verts.map((i) => P(i));
    // per-segment frames
    const segInfo = segs.map((s) => {
      const t = norm(sub(P(s.to), P(s.from)));
      const [fa, fb] = s.e.f;
      const nSum = norm([fa.n[0] + fb.n[0], fa.n[1] + fb.n[1], fa.n[2] + fb.n[2]]);
      const side = cross(t, nSum);
      let f1 = fa, f2 = fb;
      if (dot(fa.inn, side) < dot(fb.inn, side)) { f1 = fb; f2 = fa; }
      return { t, n1: f1.n, n2: f2.n, in1: f1.inn, in2: f2.inn, w: nSum };
    });
    let L = 0;
    const cum = [0];
    const nseg = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < nseg; i++) { L += len(sub(pts[(i + 1) % pts.length], pts[i])); cum.push(L); }
    const at = (f) => {
      const target = L * f;
      for (let i = 0; i < nseg; i++) {
        if (cum[i + 1] >= target) {
          const u = (target - cum[i]) / (cum[i + 1] - cum[i] || 1);
          const a = pts[i], b = pts[(i + 1) % pts.length];
          return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
        }
      }
      return pts[pts.length - 1];
    };
    // convexity from first segment
    const s0 = segInfo[0];
    const convex = dot(s0.n2, s0.in1) < 0;
    let pp = at(0.5), qq = at(0.25), q2 = at(0.75);
    if (closed) {
      const c = [0, 0, 0];
      for (const p of pts) { c[0] += p[0] / pts.length; c[1] += p[1] / pts.length; c[2] += p[2] / pts.length; }
      pp = c; qq = c; q2 = c;
    }
    chains.push({ id: chains.length, pts, closed, segInfo, len: L, p: pp, q: qq, q2, convex, straight: segs.length === 1 });
  }
  return chains;
}

/** Find chain matching stored edge ref {p,q,len}; returns chain or null */
export function matchChain(chains, ref, tolBase = 2) {
  let best = null, bs = Infinity;
  for (const c of chains) {
    const s = len(sub(c.p, ref.p)) + Math.min(len(sub(c.q, ref.q)), len(sub(c.q2, ref.q))) + (c.closed ? Math.abs(c.len - (ref.len || c.len)) : 0);
    if (s < bs) { bs = s; best = c; }
  }
  const tol = tolBase + 0.08 * (ref.len || 0);
  return best && bs < tol * 2 ? best : null;
}
