// Effects: delay, reverb, chorus/ensemble/flanger, distortion. Pure JS, allocation-free in process().
import { Base, BS, TWO_PI, clamp, softClip, fastTanh } from './base.js';

const pow2ceil = (n) => { let s = 1; while (s < n) s <<= 1; return s; };
// one-pole smoothing coefficient for a time constant (seconds) applied once every `step` samples
const smoothCoef = (tau, sr, step = 1) => 1 - Math.exp(-step / (Math.max(tau, 1e-5) * sr));
// flush tiny values (denormal protection for recursive states)
const fl = (x) => (x < 1e-24 && x > -1e-24 ? 0 : x);

// 4-point cubic Hermite read from a circular Float32Array. pos is an absolute (unwrapped) float index.
function hermite(buf, mask, pos) {
  const fi = Math.floor(pos);
  const f = pos - fi;
  const i = fi | 0;
  const y0 = buf[(i - 1) & mask], y1 = buf[i & mask], y2 = buf[(i + 1) & mask], y3 = buf[(i + 2) & mask];
  const c1 = 0.5 * (y2 - y0);
  const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
  const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
  return ((c3 * f + c2) * f + c1) * f + y1;
}

// =====================================================================================================
// DELAY
// =====================================================================================================
class Delay extends Base {
  init() {
    const sr = this.sr;
    this.size = pow2ceil(Math.ceil(2.75 * sr));
    this.mask = this.size - 1;
    this.bufL = new Float32Array(this.size);
    this.bufR = new Float32Array(this.size);
    this.w = 0;
    this.maxD = 2.5 * sr;
    this.minD = Math.max(4, 0.003 * sr);
    const t0 = this.p.time || 0.375;
    this.dS = clamp(t0 * sr, this.minD, this.maxD);
    this.fbS = this.p.fb; this.mixS = this.p.mix; this.modS = this.p.mod; this.ppS = this.p.pp ? 1 : 0;
    this.toneS = this.p.tone;
    this.lpL = 0; this.lpR = 0;
    this.dcxL = 0; this.dcyL = 0; this.dcxR = 0; this.dcyR = 0;
    this.dcR = 1 - TWO_PI * 30 / sr;
    // wobble generators
    this.ph1 = 0; this.ph2 = 0.3; this.ph3 = 0.7; this.ph4 = 0.1;
    this.rA = 0; this.rB = 0; this.rAt = 0; this.rBt = 0; this.rCnt = 0;
    this.seed = 12345;
    this.wL = 0; this.wR = 0;
    this.aT = smoothCoef(0.07, sr);
    this.aP = smoothCoef(0.02, sr);
    this.aLP = 0.5;
    this.tapL = 0; this.tapR = 0;
  }
  rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 2147483648 - 1; }
  panic() {
    this.bufL.fill(0); this.bufR.fill(0);
    this.lpL = this.lpR = this.dcxL = this.dcyL = this.dcxR = this.dcyR = 0;
  }
  process(ins, outs, n) {
    const sr = this.sr, p = this.p;
    const inp = ins[0], cvIn = ins[1], oL = outs[0], oR = outs[1];
    const bufL = this.bufL, bufR = this.bufR, mask = this.mask;
    // ---- per block control computation
    let cv = 0;
    if (this.conn[1]) { for (let i = 0; i < n; i++) cv += cvIn[i]; cv /= n; }
    cv = clamp(cv, -6, 6);
    const dT = clamp(p.time * Math.pow(2, -cv) * sr, this.minD, this.maxD);
    const fbT = clamp(p.fb, 0, 0.97), mixT = clamp(p.mix, 0, 1), modT = clamp(p.mod, 0, 1);
    const ppT = p.pp ? 1 : 0;
    this.toneS += (p.tone - this.toneS) * 0.2;
    const fc = 800 * Math.pow(15, clamp(this.toneS, 0, 1));
    const aLP = 1 - Math.exp(-TWO_PI * fc / sr);
    // wobble: slow sines + smoothed random, evaluated at block end and interpolated linearly across the block
    this.rCnt -= n;
    if (this.rCnt <= 0) { this.rCnt = (0.18 * sr) | 0; this.rAt = this.rnd(); this.rBt = this.rnd(); }
    const ar = smoothCoef(0.12, sr, n);
    this.rA += (this.rAt - this.rA) * ar; this.rB += (this.rBt - this.rB) * ar;
    this.ph1 = (this.ph1 + 0.55 * n / sr) % 1; this.ph2 = (this.ph2 + 1.93 * n / sr) % 1;
    this.ph3 = (this.ph3 + 0.47 * n / sr) % 1; this.ph4 = (this.ph4 + 2.31 * n / sr) % 1;
    const wLe = 0.6 * Math.sin(TWO_PI * this.ph1) + 0.22 * Math.sin(TWO_PI * this.ph2) + 0.5 * this.rA;
    const wRe = 0.6 * Math.sin(TWO_PI * this.ph3) + 0.22 * Math.sin(TWO_PI * this.ph4) + 0.5 * this.rB;
    const wLs = this.wL, wRs = this.wR;
    const dwL = (wLe - wLs) / n, dwR = (wRe - wRs) / n;
    this.wL = wLe; this.wR = wRe;
    const wobMax = 0.004 * sr;

    let w = this.w, dS = this.dS, fbS = this.fbS, mixS = this.mixS, modS = this.modS, ppS = this.ppS;
    let lpL = this.lpL, lpR = this.lpR;
    let dcxL = this.dcxL, dcyL = this.dcyL, dcxR = this.dcxR, dcyR = this.dcyR;
    const dcR = this.dcR, aT = this.aT, aP = this.aP;
    let wl = wLs, wr = wRs;
    for (let i = 0; i < n; i++) {
      let stp = (dT - dS) * aT;
      if (stp > 0.5) stp = 0.5; else if (stp < -0.5) stp = -0.5; // tape-like glide, bounded pitch excursion
      dS += stp;
      fbS += (fbT - fbS) * aP; mixS += (mixT - mixS) * aP; modS += (modT - modS) * aP; ppS += (ppT - ppS) * aP;
      wl += dwL; wr += dwR;
      const wob = modS * Math.min(wobMax, 0.25 * dS);
      const rf = 1 + 0.02 * (1 - ppS);
      let dl = dS + wl * wob;
      let dr = dS * rf + wr * wob;
      if (dl < 3) dl = 3; else if (dl > this.maxD + wobMax) dl = this.maxD + wobMax;
      if (dr < 3) dr = 3; else if (dr > this.maxD * 1.03 + wobMax) dr = this.maxD * 1.03 + wobMax;
      const yl = hermite(bufL, mask, w - dl);
      const yr = hermite(bufR, mask, w - dr);
      // feedback conditioning: tone lowpass -> soft saturation -> DC block
      lpL += aLP * (yl - lpL); lpR += aLP * (yr - lpR);
      lpL = fl(lpL); lpR = fl(lpR);
      const sL = fastTanh(lpL), sR = fastTanh(lpR);
      const hL = sL - dcxL + dcR * dcyL; dcxL = sL; dcyL = fl(hL);
      const hR = sR - dcxR + dcR * dcyR; dcxR = sR; dcyR = fl(hR);
      // routing: normal = each line feeds itself, ping-pong = lines feed each other
      const fL = (1 - ppS) * hL + ppS * hR;
      const fR = (1 - ppS) * hR + ppS * hL;
      const x = inp[i];
      bufL[w & mask] = x + fbS * fL;
      bufR[w & mask] = x * (1 - ppS) + fbS * fR;
      w = (w + 1) & 0x3fffffff;
      const wetG = Math.sin(mixS * 1.5707963), dryG = Math.cos(mixS * 1.5707963);
      oL[i] = dryG * x + wetG * yl;
      oR[i] = dryG * x + wetG * yr;
    }
    this.w = w; this.dS = dS; this.fbS = fbS; this.mixS = mixS; this.modS = modS; this.ppS = ppS;
    this.lpL = lpL; this.lpR = lpR; this.dcxL = dcxL; this.dcyL = dcyL; this.dcxR = dcxR; this.dcyR = dcyR;
    if (!(oL[n - 1] + oR[n - 1] === oL[n - 1] + oR[n - 1])) this.panic();
  }
}

