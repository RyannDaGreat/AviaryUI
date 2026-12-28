// Builds three.js objects (meshes, lines, instanced spheres/arrows) from geometry data + row style.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { colorValues, valuesRange, applyColormap, contourLevels, contourSegments } from './geom.js';
import { getLut, sampleLinear } from './colors.js';
import { fmtNum } from './expr.js';

const AXIS_CLIP = { z: 'z', x: 'x', y: 'y' };

function solidColors(n, color) {
  const c = new THREE.Color(color);
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  return a;
}

function vertexColors(data, st, bounds) {
  const n = data.positions.length / 3;
  const values = colorValues(data, st.cmode, st.colorFn, bounds);
  if (!values) return { colors: solidColors(n, st.color), values: null, range: null };
  const range = valuesRange(values, bounds, st.cmode, st.cmin, st.cmax);
  return { colors: applyColormap(values, range, st.cmap), values, range };
}

function flat(obj, axisIdx) {
  const s = [1, 1, 1];
  s[axisIdx] = 1e-6;
  obj.scale.set(s[0], s[1], s[2]);
}

function makeSegments(S, segs, colors, width, opacity, clip) {
  const g = new LineSegmentsGeometry();
  g.setPositions(segs);
  if (colors) g.setColors(colors);
  const m = S.lineMaterial({ linewidth: width, vertexColors: !!colors, transparent: opacity < 1, opacity, clippingPlanes: clip, color: 0xffffff });
  const l = new LineSegments2(g, m);
  l.frustumCulled = false;
  return { line: l, mat: m };
}

