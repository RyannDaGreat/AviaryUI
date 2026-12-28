/**
 * The GPU fluid: a 2-D incompressible Navier-Stokes solver (Stam's stable fluids on a collocated grid) with vorticity
 * confinement, buoyancy, combustion, walls, and a pigment dye that mixes like paint (mixbox latent space).
 *
 * One step:  splats → combustion → forces (gravity, turbulence) → vorticity → viscosity → project (divergence,
 *            Jacobi pressure, gradient) → advect dye (MacCormack) → advect velocity.
 */
import mixbox from "mixbox";
import {createContext, Program, Target, DoubleTarget, drawQuad} from "./glutil.js";
import * as S from "./shaders.js";

const BLOOM_LEVELS = 7;  // pyramid depth: from 1/1 to 1/64 of the bloom resolution, wide enough for a soft halo
const BLOOM_RESOLUTION = 320;  // short side of the bloom source; bloom is blurry, so more costs time for nothing
const SNAPSHOT_BUDGET_BYTES = 384 * 1024 * 1024;  // GPU memory for undo snapshots: past this, older ones are dropped (each is a full copy of every field)

/**
 * Pure function. Grid size with square cells for a short-side resolution and an aspect ratio, capped by the GPU's
 * largest texture.
 *
 * @param {number} shortSide - cells along the shorter side
 * @param {number} aspect - width / height
 * @param {number} maxTexture - GPU MAX_TEXTURE_SIZE
 * @returns {[number, number]} [width, height]
 *
 * @example gridSize(256, 16 / 9, 16384) // [455, 256]
 * @example gridSize(256, 0.5, 16384)    // [256, 512]
 * @example gridSize(4096, 2, 4096)      // [4096, 2048]
 */
export function gridSize(shortSide, aspect, maxTexture) {
  let [w, h] = aspect >= 1 ? [shortSide * aspect, shortSide] : [shortSide, shortSide / aspect];
  const over = Math.max(w, h) / maxTexture;
  if (over > 1) { w /= over; h /= over; }
  return [Math.max(1, Math.round(w)), Math.max(1, Math.round(h))];
}

/**
 * Pure function. A pigment colour as premultiplied mixbox latent terms for the dye fields.
 *
 * @param {string} hex - sRGB colour, "#rrggbb"
 * @param {number} amount - pigment amount
 * @returns {{a: number[], b: number[]}} a = [a*c0, a*c1, a*c2, a], b = [a*r', a*g', a*b']
 *
 * @example pigmentTerms("#ffffff", 0).a // [0, 0, 0, 0]
 * @example pigmentTerms("#0000ff", 2).a[3] // 2
 */
export function pigmentTerms(hex, amount) {
  const z = mixbox.rgbToLatent(hex);
  return {a: [z[0] * amount, z[1] * amount, z[2] * amount, amount], b: [z[4] * amount, z[5] * amount, z[6] * amount]};
}

/**
 * Pure function. "#rrggbb" to linear rgb in [0, 1].
 *
 * @param {string} hex
 * @returns {number[]}
 *
 * @example hexToLinear("#ffffff") // [1, 1, 1]
 * @example hexToLinear("#808080").map(v => +v.toFixed(3)) // [0.216, 0.216, 0.216]
 */
export function hexToLinear(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255].map(c => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
}