// =====================================================================================================
// REVERB  (8-line FDN, Hadamard feedback, modulated lines, input diffusion, pre-delay)
// =====================================================================================================
const FDN_BASE = [1433, 1601, 1873, 2179, 2447, 2713, 3067, 3407]; // samples @48k, mutually (nearly) prime
const AP_L = [113, 163, 233, 337];
const AP_R = [127, 181, 251, 353];
const LFO_RATES = [0.23, 0.31, 0.43, 0.53, 0.61, 0.71, 0.83, 0.97];
const SIGN_IN = [1, -1, 1, 1, -1, 1, -1, -1];
const SIGN_L = [1, 1, -1, -1, 1, 1, -1, -1];
const SIGN_R = [1, -1, 1, -1, -1, 1, -1, 1];

class Reverb extends Base {
  init() {
    const sr = this.sr, s = sr / 48000;
    this.base = FDN_BASE.map((b) => b * s);
    this.bufs = []; this.masks = new Int32Array(8);
    for (let k = 0; k < 8; k++) {
      const sz = pow2ceil(Math.ceil(this.base[k] * 1.8 + 0.004 * sr + 16));
      this.bufs.push(new Float32Array(sz)); this.masks[k] = sz - 1;
    }
    this.w = 0;
    this.lp = new Float64Array(8);
    this.g = new Float64Array(8);
    this.z = new Float64Array(8);
    this.lenS = new Float64Array(8); this.lenE = new Float64Array(8);
    this.lfoPh = new Float64Array(8);
    for (let k = 0; k < 8; k++) this.lfoPh[k] = (k * 0.37) % 1;
    this.lfoS = new Float64Array(8); this.lfoE = new Float64Array(8);
    // allpass chains
    const mk = (list) => list.map((d) => { const L = Math.max(2, Math.round(d * s)); return { buf: new Float32Array(L), i: 0, L }; });
    this.apL = mk(AP_L); this.apR = mk(AP_R);
    // predelay
    this.preSize = pow2ceil(Math.ceil(0.27 * sr) + 8);
    this.preMask = this.preSize - 1;
    this.preL = new Float32Array(this.preSize); this.preR = new Float32Array(this.preSize);
    this.pw = 0;
    this.pdS = this.p.pre * sr;
    this.scaleS = 0.25 + 1.5 * this.p.size;
    this.lrt = Math.log(this.rtFor(this.p.decay));
    this.dampS = this.p.damp; this.mixS = this.p.mix; this.modS = this.p.mod;
    this.frz = this.p.decay >= 0.995 ? 1 : 0;
    this.inS = 1 - this.frz;
    this.dcxL = 0; this.dcyL = 0; this.dcxR = 0; this.dcyR = 0;
    this.dcR = 1 - TWO_PI * 15 / sr;
    this.first = true;
    this.aPd = smoothCoef(0.08, sr);
    this.aMix = smoothCoef(0.02, sr);
    this.aIn = smoothCoef(0.03, sr);
    this.initLens();
  }
  rtFor(d) { return d >= 0.995 ? 100000 : 0.3 * Math.pow(20 / 0.3, d); }
  initLens() {
    for (let k = 0; k < 8; k++) this.lenE[k] = this.base[k] * this.scaleS;
  }
  panic() {
    for (const b of this.bufs) b.fill(0);
    for (const a of this.apL) a.buf.fill(0);
    for (const a of this.apR) a.buf.fill(0);
    this.preL.fill(0); this.preR.fill(0);
    this.lp.fill(0);
    this.dcxL = this.dcyL = this.dcxR = this.dcyR = 0;
  }
  process(ins, outs, n) {
    const sr = this.sr, p = this.p;
    const inL = ins[0], inR = this.conn[1] ? ins[1] : ins[0];
    const oL = outs[0], oR = outs[1];
    const bufs = this.bufs, masks = this.masks, lp = this.lp, g = this.g, z = this.z;
    const lenS = this.lenS, lenE = this.lenE, lfoS = this.lfoS, lfoE = this.lfoE, lfoPh = this.lfoPh;
    // ---- block-rate parameter smoothing
    const scaleT = 0.25 + 1.5 * clamp(p.size, 0, 1);
    this.scaleS += (scaleT - this.scaleS) * smoothCoef(0.4, sr, n);
    const freezeT = p.decay >= 0.995 ? 1 : 0;
    this.frz += (freezeT - this.frz) * smoothCoef(0.25, sr, n);
    const rtT = this.rtFor(clamp(p.decay, 0, 1));
    this.lrt += (Math.log(rtT) - this.lrt) * smoothCoef(0.15, sr, n);
    const rt = Math.exp(this.lrt);
    this.dampS += (clamp(p.damp, 0, 1) - this.dampS) * smoothCoef(0.05, sr, n);
    this.modS += (clamp(p.mod, 0, 1) - this.modS) * smoothCoef(0.05, sr, n);
    const inT = 1 - freezeT;
    const fcDamp = 16000 * Math.pow(1200 / 16000, this.dampS);
    let ad = 1 - Math.exp(-TWO_PI * fcDamp / sr);
    ad = ad + (1 - ad) * this.frz; // frozen tail: no damping loss
    const modDepth = this.modS * 0.0012 * sr;
    const pdT = clamp(p.pre, 0, 0.25) * sr;
    // line lengths: start/end of this block, LFOs likewise
    for (let k = 0; k < 8; k++) {
      lenS[k] = lenE[k];
      lenE[k] = this.base[k] * this.scaleS;
      lfoS[k] = Math.sin(TWO_PI * lfoPh[k]);
      lfoPh[k] = (lfoPh[k] + LFO_RATES[k] * n / sr) % 1;
      lfoE[k] = Math.sin(TWO_PI * lfoPh[k]);
      const lm = 0.5 * (lenS[k] + lenE[k]);
      g[k] = Math.pow(10, -3 * lm / (sr * rt * (freezeT ? 1 : 1.15)));
    }
    const invN = 1 / n;
    const preL = this.preL, preR = this.preR, preMask = this.preMask;
    let pw = this.pw, pdS = this.pdS, mixS = this.mixS, inS = this.inS, w = this.w;
    const mixT = clamp(p.mix, 0, 1);
    const aPd = this.aPd, aMix = this.aMix, aIn = this.aIn, dcR = this.dcR;
    let dcxL = this.dcxL, dcyL = this.dcyL, dcxR = this.dcxR, dcyR = this.dcyR;
    // wet level: compensate partially for long decays (steady-state buildup)
    const wetG = 1.4 * Math.pow(Math.min(rt, 30) / 3, -0.3);
    const apL = this.apL, apR = this.apR;
    const t = 0.35355339059327373;
    // DC-blocked inputs
    let ixL = this.ixL || 0, iyL = this.iyL || 0, ixR = this.ixR || 0, iyR = this.iyR || 0;
    for (let i = 0; i < n; i++) {
      pdS += (pdT - pdS) * aPd;
      mixS += (mixT - mixS) * aMix;
      inS += (inT - inS) * aIn;
      const xl0 = inL[i], xr0 = inR[i];
      // input DC blocker
      const xl = xl0 - ixL + 0.9995 * iyL; ixL = xl0; iyL = fl(xl);
      const xr = xr0 - ixR + 0.9995 * iyR; ixR = xr0; iyR = fl(xr);
      // predelay (linear interpolation, smooth slewing)
      preL[pw & preMask] = xl; preR[pw & preMask] = xr;
      const rp = pw - pdS;
      const ri = Math.floor(rp), rf = rp - ri;
      const pl = preL[ri & preMask] * (1 - rf) + preL[(ri + 1) & preMask] * rf;
      const pr = preR[ri & preMask] * (1 - rf) + preR[(ri + 1) & preMask] * rf;
      pw = (pw + 1) & 0x3fffffff;
      // input diffusion
      let dL = pl * inS, dR = pr * inS;
      for (let a = 0; a < 4; a++) {
        const A = apL[a];
        const zz = A.buf[A.i];
        const yy = zz - 0.6 * dL;
        A.buf[A.i] = dL + 0.6 * yy;
        if (++A.i >= A.L) A.i = 0;
        dL = yy;
        const B = apR[a];
        const zb = B.buf[B.i];
        const yb = zb - 0.6 * dR;
        B.buf[B.i] = dR + 0.6 * yb;
        if (++B.i >= B.L) B.i = 0;
        dR = yb;
      }
      // read + damp the 8 lines
      const f = i * invN;
      let outL = 0, outR = 0;
      for (let k = 0; k < 8; k++) {
        const len = lenS[k] + (lenE[k] - lenS[k]) * f;
        const lfo = lfoS[k] + (lfoE[k] - lfoS[k]) * f;
        const y = hermite(bufs[k], masks[k], w - (len + lfo * modDepth));
        const l = lp[k] + ad * (y - lp[k]);
        lp[k] = fl(l);
        const zk = l * g[k];
        z[k] = zk;
        outL += SIGN_L[k] * zk;
        outR += SIGN_R[k] * zk;
      }
      // fast Walsh-Hadamard transform (in place on z)
      for (let h = 1; h < 8; h <<= 1) {
        for (let a = 0; a < 8; a += h << 1) {
          for (let b = a; b < a + h; b++) {
            const u = z[b], v = z[b + h];
            z[b] = u + v; z[b + h] = u - v;
          }
        }
      }
      for (let k = 0; k < 8; k++) {
        const inj = (k & 1 ? dR : dL) * SIGN_IN[k] * 0.5;
        const v = z[k] * t + inj;
        bufs[k][w & masks[k]] = fl(softClip(v));
      }
      w = (w + 1) & 0x3fffffff;
      // wet output with DC blocker
      const wl = softClip(outL * 0.375 * wetG) * 1.3333333, wr = softClip(outR * 0.375 * wetG) * 1.3333333; // linear below ~1.0, bounded ~1.33
      const hl = wl - dcxL + dcR * dcyL; dcxL = wl; dcyL = fl(hl);
      const hr = wr - dcxR + dcR * dcyR; dcxR = wr; dcyR = fl(hr);
      const wg = Math.sin(mixS * 1.5707963), dg = Math.cos(mixS * 1.5707963);
      oL[i] = dg * xl0 + wg * hl;
      oR[i] = dg * xr0 + wg * hr;
    }
    this.pw = pw; this.pdS = pdS; this.mixS = mixS; this.inS = inS; this.w = w;
    this.dcxL = dcxL; this.dcyL = dcyL; this.dcxR = dcxR; this.dcyR = dcyR;
    this.ixL = ixL; this.iyL = iyL; this.ixR = ixR; this.iyR = iyR;
    if (!(oL[n - 1] + oR[n - 1] === oL[n - 1] + oR[n - 1])) { this.panic(); this.ixL = this.iyL = this.ixR = this.iyR = 0; }
  }
}

