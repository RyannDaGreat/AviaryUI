/**
 * The render engine: one WebGL2 canvas that path-traces the document progressively, with an editor overlay
 * (transform gizmo, selection box, light outlines), orbit navigation, picking, focus picking and PNG export.
 *
 * Progressive loop: while anything changes (camera moving, a slider dragging) a quarter-resolution tracer shows one
 * fresh sample per frame, denoised; once still for SETTLE_MS the full-resolution tracer accumulates until the viewport
 * sample limit. The path tracer itself is three-gpu-pathtracer's WebGL2 renderer (BVH in float textures, GGX
 * materials, rough glass, clear coat, area lights, environment importance sampling with MIS, thin-lens DOF).
 */
import * as THREE from "three";
import {OrbitControls} from "three/examples/jsm/controls/OrbitControls.js";
import {TransformControls} from "three/examples/jsm/controls/TransformControls.js";
import {WebGLPathTracer, PhysicalCamera} from "three-gpu-pathtracer";
import {PathTracingRenderer} from "three-gpu-pathtracer/src/core/PathTracingRenderer.js";
import {computeBoundsTree, disposeBoundsTree, acceleratedRaycast} from "three-mesh-bvh";
import {SceneSync} from "../scene/build.js";
import {environmentTexture, environmentKey} from "./environment.js";
import {DisplayPass} from "./display.js";
import {Denoiser} from "./denoise.js";
import {patchShader} from "./shaderPatches.js";

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;  // picking on 100k-triangle meshes stays instant

const DEG = Math.PI / 180;
const SETTLE_MS = 160;          // still this long after the last change before full resolution starts
const CLICK_SLOP_PX = 4;        // a press that moves less than this is a click (select), not an orbit
const PREVIEW_SCALE = 0.25;     // the moving preview traces one pixel per 4 x 4 screen pixels
const NO_DOF_FSTOP = 1e9;       // DOF off: a pinhole-sized aperture, so the shader's DOF branch never recompiles
const FRAME_BUDGET_MS = 30;     // add samples per frame while frames stay faster than this, remove when slower
const SELECTED_COLOR = "#ffb020";      // the selection box and a selected light: amber, the 3D-editor convention, visible on any render and in both UI modes
const LIGHT_OUTLINE_COLOR = "#e8e8e8"; // resting light outlines: near-white lines read over dark and light renders alike
const LIGHT_OUTLINE_OPACITY = 0.85;    // a little see-through, so an outline never hides the pixel it crosses
const DISK_OUTLINE_SEGMENTS = 48;      // a disk light outline: round at any zoom
const LIGHT_TICK_LENGTH = 0.8;         // the direction tick, as a fraction of the light half-size
const DENOISE_GROWTH = 1.25;    // rerun the denoiser when samples grew 25%: about 11% less noise, the smallest step the eye notices
const FINAL_TILE_PX = 512;     // final renders trace in tiles this big, so one draw call never runs long enough to reset the GPU

