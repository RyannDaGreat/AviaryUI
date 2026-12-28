import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { exportSTL, exportOBJ, exportSTEP, curvesToSVG, curvesToDXF } from '../src/lib/export.js';

// ---------- fixtures
function cube(s = 10, ox = 0) {
  const p = [];
  for (const z of [0, s]) for (const y of [0, s]) for (const x of [0, s]) p.push(x + ox, y, z);
  const q = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const idx = [];
  for (const [a, b, c, d] of q) idx.push(a, b, c, a, c, d);
  return { positions: new Float32Array(p), indices: new Uint32Array(idx), name: 'cube' };
}
function cylinder(r, h, n) {
  const p = [0, 0, 0, 0, 0, h];
  for (const z of [0, h]) for (let i = 0; i < n; i++) { const a = (2 * Math.PI * i) / n; p.push(r * Math.cos(a), r * Math.sin(a), z); }
  const idx = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, b0 = 2 + i, b1 = 2 + j, t0 = 2 + n + i, t1 = 2 + n + j;
    idx.push(0, b1, b0, 1, t0, t1, b0, b1, t1, b0, t1, t0);
  }
  return { positions: new Float32Array(p), indices: new Uint32Array(idx), name: 'cyl' };
}
// Square ring prism (outer 10, inner hole 4, height 2): top/bottom faces have a hole.
function ring() {
  const o = [[0, 0], [10, 0], [10, 10], [0, 10]], i = [[3, 3], [7, 3], [7, 7], [3, 7]];
  const p = [];
  for (const z of [0, 2]) { for (const [x, y] of o) p.push(x, y, z); for (const [x, y] of i) p.push(x, y, z); }
  // layer base: bottom 0..7, top 8..15; outer k -> k, inner k -> 4+k
  const idx = [];
  const annulus = (b, up) => {
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      const tri1 = [b + k, b + k2, b + 4 + k2], tri2 = [b + k, b + 4 + k2, b + 4 + k];
      for (const t of [tri1, tri2]) idx.push(...(up ? t : [t[0], t[2], t[1]]));
    }
  };
  annulus(8, true); annulus(0, false);
  for (let k = 0; k < 4; k++) { // outer walls (outward)
    const k2 = (k + 1) % 4;
    idx.push(k, k2, 8 + k2, k, 8 + k2, 8 + k);
    // inner walls (normal points into hole)
    idx.push(4 + k2, 4 + k, 12 + k, 4 + k2, 12 + k, 12 + k2);
  }
  return { positions: new Float32Array(p), indices: new Uint32Array(idx), name: 'ring' };
}
function volume(positions, indices) {
  let v = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const P = positions;
    v += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
  }
  return v;
}
const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} !~ ${b}`);

// ---------- STL
test('binary STL round trip', () => {
  const c = cube(), cy = cylinder(5, 20, 32);
  const u8 = exportSTL([c, cy]);
  assert.ok(u8 instanceof Uint8Array);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const n = dv.getUint32(80, true);
  assert.equal(n, 12 + 128);
  assert.equal(u8.length, 84 + 50 * n);
  assert.notEqual(new TextDecoder().decode(u8.subarray(0, 5)), 'solid');
  const pos = [];
  let normalsOK = true;
  for (let t = 0; t < n; t++) {
    const o = 84 + 50 * t;
    const nn = [0, 4, 8].map((k) => dv.getFloat32(o + k, true));
    const v = [];
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const x = dv.getFloat32(o + 12 + 12 * k + 4 * j, true); pos.push(x); v.push(x); }
    const u = [v[3] - v[0], v[4] - v[1], v[5] - v[2]], w = [v[6] - v[0], v[7] - v[1], v[8] - v[2]];
    const cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...cr);
    if (Math.abs(Math.hypot(...nn) - 1) > 1e-5 || cr.some((x, i) => Math.abs(x / l - nn[i]) > 1e-4)) normalsOK = false;
  }
  assert.ok(normalsOK);
  const idx = Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
  near(volume(Float32Array.from(pos), idx), 1000 + volume(cy.positions, cy.indices));
});

test('ascii STL round trip', () => {
  const s = exportSTL([cube()], { binary: false, name: 'my part' });
  assert.equal(typeof s, 'string');
  assert.ok(s.startsWith('solid my part\n'));
  assert.ok(s.trimEnd().endsWith('endsolid my part'));
  assert.equal((s.match(/facet normal/g) || []).length, 12);
  assert.equal((s.match(/vertex /g) || []).length, 36);
  const verts = [...s.matchAll(/vertex (\S+) (\S+) (\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]).flat();
  near(volume(Float32Array.from(verts), Uint32Array.from({ length: verts.length / 3 }, (_, i) => i)), 1000);
  const nrm = [...s.matchAll(/facet normal (\S+) (\S+) (\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
  assert.ok(nrm.every((n) => Math.abs(Math.hypot(...n) - 1) < 1e-9));
});

// ---------- OBJ
test('OBJ', () => {
  const s = exportOBJ([cube(10), cube(10, 20)], { name: 'x' });
  const L = s.split('\n');
  assert.equal(L.filter((l) => l.startsWith('o ')).length, 2);
  assert.equal(L.filter((l) => l.startsWith('v ')).length, 16);
  assert.equal(L.filter((l) => l.startsWith('f ')).length, 24);
  assert.equal(L.filter((l) => l.startsWith('vn ')).length, 24);
  // indices are global and in range
  const fs_ = L.filter((l) => l.startsWith('f ')).map((l) => l.slice(2).split(' ').map((t) => t.split('//').map(Number)));
  assert.ok(fs_.flat().every(([v, n]) => v >= 1 && v <= 16 && n >= 1 && n <= 24));
  assert.ok(fs_.slice(12).flat().every(([v]) => v >= 9)); // second body uses its own vertices
});

// ---------- STEP
function parseStep(s) {
  const ents = new Map();
  for (const m of s.matchAll(/^#(\d+)=(.*);$/gm)) ents.set(+m[1], m[2]);
  const count = (re) => [...ents.values()].filter((v) => re.test(v)).length;
  return { ents, count };
}

test('STEP structure', () => {
  const s = exportSTEP([cube(), cylinder(5, 20, 32)], { name: "it's", author: 'me', org: 'org' });
  assert.ok(s.startsWith('ISO-10303-21;'));
  assert.ok(s.trimEnd().endsWith('END-ISO-10303-21;'));
  for (const kw of ['FILE_SCHEMA', 'APPLICATION_CONTEXT', 'PRODUCT(', 'PRODUCT_DEFINITION(', 'SHAPE_DEFINITION_REPRESENTATION', 'FACETED_BREP_SHAPE_REPRESENTATION', 'SI_UNIT(.MILLI.,.METRE.)', 'RADIAN', 'STERADIAN'])
    assert.ok(s.includes(kw), kw);
  assert.ok(s.includes("PRODUCT('it''s'"));
  const { ents, count } = parseStep(s);
  assert.equal(count(/^FACETED_BREP\(/), 2);
  assert.equal(count(/^CLOSED_SHELL\(/), 2);
  // cube: 6 merged faces; cylinder: 32 sides + 2 caps merged
  assert.equal(count(/^FACE_SURFACE\(/), 6 + 34);
  assert.equal(count(/^POLY_LOOP\(/), 40);
  // all references resolve
  for (const v of ents.values()) for (const m of v.matchAll(/#(\d+)/g)) assert.ok(ents.has(+m[1]), `dangling #${m[1]}`);
  // point de-duplication: 8 cube + 64 cylinder rim vertices (cap centres unused after merging)
  // + 1 axis origin + 40 plane origins
  assert.equal(count(/^CARTESIAN_POINT\('',\(/), 8 + 64 + 1 + 40);
  // every real has a decimal point
  assert.ok(!/[(,]-?\d+[,)]/.test([...ents.values()].filter((v) => /^(CARTESIAN_POINT|DIRECTION)/.test(v)).join('\n')));
});

