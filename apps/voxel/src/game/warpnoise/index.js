/**
 * The warped-noise view (P on, Shift+P options): the owner's research, "Infinite-Resolution Integral Noise Warping for Diffusion
 * Models" (Deng, Lin, Li, Smirnov, Burgert, Yu, Dedun, Taghavi, ICLR 2025), running on the game's own motion.
 *
 * Every frame the noise of the last frame is moved along the exact motion of every pixel, so it sticks to the world, and it is split and
 * rescaled where the world stretches (math.js splitShares), so every frame on its own is still white Gaussian noise. Coordinates are
 * always rounded (each pixel takes one whole source pixel) and everything runs at device pixels; both are fixed (owner, msg 194).
 *
 * Passes, after the game has drawn its frame to the canvas (all at the drawing buffer size, see shaders.js for the texture layouts):
 *   1. copy the canvas into `scene`;
 *   2. motion: the scene again, every mesh with its last world matrix and the last camera, into `motion` (+ depth);
 *   3. map: each pixel's source pixel on the last frame, or fresh noise where the surface was hidden or off screen;
 *   4. scatter: one point per pixel adds (1, Z) at its source, so each source knows how many pixels take it;
 *   5. gather: the new noise from the source's value, the count and the pixel's own Z;
 *   6. optional blue-noise high pass and stars; 7. display to the canvas.
 * Off, nothing runs and nothing is allocated: render.js calls frame() only when `on`, and turning it off frees every target.
 */
import * as THREE from "three";
import {PostPass} from "../shaders/post.js";
import {CUT_DISTANCE} from "../effects/blur.js";
import {WARP_DEFAULTS, WARP_MODES} from "./options.js";
import {BLUE_INV_SIGMA, blueSigma, gaussWeights, focalPx} from "./math.js";
import {WIND_GLSL} from "../wind/index.js";
import {MAX_SWAY_BLOCKS, LEAF_BEND, FOAM_DRIFT} from "../shaders/chunk.js";
import {FULLSCREEN_VERT, motionVert, MOTION_FRAG, MAP_FRAG, SCATTER_VERT, SCATTER_FRAG, GATHER_FRAG, BLUE_FRAG, STARS_FRAG, DILATE_FRAG, DISPLAY_FRAG} from "./shaders.js";

/** Blue-noise blur radius in pixels (the demo's RADIUS; gaussWeights gives 2r + 1 = 9 taps, the size of the shader's uW array). */
const BLUE_RADIUS = 4;
/** Motion view: a pixel moving this share of the screen height per frame shows its full colour. */
const MOTION_FULL_SHARE = 0.02;
const MODE_INDEX = Object.fromEntries(WARP_MODES.map(([id], i) => [id, i]));

export class WarpNoise {
  /** @param {import("../render.js").Renderer} renderer */
  constructor(renderer) {
    this.renderer = renderer;
    this.on = false;
    this.options = {...WARP_DEFAULTS};
    this.targets = null;       // allocated on the first frame that is on, freed when turned off
    this.frameNo = 0;
    this.lastCost = 0;         // CPU milliseconds of the last frame() (encoding the passes; the GPU time is not visible from here)
    this.prevModel = new WeakMap(); // object -> {m: last world matrix, frame}
    this.prevViewProj = new THREE.Matrix4(); this.prevViewProjFrame = new THREE.Matrix4(); this.shift = new THREE.Matrix4(); // the last frame's camera, and for the shader the same times the origin's move (frame positions) this.prevSkyViewProj = new THREE.Matrix4(); this.lastCamPos = new THREE.Vector3();
    this.scratch = {vp: new THREE.Matrix4(), sky: new THREE.Matrix4(), rot: new THREE.Matrix4(), size: new THREE.Vector2(), clear: new THREE.Color()};
    this.hidden = [];
  }

  /** Query. Whether this browser can run the view (float render targets). */
  get supported() { return PostPass.supported(this.renderer.gl); }

  /**
   * Command. Turns the view on or off. On switches the canvas to device pixels (render.js applyPixelRatio); off frees every GPU target.
   * @throws {Error} when the browser has no float render targets
   */
  setOn(on) {
    if (on === this.on) return;
    if (on && !this.supported) throw new Error("The warped-noise view needs float render targets, which this browser does not offer");
    this.on = on;
    if (!on) this.free();
    this.renderer.applyPixelRatio();
  }

