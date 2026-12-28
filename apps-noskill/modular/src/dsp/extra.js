// Extra modules: wavetable oscillator, drum voice, Karplus-Strong pluck, oscilloscope and spectrum analyser.
import { Base, BS, C4, TWO_PI, Rng, clamp } from './base.js';
import { buildBank, NFRAMES, TABLE_SIZE } from './wavetables.js';

const PI = Math.PI;

// =============================================================================================== helpers
// Cytomic / Andrew Simper TPT state variable filter
class SVF {
  constructor() { this.s1 = 0; this.s2 = 0; this.a1 = 0; this.a2 = 0; this.a3 = 0; this.k = 1; this.lp = 0; this.bp = 0; this.hp = 0; }
  set(fc, Q, sr) {
    const g = Math.tan((PI * Math.min(fc, sr * 0.45)) / sr);
    this.k = 1 / Q;
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }
  tick(x) {
    const v3 = x - this.s2;
    const v1 = this.a1 * this.s1 + this.a2 * v3;
    const v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
    this.s1 = 2 * v1 - this.s1;
    this.s2 = 2 * v2 - this.s2;
    this.bp = v1; this.lp = v2; this.hp = x - this.k * v1 - v2;
  }
  reset() { this.s1 = 0; this.s2 = 0; }
}
function polyBlep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
const EXP4_6 = 4.605170185988092; // ln(100): time constants are given as "time to -40 dB"

// =============================================================================================== Wavetable oscillator
class WT extends Base {
  init() {
    this.phase = 0;
    this.posS = this.p.pos;
    this.curPos = this.p.pos;
    this.bank = -1;
    this.tabs = null;
    this.lastP = NaN;
    this.inc = 0.005;
    this.mip = 0;
    this.sm = 1 - Math.exp(-1 / (0.008 * this.sr));
    this.setBank(this.p.bank | 0);
    this.recalc();
  }
  setBank(b) {
    if (b === this.bank) return;
    this.tabs = buildBank(b);
    this.bank = b;
  }
  recalc() {
    this.off = this.p.oct + this.p.semi / 12 + this.p.fine / 1200;
    this.lastP = NaN;
  }
  onParam(k) {
    if (k === 'bank') this.setBank(this.p.bank | 0);
    else if (k === 'oct' || k === 'semi' || k === 'fine') this.recalc();
  }
  process(ins, outs) {
    const pitch = ins[0], posIn = ins[1], fmIn = ins[2], out = outs[0];
    const sr = this.sr, p = this.p, tabs = this.tabs;
    const fmAmt = p.fm * p.fm * 2, posT = p.pos, posMod = p.posmod, sm = this.sm;
    const useFm = fmAmt > 0 && this.conn[2], usePos = posMod !== 0 && this.conn[1];
    let phase = this.phase, posS = this.posS, lastP = this.lastP, inc = this.inc, mip = this.mip, pe = this.curPos;
    let tab = tabs[mip];
    const incMax = 0.45, off = this.off;
    for (let i = 0; i < BS; i++) {
      posS += (posT - posS) * sm;
      pe = usePos ? posS + posMod * posIn[i] : posS;
      pe = pe < 0 ? 0 : pe > 1 ? 1 : pe;
      const pv = pitch[i];
      if (pv !== lastP) {
        lastP = pv;
        const hz = C4 * Math.pow(2, pv + off);
        inc = hz / sr;
        if (!(inc > 0)) inc = 0; else if (inc > incMax) inc = incMax;
        mip = hz < 300 ? 0 : hz < 1200 ? 1 : 2;
        tab = tabs[mip];
      }
      phase += inc;
      phase -= Math.floor(phase);
      let rp = phase;
      if (useFm) { rp += fmIn[i] * fmAmt; rp -= Math.floor(rp); }
      const fp = pe * (NFRAMES - 1);
      let f0 = Math.floor(fp);
      if (f0 > NFRAMES - 2) f0 = NFRAMES - 2;
      const fr = fp - f0;
      const x = rp * TABLE_SIZE, k = Math.floor(x), a = x - k;
      const i0 = (k - 1) & 2047, i1 = k & 2047, i2 = (k + 1) & 2047, i3 = (k + 2) & 2047;
      const o0 = f0 * TABLE_SIZE;
      let y0 = tab[o0 + i0], y1 = tab[o0 + i1], y2 = tab[o0 + i2], y3 = tab[o0 + i3];
      let v = y1 + 0.5 * a * (y2 - y0 + a * (2 * y0 - 5 * y1 + 4 * y2 - y3 + a * (3 * (y1 - y2) + y3 - y0)));
      if (fr > 1e-4) {
        const o1 = o0 + TABLE_SIZE;
        y0 = tab[o1 + i0]; y1 = tab[o1 + i1]; y2 = tab[o1 + i2]; y3 = tab[o1 + i3];
        const w = y1 + 0.5 * a * (y2 - y0 + a * (2 * y0 - 5 * y1 + 4 * y2 - y3 + a * (3 * (y1 - y2) + y3 - y0)));
        v += (w - v) * fr;
      }
      out[i] = v;
    }
    this.phase = phase; this.posS = posS; this.lastP = lastP; this.inc = inc; this.mip = mip; this.curPos = pe;
  }
  getState() { return { pos: this.curPos }; }
  panic() { this.phase = 0; }
}

