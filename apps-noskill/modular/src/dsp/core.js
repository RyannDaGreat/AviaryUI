import { Base, BS, C4, TWO_PI, clamp, fastTanh, Rng } from './base.js';
import { SCALES, euclidPattern, volGain } from '../lib/defs.js';

const rising = (prev, v) => prev <= 0.5 && v > 0.5;

// ------------------------------------------------------------------ keyboard / MIDI
class Keys extends Base {
  init() {
    this.held = [];
    this.cur = 60; this.gate = 0; this.vel = 0.8;
    this.modv = 0; this.bendv = 0;
    this.pitch = 0; this.retrig = 0;
  }
  note(on, note, vel = 0.8) {
    if (on) {
      this.held = this.held.filter((h) => h !== note);
      this.held.push(note);
      if (this.gate) this.retrig = 64;
      this.cur = note; this.vel = vel; this.gate = 1;
    } else {
      if (this.p.hold) return;
      this.held = this.held.filter((h) => h !== note);
      if (this.held.length) this.cur = this.held[this.held.length - 1];
      else this.gate = 0;
    }
  }
  ctl(k, v) { if (k === 'mod') this.modv = v; else if (k === 'bend') this.bendv = v; }
  onParam(k, v) { if (k === 'hold' && !v && this.held.length === 0) this.gate = 0; }
  process(ins, outs) {
    const [po, go, vo, mo, bo] = outs;
    const target = (this.cur - 60) / 12 + this.p.oct;
    const gl = this.p.glide;
    const coef = gl < 0.001 ? 1 : 1 - Math.exp(-1 / (gl * this.sr));
    let pv = this.pitch;
    const bend = (this.bendv * this.p.bend) / 12;
    for (let i = 0; i < BS; i++) {
      pv += (target - pv) * coef;
      po[i] = pv + bend;
      go[i] = this.retrig > 0 ? 0 : this.gate;
      if (this.retrig > 0) this.retrig--;
      vo[i] = this.vel;
      mo[i] = this.modv;
      bo[i] = this.bendv;
    }
    this.pitch = pv;
  }
  getState() { return { gate: this.gate, note: this.cur }; }
}

// --------------------------------------------------------------------------- VCO
function polyblep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}

class VCO extends Base {
  init() { this.ph = 0; this.sub = 1; this.lastSync = 0; this.hzSmooth = null; }
  process(ins, outs) {
    const [pin, fmin, syn, pwmin] = ins;
    const [out, sub] = outs;
    const p = this.p;
    const base = p.oct + p.semi / 12 + p.fine / 1200;
    const wave = p.wave | 0;
    const idx = p.fm * p.fm * 3;
    const pwBase = p.pw, pwmAmt = p.pwm * 0.45;
    const pConn = this.conn[0], fmConn = this.conn[1] && p.fm > 0, syConn = this.conn[2], pwConn = this.conn[3] && p.pwm > 0;
    const inv = 1 / this.sr;
    let ph = this.ph, sb = this.sub, ls = this.lastSync;
    let dt = C4 * Math.pow(2, base + (pConn ? pin[0] : 0)) * inv;
    for (let i = 0; i < BS; i++) {
      if (pConn) { if ((i & 3) === 0) dt = C4 * Math.pow(2, base + pin[i]) * inv; }
      if (dt > 0.45) dt = 0.45;
      if (syConn) {
        const s = syn[i];
        if (ls <= 0.5 && s > 0.5) { ph = 0; sb = 1; }
        ls = s;
      }
      let pp = ph;
      if (fmConn) { pp = ph + fmin[i] * idx; pp -= Math.floor(pp); }
      let y;
      if (wave === 0) y = Math.sin(TWO_PI * pp);
      else if (wave === 1) y = 4 * Math.abs(pp - 0.5) - 1;
      else if (wave === 2) y = 2 * pp - 1 - polyblep(pp, dt);
      else {
        let pw = pwBase;
        if (pwConn) pw = clamp(pw + pwmin[i] * pwmAmt, 0.05, 0.95);
        y = pp < pw ? 1 : -1;
        y += polyblep(pp, dt);
        let q = pp + 1 - pw; if (q >= 1) q -= 1;
        y -= polyblep(q, dt);
      }
      out[i] = y * 0.9;
      sub[i] = sb * 0.8;
      ph += dt;
      if (ph >= 1) { ph -= 1; sb = -sb; }
    }
    this.ph = ph; this.sub = sb; this.lastSync = ls;
  }
}

