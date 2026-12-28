// The three.js view of Penguin Graph 3D.
//
// createView(container, {onTrace, onFrame}) -> view. All items are given in MATH coordinates (z up); one
// group carries the math -> world matrix (transform.js), so the app never deals with three.js space.
//
// Render item (setObjects takes the full list each call; diffed by id, GPU buffers rebuilt only when
// `version` or `type` changes, everything else is a cheap material update):
//   {id, version, type: 'mesh'|'lines'|'points'|'arrows', visible, color: '#rrggbb', opacity 0..1,
//    colorMode: 'solid'|'value', colormap: name, valueRange: [lo, hi] (default: finite min/max of values),
//    mesh:     {positions Float32Array [N*3], normals [N*3], indices Uint32Array [T*3], values [N]}
//              style {wireframe, gridLines: Float32Array [S*2*3]|null, contours: {on, count, project}, shading: 'smooth'|'flat'}
//    segments: Float32Array [S*2*3], values?: Float32Array [S*2]           style {width px}
//    points:   Float32Array [M*3]                                          style {size px, connect}
//    arrows:   {origins [K*3], vectors [K*3], magnitudes [K], maxMagnitude} (each arrow centred on its origin)}
import * as THREE from "three";
import {OrbitControls} from "three/examples/jsm/controls/OrbitControls.js";
import {RoomEnvironment} from "three/examples/jsm/environments/RoomEnvironment.js";
import {displayMatrix, worldHalfExtents, worldToMath, mathToWorld, boundsList, insideBounds, DISPLAY_SIZE} from "./transform.js";
import {PRESETS, mathDirToWorld, easeInOutCubic, fitPoints, lerpCamera} from "./cameraMath.js";
import {nearSides} from "./guideMath.js";
import {createGuides} from "./guides.js";
import {buildItem} from "./items.js";
import {colormapTexture} from "./materials.js";
import {colormapSampler, colorizeLinear} from "./colors.js";
import {meshesToBinarySTL, meshesToAsciiSTL} from "./stl.js";

/**
 * Device pixel ratio cap. Above 2 the extra sharpness is barely visible, while the fragment work of the
 * physical material + MSAA grows with the square of the ratio (a 3x phone renders 2.25x the pixels of 2x).
 */
const MAX_PIXEL_RATIO = 2;
const FOV_DEG = 30; // narrow-ish lens: little perspective distortion of the box, still clearly 3D
const FIT_MARGIN = 1.12; // fit() leaves room around the box for tick labels
const CAMERA_ANIM_MS = 400;
const DAMPING = 0.12;
/** Orthographic frustum half-height at zoom 1, in world units; zoom scales it. */
const ORTHO_HALF = DISPLAY_SIZE;
/** Clip planes sit this fraction outside the box so geometry lying exactly on a face (floor contours) survives. */
const CLIP_SLACK = 1e-3;
/** Trace hits outside the box by more than this fraction of a span are ignored when clipping is on. */
const TRACE_SLACK = 2e-3;
const TRACE_MARKER_PX = 4.5; // marker dot radius on screen
const MARKER_HALO = 1.6; // halo radius relative to the dot: a background ring that separates it from any surface
const DROP_DASH = {dashSize: 0.025 * DISPLAY_SIZE, gapSize: 0.015 * DISPLAY_SIZE}; // world units
const DROP_OPACITY = 0.85;
const ENV_INTENSITY = 0.6; // soft room light; the key light adds shape
const KEY_LIGHT = {intensity: 1.5, position: [-2.5, 6, 3.5]}; // upper left, in front: classic three-quarter lighting
const EXPOSURE = 0.95;
const CONTOUR_WIDTH_PX = 1.4;
const DEFAULT_BOUNDS = {x: [-10, 10], y: [-10, 10], z: [-10, 10]};
const DEFAULT_OPTIONS = {
  axes: true, grid: true, box: true, labels: true, walls: false, clip: true,
  projection: "perspective", aspect: "cube", autoRotate: false,
  colors: {background: "#f7f7f7", text: "#171717", line: "#d9d9d9", accent: "#2f5fb8", panel: "#ffffff"},
  font: "system-ui, sans-serif",
};