// =============================================================================================== Drum voice
const DRUM_GAIN = [1.25, 1.2, 2.08, 2.0, 1.25, 1.23, 1.22]; // per type normalisation: peak 1.0 before drive (measured)
const DRUM_OUT = 1.05; // final gain before `level`
const CLAP_T = [0, 0.0105, 0.0215, 0.0335];

class Drum extends Base {
  init() {
    this.rng = new Rng(0x1234abcd);
    this.gate = false; this.active = false;
    this.n = 0; this.vt = 0; this.vel = 1;
    this.offs = 0; this.lastY = 0;
    this.f1 = new SVF(); this.f2 = new SVF(); this.f3 = new SVF();
    this.ph = new Float64Array(6); // hat oscillator phases (free running over retriggers)
    this.hatInc = new Float64Array(6);
    this.ph1 = 0; this.ph2 = 0; this.ph3 = 0;
    this.e1 = 0; this.e2 = 0; this.e3 = 0; this.e4 = 0;
    this.d1 = 0; this.d2 = 0; this.d3 = 0; this.d4 = 0;
    this.c = new Float64Array(16);
    this.nPrev = 0;
    this.hpPrev = 0;
    this.drvG = 1; this.drvN = 1;
  }
  panic() { this.active = false; this.offs = 0; this.lastY = 0; this.f1.reset(); this.f2.reset(); this.f3.reset(); }

