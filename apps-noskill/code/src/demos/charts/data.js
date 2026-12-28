// Dataset generator for Chart Studio.
// Everything is deterministic: the same (dataset, seed, noise) always yields the same numbers.

// mulberry32: a tiny, fast seeded PRNG returning floats in [0, 1)
function makePrng(seed) {
  var a = (seed >>> 0) || 1;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Each dataset describes labels, number format, and one base() curve per series.
// base(i, n) returns the noise-free value at point i of n; noise is applied by generateDataset().
var DATASET_DEFS = {
  sales: {
    title: 'Monthly sales',
    subtitle: 'Revenue per product line across one year (thousands of dollars).',
    unit: { prefix: '$', suffix: 'k', decimals: 0 },
    labels: MONTHS,
    series: [
      { name: 'Hardware', color: '#2f80ed', base: function (i) { return 80 + 22 * Math.sin((i - 8) / 12 * 2 * Math.PI) + i * 2; } },
      { name: 'Software', color: '#14b8a6', base: function (i) { return 55 + i * 6.5; } },
      { name: 'Services', color: '#f59e0b', base: function (i) { return 42 + 14 * Math.sin(i / 12 * 4 * Math.PI) + i * 1.5; } }
    ]
  },
  penguins: {
    title: 'Penguin colony counts',
    subtitle: 'Breeding pairs counted at three survey sites, 2012 to 2023.',
    unit: { prefix: '', suffix: '', decimals: 0 },
    labels: ['2012', '2013', '2014', '2015', '2016', '2017', '2018', '2019', '2020', '2021', '2022', '2023'],
    series: [
      { name: 'Emperor', color: '#38bdf8', base: function (i) { return 5200 - i * 90 + 300 * Math.sin(i / 2); } },
      { name: 'Adelie', color: '#6366f1', base: function (i) { return 3100 + i * 210; } },
      { name: 'Chinstrap', color: '#ec4899', base: function (i) { return 2400 + 700 * Math.sin(i / 3.2) - i * 40; } },
      { name: 'Gentoo', color: '#22c55e', base: function (i) { return 1500 + i * 120 + 120 * Math.cos(i); } }
    ]
  },
  temperature: {
    title: 'Average temperature',
    subtitle: 'Mean monthly temperature in degrees Celsius for three cities.',
    unit: { prefix: '', suffix: '\u00B0C', decimals: 1 },
    labels: MONTHS,
    series: [
      { name: 'Reykjavik', color: '#60a5fa', base: function (i) { return 4.5 - 8 * Math.cos(i / 12 * 2 * Math.PI) - 0.5; } },
      { name: 'Oslo', color: '#a78bfa', base: function (i) { return 7.5 - 14 * Math.cos(i / 12 * 2 * Math.PI); } },
      { name: 'Cape Town', color: '#fb923c', base: function (i) { return 17.5 + 5 * Math.cos(i / 12 * 2 * Math.PI); } }
    ]
  }
};

// generateDataset(key, seed, noise) -> { key, title, subtitle, unit, labels, series: [{name, color, values}] }
// noise is 0..1: the amount of random wobble relative to each series' own scale.
function generateDataset(key, seed, noise) {
  var def = DATASET_DEFS[key];
  var n = def.labels.length;
  var series = def.series.map(function (s, si) {
    var rand = makePrng(seed * 7919 + si * 104729 + 17); // independent stream per series
    var raw = [];
    var lo = Infinity, hi = -Infinity, i;
    for (i = 0; i < n; i++) {
      var b = s.base(i, n);
      raw.push(b);
      lo = Math.min(lo, b); hi = Math.max(hi, b);
    }
    var scale = Math.max(hi - lo, Math.abs(hi) * 0.25, 1);
    var dec = Math.pow(10, def.unit.decimals);
    var values = raw.map(function (b) {
      var wobble = (rand() + rand() + rand() - 1.5) / 1.5; // roughly -1..1, bell-shaped
      var v = b + wobble * noise * scale * 0.6;
      return Math.round(v * dec) / dec;
    });
    return { name: s.name, color: s.color, values: values };
  });
  return { key: key, title: def.title, subtitle: def.subtitle, unit: def.unit, labels: def.labels.slice(), series: series };
}
