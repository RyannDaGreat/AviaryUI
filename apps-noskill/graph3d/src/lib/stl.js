// Binary STL export with triangle clipping against an axis-aligned box.

/**
 * meshes: [{positions: Float32Array (data space), index: Uint32Array}]
 * map(x,y,z) -> [X,Y,Z] converts data space to the exported space (before scaling)
 * box: [x0,x1,y0,y1,z0,z1] in exported space (clip volume)
 */
export function buildStl(meshes, map, box, sizeMm, name = 'Penguin Graph 3D') {
  const tris = [];
  const poly = [];
  const tmp = [];
  const clipPoly = (verts) => {
    let cur = verts;
    for (let k = 0; k < 3; k++) {
      for (let side = 0; side < 2; side++) {
        const lim = box[k * 2 + side];
        const sgn = side === 0 ? 1 : -1; // keep v[k]*sgn >= lim*sgn
        const out = [];
        for (let i = 0; i < cur.length; i++) {
          const a = cur[i], b = cur[(i + 1) % cur.length];
          const da = (a[k] - lim) * sgn, db = (b[k] - lim) * sgn;
          if (da >= 0) out.push(a);
          if ((da >= 0) !== (db >= 0)) {
            const t = da / (da - db);
            out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
          }
        }
        cur = out;
        if (cur.length < 3) return null;
      }
    }
    return cur;
  };
  for (const m of meshes) {
    const P = m.positions, I = m.index;
    const mapped = new Float64Array(P.length);
    for (let i = 0; i < P.length; i += 3) {
      const d = map(P[i], P[i + 1], P[i + 2]);
      mapped[i] = d[0]; mapped[i + 1] = d[1]; mapped[i + 2] = d[2];
    }
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      let inside = true;
      const va = [mapped[a], mapped[a + 1], mapped[a + 2]], vb = [mapped[b], mapped[b + 1], mapped[b + 2]], vc = [mapped[c], mapped[c + 1], mapped[c + 2]];
      for (let k = 0; k < 3 && inside; k++) {
        const lo = box[k * 2], hi = box[k * 2 + 1];
        if (va[k] < lo || va[k] > hi || vb[k] < lo || vb[k] > hi || vc[k] < lo || vc[k] > hi) inside = false;
      }
      if (inside) { tris.push(va, vb, vc); continue; }
      poly.length = 0; tmp.length = 0;
      const cp = clipPoly([va, vb, vc]);
      if (!cp) continue;
      for (let i = 1; i + 1 < cp.length; i++) tris.push(cp[0], cp[i], cp[i + 1]);
    }
  }
  if (!tris.length) return null;
  // bounding box -> scale so the largest side equals sizeMm; sit on z = 0
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const v of tris) for (let k = 0; k < 3; k++) { if (v[k] < mn[k]) mn[k] = v[k]; if (v[k] > mx[k]) mx[k] = v[k]; }
  const size = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) || 1;
  const sc = sizeMm / size;
  const cx = (mn[0] + mx[0]) / 2, cy = (mn[1] + mx[1]) / 2;
  const n = tris.length / 3;
  const buf = new ArrayBuffer(84 + n * 50);
  const dv = new DataView(buf);
  const hdr = new TextEncoder().encode(name.slice(0, 79));
  new Uint8Array(buf, 0, 80).set(hdr);
  dv.setUint32(80, n, true);
  let o = 84, written = 0;
  for (let i = 0; i < tris.length; i += 3) {
    const v = [0, 1, 2].map((q) => [(tris[i + q][0] - cx) * sc, (tris[i + q][1] - cy) * sc, (tris[i + q][2] - mn[2]) * sc]);
    const ux = v[1][0] - v[0][0], uy = v[1][1] - v[0][1], uz = v[1][2] - v[0][2];
    const wx = v[2][0] - v[0][0], wy = v[2][1] - v[0][1], wz = v[2][2] - v[0][2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const l = Math.hypot(nx, ny, nz);
    if (!(l > 1e-12)) { continue; } // skip degenerate
    nx /= l; ny /= l; nz /= l;
    dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true);
    o += 12;
    for (let q = 0; q < 3; q++) { dv.setFloat32(o, v[q][0], true); dv.setFloat32(o + 4, v[q][1], true); dv.setFloat32(o + 8, v[q][2], true); o += 12; }
    dv.setUint16(o, 0, true); o += 2;
    written++;
  }
  dv.setUint32(80, written, true);
  return { blob: new Blob([buf.slice(0, 84 + written * 50)], { type: 'model/stl' }), triangles: written, size: [(mx[0] - mn[0]) * sc, (mx[1] - mn[1]) * sc, (mx[2] - mn[2]) * sc] };
}
