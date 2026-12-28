// Penguin CAD export helpers: STL / OBJ / STEP (meshes) and SVG / DXF (2D curves).
// Pure ES module: no DOM, no dependencies. Units are mm, Z up.
//
// Mesh: { positions: Float32Array (xyz per vertex), indices: Uint32Array (3 per tri, CCW from outside), name?: string }

// ---------------------------------------------------------------- helpers

function triCount(m) {
  return Math.floor((m.indices ? m.indices.length : 0) / 3);
}

/** Face normal (unit, or zeros when degenerate) for triangle t of mesh m. Returns [nx,ny,nz,area2]. */
function triNormal(m, t) {
  const p = m.positions, i = m.indices;
  const a = i[3 * t] * 3, b = i[3 * t + 1] * 3, c = i[3 * t + 2] * 3;
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
  const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  if (!(len > 0)) return [0, 0, 0, 0];
  return [nx / len, ny / len, nz / len, len];
}

function bodyName(m, k) {
  return (m && m.name) || `body${k + 1}`;
}

function numStr(x) {
  if (!Number.isFinite(x)) return '0';
  const s = String(x);
  return s === '-0' ? '0' : s;
}

// ---------------------------------------------------------------- STL

/**
 * @param {Array} meshes
 * @param {{binary?:boolean,name?:string}} opts
 * @returns {Uint8Array|string}
 */
export function exportSTL(meshes, { binary = true, name = 'penguin-cad' } = {}) {
  let total = 0;
  for (const m of meshes) total += triCount(m);

  if (binary) {
    const buf = new ArrayBuffer(84 + total * 50);
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);
    // Header must not start with "solid" or some readers mistake it for ASCII.
    const header = `Penguin CAD binary STL: ${name}`.replace(/[^\x20-\x7e]/g, '?').slice(0, 80);
    for (let i = 0; i < header.length; i++) u8[i] = header.charCodeAt(i);
    dv.setUint32(80, total, true);
    let off = 84;
    for (const m of meshes) {
      const p = m.positions, idx = m.indices;
      const n = triCount(m);
      for (let t = 0; t < n; t++) {
        const nn = triNormal(m, t);
        dv.setFloat32(off, nn[0], true);
        dv.setFloat32(off + 4, nn[1], true);
        dv.setFloat32(off + 8, nn[2], true);
        off += 12;
        for (let k = 0; k < 3; k++) {
          const v = idx[3 * t + k] * 3;
          dv.setFloat32(off, p[v], true);
          dv.setFloat32(off + 4, p[v + 1], true);
          dv.setFloat32(off + 8, p[v + 2], true);
          off += 12;
        }
        dv.setUint16(off, 0, true);
        off += 2;
      }
    }
    return u8;
  }

  const safe = String(name).replace(/[\r\n]/g, ' ');
  const out = [`solid ${safe}`];
  for (const m of meshes) {
    const p = m.positions, idx = m.indices;
    const n = triCount(m);
    for (let t = 0; t < n; t++) {
      const nn = triNormal(m, t);
      out.push(`  facet normal ${numStr(nn[0])} ${numStr(nn[1])} ${numStr(nn[2])}`);
      out.push('    outer loop');
      for (let k = 0; k < 3; k++) {
        const v = idx[3 * t + k] * 3;
        out.push(`      vertex ${numStr(p[v])} ${numStr(p[v + 1])} ${numStr(p[v + 2])}`);
      }
      out.push('    endloop');
      out.push('  endfacet');
    }
  }
  out.push(`endsolid ${safe}`);
  return out.join('\n') + '\n';
}

// ---------------------------------------------------------------- OBJ

