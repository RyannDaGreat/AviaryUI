import assert from 'node:assert/strict';
import { DEMO_STORES } from '../src/lib/demos.js';
import { REVIEW_POOLS, REVIEWER_NAMES } from '../src/lib/reviewpools.js';

const KINDS = ['tent', 'backpack', 'bottle', 'lantern', 'stove', 'sleepingbag', 'headlamp', 'poles', 'compass', 'mug', 'bag', 'dripper', 'kettle', 'grinder', 'scale', 'box', 'tin', 'keys', 'desktop', 'drums', 'pedal', 'module', 'headphones', 'speaker', 'cables', 'mixer'];
const hex = /^#[0-9a-fA-F]{6}$/;
const isStr = (v) => typeof v === 'string' && v.length > 0;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

assert.equal(DEMO_STORES.length, 3);
const ids = new Set();
const usedKinds = new Set();
const prefixes = { cairnfell: 'fj-', ember: 'em-', waveform: 'wf-' };
const counts = { cairnfell: [12, 12], ember: [12, 12], waveform: [13, 13] };

for (const s of DEMO_STORES) {
  for (const k of ['id', 'name', 'tagline', 'blurb', 'heroTitle', 'heroSub', 'motif', 'currency', 'shipFrom']) assert.ok(isStr(s[k]), `${s.id}.${k}`);
  assert.ok(['peaks', 'steam', 'grid'].includes(s.motif));
  assert.ok(['sans', 'serif', 'mono'].includes(s.theme.font));
  for (const k of ['accent', 'accentInk', 'deep', 'soft']) assert.match(s.theme[k], hex, `${s.id} theme.${k}`);
  assert.equal(s.theme.bg.length, 2);
  s.theme.bg.forEach((c) => assert.match(c, hex));
  assert.ok(isNum(s.freeShipOver));
  assert.equal(s.promos.length, 3);
  assert.deepEqual(s.promos.map((p) => p.type).sort(), ['amount', 'freeship', 'percent']);
  for (const p of s.promos) {
    assert.equal(p.code, p.code.toUpperCase());
    assert.ok(isNum(p.value) && isNum(p.minSubtotal) && isStr(p.label));
  }
  const [lo, hi] = counts[s.id];
  assert.ok(s.products.length >= lo && s.products.length <= hi, `${s.id} count ${s.products.length}`);
  assert.ok(s.products.length >= 12 && s.products.length <= 13);
  const cats = {};
  let soldOut = 0;
  const brands = new Set();
  for (const p of s.products) {
    assert.ok(!ids.has(p.id), `dup id ${p.id}`);
    ids.add(p.id);
    assert.ok(p.id.startsWith(prefixes[s.id]), p.id);
    for (const k of ['name', 'brand', 'category', 'description', 'created']) assert.ok(isStr(p[k]), `${p.id}.${k}`);
    assert.match(p.created, /^20(25|26)-\d\d-\d\d$/);
    assert.ok(!Number.isNaN(Date.parse(p.created)));
    assert.ok(Array.isArray(p.tags) && p.tags.length >= 3 && p.tags.length <= 5, `${p.id} tags`);
    p.tags.forEach((t) => assert.equal(t, t.toLowerCase()));
    assert.ok(p.description.length > 120, `${p.id} desc`);
    assert.ok(Array.isArray(p.details) && p.details.length >= 4 && p.details.length <= 5, `${p.id} details`);
    const sk = Object.keys(p.specs);
    assert.ok(sk.length >= 4 && sk.length <= 6, `${p.id} specs ${sk.length}`);
    assert.ok(isNum(p.price) && p.price > 0);
    assert.ok(p.compareAt === null || (isNum(p.compareAt) && p.compareAt > p.price), `${p.id} compareAt`);
    assert.ok(isNum(p.featured) && p.featured >= 0 && p.featured <= 100);
    assert.ok(isNum(p.weightKg) && p.weightKg > 0);
    assert.ok(KINDS.includes(p.model.kind), `${p.id} kind`);
    if (p.model.accent) assert.match(p.model.accent, hex);
    usedKinds.add(p.model.kind);
    assert.ok(p.colours.length >= 1 && p.colours.length <= 4);
    p.colours.forEach((c) => { assert.ok(isStr(c.name)); assert.match(c.hex, hex); });
    assert.ok(Array.isArray(p.sizes));
    if (p.sizeMult) for (const k of Object.keys(p.sizeMult)) assert.ok(p.sizes.includes(k), `${p.id} sizeMult ${k}`);
    const cn = p.colours.map((c) => c.name);
    assert.ok(isNum(p.stock['*']));
    for (const [k, v] of Object.entries(p.stock)) {
      assert.ok(Number.isInteger(v) && v >= 0);
      if (k === '*') continue;
      const [c, sz] = k.split('|');
      assert.ok(cn.includes(c), `${p.id} stock colour ${k}`);
      if (p.sizes.length) assert.ok(p.sizes.includes(sz), `${p.id} stock size ${k}`);
      else assert.equal(sz, '', `${p.id} stock key ${k}`);
    }
    if (p.stock['*'] === 0) soldOut++;
    cats[p.category] = (cats[p.category] || 0) + 1;
    brands.add(p.brand);
  }
  assert.equal(soldOut, 1, `${s.id} soldOut`);
  const cs = Object.entries(cats);
  assert.ok(cs.length >= 4 && cs.length <= 6, `${s.id} categories ${cs.length}`);
  cs.forEach(([c, n]) => assert.ok(n >= 2, `${s.id} category ${c}`));
  assert.ok(brands.size >= 3 && brands.size <= 4, `${s.id} brands ${[...brands]}`);
  const sale = s.products.filter((p) => p.compareAt).length;
  assert.ok(sale >= 2, `${s.id} sale`);
  console.log(s.id, s.products.length, 'products', cs.map(([c, n]) => `${c}:${n}`).join(', '), '| brands:', [...brands].join(', '), '| sale:', sale);
}
for (const k of KINDS) assert.ok(usedKinds.has(k), `kind unused: ${k}`);

for (const id of ['cairnfell', 'ember', 'waveform']) {
  const r = REVIEW_POOLS[id];
  for (const k of ['positive', 'mixed', 'negative']) {
    assert.ok(r[k].length >= 14, `${id}.${k}`);
    assert.equal(new Set(r[k]).size, r[k].length, `${id}.${k} dups`);
  }
  for (const k of ['titlesPositive', 'titlesMixed', 'titlesNegative']) assert.ok(r[k].length >= 10, `${id}.${k}`);
}
assert.ok(REVIEWER_NAMES.length >= 60);
assert.equal(new Set(REVIEWER_NAMES).size, REVIEWER_NAMES.length);
console.log('OK', ids.size, 'products,', usedKinds.size, 'kinds,', REVIEWER_NAMES.length, 'names');