  /** Command. Changes options (missing keys keep their value; keys of an old save that are gone fall back to the defaults). */
  setOptions(patch = {}) { this.options = {...WARP_DEFAULTS, ...this.options, ...patch}; }

  /** Command (allocates). Makes the targets and materials for a W x H drawing buffer. */
  allocate(W, H) {
    const gl = this.renderer.gl;
    const floatOk = gl.extensions.has("EXT_color_buffer_float");
    const rt = (type, extra = {}) => new THREE.WebGLRenderTarget(W, H, {type, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, ...extra});
    const half = THREE.HalfFloatType;
    const scene = new THREE.FramebufferTexture(W, H);
    scene.format = THREE.RGBFormat; // the canvas has no alpha channel (WebGLRenderer alpha: false); a copy may not add channels
    scene.internalFormat = "RGB8"; // three.js leaves RGB + unsigned byte unsized, which texStorage2D rejects
    scene.minFilter = scene.magFilter = THREE.NearestFilter;
    // one point per pixel: gl_VertexID is the column (W vertices), gl_InstanceID the row (H instances)
    const points = new THREE.InstancedBufferGeometry();
    points.setAttribute("position", new THREE.BufferAttribute(new Float32Array(W * 3), 3));
    points.instanceCount = H;
    this.targets = {
      W, H, scene, points,
      motion: rt(half, {depthBuffer: true}),
      map: rt(floatOk ? THREE.FloatType : half), // offsets are whole pixels: a half float holds them exactly up to 2048
      count: rt(half),
      state: [rt(half, {count: 2}), rt(half, {count: 2})],
      blue: null, stars: null,
    };
    this.scatterMesh.geometry = points;
  }

  /** Command. Frees every GPU target (the view is off, or the size changed). */
  free() {
    const t = this.targets;
    if (!t) return;
    t.scene.dispose(); t.points.dispose();
    for (const r of [t.motion, t.map, t.count, ...t.state, ...(t.blue ?? []), ...(t.stars ?? [])]) r.dispose();
    this.targets = null;
  }

  /** Command. Materials and the fullscreen triangle, made once on the first frame. */
  makeMaterials() {
    const raw = (fragmentShader, uniforms, extra = {}) => new THREE.RawShaderMaterial({glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra});
    const tex = () => ({value: null}), size = {value: new THREE.Vector2()};
    this.size = size;
    const shared = this.renderer.uniforms, wind = {uWindStrength: shared.uWindStrength ?? {value: 0}, uGustDrift: shared.uGustDrift ?? {value: new THREE.Vector2()}};
    // the last frame's wind, for the sway where a plant was (copied from the live uniforms at the end of every frame)
    this.windPrev = {uTimeP: {value: 0}, uWindDirP: {value: new THREE.Vector2()}, uWindStrengthP: {value: 0}, uGustDriftP: {value: new THREE.Vector2()}};
    this.windNow = {uTime: shared.uTime, uWindDir: shared.uWindDir, ...wind};
    this.motionMat = new THREE.ShaderMaterial({glslVersion: THREE.GLSL3, vertexShader: motionVert({wind: WIND_GLSL, maxSway: MAX_SWAY_BLOCKS, leafBend: LEAF_BEND, flowDrift: FOAM_DRIFT}),
      fragmentShader: MOTION_FRAG, side: THREE.DoubleSide,
      uniforms: {uViewProj: {value: new THREE.Matrix4()}, uPrevViewProj: {value: this.prevViewProjFrame}, uPrevModel: {value: new THREE.Matrix4()}, uModelFrame: {value: new THREE.Matrix4()}, uSize: size, uChunk: {value: 0}, uSway: {value: 0}, uFlowDt: {value: 0},
        uWaterLayer: shared.uWaterLayer, uInfo: shared.uInfo, ...this.windNow, ...this.windPrev}});
    this.motionMat.onBeforeRender = (r, scene, camera, geometry, object) => this.prevModelFor(object);
    this.mapMat = raw(MAP_FRAG, {uMotion: tex(), uState1: tex(), uSkyReproj: {value: new THREE.Matrix4()}, uSize: size, uCarry: {value: 1}});
    this.gatherMat = raw(GATHER_FRAG, {uMap: tex(), uCount: tex(), uState0: tex(), uMotion: tex(), uFrame: {value: 0}, uReset: {value: 1}});
    this.blueMat = raw(BLUE_FRAG, {uSrc: tex(), uOrig: tex(), uDir: {value: new THREE.Vector2()}, uW: {value: gaussWeights(blueSigma(), BLUE_RADIUS)}, uHigh: {value: 0}, uInv: {value: 1}, uSize: size});
    this.starsMat = raw(STARS_FRAG, {uNoise: tex(), uScene: tex(), uDensity: {value: 0}, uFloor: {value: 0}, uGamma: {value: 1}, uSceneColor: {value: 0}});
    this.dilateMat = raw(DILATE_FRAG, {uSrc: tex(), uDir: {value: new THREE.Vector2()}, uLo: {value: 0}, uHi: {value: 0}, uSize: size});
    this.displayMat = raw(DISPLAY_FRAG, {uScene: tex(), uNoise: tex(), uStars: tex(), uMap: tex(), uMotion: tex(), uMode: {value: 0}, uGrey: {value: 0}, uUniform: {value: 1},
      uThreshold: {value: 0}, uThresholdValue: {value: 0.5}, uMix: {value: 0.25}, uMotionScale: {value: 1}, uSize: size, uStereo: {value: 0}, uSwap: {value: 0}, uIpdPx: {value: 0}, uShift: {value: 0}});
    const scatterMat = new THREE.RawShaderMaterial({glslVersion: THREE.GLSL3, vertexShader: SCATTER_VERT, fragmentShader: SCATTER_FRAG, uniforms: {uMap: tex(), uSize: size, uFrame: {value: 0}},
      depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor});
    this.scatterMesh = new THREE.Points(new THREE.BufferGeometry(), scatterMat);
    this.scatterMesh.frustumCulled = false;
    this.scatterScene = new THREE.Scene().add(this.scatterMesh);
    const tri = new THREE.BufferGeometry();
    tri.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(tri, this.mapMat);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene().add(this.quad);
    this.ortho = new THREE.OrthographicCamera();
  }

