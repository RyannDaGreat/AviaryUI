// Strokes & Gradients Lab — a feature showcase sheet.
import { doc, artboard, layer, rect, circle, ellipse, star, polygon, path, poly, line, text, group, lin, rad } from '../lib/build.js';
import { booleanOp } from '../lib/boolean.js';

export const meta = { title: 'Strokes & Gradients Lab', blurb: 'Every stroke, gradient, boolean and type feature on one sheet.' };

const INK = '#e8f3ff', DIM = '#7f9bb5', PANEL = '#12263a', LINE = '#2a4561';

function panel(x, y, w, h, title) {
  return [
    rect(x, y, w, h, { fill: PANEL, stroke: LINE, sw: 1.5, r: 18, name: title + ' panel', shadow: { dy: 8, b: 20, a: 0.3 } }),
    text(title.toUpperCase(), x + 24, y + 38, { font: 'Space Mono', weight: 700, size: 13, fill: '#5ad1ff', ls: 2.5, name: title + ' title' }),
  ];
}

export default function build() {
  const ab = artboard('Lab Sheet', 0, 0, 1500, 1000, '#0b1826');

  const bg = [
    rect(0, 0, 1500, 1000, { fill: lin(['#0d2238', '#08121e'], 90), name: 'Background' }),
    circle(1300, 120, 260, { fill: rad([['0', '#2f7fc2', 0.5], ['1', '#2f7fc2', 0]].map(([o, c, a]) => [+o, c, a]), 0.5, 0.5, 0.5), name: 'Glow', blur: 20 }),
    text('Strokes & Gradients Lab', 60, 90, { font: 'Bebas Neue', size: 74, fill: lin(['#ffffff', '#7fd4ff'], 0), ls: 2, name: 'Title' }),
    text('Everything on this sheet is live vector geometry — select it, node-edit it, restyle it.', 62, 125, { font: 'Inter', size: 16, fill: DIM, name: 'Subtitle' }),
  ];

  /* ---- caps & joins ---- */
  const caps = [...panel(40, 160, 440, 250, 'Caps & joins')];
  ['butt', 'round', 'square'].forEach((c, i) => {
    const y = 218 + i * 35;
    caps.push(line(90, y, 250, y, { stroke: '#ff9a3c', sw: 22, cap: c, name: c + ' cap' }));
    caps.push(line(90, y, 250, y, { stroke: '#0b1826', sw: 1.5, name: 'cap guide' }));
    caps.push(text(c, 290, y + 5, { font: 'Space Mono', size: 14, fill: INK, name: c + ' label' }));
  });
  ['miter', 'round', 'bevel'].forEach((j, i) => {
    const x = 70 + i * 135;
    caps.push(poly([[x, 378], [x + 40, 324], [x + 80, 378]], false, { stroke: '#5ad1ff', sw: 16, join: j, cap: 'butt', name: j + ' join' }));
    caps.push(text(j, x + 26, 402, { font: 'Space Mono', size: 12, fill: DIM, name: j + ' join label' }));
  });

  /* ---- dashes ---- */
  const dashes = [...panel(500, 160, 440, 250, 'Dashes')];
  const dp = [[[12, 8], 'butt', '12 8'], [[1, 12], 'round', 'dotted'], [[26, 8, 4, 8], 'butt', 'dash-dot'], [[6, 6], 'square', 'square 6 6'], [[40, 14], 'round', 'long round']];
  dp.forEach(([d, cap, label], i) => {
    const y = 218 + i * 38;
    dashes.push(line(540, y, 780, y, { stroke: i % 2 ? '#7be0b0' : '#ffd23f', sw: i === 1 ? 7 : 5, dash: d, cap, name: 'dash ' + label }));
    dashes.push(text(label, 800, y + 5, { font: 'Space Mono', size: 13, fill: INK, name: 'dash label' }));
  });

  /* ---- arrowheads ---- */
  const arrows = [...panel(960, 160, 500, 250, 'Arrowheads')];
  ['arrow', 'open', 'circle', 'square', 'diamond', 'bar'].forEach((k, i) => {
    const y = 214 + i * 30;
    arrows.push(line(1000, y, 1190, y, { stroke: '#ff7a9c', sw: 3, cap: 'butt', start: i % 2 ? k : 'none', end: k, name: k + ' arrow' }));
    arrows.push(text(k, 1230, y + 5, { font: 'Space Mono', size: 13, fill: INK, name: 'arrow label' }));
  });
  arrows.push(path('M1320 230 C 1380 230 1400 300 1340 340 S 1290 390 1390 380', { stroke: '#ffd23f', sw: 4, cap: 'round', end: 'arrow', dash: [10, 7], name: 'curved arrow' }));

  /* ---- gradients ---- */
  const grads = [...panel(40, 430, 560, 270, 'Gradients')];
  const gs = [
    ['linear', lin(['#ff9a3c', '#ff3d8b'], 45)],
    ['radial', rad(['#fff7c2', '#ffb347', '#d6336c'], 0.35, 0.35, 0.75)],
    ['multi-stop', lin([[0, '#2fd3c0'], [0.35, '#4aa3ff'], [0.7, '#b25bff'], [1, '#ff5bb5']], 0)],
    ['alpha fade', lin([[0, '#5ad1ff', 1], [1, '#5ad1ff', 0]], 90)],
  ];
  gs.forEach(([n, g], i) => {
    const x = 70 + i * 130;
    grads.push(rect(x, 480, 112, 150, { fill: g, r: 14, name: n + ' gradient', stroke: '#ffffff30', sw: 1 }));
    grads.push(text(n, x + 56, 660, { font: 'Space Mono', size: 11.5, fill: INK, align: 'center', name: n + ' label' }));
  });
  grads.push(ellipse(530, 560, 40, 60, { fill: lin(['#ffffff', '#ffffff'], 0), opacity: 0.0, name: 'spacer' }));

  /* ---- booleans ---- */
  const bools = [...panel(620, 430, 840, 270, 'Boolean operations')];
  const ops = [['unite', 'Union'], ['subtract', 'Subtract'], ['intersect', 'Intersect'], ['exclude', 'Exclude']];
  const boolShapes = [];
  ops.forEach(([op, label], i) => {
    const cx = 700 + i * 195, cy = 560;
    const a = circle(cx, cy, 46, { fill: '#4aa3ff' });
    const b = rect(cx - 6, cy - 20, 80, 80, { fill: '#ff9a3c', r: 14 });
    const res = booleanOp([a, b], op);
    if (res && !res.empty) { res.fill = lin(['#7fd4ff', '#3a7fe0'], 90); res.stroke = { paint: { t: 'solid', c: '#ffffff', a: 1 }, w: 2, cap: 'butt', join: 'round', miter: 4, dash: [], start: 'none', end: 'none', as: 1 }; res.name = label + ' result'; boolShapes.push(res); }
    boolShapes.push(circle(cx, cy, 46, { stroke: '#4aa3ff', sw: 1, dash: [3, 3], opacity: 0.55, name: label + ' source A' }));
    boolShapes.push(rect(cx - 6, cy - 20, 80, 80, { stroke: '#ff9a3c', sw: 1, dash: [3, 3], r: 14, opacity: 0.55, name: label + ' source B' }));
    bools.push(text(label, cx + 20, 660, { font: 'Inter', weight: 600, size: 15, fill: INK, align: 'center', name: label + ' label' }));
  });

  /* ---- type ---- */
  const type = [...panel(40, 720, 740, 240, 'Type & text on a path')];
  type.push(path('M80 930 C 200 830 360 830 480 905 S 700 940 740 850', { stroke: '#2a4561', sw: 1.5, dash: [4, 4], name: 'Wave guide' }));
  type.push(text('Text can follow any curve — drag the offset in the inspector', 0, 0, { font: 'Playfair Display', italic: true, size: 24, fill: lin(['#ffd23f', '#ff7a9c'], 0), onPath: 'M80 930 C 200 830 360 830 480 905 S 700 940 740 850', name: 'Wave text' }));
  type.push(text('Bebas Neue', 70, 815, { font: 'Bebas Neue', size: 44, fill: INK }));
  type.push(text('Pacifico', 250, 815, { font: 'Pacifico', size: 32, fill: '#ff9a3c' }));
  type.push(text('Space Mono', 440, 811, { font: 'Space Mono', size: 22, weight: 700, fill: '#7be0b0' }));
  type.push(text('Caveat', 640, 815, { font: 'Caveat', size: 38, weight: 700, fill: '#5ad1ff' }));

  /* ---- shapes ---- */
  const shapes = [...panel(800, 720, 660, 240, 'Shapes')];
  const sh = [
    rect(840, 790, 110, 110, { fill: lin(['#4aa3ff', '#2b5b8a'], 90), r: 30, name: 'Rounded rectangle' }),
    ellipse(1030, 845, 60, 45, { fill: lin(['#7be0b0', '#2fd3c0'], 45), name: 'Ellipse' }),
    polygon(1160, 845, 56, 6, { fill: lin(['#ffd23f', '#ff9a3c'], 90), stroke: '#fff', sw: 2.5, join: 'round', name: 'Hexagon' }),
    star(1290, 845, 62, 5, 0.46, { fill: lin(['#ff7a9c', '#b25bff'], 45), stroke: '#fff', sw: 2, join: 'round', rot: 12, name: 'Star' }),
    star(1400, 845, 46, 9, 0.7, { fill: '#ffffff', opacity: 0.9, name: 'Burst', shadow: { dy: 4, b: 10, a: 0.4 } }),
  ];
  shapes.push(text('rect · radius', 895, 930, { font: 'Space Mono', size: 11, fill: DIM, align: 'center' }));
  shapes.push(text('ellipse', 1030, 930, { font: 'Space Mono', size: 11, fill: DIM, align: 'center' }));
  shapes.push(text('polygon', 1160, 930, { font: 'Space Mono', size: 11, fill: DIM, align: 'center' }));
  shapes.push(text('star', 1290, 930, { font: 'Space Mono', size: 11, fill: DIM, align: 'center' }));
  shapes.push(text('burst', 1400, 930, { font: 'Space Mono', size: 11, fill: DIM, align: 'center' }));

  return doc('Strokes & Gradients Lab', [ab], [
    layer('Background', bg),
    layer('Strokes', [group(caps, { name: 'Caps & joins' }), group(dashes, { name: 'Dashes' }), group(arrows, { name: 'Arrowheads' })]),
    layer('Gradients', [group(grads.filter((n) => n.name !== 'spacer'), { name: 'Gradients' })]),
    layer('Booleans', [group(bools, { name: 'Booleans panel' }), group(boolShapes, { name: 'Boolean results' })]),
    layer('Type & shapes', [group(type, { name: 'Type' }), group([...shapes, ...sh], { name: 'Shapes' })]),
  ]);
}
