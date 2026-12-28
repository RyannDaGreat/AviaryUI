/**
 * The rack engine: runs a whole patch, block by block, inside one AudioWorkletProcessor (or in Node for offline renders).
 *
 * Each module instance owns one Float32Array per output. A cable makes the input read the source's output array directly
 * (one cable per input, any number per output). Modules run in dependency order; a feedback loop reads the previous
 * block of the module it loops through (one block of delay, BLOCK samples).
 *
 * DSP contract (see registry.js for the module definition): `new def.dsp(sampleRate)`, then every block
 * `dsp.process(n, inp, out, p, ctx)`; optional `dsp.ui()` returns a small structured-clonable object for the panel
 * display (called about UI_RATE times a second); optional `dsp.message(data)` receives UI events (keyboard notes).
 */
import {MODULES} from "./registry.js";

export const BLOCK = 128;  // Web Audio's render quantum
const PARAM_SMOOTH_SECONDS = 0.015;  // knob moves glide this fast: no zipper noise, still feels immediate
const UI_RATE = 30;  // display frames per second: smooth to the eye, cheap to post

/**
 * Pure function. Orders module ids so each module comes after the modules feeding it; modules in a cycle keep their
 * patch order as far as possible (the loop then reads one block late).
 *
 * Args:
 *     ids (string[]): Module ids in patch order
 *     cables ({from: {m: string}, to: {m: string}}[]): Connections
 *
 * Returns:
 *     string[]
 *
 * Examples:
 *     >>> topoOrder(["out", "vco"], [{from: {m: "vco"}, to: {m: "out"}}])
 *     ["vco", "out"]
 *     >>> topoOrder(["a", "b"], [{from: {m: "a"}, to: {m: "b"}}, {from: {m: "b"}, to: {m: "a"}}])
 *     ["b", "a"]
 */
export function topoOrder(ids, cables) {
  const feeds = new Map(ids.map(id => [id, new Set()]));
  for (const c of cables) if (feeds.has(c.to.m) && feeds.has(c.from.m) && c.from.m !== c.to.m) feeds.get(c.to.m).add(c.from.m);
  const order = [], state = new Map();  // 1 = visiting, 2 = done
  const visit = id => {
    if (state.get(id)) return;  // done, or on the current path (a cycle): break it here
    state.set(id, 1);
    for (const src of feeds.get(id)) visit(src);
    state.set(id, 2);
    order.push(id);
  };
  ids.forEach(visit);
  return order;
}

/**
 * Pure function. Whether a block holds a NaN or infinity (an unstable module).
 *
 * @example hasNonFinite(new Float32Array([0, 1])) // false
 * @example hasNonFinite(new Float32Array([0, NaN])) // true
 */
function hasNonFinite(buf) {
  for (let i = 0; i < buf.length; i++) if (!Number.isFinite(buf[i])) return true;
  return false;
}

/** One running module: its definition, DSP object, parameter values and port buffers. */
class Instance {
  constructor(id, def, params, sampleRate) {
    this.id = id; this.def = def; this.sr = sampleRate;
    this.dsp = new def.dsp(sampleRate);
    this.target = {}; this.p = {};
    for (const param of def.params) {
      const value = params?.[param.id] ?? param.def;
      this.target[param.id] = value; this.p[param.id] = value;
    }
    const glides = param => (param.kind === "knob" || param.kind === "slider") && param.smooth !== false;
    this.smooth = def.params.filter(glides).map(param => param.id);
    this.instant = def.params.filter(param => !glides(param)).map(param => param.id);
    this.out = Object.fromEntries(def.outputs.map(port => [port.id, new Float32Array(BLOCK)]));
    this.inp = {}; this.connected = {};
  }
  /** Command. Rebuild the DSP object after it produced NaN, keeping the parameters. */
  restart() { this.dsp = new this.def.dsp(this.sr); for (const buf of Object.values(this.out)) buf.fill(0); }
}