  /** Command. Draws one fullscreen pass of `material` into `target` (null = the canvas). */
  pass(material, target) {
    this.quad.material = material;
    this.renderer.gl.setRenderTarget(target);
    this.renderer.gl.render(this.quadScene, this.ortho);
  }

  /**
   * Command. Sets the motion material's last world matrix for the object about to be drawn (called by three.js per object), and keeps
   * the current one for the next frame. An object not drawn on the last frame (new, or culled then) counts as not moving. Block meshes
   * get the block shader's own movement too (uChunk: sway and water flow).
   */
  prevModelFor(object) {
    const mu = this.motionMat.uniforms, u = mu.uPrevModel.value, kept = this.prevModel.get(object), r = this.renderer, back = this.shift.makeTranslation(-r.origin[0], -r.origin[1], -r.origin[2]);
    mu.uChunk.value = object.material === r.opaqueMaterial || object.material === r.blendMaterial ? 1 : 0;
    if (kept && kept.frame === this.frameNo - 1) u.copy(kept.m); else u.copy(object.matrixWorld);
    u.premultiply(back); // the world matrix minus the render origin: small numbers (float64 here, float32 on the card)
    mu.uModelFrame.value.copy(object.matrixWorld).premultiply(back);
    if (kept) { kept.m.copy(object.matrixWorld); kept.frame = this.frameNo; } else this.prevModel.set(object, {m: object.matrixWorld.clone(), frame: this.frameNo});
    this.motionMat.uniformsNeedUpdate = true;
  }