// ------------------------------------------------------------------------- noise
class Noise extends Base {
  init() {
    this.r = new Rng(0x1234567);
    this.b = [0, 0, 0, 0, 0, 0, 0]; this.brown = 0;
  }
  process(ins, outs) {
    const [w, pk, br] = outs;
    const b = this.b, r = this.r;
    for (let i = 0; i < BS; i++) {
      const x = r.bi();
      w[i] = x * 0.8;
      b[0] = 0.99886 * b[0] + x * 0.0555179;
      b[1] = 0.99332 * b[1] + x * 0.0750759;
      b[2] = 0.969 * b[2] + x * 0.153852;
      b[3] = 0.8665 * b[3] + x * 0.3104856;
      b[4] = 0.55 * b[4] + x * 0.5329522;
      b[5] = -0.7616 * b[5] - x * 0.016898;
      const pink = b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + x * 0.5362;
      b[6] = x * 0.115926;
      pk[i] = pink * 0.2;
      this.brown = (this.brown + 0.02 * x) / 1.02;
      br[i] = this.brown * 3.2;
    }
  }
}

// --------------------------------------------------------------------------- LFO
class LFO extends Base {
  init() { this.ph = 0; this.rnd = new Rng(0xabcdef); this.a = this.rnd.bi(); this.b = this.rnd.bi(); this.lastRst = 0; this.sh = this.a; this.val = 0; }
  shape(w, p) {
    switch (w) {
      case 0: return Math.sin(TWO_PI * p);
      case 1: return 4 * Math.abs(p - 0.5) - 1;
      case 2: return 2 * p - 1;
      case 3: return 1 - 2 * p;
      case 4: return p < 0.5 ? 1 : -1;
      case 5: return this.sh;
      default: { const t = p * p * (3 - 2 * p); return this.a + (this.b - this.a) * t; }
    }
  }
  process(ins, outs) {
    const [rin, rst] = ins;
    const [out, quad] = outs;
    const p = this.p, w = p.wave | 0;
    const depth = p.depth, off = p.offset, uni = p.uni;
    const rc = this.conn[0], rsc = this.conn[1];
    let ph = this.ph;
    const inv = 1 / this.sr;
    let hz = p.rate;
    for (let i = 0; i < BS; i++) {
      if (rsc) { const s = rst[i]; if (rising(this.lastRst, s)) ph = 0; this.lastRst = s; }
      if (rc) hz = p.rate * Math.pow(2, rin[i]);
      let y = this.shape(w, ph);
      let q;
      if (w >= 5) q = y; else { let q2 = ph + 0.25; if (q2 >= 1) q2 -= 1; q = this.shape(w, q2); }
      if (uni) { y = y * 0.5 + 0.5; q = q * 0.5 + 0.5; }
      out[i] = y * depth + off;
      quad[i] = q * depth + off;
      ph += hz * inv;
      if (ph >= 1) {
        ph -= 1;
        if (w === 5) this.sh = this.rnd.bi();
        else if (w === 6) { this.a = this.b; this.b = this.rnd.bi(); }
      }
    }
    this.ph = ph;
    this.val = out[BS - 1];
  }
  getState() { return { ph: this.ph, v: this.val }; }
}