/** @returns {string} */
export function exportOBJ(meshes, { name = 'penguin-cad' } = {}) {
  const out = [`# ${String(name).replace(/[\r\n]/g, ' ')}`, '# Penguin CAD OBJ export (mm, Z up)'];
  let vBase = 0, nBase = 0;
  meshes.forEach((m, k) => {
    const p = m.positions, idx = m.indices;
    const n = triCount(m);
    out.push(`o ${bodyName(m, k).replace(/\s+/g, '_')}`);
    // Weld identical positions.
    const map = new Map();
    const remap = new Int32Array(p.length / 3).fill(-1);
    let nv = 0;
    const vlines = [];
    const vid = (i) => {
      if (remap[i] >= 0) return remap[i];
      const x = p[3 * i], y = p[3 * i + 1], z = p[3 * i + 2];
      const key = `${x},${y},${z}`;
      let id = map.get(key);
      if (id === undefined) {
        id = nv++;
        map.set(key, id);
        vlines.push(`v ${numStr(x)} ${numStr(y)} ${numStr(z)}`);
      }
      remap[i] = id;
      return id;
    };
    const faces = [];
    const normals = [];
    for (let t = 0; t < n; t++) {
      const a = vid(idx[3 * t]), b = vid(idx[3 * t + 1]), c = vid(idx[3 * t + 2]);
      const nn = triNormal(m, t);
      normals.push(`vn ${numStr(nn[0])} ${numStr(nn[1])} ${numStr(nn[2])}`);
      const ni = nBase + t + 1;
      faces.push(`f ${vBase + a + 1}//${ni} ${vBase + b + 1}//${ni} ${vBase + c + 1}//${ni}`);
    }
    for (const l of vlines) out.push(l);
    for (const l of normals) out.push(l);
    for (const l of faces) out.push(l);
    vBase += nv;
    nBase += n;
  });
  return out.join('\n') + '\n';
}

// ---------------------------------------------------------------- STEP

function stepReal(x) {
  if (!Number.isFinite(x)) return '0.';
  if (Object.is(x, -0) || x === 0) return '0.';
  let s = String(x);
  if (s.includes('e')) {
    let [mant, exp] = s.split('e');
    if (!mant.includes('.')) mant += '.';
    exp = exp.replace('+', '');
    return `${mant}E${exp}`;
  }
  if (!s.includes('.')) s += '.';
  return s;
}

function stepStr(s) {
  s = String(s == null ? '' : s).replace(/[\r\n]+/g, ' ');
  let out = '';
  let run = '';
  const flush = () => {
    if (run) {
      out += `\\X2\\${run}\\X0\\`;
      run = '';
    }
  };
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x20 && cp < 0x7f) {
      flush();
      if (ch === "'") out += "''";
      else if (ch === '\\') out += '\\\\';
      else out += ch;
    } else if (cp > 0xffff) {
      run += cp.toString(16).toUpperCase().padStart(8, '0');
    } else {
      run += cp.toString(16).toUpperCase().padStart(4, '0');
    }
  }
  flush();
  return out;
}

/**
 * Build polygon faces (arrays of vertex ids, CCW from outside) from triangles (arrays of 3 ids).
 * Adjacent coplanar triangles are merged when their union has a single simple boundary loop;
 * otherwise the triangles are kept separately.
 */
function buildFaces(tris, pts) {
  const n = tris.length;
  // Plane per triangle.
  const planes = new Array(n);
  for (let t = 0; t < n; t++) {
    const [a, b, c] = tris[t];
    const A = pts[a], B = pts[b], C = pts[c];
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    planes[t] = [nx, ny, nz, nx * A[0] + ny * A[1] + nz * A[2]];
  }
  const samePlane = (p, q) =>
    Math.abs(p[0] - q[0]) < 1e-7 && Math.abs(p[1] - q[1]) < 1e-7 && Math.abs(p[2] - q[2]) < 1e-7 &&
    Math.abs(p[3] - q[3]) < 1e-5;

  // Edge -> triangles (undirected) for adjacency.
  const edgeMap = new Map();
  const ekey = (a, b) => (a < b ? a * 4294967296 + b : b * 4294967296 + a);
  for (let t = 0; t < n; t++) {
    for (let k = 0; k < 3; k++) {
      const key = ekey(tris[t][k], tris[t][(k + 1) % 3]);
      const l = edgeMap.get(key);
      if (l) l.push(t); else edgeMap.set(key, [t]);
    }
  }

  const seen = new Uint8Array(n);
  const faces = [];
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    seen[s] = 1;
    const comp = [s];
    for (let qi = 0; qi < comp.length; qi++) {
      const t = comp[qi];
      for (let k = 0; k < 3; k++) {
        const nb = edgeMap.get(ekey(tris[t][k], tris[t][(k + 1) % 3]));
        if (nb.length !== 2) continue; // only merge across manifold edges
        const o = nb[0] === t ? nb[1] : nb[0];
        if (!seen[o] && samePlane(planes[s], planes[o])) {
          seen[o] = 1;
          comp.push(o);
        }
      }
    }
    if (comp.length === 1) {
      faces.push(tris[s]);
      continue;
    }
    // Boundary: directed edges whose opposite does not occur in the component.
    const directed = new Map();
    for (const t of comp) {
      for (let k = 0; k < 3; k++) {
        const a = tris[t][k], b = tris[t][(k + 1) % 3];
        directed.set(a * 4294967296 + b, [a, b]);
      }
    }
    const next = new Map();
    let ok = true;
    let nEdges = 0;
    for (const [, [a, b]] of directed) {
      if (directed.has(b * 4294967296 + a)) continue;
      if (next.has(a)) { ok = false; break; }
      next.set(a, b);
      nEdges++;
    }
    let loop = null;
    if (ok && nEdges >= 3) {
      const start = next.keys().next().value;
      loop = [start];
      let cur = next.get(start);
      while (cur !== start && cur !== undefined && loop.length <= nEdges) {
        loop.push(cur);
        cur = next.get(cur);
      }
      if (cur !== start || loop.length !== nEdges) loop = null; // multiple loops (holes) or not closed
    }
    if (loop) faces.push(loop);
    else for (const t of comp) faces.push(tris[t]);
  }
  return faces;
}