// ---------- surfaces ----------
export function surfaceObject(S, data, st, bounds, isImplicit) {
  const root = new THREE.Group();
  const lineMats = [];
  const projs = [];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  if (data.uv) geo.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2));
  geo.setIndex(new THREE.BufferAttribute(data.index, 1));
  const { colors, values, range } = vertexColors(data, st, bounds);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const pickMeshes = [];
  const wantSurface = st.style !== 'wire';
  const hasContours = st.contours > 0;
  const op = Math.min(1, Math.max(0.05, st.opacity ?? 1));
  const mk = (side) => new THREE.MeshStandardMaterial({
    vertexColors: true, side, roughness: 0.42, metalness: 0.08, transparent: op < 1, opacity: op, depthWrite: op >= 1,
    clippingPlanes: S.clip.all, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  if (wantSurface) {
    if (op < 1) {
      const back = new THREE.Mesh(geo, mk(THREE.BackSide));
      back.renderOrder = 1;
      const front = new THREE.Mesh(geo, mk(THREE.FrontSide));
      front.renderOrder = 2;
      front.userData.rowId = st.rowId;
      root.add(back, front);
      pickMeshes.push(front);
    } else {
      const mesh = new THREE.Mesh(geo, mk(THREE.DoubleSide));
      mesh.userData.rowId = st.rowId;
      root.add(mesh);
      pickMeshes.push(mesh);
    }
  }
  // wire / mesh lines
  if (st.style === 'wire' || st.style === 'mesh') {
    if (data.grid && !isImplicit) {
      const { W, H } = data.grid;
      const cells = new Uint8Array(Math.max(1, (W - 1) * (H - 1)));
      const lim = data.quadIdx !== undefined ? data.quadIdx : data.index.length;
      for (let t = 0; t < lim; t += 6) {
        const a = data.index[t];
        const i = a % W, j = (a / W) | 0;
        if (i < W - 1 && j < H - 1) cells[j * (W - 1) + i] = 1;
      }
      const target = 28;
      const si = Math.max(1, Math.round((W - 1) / target)), sj = Math.max(1, Math.round((H - 1) / target));
      const pos = [], col = [];
      const P = data.positions;
      const push = (a, b) => {
        pos.push(P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2]);
        if (st.style === 'wire') col.push(colors[a * 3], colors[a * 3 + 1], colors[a * 3 + 2], colors[b * 3], colors[b * 3 + 1], colors[b * 3 + 2]);
      };
      for (let j = 0; j < H; j += sj) {
        for (let i = 0; i < W - 1; i++) {
          const c1 = j < H - 1 ? cells[j * (W - 1) + i] : 0, c0 = j > 0 ? cells[(j - 1) * (W - 1) + i] : 0;
          if (c0 || c1) push(j * W + i, j * W + i + 1);
        }
      }
      for (let i = 0; i < W; i += si) {
        for (let j = 0; j < H - 1; j++) {
          const c1 = i < W - 1 ? cells[j * (W - 1) + i] : 0, c0 = i > 0 ? cells[j * (W - 1) + i - 1] : 0;
          if (c0 || c1) push(j * W + i, (j + 1) * W + i);
        }
      }
      if (pos.length) {
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        const wire = st.style === 'wire';
        if (wire) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        const lm = new THREE.LineBasicMaterial({
          vertexColors: wire, color: wire ? 0xffffff : S.theme === 'dark' ? 0x0a1226 : 0x10203a,
          transparent: true, opacity: wire ? 1 : 0.4, clippingPlanes: S.clip.all,
        });
        root.add(new THREE.LineSegments(g, lm));
        if (wire) {
          // invisible mesh for picking in wire mode
          const pm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
          pm.userData.rowId = st.rowId;
          root.add(pm);
          pickMeshes.push(pm);
        }
      }
    } else if (isImplicit) {
      const wm = new THREE.MeshBasicMaterial({
        vertexColors: st.style === 'wire', color: st.style === 'wire' ? 0xffffff : 0x0a1226, wireframe: true,
        transparent: true, opacity: st.style === 'wire' ? 0.9 : 0.18, clippingPlanes: S.clip.all,
      });
      const wmesh = new THREE.Mesh(geo, wm);
      root.add(wmesh);
      if (st.style === 'wire') { wmesh.userData.rowId = st.rowId; pickMeshes.push(wmesh); }
    }
  }

  // contours
  if (hasContours) {
    let vals = values, lo, hi;
    if (!vals || st.cmode === 'solid') {
      vals = new Float32Array(data.positions.length / 3);
      for (let i = 0; i < vals.length; i++) vals[i] = data.positions[i * 3 + 2];
      lo = bounds.z[0]; hi = bounds.z[1];
    } else { lo = range[0]; hi = range[1]; }
    const levels = contourLevels(lo, hi, st.contours);
    const { segs, level } = contourSegments(data.positions, data.index, vals, levels);
    if (segs.length) {
      let cols = null;
      if (values && st.cmode !== 'solid') {
        cols = new Float32Array(level.length * 6);
        const lut = getLut(st.cmap);
        const tmp = [0, 0, 0];
        for (let i = 0; i < level.length; i++) {
          sampleLinear(lut, (level[i] - lo) / (hi - lo), tmp, 0);
          // brighten a little so lines read on top of the same-colour surface
          const f = S.theme === 'dark' ? 1.0 : 0.55;
          for (let k = 0; k < 2; k++) { cols[i * 6 + k * 3] = tmp[0] * f; cols[i * 6 + k * 3 + 1] = tmp[1] * f; cols[i * 6 + k * 3 + 2] = tmp[2] * f; }
        }
      } else {
        cols = new Float32Array(level.length * 6).fill(S.theme === 'dark' ? 1 : 0.1);
      }
      // mix colour toward white/dark to separate from the surface
      const { line, mat } = makeSegments(S, segs, cols, 1.7, 1, S.clip.all);
      root.add(line); lineMats.push(mat);
      if (st.contourProj) {
        const { line: l2, mat: m2 } = makeSegments(S, segs, cols, 1.4, 0.9, S.clip.z);
        flat(l2, 2);
        root.add(l2); lineMats.push(m2);
        projs.push({ obj: l2, axis: 2 });
      }
    }
  }

  // projections (flattened copies)
  const pj = st.proj || {};
  [['z', 2], ['x', 0], ['y', 1]].forEach(([k, axis]) => {
    if (!pj[k] || !wantSurface && st.style !== 'wire') return;
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, clippingPlanes: S.clip[AXIS_CLIP[k]],
    }));
    m.renderOrder = 0;
    flat(m, axis);
    root.add(m);
    projs.push({ obj: m, axis });
  });

  return { root, space: 'data', pickMeshes, projs, lineMats, tris: data.index.length / 3, kind: 'surface', range, colorRange: range };
}