export class Fluid {
  /**
   * Command. Create the GL context and programs on a canvas.
   *
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    const {gl, maxTexture} = createContext(canvas);
    this.gl = gl;
    this.maxTexture = maxTexture;
    this.programs = Object.fromEntries(Object.entries(S).map(([name, source]) => [name, new Program(gl, source, name)]));
    this.lut = lutTexture(gl);
    this.aspect = canvas.width / canvas.height || 1;
    this.simShort = 0;
    this.dyeShort = 0;
    this.time = 0;
    this.snapshotBytes = 0;
  }

  /**
   * Command. (Re)allocate fields for a resolution and aspect ratio. Existing content is resampled, so changing the
   * resolution or resizing the window keeps the picture.
   *
   * @param {number} simShort - velocity grid cells along the short side
   * @param {number} dyeShort - dye grid cells along the short side
   * @param {number} aspect - width / height
   */
  configure(simShort, dyeShort, aspect) {
    const gl = this.gl;
    const [sw, sh] = gridSize(simShort, aspect, this.maxTexture);
    const [dw, dh] = gridSize(dyeShort, aspect, this.maxTexture);
    if (this.velocity && sw === this.velocity.width && sh === this.velocity.height && dw === this.dye.width && dh === this.dye.height) return;
    const old = this.velocity ? {velocity: this.velocity, dye: this.dye, obstacle: this.obstacle, rest: [this.pressure, this.divergenceT, this.curlT, this.viscosity0, this.hat]} : null;
    this.aspect = aspect;
    this.simShort = simShort;
    this.dyeShort = dyeShort;
    this.velocity = new DoubleTarget(gl, sw, sh, [2]);
    this.pressure = new DoubleTarget(gl, sw, sh, [1]);
    this.divergenceT = new Target(gl, sw, sh, [1]);
    this.curlT = new Target(gl, sw, sh, [1]);
    this.viscosity0 = new Target(gl, sw, sh, [2]);
    this.dye = new DoubleTarget(gl, dw, dh, [4, 4, 4]);
    this.hat = new Target(gl, dw, dh, [4, 4, 4]);
    this.obstacle = new DoubleTarget(gl, dw, dh, [1]);
    const [bw, bh] = gridSize(BLOOM_RESOLUTION, aspect, this.maxTexture);
    this.bloom?.forEach(t => t.dispose());
    this.bloom = Array.from({length: BLOOM_LEVELS}, (_, i) => new Target(gl, Math.max(1, bw >> i), Math.max(1, bh >> i), [4]));
    if (old) {
      this.blit(this.programs.copy, this.velocity.read, {uSource: old.velocity.read.texture});
      this.blit(this.programs.copy3, this.dye.read, {uA: old.dye.read.textures[0], uB: old.dye.read.textures[1], uC: old.dye.read.textures[2]});
      this.blit(this.programs.copy, this.obstacle.read, {uSource: old.obstacle.read.texture});
      [old.velocity, old.dye, old.obstacle, ...old.rest].forEach(t => t.dispose());
    } else {
      [this.velocity, this.dye, this.obstacle].forEach(t => t.clear());
    }
    this.pressure.clear();
  }

  /** Query. Field sizes for the status bar. */
  get sizes() {
    return {sim: [this.velocity.width, this.velocity.height], dye: [this.dye.width, this.dye.height]};
  }

  /**
   * Command. Run a program into a target.
   *
   * @param {Program} program
   * @param {Target} target
   * @param {Object} uniforms
   */
  blit(program, target, uniforms) {
    program.use(uniforms);
    target.bind();
    drawQuad(this.gl);
  }