// --------------------------------------------------------------------------- ADSR
class ADSR extends Base {
  init() { this.v = 0; this.stage = 0; this.last = 0; }
  process(ins, outs) {
    const g = ins[0], [out, invo] = outs;
    const p = this.p, sr = this.sr;
    const ca = Math.pow(0.3 / 1.3, 1 / (Math.max(0.0005, p.a) * sr));
    const sus = p.s;
    const cd = Math.exp(-5.5 / (Math.max(0.002, p.d) * sr));
    const cr = Math.exp(-6.9 / (Math.max(0.002, p.r) * sr));
    const amt = p.amt;
    let v = this.v, st = this.stage, last = this.last;
    for (let i = 0; i < BS; i++) {
      const gv = g[i];
      if (last <= 0.5 && gv > 0.5) st = 1;
      else if (last > 0.5 && gv <= 0.5 && st !== 0) st = 3;
      last = gv;
      if (st === 1) {
        v = 1.3 - (1.3 - v) * ca;
        if (v >= 1) { v = 1; st = 2; }
      } else if (st === 2) {
        v = sus + (v - sus) * cd;
      } else if (st === 3) {
        v *= cr;
        if (v < 1e-4) { v = 0; st = 0; }
      }
      out[i] = v * amt;
      invo[i] = (1 - v) * amt;
    }
    this.v = v; this.stage = st; this.last = last;
  }
  getState() { return { v: this.v, st: this.stage }; }
}

// ------------------------------------------------------------------ random source
class Random extends Base {
  init() {
    this.r = new Rng(0x5eed1234 ^ (Math.random() * 0xffffffff));
    this.ph = 0; this.last = 0; this.since = 0; this.period = this.sr * 0.25;
    this.step = 0; this.smooth = 0; this.target = 0;
    this.reg = (this.r.next() * 65535) | 0; this.turing = 0;
    this.gateCnt = 0; this.gateVal = 0;
    this.trigger(true);
  }
  trigger(first) {
    const p = this.p, r = this.r;
    this.target = p.offset + r.bi() * p.range;
    this.step = this.target;
    const len = p.len | 0, mask = (1 << len) - 1;
    const bit = (this.reg >> (len - 1)) & 1;
    const flip = r.next() < (1 - p.lock) * 0.5 ? 1 : 0;
    this.reg = (((this.reg << 1) & mask) | (bit ^ flip)) & mask;
    this.turing = p.offset + ((this.reg / mask) * 2 - 1) * p.range;
    if (!first && r.next() < p.prob) this.gateCnt = Math.max(Math.round(this.sr * 0.002), Math.round(this.period * 0.5));
  }
  process(ins, outs) {
    const clk = ins[0], [so, smo, go, to] = outs;
    const p = this.p, ext = this.conn[0];
    const inc = p.rate / this.sr;
    let ph = this.ph, last = this.last;
    const tau = Math.max(0.001, p.slew * this.period * 0.5 / this.sr);
    const sc = 1 - Math.exp(-1 / (tau * this.sr));
    for (let i = 0; i < BS; i++) {
      let trig = false;
      if (ext) { const c = clk[i]; if (rising(last, c)) trig = true; last = c; }
      else { ph += inc; if (ph >= 1) { ph -= 1; trig = true; } }
      this.since++;
      if (trig) {
        if (ext) this.period = this.period * 0.5 + this.since * 0.5; else this.period = this.sr / p.rate;
        this.since = 0;
        this.trigger(false);
      }
      this.smooth += (this.step - this.smooth) * sc;
      so[i] = this.step; smo[i] = this.smooth; to[i] = this.turing;
      go[i] = this.gateCnt > 0 ? 1 : 0;
      if (this.gateCnt > 0) this.gateCnt--;
    }
    this.ph = ph; this.last = last;
  }
  getState() { return { v: this.step }; }
}