  trigger(accVal) {
    const p = this.p, sr = this.sr, c = this.c;
    this.vel = accVal < 0 ? 1 : 0.55 + 0.45 * clamp(accVal, 0, 1);
    this.offs = this.lastY; // continue from the current output: decays away => no click on retrigger
    this.vt = p.type | 0;
    this.n = 0; this.active = true;
    const tune = Math.pow(2, p.tune / 12), dec = p.decay, tone = p.tone, pun = p.punch;
    const G = 1 + p.drive * 5;
    this.drvG = G; this.drvN = 1 / Math.tanh(G);
    switch (this.vt) {
      case 0: { // kick
        const f0 = 48 * tune, ratio = 1.5 + 4.5 * pun, sweep = 0.06 - 0.035 * pun;
        c[0] = f0; c[1] = (ratio - 1) * f0; c[2] = Math.exp(-1 / ((sweep / 3.2) * sr)); // pitch env decay per sample
        const T = 0.15 * Math.pow(6, dec);
        this.e1 = 1; this.d1 = Math.exp(-EXP4_6 / (T * sr)); // amp env
        this.e2 = 1; this.d2 = Math.exp(-1 / (0.0013 * sr)); // click env
        this.e3 = 1; this.d3 = Math.exp(-1 / (0.045 * sr)); // harmonic env
        this.e4 = 1; // pitch env state
        c[3] = (0.14 + 0.75 * tone) * (0.45 + 0.55 * pun); // click amount
        c[4] = 0.25 * tone; // harmonic amount
        this.ph1 = 0.0;
        break;
      }
      case 1: { // snare
        const T = 0.08 * Math.pow(7.5, dec);
        c[0] = 185 * tune; c[1] = 330 * tune;
        c[2] = 0.35 + 0.9 * pun; // pitch drop depth (ratio-1)
        c[3] = Math.exp(-1 / (0.012 * sr)); // pitch drop decay
        this.e1 = 1; this.d1 = Math.exp(-EXP4_6 / (Math.max(0.05, T * 0.55) * sr)); // body env
        this.e2 = 1; this.d2 = Math.exp(-EXP4_6 / (T * sr)); // noise env
        this.e3 = 1; this.d3 = Math.exp(-1 / (0.0035 * sr)); // snap env
        this.e4 = 1; // pitch env
        c[4] = 1.0 - 0.65 * tone; // body gain
        c[5] = 0.3 + 0.95 * tone; // noise gain
        c[6] = 0.2 + 1.1 * pun; // snap gain
        this.f1.set(1700 + 1500 * tone, 0.7, sr); // HP
        this.f2.set(5200, 0.9, sr); // BP
        this.f1.reset(); this.f2.reset();
        this.ph1 = 0; this.ph2 = 0;
        break;
      }
      case 2: case 3: { // hats
        const open = this.vt === 3;
        const T = open ? 0.15 * Math.pow(6, dec) : 0.02 * Math.pow(6, dec);
        this.e1 = 1; this.d1 = Math.exp(-EXP4_6 / (T * sr));
        this.e2 = 1; this.d2 = Math.exp(-1 / (0.004 * sr)); // punch accent
        this.e3 = 0; // attack ramp
        const ratios = [1, 1.4833, 1.8, 2.5463, 2.6309, 3.8977]; // 205.3 Hz based 808 ratios
        const base = 205.3 * 1.9 * tune;
        for (let i = 0; i < 6; i++) this.hatInc[i] = (base * ratios[i] * (1 + 0.002 * i)) / sr;
        this.f1.set(5500 + 4000 * tone, 0.75, sr); // HP
        this.f2.set(8000 + 4500 * tone, 0.9, sr); // BP
        this.f3.set(7000 + 3000 * tone, 0.7, sr); // noise HP
        c[0] = 0.04 + 0.2 * tone; // noise amount
        c[1] = 1.2 * pun; // accent
        break;
      }
      case 4: { // clap
        const T = 0.09 * Math.pow(7, dec);
        this.e1 = 0; this.d1 = Math.exp(-1 / (0.0035 * sr)); // burst env
        this.e2 = 0; this.d2 = Math.exp(-EXP4_6 / (T * sr)); // tail env
        c[0] = 0.75 + 0.5 * pun; // burst amount
        c[1] = 0; // burst index
        const fc = 1150 * Math.pow(2, (tone - 0.5) * 1.8);
        this.f1.set(fc, 1.7, sr); this.f2.set(fc * 2.2, 0.8, sr); this.f3.set(300, 0.7, sr);
        this.f1.reset(); this.f2.reset(); this.f3.reset();
        break;
      }
      case 5: { // tom
        const f0 = 112 * tune, ratio = 1.25 + 0.9 * pun;
        c[0] = f0; c[1] = (ratio - 1) * f0; c[2] = Math.exp(-1 / (0.035 * sr));
        const T = 0.2 * Math.pow(5, dec);
        this.e1 = 1; this.d1 = Math.exp(-EXP4_6 / (T * sr));
        this.e2 = 1; this.d2 = Math.exp(-1 / (0.004 * sr)); // noise attack
        this.e3 = 1; this.d3 = Math.exp(-1 / (0.06 * sr)); // harmonic
        this.e4 = 1; this.ph1 = 0;
        c[3] = 0.1 + 0.5 * tone; c[4] = 0.3 * tone;
        this.f1.set(1400, 0.8, sr); this.f1.reset();
        break;
      }
      case 6: { // rim
        const sc = 0.5 + 1.2 * dec;
        c[0] = 480 * tune; c[1] = 1700 * tune; c[2] = 2650 * tune;
        this.d1 = Math.exp(-1 / (0.0055 * sc * sr));
        this.d2 = Math.exp(-1 / (0.0028 * sc * sr));
        this.d3 = Math.exp(-1 / (0.0007 * sr)); // click
        this.e1 = 1; this.e2 = 1; this.e3 = 1;
        c[3] = 0.9 - 0.55 * tone; c[4] = 0.35 + 0.9 * tone; c[5] = 0.15 + 0.7 * pun;
        this.f1.set(2500, 0.8, sr); this.f1.reset();
        this.ph1 = 0; this.ph2 = 0; this.ph3 = 0;
        break;
      }
    }
    this.nPrev = 0; this.hpPrev = 0;
  }