// =====================================================================================================
// CHORUS / ENSEMBLE / FLANGER
// =====================================================================================================
const ENS_C = [1, Math.cos(TWO_PI / 3), Math.cos(2 * TWO_PI / 3)];
const ENS_S = [0, Math.sin(TWO_PI / 3), Math.sin(2 * TWO_PI / 3)];

class Chorus extends Base {
  init() {
    const sr = this.sr;
    this.size = pow2ceil(Math.ceil(0.06 * sr));
    this.mask = this.size - 1;
    this.bufL = new Float32Array(this.size); this.bufR = new Float32Array(this.size);
    this.w = 0;
    this.ph = 0; this.phf = 0.25;
    this.rateS = this.p.rate; this.depthS = this.p.depth; this.mixS = this.p.mix;
    this.fbS = 0;
    this.mode = this.p.mode | 0; this.prev = this.mode; this.fade = 1;
    this.lpL = 0; this.lpR = 0; this.lpL1 = 0; this.lpR1 = 0;
    this.aWet = 1 - Math.exp(-TWO_PI * 9000 / sr);
    this.aP = smoothCoef(0.03, sr);
    this.aFade = 1 / (0.03 * sr);
    this.flL = 0; this.flR = 0; this.flOK = false;
    this.v0 = 0; this.v1 = 0; // voice output registers
    this.msr = sr / 1000;
  }
  panic() { this.bufL.fill(0); this.bufR.fill(0); this.lpL = this.lpR = this.lpL1 = this.lpR1 = 0; this.flL = this.flR = 0; }
  // computes wet for given mode into this.v0 (L), this.v1 (R)
  voice(mode, s, c, sf, cf, depth, bufL, bufR, mask, w) {
    const msr = this.msr;
    if (mode === 0) {
      const sweep = depth * 5.5;
      const dl = (17.5 + sweep * s) * msr, dr = (17.5 - sweep * s) * msr;
      const a = hermite(bufL, mask, w - dl), b = hermite(bufR, mask, w - dr);
      this.lpL += this.aWet * (a - this.lpL); this.lpR += this.aWet * (b - this.lpR);
      this.lpL = fl(this.lpL); this.lpR = fl(this.lpR);
      this.v0 = this.lpL; this.v1 = this.lpR;
    } else if (mode === 1) {
      let a = 0, b = 0;
      const sl = depth * 3.0, fs = depth * 0.28;
      for (let k = 0; k < 3; k++) {
        const sv = s * ENS_C[k] + c * ENS_S[k];
        const fv = sf * ENS_C[k] + cf * ENS_S[k];
        const m = sl * sv + fs * fv;
        a += hermite(bufL, mask, w - (9.5 + m) * msr);
        b += hermite(bufR, mask, w - (9.5 - m) * msr);
      }
      a *= 0.6; b *= 0.6;
      this.lpL1 += this.aWet * (a - this.lpL1); this.lpR1 += this.aWet * (b - this.lpR1);
      this.lpL1 = fl(this.lpL1); this.lpR1 = fl(this.lpR1);
      this.v0 = this.lpL1; this.v1 = this.lpR1;
    } else {
      const dmax = 0.55 + 5.45 * depth, lr = Math.log(dmax / 0.5);
      const uL = 0.5 + 0.5 * s, uR = 0.5 + 0.5 * c;
      const dl = 0.5 * Math.exp(uL * lr) * msr, dr = 0.5 * Math.exp(uR * lr) * msr;
      this.flOK = true;
      this.flL = hermite(bufL, mask, w - dl); this.flR = hermite(bufR, mask, w - dr);
      this.v0 = this.flL; this.v1 = this.flR;
    }
  }
  process(ins, outs, n) {
    const sr = this.sr, p = this.p;
    const inp = ins[0], oL = outs[0], oR = outs[1];
    const bufL = this.bufL, bufR = this.bufR, mask = this.mask;
    const mode = clamp(p.mode | 0, 0, 2);
    if (mode !== this.mode) { this.prev = this.mode; this.mode = mode; this.fade = 0; }
    const rateT = clamp(p.rate, 0.05, 8), depthT = clamp(p.depth, 0, 1), mixT = clamp(p.mix, 0, 1);
    const fbT = mode === 2 ? 0.5 : 0;
    const aP = this.aP, aFade = this.aFade;
    let w = this.w, ph = this.ph, phf = this.phf, rateS = this.rateS, depthS = this.depthS, mixS = this.mixS, fbS = this.fbS, fade = this.fade;
    const cur = this.mode, prev = this.prev;
    for (let i = 0; i < n; i++) {
      rateS += (rateT - rateS) * aP; depthS += (depthT - depthS) * aP; mixS += (mixT - mixS) * aP;
      fbS += (fbT - fbS) * aP;
      ph += rateS / sr; if (ph >= 1) ph -= 1;
      phf += 5.6 / sr; if (phf >= 1) phf -= 1;
      const a = TWO_PI * ph;
      const s = Math.sin(a), c = Math.cos(a);
      let sf = 0, cf = 0;
      if (cur === 1 || (fade < 1 && prev === 1)) { const b = TWO_PI * phf; sf = Math.sin(b); cf = Math.cos(b); }
      let flL = 0, flR = 0;
      this.flL = 0; this.flR = 0; this.flOK = false;
      this.voice(cur, s, c, sf, cf, depthS, bufL, bufR, mask, w);
      let wl = this.v0, wr = this.v1;
      if (fade < 1) {
        this.voice(prev, s, c, sf, cf, depthS, bufL, bufR, mask, w);
        // equal-power crossfade
        const gA = Math.sin(fade * 1.5707963), gB = Math.cos(fade * 1.5707963);
        wl = wl * gA + this.v0 * gB; wr = wr * gA + this.v1 * gB;
        fade += aFade; if (fade > 1) fade = 1;
      }
      if (!this.flOK && fbS > 1e-3) this.voice(2, s, c, sf, cf, depthS, bufL, bufR, mask, w); // keep feedback tail alive while it fades out
      flL = this.flL; flR = this.flR;
      const x = inp[i];
      bufL[w & mask] = x + fbS * flL;
      bufR[w & mask] = x + fbS * flR;
      w = (w + 1) & 0x3fffffff;
      const dry = Math.cos(mixS * 1.5707963), wet = Math.sin(mixS * 1.5707963);
      oL[i] = dry * x + wet * wl;
      oR[i] = dry * x + wet * wr;
    }
    this.w = w; this.ph = ph; this.phf = phf; this.rateS = rateS; this.depthS = depthS; this.mixS = mixS; this.fbS = fbS; this.fade = fade;
    if (!(oL[n - 1] + oR[n - 1] === oL[n - 1] + oR[n - 1])) { this.panic(); this.fbS = 0; }
  }
}

