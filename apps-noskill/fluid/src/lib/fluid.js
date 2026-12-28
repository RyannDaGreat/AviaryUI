import { Program, Double, createTarget, destroyTarget, testRenderable } from './gl.js';
import * as SH from './shaders.js';
import { hexToLinear, hexToRgb } from './params.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const absorb = (lin, k) => lin.map((c) => -Math.log(clamp(c, 0.03, 1)) * k);

export class FluidSim {
  constructor(canvas, params) {
    this.canvas = canvas;
    this.params = params;
    const gl = canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false,
      preserveDrawingBuffer: true, powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is not available in this browser or has been disabled.');
    this.gl = gl;
    gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('OES_texture_float_linear');
    for (const f of ['rgba16f', 'rg16f', 'r16f']) {
      if (!testRenderable(gl, f)) {
        throw new Error('This GPU/browser cannot render to floating-point textures (needed for the fluid solver).');
      }
    }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.rendererName = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';
    this.software = /swiftshader|llvmpipe|software/i.test(this.rendererName);
    this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);

    // big triangle
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.mrtFbo = gl.createFramebuffer();

    this.P = {};
    for (const k of Object.keys(SH)) this.P[k] = new Program(gl, SH[k], undefined, k);

    this.time = 0;
    this.frame = 0;
    this.paused = false;
    this.emitters = [];
    this.update = null; // scene script (sim, t, dt)
    this.aspect = 16 / 9;
    this.simW = this.simH = this.dyeW = this.dyeH = 0;
    this.hdr = null;
    this.bloom = [];
    this.rainbow = 0;
    this.build(params.res.sim, params.res.dye, 16 / 9);
    this.resizeCanvas();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onLost && this.onLost(); });
    canvas.addEventListener('webglcontextrestored', () => { this.onRestored && this.onRestored(); });
  }

  dims(long, aspect) {
    let w, h;
    if (aspect >= 1) { w = long; h = Math.round(long / aspect); } else { h = long; w = Math.round(long * aspect); }
    return [Math.max(16, w), Math.max(16, h)];
  }

  // (Re)allocate all simulation targets, resampling any existing content.
  build(simLong, dyeLong, aspect) {
    const gl = this.gl;
    simLong = clamp(simLong | 0, 32, Math.min(1024, this.maxTex));
    dyeLong = clamp(dyeLong | 0, 64, Math.min(4096, this.maxTex));
    const [sw, sh] = this.dims(simLong, aspect);
    const [dw, dh] = this.dims(dyeLong, aspect);
    const old = this.vel ? { vel: this.vel, ink: this.ink, glow: this.glow, solidSim: this.solidSim, solidDye: this.solidDye } : null;
    const nu = {
      vel: new Double(gl, sw, sh, 'rg16f'),
      velB: createTarget(gl, sw, sh, 'rg16f'),
      pres: new Double(gl, sw, sh, 'r16f'),
      div: createTarget(gl, sw, sh, 'r16f'),
      curlT: createTarget(gl, sw, sh, 'r16f'),
      ink: new Double(gl, dw, dh, 'rgba16f'),
      glow: new Double(gl, dw, dh, 'rgba16f'),
      hat: createTarget(gl, dw, dh, 'rgba16f'),
      solidSim: new Double(gl, sw, sh, 'r8', 'nearest'),
      solidDye: new Double(gl, dw, dh, 'r8'),
    };
    if (old) {
      this.blit(this.P.copy, nu.vel.read, { uTex: old.vel.read, uScale: 1 });
      this.blit(this.P.copy, nu.ink.read, { uTex: old.ink.read, uScale: 1 });
      this.blit(this.P.copy, nu.glow.read, { uTex: old.glow.read, uScale: 1 });
      this.blit(this.P.copy, nu.solidSim.read, { uTex: old.solidSim.read, uScale: 1 });
      this.blit(this.P.copy, nu.solidDye.read, { uTex: old.solidDye.read, uScale: 1 });
      old.vel.destroy(); old.ink.destroy(); old.glow.destroy(); old.solidSim.destroy(); old.solidDye.destroy();
      for (const k of ['velB', 'pres', 'div', 'curlT', 'hat']) { const t = this[k]; if (t.destroy) t.destroy(); else destroyTarget(gl, t); }
    }
    Object.assign(this, nu);
    this.simW = sw; this.simH = sh; this.dyeW = dw; this.dyeH = dh;
    this.aspect = aspect;
    this.simLong = simLong; this.dyeLong = dyeLong;
  }

  // ---------- drawing primitives ----------
  blit(prog, target, uniforms, blend = false) {
    const gl = this.gl;
    prog.use().set(uniforms);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(0, 0, target ? target.w : this.canvas.width, target ? target.h : this.canvas.height);
    if (blend) gl.enable(gl.BLEND); else gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  blitMRT(prog, tA, tB, uniforms) {
    const gl = this.gl;
    prog.use().set(uniforms);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mrtFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tA.tex, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, tB.tex, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, tA.w, tA.h);
    gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, null, 0);
  }

  // ---------- splatting (used by brushes, emitters and scenes) ----------
  splatInto(dbl, u) {
    const base = {
      uBase: dbl.read, uP0: [0, 0], uP1: [0, 0], uAspect: this.aspect, uRadius: 0.05, uHard: 0, uNoise: 0,
      uTime: this.time, uSwirl: 0, uClear: 0, uAdd: [0, 0, 0, 0], uTarget: [0, 0, 0, 0], uMix: [0, 0, 0, 0],
    };
    this.blit(this.P.splat, dbl.write, Object.assign(base, u));
    dbl.swap();
  }

  // tool: ink|dye|smoke|fire|glow|force|swirl|inflow|wall|eraser
  applyTool(tool, p0, p1, o = {}) {
    const dt60 = clamp((o.dt || 1 / 60) * 60, 0.2, 4);
    const radius = o.radius || 0.04;
    const flow = (o.flow == null ? 1 : o.flow) * dt60;
    const hard = o.hard || 0;
    const common = { uP0: p0, uP1: p1, uRadius: radius, uHard: hard };
    const col = o.color || [1, 1, 1];
    const noise = o.noise || 0;
    switch (tool) {
      case 'ink': {
        const a = absorb(col, (o.density == null ? 0.45 : o.density) * flow);
        this.splatInto(this.ink, { ...common, uAdd: [a[0], a[1], a[2], 0], uNoise: noise });
        break;
      }
      case 'dye': {
        const a = absorb(col, 1.6);
        const m = clamp(0.2 * flow, 0, 1);
        this.splatInto(this.ink, { ...common, uTarget: [a[0], a[1], a[2], 0], uMix: [m, m, m, 0], uNoise: noise });
        break;
      }
      case 'smoke':
        this.splatInto(this.ink, { ...common, uAdd: [0, 0, 0, 0.5 * flow], uNoise: noise });
        if (o.push) this.splatInto(this.vel, { ...common, uAdd: [o.push[0] * flow, o.push[1] * flow, 0, 0], uRadius: radius * 1.2, uHard: 0 });
        break;
      case 'fire':
        this.splatInto(this.glow, { ...common, uTarget: [0, 0, 0, 1.15], uMix: [0, 0, 0, clamp(0.4 * flow, 0, 1)], uNoise: o.noise == null ? 0.6 : noise });
        this.splatInto(this.vel, { ...common, uAdd: [(o.push ? o.push[0] : 0) * flow, (o.push ? o.push[1] : 0.12) * flow, 0, 0], uRadius: radius * 1.3, uHard: 0 });
        break;
      case 'glow':
        this.splatInto(this.glow, { ...common, uAdd: [col[0] * 0.8 * flow, col[1] * 0.8 * flow, col[2] * 0.8 * flow, 0], uNoise: noise });
        break;
      case 'force': {
        const v = o.vel || [0, 0];
        this.splatInto(this.vel, { ...common, uAdd: [v[0] * flow, v[1] * flow, 0, 0], uHard: 0 });
        break;
      }
      case 'stir': {
        const v = o.vel || [0, 0];
        const m = clamp(0.4 * (o.flow == null ? 1 : o.flow), 0.05, 0.9);
        this.splatInto(this.vel, { ...common, uHard: 0, uTarget: [v[0], v[1], 0, 0], uMix: [m, m, 0, 0] });
        break;
      }
      case 'swirl':
        this.splatInto(this.vel, { ...common, uSwirl: (o.swirl || 1) * flow * 0.35, uHard: 0 });
        break;
      case 'inflow': {
        const v = o.vel || [0.3, 0];
        const m = clamp(0.25 * flow, 0, 1);
        this.splatInto(this.vel, { ...common, uHard: 1, uTarget: [v[0], v[1], 0, 0], uMix: [m, m, 0, 0] });
        break;
      }
      case 'wall':
        this.splatInto(this.solidSim, { ...common, uHard: 1, uTarget: [1, 0, 0, 0], uMix: [1, 0, 0, 0] });
        this.splatInto(this.solidDye, { ...common, uHard: 1, uTarget: [1, 0, 0, 0], uMix: [1, 0, 0, 0] });
        break;
      case 'eraser': {
        const mode = o.eraseMode || 'dye';
        if (mode === 'dye' || mode === 'both') {
          const c = clamp(0.5 * flow, 0, 1);
          this.splatInto(this.ink, { ...common, uClear: c });
          this.splatInto(this.glow, { ...common, uClear: c });
        }
        if (mode === 'walls' || mode === 'both') {
          this.splatInto(this.solidSim, { ...common, uHard: 1, uClear: 1 });
          this.splatInto(this.solidDye, { ...common, uHard: 1, uClear: 1 });
        }
        break;
      }
    }
  }

  emitterOpts(e, dt) {
    return {
      dt, radius: e.r, flow: (e.amount == null ? 1 : e.amount), hard: e.hard || 0, noise: e.noise || 0,
      color: e.color ? (e.rainbow ? hexToLinear(rainbowHex(this.time * 0.1 + (e.hue || 0))) : hexToLinear(e.color)) : [1, 1, 1],
      vel: [e.fx || 0, e.fy || 0], swirl: e.swirl, push: e.push, density: e.density,
    };
  }
  runEmitters(dt) {
    for (const e of this.emitters) {
      if (e.period) {
        const ph = (this.time + (e.offset || 0)) % e.period;
        if (ph / e.period > (e.duty || 0.5)) continue;
      }
      const jx = e.jitter ? (Math.sin(this.time * 7.3 + e.x * 9) + Math.sin(this.time * 3.1)) * 0.5 * e.jitter : 0;
      const p = [e.x + jx, e.y];
      this.applyTool(e.tool, p, p, this.emitterOpts(e, dt));
    }
  }

  // ---------- simulation step ----------
  step(dt) {
    const gl = this.gl;
    const S = this.params.sim;
    const sT = this.simW > 0 ? [1 / this.simW, 1 / this.simH] : [1, 1];
    const uvScale = [1 / this.aspect, 1];
    const P = this.P;
    const open = S.open ? 1 : 0;
    gl.bindVertexArray(this.vao);

    this.runEmitters(dt);
    if (this.update) this.update(this, this.time, dt);

    // vorticity confinement
    if (S.vorticity > 0) {
      this.blit(P.curl, this.curlT, { uVel: this.vel.read, uTexel: sT });
      this.blit(P.vorticity, this.vel.write, { uVel: this.vel.read, uCurl: this.curlT, uSolid: this.solidSim.read, uTexel: sT, uConf: S.vorticity, uDt: dt, uOpen: open });
      this.vel.swap();
    }
    // gravity / buoyancy
    const ang = (S.gravityAngle * Math.PI) / 180;
    const down = [Math.cos(ang), Math.sin(ang)];
    this.blit(P.buoyancy, this.vel.write, {
      uVel: this.vel.read, uInk: this.ink.read, uGlow: this.glow.read, uTexel: this.ink.texel, uDown: down, uDt: dt,
      uGravity: S.gravity, uInkWeight: S.inkWeight, uBuoy: S.buoyancy, uSmokeLift: S.smokeLift, uAmbient: 0, uWax: this.params.look.tempStyle > 0.5 ? 1 : 0,
    });
    this.vel.swap();
    // viscosity
    if (S.viscosity > 0.001) {
      const nu = S.viscosity * S.viscosity * 0.01 * this.simH * this.simH;
      const alpha = 1 / Math.max(nu * dt, 1e-4);
      this.blit(P.copy, this.velB, { uTex: this.vel.read, uScale: 1 });
      const iters = S.viscosity > 0.5 ? 20 : 12;
      for (let i = 0; i < iters; i++) {
        this.blit(P.diffuse, this.vel.write, { uX: this.vel.read, uB: this.velB, uSolid: this.solidSim.read, uTexel: sT, uAlpha: alpha });
        this.vel.swap();
      }
    }
    // pressure projection
    this.blit(P.divergence, this.div, { uVel: this.vel.read, uSolid: this.solidSim.read, uTexel: sT, uOpen: open });
    this.blit(P.copy, this.pres.write, { uTex: this.pres.read, uScale: 0.8 });
    this.pres.swap();
    for (let i = 0; i < S.pressureIters; i++) {
      this.blit(P.pressure, this.pres.write, { uP: this.pres.read, uDiv: this.div, uSolid: this.solidSim.read, uTexel: sT, uOpen: open });
      this.pres.swap();
    }
    this.blit(P.gradient, this.vel.write, { uP: this.pres.read, uVel: this.vel.read, uSolid: this.solidSim.read, uTexel: sT, uOpen: open });
    this.vel.swap();
    // advect velocity
    this.blit(P.advect, this.vel.write, {
      uVel: this.vel.read, uSrc: this.vel.read, uSolid: this.solidSim.read, uUvScale: uvScale, uDt: dt,
      uOpen: 0, uSolidOn: 1, uDiss: [S.velDiss, S.velDiss, S.velDiss, S.velDiss],
    });
    this.vel.swap();
    // advect dyes
    this.advectDye(this.ink, [S.inkDiss, S.inkDiss, S.inkDiss, S.smokeDiss], dt, uvScale, open, S.sharp, [1, 1, 1, this.params.look.tempStyle > 0.5 ? 1 : 0.35]);
    this.advectDye(this.glow, [S.glowDiss, S.glowDiss, S.glowDiss, 0], dt, uvScale, open, S.sharp, [1, 1, 1, 1]);
    // thermodynamics: cooling, heater/cooler, phase sharpening, smoke from heat
    if (S.cooling > 0 || S.heater > 0 || S.cooler > 0 || S.phase > 0) {
      this.blitMRT(P.thermo, this.ink.write, this.glow.write, {
        uInk: this.ink.read, uGlow: this.glow.read, uDt: dt, uCool: S.cooling, uYield: S.smokeYield,
        uHeater: S.heater, uCooler: S.cooler, uPhase: S.phase, uBand: Math.max(S.band, 0.01), uTexel: this.ink.texel,
      });
      this.ink.swap(); this.glow.swap();
    }
    this.time += dt;
  }

  advectDye(q, diss, dt, uvScale, open, sharp, mask) {
    const P = this.P;
    if (sharp) {
      this.blit(P.advect, this.hat, {
        uVel: this.vel.read, uSrc: q.read, uSolid: this.solidDye.read, uUvScale: uvScale, uDt: dt,
        uOpen: open, uSolidOn: 0, uDiss: [0, 0, 0, 0],
      });
      this.blit(P.mac, q.write, {
        uVel: this.vel.read, uSrc: q.read, uHat: this.hat, uSolid: this.solidDye.read, uUvScale: uvScale, uTexel: q.texel, uDt: dt,
        uOpen: open, uDiss: diss, uMask: mask,
      });
    } else {
      this.blit(P.advect, q.write, {
        uVel: this.vel.read, uSrc: q.read, uSolid: this.solidDye.read, uUvScale: uvScale, uDt: dt,
        uOpen: open, uSolidOn: 1, uDiss: diss,
      });
    }
    q.swap();
  }

  // ---------- rendering ----------
  resizeCanvas() {
    const c = this.canvas;
    const r = this.params.res.scale || 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * r;
    let w = Math.max(2, Math.round(c.clientWidth * dpr));
    let h = Math.max(2, Math.round(c.clientHeight * dpr));
    const long = Math.max(w, h);
    const lim = Math.min(3072, this.maxTex);
    if (long > lim) { w = Math.round((w * lim) / long); h = Math.round((h * lim) / long); }
    if (c.width !== w || c.height !== h || !this.hdr) {
      c.width = w; c.height = h;
      this.allocRender(w, h);
      return true;
    }
    return false;
  }
  allocRender(w, h) {
    const gl = this.gl;
    destroyTarget(gl, this.hdr);
    for (const b of this.bloom) destroyTarget(gl, b);
    this.hdr = createTarget(gl, w, h, 'rgba16f');
    this.bloom = [];
    let bw = Math.max(2, w >> 1), bh = Math.max(2, h >> 1);
    this.bloomDown = []; this.bloomUp = [];
    for (let i = 0; i < 6 && bw >= 4 && bh >= 4; i++) {
      this.bloomDown.push(createTarget(gl, bw, bh, 'rgba16f'));
      this.bloomUp.push(createTarget(gl, bw, bh, 'rgba16f'));
      bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1);
    }
    this.bloom = [...this.bloomDown, ...this.bloomUp];
  }

  render() {
    const gl = this.gl;
    const L = this.params.look;
    const P = this.P;
    gl.bindVertexArray(this.vao);
    const ang = (L.lightAngle * Math.PI) / 180;
    const lc = [Math.cos(ang), Math.sin(ang)];
    const lin = (h) => hexToLinear(h);
    const wax = L.tempStyle > 0.5;
    this.blit(P.composite, this.hdr, {
      uInk: this.ink.read, uGlow: this.glow.read, uSolid: this.solidDye.read, uTexel: this.ink.texel,
      uLight: lc, uLightUv: [lc[0] / this.aspect, lc[1]], uAspect: this.aspect, uTime: this.time,
      uBg0: lin(L.bg0), uBg1: lin(L.bg1), uSmokeCol: lin(L.smokeColor), uWallCol: lin(L.wall),
      uLightCol: [1.0, 0.93, 0.82], uWaxA: lin(L.waxA), uWaxB: lin(L.waxB),
      uInkK: L.inkDensity, uOpaque: L.opaque, uSpec: L.spec, uShadow: L.shadow, uSmokeK: L.smokeDensity,
      uFireGain: L.fire, uGlowGain: L.glow, uTempStyle: wax ? 1 : 0, uBump: L.bump, uBgGlow: L.bgGlow,
    });
    // bloom
    const nb = this.bloomDown.length;
    const useBloom = L.bloom > 0.001 && nb > 1;
    if (useBloom) {
      const thr = L.bloomThreshold;
      this.blit(P.bloomPre, this.bloomDown[0], { uTex: this.hdr, uTexel: this.hdr.texel, uThresh: thr, uKnee: thr * 0.6 + 0.05 });
      for (let i = 1; i < nb; i++) this.blit(P.bloomDown, this.bloomDown[i], { uTex: this.bloomDown[i - 1], uTexel: this.bloomDown[i - 1].texel });
      this.blit(P.copy, this.bloomUp[nb - 1], { uTex: this.bloomDown[nb - 1], uScale: 1 });
      for (let i = nb - 2; i >= 0; i--) this.blit(P.bloomUp, this.bloomUp[i], { uLow: this.bloomUp[i + 1], uHigh: this.bloomDown[i], uTexel: this.bloomUp[i + 1].texel, uRadius: 1.0 });
    }
    this.blit(P.finalPass, null, {
      uScene: this.hdr, uBloom: useBloom ? this.bloomUp[0] : this.hdr, uBloomI: useBloom ? L.bloom * 0.55 : 0,
      uExposure: L.exposure, uVig: L.vignette * 0.6, uTime: this.time, uRes: [this.canvas.width, this.canvas.height],
    });
  }

  // ---------- frame ----------
  advance(realDt, doRender = true) {
    const gl = this.gl;
    if (this.lost || gl.isContextLost()) return;
    const sp = this.params.sim.speed;
    if (!this.paused) {
      const dt = clamp(realDt, 1 / 120, 1 / 25) * sp;
      this.step(dt);
    }
    if (doRender) this.render();
    this.frame++;
  }
  stepFixed(n, dt = 1 / 60) {
    for (let i = 0; i < n; i++) this.step(dt * this.params.sim.speed);
    this.render();
  }

  // ---------- edit operations ----------
  clearFields(what = { dye: true, vel: true, walls: false }) {
    const z = { uValue: [0, 0, 0, 0] };
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    if (what.dye) {
      for (const d of [this.ink, this.glow]) { this.blit(this.P.clearV, d.read, z); this.blit(this.P.clearV, d.write, z); }
    }
    if (what.vel) {
      for (const d of [this.vel, this.pres]) { this.blit(this.P.clearV, d.read, z); this.blit(this.P.clearV, d.write, z); }
    }
    if (what.walls) {
      for (const d of [this.solidSim, this.solidDye]) { this.blit(this.P.clearV, d.read, z); this.blit(this.P.clearV, d.write, z); }
    }
  }

  // Resize / change resolution. Keeps content (stretched).
  resize(force = false) {
    const changed = this.resizeCanvas();
    const c = this.canvas;
    const aspect = c.clientWidth > 0 && c.clientHeight > 0 ? c.clientWidth / c.clientHeight : this.aspect;
    const r = this.params.res;
    const same = Math.abs(aspect - this.aspect) / this.aspect < 0.004 && r.sim === this.simLong && r.dye === this.dyeLong;
    if (same && !force) return changed;
    this.gl.bindVertexArray(this.vao);
    this.build(r.sim, r.dye, aspect);
    return true;
  }

  // GPU snapshots (undo/redo)
  snapshot() {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    const mk = (src, fmt, filter) => {
      const t = createTarget(gl, src.w, src.h, fmt, filter);
      this.blit(this.P.copy, t, { uTex: src, uScale: 1 });
      return t;
    };
    const s = {
      ink: mk(this.ink.read, 'rgba16f'), glow: mk(this.glow.read, 'rgba16f'), vel: mk(this.vel.read, 'rg16f'),
      solidSim: mk(this.solidSim.read, 'r8', 'nearest'), solidDye: mk(this.solidDye.read, 'r8'),
    };
    s.bytes = s.ink.bytes * 2 + s.vel.bytes + s.solidSim.bytes + s.solidDye.bytes;
    return s;
  }
  restore(s) {
    this.gl.bindVertexArray(this.vao);
    const put = (dst, src) => { this.blit(this.P.copy, dst.read, { uTex: src, uScale: 1 }); };
    put(this.ink, s.ink); put(this.glow, s.glow); put(this.vel, s.vel);
    put(this.solidSim, s.solidSim); put(this.solidDye, s.solidDye);
    const z = { uValue: [0, 0, 0, 0] };
    this.blit(this.P.clearV, this.pres.read, z);
  }
  freeSnapshot(s) {
    if (!s) return;
    for (const k of ['ink', 'glow', 'vel', 'solidSim', 'solidDye']) destroyTarget(this.gl, s[k]);
  }

  // ---------- scene file IO ----------
  readTarget(src, w, h, mode, scale) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    const t = createTarget(gl, w, h, 'rgba8');
    this.blit(this.P.encode, t, { uTex: src, uScale: scale, uMode: mode });
    const buf = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    destroyTarget(gl, t);
    return buf;
  }
  exportFields() {
    const [dw, dh] = this.dims(Math.min(this.dyeLong, 768), this.aspect);
    const [sw, sh] = this.dims(Math.min(this.simLong, 256), this.aspect);
    const ink = this.readTarget(this.ink.read, dw, dh, 0, [8, 8, 8, 8]);
    const glow = this.readTarget(this.glow.read, dw, dh, 0, [24, 24, 24, 3]);
    const walls = this.readTarget(this.solidDye.read, dw, dh, 0, [1, 1, 1, 1]);
    const vel = this.readTarget(this.vel.read, sw, sh, 1, [4, 4, 4, 4]);
    return { dw, dh, sw, sh, aspect: this.aspect, ink, glow, walls, vel };
  }
  uploadBytes(bytes, w, h) {
    const gl = this.gl;
    const t = createTarget(gl, w, h, 'rgba8');
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    return t;
  }
  importFields(f) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    const ti = this.uploadBytes(f.ink, f.dw, f.dh);
    const tg = this.uploadBytes(f.glow, f.dw, f.dh);
    const tw = this.uploadBytes(f.walls, f.dw, f.dh);
    const tv = this.uploadBytes(f.vel, f.sw, f.sh);
    this.blit(this.P.decode, this.ink.read, { uTex: ti, uScale: [8, 8, 8, 8], uMode: 0 });
    this.blit(this.P.decode, this.glow.read, { uTex: tg, uScale: [24, 24, 24, 3], uMode: 0 });
    this.blit(this.P.decodeWall, this.solidDye.read, { uTex: tw });
    this.blit(this.P.decodeWall, this.solidSim.read, { uTex: tw });
    this.blit(this.P.decode, this.vel.read, { uTex: tv, uScale: [4, 4, 4, 4], uMode: 1 });
    this.blit(this.P.clearV, this.pres.read, { uValue: [0, 0, 0, 0] });
    for (const t of [ti, tg, tw, tv]) destroyTarget(gl, t);
  }

  // Import an image (ImageBitmap / canvas) into the dye fields.
  importImage(src, { mode = 0, fit = 'contain', amount = 1, replace = false } = {}) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    const cv = document.createElement('canvas');
    cv.width = this.dyeW; cv.height = this.dyeH;
    const ctx = cv.getContext('2d');
    const sw = src.width, sh = src.height;
    const k = fit === 'cover' ? Math.max(cv.width / sw, cv.height / sh) : fit === 'stretch' ? 0 : Math.min(cv.width / sw, cv.height / sh);
    const dw = fit === 'stretch' ? cv.width : sw * k, dh = fit === 'stretch' ? cv.height : sh * k;
    ctx.drawImage(src, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
    const t = createTarget(gl, cv.width, cv.height, 'rgba8');
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    this.blitMRT(this.P.importImg, this.ink.write, this.glow.write, {
      uInk: this.ink.read, uGlow: this.glow.read, uImg: t, uMode: mode, uAmount: amount, uReplace: replace ? 1 : 0,
    });
    this.ink.swap(); this.glow.swap();
    destroyTarget(gl, t);
  }

  setWalls(shape) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    this.blit(this.P.initWalls, this.solidDye.read, { uAspect: this.aspect, uShape: shape });
    this.blit(this.P.initWalls, this.solidSim.read, { uAspect: this.aspect, uShape: shape });
  }

  initGalaxy(seed = 1) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    this.blit(this.P.initGalaxy, this.glow.read, { uAspect: this.aspect, uOut: 0, uSeed: seed, uPhase: 0, uK: 0 });
    this.blit(this.P.initGalaxy, this.vel.read, { uAspect: this.aspect, uOut: 1, uSeed: seed, uPhase: 0, uK: 0 });
  }
  // keep the galaxy turning: relax velocity toward a flat rotation curve, and re-seed the rotating spiral pattern
  galaxyStep(dt, t, seed = 1) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    this.blit(this.P.initGalaxy, this.vel.write, { uAspect: this.aspect, uOut: 2, uSeed: seed, uPhase: 0, uK: Math.min(1, dt * 0.5), uBase: this.vel.read });
    this.vel.swap();
    this.blit(this.P.initGalaxy, this.glow.write, { uAspect: this.aspect, uOut: 3, uSeed: seed, uPhase: t * 0.28, uK: dt * 0.06, uBase: this.glow.read });
    this.glow.swap();
  }

  destroy() {
    const gl = this.gl;
    const ext = gl.getExtension('WEBGL_lose_context');
    if (ext) ext.loseContext();
  }
}

export function rainbowHex(t) {
  const h = (t * 360) % 360;
  const s = 0.85, l = 0.55;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
export { hexToRgb };