// --------------------------------------------------------------------------- VCF
class VCF extends Base {
  init() { this.s = [0, 0, 0, 0]; this.fc = this.p.cutoff; this.g = 0.1; this.resS = this.p.res; this.drS = this.p.drive; }
  panic() { this.s = [0, 0, 0, 0]; }
  process(ins, outs) {
    const [inp, cut, kbd, resin] = ins;
    const out = outs[0];
    const p = this.p, sr = this.sr;
    const mode = p.mode | 0;
    const cutC = this.conn[1], kbdC = this.conn[2], resC = this.conn[3];
    // smooth knob values per block
    this.fc += (p.cutoff - this.fc) * 0.35;
    this.resS += (p.res - this.resS) * 0.35;
    this.drS += (p.drive - this.drS) * 0.35;
    const cvAmt = p.cv * 5, track = p.track;
    const pg = 1 + this.drS * 5, post = 1 / (1 + this.drS * 1.2);
    const s = this.s;
    let g = this.g;
    const maxF = Math.min(sr * 0.45, 20000);
    for (let i = 0; i < BS; i++) {
      if ((i & 3) === 0) {
        let oct = 0;
        if (cutC) oct += cut[i] * cvAmt;
        if (kbdC) oct += kbd[i] * track;
        let fc = this.fc * (oct !== 0 ? Math.pow(2, oct) : 1);
        fc = fc < 15 ? 15 : fc > maxF ? maxF : fc;
        g = Math.tan((Math.PI * fc) / sr);
        this.g = g;
      }
      let res = this.resS;
      if (resC) res = clamp(res + resin[i] * 0.5, 0, 1);
      const k = 2 * (1 - res * 0.99) + 0.01;
      const x = fastTanh(inp[i] * pg) * (1 + this.drS * 0.8);
      const a1 = 1 / (1 + g * (g + k));
      // stage 1
      let hp = (x - (g + k) * s[0] - s[1]) * a1;
      let bp = g * hp + s[0];
      let lp = g * bp + s[1];
      s[0] = fastTanh((g * hp + bp) * 0.33) * 3;
      s[1] = g * bp + lp;
      let y;
      if (mode === 0) y = lp;
      else if (mode === 1) {
        // stage 2 (fixed gentle Q)
        const k2 = 1.1, a2 = 1 / (1 + g * (g + k2));
        const hp2 = (lp - (g + k2) * s[2] - s[3]) * a2;
        const bp2 = g * hp2 + s[2];
        const lp2 = g * bp2 + s[3];
        s[2] = g * hp2 + bp2; s[3] = g * bp2 + lp2;
        y = lp2;
      } else if (mode === 2) y = bp * k;
      else if (mode === 3) y = hp;
      else y = x - k * bp;
      out[i] = y * post;
    }
  }
}

// --------------------------------------------------------------------------- VCA
class VCA extends Base {
  init() { this.g = this.p.gain; }
  process(ins, outs) {
    const [x, cv] = ins, out = outs[0];
    const g1 = this.p.gain, g0 = this.g;
    const cc = this.conn[1], ex = this.p.resp === 1;
    for (let i = 0; i < BS; i++) {
      const g = g0 + ((g1 - g0) * (i + 1)) / BS;
      let c = 1;
      if (cc) { c = cv[i]; if (ex) c = c < 0 ? 0 : c * c; }
      out[i] = x[i] * g * c;
    }
    this.g = g1;
  }
}

// ------------------------------------------------------------------------- mixer
class Mixer extends Base {
  init() { this.g = [0, 0, 0, 0]; this.m = this.p.master; this.g = [this.p.l1, this.p.l2, this.p.l3, this.p.l4]; }
  process(ins, outs) {
    const out = outs[0], p = this.p;
    const t = [p.l1, p.l2, p.l3, p.l4];
    const m1 = p.master, m0 = this.m;
    out.fill(0);
    for (let c = 0; c < 4; c++) {
      if (!this.conn[c]) { this.g[c] = t[c]; continue; }
      const a = ins[c], g0 = this.g[c], g1 = t[c];
      for (let i = 0; i < BS; i++) out[i] += a[i] * (g0 + ((g1 - g0) * (i + 1)) / BS);
      this.g[c] = g1;
    }
    for (let i = 0; i < BS; i++) out[i] *= m0 + ((m1 - m0) * (i + 1)) / BS;
    this.m = m1;
  }
}

// --------------------------------------------------------------------- attenuverter
class Attn extends Base {
  process(ins, outs) {
    const p = this.p;
    for (let c = 0; c < 2; c++) {
      const g = p[c ? 'g2' : 'g1'], o = p[c ? 'o2' : 'o1'], a = ins[c], out = outs[c];
      if (this.conn[c]) for (let i = 0; i < BS; i++) out[i] = a[i] * g + o;
      else out.fill(o);
    }
  }
}