  voice() {
    const c = this.c, sr = this.sr, rng = this.rng;
    const t = this.n / sr;
    this.n++;
    let y = 0;
    switch (this.vt) {
      case 0: {
        this.e4 *= c[2];
        const f = c[0] + c[1] * this.e4;
        this.ph1 += f / sr; this.ph1 -= Math.floor(this.ph1);
        const a = this.ph1 * TWO_PI;
        const body = Math.sin(a) + c[4] * this.e3 * Math.sin(3 * a + 0.5);
        const nz = rng.bi();
        const click = (nz - this.nPrev) * 0.5 * this.e2 * c[3];
        this.nPrev = nz;
        y = (body * this.e1 * Math.min(1, t * 2500 + 0.0) + click) * 1.0;
        this.e1 *= this.d1; this.e2 *= this.d2; this.e3 *= this.d3;
        if (this.e1 < 1e-4) this.active = false;
        break;
      }
      case 1: {
        this.e4 *= c[3];
        const k = 1 + c[2] * this.e4;
        this.ph1 += (c[0] * k) / sr; this.ph1 -= Math.floor(this.ph1);
        this.ph2 += (c[1] * k) / sr; this.ph2 -= Math.floor(this.ph2);
        const o1 = Math.sin(this.ph1 * TWO_PI);
        const tri = 4 * Math.abs(this.ph2 - 0.5) - 1; // triangle
        const body = (o1 * 0.8 + tri * 0.55) * this.e1 * c[4];
        const nz = rng.bi();
        this.f1.tick(nz); this.f2.tick(nz);
        const noise = (this.f1.hp * 0.8 + this.f2.bp * 0.6) * (this.e2 * c[5] + this.e3 * c[6]);
        y = body + noise;
        this.e1 *= this.d1; this.e2 *= this.d2; this.e3 *= this.d3;
        if (this.e2 < 2e-4 && this.e1 < 2e-4) this.active = false;
        break;
      }
      case 2: case 3: {
        const ph = this.ph, inc = this.hatInc;
        let s = 0;
        for (let i = 0; i < 6; i++) {
          let p = ph[i] + inc[i];
          if (p >= 1) p -= 1;
          ph[i] = p;
          const dt = inc[i];
          let v = p < 0.5 ? 1 : -1;
          v += polyBlep(p, dt);
          let q = p + 0.5; if (q >= 1) q -= 1;
          v -= polyBlep(q, dt);
          s += v;
        }
        s *= 0.2;
        const nz = rng.bi();
        this.f3.tick(nz);
        const x = s + this.f3.hp * c[0] * 1.4;
        this.f1.tick(x);
        this.f2.tick(this.f1.hp);
        const sig = this.f1.hp * 0.45 + this.f2.bp * 0.75;
        if (this.e3 < 1) { this.e3 += 1 / (0.0003 * sr); if (this.e3 > 1) this.e3 = 1; }
        y = sig * this.e1 * (1 + c[1] * this.e2) * this.e3;
        this.e1 *= this.d1; this.e2 *= this.d2;
        if (this.e1 < 2e-4) this.active = false;
        break;
      }
      case 4: {
        // burst scheduling
        const bi = c[1] | 0;
        if (bi < 4 && t >= CLAP_T[bi]) {
          this.e1 = 1; c[1] = bi + 1;
          if (bi === 3) { this.e2 = 0.85; }
        }
        const nz = rng.bi();
        this.f1.tick(nz); this.f2.tick(nz); this.f3.tick(nz);
        const s = this.f1.bp * 1.0 + this.f2.bp * 0.35 + this.f3.hp * 0.0;
        y = s * ((c[1] < 4 ? c[0] : c[0] * 0.8) * this.e1 + this.e2);
        this.e1 *= this.d1; this.e2 *= this.d2;
        if (c[1] >= 4 && this.e2 < 2e-4 && this.e1 < 2e-4) this.active = false;
        break;
      }
      case 5: {
        this.e4 *= c[2];
        const f = c[0] + c[1] * this.e4;
        this.ph1 += f / sr; this.ph1 -= Math.floor(this.ph1);
        const a = this.ph1 * TWO_PI;
        const body = Math.sin(a) + c[4] * this.e3 * Math.sin(2 * a);
        const nz = rng.bi();
        this.f1.tick(nz);
        const att = this.f1.bp * c[3] * this.e2;
        y = body * this.e1 * Math.min(1, t * 2500) + att;
        this.e1 *= this.d1; this.e2 *= this.d2; this.e3 *= this.d3;
        if (this.e1 < 1e-4) this.active = false;
        break;
      }
      case 6: {
        this.ph1 += c[0] / sr; this.ph2 += c[1] / sr; this.ph3 += c[2] / sr;
        const nz = rng.bi();
        this.f1.tick(nz);
        y = Math.sin(this.ph1 * TWO_PI) * this.e1 * c[3] + Math.sin(this.ph2 * TWO_PI) * this.e2 * c[4] +
          Math.sin(this.ph3 * TWO_PI) * this.e2 * this.e2 * 0.3 * c[4] + this.f1.hp * this.e3 * c[5];
        this.e1 *= this.d1; this.e2 *= this.d2; this.e3 *= this.d3;
        if (this.e1 < 2e-4 && this.e2 < 2e-4) this.active = false;
        break;
      }
    }
    return y * DRUM_GAIN[this.vt];
  }