  /**
   * Query. Whether a drawn object takes part in the motion pass: opaque meshes that write depth (blocks, far land, creatures, items, the
   * hand) and the blended block meshes (water, glass). Particles, the sky and other see-through effects are left out: their pixels take
   * the motion of what lies behind them.
   */
  takesMotion(o) {
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!o.isMesh || !m) return false;
    if (m === this.renderer.blendMaterial) return true;
    return !m.transparent && m.depthWrite !== false && m.colorWrite !== false;
  }

  /** Command. The motion pass: hides what takes no part, draws the scene and the hand with the motion material, then restores. */
  motionPass(cam) {
    const gl = this.renderer.gl, hidden = this.hidden;
    const hide = o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !this.takesMotion(o)) { o.visible = false; hidden.push(o); } };
    const scenes = [this.renderer.scene, this.renderer.handScene];
    gl.setRenderTarget(this.targets.motion);
    gl.getClearColor(this.scratch.clear); const alpha = gl.getClearAlpha();
    gl.setClearColor(0x000000, 0);
    gl.clear(true, true, false);
    for (const [i, scene] of scenes.entries()) {
      if (i === 1 && !scene.children.length) continue;
      scene.traverseVisible(hide);
      scene.overrideMaterial = this.motionMat;
      if (i === 1) gl.clearDepth();
      gl.render(scene, cam);
      scene.overrideMaterial = null;
      for (const o of hidden) o.visible = true;
      hidden.length = 0;
    }
    gl.setClearColor(this.scratch.clear, alpha);
  }

  /**
   * Command. Runs every pass and draws the view over the canvas. Called by the renderer after the frame, while `on`.
   * @param {THREE.PerspectiveCamera} cam - the frame's camera, matrices up to date
   */
  frame(cam) {
    const started = performance.now();
    const gl = this.renderer.gl, o = this.options, sc = this.scratch;
    if (!this.motionMat) this.makeMaterials();
    if (gl.getPixelRatio() !== (devicePixelRatio || 1)) this.renderer.applyPixelRatio(); // the window moved to a screen with another pixel density
    gl.getDrawingBufferSize(sc.size);
    const W = sc.size.x, H = sc.size.y;
    let reset = false;
    if (!this.targets || this.targets.W !== W || this.targets.H !== H) { this.free(); this.allocate(W, H); reset = true; }
    const vp = sc.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    sc.rot.copy(cam.matrixWorldInverse).setPosition(0, 0, 0);
    const skyVP = sc.sky.multiplyMatrices(cam.projectionMatrix, sc.rot);
    if (this.frameNo === 0 || cam.position.distanceTo(this.lastCamPos) > CUT_DISTANCE) reset = true; // placed, not moved (teleport, respawn)
    if (reset) { this.prevViewProj.copy(vp); this.prevSkyViewProj.copy(skyVP); this.keepWind(); }
    const mu = this.motionMat.uniforms;
    const toWorld = this.shift.makeTranslation(...this.renderer.origin);
    mu.uViewProj.value.copy(vp).multiply(toWorld); // a frame position to clip space
    this.prevViewProjFrame.copy(this.prevViewProj).multiply(toWorld);
    mu.uSway.value = this.renderer.quality >= 1 ? 1 : 0; // the block shader sways plants from Balanced up (#if Q >= 1)
    mu.uFlowDt.value = this.windNow.uTime.value - this.windPrev.uTimeP.value;
    const t = this.targets;
    this.size.value.set(W, H);

    gl.setRenderTarget(null);
    gl.copyFramebufferToTexture(t.scene);
    this.motionPass(cam);

    const warp = !o.lock || reset, map = warp || o.mode === "motion";
    const [prev, next] = t.state;
    if (map && !reset) {
      const u = this.mapMat.uniforms;
      u.uMotion.value = t.motion.texture; u.uState1.value = prev.textures[1]; u.uCarry.value = o.carry ? 1 : 0;
      // a camera that did not turn gets exactly no sky motion (M · M⁻¹ in floats is only nearly the identity, and the carry would add it up)
      if (skyVP.equals(this.prevSkyViewProj)) u.uSkyReproj.value.identity();
      else u.uSkyReproj.value.copy(this.prevSkyViewProj).multiply(sc.rot.copy(skyVP).invert());
      this.pass(this.mapMat, t.map);
    }
    if (warp) {
      if (!reset) {
        gl.setRenderTarget(t.count);
        gl.getClearColor(sc.clear); const alpha = gl.getClearAlpha();
        gl.setClearColor(0x000000, 0); gl.clear(true, false, false); gl.setClearColor(sc.clear, alpha);
        const su = this.scatterMesh.material.uniforms;
        su.uMap.value = t.map.texture; su.uFrame.value = this.frameNo;
        gl.render(this.scatterScene, this.ortho);
      }
      const g = this.gatherMat.uniforms;
      g.uMap.value = t.map.texture; g.uCount.value = t.count.texture; g.uState0.value = prev.textures[0]; g.uMotion.value = t.motion.texture;
      g.uFrame.value = this.frameNo; g.uReset.value = reset ? 1 : 0;
      this.pass(this.gatherMat, next);
      t.state = [next, prev];
    }
    let noise = t.state[0].textures[0];
    if (o.blue) noise = this.blueNoise(noise, o.blueSteps);
    const stars = o.mode === "stars" ? this.starField(noise, o) : null;

    const d = this.displayMat.uniforms;
    d.uScene.value = t.scene; d.uNoise.value = noise; d.uStars.value = stars; d.uMap.value = t.map.texture; d.uMotion.value = t.motion.texture;
    d.uMode.value = MODE_INDEX[o.mode]; d.uGrey.value = o.grey ? 1 : 0; d.uUniform.value = o.uniform ? 1 : 0;
    d.uThreshold.value = o.threshold ? 1 : 0; d.uThresholdValue.value = o.thresholdValue; d.uMix.value = o.mixStrength;
    d.uMotionScale.value = MOTION_FULL_SHARE * H;
    d.uStereo.value = o.stereo === "anaglyph" ? 1 : 0; d.uSwap.value = o.stereoSwap ? 1 : 0;
    d.uIpdPx.value = focalPx(H, cam.fov) * o.eyeDistance; d.uShift.value = o.depthShift;
    this.pass(this.displayMat, null);

    this.prevViewProj.copy(vp); this.prevSkyViewProj.copy(skyVP); this.lastCamPos.copy(cam.position); this.keepWind();
    this.frameNo++;
    this.lastCost = performance.now() - started;
  }

  /** Command. Copies the live wind uniforms into the last-frame ones (end of a frame, and on a reset). */
  keepWind() {
    const n = this.windNow, p = this.windPrev;
    p.uTimeP.value = n.uTime.value; p.uWindDirP.value.copy(n.uWindDir.value); p.uWindStrengthP.value = n.uWindStrength.value; p.uGustDriftP.value.copy(n.uGustDrift.value);
  }

  /**
   * Command. Blue noise for display (the owner's demo): `steps` times, noise minus its Gaussian blur, renormalized. The warp keeps
   * working on the white noise. Returns the texture to show.
   * @param {THREE.Texture} white @param {number} steps - 1 to 10 (BLUE_INV_SIGMA has 10 entries)
   */
  blueNoise(white, steps) {
    const t = this.targets, u = this.blueMat.uniforms;
    if (!t.blue) { const mk = () => new THREE.WebGLRenderTarget(t.W, t.H, {type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false}); t.blue = [mk(), mk(), mk()]; }
    const [tmp, a, b] = t.blue;
    let src = white, out = a;
    for (let i = 0; i < steps; i++) {
      u.uSrc.value = src; u.uDir.value.set(1, 0); u.uHigh.value = 0;
      this.pass(this.blueMat, tmp);
      u.uSrc.value = tmp.texture; u.uOrig.value = src; u.uDir.value.set(0, 1); u.uHigh.value = 1; u.uInv.value = BLUE_INV_SIGMA[i];
      this.pass(this.blueMat, out);
      src = out.texture; out = out === a ? b : a;
    }
    return src;
  }

  /** Command. The star field (one pixel per star), grown to `starSize` squares. Returns its texture. */
  starField(noise, o) {
    const t = this.targets, u = this.starsMat.uniforms;
    if (!t.stars) { const mk = () => new THREE.WebGLRenderTarget(t.W, t.H, {minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false}); t.stars = [mk(), mk()]; }
    const [a, b] = t.stars;
    u.uNoise.value = noise; u.uScene.value = t.scene; u.uDensity.value = Math.pow(10, o.starDensity); u.uFloor.value = o.starFloor; u.uGamma.value = o.starGamma;
    u.uSceneColor.value = o.starColor === "scene" ? 1 : 0;
    this.pass(this.starsMat, a);
    const size = Math.max(1, Math.round(o.starSize));
    if (size === 1) return a.texture;
    const lo = -Math.floor((size - 1) / 2), hi = lo + size - 1, du = this.dilateMat.uniforms;
    du.uLo.value = lo; du.uHi.value = hi;
    du.uSrc.value = a.texture; du.uDir.value.set(1, 0); this.pass(this.dilateMat, b);
    du.uSrc.value = b.texture; du.uDir.value.set(0, 1); this.pass(this.dilateMat, a);
    return a.texture;
  }

  /** Command. Frees everything. */
  dispose() {
    this.free();
    for (const m of [this.motionMat, this.mapMat, this.gatherMat, this.blueMat, this.starsMat, this.dilateMat, this.displayMat, this.scatterMesh?.material]) m?.dispose();
    this.quad?.geometry.dispose();
  }
}
