import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Engine} from '../src/lib/math/engine/analyze.js';
import {computeGeometry} from '../src/lib/render/geometry.js';
import {parseLatex} from '../src/lib/math/parse.js';
import {evaluate} from '../src/lib/math/evaluate.js';
import {DEMOS} from '../src/lib/demos/index.js';

// doc.svelte.js declares its state with the Svelte rune `$state`, which only the Svelte compiler knows.
// Outside the compiler a plain pass-through is exactly what the rune means for a value, so normalizeDocument runs as in the app.
globalThis.$state = value => value;
const {normalizeDocument} = await import('../src/lib/state/doc.svelte.js');

const PANE = {width: 960, height: 600};  // the graph pane of the app, about 16:10
const SLIDER_STEPS = 5;  // values tried across each animated slider's range
const SLIDER_DECIMALS = 6;  // keeps slider values out of exponent notation, which a number literal could not read
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const EXPECTED_IDS = ['penguin', 'projectile', 'fourier', 'tangent', 'regression', 'polar', 'lissajous', 'inequalities', 'functions'];
const NOT_GEOMETRY = new Set(['points', 'polygon']);  // drawn straight from the spec

/**
 * Pure function. The view bounds of a document in the app's pane.
 *
 * @param {object} doc - normalized
 * @returns {object}
 * @example boundsOf({viewport: {xmin: -1, xmax: 1, ymin: -1, ymax: 1}}).width // 960
 */
const boundsOf = doc => ({...doc.viewport, ...PANE});

/**
 * Query. A demo as the app opens it: normalized document, engine, analysis.
 *
 * @param {object} demo
 * @returns {{doc: object, engine: Engine, analysis: object}}
 */
function open(demo) {
  const doc = normalizeDocument(demo.build());
  const engine = new Engine();
  const {analysis} = engine.sync(doc.items, doc.settings);
  return {doc, engine, analysis};
}

/**
 * Query. Messages of every row error in an analysis (rows of notes and folders count too and are always clean).
 *
 * @param {object} doc
 * @param {object} analysis
 * @returns {string[]}
 */
const errorsOf = (doc, analysis) => doc.items.filter(item => analysis.rows.get(item.id)?.error).map(item => `${item.latex ?? item.title ?? item.type}: ${analysis.rows.get(item.id).error}`);

/**
 * Query. A LaTeX number such as '2\\pi' evaluated.
 *
 * @param {string} latex
 * @returns {number}
 */
const numberOf = latex => evaluate(parseLatex(latex), {}, {functions: {}, degrees: false});

/**
 * Query. Slider rows that start animated: [{item, name, min, max, step}].
 *
 * @param {object} doc
 * @returns {object[]}
 */
function playingSliders(doc) {
  return doc.items.filter(item => item.type === 'expr' && item.slider.playing).map(item => ({
    item, name: item.latex.split('=')[0], min: numberOf(item.slider.min), max: numberOf(item.slider.max), step: item.slider.step ? numberOf(item.slider.step) : 0,
  }));
}

/**
 * Command (adds a hidden row to the document, runs the engine, removes the row). Evaluates a LaTeX expression in the
 * document's scope, so a test can call the document's own functions, e.g. `S(1.5)`.
 *
 * @param {object} doc
 * @param {Engine} engine
 * @param {string} latex - an expression with a number value
 * @returns {number}
 */
function valueOf(doc, engine, latex) {
  const probe = {id: 'test-probe', type: 'expr', latex: `V_{probe}=${latex}`, hidden: false, domain: {min: '', max: ''}};
  doc.items.push(probe);
  const {analysis} = engine.sync(doc.items, doc.settings);
  doc.items.pop();
  assert.equal(analysis.rows.get(probe.id).error, null, latex);
  return analysis.valueOf('V_probe');
}

/**
 * Pure function. `count` values evenly across [min, max], snapped to the step when there is one.
 *
 * @param {{min: number, max: number, step: number}} slider
 * @param {number} count
 * @returns {number[]}
 * @example sliderValues({min: 0, max: 1, step: 0.5}, 3) // [0, 0.5, 1]
 */
function sliderValues({min, max, step}, count) {
  return Array.from({length: count}, (_, i) => {
    const raw = min + (max - min) * i / (count - 1);
    const snapped = step ? min + Math.round((raw - min) / step) * step : raw;
    return +snapped.toFixed(SLIDER_DECIMALS);
  });
}

test('the demo list: ids, order, titles and blurbs', () => {
  assert.deepEqual(DEMOS.map(d => d.id), EXPECTED_IDS);
  for (const demo of DEMOS) {
    assert.ok(demo.title.length > 0 && demo.blurb.length > 0 && typeof demo.build === 'function', demo.id);
    assert.doesNotMatch(demo.blurb, /\n/, `${demo.id}: the blurb is one sentence`);
  }
});