  process(ins, outs) {
    const trig = ins[0], acc = ins[1], out = outs[0];
    const lvl = this.p.level, hasAcc = this.conn[1];
    for (let i = 0; i < BS; i++) {
      const tv = trig[i];
      if (this.gate) { if (tv < 0.3) this.gate = false; }
      else if (tv > 0.5) { this.gate = true; this.trigger(hasAcc ? acc[i] : -1); }
      let y = 0;
      if (this.active) {
        const x = this.voice();
        y = Math.tanh(this.drvG * x) * this.drvN * this.vel;
      }
      y += this.offs;
      this.offs *= 0.985;
      if (this.offs < 1e-6 && this.offs > -1e-6) this.offs = 0;
      this.lastY = y;
      out[i] = y * lvl * DRUM_OUT;
    }
  }
}

// =============================================================================================== Pluck (Karplus-Strong)
class Pluck extends Base {
  init() {
    const sr = this.sr;
    let size = 1024;
    while (size < sr / 14 + 16) size <<= 1;
    this.mask = size - 1;
    this.buf = new Float32Array(size);
    this.w = 0;
    this.rng = new Rng(0x7a3b19c5);
    this.gate = false; this.active = false;
    this.pend = 0; this.pendPitch = 0; this.fade = 1;
    this.apx = 0; this.apy = 0; this.lpy = 0; this.dcx = 0; this.dcy = 0;
    this.env = 0;
    this.Nint = 100; this.a = 0; this.d = 0; this.g = 0.99;
    this.pitchTrig = 0; this.curPitch = NaN;
    this.exc = new Float32Array(size);
  }
  panic() { this.buf.fill(0); this.apx = this.apy = this.lpy = 0; this.active = false; this.pend = 0; this.fade = 1; this.env = 0; }

  // compute loop parameters for pitch voltage pv; fixInt=true keeps Nint (tracking)
  loop(pv, keepInt) {
    const sr = this.sr, p = this.p;
    let f = C4 * Math.pow(2, pv + p.oct);
    f = clamp(f, 18, sr / 7);
    const P = sr / f, om = (TWO_PI * f) / sr;
    // damping: one-pole lowpass in the loop, scaled so high notes are not too dull
    const dmp = p.damp;
    const d = clamp(0.9 * Math.pow(dmp, 1.3) / (1 + f / 1800), 0, 0.92);
    const tauLp = d > 0 ? Math.atan2(d * Math.sin(om), 1 - d * Math.cos(om)) / om : 0;
    const Ltot = P - tauLp;
    let Nint = this.Nint, D;
    if (keepInt) {
      D = Ltot - Nint;
      if (D < 0.45 || D > 5) keepInt = false;
    }
    if (!keepInt) { Nint = Math.max(1, Math.floor(Ltot) - 1); D = Ltot - Nint; }
    const a = Math.sin((om * (1 - D)) / 2) / Math.sin((om * (1 + D)) / 2);
    const T = 0.2 * Math.pow(60, p.decay);
    const H = d > 0 ? (1 - d) / Math.sqrt(1 - 2 * d * Math.cos(om) + d * d) : 1;
    let g = Math.pow(10, (-3 / f) / T) / H;
    if (g > 0.99995) g = 0.99995;
    this.Nint = Nint; this.a = a; this.d = d; this.g = g; this.f = f; this.P = P;
    this.curPitch = pv;
  }