export class Engine {
  /**
   * Args:
   *   canvas (HTMLCanvasElement): the viewport canvas (sized by CSS)
   *   events ({onStats, onCamera, onTransform, onSelect, onFocus}): callbacks to the app
   */
  constructor(canvas, events) {
    this.canvas = canvas;
    this.events = events;
    this.renderer = new THREE.WebGLRenderer({canvas, antialias: false, alpha: false, powerPreference: "high-performance"});
    this.renderer.toneMapping = THREE.NoToneMapping;  // DisplayPass tone maps
    this.renderer.setPixelRatio(1);
    this.scene = new THREE.Scene();
    this.sync = new SceneSync(this.scene);
    this.overlay = new THREE.Scene();
    this.camera = new PhysicalCamera(40, 1, 0.01, 1000);
    this.tracer = new WebGLPathTracer(this.renderer);
    this.full = this.tracer._pathTracer;        // pinned three-gpu-pathtracer 0.0.28: the tracer's own renderers, driven here so the
    this.preview = this.tracer._lowResPathTracer;  // loop can show the denoised preview while moving and the full image when still
    this.preview.material = this.full.material;
    this.patches = patchShader(this.full.material);  // {lightsVisible, glassShadows} uniforms
    this.display = new DisplayPass();
    this.denoisers = {full: new Denoiser(this.renderer), preview: new Denoiser(this.renderer)};  // one per image size, so switching never redraws a G-buffer
    this.version = 0;  // counts restarts: a denoiser redraws its G-buffer when it changes
    this.settings = {render: null, world: null};
    this.envKey = null;
    this.envTexture = null;
    this.selected = null;
    this.lastChange = performance.now();
    this.samplesPerFrame = 1;
    this.viewportSamples = 2048;
    this.denoise = true;
    this.paused = false;
    this.offline = false;
    this.ready = false;  // nothing is traced before the first document: tracing the empty scene would compile the shader with other defines, then compile it again
    this.focusMode = false;
    this.scale = 1;
    this.mode = "compiling";
    this.startTime = performance.now();

    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.18;
    this.orbit.screenSpacePanning = true;
    this.orbit.addEventListener("change", () => this.cameraMoved());
    this.orbit.addEventListener("end", () => this.events.onCamera?.(this.cameraState(), true));

    this.gizmo = new TransformControls(this.camera, canvas);
    this.gizmo.setSize(0.85);
    this.overlay.add(this.gizmo.getHelper());
    this.gizmo.addEventListener("dragging-changed", event => {
      this.orbit.enabled = !event.value;
      if (!event.value && this.selected) this.events.onTransform?.(this.selected, this.nodeTransform(this.selected), true);
    });
    this.gizmo.addEventListener("objectChange", () => { if (this.selected) this.events.onTransform?.(this.selected, this.nodeTransform(this.selected), false); });

    this.selectionBox = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color(SELECTED_COLOR));
    this.selectionBox.visible = false;
    this.overlay.add(this.selectionBox);
    this.lightHelpers = new THREE.Group();
    this.overlay.add(this.lightHelpers);