for (const demo of DEMOS) {
  test(`${demo.id}: a well-formed document`, () => {
    const raw = demo.build();
    assert.notEqual(demo.build(), raw, 'build() returns a fresh document each call');
    const doc = normalizeDocument(raw);
    const {xmin, xmax, ymin, ymax} = doc.viewport;
    assert.ok(xmax > xmin && ymax > ymin, 'viewport');
    assert.equal(new Set(doc.items.map(i => i.id)).size, doc.items.length, 'ids are unique');
    const folders = doc.items.filter(i => i.type === 'folder');
    const folderIds = new Set(folders.map(f => f.id));
    let current = null;
    for (const item of doc.items) {
      if (item.type === 'folder') current = item.id;
      else if (item.folder) {
        assert.ok(folderIds.has(item.folder), `${item.latex}: its folder exists`);
        assert.equal(item.folder, current, `${item.latex}: folder members follow their folder`);
      } else current = null;
      if (item.type === 'expr') assert.match(item.color, HEX_COLOR, item.latex);
      if (item.type === 'table') for (const column of item.columns) assert.match(column.color, HEX_COLOR);
    }
    assert.ok(doc.items.some(i => i.type === 'expr' && !i.hidden), 'something is drawn');
  });

  test(`${demo.id}: no row has an error and every plot has geometry`, () => {
    const {doc, analysis} = open(demo);
    assert.deepEqual(errorsOf(doc, analysis), []);
    const bounds = boundsOf(doc);
    assert.ok(analysis.plots.length > 0);
    for (const spec of analysis.plots) {
      const label = `${spec.itemId} ${spec.type}`;
      if (spec.type === 'points') assert.ok(spec.points.length >= 1, `${label}: at least one point`);
      if (NOT_GEOMETRY.has(spec.type)) continue;
      const {lines, fills} = computeGeometry(spec, bounds);
      assert.ok(lines.length + fills.length > 0, `${label} of "${doc.items.find(i => i.id === spec.itemId).latex}" is empty in the viewport`);
    }
  });

  test(`${demo.id}: animated sliders stay error-free across their whole range`, () => {
    const {doc, engine} = open(demo);
    const bounds = boundsOf(doc);
    for (const slider of playingSliders(doc)) {
      for (const value of sliderValues(slider, SLIDER_STEPS)) {
        slider.item.latex = `${slider.name}=${value}`;
        const {analysis} = engine.sync(doc.items, doc.settings);
        assert.deepEqual(errorsOf(doc, analysis), [], `${slider.name}=${value}`);
        for (const spec of analysis.plots) if (!NOT_GEOMETRY.has(spec.type)) computeGeometry(spec, bounds);
      }
    }
  });
}

test('penguin: drawn from regions, outline-free, with its inks', () => {
  const {doc} = open(DEMOS.find(d => d.id === 'penguin'));
  const regions = doc.items.filter(i => i.type === 'expr' && /\\le|\\ge/.test(i.latex));
  assert.ok(regions.length >= 40);
  const filled = regions.filter(i => i.fillOpacity === 1);
  assert.ok(filled.every(i => i.lineWidth === 0), 'opaque art regions have no outline (outlines paint over every fill)');
  const colors = new Set(doc.items.map(i => i.color));
  for (const ink of ['#1f2430', '#fa7e19', '#ffffff']) assert.ok(colors.has(ink), ink);
  assert.ok(doc.settings.degrees === false);
  const {xmin, xmax, ymin, ymax} = doc.viewport;
  assert.ok(Math.abs((xmax - xmin) / (ymax - ymin) - PANE.width / PANE.height) < 1e-9, 'viewport matches the pane aspect, so circles are round');
});

test('projectile: flight time, range and apex match the closed forms', () => {
  const {doc, analysis} = open(DEMOS.find(d => d.id === 'projectile'));
  assert.equal(doc.settings.degrees, true);
  const v = 25, angle = 55 * Math.PI / 180, g = 9.81, h = 2;
  const vx = v * Math.cos(angle), vy = v * Math.sin(angle);
  const flight = (vy + Math.sqrt(vy * vy + 2 * g * h)) / g;
  assert.ok(Math.abs(analysis.valueOf('T') - flight) < 1e-9);
  assert.ok(Math.abs(analysis.valueOf('R') - vx * flight) < 1e-9);
  assert.ok(Math.abs(analysis.valueOf('H') - (h + vy * vy / (2 * g))) < 1e-9);
  const path = analysis.plots.find(s => s.type === 'parametric' && Math.abs(s.fy(1)) < 1e-9);
  assert.ok(path, 'the path lands on the ground (y = 0) at the end of its t range');
  assert.ok(Math.abs(path.fx(1) - analysis.valueOf('R')) < 1e-9);
});

