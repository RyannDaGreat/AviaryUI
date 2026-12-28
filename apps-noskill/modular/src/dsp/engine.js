import { MODULES, defaultParams } from '../lib/defs.js';
import { BS, softClip } from './base.js';
import { CORE } from './core.js';
import { FX } from './fx.js';
import { EXTRA } from './extra.js';

const REGISTRY = { ...CORE, ...FX, ...EXTRA };

// The whole patch is evaluated by one Engine instance. Modules are processed once per 128 sample block in
// topological order; a cable that closes a loop simply reads the previous block (one block of latency).
export class Engine {
  constructor(sr, post) {
    this.sr = sr;
    this.post = post || (() => {});
    this.mods = new Map();
    this.order = [];
    this.zero = new Float32Array(BS);
    this.mixL = new Float32Array(BS);
    this.mixR = new Float32Array(BS);
    this.master = 1;
    this.rec = false;
    this.recL = [];
    this.recR = [];
    this.recN = 0;
    this.stateEvery = Math.round(sr / 30);
    this.stateCount = 0;
    this.peakL = 0;
    this.peakR = 0;
    this.blocks = 0;
    this.cablesJson = '';
  }

  handle(msg) {
    switch (msg.t) {
      case 'sync': this.sync(msg.modules, msg.cables); break;
      case 'param': { const m = this.mods.get(msg.id); if (m) m.setParam(msg.k, msg.v); break; }
      case 'note': for (const m of this.mods.values()) if (m.type === 'keys' && (!msg.id || msg.id === m.id)) m.note(msg.on, msg.note, msg.vel); break;
      case 'ctl': for (const m of this.mods.values()) if (m.type === 'keys') m.ctl(msg.k, msg.v); break;
      case 'rec': this.setRec(!!msg.on); break;
      case 'panic': for (const m of this.mods.values()) m.panic(); break;
      case 'master': this.master = msg.v; break;
    }
  }

  setRec(on) {
    if (on === this.rec) return;
    this.rec = on;
    if (on) { this.recL = []; this.recR = []; this.recN = 0; }
    else this.flushRec(true);
  }

  flushRec(final) {
    if (!this.recN && !final) return;
    const L = new Float32Array(this.recN), R = new Float32Array(this.recN);
    let o = 0;
    for (let i = 0; i < this.recL.length; i++) { L.set(this.recL[i], o); R.set(this.recR[i], o); o += this.recL[i].length; }
    this.recL = []; this.recR = []; this.recN = 0;
    this.post({ t: 'rec', L, R, final: !!final }, [L.buffer, R.buffer]);
  }

  sync(modules, cables) {
    const want = new Map(modules.map((m) => [m.id, m]));
    for (const [id, m] of this.mods) {
      const w = want.get(id);
      if (!w || w.type !== m.type) this.mods.delete(id);
    }
    for (const w of modules) {
      const def = MODULES[w.type];
      if (!def || def.noDsp) continue;
      let m = this.mods.get(w.id);
      if (!m) {
        const Cls = REGISTRY[w.type];
        if (!Cls) { this.post({ t: 'error', msg: 'No DSP for module type ' + w.type }); continue; }
        const params = { ...defaultParams(w.type), ...(w.params || {}) };
        m = new Cls(this, w.id, def, params);
        m.type = w.type;
        m.outs = def.outputs.map(() => new Float32Array(BS));
        m.ins = def.inputs.map(() => this.zero);
        m.scratch = def.inputs.map(() => null);
        m.srcs = def.inputs.map(() => []);
        m.peak = new Float32Array(def.outputs.length);
        this.mods.set(w.id, m);
      } else if (w.params) {
        for (const k in w.params) {
          const v = w.params[k];
          if (m.p[k] !== v && JSON.stringify(m.p[k]) !== JSON.stringify(v)) m.setParam(k, v);
        }
      }
    }
    this.compile(cables);
  }

  compile(cables) {
    const adj = new Map();
    for (const m of this.mods.values()) { m.srcs = m.def.inputs.map(() => []); adj.set(m.id, []); }
    for (const c of cables) {
      const a = this.mods.get(c.from[0]), b = this.mods.get(c.to[0]);
      if (!a || !b) continue;
      const oi = a.def.outputs.findIndex((p) => p.id === c.from[1]);
      const ii = b.def.inputs.findIndex((p) => p.id === c.to[1]);
      if (oi < 0 || ii < 0) continue;
      b.srcs[ii].push(a.outs[oi]);
      adj.get(a.id).push(b.id);
    }
    for (const m of this.mods.values()) {
      m.ins = m.srcs.map((s, i) => {
        m.conn[i] = s.length > 0;
        if (s.length === 0) return this.zero;
        if (s.length === 1) return s[0];
        if (!m.scratch[i]) m.scratch[i] = new Float32Array(BS);
        return m.scratch[i];
      });
    }
    // DFS reverse post-order = topological order (back edges tolerated)
    const seen = new Set(), post = [];
    const visit = (id) => {
      seen.add(id);
      for (const n of adj.get(id)) if (!seen.has(n)) visit(n);
      post.push(id);
    };
    for (const id of this.mods.keys()) if (!seen.has(id)) visit(id);
    this.order = post.reverse().map((id) => this.mods.get(id));
  }

  renderBlock(L, R, off) {
    const mixL = this.mixL, mixR = this.mixR;
    mixL.fill(0); mixR.fill(0);
    for (const m of this.order) {
      for (let i = 0; i < m.srcs.length; i++) {
        const s = m.srcs[i];
        if (s.length > 1) {
          const d = m.scratch[i];
          d.set(s[0]);
          for (let k = 1; k < s.length; k++) { const b = s[k]; for (let j = 0; j < BS; j++) d[j] += b[j]; }
        }
      }
      m.process(m.ins, m.outs, BS);
      for (let o = 0; o < m.outs.length; o++) {
        const b = m.outs[o];
        let pk = 0, bad = false;
        for (let j = 0; j < BS; j++) {
          const v = b[j];
          const a = v < 0 ? -v : v;
          if (a > pk) pk = a;
          else if (a !== a) bad = true;
        }
        if (bad || pk > 1e6) { b.fill(0); m.panic(); pk = 0; }
        if (pk > m.peak[o]) m.peak[o] = pk;
      }
    }
    const g = this.master;
    let pl = this.peakL, pr = this.peakR;
    for (let j = 0; j < BS; j++) {
      const l = softClip(mixL[j] * g), r = softClip(mixR[j] * g);
      L[off + j] = l; R[off + j] = r;
      const al = l < 0 ? -l : l, ar = r < 0 ? -r : r;
      if (al > pl) pl = al;
      if (ar > pr) pr = ar;
    }
    this.peakL = pl; this.peakR = pr;
    if (this.rec) {
      this.recL.push(L.slice(off, off + BS)); this.recR.push(R.slice(off, off + BS));
      this.recN += BS;
      if (this.recN >= 16384) this.flushRec(false);
    }
    this.blocks++;
    this.stateCount += BS;
    if (this.stateCount >= this.stateEvery) { this.stateCount = 0; this.publish(); }
  }

  render(L, R, n) {
    for (let off = 0; off < n; off += BS) this.renderBlock(L, R, off);
  }

  publish() {
    const levels = {}, st = {};
    for (const m of this.mods.values()) {
      levels[m.id] = Array.from(m.peak);
      m.peak.fill(0);
      const s = m.getState();
      if (s) st[m.id] = s;
    }
    this.post({ t: 'state', levels, st, out: [this.peakL, this.peakR] });
    this.peakL = 0; this.peakR = 0;
  }
}