/** Plane (origin, unit normal, unit in-plane reference direction) of a CCW polygon (Newell's method). */
function planeOf(poly) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(nx, ny, nz) || 1;
  nx /= l; ny /= l; nz /= l;
  const o = poly[0], p1 = poly[1];
  let rx = p1[0] - o[0], ry = p1[1] - o[1], rz = p1[2] - o[2];
  const d = rx * nx + ry * ny + rz * nz;
  rx -= d * nx; ry -= d * ny; rz -= d * nz;
  const rl = Math.hypot(rx, ry, rz) || 1;
  return { o, n: [nx, ny, nz], r: [rx / rl, ry / rl, rz / rl] };
}

/**
 * Faceted B-rep STEP (AP214, mm). One product, one FACETED_BREP per body.
 * Coplanar adjacent triangles are merged into one polygon face when the union has a single loop.
 * Faces are FACE_SURFACE+PLANE with POLY_LOOP bounds (bare FACEs are dropped by OpenCascade).
 * @returns {string}
 */
export function exportSTEP(meshes, { name = 'penguin-cad', author = '', org = '' } = {}) {
  const lines = [];
  let nextId = 1;
  const add = (body) => {
    const id = nextId++;
    lines.push(`#${id}=${body};`);
    return id;
  };

  const pname = stepStr(name);
  const iso = new Date().toISOString().replace(/\.\d+Z$/, '');

  // Boilerplate. Header is assembled at the end.
  const appCtx = add(`APPLICATION_CONTEXT('core data for automotive_design')`);
  add(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${appCtx})`);
  const prodCtx = add(`PRODUCT_CONTEXT('',#${appCtx},'mechanical')`);
  const product = add(`PRODUCT('${pname}','${pname}','',(#${prodCtx}))`);
  add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part','',(#${product}))`);
  const formation = add(`PRODUCT_DEFINITION_FORMATION('','',#${product})`);
  const pdCtx = add(`PRODUCT_DEFINITION_CONTEXT('part definition',#${appCtx},'design')`);
  const pdef = add(`PRODUCT_DEFINITION('design','',#${formation},#${pdCtx})`);
  const pds = add(`PRODUCT_DEFINITION_SHAPE('','',#${pdef})`);

  // Units + context.
  const lenUnit = add(`(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))`);
  const angUnit = add(`(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))`);
  const solUnit = add(`(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())`);
  const unc = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-06),#${lenUnit},'distance_accuracy_value','confusion accuracy')`);
  const ctx = add(
    `(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${unc}))` +
    `GLOBAL_UNIT_ASSIGNED_CONTEXT((#${lenUnit},#${angUnit},#${solUnit}))REPRESENTATION_CONTEXT('Context3D','3D Context with UNIT and UNCERTAINTY'))`
  );

  const origin = add(`CARTESIAN_POINT('',(0.,0.,0.))`);
  const dirZ = add(`DIRECTION('',(0.,0.,1.))`);
  const dirX = add(`DIRECTION('',(1.,0.,0.))`);
  const axis = add(`AXIS2_PLACEMENT_3D('',#${origin},#${dirZ},#${dirX})`);

  // Bodies.
  const brepIds = [];
  const ptIds = new Map(); // global point cache: "x,y,z" (rounded) -> entity id
  meshes.forEach((m, k) => {
    const p = m.positions, idx = m.indices;
    const nt = triCount(m);
    // Dedupe vertices.
    const local = new Map();
    const pts = [];
    const remap = new Int32Array(p.length / 3).fill(-1);
    const vid = (i) => {
      if (remap[i] >= 0) return remap[i];
      const r = (v) => {
        const q = Math.round(v * 1e6) / 1e6;
        return q === 0 ? 0 : q;
      };
      const x = r(p[3 * i]), y = r(p[3 * i + 1]), z = r(p[3 * i + 2]);
      const key = `${x},${y},${z}`;
      let id = local.get(key);
      if (id === undefined) {
        id = pts.length;
        pts.push([x, y, z]);
        local.set(key, id);
      }
      remap[i] = id;
      return id;
    };
    const tris = [];
    for (let t = 0; t < nt; t++) {
      const a = vid(idx[3 * t]), b = vid(idx[3 * t + 1]), c = vid(idx[3 * t + 2]);
      if (a === b || b === c || a === c) continue;
      const A = pts[a], B = pts[b], C = pts[c];
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
      const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      if (!(Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > 1e-9)) continue; // zero-area
      tris.push([a, b, c]);
    }
    if (!tris.length) return;

    const faces = buildFaces(tris, pts);

    // Emit points (only those used).
    const stepPt = new Map();
    const usePt = (i) => {
      let id = stepPt.get(i);
      if (id === undefined) {
        const [x, y, z] = pts[i];
        const key = `${x},${y},${z}`;
        id = ptIds.get(key);
        if (id === undefined) {
          id = add(`CARTESIAN_POINT('',(${stepReal(x)},${stepReal(y)},${stepReal(z)}))`);
          ptIds.set(key, id);
        }
        stepPt.set(i, id);
      }
      return id;
    };
    const faceIds = [];
    for (const f of faces) {
      const ids = f.map(usePt);
      const loop = add(`POLY_LOOP('',(${ids.map((i) => '#' + i).join(',')}))`);
      const bound = add(`FACE_OUTER_BOUND('',#${loop},.T.)`);
      // OpenCascade (and hence FreeCAD etc.) ignores a bare FACE without a surface, so each
      // face carries an explicit PLANE (FACE_SURFACE). The loops stay POLY_LOOPs.
      const pl = planeOf(f.map((i) => pts[i]));
      const o = add(`CARTESIAN_POINT('',(${pl.o.map(stepReal).join(',')}))`);
      const dn = add(`DIRECTION('',(${pl.n.map(stepReal).join(',')}))`);
      const dr = add(`DIRECTION('',(${pl.r.map(stepReal).join(',')}))`);
      const ax = add(`AXIS2_PLACEMENT_3D('',#${o},#${dn},#${dr})`);
      const plane = add(`PLANE('',#${ax})`);
      faceIds.push(add(`FACE_SURFACE('',(#${bound}),#${plane},.T.)`));
    }
    const shell = add(`CLOSED_SHELL('',(${faceIds.map((i) => '#' + i).join(',')}))`);
    brepIds.push(add(`FACETED_BREP('${stepStr(bodyName(m, k))}',#${shell})`));
  });

  const rep = add(
    `FACETED_BREP_SHAPE_REPRESENTATION('${pname}',(#${axis}${brepIds.map((i) => ',#' + i).join('')}),#${ctx})`
  );
  add(`SHAPE_DEFINITION_REPRESENTATION(#${pds},#${rep})`);

  const header = [
    'ISO-10303-21;',
    'HEADER;',
    `FILE_DESCRIPTION(('${pname} - Penguin CAD faceted B-rep export'),'2;1');`,
    `FILE_NAME('${pname}.step','${iso}',('${stepStr(author)}'),('${stepStr(org)}'),'Penguin CAD','Penguin CAD','');`,
    `FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));`,
    'ENDSEC;',
    'DATA;',
  ];
  return header.concat(lines, ['ENDSEC;', 'END-ISO-10303-21;', '']).join('\n');
}