// ---------- curves ----------
export function curveObject(S, data, st, bounds) {
  const root = new THREE.Group();
  const lineMats = [];
  const projs = [];
  const { colors } = vertexColors(data, st, bounds);
  const P = data.positions, n = data.n;
  const pos = [], col = [];
  for (let i = 0; i < n; i++) {
    if (!data.seg[i]) continue;
    pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], P[i * 3 + 3], P[i * 3 + 4], P[i * 3 + 5]);
    col.push(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2], colors[i * 3 + 3], colors[i * 3 + 4], colors[i * 3 + 5]);
  }
  if (st.arrowHead && data.n >= 1) addArrowHead(S, pos, col, st.color);
  if (pos.length) {
    const { line, mat } = makeSegments(S, pos, col, st.width || 3, st.opacity ?? 1, S.clip.all);
    root.add(line); lineMats.push(mat);
    const pj = st.proj || {};
    [['z', 2], ['x', 0], ['y', 1]].forEach(([k, axis]) => {
      if (!pj[k]) return;
      const dim = col.map((c) => c * 0.8);
      const { line: l2, mat: m2 } = makeSegments(S, pos, dim, Math.max(1.2, (st.width || 3) * 0.6), 0.7, S.clip[AXIS_CLIP[k]]);
      flat(l2, axis);
      root.add(l2); lineMats.push(m2);
      projs.push({ obj: l2, axis });
    });
  }
  return { root, space: 'data', pickMeshes: [], projs, lineMats, tris: 0, kind: 'curve', pickCurve: { positions: P, ok: data.ok, seg: data.seg, ts: data.ts, n } };
}