  pluck(pv) {
    this.pitchTrig = pv;
    this.loop(pv, false);
    const buf = this.buf, mask = this.mask, L = this.Nint, rng = this.rng, exc = this.exc;
    buf.fill(0);
    this.apx = this.apy = this.lpy = 0;
    // excitation: noise burst, low-passed according to `bright`, pick-position comb, RMS normalised
    const br = this.p.bright;
    const lp = 0.93 * Math.pow(1 - br, 1.6);
    let y = 0, sum = 0;
    for (let k = 0; k < L; k++) {
      y = (1 - lp) * rng.bi() + lp * y;
      exc[k] = y;
    }
    const pp = Math.max(1, Math.round(L * (0.13 + 0.1 * (1 - br))));
    for (let k = L - 1; k >= 0; k--) exc[k] -= k >= pp ? 0.7 * exc[k - pp] : 0;
    let mean = 0;
    for (let k = 0; k < L; k++) mean += exc[k];
    mean /= L;
    for (let k = 0; k < L; k++) { exc[k] -= mean; sum += exc[k] * exc[k]; }
    // gentle edge window so the burst start/end do not click
    let pk = 0;
    for (let k = 0; k < L; k++) { const av = Math.abs(exc[k]); if (av > pk) pk = av; }
    const sc = 1 / (0.5 * pk + 1.5 * Math.sqrt(sum / L) + 1e-9);
    for (let k = 0; k < L; k++) {
      const e = Math.min(1, k / 6, (L - 1 - k) / 6);
      buf[(this.w - 1 - k) & mask] = exc[k] * sc * e;
    }
    this.active = true; this.env = 1; this.fade = 1; this.pend = 0;
  }

  process(ins, outs) {
    const pitch = ins[0], trig = ins[1], out = outs[0];
    const buf = this.buf, mask = this.mask, lvl = this.p.level * 1.0;
    // continuous tracking of small pitch changes while ringing
    if (this.active && this.conn[0] && this.pend === 0) {
      const pv = pitch[0];
      if (Math.abs(pv - this.curPitch) > 2e-4 && Math.abs(pv - this.pitchTrig) < 0.25) this.loop(pv, true);
    }
    let w = this.w, apx = this.apx, apy = this.apy, lpy = this.lpy, dcx = this.dcx, dcy = this.dcy, env = this.env;
    for (let i = 0; i < BS; i++) {
      const tv = trig[i];
      if (this.gate) { if (tv < 0.3) this.gate = false; }
      else if (tv > 0.5) {
        this.gate = true;
        const pv = pitch[i];
        if (this.active && env > 1e-3) { this.pend = 96; this.pendPitch = pv; } // short fade out, then re-pluck
        else { this.w = w; this.pluck(pv); apx = apy = lpy = 0; env = 1; }
      }
      if (!this.active) { out[i] = 0; continue; }
      const a = this.a, d = this.d, g = this.g;
      const r = buf[(w - this.Nint) & mask];
      // fractional delay (first-order allpass tuned at f0)
      const ap = a * r + apx - a * apy;
      apx = r; apy = ap;
      lpy = (1 - d) * ap + d * lpy;
      let nv = lpy * g;
      if (nv > -1e-20 && nv < 1e-20) nv = 0;
      buf[w & mask] = nv;
      w = (w + 1) & 0x7fffffff;
      // output: DC blocked, faded when a retrigger is pending
      let o = r;
      const ao = o < 0 ? -o : o;
      env = ao > env ? ao : env * 0.9997;
      if (this.pend > 0) {
        this.fade = this.pend / 96;
        o *= this.fade * this.fade;
        if (--this.pend === 0) { this.w = w; this.pluck(this.pendPitch); apx = apy = lpy = 0; w = this.w; env = 1; this.fade = 1; }
      }
      const dcOut = o - dcx + 0.9985 * dcy;
      dcx = o; dcy = dcOut;
      out[i] = dcOut * lvl;
      if (env < 1e-5) { this.active = false; buf.fill(0); apx = apy = lpy = 0; dcx = dcy = 0; }
    }
    this.w = w; this.apx = apx; this.apy = apy; this.lpy = lpy; this.dcx = dcx; this.dcy = dcy; this.env = env;
  }
}

// =============================================================================================== Scope
const SCOPE_T = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 4];
const RAW = 4096, COLS = 2048;

