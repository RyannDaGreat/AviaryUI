// Best-first search over input macros using the real engine: proves each demo level is completable.
// usage: node tests/solver.mjs [levelIndex...]
import { DEMOS } from '../src/lib/demos.js';
import { Game } from '../src/lib/engine.js';
import { TS } from '../src/lib/defs.js';

const STEP = 8;
const mk = (o) => ({ left: false, right: false, up: false, down: false, jump: false, run: false, ...o });
// each action = array of per-frame inputs for STEP frames
const hold = (o, jumpFrames) => Array.from({ length: STEP }, (_, i) => mk({ ...o, jump: i < jumpFrames }));
const ACTIONS = [
  ['R', hold({ right: true, run: true }, 0)], ['Rj', hold({ right: true, run: true }, STEP)], ['Rjs', hold({ right: true, run: true }, 3)],
  ['W', hold({ right: true }, 0)], ['Wj', hold({ right: true }, STEP)],
  ['L', hold({ left: true, run: true }, 0)], ['Lj', hold({ left: true, run: true }, STEP)], ['Wl', hold({ left: true }, 0)],
  ['I', hold({}, 0)], ['Ij', hold({}, STEP)], ['U', hold({ up: true }, 0)], ['Ur', hold({ up: true, right: true }, 0)], ['Ul', hold({ up: true, left: true }, 0)], ['D', hold({ down: true }, 0)],
  ['Rfire', hold({ right: true, run: true }, 0)],
];

function snap(g) {
  const { level, opts, input, ...rest } = g;
  rest.parts = []; rest.popups = []; rest.events = [];
  const c = structuredClone(rest);
  const n = Object.create(Game.prototype); Object.assign(n, c); n.level = level; n.opts = opts; n.input = null;
  return n;
}
function keyOf(g) {
  const p = g.p;
  return [Math.round(p.x / 6), Math.round(p.y / 6), Math.round(p.vx / 50), Math.round(p.vy / 120), p.onGround ? 1 : 0, p.keys.length, p.wings ? 1 : 0, p.hp, p.climbing ? 1 : 0, g.collected.size, p.platform ? 1 : 0, Math.round((g.platforms[0] ? g.platforms[0].t : 0) % 6)].join(',');
}

class Heap {
  constructor() { this.a = []; }
  push(n) { const a = this.a; a.push(n); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].pri <= a[i].pri) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a; const top = a[0]; const last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < a.length && a[l].pri < a[m].pri) m = l; if (r < a.length && a[r].pri < a[m].pri) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
  get size() { return this.a.length; }
}

function solve(lv, maxMs) {
  const root = new Game(lv, process.env.START ? { startAt: { x: Number(process.env.START.split(',')[0]), y: Number(process.env.START.split(',')[1]) } } : {}); root.setView(400, 224);
  const heap = new Heap(); const seen = new Set();
  const goal = lv.ents.find((e) => e.type === 'goal');
  const gx = goal.x * TS;
  const pri = (g, depth) => -(g.p.x) + Math.abs(g.p.y - goal.y * TS) * 0.15 + depth * 0.5 - g.collected.size * Number(process.env.CW || 6) - g.p.keys.length * 300;
  heap.push({ g: root, pri: 0, depth: 0, parent: null, act: '' });
  seen.add(keyOf(root));
  const t0 = Date.now(); let nodes = 0;
  while (heap.size && Date.now() - t0 < maxMs) {
    const n = heap.pop(); nodes++;
    for (const [name, frames] of ACTIONS) {
      const g = snap(n.g);
      let dead = false;
      const hp0 = g.p.hp;
      for (const f of frames) {
        if (name === 'Rfire') { /* fire is a run press; skip */ }
        g.update(f);
        if (g.state === 'dying' || g.p.dead) { dead = true; break; }
        if (g.state === 'won') break;
      }
      if (dead) continue;
      if (g.state === 'won' || g.winT !== undefined && g.state === 'won') {
        const path = []; let c = { parent: n, act: name }; while (c && c.act !== '') { path.push(c.act); c = c.parent; }
        return { solved: true, nodes, ms: Date.now() - t0, steps: path.length, secs: (path.length * STEP / 60).toFixed(0) };
      }
      if (g.p.hp < hp0 && g.p.hp < 2) continue; // avoid being at 1hp states
      const k = keyOf(g);
      if (seen.has(k)) continue;
      seen.add(k);
      heap.push({ g, pri: pri(g, n.depth + 1), depth: n.depth + 1, parent: n, act: name });
    }
  }
  let best = 0, bn = null; for (const n of heap.a) if (n.g.p.x > best) { best = n.g.p.x; bn = n; }
  return { solved: false, nodes, ms: Date.now() - t0, frontier: heap.size, bestX: (best / TS).toFixed(1), keys: bn && bn.g.p.keys, hp: bn && bn.g.p.hp, y: bn && (bn.g.p.y / TS).toFixed(1), door: bn && bn.g.ents.filter((e) => e.type === 'door').map((e) => [e.x, e.open, e.opening]) };
}

const which = process.argv.length > 2 ? process.argv.slice(2).map(Number) : DEMOS.map((_, i) => i);
for (const i of which) {
  const lv = DEMOS[i].build();
  const r = solve(lv, Number(process.env.MS || 150000));
  console.log(`${i + 1}. ${DEMOS[i].title}:`, JSON.stringify(r));
}