// ---------------------------------------------------------------- 2D curves

const TWO_PI = Math.PI * 2;

/** Sweep angle of a CCW arc from a0 to a1, in (0, 2pi]. */
function arcSweep(a0, a1) {
  let d = (a1 - a0) % TWO_PI;
  if (d < 0) d += TWO_PI;
  if (d < 1e-12) {
    // a0 == a1 modulo 2pi: treat as a full circle only if the input spans it.
    return Math.abs(a1 - a0) > 1e-9 ? TWO_PI : 0;
  }
  return d;
}

function curveBBox(curves) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const pt = (x, y) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };
  for (const c of curves) {
    if (c.kind === 'line') {
      pt(c.x1, c.y1);
      pt(c.x2, c.y2);
    } else if (c.kind === 'circle') {
      pt(c.cx - c.r, c.cy - c.r);
      pt(c.cx + c.r, c.cy + c.r);
    } else if (c.kind === 'arc') {
      const sw = arcSweep(c.a0, c.a1);
      pt(c.cx + c.r * Math.cos(c.a0), c.cy + c.r * Math.sin(c.a0));
      pt(c.cx + c.r * Math.cos(c.a0 + sw), c.cy + c.r * Math.sin(c.a0 + sw));
      for (let k = 0; k < 4; k++) {
        // Axis-extreme angle k*pi/2 lying within [a0, a0+sw]?
        const ang = (k * Math.PI) / 2;
        let d = (ang - c.a0) % TWO_PI;
        if (d < 0) d += TWO_PI;
        if (d <= sw) pt(c.cx + c.r * Math.cos(ang), c.cy + c.r * Math.sin(ang));
      }
    } else if (c.kind === 'poly') {
      for (const [x, y] of c.pts) pt(x, y);
    }
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 10, maxY: 10 };
  return { minX, minY, maxX, maxY };
}

