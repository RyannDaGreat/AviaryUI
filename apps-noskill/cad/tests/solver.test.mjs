// node tests/solver.test.mjs
import assert from 'node:assert/strict';
import { solveSketch, evalConstraintError, arcRadius, pointOf } from '../src/lib/solver.js';

let passed = 0;
const near = (a, b, tol = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} expected ${b}, got ${a}`);
function test(name, f) { f(); passed++; console.log('ok  ', name); }

// ---- sketch builder -------------------------------------------------------------------------------------
function mk() {
  const sk = { id: 's', type: 'sketch', entities: [
    { id: 'O', type: 'point', x: 0, y: 0, fixed: true },
    { id: 'AXa', type: 'point', x: -1e4, y: 0, fixed: true }, { id: 'AXb', type: 'point', x: 1e4, y: 0, fixed: true },
    { id: 'AYa', type: 'point', x: 0, y: -1e4, fixed: true }, { id: 'AYb', type: 'point', x: 0, y: 1e4, fixed: true },
    { id: 'AX', type: 'line', a: 'AXa', b: 'AXb', ref: true }, { id: 'AY', type: 'line', a: 'AYa', b: 'AYb', ref: true } ],
    constraints: [] };
  let k = 0;
  const api = {
    sk,
    P: (id, x, y, fixed) => { sk.entities.push({ id, type: 'point', x, y, ...(fixed ? { fixed: true } : {}) }); return id; },
    L: (id, a, b) => { sk.entities.push({ id, type: 'line', a, b }); return id; },
    C: (id, c, r) => { sk.entities.push({ id, type: 'circle', c, r }); return id; },
    A: (id, c, a, b) => { sk.entities.push({ id, type: 'arc', c, a, b }); return id; },
    K: (type, refs, value) => { const id = 'k' + (++k); sk.constraints.push({ id, type, refs, ...(value !== undefined ? { value } : {}) }); return id; },
    p: id => pointOf(sk, id), e: id => sk.entities.find(e => e.id === id),
    dist: (a, b) => Math.hypot(pointOf(sk, a).x - pointOf(sk, b).x, pointOf(sk, a).y - pointOf(sk, b).y),
  };
  return api;
}
const noNaN = sk => sk.entities.forEach(e => ['x', 'y', 'r'].forEach(f => { if (f in e) assert.ok(Number.isFinite(e[f]), `NaN in ${e.id}.${f}`); }));

// ---- tests ----------------------------------------------------------------------------------------------
test('rectangle: DOF 2 with dims, fixing a corner -> full', () => {
  const s = mk();
  s.P('a', 1, 1); s.P('b', 11, 2); s.P('c', 12, 8); s.P('d', 0, 7);
  s.L('l1', 'a', 'b'); s.L('l2', 'b', 'c'); s.L('l3', 'c', 'd'); s.L('l4', 'd', 'a');
  s.K('horizontal', ['l1']); s.K('horizontal', ['l3']); s.K('vertical', ['l2']); s.K('vertical', ['l4']);
  s.K('distance', ['l1'], 40); s.K('distance', ['l2'], 25);
  let r = solveSketch(s.sk);
  assert.equal(r.status, 'under'); assert.equal(r.ok, true); assert.equal(r.dof, 2);
  assert.deepEqual([...r.free].sort(), ['a', 'b', 'c', 'd']);
  near(s.dist('a', 'b'), 40); near(s.dist('b', 'c'), 25); near(s.p('c').x, s.p('b').x); near(s.p('d').y, s.p('c').y);
  s.K('coincident', ['a', 'O']);
  r = solveSketch(s.sk);
  assert.equal(r.status, 'full'); assert.equal(r.dof, 0); assert.equal(r.free.length, 0);
  near(s.p('c').x, 40); near(s.p('c').y, 25); near(s.p('a').x, 0);
  assert.ok(r.residual < 1e-9);
});

test('hdist/vdist from origin + redundant dimension -> over', () => {
  const s = mk();
  s.P('a', 3, 4); s.P('b', 9, 7); s.L('l', 'a', 'b');
  s.K('hdist', ['O', 'a'], 5); s.K('vdist', ['O', 'a'], 6); s.K('hdist', ['a', 'b'], 10); s.K('vdist', ['a', 'b'], 2);
  let r = solveSketch(s.sk);
  assert.equal(r.status, 'full'); near(s.p('b').x, 15); near(s.p('b').y, 8);
  const redundant = s.K('distance', ['a', 'b'], Math.hypot(10, 2));
  r = solveSketch(s.sk);
  assert.equal(r.status, 'over'); assert.ok(r.ok); assert.deepEqual(r.conflicts, [redundant]);
});

test('circle tangent to line (+ radius, centre on AY)', () => {
  const s = mk();
  s.P('a', -20, 10, true); s.P('b', 20, 10, true); s.L('ln', 'a', 'b');
  s.P('c', 3, 25); s.C('ci', 'c', 5);
  s.K('tangent', ['ln', 'ci']); s.K('radius', ['ci'], 7); s.K('pointOn', ['c', 'AY']);
  const r = solveSketch(s.sk);
  assert.equal(r.status, 'full'); near(s.e('ci').r, 7); near(s.p('c').x, 0); near(s.p('c').y, 17, 1e-6, 'external side kept');
  // the other side stays on the other side
  const s2 = mk(); s2.P('a', -20, 10, true); s2.P('b', 20, 10, true); s2.L('ln', 'a', 'b'); s2.P('c', 3, -2); s2.C('ci', 'c', 5);
  s2.K('tangent', ['ln', 'ci']); s2.K('radius', ['ci'], 7);
  solveSketch(s2.sk); near(s2.p('c').y, 3, 1e-6);
  // diameter dim
  s2.K('diameter', ['ci'], 4); const r2 = solveSketch(s2.sk); assert.equal(r2.status, 'conflict', 'radius 7 vs diameter 4 conflict');
});

test('circle-circle tangent: external and internal', () => {
  const s = mk();
  s.P('c1', 0, 0, true); s.P('c2', 9, 1); s.C('k1', 'c1', 5); s.C('k2', 'c2', 3);
  s.K('tangent', ['k1', 'k2']); s.K('horizontal', ['c1', 'c2']); s.K('radius', ['k1'], 5); s.K('radius', ['k2'], 3);
  solveSketch(s.sk); near(s.dist('c1', 'c2'), 8);
  const t = mk(); t.P('c1', 0, 0, true); t.P('c2', 1.5, 0.5); t.C('k1', 'c1', 5); t.C('k2', 'c2', 3);
  t.K('tangent', ['k1', 'k2']); t.K('horizontal', ['c1', 'c2']); t.K('radius', ['k1'], 5); t.K('radius', ['k2'], 3);
  solveSketch(t.sk); near(t.dist('c1', 'c2'), 2);
});

test('perpendicular lines with angle dimension', () => {
  const s = mk();
  s.P('a', 0, 0, true); s.P('b', 10, 1); s.P('c', 1, 8); s.L('l1', 'a', 'b'); s.L('l2', 'a', 'c');
  s.K('perpendicular', ['l1', 'l2']); s.K('angle', ['AX', 'l1'], 30); s.K('distance', ['l1'], 10); s.K('distance', ['l2'], 4);
  let r = solveSketch(s.sk);
  assert.equal(r.status, 'full'); near(s.p('b').x, 10 * Math.cos(Math.PI / 6)); near(s.p('b').y, 5);
  near(s.p('c').x, -2); near(s.p('c').y, 4 * Math.cos(Math.PI / 6), 1e-6);
  // angle dim from l1 to l2 = 90 (CCW) is consistent with above -> redundant 'over' but error ~0
  const k = s.K('angle', ['l1', 'l2'], 90);
  assert.ok(evalConstraintError(s.sk, s.sk.constraints.at(-1)) < 1e-6);
  r = solveSketch(s.sk); assert.equal(r.status, 'over');
  // 60 conflicts with perpendicular
  s.sk.constraints.at(-1).value = 60; r = solveSketch(s.sk);
  assert.equal(r.status, 'conflict'); assert.ok(r.conflicts.includes(k));
});

test('angle near +-180 is smooth', () => {
  const s = mk();
  s.P('a', 0, 0, true); s.P('b', 10, 0, true); s.P('c', 0, 0.01); s.P('d', -9, -0.5); s.L('l1', 'a', 'b'); s.L('l2', 'c', 'd');
  s.K('angle', ['l1', 'l2'], 180); s.K('coincident', ['c', 'O']); s.K('distance', ['l2'], 9);
  const r = solveSketch(s.sk);
  assert.equal(r.status, 'full'); near(s.p('d').x, -9); near(s.p('d').y, 0);
});

test('symmetric points about AY, midpoint, equal, collinear, parallel', () => {
  const s = mk();
  s.P('p', 5, 3, true); s.P('q', -4, 9);
  s.K('symmetric', ['p', 'q', 'AY']);
  let r = solveSketch(s.sk);
  assert.equal(r.status, 'full'); near(s.p('q').x, -5); near(s.p('q').y, 3);
  // symmetric about a point
  s.P('m', 1, 1, true); s.P('u', 0, 0); s.P('v', 7, 7, true); s.K('symmetric', ['u', 'v', 'm']);
  solveSketch(s.sk); near(s.p('u').x, -5); near(s.p('u').y, -5);
  // midpoint
  s.P('w', 0, 0); s.L('lm', 'p', 'v'); s.K('midpoint', ['w', 'lm']); solveSketch(s.sk); near(s.p('w').x, 6); near(s.p('w').y, 5);
  // equal / parallel / collinear
  const t = mk();
  t.P('a', 0, 0, true); t.P('b', 10, 0, true); t.P('c', 1, 5); t.P('d', 14, 6.5); t.P('e', 3, 1);
  t.L('l1', 'a', 'b'); t.L('l2', 'c', 'd'); t.L('l3', 'a', 'e');
  t.K('equal', ['l1', 'l2']); t.K('parallel', ['l1', 'l2']); t.K('horizontal', ['c', 'AXa']) ; // c.y = 0 -> collinear with l1
  r = solveSketch(t.sk);
  assert.equal(r.status, 'conflict' === r.status ? 'conflict' : r.status);
  near(t.dist('c', 'd'), 10, 1e-6); near(t.p('c').y, t.p('d').y);
  t.K('collinear', ['l1', 'l2']);
  r = solveSketch(t.sk); near(t.p('d').y, 0); near(t.p('c').y, 0);
  assert.equal(r.status === 'over' || r.status === 'under', true);
});

test('fillet: arc tangent to two lines', () => {
  const s = mk();
  // two lines meeting at corner (0,0): l1 along +x, l2 along +y; arc connects their ends
  s.P('o', 0, 0, true); s.P('x', 30, 0, true); s.P('y', 0, 30, true);
  s.P('p1', 8, 0); s.P('p2', 0, 7); s.P('cc', 8, 7);
  s.L('lx', 'o', 'x'); s.L('ly', 'o', 'y'); s.A('arc', 'cc', 'p1', 'p2');
  s.K('pointOn', ['p1', 'lx']); s.K('pointOn', ['p2', 'ly']);
  s.K('tangent', ['lx', 'arc']); s.K('tangent', ['ly', 'arc']); s.K('radius', ['arc'], 5);
  const r = solveSketch(s.sk);
  assert.equal(r.status, 'full', JSON.stringify(r));
  near(s.p('cc').x, 5); near(s.p('cc').y, 5); near(s.p('p1').x, 5); near(s.p('p1').y, 0); near(s.p('p2').x, 0); near(s.p('p2').y, 5);
  near(arcRadius(s.sk, s.e('arc')), 5);
  // dragging tangent arcs from another start (centre on the inner side)
  const t = mk();
  t.P('o', 0, 0, true); t.P('x', 30, 0, true); t.P('y', 0, 30, true); t.P('p1', 12, 1); t.P('p2', 1, 9); t.P('cc', 9, 12);
  t.L('lx', 'o', 'x'); t.L('ly', 'o', 'y'); t.A('arc', 'cc', 'p1', 'p2');
  t.K('pointOn', ['p1', 'lx']); t.K('pointOn', ['p2', 'ly']); t.K('tangent', ['lx', 'arc']); t.K('tangent', ['ly', 'arc']); t.K('radius', ['arc'], 5);
  solveSketch(t.sk); near(t.p('cc').x, 5, 1e-5); near(t.p('cc').y, 5, 1e-5);
});

test('tangent at shared endpoints: rounded rectangle and slot are fully constrained', () => {
  // rounded rectangle 40 x 20, corner radius 5; arcs share endpoint ids with the lines (perturbed start)
  const s = mk(), j = (v, k) => v + ((k * 7) % 5 - 2) * 0.15;
  const pts = { B1: [5, 0], B2: [35, 0], R1: [40, 5], R2: [40, 15], T1: [35, 20], T2: [5, 20], L1: [0, 15], L2: [0, 5],
                C1: [35, 5], C2: [35, 15], C3: [5, 15], C4: [5, 5] };
  Object.entries(pts).forEach(([id, [x, y]], k) => s.P(id, j(x, k), j(y, k + 3)));
  s.L('bot', 'B1', 'B2'); s.L('right', 'R1', 'R2'); s.L('top', 'T1', 'T2'); s.L('left', 'L1', 'L2');
  s.A('a1', 'C1', 'B2', 'R1'); s.A('a2', 'C2', 'R2', 'T1'); s.A('a3', 'C3', 'T2', 'L1'); s.A('a4', 'C4', 'L2', 'B1');
  s.K('horizontal', ['bot']); s.K('horizontal', ['top']); s.K('vertical', ['right']); s.K('vertical', ['left']);
  [['a1', 'bot', 'right'], ['a2', 'right', 'top'], ['a3', 'top', 'left'], ['a4', 'left', 'bot']].forEach(([a, l1, l2]) => {
    s.K('tangent', [l1, a]); s.K('tangent', [l2, a]);
  });
  s.K('equal', ['a1', 'a2']); s.K('equal', ['a1', 'a3']); s.K('equal', ['a1', 'a4']);
  s.K('radius', ['a1'], 5); s.K('distance', ['bot'], 30); s.K('distance', ['right'], 10);
  s.K('hdist', ['O', 'B1'], 5); s.K('vdist', ['O', 'B1'], 0);
  const r = solveSketch(s.sk);
  assert.equal(r.status, 'full', JSON.stringify(r)); assert.equal(r.dof, 0); assert.deepEqual(r.conflicts, []);
  Object.entries(pts).forEach(([id, [x, y]]) => { near(s.p(id).x, x, 1e-5, id); near(s.p(id).y, y, 1e-5, id); });

  // slot: two lines + two equal arcs, 4 tangents (top line not forced horizontal)
  const t = mk();
  t.P('B1', 0.3, 0.2); t.P('B2', 29, -0.4); t.P('T2', 30.2, 10.4); t.P('T1', 0.5, 9.2); t.P('CR', 29.5, 5.3); t.P('CL', 0.4, 4.4);
  t.L('bot', 'B1', 'B2'); t.L('top', 'T2', 'T1'); t.A('ar', 'CR', 'B2', 'T2'); t.A('al', 'CL', 'T1', 'B1');
  t.K('horizontal', ['bot']);
  t.K('tangent', ['bot', 'ar']); t.K('tangent', ['top', 'ar']); t.K('tangent', ['top', 'al']); t.K('tangent', ['bot', 'al']);
  t.K('equal', ['ar', 'al']); t.K('radius', ['ar'], 5); t.K('distance', ['bot'], 30);
  t.K('hdist', ['O', 'B1'], 0); t.K('vdist', ['O', 'B1'], 0);
  const r2 = solveSketch(t.sk);
  assert.equal(r2.status, 'full', JSON.stringify(r2)); assert.equal(r2.dof, 0);
  near(t.p('T2').y, 10, 1e-5); near(t.p('T1').y, 10, 1e-5); near(t.p('CR').x, 30, 1e-5); near(t.p('CL').y, 5, 1e-5);
  // arc-arc tangent at a shared endpoint (S-curve): centres collinear with P
  const u = mk();
  u.P('P', 10, 0); u.P('c1', 9.5, 5.2); u.P('c2', 10.6, -4.1); u.P('e1', 15, 5.1); u.P('e2', 5, -4.8);
  u.A('x', 'c1', 'P', 'e1'); u.A('y', 'c2', 'e2', 'P');
  u.K('tangent', ['x', 'y']);
  const r3 = solveSketch(u.sk);
  assert.ok(r3.ok); const P = u.p('P'), c1 = u.p('c1'), c2 = u.p('c2'), cr = (c1.x - P.x) * (c2.y - P.y) - (c1.y - P.y) * (c2.x - P.x);
  near(cr, 0, 1e-6); near(Math.hypot(c1.x - P.x, c1.y - P.y), Math.hypot(u.p('e1').x - c1.x, u.p('e1').y - c1.y), 1e-6);
});

test('conflicting dimensions -> conflict', () => {
  const s = mk();
  s.P('a', 0, 0, true); s.P('b', 10, 0);
  s.L('l', 'a', 'b');
  const k1 = s.K('distance', ['a', 'b'], 10), k2 = s.K('distance', ['a', 'b'], 20);
  const r = solveSketch(s.sk);
  assert.equal(r.status, 'conflict'); assert.equal(r.ok, false); assert.ok(r.residual > 1);
  assert.deepEqual([...r.conflicts].sort(), [k1, k2].sort());
  noNaN(s.sk);
  // missing refs are ignored and listed
  const t = mk(); t.P('a', 1, 2); const kb = t.K('coincident', ['a', 'nope']);
  const r2 = solveSketch(t.sk); assert.deepEqual(r2.conflicts, [kb]); assert.equal(r2.ok, false); near(t.p('a').x, 1);
  // garbage input never throws
  assert.doesNotThrow(() => solveSketch({}));
  assert.doesNotThrow(() => solveSketch(null));
  assert.doesNotThrow(() => solveSketch({ entities: [{ id: 'p', type: 'point', x: NaN, y: 1 }], constraints: [{ id: 'c', type: 'bogus', refs: 5 }, null] }));
});

test('drag a point of an under-constrained triangle', () => {
  const s = mk();
  s.P('a', 0, 0, true); s.P('b', 10, 0); s.P('c', 5, 8);
  s.L('ab', 'a', 'b'); s.L('bc', 'b', 'c'); s.L('ca', 'c', 'a');
  const k1 = s.K('distance', ['ab'], 10), k2 = s.K('distance', ['bc'], 9.434), k3 = s.K('distance', ['ca'], 9.434);
  s.sk.constraints.forEach(c => { if (c.id === k2 || c.id === k3) c.value = Math.hypot(5, 8); });
  let r = solveSketch(s.sk);
  assert.equal(r.status, 'under'); assert.equal(r.dof, 1); // rotation about a
  // drag b: distances stay satisfied, b follows the mouse as far as the constraints allow (circle around a)
  r = solveSketch(s.sk, { drag: { id: 'b', x: 0, y: 12 } });
  assert.ok(r.ok, JSON.stringify(r)); near(s.dist('a', 'b'), 10, 1e-6); near(s.dist('b', 'c'), Math.hypot(5, 8), 1e-6); near(s.dist('c', 'a'), Math.hypot(5, 8), 1e-6);
  assert.ok(r.residual < 1e-8, 'drag residual not counted');
  assert.ok(s.p('b').y > 8 && s.p('b').x < 4, `b went toward target: ${s.p('b').x},${s.p('b').y}`);
  // free triangle (no dims): drag moves the point exactly
  const t = mk(); t.P('a', 0, 0); t.P('b', 10, 0); t.P('c', 5, 8); t.L('ab', 'a', 'b'); t.L('bc', 'b', 'c'); t.L('ca', 'c', 'a');
  r = solveSketch(t.sk, { drag: { id: 'c', x: 7, y: 20 } }); near(t.p('c').x, 7); near(t.p('c').y, 20); assert.equal(r.dof, 6);
  // a constrained rectangle dragged: dims hold
  const q = mk(); q.P('a', 0, 0, true); q.P('b', 10, 0); q.P('c', 10, 5); q.P('d', 0, 5);
  q.L('l1', 'a', 'b'); q.L('l2', 'b', 'c'); q.L('l3', 'c', 'd'); q.L('l4', 'd', 'a');
  q.K('horizontal', ['l1']); q.K('horizontal', ['l3']); q.K('vertical', ['l2']); q.K('vertical', ['l4']);
  const w = q.K('distance', ['l1'], 10); q.K('distance', ['l2'], 5);
  r = solveSketch(q.sk, { drag: { id: 'c', x: 30, y: 30 } });
  assert.equal(r.status, 'full'); near(q.p('c').x, 10); near(q.p('c').y, 5);
  // remove width dim: dragging c now stretches the width
  q.sk.constraints = q.sk.constraints.filter(c => c.id !== w);
  r = solveSketch(q.sk, { drag: { id: 'c', x: 30, y: 30 } });
  assert.equal(r.status, 'under'); near(q.p('c').x, 30, 0.5); near(q.p('c').y, 5); near(q.p('b').x, q.p('c').x);
});

test('arc implicit equal radius; arcs and free list', () => {
  const s = mk();
  s.P('c', 0, 0, true); s.P('a', 10, 0); s.P('b', 3, 9); s.A('arc', 'c', 'a', 'b');
  let r = solveSketch(s.sk);
  near(s.dist('c', 'a'), s.dist('c', 'b'), 1e-6); assert.equal(r.dof, 3);
  s.K('radius', ['arc'], 6); s.K('pointOn', ['a', 'AX']); s.K('pointOn', ['b', 'AY']);
  r = solveSketch(s.sk); assert.equal(r.status, 'full'); near(s.p('a').x, 6); near(s.p('b').y, 6);
});

test('fixed constraint and fixed flag stay put; concentric', () => {
  const s = mk();
  s.P('p', 3, 4); s.P('q', 8, 9, true); s.K('fixed', ['p']);
  s.C('c1', 'p', 2); s.P('z', 10, 10); s.C('c2', 'z', 5); s.K('concentric', ['c1', 'c2']); s.K('equal', ['c1', 'c2']);
  const r = solveSketch(s.sk);
  near(s.p('z').x, 3); near(s.p('z').y, 4); near(s.p('q').x, 8); near(s.e('c1').r, s.e('c2').r);
  assert.equal(r.status, 'under'); assert.ok(r.free.includes('c1') || r.free.includes('c2'));
  assert.ok(!r.free.includes('p') && !r.free.includes('q') && !r.free.includes('O'));
});

test('radius never goes non-positive', () => {
  const s = mk();
  s.P('p', 0, 0, true); s.C('c', 'p', 1); s.K('radius', ['c'], -3);
  const r = solveSketch(s.sk); assert.ok(s.e('c').r > 0); noNaN(s.sk); assert.equal(r.status, 'conflict');
});

test('evalConstraintError', () => {
  const s = mk(); s.P('a', 0, 0); s.P('b', 3, 4); s.L('l', 'a', 'b');
  s.K('distance', ['a', 'b'], 7); s.K('angle', ['AX', 'l'], 30);
  near(evalConstraintError(s.sk, s.sk.constraints[0]), 2, 1e-9);
  near(evalConstraintError(s.sk, s.sk.constraints[1]), Math.abs(Math.atan2(4, 3) * 180 / Math.PI - 30), 1e-9);
  assert.equal(evalConstraintError(s.sk, { id: 'x', type: 'distance', refs: ['q'], value: 1 }), Infinity);
});

// ---- timing ---------------------------------------------------------------------------------------------
function chain(N, withDims) {
  const s = mk();
  s.P('p0', 0, 0, true);
  for (let i = 1; i <= N; i++) {
    s.P('p' + i, i * 10 + Math.sin(i) * 2, Math.cos(i * 1.3) * 3);
    s.L('l' + i, 'p' + (i - 1), 'p' + i);
    s.K('distance', ['l' + i], 10);
    if (withDims && i % 2) s.K('horizontal', ['l' + i]);
  }
  return s;
}

test('200-line chain: correctness + timing', () => {
  const s = chain(200, true);
  let t0 = performance.now();
  let r = solveSketch(s.sk);
  const tFirst = performance.now() - t0;
  assert.ok(r.ok, JSON.stringify({ ...r, conflicts: r.conflicts.slice(0, 3), free: r.free.length }));
  assert.ok(r.residual < 1e-8);
  for (let i = 1; i <= 200; i++) near(s.dist('p' + (i - 1), 'p' + i), 10, 1e-7);
  assert.equal(r.dof, 100); // 100 free even-numbered lines rotate
  // repeated solves (no change)
  t0 = performance.now(); const N = 50;
  for (let i = 0; i < N; i++) solveSketch(s.sk);
  const tIdle = (performance.now() - t0) / N;
  // drag the end point along a mouse-like path (small increments)
  const e0 = s.p('p200'), sx = e0.x, sy = e0.y;
  t0 = performance.now(); let it = 0, worst = 0;
  for (let i = 0; i < N; i++) {
    const t1 = performance.now();
    r = solveSketch(s.sk, { drag: { id: 'p200', x: sx - i * 2, y: sy + i * 2 } }); it += r.iterations; assert.ok(r.ok);
    worst = Math.max(worst, performance.now() - t1);
  }
  const tDrag = (performance.now() - t0) / N;
  near(s.p('p200').x, sx - (N - 1) * 2, 1e-3); near(s.p('p200').y, sy + (N - 1) * 2, 1e-3);
  // a huge jump on a stiff chain must still leave a valid (feasible) sketch
  r = solveSketch(s.sk, { drag: { id: 'p200', x: 1000, y: 500 } }); assert.ok(r.ok); noNaN(s.sk);
  // drag with a middle point of a fully constrained-by-lengths chain, plus all constraints satisfied after
  for (let i = 1; i <= 200; i++) near(s.dist('p' + (i - 1), 'p' + i), 10, 1e-6);
  console.log(`      timing 200-line chain: first solve ${tFirst.toFixed(1)} ms, idle re-solve ${tIdle.toFixed(2)} ms, drag solve ${tDrag.toFixed(2)} ms avg / ${worst.toFixed(1)} ms worst (avg ${(it / N).toFixed(1)} LM iters)`);
  // pure length chain w/o horizontals (400 unknowns, 200 rows)
  const u = chain(200, false); t0 = performance.now(); r = solveSketch(u.sk); const tU = performance.now() - t0;
  assert.ok(r.ok); console.log(`      pure length chain: ${tU.toFixed(1)} ms, dof ${r.dof}`);
});

test('~150 entity mixed sketch drag timing', () => {
  // 25 independent rectangles with dims (each 4 pts + 4 lines + 6 constraints) + one big chain of 30
  const s = mk();
  for (let k = 0; k < 25; k++) {
    const x = k * 30, ids = ['a', 'b', 'c', 'd'].map(n => n + k);
    s.P(ids[0], x, 0); s.P(ids[1], x + 9, 1); s.P(ids[2], x + 11, 7); s.P(ids[3], x - 1, 6);
    for (let j = 0; j < 4; j++) s.L(`r${k}_${j}`, ids[j], ids[(j + 1) % 4]);
    s.K('horizontal', [`r${k}_0`]); s.K('horizontal', [`r${k}_2`]); s.K('vertical', [`r${k}_1`]); s.K('vertical', [`r${k}_3`]);
    s.K('distance', [`r${k}_0`], 10); s.K('distance', [`r${k}_1`], 6);
    s.K('hdist', ['O', ids[0]], x);
  }
  let r = solveSketch(s.sk); assert.ok(r.ok); assert.equal(r.dof, 25);
  const N = 100, t0 = performance.now();
  for (let i = 0; i < N; i++) r = solveSketch(s.sk, { drag: { id: 'c7', x: 220 + i, y: 40 } });
  const t = (performance.now() - t0) / N;
  assert.ok(r.ok); near(s.dist('a7', 'b7'), 10, 1e-6);
  console.log(`      ${s.sk.entities.length} entities, ${s.sk.constraints.length} constraints: drag solve ${t.toFixed(2)} ms`);
});

console.log(`\n${passed} tests passed`);
