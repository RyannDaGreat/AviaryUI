// Deterministic SAMPLE reviews. All reviewers and text are fictional, generated from the product id.
import { REVIEW_POOLS, REVIEWER_NAMES } from './reviewpools.js';
import { hashStr, rng } from './util.js';

const cache = new Map();
const REF = Date.UTC(2026, 10, 20); // fixed reference date so the samples never change

export function generatedReviews(product, storeId) {
  if (cache.has(product.id)) return cache.get(product.id);
  const r = rng(hashStr('rv:' + product.id));
  const pools = REVIEW_POOLS[storeId] || REVIEW_POOLS[Object.keys(REVIEW_POOLS)[0]];
  const count = 8 + Math.floor(r() * 31);
  const posChance = 0.6 + r() * 0.32;
  const used = new Set();
  const pick = (arr) => {
    for (let i = 0; i < 12; i++) {
      const v = arr[Math.floor(r() * arr.length)];
      if (!used.has(v)) {
        used.add(v);
        return v;
      }
    }
    return arr[Math.floor(r() * arr.length)];
  };
  const fill = (s) => s.replaceAll('{name}', product.name).replaceAll('{cat}', String(product.category || 'item').toLowerCase());
  const out = [];
  for (let i = 0; i < count; i++) {
    const roll = r();
    let kind, rating;
    if (roll < posChance) {
      kind = 'positive';
      rating = r() < 0.62 ? 5 : 4;
    } else if (roll < posChance + (1 - posChance) * 0.65) {
      kind = 'mixed';
      rating = r() < 0.6 ? 3 : 4;
    } else {
      kind = 'negative';
      rating = r() < 0.55 ? 2 : 1;
    }
    const cap = kind[0].toUpperCase() + kind.slice(1);
    const body = pick(pools[kind] || pools.positive);
    const title = pick(pools['titles' + cap] || pools.titlesPositive);
    out.push({
      id: product.id + '-r' + i,
      name: REVIEWER_NAMES[Math.floor(r() * REVIEWER_NAMES.length)],
      rating,
      title,
      body: fill(body),
      date: new Date(REF - Math.floor(r() * 540) * 86400000).toISOString().slice(0, 10),
      helpful: Math.floor(r() * r() * 40),
      sample: true,
    });
  }
  out.sort((a, b) => (a.date < b.date ? 1 : -1));
  cache.set(product.id, out);
  return out;
}

export function reviewStats(list) {
  const hist = [0, 0, 0, 0, 0, 0];
  let sum = 0;
  for (const x of list) {
    hist[x.rating]++;
    sum += x.rating;
  }
  const count = list.length;
  return { count, avg: count ? sum / count : 0, hist };
}
