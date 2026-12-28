// Marching cubes with a lookup table generated at start-up (topologically consistent: faces are
// triangulated by a rule that depends only on the face's corner signs, so the mesh is watertight).
// Pure module: also used inside the worker.

const EDGES = [];
for (let a = 0; a < 8; a++) for (let ax = 0; ax < 3; ax++) if (!((a >> ax) & 1)) EDGES.push([a, a | (1 << ax), ax]);
const EDGE_OF = new Map();
EDGES.forEach(([a, b], i) => { EDGE_OF.set(a * 8 + b, i); EDGE_OF.set(b * 8 + a, i); });

const FACES = [];
for (let ax = 0; ax < 3; ax++) {
  for (let side = 0; side < 2; side++) {
    const p = (ax + 1) % 3, q = (ax + 2) % 3;
    FACES.push([[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => (side << ax) | (a << p) | (b << q)));
  }
}

function buildTable() {
  const table = new Array(256);
  for (let mask = 0; mask < 256; mask++) {
    const inside = (c) => (mask >> c) & 1;
    const adj = new Map();
    const link = (a, b) => {
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a).push(b); adj.get(b).push(a);
    };
    for (const cyc of FACES) {
      const es = [], cross = [];
      for (let k = 0; k < 4; k++) {
        const c0 = cyc[k], c1 = cyc[(k + 1) % 4];
        es.push(EDGE_OF.get(c0 * 8 + c1));
        cross.push(inside(c0) !== inside(c1));
      }
      const n = cross.filter(Boolean).length;
      if (n === 2) {
        const [e0, e1] = es.filter((_, k) => cross[k]);
        link(e0, e1);
      } else if (n === 4) {
        for (let k = 0; k < 4; k++) if (inside(cyc[k])) link(es[(k + 3) % 4], es[k]);
      }
    }
    const tris = [];
    const seen = new Set();
    for (const start of adj.keys()) {
      if (seen.has(start)) continue;
      const loop = [];
      let prev = -1, cur = start;
      for (;;) {
        loop.push(cur); seen.add(cur);
        const nb = adj.get(cur);
        const nxt = nb[0] !== prev ? nb[0] : nb[1];
        prev = cur; cur = nxt;
        if (cur === start || loop.length > 14) break;
      }
      for (let i = 1; i + 1 < loop.length; i++) tris.push(loop[0], loop[i], loop[i + 1]);
    }
    table[mask] = tris;
  }
  return table;
}

let TABLE = null;
const CORNER_OFF = [];
for (let c = 0; c < 8; c++) CORNER_OFF.push([c & 1, (c >> 1) & 1, (c >> 2) & 1]);

/**
 * field: Float32Array of (nx+1)*(ny+1)*(nz+1) samples, index = i + (nx+1)*(j + (ny+1)*k)
 * box: [x0,x1,y0,y1,z0,z1]
 * returns { positions, normals, index } (typed arrays; mesh winding agrees with +gradient normals)
 */
export function marchingCubes(field, nx, ny, nz, box) {
  if (!TABLE) TABLE = buildTable();
  const sx = nx + 1, sy = ny + 1;
  const npts = sx * sy * (nz + 1);
  const dx = (box[1] - box[0]) / nx, dy = (box[3] - box[2]) / ny, dz = (box[5] - box[4]) / nz;
  const cache = new Int32Array(npts * 3).fill(-1);
  const pos = [];
  const nor = [];
  const idxOut = [];
  const cv = new Float64Array(8);
  const cp = new Int32Array(8);

  const grad = (i, j, k, out) => {
    const im = i > 0 ? i - 1 : i, ip = i < nx ? i + 1 : i;
    const jm = j > 0 ? j - 1 : j, jp = j < ny ? j + 1 : j;
    const km = k > 0 ? k - 1 : k, kp = k < nz ? k + 1 : k;
    out[0] = (field[ip + sx * (j + sy * k)] - field[im + sx * (j + sy * k)]) / ((ip - im) * dx || 1);
    out[1] = (field[i + sx * (jp + sy * k)] - field[i + sx * (jm + sy * k)]) / ((jp - jm) * dy || 1);
    out[2] = (field[i + sx * (j + sy * kp)] - field[i + sx * (j + sy * km)]) / ((kp - km) * dz || 1);
  };
  const g0 = [0, 0, 0], g1 = [0, 0, 0];

  const vertexFor = (e, ci, cj, ck) => {
    const [a, b, ax] = EDGES[e];
    const oa = CORNER_OFF[a];
    const i = ci + oa[0], j = cj + oa[1], k = ck + oa[2];
    const lat = i + sx * (j + sy * k);
    const key = lat * 3 + ax;
    let v = cache[key];
    if (v >= 0) return v;
    const i2 = i + (ax === 0 ? 1 : 0), j2 = j + (ax === 1 ? 1 : 0), k2 = k + (ax === 2 ? 1 : 0);
    const f0 = field[lat], f1 = field[i2 + sx * (j2 + sy * k2)];
    let t = f0 / (f0 - f1);
    if (!(t >= 0)) t = 0; else if (t > 1) t = 1;
    pos.push(box[0] + (i + (ax === 0 ? t : 0)) * dx, box[2] + (j + (ax === 1 ? t : 0)) * dy, box[4] + (k + (ax === 2 ? t : 0)) * dz);
    grad(i, j, k, g0); grad(i2, j2, k2, g1);
    let nxv = g0[0] + (g1[0] - g0[0]) * t, nyv = g0[1] + (g1[1] - g0[1]) * t, nzv = g0[2] + (g1[2] - g0[2]) * t;
    const l = Math.hypot(nxv, nyv, nzv) || 1;
    nor.push(nxv / l, nyv / l, nzv / l);
    v = pos.length / 3 - 1;
    cache[key] = v;
    return v;
  };

  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        let mask = 0, bad = false;
        for (let c = 0; c < 8; c++) {
          const o = CORNER_OFF[c];
          const p = i + o[0] + sx * (j + o[1] + sy * (k + o[2]));
          const v = field[p];
          if (v !== v) { bad = true; break; }
          cv[c] = v; cp[c] = p;
          if (v < 0) mask |= 1 << c;
        }
        if (bad || mask === 0 || mask === 255) continue;
        const tris = TABLE[mask];
        for (let t = 0; t < tris.length; t += 3) {
          const a = vertexFor(tris[t], i, j, k), b = vertexFor(tris[t + 1], i, j, k), c = vertexFor(tris[t + 2], i, j, k);
          // orient to agree with gradient normals
          const ax = pos[b * 3] - pos[a * 3], ay = pos[b * 3 + 1] - pos[a * 3 + 1], az = pos[b * 3 + 2] - pos[a * 3 + 2];
          const bx = pos[c * 3] - pos[a * 3], by = pos[c * 3 + 1] - pos[a * 3 + 1], bz = pos[c * 3 + 2] - pos[a * 3 + 2];
          const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
          const dot = cx * (nor[a * 3] + nor[b * 3] + nor[c * 3]) + cy * (nor[a * 3 + 1] + nor[b * 3 + 1] + nor[c * 3 + 1]) + cz * (nor[a * 3 + 2] + nor[b * 3 + 2] + nor[c * 3 + 2]);
          if (dot === 0 && cx === 0 && cy === 0 && cz === 0) continue; // degenerate
          if (dot >= 0) idxOut.push(a, b, c); else idxOut.push(a, c, b);
        }
      }
    }
  }
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(nor),
    index: new Uint32Array(idxOut),
  };
}
