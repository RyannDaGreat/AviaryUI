// Core DSP contract shared by every module. Pure JS: runs inside an AudioWorklet, on the
// main thread (ScriptProcessor fallback on insecure origins) and in Node (offline tests).
//
// CONTRACT FOR A DSP MODULE CLASS
//   class MyMod extends Base {
//     init()                         // optional: allocate state. this.sr, this.p (params), this.conn are ready.
//     onParam(k, v)                  // optional: called after this.p[k] = v (also during construction? no: only on change)
//     process(ins, outs, n)          // n is always BS (128). ins[i]/outs[i] are Float32Array(BS), indexed in the
//                                    // order of MODULES[type].inputs / .outputs. NEVER write to ins[i].
//                                    // You MUST write every sample of every outs[i].
//                                    // this.conn[i] === true when input i has a cable (else ins[i] is all zeros).
//     getState()                     // optional: small JSON-able object (or typed arrays) sent to the UI ~30x/s
//     panic()                        // optional: clear filter/delay memory (called after NaN blow-ups)
//   }
// Conventions: audio +-1, pitch CV in volts (1 V/oct, 0 V = C4 = 261.6256 Hz), gate 0/1, triggers are 1 pulses >= 2 ms.
// Rising edge threshold for gates/triggers: > 0.5 (hysteresis: falling when < 0.3 is fine).

export const BS = 128;
export const C4 = 261.6255653005986;
export const TWO_PI = Math.PI * 2;

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dbToLin = (db) => Math.pow(10, db / 20);
export const pitchToHz = (v) => C4 * Math.pow(2, v);
export function softClip(x) {
  const a = x < 0 ? -x : x;
  if (a < 0.75) return x;
  const y = 0.75 + 0.25 * Math.tanh((a - 0.75) / 0.25);
  return x < 0 ? -y : y;
}
// Cheap tanh-like saturator (rational approximation), good for |x| < ~4 then clamps.
export function fastTanh(x) {
  if (x < -3) return -1;
  if (x > 3) return 1;
  const x2 = x * x;
  return (x * (27 + x2)) / (27 + 9 * x2);
}
// Simple xorshift PRNG (deterministic per module if seeded, no Math.random dependence in loops).
export class Rng {
  constructor(seed = 0x9e3779b9) { this.s = (seed >>> 0) || 1; }
  next() { // 0..1
    let x = this.s;
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    this.s = x;
    return x / 4294967296;
  }
  bi() { return this.next() * 2 - 1; }
}

export class Base {
  constructor(eng, id, def, params) {
    this.eng = eng;
    this.id = id;
    this.def = def;
    this.sr = eng.sr;
    this.p = params;
    this.nIn = def.inputs.length;
    this.nOut = def.outputs.length;
    this.conn = new Array(this.nIn).fill(false);
    this.init();
  }
  init() {}
  setParam(k, v) { this.p[k] = v; this.onParam(k, v); }
  onParam() {}
  process() {}
  getState() { return null; }
  panic() {}
}