function addArrowHead(S, pos, col, color) {
  // pos holds one segment from P to Q (data coords); add two perpendicular barb pairs at Q
  const L = pos.length;
  const q = [pos[L - 3], pos[L - 2], pos[L - 1]];
  const p = [pos[L - 6], pos[L - 5], pos[L - 4]];
  const pd = S.toD(...p), qd = S.toD(...q);
  const d = new THREE.Vector3(qd[0] - pd[0], qd[1] - pd[1], qd[2] - pd[2]);
  const len = d.length();
  if (len < 1e-6) return;
  d.normalize();
  const up = Math.abs(d.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  const a = new THREE.Vector3().crossVectors(d, up).normalize();
  const b = new THREE.Vector3().crossVectors(d, a).normalize();
  const hl = Math.min(0.55, len * 0.35), hw = hl * 0.38;
  const c = new THREE.Color(color);
  for (const v of [a, b]) {
    for (const sgn of [1, -1]) {
      const e = new THREE.Vector3(qd[0], qd[1], qd[2]).addScaledVector(d, -hl).addScaledVector(v, sgn * hw);
      const ed = S.toData(e.x, e.y, e.z);
      pos.push(q[0], q[1], q[2], ed[0], ed[1], ed[2]);
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
  }
}

// ---------- points ----------
export function pointsObject(S, pts, st) {
  const root = new THREE.Group();
  const r = 0.03 * (st.size || 5);
  const geo = new THREE.SphereGeometry(r, 22, 16);
  const mat = new THREE.MeshStandardMaterial({ color: st.color, roughness: 0.25, metalness: 0.1, clippingPlanes: S.clip.all, transparent: (st.opacity ?? 1) < 1, opacity: st.opacity ?? 1 });
  const im = new THREE.InstancedMesh(geo, mat, pts.length);
  const m = new THREE.Matrix4();
  pts.forEach((p, i) => {
    const d = S.toD(p[0], p[1], p[2]);
    m.makeTranslation(d[0], d[1], d[2]);
    im.setMatrixAt(i, m);
  });
  im.instanceMatrix.needsUpdate = true;
  im.frustumCulled = false;
  root.add(im);
  if (st.label) {
    pts.forEach((p) => {
      const d = S.toD(p[0], p[1], p[2]);
      const sp = S.labelSprite(`(${fmtNum(p[0], 3)}, ${fmtNum(p[1], 3)}, ${fmtNum(p[2], 3)})`, S.T.label, 0.4, false);
      sp.position.set(d[0], d[1], d[2] + r + 0.38);
      root.add(sp);
    });
  }
  return { root, space: 'display', pickMeshes: [], pickPoints: pts, projs: [], lineMats: [], tris: Math.round(pts.length * 22 * 16 * 2 / 3), kind: 'points' };
}

// ---------- vector field ----------
let arrowGeo = null;
function getArrowGeo() {
  if (arrowGeo) return arrowGeo;
  const shaft = new THREE.CylinderGeometry(0.07, 0.07, 0.68, 10);
  shaft.translate(0, 0.34, 0);
  const head = new THREE.ConeGeometry(0.2, 0.32, 14);
  head.translate(0, 0.84, 0);
  shaft.deleteAttribute('uv'); head.deleteAttribute('uv');
  arrowGeo = mergeGeometries([shaft, head]);
  return arrowGeo;
}

export function fieldObject(S, spec, st, bounds, ranges) {
  const root = new THREE.Group();
  const n = Math.max(2, Math.min(24, Math.round(st.density || 7)));
  const lo = [ranges.x[0], ranges.y[0], ranges.z[0]], hi = [ranges.x[1], ranges.y[1], ranges.z[1]];
  const vecs = [], posD = [];
  let mmax = 0;
  const cell = [0, 1, 2].map((k) => (2 * S.h[k] * ((hi[k] - lo[k]) / (bounds[['x', 'y', 'z'][k]][1] - bounds[['x', 'y', 'z'][k]][0]))) / n);
  const cellMin = Math.min(...cell);
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) {
    const x = lo[0] + ((a + 0.5) / n) * (hi[0] - lo[0]);
    const y = lo[1] + ((b + 0.5) / n) * (hi[1] - lo[1]);
    const z = lo[2] + ((c + 0.5) / n) * (hi[2] - lo[2]);
    const f = spec.fn(x, y, z);
    if (!(Number.isFinite(f[0]) && Number.isFinite(f[1]) && Number.isFinite(f[2]))) continue;
    const m = Math.hypot(f[0], f[1], f[2]);
    if (m > mmax) mmax = m;
    vecs.push([f[0], f[1], f[2], m]);
    posD.push(S.toD(x, y, z));
  }
  const count = vecs.length;
  const geo = getArrowGeo();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.1, clippingPlanes: S.clip.all, vertexColors: false });
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
  im.userData.sharedMat = false;
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  const lut = getLut(st.cmap || 'plasma');
  const tmp = [0, 0, 0];
  const solid = new THREE.Color(st.color);
  const scale = st.scale || 1;
  for (let i = 0; i < count; i++) {
    const [fx, fy, fz, m] = vecs[i];
    dir.set(fx * S.s[0], fy * S.s[1], fz * S.s[2]);
    if (dir.lengthSq() < 1e-30) { sc.set(0, 0, 0); mtx.compose(pv.set(0, 0, 0), q.identity(), sc); im.setMatrixAt(i, mtx); continue; }
    dir.normalize();
    q.setFromUnitVectors(up, dir);
    const rel = mmax > 0 ? m / mmax : 0;
    const len = cellMin * 0.92 * scale * (st.normalize ? 1 : 0.28 + 0.72 * rel);
    sc.set(cellMin * 0.5 * scale, len, cellMin * 0.5 * scale);
    pv.set(posD[i][0] - dir.x * len * 0.5, posD[i][1] - dir.y * len * 0.5, posD[i][2] - dir.z * len * 0.5);
    mtx.compose(pv, q, sc);
    im.setMatrixAt(i, mtx);
    if (st.cmode === 'solid') im.setColorAt(i, solid);
    else { sampleLinear(lut, rel, tmp, 0); im.setColorAt(i, new THREE.Color().setRGB(tmp[0], tmp[1], tmp[2])); }
  }
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.count = count;
  im.frustumCulled = false;
  root.add(im);
  return { root, space: 'display', pickMeshes: [], projs: [], lineMats: [], tris: count * 60, kind: 'field', maxMag: mmax };
}