// ---------------------------------------------------------------- sample & hold
class SH extends Base {
  init() { this.v = 0; this.held = 0; this.last = 0; this.r = new Rng(0x7777); }
  process(ins, outs) {
    const [x, t] = ins, out = outs[0];
    const track = this.p.mode === 1, sl = this.p.slew;
    const coef = sl < 0.0005 ? 1 : 1 - Math.exp(-1 / (sl * this.sr));
    const xc = this.conn[0];
    let v = this.v, held = this.held, last = this.last;
    for (let i = 0; i < BS; i++) {
      const tv = t[i];
      const src = xc ? x[i] : this.r.bi();
      if (rising(last, tv)) held = src;
      else if (track && tv > 0.5) held = src;
      last = tv;
      v += (held - v) * coef;
      out[i] = v;
    }
    this.v = v; this.held = held; this.last = last;
  }
}

// ---------------------------------------------------------------------- quantizer
class Quant extends Base {
  init() { this.lastTrig = 0; this.held = 0; this.lastQ = null; this.chgCnt = 0; this.table = null; this.key = ''; this.qs = 0; }
  build() {
    const p = this.p, sc = SCALES[p.scale | 0] || SCALES[0];
    const mask = sc.mask || p.mask;
    const key = (p.scale | 0) + '|' + mask.join('');
    if (key === this.key) return;
    this.key = key;
    const t = new Int8Array(12);
    for (let pc = 0; pc < 12; pc++) {
      let best = 0;
      for (let d = 0; d <= 6; d++) {
        if (mask[(pc + d) % 12]) { best = d; break; }
        if (mask[(pc - d + 12) % 12]) { best = -d; break; }
      }
      t[pc] = best;
    }
    this.table = t;
    if (!mask.some((m) => m)) this.table = new Int8Array(12);
  }
  process(ins, outs) {
    this.build();
    const [x, trig] = ins, [out, chg] = outs;
    const root = this.p.root | 0, tc = this.conn[1], table = this.table;
    const hold = Math.round(this.sr * 0.003);
    let held = this.held, last = this.lastTrig, lq = this.lastQ, cc = this.chgCnt;
    for (let i = 0; i < BS; i++) {
      let sample = !tc;
      if (tc) { const tv = trig[i]; if (rising(last, tv)) sample = true; last = tv; }
      if (sample) {
        const rel = Math.round(x[i] * 12 - root);
        const pc = ((rel % 12) + 12) % 12;
        const q = rel + table[pc] + root;
        held = q / 12;
        if (q !== lq) { if (lq !== null) cc = hold; lq = q; }
      }
      out[i] = held;
      chg[i] = cc > 0 ? 1 : 0;
      if (cc > 0) cc--;
    }
    this.held = held; this.lastTrig = last; this.lastQ = lq; this.chgCnt = cc;
  }
  getState() { return { q: this.lastQ }; }
}

// ---------------------------------------------------------------------------- clock
class Clock extends Base {
  init() { this.ph = 0; this.n = 0; this.m = 0; this.cnt = new Int32Array(5); this.running = false; this.lastRun = 0; }
  process(ins, outs) {
    const p = this.p, sr = this.sr;
    const runIn = ins[0], rc = this.conn[0];
    const tickLen = (sr * 60) / (p.bpm * 4);
    const inc = 1 / tickLen;
    const minLen = Math.max(2, Math.round(sr * 0.002));
    const lenS = Math.max(minLen, Math.round(tickLen * p.pw));
    const lenE = Math.max(minLen, Math.round(tickLen * 2 * p.pw));
    const lenQ = Math.max(minLen, Math.round(tickLen * 4 * p.pw));
    const lenT = Math.max(minLen, Math.round(tickLen * (4 / 3) * p.pw));
    const lenR = Math.round(sr * 0.005);
    const sw = p.swing;
    const cnt = this.cnt;
    let ph = this.ph, n = this.n, m = this.m;
    for (let i = 0; i < BS; i++) {
      const want = !!p.run && (!rc || runIn[i] > 0.5);
      if (want && !this.running) { this.running = true; ph = 0; n = 0; m = 0; cnt[4] = lenR; }
      else if (!want && this.running) { this.running = false; }
      if (this.running) {
        for (;;) {
          const th = n + (n & 1 ? sw : 0);
          if (ph < th) break;
          cnt[2] = lenS;
          if ((n & 1) === 0) cnt[1] = lenE;
          if ((n & 3) === 0) cnt[0] = lenQ;
          n++;
        }
        while (ph >= (m * 4) / 3) { cnt[3] = lenT; m++; }
        ph += inc;
        if (n >= 4096) { n -= 4096; ph -= 4096; m -= 3072; }
      }
      for (let o = 0; o < 5; o++) { outs[o][i] = cnt[o] > 0 ? 1 : 0; if (cnt[o] > 0) cnt[o]--; }
    }
    this.ph = ph; this.n = n; this.m = m;
  }
  getState() { return { beat: this.running ? this.ph / 4 : -1 }; }
}