class Scope extends Base {
  init() {
    this.ra = new Float32Array(RAW); this.rb = new Float32Array(RAW); this.rt = new Float32Array(RAW);
    this.w = 0; this.total = 0; this.lastTrig = -1; this.prevT = 0;
    this.ca = new Float32Array(COLS * 2); this.cb = new Float32Array(COLS * 2);
    this.resetCols();
  }
  resetCols() {
    const ti = clamp(this.p.time | 0, 0, SCOPE_T.length - 1);
    this.T = SCOPE_T[ti];
    this.colSamples = Math.max(1, Math.round((this.sr * this.T) / COLS));
    this.ca.fill(0); this.cb.fill(0);
    this.cw = 0; this.cn = 0; this.cnt = 0;
    this.aMin = 1e9; this.aMax = -1e9; this.bMin = 1e9; this.bMax = -1e9;
  }
  onParam(k) { if (k === 'time') this.resetCols(); }
  process(ins) {
    const A = ins[0], B = ins[1], Tr = ins[2];
    const ra = this.ra, rb = this.rb, rt = this.rt, hasT = this.conn[2], lvl = this.p.level;
    let w = this.w, total = this.total, prevT = this.prevT, cnt = this.cnt;
    let aMin = this.aMin, aMax = this.aMax, bMin = this.bMin, bMax = this.bMax;
    const cs = this.colSamples, ca = this.ca, cb = this.cb;
    for (let i = 0; i < BS; i++) {
      const a = A[i], b = B[i], t = Tr[i];
      ra[w] = a; rb[w] = b; rt[w] = t;
      if (hasT) {
        if (prevT <= lvl && t > lvl) this.lastTrig = total;
        prevT = t;
      }
      w = (w + 1) & (RAW - 1); total++;
      if (a < aMin) aMin = a; if (a > aMax) aMax = a;
      if (b < bMin) bMin = b; if (b > bMax) bMax = b;
      if (++cnt >= cs) {
        const o = this.cw * 2;
        ca[o] = aMin; ca[o + 1] = aMax; cb[o] = bMin; cb[o + 1] = bMax;
        this.cw = (this.cw + 1) & (COLS - 1);
        if (this.cn < COLS) this.cn++;
        cnt = 0; aMin = 1e9; aMax = -1e9; bMin = 1e9; bMax = -1e9;
      }
    }
    this.w = w; this.total = total; this.prevT = prevT; this.cnt = cnt;
    this.aMin = aMin; this.aMax = aMax; this.bMin = bMin; this.bMax = bMax;
  }
  unroll(ring, w) {
    const o = new Float32Array(RAW);
    o.set(ring.subarray(w), 0);
    o.set(ring.subarray(0, w), RAW - w);
    return o;
  }
  slow(cols, pmin, pmax) {
    // 2047 newest completed columns + the one being accumulated, oldest first
    const o = new Float32Array(COLS * 2);
    const have = Math.min(this.cn, COLS - 1);
    const start = COLS - 1 - have; // first filled column index
    for (let k = 0; k < have; k++) {
      const src = ((this.cw - have + k) & (COLS - 1)) * 2;
      o[(start + k) * 2] = cols[src]; o[(start + k) * 2 + 1] = cols[src + 1];
    }
    if (this.cnt > 0) { o[(COLS - 1) * 2] = pmin; o[(COLS - 1) * 2 + 1] = pmax; }
    else if (have > 0) { o[(COLS - 1) * 2] = o[(COLS - 2) * 2]; o[(COLS - 1) * 2 + 1] = o[(COLS - 2) * 2 + 1]; }
    return o;
  }
  getState() {
    let trigAt = -1;
    if (this.conn[2] && this.lastTrig >= 0) {
      const at = this.lastTrig - (this.total - RAW);
      if (at >= 0 && at < RAW) trigAt = at;
    }
    return {
      a: this.unroll(this.ra, this.w), b: this.unroll(this.rb, this.w),
      slowA: this.slow(this.ca, this.aMin, this.aMax), slowB: this.slow(this.cb, this.bMin, this.bMax),
      trig: this.conn[2] ? this.unroll(this.rt, this.w) : null, trigAt,
      sr: this.sr, T: this.T, time: this.p.time | 0, colSamples: this.colSamples,
      connA: this.conn[0], connB: this.conn[1], connT: this.conn[2],
    };
  }
}