test('projectile: the ball and its arrows follow the slider p', () => {
  const {doc, engine} = open(DEMOS.find(d => d.id === 'projectile'));
  const p = doc.items.find(i => i.latex?.startsWith('p='));
  assert.equal(p.slider.playing, true);
  p.latex = 'p=1';
  const {analysis} = engine.sync(doc.items, doc.settings);
  assert.ok(Math.abs(analysis.valueOf('b_y')) < 1e-9, 'the ball is on the ground when p = 1');
  assert.ok(Math.abs(analysis.valueOf('b_x') - analysis.valueOf('R')) < 1e-9);
  const arrowHeads = analysis.plots.filter(s => s.type === 'parametric' && s.tmin === -1 && s.tmax === 1);
  assert.equal(arrowHeads.length, 3);
});

test('fourier: more harmonics, smaller error; the tip of the circles is on the wave', () => {
  const {doc, engine} = open(DEMOS.find(d => d.id === 'fourier'));
  const N = doc.items.find(i => i.latex?.startsWith('N='));
  const s = doc.items.find(i => i.latex?.startsWith('s='));
  assert.equal(N.slider.playing && s.slider.playing, true);
  const errors = [];
  for (const n of [1, 3, 9, 25]) {
    N.latex = `N=${n}`;
    errors.push(engine.sync(doc.items, doc.settings).analysis.valueOf('E'));
  }
  for (let i = 1; i < errors.length; i++) assert.ok(errors[i] < errors[i - 1], `E ${errors}`);
  for (const time of [0.3, 1.7, 4.4]) {
    s.latex = `s=${time}`;
    const gap = valueOf(doc, engine, `Y\\left(N\\right)-S\\left(${time}\\right)`);
    assert.ok(Math.abs(gap) < 1e-9, `s=${time}: the chain's tip height differs from S(s) by ${gap}`);
  }
});

test('tangent: the secant turns into the tangent as h shrinks; the integral is right', () => {
  const {doc, engine} = open(DEMOS.find(d => d.id === 'tangent'));
  const h = doc.items.find(i => i.latex?.startsWith('h='));
  assert.equal(h.slider.playing, true);
  h.latex = 'h=0.01';
  const analysis = engine.sync(doc.items, doc.settings).analysis;
  assert.ok(Math.abs(analysis.valueOf('m_s') - analysis.valueOf('m')) < 0.05, 'the secant slope is within 0.05 of the tangent slope at h = 0.01');
  const a = analysis.valueOf('a'), w = analysis.valueOf('w');
  const f = x => x ** 3 / 10 - 0.5 * x + 1.4 * Math.sin(1.2 * x);  // the demo's curve
  const steps = 20000;
  let sum = 0;
  for (let i = 0; i < steps; i++) sum += f(a + (i + 0.5) * w / steps) * w / steps;
  assert.ok(Math.abs(analysis.valueOf('I') - sum) < 1e-6, `${analysis.valueOf('I')} vs ${sum}`);
  const slope = 0.3 * a * a - 0.5 + 1.68 * Math.cos(1.2 * a);
  assert.ok(Math.abs(analysis.valueOf('m') - slope) < 1e-6, 'm is f\'(a)');
});

test('regression: three fits with R² and draggable tables', () => {
  const {doc, analysis} = open(DEMOS.find(d => d.id === 'regression'));
  const fits = doc.items.filter(i => i.type === 'expr' && i.latex.includes('\\sim'));
  assert.equal(fits.length, 3);
  const r2 = fits.map(fit => Number(analysis.rows.get(fit.id).display.match(/R² = ([\d.]+)/)?.[1]));
  assert.ok(r2.every(r => r > 0.9 && r <= 1), `R² ${r2}`);
  assert.ok(r2[1] > r2[0], 'the parabola fits the levelling-off scores better than the line');
  const tables = doc.items.filter(i => i.type === 'table');
  assert.equal(tables.length, 2);
  for (const table of tables) {
    assert.ok(table.columns[1].values.length >= 12);
    assert.equal(table.columns[1].drag, 'both');
  }
  const draggable = analysis.plots.filter(s => s.type === 'points' && s.drag?.kind === 'table');
  assert.equal(draggable.length, 2);
});