export class Rack {
  /** @param {number} sampleRate */
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.instances = new Map();
    this.order = [];
    this.zero = new Float32Array(BLOCK);
    this.master = {left: new Float32Array(BLOCK), right: new Float32Array(BLOCK)};
    this.time = 0;  // samples rendered
    this.smoothK = 1 - Math.exp(-BLOCK / (PARAM_SMOOTH_SECONDS * sampleRate));
    this.uiEvery = Math.max(1, Math.round(sampleRate / BLOCK / UI_RATE));
    this.blocks = 0;
    this.events = [];  // engine notices for the UI (a module restarted after NaN)
  }

  /**
   * Command. Make the running patch match `patch` ({modules: [{id, type, params}], cables: [{from: {m, p}, to: {m, p}}]}).
   * Modules that keep their id and type keep their DSP state (oscillator phase, reverb tail); their parameters jump to
   * the new values.
   */
  setPatch(patch) {
    const next = new Map();
    for (const m of patch.modules) {
      const def = MODULES[m.type];
      if (!def) throw new Error(`Unknown module type "${m.type}"`);
      let inst = this.instances.get(m.id);
      if (!inst || inst.def !== def) inst = new Instance(m.id, def, m.params, this.sr);
      else for (const param of def.params) inst.target[param.id] = m.params?.[param.id] ?? param.def;
      next.set(m.id, inst);
    }
    for (const inst of next.values()) {
      inst.inp = {}; inst.connected = {};
      for (const port of inst.def.inputs) { inst.inp[port.id] = this.zero; inst.connected[port.id] = false; }
    }
    for (const c of patch.cables) {
      const src = next.get(c.from.m), dst = next.get(c.to.m);
      if (!src || !dst || !src.out[c.from.p] || !(c.to.p in dst.inp)) throw new Error(`Bad cable ${c.from.m}.${c.from.p} -> ${c.to.m}.${c.to.p}`);
      dst.inp[c.to.p] = src.out[c.from.p]; dst.connected[c.to.p] = true;
    }
    this.instances = next;
    this.order = topoOrder([...next.keys()], patch.cables).map(id => next.get(id));
  }

  /** Command. Set one parameter's target (knobs glide to it). */
  setParam(id, key, value) {
    const inst = this.instances.get(id);
    if (inst && key in inst.target) inst.target[key] = value;
  }

  /** Command. Pass a UI event (a key press on a keyboard module) to a module's DSP. */
  message(id, data) { this.instances.get(id)?.dsp.message?.(data); }

  /** Command. Render one block into this.master.left/right. */
  process() {
    const {left, right} = this.master;
    left.fill(0); right.fill(0);
    const ctx = {sampleRate: this.sr, master: this.master, time: this.time, connected: null};
    for (const inst of this.order) {
      for (const key of inst.instant) inst.p[key] = inst.target[key];
      for (const key of inst.smooth) {
        const d = inst.target[key] - inst.p[key];
        inst.p[key] = Math.abs(d) < 1e-6 ? inst.target[key] : inst.p[key] + d * this.smoothK;
      }
      ctx.connected = inst.connected;
      inst.dsp.process(BLOCK, inst.inp, inst.out, inst.p, ctx);
      for (const buf of Object.values(inst.out)) {
        if (hasNonFinite(buf)) { inst.restart(); this.events.push({kind: "restart", id: inst.id}); break; }
      }
    }
    for (let i = 0; i < BLOCK; i++) if (!Number.isFinite(left[i]) || !Number.isFinite(right[i])) { left.fill(0); right.fill(0); break; }
    this.time += BLOCK;
    this.blocks++;
  }

  /** Query. Whether this block is due a display frame. */
  uiDue() { return this.blocks % this.uiEvery === 0; }

  /** Query. Display payloads of every module that has one, by module id; also drains engine notices. */
  uiFrame() {
    const frames = {};
    for (const inst of this.order) if (inst.dsp.ui) frames[inst.id] = inst.dsp.ui(inst.p);
    const events = this.events; this.events = [];
    return {frames, events};
  }
}