    this.bindPointer();
    this.loop = this.loop.bind(this);
    this.frame = requestAnimationFrame(this.loop);
  }

  /** Command. Remembers a change: restart accumulation and show the fast preview until things settle. */
  restart() {
    this.version++;
    this.full.reset();
    this.preview.reset();
    this.lastChange = performance.now();
    this.startTime = this.lastChange;
  }

  /** Command. The orbit controls moved the camera: push it to the tracer and tell the app (not an undo step). */
  cameraMoved() {
    this.camera.updateMatrixWorld();
    this.tracer.updateCamera();
    this.restart();
    this.events.onCamera?.(this.cameraState(), false);
  }

  /** Query. The camera as document fields. */
  cameraState() {
    return {position: this.camera.position.toArray().map(round4), target: this.orbit.target.toArray().map(round4)};
  }

  /**
   * Command. Brings the renderer in line with a plain (non-proxy) document. Cheap when nothing changed.
   *
   * Args:
   *   doc (object): the document
   */
  setDoc(doc) {
    const changes = this.sync.sync(doc);
    let changed = false;
    if (changes.geometry !== "none") { this.tracer.setScene(this.scene, this.camera); changed = true; }
    else {
      if (changes.materials) { this.tracer.updateMaterials(); changed = true; }
      if (changes.lights) { this.tracer.updateLights(); changed = true; }
    }
    if (this.applyWorld(doc.world)) changed = true;
    if (this.applyCamera(doc.camera)) changed = true;
    if (this.applyRender(doc.render)) changed = true;
    this.rebuildLightHelpers(doc);
    this.updateSelectionHelper();
    if (changed) this.restart();
    this.ready = true;
  }

  /**
   * Command. Applies world settings: rebakes the environment only when its shape changed.
   *
   * Returns:
   *   boolean: whether anything changed
   */
  applyWorld(world) {
    const json = JSON.stringify(world);
    if (this.settings.world === json) return false;
    this.settings.world = json;
    const key = environmentKey(world);
    if (key !== this.envKey) {
      this.envTexture?.dispose();
      this.envTexture = environmentTexture(world);
      this.envKey = key;
    }
    const scene = this.scene;
    scene.environment = this.envTexture;
    scene.environmentIntensity = world.intensity;
    scene.environmentRotation.set(0, world.rotation * DEG, 0);
    scene.background = world.background === "color" ? new THREE.Color(world.backgroundColor) : this.envTexture;
    scene.backgroundIntensity = world.background === "color" ? 1 : world.intensity;
    scene.backgroundRotation.set(0, world.rotation * DEG, 0);
    scene.backgroundBlurriness = world.backgroundBlur;
    this.tracer.updateEnvironment();
    return true;
  }

  /**
   * Command. Applies document camera fields to the camera and orbit target.
   *
   * Returns:
   *   boolean: whether anything changed
   */
  applyCamera(state) {
    const json = JSON.stringify(state), current = this.cameraState();
    if (this.settings.camera === json) return false;
    this.settings.camera = json;
    const camera = this.camera;
    if (JSON.stringify(current.position) !== JSON.stringify(state.position.map(round4))) camera.position.fromArray(state.position);
    if (JSON.stringify(current.target) !== JSON.stringify(state.target.map(round4))) this.orbit.target.fromArray(state.target);
    camera.filmGauge = 35;
    camera.setFocalLength(state.focalLength);
    camera.fStop = state.dof ? state.fStop : NO_DOF_FSTOP;
    camera.focusDistance = state.focusDistance;
    camera.apertureBlades = state.apertureBlades;
    camera.lookAt(this.orbit.target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.tracer.updateCamera();
    return true;
  }

  /**
   * Command. Applies render settings (bounces, MIS, glossy filter). Exposure and tone mapping apply at display time.
   *
   * Returns:
   *   boolean: whether the traced image must restart
   */
  applyRender(render) {
    const previous = this.settings.render;
    this.settings.render = render;
    if (previous && ["bounces", "transmissiveBounces", "mis", "filterGlossy", "lightsVisible", "glassShadows"].every(key => previous[key] === render[key])) return false;
    this.patches.lightsVisible.value = render.lightsVisible;
    this.patches.glassShadows.value = render.glassShadows;
    this.tracer.bounces = render.bounces;
    this.tracer.transmissiveBounces = render.transmissiveBounces;
    this.tracer.multipleImportanceSampling = render.mis;
    this.tracer.filterGlossyFactor = render.filterGlossy;
    return true;
  }

  /**
   * Command. Selects an object: the gizmo attaches to it and a box outlines it. null clears the selection.
   */
  select(id) {
    this.selected = id;
    const node = id ? this.sync.node(id) : null;
    if (node) this.gizmo.attach(node); else this.gizmo.detach();
    this.updateSelectionHelper();
  }

  /** Command. Sets the gizmo mode: "translate", "rotate" or "scale". */
  setGizmoMode(mode) {
    this.gizmo.setMode(mode);
  }

  /** Command. Fits the selection box to the selected mesh. */
  updateSelectionHelper() {
    const node = this.selected ? this.sync.node(this.selected) : null;
    const isMesh = Boolean(node?.isMesh && node.visible);
    this.selectionBox.visible = isMesh;
    if (isMesh) this.selectionBox.box.setFromObject(node, true);
    for (const helper of this.lightHelpers.children) helper.material.color.set(helper.userData.id === this.selected ? SELECTED_COLOR : LIGHT_OUTLINE_COLOR);
  }

  /** Command. Draws an outline and a direction tick for every light, and keeps an invisible plane to pick it by. */
  rebuildLightHelpers(doc) {
    for (const helper of [...this.lightHelpers.children]) { helper.geometry.dispose(); helper.material.dispose(); this.lightHelpers.remove(helper); }
    for (const object of doc.objects) {
      if (object.type !== "light" || !object.visible) continue;
      const {width, height, shape} = object.params, w = width * Math.abs(object.scale[0]) / 2, h = (shape === "disk" ? width : height) * Math.abs(object.scale[2]) / 2;
      const points = [];
      if (shape === "disk") for (let i = 0; i < DISK_OUTLINE_SEGMENTS; i++) { const a = i / DISK_OUTLINE_SEGMENTS * 2 * Math.PI, b = (i + 1) / DISK_OUTLINE_SEGMENTS * 2 * Math.PI; points.push(Math.cos(a) * w, 0, Math.sin(a) * h, Math.cos(b) * w, 0, Math.sin(b) * h); }
      else points.push(-w, 0, -h, w, 0, -h, w, 0, -h, w, 0, h, w, 0, h, -w, 0, h, -w, 0, h, -w, 0, -h);
      const tick = Math.max(w, h) * LIGHT_TICK_LENGTH;
      points.push(0, 0, 0, 0, -tick, 0);
      const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
      const helper = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({color: LIGHT_OUTLINE_COLOR, depthTest: false, transparent: true, opacity: LIGHT_OUTLINE_OPACITY}));
      helper.position.fromArray(object.position);
      helper.rotation.set(object.rotation[0] * DEG, object.rotation[1] * DEG, object.rotation[2] * DEG);
      helper.userData.id = object.id;
      helper.userData.half = [w, h];
      this.lightHelpers.add(helper);
    }
  }

  /** Query. The current transform of an object's node as document fields (degrees). */
  nodeTransform(id) {
    const node = this.sync.node(id);
    const helper = this.lightHelpers.children.find(each => each.userData.id === id);
    if (helper) { helper.position.copy(node.position); helper.rotation.copy(node.rotation); }
    return {
      position: node.position.toArray().map(round4),
      rotation: [node.rotation.x, node.rotation.y, node.rotation.z].map(angle => round4(angle / DEG)),
      scale: node.scale.toArray().map(round4),
    };
  }

  /** Command. Clicks select objects (or set focus in focus mode); drags orbit. */
  bindPointer() {
    let down = null;
    this.canvas.addEventListener("pointerdown", event => { down = {x: event.clientX, y: event.clientY, gizmo: !this.focusMode && (this.gizmo.dragging || this.gizmo.axis !== null)}; });
    this.canvas.addEventListener("pointerup", event => {
      if (!down || down.gizmo || Math.hypot(event.clientX - down.x, event.clientY - down.y) > CLICK_SLOP_PX || event.button !== 0) { down = null; return; }
      down = null;
      const hit = this.pick(event.clientX, event.clientY);
      if (this.focusMode) {
        this.focusMode = false;
        this.events.onFocus?.(hit ? round4(hit.point.clone().sub(this.camera.position).dot(this.camera.getWorldDirection(new THREE.Vector3()))) : null);  // null: the click missed, focus mode still ends
        return;
      }
      this.events.onSelect?.(hit?.id ?? null);
    });
  }

  /**
   * Query. The nearest object under a screen point.
   *
   * Args:
   *   clientX, clientY (number): window coordinates
   *
   * Returns:
   *   {id, point: THREE.Vector3, distance} | null
   */
  pick(clientX, clientY) {
    const box = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2((clientX - box.left) / box.width * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);
    const meshes = [...this.sync.nodes.values()].filter(entry => !entry.isLight && entry.node.visible).map(entry => entry.node);
    for (const mesh of meshes) if (!mesh.geometry.boundsTree) mesh.geometry.computeBoundsTree();
    const hits = raycaster.intersectObjects(meshes, false).map(hit => ({id: hit.object.userData.id, point: hit.point, distance: hit.distance}));
    for (const helper of this.lightHelpers.children) {  // a light is hit inside its outline
      const [w, h] = helper.userData.half;
      const local = raycaster.ray.clone().applyMatrix4(helper.matrixWorld.clone().invert());
      const point = local.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
      if (point && Math.abs(point.x) <= w && Math.abs(point.z) <= h) {
        const world = point.applyMatrix4(helper.matrixWorld);
        hits.push({id: helper.userData.id, point: world, distance: world.distanceTo(raycaster.ray.origin)});
      }
    }
    hits.sort((a, b) => a.distance - b.distance);
    return hits[0] ?? null;
  }

  /** Command. Points the camera at an object (keeps the view direction), fitting it in view. */
  frameObject(id) {
    const node = this.sync.node(id);
    if (!node) return;
    const box = new THREE.Box3().setFromObject(node, true);
    const center = box.isEmpty() ? node.position.clone() : box.getCenter(new THREE.Vector3());
    const radius = box.isEmpty() ? 1 : box.getSize(new THREE.Vector3()).length() / 2;
    const distance = radius / Math.sin(this.camera.getEffectiveFOV() * DEG / 2) * 1.1;
    const direction = this.camera.position.clone().sub(this.orbit.target).normalize();
    this.orbit.target.copy(center);
    this.camera.position.copy(center).addScaledVector(direction, distance);
    this.orbit.update();
    this.events.onCamera?.(this.cameraState(), true);
  }

  /** Command. Matches the drawing buffer to the canvas size times the resolution scale. */
  resize() {
    const width = Math.max(1, Math.floor(this.canvas.clientWidth * this.scale)), height = Math.max(1, Math.floor(this.canvas.clientHeight * this.scale));
    if (this.canvas.width === width && this.canvas.height === height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.full.setSize(width, height);
    this.preview.setSize(Math.max(1, Math.floor(width * PREVIEW_SCALE)), Math.max(1, Math.floor(height * PREVIEW_SCALE)));
    this.tracer.updateCamera();
    this.restart();
  }

  /** Command. One animation frame: trace, denoise, display, overlay, report stats. */
  loop(now) {
    this.frame = requestAnimationFrame(this.loop);
    if (this.offline || !this.ready) return;
    const dt = now - (this.lastFrame ?? now);
    this.lastFrame = now;
    this.resize();
    this.orbit.update();
    if (this.selected) this.updateSelectionHelper();
    const settling = now - this.lastChange < SETTLE_MS || this.gizmo.dragging;
    const compiling = this.full.isCompiling;
    let source;
    if (compiling) { this.full.update(); this.mode = "compiling"; }
    else if (settling || this.full.samples < 1) {
      this.preview.update();
      source = this.preview;
      this.mode = "preview";
      if (!settling) this.full.update();
    } else if (this.paused || this.full.samples >= this.viewportSamples) {
      source = this.full;
      this.mode = this.paused ? "paused" : "converged";
    } else {
      if (dt && dt < FRAME_BUDGET_MS) this.samplesPerFrame = Math.min(this.samplesPerFrame + 1, 16);  // 16 per frame already saturates a desktop GPU
      else if (dt > FRAME_BUDGET_MS * 1.5) this.samplesPerFrame = Math.max(1, this.samplesPerFrame - 1);
      for (let i = 0; i < this.samplesPerFrame && this.full.samples < this.viewportSamples; i++) this.full.update();
      source = this.full;
      this.mode = "converging";
    }
    if (source) {
      const settings = this.settings.render;
      const image = this.denoise ? this.denoised(source) : source.target.texture;
      this.renderer.setRenderTarget(null);
      this.display.render(this.renderer, image, settings);
    }
    this.renderer.autoClear = false;
    this.renderer.render(this.overlay, this.camera);
    this.renderer.autoClear = true;
    this.events.onStats?.({mode: this.mode, samples: Math.floor(this.full.samples), target: this.viewportSamples, seconds: (performance.now() - this.startTime) / 1000, width: this.canvas.width, height: this.canvas.height});
  }

  /**
   * Command (runs the denoiser when due). The denoised image of a tracer. The filter reruns only when the image
   * restarted, the tracer changed, or the samples grew by DENOISE_GROWTH since the last run; in between the last result
   * is shown. Noise falls as 1/√samples, so a geometric schedule keeps the shown image as fresh as the eye can tell
   * while a converging image costs almost no filtering.
   *
   * Args:
   *   source (PathTracingRenderer): this.full or this.preview
   *
   * Returns:
   *   THREE.Texture
   */
  denoised(source) {
    const last = this.lastDenoise;
    const due = !last || last.source !== source || last.version !== this.version || source.samples >= Math.max(last.samples + 1, last.samples * DENOISE_GROWTH);
    if (!due) return last.texture;
    const denoiser = source === this.full ? this.denoisers.full : this.denoisers.preview;
    const texture = denoiser.process(source.target.texture, {samples: source.samples, scene: this.scene, camera: this.camera, version: this.version, lightsVisible: this.patches.lightsVisible.value});
    this.lastDenoise = {source, version: this.version, samples: source.samples, texture};
    return texture;
  }

  /**
   * Command (async). Renders the scene offline at a chosen size and sample count and returns a PNG.
   *
   * Args:
   *   options ({width, height, samples, denoise, onProgress(fraction, samples), signal: AbortSignal})
   *
   * Returns:
   *   Promise<Blob>: image/png
   */
  async renderImage({width, height, samples, denoise, onProgress, signal}) {
    this.offline = true;
    const renderer = this.renderer;
    const final = new PathTracingRenderer(renderer);
    const ownMaterial = final.material;  // restored before dispose: the setter cannot take null
    final.material = this.full.material;
    final.alpha = this.full.alpha;
    final.setSize(width, height);
    final.tiles.set(Math.ceil(width / FINAL_TILE_PX), Math.ceil(height / FINAL_TILE_PX));
    const camera = this.camera.clone();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    final.setCamera(camera);
    final.reset();
    const target = new THREE.WebGLRenderTarget(width, height, {type: THREE.UnsignedByteType});
    try {
      while (final.isCompiling) { final.update(); await nextFrame(); }
      while (final.samples < samples) {
        if (signal?.aborted) throw new DOMException("Render cancelled", "AbortError");
        const start = performance.now();
        while (performance.now() - start < 24 && final.samples < samples) final.update();  // keep the page responsive: about one frame of work at a time
        renderer.getContext().finish?.();
        onProgress?.(Math.min(1, final.samples / samples), Math.floor(final.samples));
        await nextFrame();
      }
      const denoiser = denoise ? new Denoiser(renderer) : null;
      const image = denoise ? denoiser.process(final.target.texture, {samples: final.samples, scene: this.scene, camera, version: 0, lightsVisible: this.patches.lightsVisible.value}) : final.target.texture;
      renderer.setRenderTarget(target);
      this.display.render(renderer, image, this.settings.render, true);
      const pixels = new Uint8Array(width * height * 4);
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
      renderer.setRenderTarget(null);
      denoiser?.dispose();
      const canvas = Object.assign(document.createElement("canvas"), {width, height});
      canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), width, height), 0, 0);
      return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("The browser could not encode the PNG.")), "image/png"));
    } finally {
      target.dispose();
      final.material = ownMaterial;  // detaches the shared material (and its recompilation listener)
      final.dispose();
      ownMaterial.dispose();
      this.full.setCamera(this.camera);
      this.offline = false;
      this.restart();
    }
  }

  /** Command. Stops the loop and frees GPU resources. */
  dispose() {
    cancelAnimationFrame(this.frame);
    this.orbit.dispose();
    this.gizmo.dispose();
    this.tracer.dispose();
    this.denoisers.full.dispose();
    this.denoisers.preview.dispose();
    this.display.dispose();
    this.renderer.dispose();
  }
}

/**
 * Pure function. Rounds to 4 decimals, so document numbers stay short.
 *
 * Examples:
 *   >>> // round4(1.234567) -> 1.2346
 */
function round4(value) {
  return Math.round(value * 1e4) / 1e4;
}

/** Command. Resolves on the next animation frame. */
function nextFrame() {
  return new Promise(resolve => requestAnimationFrame(resolve));
}