test('regression: dragging a point refits (table edit goes through engine.sync)', () => {
  const {doc, engine, analysis} = open(DEMOS.find(d => d.id === 'regression'));
  const slopeBefore = analysis.valueOf('m');
  const table = doc.items.find(i => i.type === 'table');
  table.columns[1].values[11] = '10';
  const slopeAfter = engine.sync(doc.items, doc.settings).analysis.valueOf('m');
  assert.ok(slopeAfter < slopeBefore - 1);
});

test('polar: roses and cardioid are polar rows, the rose turns', () => {
  const {doc, analysis} = open(DEMOS.find(d => d.id === 'polar'));
  assert.ok(doc.items.filter(i => i.type === 'expr' && i.latex.startsWith('r=')).length >= 5);
  assert.ok(analysis.valueOf('k') >= 3);
  assert.ok(doc.items.some(i => i.type === 'expr' && i.slider.playing));
});

test('polar: the filled petals are exactly inside the rose curve', () => {
  const {doc, engine} = open(DEMOS.find(d => d.id === 'polar'));
  const k = doc.items.find(i => i.latex?.startsWith('k='));
  const THETAS = [0.2, 0.9, 2.1, 4.0, 5.5];
  const MIN_RADIUS = 0.05;  // too close to the centre the inside/outside probe is meaningless
  const SHRINK = 0.95, GROW = 1.05;  // probes just inside and just outside the curve
  for (const petals of [3, 4, 5, 6]) {
    k.latex = `k=${petals}`;
    const analysis = engine.sync(doc.items, doc.settings).analysis;
    const a = analysis.valueOf('a'), phi = analysis.valueOf('phi');
    const region = analysis.plots.find(s => s.type === 'implicit');  // the big rose's petals come first
    const inside = (theta, radius) => region.conds[0].F(radius * Math.cos(theta), radius * Math.sin(theta)) <= 0;
    for (const theta of THETAS) {
      const cosine = Math.cos(petals * (theta - phi));
      const radius = a * (petals % 2 === 1 ? cosine : Math.abs(cosine));  // an even rose has the negative lobes as petals too
      if (radius < MIN_RADIUS) continue;
      assert.ok(inside(theta, radius * SHRINK) && !inside(theta, radius * GROW), `k=${petals} theta=${theta}`);
    }
  }
});

test('lissajous: curves close for whole frequency ratios', () => {
  const {doc, analysis} = open(DEMOS.find(d => d.id === 'lissajous'));
  const first = analysis.plots.find(s => s.type === 'parametric');
  assert.ok(Math.abs(first.fx(0) - first.fx(2 * Math.PI)) < 1e-9 && Math.abs(first.fy(0) - first.fy(2 * Math.PI)) < 1e-9);
  assert.ok(doc.items.some(i => i.type === 'expr' && i.slider.playing));
});

test('inequalities: the linear programme polygon, corners and optimum', () => {
  const {doc, analysis} = open(DEMOS.find(d => d.id === 'inequalities'));
  const corners = analysis.plots.filter(s => s.type === 'points' && s.points.length === 1).map(s => s.points[0]).filter(([x, y]) => x >= 0 && y >= 0);
  assert.equal(corners.length, 5);
  for (const [x, y] of corners) {
    assert.ok(3 * x + y <= 18 + 1e-9 && x + 2 * y <= 11 + 1e-9 && -x + 2 * y <= 7 + 1e-9, `corner (${x}, ${y}) is feasible`);
  }
  assert.equal(analysis.valueOf('P_max'), Math.max(...corners.map(([x, y]) => 2 * x + 3 * y)));
  assert.equal(analysis.valueOf('P_max'), 19);
  assert.ok(doc.items.some(i => i.type === 'expr' && i.slider.playing && i.latex.startsWith('c=')));
});

test('functions: nine cells, a Taylor series that converges, lists that fan out', () => {
  const {doc, engine} = open(DEMOS.find(d => d.id === 'functions'));
  assert.equal(doc.items.filter(i => i.type === 'folder').length, 9);
  const m = doc.items.find(i => i.latex?.startsWith('m='));
  m.latex = 'm=9';
  const analysis = engine.sync(doc.items, doc.settings).analysis;
  assert.ok(Math.abs(valueOf(doc, engine, 'T\\left(1\\right)') - Math.sin(1)) < 1e-9);
  assert.ok(Math.abs(valueOf(doc, engine, 'T\\left(3\\right)') - Math.sin(3)) < 1e-3);
  assert.ok(analysis.plots.filter(s => s.type === 'explicit').length >= 15);
  assert.ok(analysis.plots.some(s => s.type === 'points' && s.points.length === 20), 'the [(n, sin n) for n = 1...20] list');
});