// =============================================================================================== Spectrum
const FFT_N = 4096, NBINS = 1024;
class Spectrum extends Base {
  init() {
    const N = FFT_N;
    this.ring = new Float32Array(N); this.w = 0;
    this.re = new Float64Array(N); this.im = new Float64Array(N);
    this.win = new Float64Array(N);
    for (let i = 0; i < N; i++) this.win[i] = 0.5 - 0.5 * Math.cos((TWO_PI * i) / N);
    this.cos = new Float64Array(N / 2); this.sin = new Float64Array(N / 2);
    for (let i = 0; i < N / 2; i++) { this.cos[i] = Math.cos((TWO_PI * i) / N); this.sin[i] = -Math.sin((TWO_PI * i) / N); }
    this.rev = new Uint16Array(N);
    const lg = Math.log2(N);
    for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < lg; b++) if (i & (1 << b)) r |= 1 << (lg - 1 - b); this.rev[i] = r; }
    this.db = new Float64Array(N / 2 + 2);
    this.disp = new Float64Array(NBINS).fill(-200);
    this.mag = new Float32Array(NBINS);
    // log bin map: bin j has centre 20 * 1000^(j/(NBINS-1)) Hz
    const df = this.sr / N;
    this.cen = new Float64Array(NBINS); this.lo = new Int32Array(NBINS); this.hi = new Int32Array(NBINS);
    this.fHz = new Float64Array(NBINS);
    const r = Math.pow(1000, 1 / (NBINS - 1));
    for (let j = 0; j < NBINS; j++) {
      const fc = 20 * Math.pow(1000, j / (NBINS - 1));
      this.fHz[j] = fc;
      this.cen[j] = fc / df;
      this.lo[j] = Math.ceil((fc / Math.sqrt(r)) / df);
      this.hi[j] = Math.floor((fc * Math.sqrt(r)) / df);
    }
    this.tiltDb = new Float64Array(NBINS);
    this.tiltFor = -1;
  }
  process(ins) {
    const x = ins[0], ring = this.ring;
    let w = this.w;
    if (w + BS <= FFT_N) { ring.set(x, w); w += BS; if (w === FFT_N) w = 0; }
    else { for (let i = 0; i < BS; i++) { ring[w] = x[i]; w = (w + 1) & (FFT_N - 1); } }
    this.w = w;
  }
  fft() {
    const N = FFT_N, re = this.re, im = this.im, ring = this.ring, win = this.win, rev = this.rev;
    for (let i = 0; i < N; i++) { const j = rev[i]; re[j] = ring[(this.w + i) & (N - 1)] * win[i]; im[j] = 0; }
    const C = this.cos, S = this.sin;
    for (let len = 2; len <= N; len <<= 1) {
      const half = len >> 1, step = N / len;
      for (let i = 0; i < N; i += len) {
        for (let k = 0, t = 0; k < half; k++, t += step) {
          const wr = C[t], wi = S[t], a = i + k, b = a + half;
          const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
  }
  getState() {
    const p = this.p, floor = p.floor, disp = this.disp, mag = this.mag, db = this.db;
    if (!this.conn[0]) {
      for (let j = 0; j < NBINS; j++) { disp[j] = disp[j] * 0.8 + floor * 0.2; mag[j] = clamp(disp[j], floor, 0); }
      return { mag: mag.slice(), sr: this.sr };
    }
    this.fft();
    const re = this.re, im = this.im, M = FFT_N / 2;
    // full scale sine -> |X| = N/4 with a Hann window; db[] is scaled so that it reads 0 dB
    for (let i = 0; i <= M; i++) db[i] = 10 * Math.log10((re[i] * re[i] + im[i] * im[i]) * (4 / FFT_N) * (4 / FFT_N) + 1e-20);
    db[M + 1] = db[M];
    const s = p.smooth, tilt = p.tilt;
    const lo = this.lo, hi = this.hi, cen = this.cen, fHz = this.fHz;
    for (let j = 0; j < NBINS; j++) {
      const x = cen[j];
      let v;
      const i1 = Math.floor(x), fr = x - i1;
      const i0 = i1 > 0 ? i1 - 1 : 0, i2 = Math.min(i1 + 1, M), i3 = Math.min(i1 + 2, M);
      const y0 = db[i0], y1 = db[Math.min(i1, M)], y2 = db[i2], y3 = db[i3];
      v = y1 + 0.5 * fr * (y2 - y0 + fr * (2 * y0 - 5 * y1 + 4 * y2 - y3 + fr * (3 * (y1 - y2) + y3 - y0)));
      const mx = Math.max(y1, y2) + 1.5;
      if (v > mx) v = mx;
      if (hi[j] >= lo[j]) for (let b = lo[j]; b <= hi[j] && b <= M; b++) if (db[b] > v) v = db[b];
      v += tilt * Math.log2(fHz[j] / 1000);
      if (v < floor) v = floor; else if (v > 0) v = 0;
      const o = disp[j];
      disp[j] = o < -150 || v > o ? v : o * s + v * (1 - s);
      mag[j] = disp[j];
    }
    return { mag: mag.slice(), sr: this.sr };
  }
}

export const EXTRA = { wt: WT, drum: Drum, pluck: Pluck, scope: Scope, spectrum: Spectrum };
export { WT, Drum, Pluck, Scope, Spectrum };