/**
 * Command (creates a WebGL canvas inside `container`, listens to pointer and resize events).
 *
 * @param {HTMLElement} container - sized by the app; the canvas fills it
 * @param {{onTrace?: (t: {id, point: number[], value: number|null, faceIndex: number}|null) => void, onFrame?: (ms: number) => void}} callbacks
 * @returns {object} view API (see the functions returned at the bottom)
 */
export function createView(container, {onTrace, onFrame} = {}) {
  const renderer = new THREE.WebGLRenderer({antialias: true});
  Object.assign(renderer, {toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: EXPOSURE, localClippingEnabled: true});
  renderer.domElement.style.display = "block";
  renderer.domElement.style.touchAction = "none";
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = ENV_INTENSITY;
  room.dispose();
  const key = new THREE.DirectionalLight(0xffffff, KEY_LIGHT.intensity);
  key.position.set(...KEY_LIGHT.position);
  scene.add(key);

  const perspective = new THREE.PerspectiveCamera(FOV_DEG, 1, 0.01, 100);
  const orthographic = new THREE.OrthographicCamera(-ORTHO_HALF, ORTHO_HALF, ORTHO_HALF, -ORTHO_HALF, -100, 100);
  let camera = perspective;

  const mathGroup = new THREE.Group();
  mathGroup.matrixAutoUpdate = false;
  const worldGroup = new THREE.Group();
  scene.add(mathGroup, worldGroup);

  const resolution = {value: new THREE.Vector2(1, 1)};
  const guides = createGuides(resolution);
  mathGroup.add(guides.mathGroup);
  worldGroup.add(guides.worldGroup);

  const clipPlanes = [0, 1, 2].flatMap((a) => [1, -1].map((s) => new THREE.Plane(new THREE.Vector3().setComponent(a, s), 1)));
  const colormaps = new Map(); // name -> texture
  let bounds = DEFAULT_BOUNDS;
  let options = structuredClone(DEFAULT_OPTIONS);
  const handles = new Map(); // id -> {item, handle}

  const ctx = {
    resolution,
    get bounds() { return bounds; },
    get aspect() { return options.aspect; },
    pixelRatio: 1,
    contourWidthPx: CONTOUR_WIDTH_PX,
    clipPlanes: () => (options.clip ? clipPlanes : null),
    colormapTexture: (name) => {
      if (!colormaps.has(name)) colormaps.set(name, colormapTexture(colormapSampler(name)));
      return colormaps.get(name);
    },
    colorize: colorizeLinear,
  };

  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, {enableDamping: true, dampingFactor: DAMPING, zoomToCursor: true, screenSpacePanning: true});
  let dragging = false;
  controls.addEventListener("change", requestRender);
  controls.addEventListener("start", () => { dragging = true; needsFirstFit = false; setTrace(null); });
  controls.addEventListener("end", () => { dragging = false; });

  // Trace marker (world): an accent dot on a background-coloured halo, and three dashed drop lines to the
  // floor and the two far walls. Drawn over everything so the traced point is never hidden.
  const markerMaterial = (opts) => new THREE.MeshBasicMaterial({toneMapped: false, depthTest: false, ...opts});
  const marker = new THREE.Group().add(
    Object.assign(new THREE.Mesh(new THREE.SphereGeometry(MARKER_HALO, 20, 14), markerMaterial({})), {renderOrder: 8}),
    Object.assign(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), markerMaterial({})), {renderOrder: 9}));
  const drops = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(18), 3)),
    new THREE.LineDashedMaterial({...DROP_DASH, toneMapped: false, depthTest: false, transparent: true, opacity: DROP_OPACITY}));
  drops.renderOrder = 7;
  drops.frustumCulled = false; // its vertices change every trace
  marker.visible = drops.visible = false;
  worldGroup.add(marker, drops);
  let traceEnabled = true, lastTraceNull = true;

  // ---- rendering on demand ----
  let frameRequested = false, anim = null, disposed = false;

  /** Command (schedules one animation frame unless one is pending). */
  function requestRender() {
    if (frameRequested || disposed) return;
    frameRequested = true;
    requestAnimationFrame(frame);
  }

  /** Command (advances camera animation and damping, renders, keeps looping while something moves). */
  function frame(now) {
    frameRequested = false;
    if (anim) stepAnimation(now);
    controls.update();
    render();
    if (anim || controls.autoRotate) requestRender();
  }

  /** Command (draws the scene once, reports the time). */
  function render() {
    const t0 = performance.now();
    const {width, height} = canvasSize();
    guides.update(camera, width, height);
    if (marker.visible) marker.scale.setScalar(TRACE_MARKER_PX * worldPerPixel(marker.position, height));
    renderer.render(scene, camera);
    onFrame?.(performance.now() - t0);
  }

  /** Query. Canvas size in CSS px. */
  function canvasSize() {
    const v = renderer.getSize(new THREE.Vector2());
    return {width: v.x, height: v.y};
  }

  /** Query. World units per CSS pixel at `point` for the current camera. */
  function worldPerPixel(point, heightPx) {
    if (camera.isOrthographicCamera) return (camera.top - camera.bottom) / camera.zoom / heightPx;
    const dist = point.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3()));
    return (2 * dist * Math.tan((FOV_DEG * Math.PI) / 360)) / heightPx;
  }

  // ---- size ----

  /** Command (matches the drawing buffer, cameras and fat-line resolution to the container). */
  function resize() {
    const width = Math.max(1, container.clientWidth), height = Math.max(1, container.clientHeight);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    resolution.value.set(width, height);
    perspective.aspect = width / height;
    perspective.updateProjectionMatrix();
    Object.assign(orthographic, {left: -ORTHO_HALF * width / height, right: ORTHO_HALF * width / height});
    orthographic.updateProjectionMatrix();
    if (pixelRatio !== ctx.pixelRatio) {
      ctx.pixelRatio = pixelRatio;
      refreshAll();
    }
    if (needsFirstFit) {
      applyCameraState(framedState(mathDirToWorld(PRESETS.iso)));
    }
    requestRender();
  }
  let needsFirstFit = true;  // true until the user moves the camera or one is restored: until then every resize re-frames the box (the container is 1 px wide at first)
  const observer = new ResizeObserver(resize);
  observer.observe(container);

  /** Command (re-applies every item's style and the guides, e.g. after a pixel-ratio or clip change). */
  function refreshAll() {
    for (const {item, handle} of handles.values()) handle.update(item);
    guides.rebuild({bounds, aspect: options.aspect, options, pixelRatio: ctx.pixelRatio});
  }

  // ---- bounds, options ----

  /**
   * Command (moves everything to the new graphing box).
   *
   * @param {{x: number[], y: number[], z: number[]}} next - math bounds, each [lo, hi]
   */
  function setBounds(next) {
    boundsList(next); // throws a clear error on bad bounds before anything changes
    bounds = {x: [...next.x], y: [...next.y], z: [...next.z]};
    applyBounds();
  }

  /** Command (math matrix, clip planes, guides, item layouts). */
  function applyBounds() {
    mathGroup.matrix.fromArray(displayMatrix(bounds, options.aspect));
    mathGroup.matrixWorldNeedsUpdate = true;
    const [hx, hy, hz] = worldHalfExtents(bounds, options.aspect);
    clipPlanes.forEach((p, i) => (p.constant = [hx, hy, hz][i >> 1] * (1 + CLIP_SLACK)));
    for (const {handle} of handles.values()) handle.layout();
    guides.rebuild({bounds, aspect: options.aspect, options, pixelRatio: ctx.pixelRatio});
    setTrace(null);
    requestRender();
  }

  /**
   * Command (merges options and restyles live).
   *
   * @param {object} next - any subset of {axes, grid, box, labels, walls, clip, projection: 'perspective'|'orthographic',
   *   aspect: 'cube'|'equal', autoRotate, colors: {background, text, line, accent, panel}, font}
   */
  function setOptions(next) {
    const prev = options;
    options = {...options, ...next, colors: {...options.colors, ...next.colors}};
    renderer.setClearColor(new THREE.Color(options.colors.background));
    marker.children[0].material.color.set(options.colors.background);
    marker.children[1].material.color.set(options.colors.accent);
    drops.material.color.set(options.colors.accent);
    controls.autoRotate = !!options.autoRotate;
    if (options.projection !== prev.projection) switchProjection(options.projection);
    if (options.clip !== prev.clip) for (const {item, handle} of handles.values()) handle.update(item);
    if (options.aspect !== prev.aspect) applyBounds();
    else guides.rebuild({bounds, aspect: options.aspect, options, pixelRatio: ctx.pixelRatio});
    requestRender();
  }

  // ---- items ----

  /**
   * Command (adds, rebuilds, restyles and removes scene objects to match `items`).
   *
   * @param {object[]} items - full list of render items (see the top of this file)
   */
  function setObjects(items) {
    const seen = new Set();
    for (const item of items) {
      if (seen.has(item.id)) throw new Error(`duplicate render item id '${item.id}'`);
      seen.add(item.id);
      const old = handles.get(item.id);
      if (old && old.item.version === item.version && old.item.type === item.type) {
        old.handle.update(item);
        old.item = item;
        continue;
      }
      if (old) removeHandle(item.id);
      const handle = buildItem(item, ctx);
      for (const t of handle.traceTargets) t.userData.itemId = item.id;
      if (handle.math) mathGroup.add(handle.math);
      if (handle.world) worldGroup.add(handle.world);
      handles.set(item.id, {item, handle});
    }
    for (const id of [...handles.keys()]) if (!seen.has(id)) removeHandle(id);
    setTrace(null);
    requestRender();
  }

  /** Command (removes one item's objects and frees them). */
  function removeHandle(id) {
    const {handle} = handles.get(id);
    handle.math?.removeFromParent();
    handle.world?.removeFromParent();
    handle.dispose();
    handles.delete(id);
  }

  // ---- camera ----

  /** Query. Current camera as a spherical state about the orbit target. */
  function cameraState() {
    const offset = camera.position.clone().sub(controls.target);
    const s = new THREE.Spherical().setFromVector3(offset);
    return {target: controls.target.toArray(), radius: s.radius, theta: s.theta, phi: s.phi, zoom: camera.zoom};
  }

  /** Command (places the camera from a spherical state). */
  function applyCameraState(s) {
    controls.target.fromArray(s.target);
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSphericalCoords(s.radius, s.phi, s.theta));
    camera.zoom = s.zoom;
    camera.updateProjectionMatrix();
    camera.lookAt(controls.target);
  }

  /** Query. Camera state that frames the whole box from world direction `dir`. */
  function framedState(dir) {
    const [hx, hy, hz] = worldHalfExtents(bounds, options.aspect);
    const corners = [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => [i * hx, j * hy, k * hz])));
    const {width, height} = canvasSize();
    const {distance, halfHeight} = fitPoints(corners, dir, [0, 1, 0], FOV_DEG, width / height, FIT_MARGIN);
    const s = new THREE.Spherical().setFromVector3(new THREE.Vector3(...dir));
    const zoom = camera.isOrthographicCamera ? ORTHO_HALF / halfHeight : 1;
    return {target: [0, 0, 0], radius: distance, theta: s.theta, phi: s.phi, zoom};
  }

  /** Command (starts an eased camera move to `to`). */
  function animateTo(to) {
    needsFirstFit = false;
    anim = {from: cameraState(), to, start: performance.now()};
    requestRender();
  }

  /** Command (applies the animation state for time `now`, ends it when done). */
  function stepAnimation(now) {
    const t = Math.min(1, (now - anim.start) / CAMERA_ANIM_MS);
    applyCameraState(lerpCamera(anim.from, anim.to, easeInOutCubic(t)));
    if (t >= 1) anim = null;
  }

  /**
   * Command (animates the camera to a preset view and frames the box).
   *
   * @param {'iso'|'top'|'front'|'side'} preset
   */
  function setCamera(preset) {
    if (!PRESETS[preset]) throw new Error(`unknown camera preset '${preset}' (use ${Object.keys(PRESETS).join(", ")})`);
    animateTo(framedState(mathDirToWorld(PRESETS[preset])));
  }

  /** Command (animates to frame the box from the current direction). */
  function fit() {
    const dir = camera.position.clone().sub(controls.target).normalize();
    animateTo(framedState(dir.toArray()));
  }

  /** Command (swaps perspective/orthographic, keeping what is on screen about the same size). */
  function switchProjection(kind) {
    const next = kind === "orthographic" ? orthographic : perspective;
    if (next === camera) return;
    const s = cameraState();
    const tanHalf = Math.tan((FOV_DEG * Math.PI) / 360);
    if (next.isOrthographicCamera) s.zoom = ORTHO_HALF / (s.radius * tanHalf);
    else Object.assign(s, {radius: ORTHO_HALF / (s.zoom * tanHalf), zoom: 1});
    camera = next;
    controls.object = camera;
    applyCameraState(s);
    anim = null;
  }

  /** Query. Serializable camera state (world space) for save/load. */
  function getCameraState() {
    return {projection: options.projection, position: camera.position.toArray(), target: controls.target.toArray(), zoom: camera.zoom};
  }

  /**
   * Command (restores a camera saved with getCameraState).
   *
   * @param {{projection: string, position: number[], target: number[], zoom: number}} s
   */
  function setCameraState(s) {
    if (s.projection !== options.projection) setOptions({projection: s.projection});
    anim = null;
    needsFirstFit = false;
    controls.target.fromArray(s.target);
    camera.position.fromArray(s.position);
    camera.zoom = s.zoom;
    camera.updateProjectionMatrix();
    camera.lookAt(controls.target);
    requestRender();
  }

  // ---- tracing ----
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let traceRequested = false;

  /** Command (remembers the pointer and schedules one trace per animation frame). */
  function onPointerMove(e) {
    if (!traceEnabled || dragging || e.buttons) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    if (traceRequested) return;
    traceRequested = true;
    requestAnimationFrame(() => {
      traceRequested = false;
      if (!disposed) setTrace(pick());
    });
  }
  const onPointerLeave = () => setTrace(null);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerleave", onPointerLeave);

  /** Query. Nearest visible traceable hit under the pointer (inside the box when clipping), or null. */
  function pick() {
    raycaster.setFromCamera(pointer, camera);
    const targets = [];
    for (const {handle} of handles.values())
      for (const t of handle.traceTargets) if (isShown(t)) targets.push(t);
    for (const hit of raycaster.intersectObjects(targets, false)) {
      const point = worldToMath(hit.point.toArray(), bounds, options.aspect);
      if (options.clip && !insideBounds(point, bounds, TRACE_SLACK)) continue;
      const {handle} = handles.get(hit.object.userData.itemId);
      return {id: hit.object.userData.itemId, point, value: handle.valueAt(hit), faceIndex: hit.faceIndex ?? hit.instanceId, world: hit.point};
    }
    return null;
  }

  /** Query. True when the object and all its ancestors are visible. */
  function isShown(o) {
    for (; o; o = o.parent) if (!o.visible) return false;
    return true;
  }

  /** Command (shows/hides the marker and drop lines, calls onTrace). */
  function setTrace(hit) {
    if (!hit) {
      if (lastTraceNull) return;
      lastTraceNull = true;
      marker.visible = drops.visible = false;
      onTrace?.(null);
      requestRender();
      return;
    }
    lastTraceNull = false;
    marker.position.copy(hit.world);
    const b = boundsList(bounds);
    const cam = worldToMath(camera.position.toArray(), bounds, options.aspect);
    const far = nearSides(cam, b).map((v, i) => (v === b[i][0] ? b[i][1] : b[i][0]));
    const [x, y, z] = hit.point;
    const ends = [[x, y, b[2][0]], [far[0], y, z], [x, far[1], z]].map((p) => mathToWorld(p, bounds, options.aspect));
    drops.geometry.getAttribute("position").array.set(ends.flatMap((e) => [...hit.world.toArray(), ...e]));
    drops.geometry.getAttribute("position").needsUpdate = true;
    drops.computeLineDistances();
    marker.visible = drops.visible = true;
    const {world, ...trace} = hit;
    onTrace?.(trace);
    requestRender();
  }

  /**
   * Command (turns hover tracing on or off).
   *
   * @param {boolean} on
   */
  function setTraceEnabled(on) {
    traceEnabled = !!on;
    if (!traceEnabled) setTrace(null);
  }

  // ---- export ----

  /**
   * Command (renders once at `scale` x the canvas size and restores). Resolves to a PNG Blob of the view,
   * theme background included.
   *
   * @param {{scale?: number}} [opts]
   * @returns {Promise<Blob>}
   */
  function exportPNG({scale = 2} = {}) {
    const {width, height} = canvasSize();
    const gl = renderer.getContext();
    // Hard GPU limit: the drawing buffer cannot exceed the max viewport / renderbuffer size.
    const maxSide = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
    if (Math.max(width, height) * scale > maxSide)
      return Promise.reject(new Error(`PNG of ${Math.round(width * scale)}x${Math.round(height * scale)} px exceeds this GPU's limit of ${maxSide} px per side`));
    const restore = ctx.pixelRatio;
    const withRatio = (ratio) => {
      ctx.pixelRatio = ratio;
      renderer.setPixelRatio(ratio);
      refreshAll();
    };
    withRatio(scale);
    render();
    const out = document.createElement("canvas");
    out.width = renderer.domElement.width;
    out.height = renderer.domElement.height;
    out.getContext("2d").drawImage(renderer.domElement, 0, 0); // same task as render(): buffer still valid
    withRatio(restore);
    render();
    return new Promise((resolve, reject) => out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG encoding failed"))), "image/png"));
  }

  /**
   * Query. STL of the visible mesh items in math coordinates (unclipped).
   *
   * @param {{binary?: boolean}} [opts]
   * @returns {Blob|null} null when there is no visible mesh
   */
  function exportSTL({binary = true} = {}) {
    const meshes = [...handles.values()]
      .filter(({item, handle}) => item.type === "mesh" && item.visible !== false && handle.positions)
      .map(({handle}) => ({positions: handle.positions, indices: handle.indices}));
    if (!meshes.length) return null;  // nothing printable: the caller tells the user, instead of saving an empty file
    const data = binary ? meshesToBinarySTL(meshes) : meshesToAsciiSTL(meshes);
    return new Blob([data], {type: binary ? "model/stl" : "text/plain"});
  }

  /** Command (stops everything and frees the GPU). */
  function dispose() {
    disposed = true;
    observer.disconnect();
    renderer.domElement.removeEventListener("pointermove", onPointerMove);
    renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
    controls.dispose();
    for (const id of [...handles.keys()]) removeHandle(id);
    guides.dispose();
    colormaps.forEach((t) => t.dispose());
    scene.environment.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  resize();
  setOptions({});
  applyBounds();
  applyCameraState(framedState(mathDirToWorld(PRESETS.iso)));

  return {
    setBounds, setObjects, setOptions, setCamera, fit, setTraceEnabled,
    exportPNG, exportSTL, getCameraState, setCameraState, resize, dispose,
    requestRender,
  };
}