test('STEP dedupes shared vertices from unwelded input', () => {
  const c = cube();
  // unweld: each triangle gets own vertices
  const pos = [];
  for (const i of c.indices) pos.push(c.positions[3 * i], c.positions[3 * i + 1], c.positions[3 * i + 2]);
  const m = { positions: Float32Array.from(pos), indices: Uint32Array.from({ length: 36 }, (_, i) => i) };
  const { count } = parseStep(exportSTEP([m]));
  assert.equal(count(/^CARTESIAN_POINT\('',\(/), 8 + 1 + 6); // 8 corners + axis origin + 6 plane origins
  assert.equal(count(/^FACE_SURFACE\(/), 6);
});

// Optional: real STEP reader verification (occt-import-js installed in /tmp/stepcheck, not in the project).
const OCCT = '/tmp/stepcheck/node_modules/occt-import-js/dist/occt-import-js.js';
test('STEP read back by OpenCascade (occt-import-js)', { skip: !fs.existsSync(OCCT) && 'occt-import-js not installed in /tmp/stepcheck' }, async () => {
  const occt = await createRequire(import.meta.url)(OCCT)();
  const read = (meshes) => {
    const r = occt.ReadStepFile(new Uint8Array(Buffer.from(exportSTEP(meshes))), null);
    assert.ok(r.success);
    let vol = 0, faces = 0;
    for (const m of r.meshes) {
      vol += volume(m.attributes.position.array, m.index.array);
      faces += m.brep_faces.length;
    }
    return { vol, faces, n: r.meshes.length };
  };
  let r = read([cube()]);
  assert.equal(r.faces, 6); near(r.vol, 1000, 1e-6);
  r = read([cylinder(5, 20, 32)]);
  assert.equal(r.faces, 34); near(r.vol, volume(cylinder(5, 20, 32).positions, cylinder(5, 20, 32).indices), 1e-6);
  r = read([ring()]);
  near(r.vol, (100 - 16) * 2, 1e-6);
  assert.ok(r.faces > 6);
  r = read([cube(10), cube(10, 20)]);
  assert.equal(r.n, 2); near(r.vol, 2000, 1e-6);
});

// ---------- SVG
// SVG elliptical-arc endpoint -> center conversion (spec F.6.5) for circular arcs.
function svgArcCenter(x1, y1, r, large, sweep, x2, y2) {
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const k = Math.sqrt(Math.max(0, (r * r - dx * dx - dy * dy) / (dx * dx + dy * dy))) * (large === sweep ? -1 : 1);
  return [k * dy + (x1 + x2) / 2, -k * dx + (y1 + y2) / 2];
}
function arcPath(svg) {
  const m = svg.match(/<path d="M ([-\d.]+) ([-\d.]+) A ([-\d.]+) ([-\d.]+) 0 (\d) (\d) ([-\d.]+) ([-\d.]+)"/);
  assert.ok(m, svg);
  const [x1, y1, rx, ry, large, sweep, x2, y2] = m.slice(1).map(Number);
  return { x1, y1, rx, ry, large, sweep, x2, y2 };
}

test('SVG quarter arc and flags', () => {
  const svg = curvesToSVG([{ kind: 'arc', cx: 0, cy: 0, r: 10, a0: 0, a1: Math.PI / 2 }], { margin: 5 });
  const a = arcPath(svg);
  // start (10,0) -> end (0,10) in Y-up becomes (10,0) -> (0,-10) in SVG.
  assert.deepEqual([a.x1, a.y1, a.rx, a.ry, a.large, a.sweep, a.x2, a.y2], [10, 0, 10, 10, 0, 0, 0, -10]);
  const c = svgArcCenter(a.x1, a.y1, a.rx, a.large, a.sweep, a.x2, a.y2);
  near(c[0], 0); near(c[1], 0);
  // bbox [0,10]x[0,10] + margin 5 => 20x20 mm, viewBox "-5 -15 20 20"
  assert.match(svg, /width="20mm" height="20mm" viewBox="-5 -15 20 20"/);
});

test('SVG large arc, offset centre, wrapped angles', () => {
  // 270 degrees CCW from 90deg to 0 (wraps), centre (5,3) r 4
  const svg = curvesToSVG([{ kind: 'arc', cx: 5, cy: 3, r: 4, a0: Math.PI / 2, a1: 0 }]);
  const a = arcPath(svg);
  assert.equal(a.large, 1); assert.equal(a.sweep, 0);
  near(a.x1, 5); near(a.y1, -7); near(a.x2, 9); near(a.y2, -3);
  const c = svgArcCenter(a.x1, a.y1, a.rx, a.large, a.sweep, a.x2, a.y2);
  near(c[0], 5); near(c[1], -3);
  // bbox of 3/4 arc: full circle extents except the NE quadrant corner: x 1..9, y 3-4..3+4
  assert.match(svg, /viewBox="-4 -12 18 18"/);
});

test('SVG shapes, construction, title', () => {
  const curves = [
    { kind: 'line', x1: 0, y1: 0, x2: 10, y2: 5 },
    { kind: 'circle', cx: 20, cy: 20, r: 3 },
    { kind: 'poly', pts: [[0, 0], [1, 0], [1, 1]], closed: true },
    { kind: 'poly', pts: [[0, 0], [1, 0], [1, 1]], closed: false },
    { kind: 'line', x1: -50, y1: 0, x2: 50, y2: 0, construction: true },
  ];
  const s = curvesToSVG(curves, { title: 'A & B' });
  assert.ok(s.includes('<title>A &amp; B</title>'));
  assert.ok(s.includes('<circle cx="20" cy="-20" r="3"'));
  assert.ok(s.includes('<polygon points="0,0 1,0 1,-1"'));
  assert.ok(s.includes('<polyline points="0,0 1,0 1,-1"'));
  assert.equal((s.match(/<line /g) || []).length, 1);
  assert.ok(!s.includes('stroke-dasharray'));
  assert.ok(!s.includes('-50')); // construction line ignored for bbox too
  const s2 = curvesToSVG(curves, { includeConstruction: true });
  assert.equal((s2.match(/<line /g) || []).length, 2);
  assert.ok(s2.includes('stroke-dasharray'));
  assert.ok(curvesToSVG([]).includes('<svg'));
});

// ---------- DXF
function parseDXF(s) {
  const L = s.split(/\r?\n/);
  if (L[L.length - 1] === '') L.pop();
  assert.equal(L.length % 2, 0);
  const pairs = [];
  for (let i = 0; i < L.length; i += 2) {
    assert.match(L[i], /^\s*\d+$/);
    pairs.push([+L[i], L[i + 1]]);
  }
  return pairs;
}

test('DXF structure and round trip', () => {
  const curves = [
    { kind: 'line', x1: 0, y1: 0, x2: 10, y2: 5 },
    { kind: 'arc', cx: 1, cy: 2, r: 3, a0: -Math.PI / 2, a1: Math.PI / 2 },
    { kind: 'circle', cx: 20, cy: 20, r: 3 },
    { kind: 'poly', pts: [[0, 0], [1, 0], [1, 1]], closed: true },
    { kind: 'poly', pts: [[0, 0], [1, 0]], closed: false },
    { kind: 'line', x1: 0, y1: 0, x2: 1, y2: 1, construction: true },
  ];
  const s = curvesToDXF(curves);
  const pairs = parseDXF(s);
  assert.deepEqual(pairs.at(-1), [0, 'EOF']);
  const txt = pairs.map((p) => p.join(':'));
  assert.ok(txt.includes('9:$INSUNITS') && txt[txt.indexOf('9:$INSUNITS') + 1] === '70:4');
  assert.ok(txt.includes('2:CONSTRUCTION'));
  const ents = pairs.filter((p) => p[0] === 0).map((p) => p[1]);
  const c = (k) => ents.filter((e) => e === k).length;
  assert.equal(c('SECTION'), 3); assert.equal(c('ENDSEC'), 3);
  assert.equal(c('LINE'), 1); assert.equal(c('ARC'), 1); assert.equal(c('CIRCLE'), 1);
  assert.equal(c('POLYLINE'), 2); assert.equal(c('VERTEX'), 5); assert.equal(c('SEQEND'), 2);
  // arc: -90 deg -> 270, end 90
  const i = pairs.findIndex((p) => p[0] === 0 && p[1] === 'ARC');
  const arc = Object.fromEntries(pairs.slice(i + 1, i + 12).map(([k, v]) => [k, v]));
  assert.equal(+arc[50], 270); assert.equal(+arc[51], 90); assert.equal(+arc[40], 3);
  // closed flag on first polyline
  const p0 = pairs.findIndex((p) => p[0] === 0 && p[1] === 'POLYLINE');
  assert.deepEqual(pairs.slice(p0, p0 + 8).find((p) => p[0] === 70), [70, '1']);
  // with construction
  const s2 = curvesToDXF(curves, { includeConstruction: true });
  const e2 = parseDXF(s2).filter((p) => p[0] === 0 && p[1] === 'LINE').length;
  assert.equal(e2, 2);
  assert.ok(parseDXF(s2).some((p) => p[0] === 8 && p[1] === 'CONSTRUCTION'));
  assert.ok(!pairs.some((p) => p[0] === 8 && p[1] === 'CONSTRUCTION'));
});