// =====================================================================================================
// DISTORTION
// =====================================================================================================
const HB_TAPS = 24; // odd taps per half (n = -23..23 step 2)
const HB = (() => {
  const bessel0 = (x) => { let s = 1, t = 1; for (let k = 1; k < 40; k++) { t *= (x / (2 * k)) * (x / (2 * k)); s += t; } return s; };
  const beta = 8, M = 24, i0b = bessel0(beta);
  const h = new Float64Array(HB_TAPS);
  let sum = 0.5; // center tap
  for (let mi = 0; mi < HB_TAPS; mi++) {
    const nn = 2 * mi - 23; // odd, -23..23
    const an = Math.abs(nn);
    const win = bessel0(beta * Math.sqrt(1 - (an / M) * (an / M))) / i0b;
    h[mi] = (Math.sin(Math.PI * nn / 2) / (Math.PI * nn)) * win;
    sum += h[mi];
  }
  const sc = 1 / sum;
  for (let mi = 0; mi < HB_TAPS; mi++) h[mi] *= sc;
  return { h, c: 0.5 * sc };
})();
const LAT = 24;

class Dist extends Base {
  init() {
    const sr = this.sr;
    this.xb = new Float64Array(LAT + BS);
    this.yH = 47;
    this.yb = new Float64Array(this.yH + 2 * BS);
    this.drS = this.p.drive; this.mixS = this.p.mix; this.lvS = this.p.level; this.toneS = this.p.tone;
    this.type = this.p.type | 0; this.prevT = this.type; this.tf = 1;
    this.ic1 = 0; this.ic2 = 0;
    this.dcx = 0; this.dcy = 0; this.dcR = 1 - TWO_PI * 20 / sr;
    this.hold = 0; this.cph = 0;
    this.aD = smoothCoef(0.01, sr);
    this.aM = smoothCoef(0.01, sr);
    this.aTf = 1 / (0.012 * sr);
    this.a1 = 0; this.a2 = 0; this.a3 = 0;
  }
  panic() { this.xb.fill(0); this.yb.fill(0); this.ic1 = this.ic2 = 0; this.dcx = this.dcy = 0; }
  process(ins, outs, n) {
    const sr = this.sr, p = this.p;
    const inp = ins[0], cvIn = ins[1], out = outs[0];
    const xb = this.xb, yb = this.yb, yH = this.yH, hh = HB.h, hc = HB.c;
    const type = clamp(p.type | 0, 0, 3);
    if (type !== this.type) { this.prevT = this.type; this.type = type; this.tf = 0; }
    const cur = this.type, prev = this.prevT;
    // ---- history shift + new block into xb
    xb.copyWithin(0, n, n + LAT);
    for (let i = 0; i < n; i++) xb[LAT + i] = inp[i];
    yb.copyWithin(0, 2 * n, 2 * n + yH);
    // ---- tone filter coefficients (block rate)
    this.toneS += (clamp(p.tone, 0, 1) - this.toneS) * smoothCoef(0.03, sr, n);
    const fc = Math.min(1200 * Math.pow(15, this.toneS), sr * 0.45);
    const gg = Math.tan(Math.PI * fc / sr), kk = 1.4142;
    const a1 = 1 / (1 + gg * (gg + kk)), a2 = gg * a1, a3 = gg * a2;
    const byp = clamp((this.toneS - 0.96) / 0.04, 0, 1);
    const hasCv = this.conn[1];
    const pdT = p.drive;
    let drS = this.drS, mixS = this.mixS, lvS = this.lvS, tf = this.tf;
    let ic1 = this.ic1, ic2 = this.ic2, dcx = this.dcx, dcy = this.dcy;
    const aD = this.aD, aM = this.aM, aTf = this.aTf, dcR = this.dcR;
    const mixT = clamp(p.mix, 0, 1), lvT = clamp(p.level, 0, 1);
    let hold = this.hold, cph = this.cph;
    const lnRatio = Math.log(2000 / sr);
    // ---- phase 1: drive-dependent upsampled nonlinearity
    // (wet is computed per sample, collected in out[] then post-filtered in the same loop)
    for (let i = 0; i < n; i++) {
      drS += (clamp(pdT + (hasCv ? cvIn[i] : 0), 0, 1) - drS) * aD;
      mixS += (mixT - mixS) * aM; lvS += (lvT - lvS) * aM;
      const dr = drS;
      const g = Math.exp(0.230258509 * (2 + 34 * dr * Math.sqrt(dr)));
      const pi = LAT + i;
      // upsample: even = delayed sample, odd = FIR
      let odd = 0;
      for (let m = 0; m < HB_TAPS; m++) odd += hh[m] * xb[pi - m];
      odd *= 2;
      const e = xb[pi - 12];
      // nonlinearity at 2x for the active type(s)
      const t0 = this.nl(cur, e, g, dr), t1 = this.nl(cur, odd, g, dr);
      let y0 = t0, y1 = t1;
      let wetCrush = 0;
      // crush operates at 1x on delayed signal
      {
        const fs = Math.exp(Math.pow(dr, 1.2) * lnRatio) ; // fraction of sr
        cph += fs;
        if (cph >= 1) { cph -= 1; const bits = 16 - 12 * Math.pow(dr, 0.8); const lev = Math.exp((bits - 1) * 0.6931472); hold = Math.round(xb[i] * lev) / lev; }
        wetCrush = hold;
      }
      const tfu = tf;
      if (tf < 1) {
        const a = tf, b = 1 - tf;
        y0 = y0 * a + this.nl(prev, e, g, dr) * b;
        y1 = y1 * a + this.nl(prev, odd, g, dr) * b;
        tf += aTf; if (tf > 1) tf = 1;
      }
      const base = yH + 2 * i;
      yb[base] = y0; yb[base + 1] = y1;
      // downsample
      let acc = hc * yb[base - 24];
      for (let m = 0; m < HB_TAPS; m++) acc += hh[m] * yb[base - 1 - 2 * m];
      // crush path joins linearly (acc already carries the crossfade weights of the other types)
      let wet = acc;
      if (cur === 3) wet += wetCrush * tfu;
      else if (prev === 3 && tfu < 1) wet += wetCrush * (1 - tfu);
      // DC blocker
      const dcOut = wet - dcx + dcR * dcy; dcx = wet; dcy = fl(dcOut);
      // tone SVF lowpass
      const v3 = dcOut - ic2;
      const v1 = a1 * ic1 + a2 * v3;
      const v2 = ic2 + a2 * ic1 + a3 * v3;
      ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2;
      ic1 = fl(ic1); ic2 = fl(ic2);
      const tonal = v2 + (dcOut - v2) * byp;
      out[i] = xb[i] * (1 - mixS) + tonal * mixS * (lvS * 1.4285714);
    }
    this.drS = drS; this.mixS = mixS; this.lvS = lvS; this.tf = tf;
    this.ic1 = ic1; this.ic2 = ic2; this.dcx = dcx; this.dcy = dcy; this.hold = hold; this.cph = cph;
    if (!(out[n - 1] === out[n - 1])) this.panic();
  }
  // static waveshapers (type 3 handled separately; returns 0 for it so the sum path stays valid)
  nl(type, u, g, dr) {
    switch (type) {
      case 0: {
        const b = 0.3, tb = 0.2913126124515909; // tanh(0.3)
        return (Math.tanh(g * u + b) - tb) * 0.4 / Math.tanh(0.4 * g);
      }
      case 1: {
        const y = g * u;
        const c = y > 1 ? 1 : y < -1 ? -1 : y;
        return c * 0.4 / Math.min(1, 0.4 * g);
      }
      case 2: return 0.55 * (Math.sin(1.3 * g * u + 0.4) - 0.3894183423086505);
      default: return 0;
    }
  }
}

export const FX = { delay: Delay, reverb: Reverb, chorus: Chorus, dist: Dist };
