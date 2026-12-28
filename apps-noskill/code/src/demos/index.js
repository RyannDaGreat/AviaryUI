// Built-in demo projects. Source files live in ./<id>/ and are bundled as raw text.
const raw = import.meta.glob('./*/*', { query: '?raw', import: 'default', eager: true });

function filesFor(id, order) {
  return order.map((name) => {
    const content = raw[`./${id}/${name}`];
    if (typeof content !== 'string') throw new Error(`Demo ${id} is missing ${name}`);
    return { name, content };
  });
}

const defs = [
  {
    id: 'aurora',
    title: 'Aurora Flow',
    blurb: 'Thousands of glowing particles drift through a noise field. Canvas 2D, sliders and mouse interaction.',
    tags: ['canvas', 'animation'],
    colors: ['#0b3d5c', '#27d6a4'],
    icon: 'M3 17c3-8 6-8 9 0s6 8 9 0M3 11c3-8 6-8 9 0s6 8 9 0',
    order: ['index.html', 'style.css', 'script.js'],
  },
  {
    id: 'fishdash',
    title: 'Fish Dash',
    blurb: 'An arcade game: slide a penguin across the ice, catch fish and dodge icicles. Keyboard and touch controls.',
    tags: ['game', 'canvas', 'keyboard'],
    colors: ['#1d5f99', '#ffb347'],
    icon: 'M3 12c4-6 10-6 14 0-4 6-10 6-14 0zm14 0l5-4v8z',
    order: ['index.html', 'style.css', 'script.js'],
  },
  {
    id: 'taskboard',
    title: 'Task Board',
    blurb: 'A kanban board with drag and drop, filters, inline editing and progress tracking. Multi-file app.',
    tags: ['app', 'drag & drop', 'dom'],
    colors: ['#2b4c7e', '#8fd3ff'],
    icon: 'M4 4h5v16H4zm7 0h5v10h-5zm7 0h3v6h-3z',
    order: ['index.html', 'style.css', 'data.js', 'script.js'],
  },
  {
    id: 'charts',
    title: 'Chart Studio',
    blurb: 'Hand-written SVG bar, line and donut charts with tooltips, legends and a sortable data table.',
    tags: ['svg', 'data', 'dashboard'],
    colors: ['#3a2c7e', '#7fd0ff'],
    icon: 'M4 20V10m6 10V4m6 16v-7m5 7H3',
    order: ['index.html', 'style.css', 'data.js', 'script.js'],
  },
  {
    id: 'synth',
    title: 'Synth Keys',
    blurb: 'A WebAudio keyboard with ADSR envelope, oscilloscope and a 16-step drum sequencer.',
    tags: ['audio', 'webaudio', 'canvas'],
    colors: ['#4a1f6e', '#ff7ac6'],
    icon: 'M3 6h18v12H3zm5 0v8m4-8v8m4-8v8',
    order: ['index.html', 'style.css', 'script.js'],
  },
];

export const demos = defs.map((d) => ({
  ...d,
  files: () => filesFor(d.id, d.order),
}));

export function demoProject(id) {
  const d = demos.find((x) => x.id === id);
  if (!d) return null;
  return { name: d.title, files: d.files(), active: 'index.html' };
}