// ------------------------------------------------------------------- clock divider
class ClkDiv extends Base {
  init() { this.cnt = [0, 0, 0, 0, 0, 0]; this.flag = [0, 0, 0, 0, 0, 0]; this.last = 0; this.lastR = 0; }
  process(ins, outs) {
    const [clk, rst] = ins;
    const divs = [2, 3, 4, 6, 8, 16];
    for (let i = 0; i < BS; i++) {
      const c = clk[i];
      if (this.conn[1]) { const r = rst[i]; if (rising(this.lastR, r)) this.cnt.fill(0); this.lastR = r; }
      if (rising(this.last, c)) {
        for (let d = 0; d < 6; d++) {
          this.flag[d] = this.cnt[d] % divs[d] === 0 ? 1 : 0;
          this.cnt[d] = (this.cnt[d] + 1) % divs[d];
        }
      }
      this.last = c;
      for (let d = 0; d < 6; d++) outs[d][i] = this.flag[d] && c > 0.5 ? 1 : 0;
    }
  }
}

// --------------------------------------------------------------------- step sequencer
class Seq extends Base {
  init() {
    this.pos = -1; this.dir = 1; this.last = 0; this.lastR = 0;
    this.since = 0; this.period = this.sr * 0.125;
    this.gateCnt = 0; this.gapCnt = 0; this.pitch = 0; this.target = 0; this.acc = 0; this.slideNow = false; this.prevSlide = false; this.prevOn = false;
    this.rnd = new Rng(0x1357);
  }
  nextPos() {
    const n = Math.max(1, this.p.steps | 0), d = this.p.dir | 0;
    if (d === 0) return (this.pos + 1) % n;
    if (d === 1) return this.pos <= 0 ? n - 1 : this.pos - 1;
    if (d === 2) {
      if (n === 1) return 0;
      let np = this.pos + this.dir;
      if (np >= n) { this.dir = -1; np = n - 2; }
      else if (np < 0) { this.dir = 1; np = 1; }
      return np;
    }
    return Math.floor(this.rnd.next() * n);
  }
  step() {
    const p = this.p;
    this.pos = this.nextPos();
    if (this.pos >= (p.steps | 0)) this.pos = 0;
    const j = this.pos;
    const on = !!p.on[j];
    const legato = this.prevSlide && this.prevOn;
    this.target = ((p.notes[j] || 0) + 12 * p.oct) / 12;
    this.slideNow = legato;
    this.acc = p.acc[j] ? 1 : 0;
    const len = Math.max(Math.round(this.sr * 0.002), Math.round(this.period * p.len));
    if (on) {
      if (!legato && this.gateCnt > 0) this.gapCnt = Math.round(this.sr * 0.0015);
      this.gateCnt = legato ? Math.max(this.gateCnt, len) : len;
      if (legato) this.gateCnt = len;
    }
    this.prevSlide = !!p.slide[j];
    this.prevOn = on;
  }
  process(ins, outs) {
    const [clk, rst] = ins;
    const [po, go, ao] = outs;
    const glide = this.p.glide;
    const gcoef = 1 - Math.exp(-1 / (Math.max(glide, 0.002) * this.sr));
    const fast = 1 - Math.exp(-1 / (0.0007 * this.sr));
    for (let i = 0; i < BS; i++) {
      if (this.conn[1]) { const r = rst[i]; if (rising(this.lastR, r)) { this.pos = -1; this.dir = 1; } this.lastR = r; }
      const c = clk[i];
      this.since++;
      if (rising(this.last, c)) {
        this.period = this.since > 8 && this.since < this.sr * 4 ? this.since : this.period;
        this.since = 0;
        this.step();
      }
      this.last = c;
      this.pitch += (this.target - this.pitch) * (this.slideNow ? gcoef : fast);
      po[i] = this.pitch;
      go[i] = this.gateCnt > 0 && this.gapCnt <= 0 ? 1 : 0;
      if (this.gapCnt > 0) this.gapCnt--;
      else if (this.gateCnt > 0) this.gateCnt--;
      ao[i] = this.acc;
    }
  }
  getState() { return { step: this.pos }; }
}