  /**
   * Command. Paint one brush segment into the fields.
   *
   * @param {Object} s
   * @param {number[]} s.p0 - segment start, uv
   * @param {number[]} s.p1 - segment end, uv
   * @param {number} s.radius - domain units (height = 1)
   * @param {number} [s.hardness=0] - 0 soft edge … 1 hard edge
   * @param {number[]} [s.force] - velocity added at the centre, domain units / s
   * @param {number} [s.swirl=0] - rim speed of a vortex, + counter-clockwise
   * @param {number} [s.radial=0] - rim speed outward, - inward
   * @param {Object} [s.dye] - {a, b, heat, fuel, glow, erase}: pigment terms (pigmentTerms), temperature, fuel, linear glow rgb, erase fraction
   * @param {number} [s.wall] - 1 draws walls, 0 erases them
   */
  splat(s) {
    const P = this.programs;
    const base = {uP0: s.p0, uP1: s.p1, uAspect: this.aspect, uRadius: s.radius, uHardness: Math.min(s.hardness ?? 0, 0.999)};
    if (s.force || s.swirl || s.radial) {
      this.blit(P.splatVelocity, this.velocity.write, {...base, uVelocity: this.velocity.read.texture, uForce: s.force ?? [0, 0], uSwirl: s.swirl ?? 0, uRadial: s.radial ?? 0});
      this.velocity.swap();
    }
    if (s.dye) {
      const d = s.dye;
      const [A, B, C] = this.dye.read.textures;
      this.blit(P.splatDye, this.dye.write, {...base, uDyeA: A, uDyeB: B, uDyeC: C, uMatA: d.a ?? [0, 0, 0, 0], uMatB: d.b ?? [0, 0, 0],
        uHeat: d.heat ?? 0, uFuel: d.fuel ?? 0, uGlow: d.glow ?? [0, 0, 0], uErase: d.erase ?? 0});
      this.dye.swap();
    }
    if (s.wall !== undefined && s.wall !== null) {
      this.blit(P.splatObstacle, this.obstacle.write, {...base, uTarget: this.obstacle.read.texture, uValue: s.wall, uPixel: 1 / this.dye.height});
      this.obstacle.swap();
    }
  }

  /**
   * Command. Advance the simulation by dt seconds.
   *
   * @param {number} dt - seconds (already scaled by the speed setting)
   * @param {Object} p - simulation parameters (see params.js)
   */
  step(dt, p) {
    const gl = this.gl, P = this.programs;
    gl.disable(gl.BLEND);
    this.time += dt;
    const vel = this.velocity, dye = this.dye, simTexel = vel.texel;
    const walls = {uObstacle: this.obstacle.read.texture, uOpenEdges: p.openEdges ? 1 : 0};

    if (p.burnRate > 0) {
      const soot = pigmentTerms(p.sootColor, 1);
      this.blit(P.combustion, dye.write, {uDyeA: dye.read.textures[0], uDyeB: dye.read.textures[1], uDyeC: dye.read.textures[2], uDt: dt,
        uBurnRate: p.burnRate, uIgnition: p.ignition, uHeatRelease: p.heatRelease, uSoot: p.soot, uSootA: soot.a, uSootB: soot.b});
      dye.swap();
    }

    const angle = p.gravityAngle * Math.PI / 180;
    this.blit(P.forces, vel.write, {uVelocity: vel.read.texture, uDyeA: dye.read.textures[0], uDyeB: dye.read.textures[1], uDt: dt,
      uGravity: [Math.sin(angle) * p.gravity, -Math.cos(angle) * p.gravity], uBuoyancy: p.buoyancy, uWeight: p.weight,
      uTurbulence: p.turbulence, uTurbScale: p.turbScale, uTime: this.time, uAspect: this.aspect});
    vel.swap();

    if (p.vorticity > 0) {
      this.blit(P.curl, this.curlT, {uVelocity: vel.read.texture, uTexel: simTexel});
      this.blit(P.vorticity, vel.write, {uVelocity: vel.read.texture, uCurl: this.curlT.texture, uTexel: simTexel, uDt: dt, uVorticity: p.vorticity});
      vel.swap();
    }

    if (p.viscosity > 0) {
      const alpha = p.viscosity * dt / (simTexel[1] * simTexel[1]);
      this.blit(P.copy, this.viscosity0, {uSource: vel.read.texture});
      for (let i = 0; i < p.viscosityIterations; i++) {
        this.blit(P.viscosity, vel.write, {...walls, uVelocity: vel.read.texture, uVelocity0: this.viscosity0.texture, uTexel: simTexel, uAlpha: alpha});
        vel.swap();
      }
    }

    this.blit(P.divergence, this.divergenceT, {...walls, uVelocity: vel.read.texture, uTexel: simTexel});
    this.blit(P.scale, this.pressure.write, {uSource: this.pressure.read.texture, uScale: p.pressureDecay});
    this.pressure.swap();
    for (let i = 0; i < p.pressureIterations; i++) {
      this.blit(P.pressure, this.pressure.write, {...walls, uPressure: this.pressure.read.texture, uDivergence: this.divergenceT.texture, uTexel: simTexel});
      this.pressure.swap();
    }
    this.blit(P.gradientSubtract, vel.write, {...walls, uPressure: this.pressure.read.texture, uVelocity: vel.read.texture, uTexel: simTexel});
    vel.swap();

    const decay = [p.dyeDissipation, p.cooling, p.glowDissipation, p.fuelDissipation];
    const dyeIn = {uDyeA: dye.read.textures[0], uDyeB: dye.read.textures[1], uDyeC: dye.read.textures[2]};
    const common = {...walls, uVelocity: vel.read.texture, uDt: dt, uAspect: this.aspect};
    if (p.sharp) {
      this.blit(P.advectDye, this.hat, {...common, ...dyeIn, uDecay: [0, 0, 0, 0]});
      this.blit(P.maccormack, dye.write, {...common, ...dyeIn, uHatA: this.hat.textures[0], uHatB: this.hat.textures[1], uHatC: this.hat.textures[2], uDecay: decay});
    } else {
      this.blit(P.advectDye, dye.write, {...common, ...dyeIn, uDecay: decay});
    }
    dye.swap();

    this.blit(P.advectVelocity, vel.write, {...common, uDissipation: p.velocityDissipation});
    vel.swap();
  }