function visibleCurves(curves, includeConstruction) {
  return (curves || []).filter((c) => includeConstruction || !c.construction);
}

function svgNum(x) {
  if (!Number.isFinite(x)) return '0';
  let s = (Math.round(x * 1e4) / 1e4).toString();
  if (s === '-0') s = '0';
  return s;
}

function xmlEscape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Standalone SVG in mm. Sketch Y-up is flipped to SVG Y-down (svgY = -y).
 * @returns {string}
 */
export function curvesToSVG(
  curves,
  { margin = 5, stroke = '#000', strokeWidth = 0.25, includeConstruction = false, title } = {}
) {
  const list = visibleCurves(curves, includeConstruction);
  const bb = curveBBox(list);
  const vx = bb.minX - margin;
  const vy = -bb.maxY - margin;
  const w = bb.maxX - bb.minX + 2 * margin;
  const h = bb.maxY - bb.minY + 2 * margin;

  const body = [];
  for (const c of list) {
    const style = c.construction
      ? `stroke="#888888" stroke-dasharray="2 1" `
      : `stroke="${xmlEscape(stroke)}" `;
    const common = `${style}stroke-width="${svgNum(strokeWidth)}" fill="none"`;
    if (c.kind === 'line') {
      body.push(
        `<line x1="${svgNum(c.x1)}" y1="${svgNum(-c.y1)}" x2="${svgNum(c.x2)}" y2="${svgNum(-c.y2)}" ${common}/>`
      );
    } else if (c.kind === 'circle') {
      body.push(`<circle cx="${svgNum(c.cx)}" cy="${svgNum(-c.cy)}" r="${svgNum(c.r)}" ${common}/>`);
    } else if (c.kind === 'arc') {
      const sw = arcSweep(c.a0, c.a1);
      const r = svgNum(c.r);
      const px = (a) => `${svgNum(c.cx + c.r * Math.cos(a))} ${svgNum(-(c.cy + c.r * Math.sin(a)))}`;
      // The Y flip turns a math-CCW arc into a CCW-looking arc on the Y-down screen,
      // which in SVG terms is sweep-flag 0 (sweep-flag 1 = clockwise on screen).
      let d;
      if (sw >= TWO_PI - 1e-9) {
        const mid = c.a0 + Math.PI;
        d = `M ${px(c.a0)} A ${r} ${r} 0 0 0 ${px(mid)} A ${r} ${r} 0 0 0 ${px(c.a0)}`;
      } else if (sw > 0) {
        const large = sw > Math.PI ? 1 : 0;
        d = `M ${px(c.a0)} A ${r} ${r} 0 ${large} 0 ${px(c.a0 + sw)}`;
      } else {
        continue;
      }
      body.push(`<path d="${d}" ${common}/>`);
    } else if (c.kind === 'poly') {
      if (!c.pts || c.pts.length < 2) continue;
      const pts = c.pts.map(([x, y]) => `${svgNum(x)},${svgNum(-y)}`).join(' ');
      body.push(`<${c.closed ? 'polygon' : 'polyline'} points="${pts}" ${common}/>`);
    }
  }

  const out = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${svgNum(w)}mm" height="${svgNum(h)}mm" viewBox="${svgNum(vx)} ${svgNum(vy)} ${svgNum(w)} ${svgNum(h)}">`,
  ];
  if (title) out.push(`<title>${xmlEscape(title)}</title>`);
  out.push('<g stroke-linecap="round" stroke-linejoin="round">');
  for (const b of body) out.push('  ' + b);
  out.push('</g>', '</svg>', '');
  return out.join('\n');
}

