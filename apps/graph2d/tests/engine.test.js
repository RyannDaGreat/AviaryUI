import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Engine} from '../src/lib/math/engine/analyze.js';
import {computeGeometry} from '../src/lib/render/geometry.js';

const BOUNDS = {xmin: -10, xmax: 10, ymin: -7, ymax: 7, width: 800, height: 560};
const expr = (id, latex, extra = {}) => ({id, type: 'expr', latex, hidden: false, domain: {min: '', max: ''}, ...extra});
const table = (id, columns) => ({id, type: 'table', columns: columns.map((c, i) => ({id: `${id}c${i}`, hidden: false, drag: 'both', ...c}))});
const run = (items, settings = {}) => new Engine().sync(items, settings).analysis;

test('an explicit curve plots and a slider moves it without recompiling', () => {
  const engine = new Engine();
  const items = [expr('a', 'a=2'), expr('b', 'y=ax')];
  const {analysis} = engine.sync(items, {});
  assert.equal(analysis.plots.length, 1);
  const spec = analysis.plots[0];
  assert.equal(spec.f(3), 6);
  const stampBefore = spec.stamp;
  items[0].latex = 'a=5';
  const {mode, analysis: again} = engine.sync(items, {});
  assert.equal(mode, 'values');
  assert.equal(again, analysis);
  assert.equal(spec.f(3), 15);
  assert.notEqual(spec.stamp, stampBefore);
  assert.equal(analysis.rows.get('a').kind, 'slider');
});

test('functions, derivatives and undefined variables', () => {
  const a = run([expr('f', 'f(x)=x^2'), expr('d', "y=f'(x)"), expr('u', 'y=bx')]);
  assert.equal(a.plots.length, 2);
  assert.ok(Math.abs(a.plots[1].f(3) - 6) < 1e-9);
  assert.deepEqual(a.rows.get('u').missing, ['b']);
  assert.match(a.rows.get('u').error, /Undefined variable: b/);
});

test('implicit circle, inequality and parametric/polar curves produce geometry', () => {
  const a = run([expr('c', 'x^2+y^2=25'), expr('i', 'y>x^2'), expr('p', '(\\cos t,\\sin t)', {domain: {min: '0', max: '2\\pi'}}), expr('r', 'r=\\sin 3\\theta')]);
  assert.deepEqual(a.plots.map(s => s.type), ['implicit', 'explicit', 'parametric', 'parametric']);
  for (const spec of a.plots) {
    const g = computeGeometry(spec, BOUNDS);
    assert.ok(g.lines.length + g.fills.length > 0, spec.type);
  }
  assert.ok(computeGeometry(a.plots[1], BOUNDS).fills.length > 0);
});

test('points: literal and slider drags, lists and display', () => {
  const a = run([expr('s', 'k=2'), expr('p', '(1,2)'), expr('q', '(k,3)'), expr('l', '[1...3]'), expr('m', '[(n,n^2)\\operatorname{for}n=[1...4]]')]);
  const points = a.plots.filter(s => s.type === 'points');
  assert.equal(points.length, 3);
  assert.deepEqual(points[0].drag, {kind: 'literal', itemId: 'p'});
  assert.equal(points[1].drag.kind, 'vars');
  assert.equal(points[1].drag.x.name, 'k');
  assert.equal(points[2].points.length, 4);
  assert.equal(a.rows.get('l').display, '[1, 2, 3]');
});

test('a regression fits a table and plots its curve', () => {
  const items = [
    table('t', [{latex: 'x_1', values: ['0', '1', '2', '3']}, {latex: 'y_1', values: ['1', '3', '5', '7']}]),
    expr('r', 'y_1\\sim mx_1+b'),
  ];
  const a = run(items);
  assert.ok(Math.abs(a.valueOf('m') - 2) < 1e-6);
  assert.ok(Math.abs(a.valueOf('b') - 1) < 1e-6);
  assert.match(a.rows.get('r').display, /R² = 1/);
  const spec = a.plots.find(s => s.itemId === 'r');
  assert.ok(Math.abs(spec.f(10) - 21) < 1e-5);
  const tablePlot = a.plots.find(s => s.type === 'points');
  assert.equal(tablePlot.points.length, 4);
  assert.deepEqual(tablePlot.drag.mode, 'both');
});

test('a regression refits when a slider changes the data', () => {
  const engine = new Engine();
  const items = [expr('k', 'k=1'), table('t', [{latex: 'x_1', values: ['0', '1', '2']}, {latex: 'y_1', values: ['0', 'k', '2k']}]), expr('r', 'y_1\\sim mx_1+b')];
  const {analysis} = engine.sync(items, {});
  assert.ok(Math.abs(analysis.valueOf('m') - 1) < 1e-6);
  items[0].latex = 'k=3';
  engine.sync(items, {});
  assert.ok(Math.abs(analysis.valueOf('m') - 3) < 1e-6);
});

test('errors are per row; cycles and duplicates are reported', () => {
  const a = run([expr('1', 'y=('), expr('2', 'a=b'), expr('3', 'b=a'), expr('4', 'c=1'), expr('5', 'c=2'), expr('6', 'y=x')]);
  assert.ok(a.rows.get('1').error);
  assert.match(a.rows.get('2').error + a.rows.get('3').error, /Circular/);
  assert.match(a.rows.get('5').error, /already defined/);
  assert.equal(a.plots.length, 1);
});

test('degrees mode and hidden rows', () => {
  const a = run([expr('s', 'y=\\sin x'), expr('h', 'y=x', {hidden: true})], {degrees: true});
  assert.equal(a.plots.length, 1);
  assert.ok(Math.abs(a.plots[0].f(90) - 1) < 1e-12);
});

test('piecewise, lists of curves and the calculus rows', () => {
  const a = run([
    expr('p', 'y=\\left\\{x<0:-x,x^2\\right\\}'),
    expr('l', 'y=[1,2,3]x'),
    expr('i', 'I=\\int_0^1x^2dx'),
    expr('g', 'f(x)=\\sin x'),
    expr('t', 'y=f\'(0)x+f(0)'),
  ]);
  assert.equal(a.plots.length, 1 + 3 + 1 + 1);
  assert.ok(Math.abs(a.valueOf('I') - 1 / 3) < 1e-9);
  assert.ok(Math.abs(a.plots[a.plots.length - 1].f(2) - 2) < 1e-9);
});

test('conditions joined by "and" make one shaded region, and the typed words work', () => {
  const a = run([expr('a', '0<x<3\\land y<x'), expr('b', '\\operatorname{\\mathrm{abs}}\\left(-3\\right)')]);
  assert.equal(a.rows.get('a').kind, 'inequality');
  assert.equal(a.plots.length, 1);
  const g = computeGeometry(a.plots[0], BOUNDS);
  assert.ok(g.fills.length > 0);
  assert.equal(a.rows.get('b').display, '3');
});