  /**
   * Command. Draw the scene with bloom into the canvas.
   *
   * @param {Object} p - render parameters (see params.js)
   */
  render(p) {
    const gl = this.gl, P = this.programs;
    const lightAngle = p.lightAngle * Math.PI / 180;
    const scene = {mixbox_lut: this.lut, uDyeA: this.dye.read.textures[0], uDyeB: this.dye.read.textures[1], uDyeC: this.dye.read.textures[2],
      uObstacle: this.obstacle.read.texture, uDyeTexel: this.dye.texel, uBgTop: hexToLinear(p.bgTop), uBgBottom: hexToLinear(p.bgBottom),
      uVignette: p.vignette, uDensity: p.density, uRelief: p.relief, uLighting: p.lighting, uGloss: p.gloss,
      uLightDir: normalize([Math.cos(lightAngle), Math.sin(lightAngle), 0.9]), uFire: p.fire, uGlowGain: p.glowGain, uWall: hexToLinear(p.wallColor), uAspect: this.aspect};
    gl.disable(gl.BLEND);
    if (p.bloom > 0) {
      this.blit(P.bloomPrefilter, this.bloom[0], {...scene, uThreshold: p.bloomThreshold, uKnee: p.bloomThreshold * 0.7 + 1e-3});
      for (let i = 1; i < this.bloom.length; i++) this.blit(P.blur, this.bloom[i], {uSource: this.bloom[i - 1].texture, uTexel: this.bloom[i - 1].texel});
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = this.bloom.length - 2; i >= 0; i--) this.blit(P.blur, this.bloom[i], {uSource: this.bloom[i + 1].texture, uTexel: this.bloom[i + 1].texel});
      gl.disable(gl.BLEND);
    } else {
      this.bloom[0].clear();
    }
    P.display.use({...scene, uBloom: this.bloom[0].texture, uBloomGain: p.bloom, uExposure: p.exposure});
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    drawQuad(gl);
  }

  /**
   * Command. Zero chosen fields.
   *
   * @param {{dye?: boolean, velocity?: boolean, walls?: boolean}} what
   */
  clear(what) {
    if (what.dye) this.dye.clear();
    if (what.velocity) { this.velocity.clear(); this.pressure.clear(); }
    if (what.walls) this.obstacle.clear();
  }

  /**
   * Command. Upload an image (canvas, bitmap or image element) as a texture with uv orientation.
   *
   * @param {TexImageSource} image
   * @returns {WebGLTexture}
   */
  uploadImage(image) {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  /**
   * Command. Pour an image into the dye as pigment. The image must already have the dye's aspect ratio (see
   * fitImage in images.js); it is stretched to the field.
   *
   * @param {TexImageSource} image
   * @param {{density?: number, replace?: boolean, glow?: number, pigment?: boolean, heat?: number, fuel?: number}} [options] - density: pigment
   *   amount where opaque; replace: overwrite existing pigment; glow: fraction of the colour added as light; pigment: false adds
   *   no pigment; heat: temperature where opaque; fuel: fuel where opaque
   */
  imageToDye(image, options = {}) {
    const texture = this.uploadImage(image);
    const [A, B, C] = this.dye.read.textures;
    this.blit(this.programs.imageToDye, this.dye.write, {mixbox_lut: this.lut, uImage: texture, uDyeA: A, uDyeB: B, uDyeC: C,
      uDensity: options.density ?? 1.5, uReplace: options.replace === false ? 0 : 1, uGlow: options.glow ?? 0,
      uPigment: options.pigment === false ? 0 : 1, uHeat: options.heat ?? 0, uFuel: options.fuel ?? 0});
    this.dye.swap();
    this.gl.deleteTexture(texture);
  }

  /**
   * Command. Add walls from an image's alpha (opaque = wall). Same aspect rule as imageToDye.
   *
   * @param {TexImageSource} image
   */
  imageToWalls(image) {
    const texture = this.uploadImage(image);
    this.blit(this.programs.imageToObstacle, this.obstacle.write, {uImage: texture, uTarget: this.obstacle.read.texture});
    this.obstacle.swap();
    this.gl.deleteTexture(texture);
  }

  /** Query. Bytes one snapshot takes on the GPU (velocity RG + three RGBA dye + obstacle R, half floats). */
  get snapshotSize() {
    return 2 * (this.velocity.width * this.velocity.height * 2 + this.dye.width * this.dye.height * (12 + 1));
  }

  /** Query. How many undo snapshots fit in the GPU memory budget at the current resolution (at least one). */
  get snapshotCapacity() {
    return Math.max(1, Math.floor(SNAPSHOT_BUDGET_BYTES / this.snapshotSize));
  }

  /**
   * Command. Copy every field into new GPU textures (for undo).
   *
   * @returns {Object} a snapshot for restore() and disposeSnapshot()
   */
  snapshot() {
    const gl = this.gl, P = this.programs;
    gl.disable(gl.BLEND);
    const snap = {
      velocity: new Target(gl, this.velocity.width, this.velocity.height, [2]),
      dye: new Target(gl, this.dye.width, this.dye.height, [4, 4, 4]),
      obstacle: new Target(gl, this.dye.width, this.dye.height, [1]),
    };
    this.blit(P.copy, snap.velocity, {uSource: this.velocity.read.texture});
    this.blit(P.copy3, snap.dye, {uA: this.dye.read.textures[0], uB: this.dye.read.textures[1], uC: this.dye.read.textures[2]});
    this.blit(P.copy, snap.obstacle, {uSource: this.obstacle.read.texture});
    return snap;
  }

  /**
   * Command. Put a snapshot back (resampled if the resolution changed since).
   *
   * @param {Object} snap - from snapshot()
   */
  restore(snap) {
    const P = this.programs;
    this.gl.disable(this.gl.BLEND);
    this.blit(P.copy, this.velocity.read, {uSource: snap.velocity.texture});
    this.blit(P.copy3, this.dye.read, {uA: snap.dye.textures[0], uB: snap.dye.textures[1], uC: snap.dye.textures[2]});
    this.blit(P.copy, this.obstacle.read, {uSource: snap.obstacle.texture});
    this.pressure.clear();
  }

  /**
   * Command. Free a snapshot's textures.
   *
   * @param {Object} snap
   */
  disposeSnapshot(snap) {
    snap.velocity.dispose();
    snap.dye.dispose();
    snap.obstacle.dispose();
  }

  /**
   * Query. Read every field to the CPU for saving a scene.
   *
   * @returns {{velocity: Object, dyeA: Object, dyeB: Object, dyeC: Object, obstacle: Object}} each {width, height, data: Float32Array RGBA}
   */
  exportFields() {
    const field = (target, index) => ({width: target.width, height: target.height, data: target.read(index)});
    return {velocity: field(this.velocity.read, 0), dyeA: field(this.dye.read, 0), dyeB: field(this.dye.read, 1), dyeC: field(this.dye.read, 2), obstacle: field(this.obstacle.read, 0)};
  }

  /**
   * Command. Load fields saved by exportFields. Each is uploaded at its saved size and resampled into the current grid.
   *
   * @param {Object} fields - as returned by exportFields
   */
  importFields(fields) {
    const gl = this.gl, P = this.programs;
    gl.disable(gl.BLEND);
    const upload = (f, channels) => {
      const t = new Target(gl, f.width, f.height, [channels]);
      t.write(f.data, 0);
      return t;
    };
    const v = upload(fields.velocity, 2), a = upload(fields.dyeA, 4), b = upload(fields.dyeB, 4), c = upload(fields.dyeC, 4), o = upload(fields.obstacle, 1);
    this.blit(P.copy, this.velocity.read, {uSource: v.texture});
    this.blit(P.copy3, this.dye.read, {uA: a.texture, uB: b.texture, uC: c.texture});
    this.blit(P.copy, this.obstacle.read, {uSource: o.texture});
    [v, a, b, c, o].forEach(t => t.dispose());
    this.pressure.clear();
  }
}