function dxfNum(x) {
  if (!Number.isFinite(x)) return '0';
  let s = x.toFixed(6);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  if (s === '-0' || s === '') s = '0';
  return s;
}

function deg(a) {
  let d = ((a * 180) / Math.PI) % 360;
  if (d < 0) d += 360;
  return d;
}

/**
 * ASCII DXF, R12 (AC1009) compatible. Units mm.
 * @returns {string}
 */
export function curvesToDXF(curves, { includeConstruction = false } = {}) {
  const out = [];
  const g = (code, val) => {
    out.push(String(code).padStart(3, ' '));
    out.push(typeof val === 'number' ? dxfNum(val) : String(val));
  };

  // HEADER
  g(0, 'SECTION'); g(2, 'HEADER');
  g(9, '$ACADVER'); g(1, 'AC1009');
  g(9, '$INSUNITS'); g(70, 4);
  g(9, '$MEASUREMENT'); g(70, 1);
  g(0, 'ENDSEC');

  // TABLES
  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 2);
  g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0);
  g(0, 'LTYPE'); g(2, 'DASHED'); g(70, 0); g(3, 'Dashed'); g(72, 65); g(73, 2); g(40, 9); g(49, 6); g(49, -3);
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, 2);
  g(0, 'LAYER'); g(2, '0'); g(70, 0); g(62, 7); g(6, 'CONTINUOUS');
  g(0, 'LAYER'); g(2, 'CONSTRUCTION'); g(70, 0); g(62, 8); g(6, 'DASHED');
  g(0, 'ENDTAB');
  g(0, 'ENDSEC');

  // ENTITIES
  g(0, 'SECTION'); g(2, 'ENTITIES');
  for (const c of visibleCurves(curves, includeConstruction)) {
    const layer = c.construction ? 'CONSTRUCTION' : '0';
    if (c.kind === 'line') {
      g(0, 'LINE'); g(8, layer);
      g(10, c.x1); g(20, c.y1); g(30, 0);
      g(11, c.x2); g(21, c.y2); g(31, 0);
    } else if (c.kind === 'circle') {
      g(0, 'CIRCLE'); g(8, layer);
      g(10, c.cx); g(20, c.cy); g(30, 0); g(40, c.r);
    } else if (c.kind === 'arc') {
      const sw = arcSweep(c.a0, c.a1);
      if (sw >= TWO_PI - 1e-9) {
        g(0, 'CIRCLE'); g(8, layer);
        g(10, c.cx); g(20, c.cy); g(30, 0); g(40, c.r);
      } else if (sw > 0) {
        g(0, 'ARC'); g(8, layer);
        g(10, c.cx); g(20, c.cy); g(30, 0); g(40, c.r);
        g(50, deg(c.a0)); g(51, deg(c.a0 + sw));
      }
    } else if (c.kind === 'poly') {
      if (!c.pts || c.pts.length < 2) continue;
      g(0, 'POLYLINE'); g(8, layer); g(66, 1);
      g(10, 0); g(20, 0); g(30, 0);
      g(70, c.closed ? 1 : 0);
      for (const [x, y] of c.pts) {
        g(0, 'VERTEX'); g(8, layer);
        g(10, x); g(20, y); g(30, 0);
      }
      g(0, 'SEQEND'); g(8, layer);
    }
  }
  g(0, 'ENDSEC');
  g(0, 'EOF');
  return out.join('\r\n') + '\r\n';
}