// ------------------------------------------------------------------- euclidean
class Euclid extends Base {
  init() { this.pos = -1; this.last = 0; this.lastR = 0; this.since = 0; this.period = this.sr * 0.125; this.cnt = [0, 0, 0]; }
  process(ins, outs) {
    const [clk, rst] = ins;
    const p = this.p;
    const steps = Math.max(1, p.steps | 0);
    const pat = euclidPattern(steps, p.hits, p.rot);
    const minLen = Math.round(this.sr * 0.002);
    for (let i = 0; i < BS; i++) {
      if (this.conn[1]) { const r = rst[i]; if (rising(this.lastR, r)) this.pos = -1; this.lastR = r; }
      const c = clk[i];
      this.since++;
      if (rising(this.last, c)) {
        if (this.since > 8 && this.since < this.sr * 4) this.period = this.since;
        this.since = 0;
        this.pos = (this.pos + 1) % steps;
        const len = Math.max(minLen, Math.round(this.period * p.len));
        if (pat[this.pos]) this.cnt[0] = len; else this.cnt[1] = len;
        if (this.pos === 0) this.cnt[2] = len;
      }
      this.last = c;
      for (let o = 0; o < 3; o++) { outs[o][i] = this.cnt[o] > 0 ? 1 : 0; if (this.cnt[o] > 0) this.cnt[o]--; }
    }
  }
  getState() { return { step: this.pos }; }
}

// ----------------------------------------------------------------------- output
class Out extends Base {
  init() { this.g = this.p.mute ? 0 : volGain(this.p.vol); this.pl = 0; this.pr = 0; this.zl = 0; this.zr = 0; }
  process(ins) {
    const [l, r] = ins;
    const rc = this.conn[1];
    const g1 = this.p.mute ? 0 : volGain(this.p.vol), g0 = this.g;
    const mL = this.eng.mixL, mR = this.eng.mixR;
    let pl = this.pl, pr = this.pr, zl = this.zl, zr = this.zr;
    for (let i = 0; i < BS; i++) {
      const g = g0 + ((g1 - g0) * (i + 1)) / BS;
      const xl = l[i], xr = rc ? r[i] : xl;
      // DC blocker (~5 Hz)
      const yl = xl - zl; zl += yl * 0.0007;
      const yr = xr - zr; zr += yr * 0.0007;
      const a = yl * g, b = yr * g;
      mL[i] += a; mR[i] += b;
      const aa = a < 0 ? -a : a, ab = b < 0 ? -b : b;
      if (aa > pl) pl = aa;
      if (ab > pr) pr = ab;
    }
    this.g = g1; this.zl = zl; this.zr = zr; this.pl = pl; this.pr = pr;
  }
  getState() { const s = { l: this.pl, r: this.pr }; this.pl = 0; this.pr = 0; return s; }
}

export const CORE = {
  keys: Keys, vco: VCO, noise: Noise, lfo: LFO, adsr: ADSR, rand: Random, vcf: VCF, vca: VCA,
  mixer: Mixer, attn: Attn, sh: SH, quant: Quant, clock: Clock, clkdiv: ClkDiv, seq: Seq, euclid: Euclid, out: Out,
};