const LUT_STEPS = 64;  // mixbox's table: 64 levels per sRGB channel, laid out as 8 x 8 tiles of 64 x 64 in a 512 x 512 texture
let lutPixels = null;  // built once per page; each GL context gets its own texture from it

/**
 * Command. The mixbox rgb→latent table as a texture for this GL context. mixbox's own lutTexture caches one texture
 * for the first context it sees, which is wrong for a second canvas; this rebuilds the same table from rgbToLatent
 * (exact at the grid points) and uploads it per context.
 *
 * @param {WebGL2RenderingContext} gl
 * @returns {WebGLTexture}
 */
function lutTexture(gl) {
  const size = LUT_STEPS * Math.sqrt(LUT_STEPS);
  if (!lutPixels) {
    lutPixels = new Uint8Array(size * size * 4);
    const level = i => i * 255 / (LUT_STEPS - 1);
    for (let b = 0; b < LUT_STEPS; b++) for (let g = 0; g < LUT_STEPS; g++) for (let r = 0; r < LUT_STEPS; r++) {
      const z = mixbox.floatRgbToLatent(level(r) / 255, level(g) / 255, level(b) / 255);
      const x = (b % 8) * LUT_STEPS + r, y = Math.floor(b / 8) * LUT_STEPS + g, o = (x + y * size) * 4;
      lutPixels[o] = Math.round(z[0] * 255); lutPixels[o + 1] = Math.round(z[1] * 255); lutPixels[o + 2] = Math.round(z[2] * 255); lutPixels[o + 3] = 255;
    }
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, lutPixels);
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return texture;
}

/**
 * Pure function. Unit vector.
 *
 * @param {number[]} v
 * @returns {number[]}
 *
 * @example normalize([3, 0, 4]) // [0.6, 0, 0.8]
 */
function normalize(v) {
  const n = Math.hypot(...v) || 1;
  return v.map(x => x / n);
}
