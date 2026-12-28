/**
 * The 3D viewport: three.js renderer, camera rig (orbit, pan, zoom to cursor, frame), the sculpt mesh with its
 * material, wireframe overlay, brush cursor, floor shadow, and the pointer handling that turns drags into strokes.
 * Renders on demand: a frame is drawn only when something changed.
 */
import * as THREE from "three";
import {Stroke} from "../engine/stroke.js";
import {brushById} from "../engine/brushes.js";
import {mirrors} from "../engine/stroke.js";
import {createSculptMaterial, updateSculptMaterial} from "./materials.js";
import {createEnvironment} from "./environments.js";

const FOV = 35;  // degrees; a long-ish lens flatters sculpts (less distortion than the usual 50-75)
const ORBIT_SPEED = 0.006;  // radians per pixel of drag
const ZOOM_STEP = 0.0015;  // dolly factor per wheel delta unit
const FRAME_MARGIN = 1.25;  // framing leaves this much room around the bounding sphere
const DAB_SPACING = 0.12;  // dabs every 12% of the brush radius along the path: smooth strokes, bounded cost
const CURSOR_SEGMENTS = 96;  // smooth circle at any radius
const SHADOW_MAP = 2048;  // texels; soft enough with PCF, sharp enough for contact shadows
const SHADOW_EVERY = 4;  // during a stroke the shadow map refreshes every 4th frame (it costs a second mesh pass)
const NEAR_FACTOR = 0.01, FAR_FACTOR = 100;  // clip planes relative to the camera distance: depth precision at any zoom
const FLOOR_GAP = 0.002;  // floor sits this far below the model (in radii) so they never z-fight
const FLOOR_SIZE = 8;  // floor plane size in model radii: the shadow never reaches its edge
const TAP_MS = 250;  // a touch shorter than this, without moving, is a tap (two fingers: undo, three: redo)
const TAP_SLOP = 10;  // px a tap may wander
const TURNTABLE_SPEED = 0.25;  // radians per second

/**
 * Pure function. World size of one screen pixel at a given depth for a perspective camera.
 *
 * @param {number} depth - Distance along the view direction
 * @param {number} fovDeg - Vertical field of view
 * @param {number} heightPx - Viewport height
 * @returns {number}
 *
 * @example worldPerPixel(10, 90, 1000) // 0.02
 */
export function worldPerPixel(depth, fovDeg, heightPx) {
  return (2 * depth * Math.tan((fovDeg * Math.PI) / 360)) / heightPx;
}

/**
 * Query. Whether this browser can make a WebGL 2 context (three.js needs one). False when graphics acceleration is off, the GPU
 * is blocklisted, or the browser has no WebGL. The test context is released at once.
 *
 * @returns {boolean}
 *
 * @example webglAvailable() // true in Chrome and Firefox with hardware acceleration on
 */
export function webglAvailable() {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return Boolean(gl);
}

export class Viewport {
  /**
   * Command. Create the renderer inside `host` and start the render loop.
   * @param {HTMLElement} host - Element the canvas fills
   * @param {object} app - {editor, settings, onStats(stats), onStrokeEnd(), onHover(hit)}; settings is read live
   */
  constructor(host, app) {
    this.host = host;
    this.app = app;
    this.renderer = new THREE.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: true});  // preserved: Save image reads the canvas
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));  // 3x screens would triple fill cost for no visible gain on a sculpt
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.canvas = this.renderer.domElement;
    this.canvas.tabIndex = -1;
    this.canvas.setAttribute("aria-label", "3D viewport");
    this.canvas.style.touchAction = "none";
    host.append(this.canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 100);
    this.target = new THREE.Vector3();
    this.distance = 4;
    this.orientation = new THREE.Quaternion();

    this.key = new THREE.DirectionalLight(0xffffff, 1.2);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
    this.key.shadow.radius = 6;
    this.key.shadow.bias = -0.0005;
    this.scene.add(this.key, this.key.target);

    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({opacity: 0.22}));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);

    this.material = null;
    this.materialKey = "";
    this.object = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    this.object.castShadow = true;
    this.object.frustumCulled = false;
    this.wire = new THREE.Mesh(this.object.geometry, new THREE.MeshBasicMaterial({wireframe: true, transparent: true, opacity: 0.18, depthWrite: false, color: 0x000000}));
    this.wire.frustumCulled = false;
    this.wire.renderOrder = 1;
    this.scene.add(this.object, this.wire);

    this.cursors = [];
    this.cursorGeometry = new THREE.BufferGeometry().setFromPoints(Array.from({length: CURSOR_SEGMENTS}, (_, i) => {
      const a = (i / CURSOR_SEGMENTS) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
    }));
    this.cursorMaterial = new THREE.LineBasicMaterial({color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false});
    this.cursorShade = new THREE.LineBasicMaterial({color: 0x000000, transparent: true, opacity: 0.35, depthTest: false});

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointers = new Map();
    this.mode = null;  // "sculpt" | "orbit" | "pan" | "touch"
    this.hover = null;
    this.needsRender = true;
    this.shadowDirty = true;
    this.frameCount = 0;
    this.fps = 0;
    this.fpsWindow = {start: performance.now(), frames: 0};
    this.turntable = false;
    this.lastTime = performance.now();

    this.onResize = () => this.resize();
    this.resizeObserver = new ResizeObserver(this.onResize);
    this.resizeObserver.observe(host);
    this.bindPointer();
    this.resize();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  // --------------------------------------------------------------------------------------------------- mesh & look

  /**
   * Command. Show a (new) SculptMesh; optionally frame the camera on it.
   * @param {import('../engine/sculpt-mesh.js').SculptMesh} mesh
   * @param {{frame?: boolean, view?: {azimuth: number, elevation: number, distance: number}}} [options]
   */
  setMesh(mesh, {frame = true, view = null} = {}) {
    this.mesh = mesh;
    mesh.onGeometry = geometry => { this.object.geometry = geometry; this.wire.geometry = geometry; };
    mesh.onGeometry(mesh.geometry);
    this.placeFloor();
    if (frame) this.frame(view);
    this.shadowDirty = true;
    this.requestRender();
  }

  /** Command. Put the floor and the shadow camera under the current mesh bounds. */
  placeFloor() {
    const {box, center, radius} = this.mesh.bounds();
    this.floor.position.set(center.x, box.min.y - radius * FLOOR_GAP, center.z);
    this.floor.scale.setScalar(radius * FLOOR_SIZE);
    const cam = this.key.shadow.camera;
    cam.left = cam.bottom = -radius * 1.5; cam.right = cam.top = radius * 1.5;
    cam.near = 0.01; cam.far = radius * 8;
    cam.updateProjectionMatrix();
    this.key.position.copy(center).add(new THREE.Vector3(0.6, 1.6, 0.9).normalize().multiplyScalar(radius * 4));  // high key light, front left
    this.key.target.position.copy(center);
    this.modelRadius = radius;
  }

  /**
   * Command. Apply material settings (recreates the material only when its kind changes).
   * @param {object} options - see materials.js createSculptMaterial
   */
  setMaterial(options) {
    const key = options.kind;
    if (!this.material || key !== this.materialKey) {
      this.material?.dispose();
      this.material = createSculptMaterial(options);
      this.materialKey = key;
      this.object.material = this.material;
    } else updateSculptMaterial(this.material, options);
    this.material.polygonOffset = true;  // the wireframe overlay draws on top without z-fighting
    this.material.polygonOffsetFactor = 1;
    this.material.polygonOffsetUnits = 1;
    this.requestRender();
  }

  /** Command. Choose the image-based lighting for PBR materials. @param {string} id */
  setEnvironment(id) {
    this.scene.environment = createEnvironment(this.renderer, id);
    this.requestRender();
  }

  /**
   * Command. View options: wireframe overlay, floor shadow, wire colour (from the theme), turntable spin.
   * @param {{wireframe: boolean, floor: boolean, wireColor: string, turntable: boolean}} view
   */
  setView({wireframe, floor, wireColor, turntable}) {
    this.wire.visible = wireframe;
    this.floor.visible = floor;
    this.object.castShadow = floor;
    if (wireColor) this.wire.material.color.set(wireColor);
    this.turntable = turntable;
    this.shadowDirty = true;
    this.requestRender();
  }

  // -------------------------------------------------------------------------------------------------------- camera

  /**
   * Command. Frame the mesh; `view` sets the angle (degrees) and distance in radii.
   * @param {{azimuth: number, elevation: number, distance: number}|null} [view]
   */
  frame(view = null) {
    const {center, radius} = this.mesh.bounds();
    this.target.copy(center);
    const fit = (radius * FRAME_MARGIN) / Math.sin((FOV * Math.PI) / 360);
    this.distance = view?.distance ? view.distance * radius : fit;
    if (view) {
      const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(view.azimuth ?? 0));
      const pitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -THREE.MathUtils.degToRad(view.elevation ?? 0));
      this.orientation.copy(yaw).multiply(pitch);
    }
    this.updateCamera();
  }

  /**
   * Command. Snap to an axis view.
   * @param {"front"|"back"|"left"|"right"|"top"|"bottom"} name
   */
  axisView(name) {
    const ANGLES = {front: [0, 0], back: [180, 0], left: [-90, 0], right: [90, 0], top: [0, 90], bottom: [0, -90]};
    const [azimuth, elevation] = ANGLES[name];
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(azimuth));
    const pitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -THREE.MathUtils.degToRad(elevation));
    this.orientation.copy(yaw).multiply(pitch);
    this.updateCamera();
  }

  /** Command. Place the camera from target, distance and orientation. */
  updateCamera() {
    const offset = new THREE.Vector3(0, 0, this.distance).applyQuaternion(this.orientation);
    this.camera.position.copy(this.target).add(offset);
    this.camera.quaternion.copy(this.orientation);
    this.camera.near = this.distance * NEAR_FACTOR;
    this.camera.far = this.distance * FAR_FACTOR;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.requestRender();
  }

  /** Command. Orbit by a pointer movement in pixels (turntable yaw about world up, free pitch). */
  orbit(dx, dy) {
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -dx * ORBIT_SPEED);
    const pitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -dy * ORBIT_SPEED);
    this.orientation.premultiply(yaw).multiply(pitch).normalize();
    this.updateCamera();
  }

  /** Command. Pan by a pointer movement in pixels (the point under the cursor follows it). */
  pan(dx, dy) {
    const scale = worldPerPixel(this.distance, FOV, this.height);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.orientation), up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.orientation);
    this.target.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale);
    this.updateCamera();
  }

  /**
   * Command. Dolly by a factor toward the point under (x, y), so what is under the cursor stays there.
   * @param {number} factor - < 1 zooms in
   */
  zoomAt(factor, x, y) {
    const hit = this.pick(x, y);
    const focus = hit ? hit.point : null;
    const newDistance = this.distance * factor;
    if (focus) this.target.lerp(focus, 1 - factor);  // keep the focus point fixed on screen (approximately, exact for a centred focus)
    this.distance = newDistance;
    this.updateCamera();
  }

  // ------------------------------------------------------------------------------------------------------- picking

  /** Command. Point the raycaster through client coordinates. */
  setRay(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.ray;
  }

  /**
   * Query. The mesh point under client coordinates, with an interpolated normal.
   * @returns {{point: THREE.Vector3, normal: THREE.Vector3, faceIndex: number, depth: number}|null}
   */
  pick(clientX, clientY) {
    if (!this.mesh) return null;
    const hit = this.mesh.raycast(this.setRay(clientX, clientY));
    if (!hit) return null;
    const N = this.mesh.nrm, I = this.mesh.idx, f = hit.faceIndex, normal = new THREE.Vector3();
    for (let k = 0; k < 3; k++) normal.add(new THREE.Vector3().fromArray(N, I[f * 3 + k] * 3));
    normal.normalize();
    const depth = hit.point.clone().sub(this.camera.position).dot(this.camera.getWorldDirection(new THREE.Vector3()));
    return {point: hit.point, normal, faceIndex: f, depth};
  }

  /** Query. Intersection of the ray through client coordinates with the camera-facing plane through `point`. */
  viewPlanePoint(clientX, clientY, point) {
    const ray = this.setRay(clientX, clientY), normal = this.camera.getWorldDirection(new THREE.Vector3());
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
    return ray.intersectPlane(plane, new THREE.Vector3());
  }

  // ------------------------------------------------------------------------------------------------------- cursor

  /** Command. Show the brush ring (and its mirror copies) at a hit, or hide it. */
  updateCursor(hit) {
    this.hover = hit;
    const s = this.app.settings;
    const copies = hit ? mirrors(s.symmetry) : [];
    while (this.cursors.length < copies.length * 2) {
      const shade = this.cursors.length % 2 === 1;
      const line = new THREE.LineLoop(this.cursorGeometry, shade ? this.cursorShade : this.cursorMaterial);
      line.renderOrder = 10;
      line.frustumCulled = false;
      this.cursors.push(line); this.scene.add(line);
    }
    this.cursors.forEach((c, i) => { c.visible = i < copies.length * 2; });
    if (hit) {
      const radius = s.radius * worldPerPixel(hit.depth, FOV, this.height);
      copies.forEach((m, i) => {
        const p = hit.point.clone().multiply(new THREE.Vector3(...m)), n = hit.normal.clone().multiply(new THREE.Vector3(...m));
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
        for (const [j, scale] of [[0, 1], [1, 1.02]]) {  // a dark ring just outside the light one: readable on any material
          const c = this.cursors[i * 2 + j];
          c.position.copy(p).addScaledVector(n, radius * 0.01);
          c.quaternion.copy(q);
          c.scale.setScalar(radius * scale);
        }
      });
    }
    this.app.onHover?.(hit);
    this.requestRender();
  }

  // ------------------------------------------------------------------------------------------------------ pointer

  /** Command. Wire pointer, wheel and context-menu events on the canvas. */
  bindPointer() {
    const c = this.canvas;
    c.addEventListener("pointerdown", e => this.pointerDown(e));
    c.addEventListener("pointermove", e => this.pointerMove(e));
    c.addEventListener("pointerup", e => this.pointerUp(e));
    c.addEventListener("pointercancel", e => this.pointerUp(e));
    c.addEventListener("pointerleave", () => { if (!this.mode) this.updateCursor(null); });
    c.addEventListener("contextmenu", e => e.preventDefault());
    c.addEventListener("wheel", e => {
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;  // lines → pixels
      this.zoomAt(Math.exp(delta * ZOOM_STEP), e.clientX, e.clientY);
      this.updateCursor(this.pick(e.clientX, e.clientY));
    }, {passive: false});
  }

  /** Command. Start a sculpt stroke, an orbit, a pan, or a touch gesture. */
  pointerDown(e) {
    this.canvas.focus({preventScroll: true});
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, {x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, time: performance.now()});
    if (e.pointerType === "touch" && this.pointers.size >= 2) {  // a second finger turns a stroke into a camera gesture
      if (this.stroke) this.cancelStroke();
      this.mode = "touch";
      this.touchState = this.touchSnapshot();
      return;
    }
    if (this.mode) return;
    const hit = e.button === 0 && !e.altKey ? this.pick(e.clientX, e.clientY) : null;
    if (hit) return this.beginStroke(e, hit);
    this.mode = e.button === 1 || e.shiftKey ? "pan" : "orbit";
    this.last = {x: e.clientX, y: e.clientY};
    this.updateCursor(null);
  }

  /** Command. Continue whatever the pointer is doing. */
  pointerMove(e) {
    const p = this.pointers.get(e.pointerId);
    if (p) { p.x = e.clientX; p.y = e.clientY; }
    if (this.mode === "touch") return this.touchMove();
    if (this.mode === "orbit" || this.mode === "pan") {
      const dx = e.clientX - this.last.x, dy = e.clientY - this.last.y;
      this.last = {x: e.clientX, y: e.clientY};
      this.mode === "orbit" ? this.orbit(dx, dy) : this.pan(dx, dy);
      return;
    }
    if (this.mode === "sculpt") {
      const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of events.length ? events : [e]) this.strokeTo(ev.clientX, ev.clientY, this.pressure(ev));
      return;
    }
    if (e.pointerType !== "touch") this.updateCursor(this.pick(e.clientX, e.clientY));
  }

  /** Command. End the gesture (and handle two- and three-finger taps). */
  pointerUp(e) {
    const p = this.pointers.get(e.pointerId);
    if (this.mode === "touch" && p) {
      const quick = performance.now() - p.time < TAP_MS && Math.hypot(p.x - p.startX, p.y - p.startY) < TAP_SLOP;
      this.tapFingers = Math.max(this.tapFingers ?? 0, this.pointers.size);
      if (!quick) this.tapFingers = -Infinity;
    }
    this.pointers.delete(e.pointerId);
    if (this.mode === "sculpt") this.endStroke();
    if (this.pointers.size === 0) {
      if (this.mode === "touch" && this.tapFingers === 2) this.app.undo?.();
      if (this.mode === "touch" && this.tapFingers === 3) this.app.redo?.();
      this.tapFingers = 0;
      this.mode = null;
    } else if (this.mode === "touch") this.touchState = this.touchSnapshot();
  }

  /** Query. Pen pressure (mouse and touch count as full pressure). */
  pressure(e) { return e.pointerType === "pen" ? e.pressure : 1; }

  /** Query. Centroid and spread of the active touches. */
  touchSnapshot() {
    const list = [...this.pointers.values()];
    const cx = list.reduce((s, p) => s + p.x, 0) / list.length, cy = list.reduce((s, p) => s + p.y, 0) / list.length;
    const spread = list.reduce((s, p) => s + Math.hypot(p.x - cx, p.y - cy), 0) / list.length;
    return {cx, cy, spread, count: list.length};
  }

  /** Command. Two fingers pan and pinch-zoom; three fingers orbit. */
  touchMove() {
    const now = this.touchSnapshot(), was = this.touchState;
    if (now.count !== was.count) { this.touchState = now; return; }
    if (now.count >= 3) this.orbit(now.cx - was.cx, now.cy - was.cy);
    else {
      this.pan(now.cx - was.cx, now.cy - was.cy);
      if (was.spread > 0 && now.spread > 0) this.zoomAt(was.spread / now.spread, now.cx, now.cy);
    }
    this.touchState = now;
  }

  // -------------------------------------------------------------------------------------------------------- strokes

  /** Command. Begin a stroke at a hit. */
  beginStroke(e, hit) {
    const s = this.app.settings;
    const brushId = e.shiftKey ? "smooth" : s.brush;
    const brush = brushById(brushId);
    this.mode = "sculpt";
    this.stroke = new Stroke({mesh: this.mesh, scratch: this.app.editor.scratch, brush: brushId,
      settings: {strength: s.strength, falloff: s.falloff, dyntopo: s.dyntopo, detail: s.detail, color: s.color, symmetry: s.symmetry},
      invert: s.invert !== (e.ctrlKey || e.metaKey)});
    const pressure = this.pressure(e);
    const radius = this.radiusWorld(hit.depth, pressure);
    this.strokeState = {brush, last: {x: e.clientX, y: e.clientY}, lastPoint: hit.point.clone(), radius, carry: 0, start: hit.point.clone(), depthPoint: hit.point.clone()};
    if (brush.kind === "grab") this.stroke.grabStart(hit.point.toArray(), radius);
    else if (brush.kind === "dab") this.dabAt(hit, pressure, null);
    this.afterStrokeStep();
    this.updateCursor(hit);
  }

  /** Query. Brush radius in world units at a depth, with pen pressure if enabled. */
  radiusWorld(depth, pressure) {
    const s = this.app.settings;
    return s.radius * (s.pressureSize ? pressure : 1) * worldPerPixel(depth, FOV, this.height);
  }

  /** Command. One dab at a hit. */
  dabAt(hit, pressure, tangent) {
    const s = this.app.settings;
    const strength = s.strength * (s.pressureStrength ? pressure : 1);
    const t = tangent ?? new THREE.Vector3(1, 0, 0).applyQuaternion(this.orientation);
    this.stroke.dab({point: hit.point.toArray(), radius: this.radiusWorld(hit.depth, pressure), strength, tangent: t.toArray()});
  }

  /** Command. Move the stroke to client (x, y): dabs spaced along the path, or a grab or snake step. */
  strokeTo(x, y, pressure) {
    const st = this.strokeState, kind = st.brush.kind;
    if (kind === "grab") {
      const p = this.viewPlanePoint(x, y, st.start);
      if (p) this.stroke.grabMove(p.sub(st.start).toArray());
      this.afterStrokeStep();
      return;
    }
    const spacing = Math.max(1, this.app.settings.radius * DAB_SPACING);
    const dx = x - st.last.x, dy = y - st.last.y, length = Math.hypot(dx, dy);
    let next = spacing - st.carry;  // distance into this segment of the next dab; carry = path since the last dab
    for (; next <= length; next += spacing) {
      const f = next / length, sx = st.last.x + dx * f, sy = st.last.y + dy * f;
      if (kind === "snake") {
        const p = this.viewPlanePoint(sx, sy, st.lastPoint);
        if (p) { this.stroke.snake(st.lastPoint.toArray(), p.toArray(), st.radius, this.app.settings.strength * (this.app.settings.pressureStrength ? pressure : 1)); st.lastPoint.copy(p); }
        continue;
      }
      const hit = this.pick(sx, sy);
      if (!hit) continue;
      const tangent = hit.point.clone().sub(st.lastPoint);
      if (tangent.lengthSq() > 0) tangent.normalize();
      this.dabAt(hit, pressure, tangent.lengthSq() > 0 ? tangent : null);
      st.lastPoint.copy(hit.point);
      this.hover = hit;
    }
    st.carry = length - (next - spacing);
    st.last = {x, y};
    this.afterStrokeStep();
    const hover = kind === "snake" ? null : this.pick(x, y);
    this.updateCursor(hover ?? this.hover);
  }

  /** Command. After stroke work: schedule the GPU upload and a frame. */
  afterStrokeStep() {
    this.meshChanged = true;
    this.requestRender();
  }

  /**
   * Command. Finish the stroke and hand its undo entry to the app, or (discard) take the stroke back without recording it.
   * @param {boolean} [discard] - Throw the stroke away: no undo entry, and the redo stack is left alone
   */
  endStroke(discard = false) {
    const entry = this.stroke.end();
    this.stroke = null;
    this.strokeState = null;
    this.mode = null;
    this.meshChanged = true;
    this.shadowDirty = true;
    if (discard) this.app.discardStroke?.(entry); else this.app.onStrokeEnd?.(entry);
    this.requestRender();
  }

  /**
   * Command. End the stroke because a second finger landed. A first finger that has not moved only made the dab under its
   * touch down: that is the start of a two- or three-finger gesture, so the dab is thrown away (otherwise a two-finger undo
   * tap would undo that dab instead of the user's last real stroke, and a three-finger redo would find the redo stack cleared).
   * A finger that has moved made a real stroke: keep it undoable.
   */
  cancelStroke() { this.endStroke(this.firstFingerIsStill()); }

  /** Query. Has the finger that began the stroke stayed within a tap's reach of where it landed? */
  firstFingerIsStill() {
    const first = this.pointers.values().next().value;
    return Math.hypot(first.x - first.startX, first.y - first.startY) < TAP_SLOP;
  }

  // ---------------------------------------------------------------------------------------------------------- loop

  /** Command. Ask for a frame. */
  requestRender() { this.needsRender = true; }

  /** Command. Match the drawing buffer to the host size. */
  resize() {
    const {width, height} = this.host.getBoundingClientRect();
    if (!width || !height) return;
    this.width = width; this.height = height;
    this.renderer.setSize(width, height, false);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  /** Command. The render loop: upload changes, refresh shadows when due, draw. */
  loop(now) {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, (now - this.lastTime) / 1000);  // a background tab returns with a huge gap: cap the spin step
    this.lastTime = now;
    if (this.turntable && !this.mode) { this.orientation.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dt * TURNTABLE_SPEED)); this.updateCamera(); }
    if (this.meshChanged && this.mesh) {
      this.mesh.flush();
      this.meshChanged = false;
      if (!this.stroke) this.shadowDirty = true;
    }
    if (!this.needsRender) return;
    this.needsRender = false;
    this.frameCount++;
    if (this.floor.visible && (this.shadowDirty || (this.stroke && this.frameCount % SHADOW_EVERY === 0))) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
    }
    this.renderer.render(this.scene, this.camera);
    const w = this.fpsWindow;
    w.frames++;
    if (now - w.start >= 1000) {
      this.fps = Math.round((w.frames * 1000) / (now - w.start));
      w.start = now; w.frames = 0;
      this.app.onStats?.({fps: this.fps});
    }
  }

  /** Command. Mark the mesh changed outside a stroke (undo, operations). */
  meshEdited() { this.meshChanged = true; this.shadowDirty = true; this.requestRender(); }

  /** Query. The current camera as plain data (for saving a session). */
  cameraState() { return {target: this.target.toArray(), distance: this.distance, orientation: this.orientation.toArray()}; }

  /** Command. Restore a camera saved by cameraState. */
  setCameraState(c) {
    this.target.fromArray(c.target); this.distance = c.distance; this.orientation.fromArray(c.orientation);
    this.updateCamera();
  }

  /**
   * Query. A PNG of the current view.
   * @returns {Promise<Blob>}
   */
  snapshot() {
    this.cursors.forEach(c => { c.visible = false; });
    this.renderer.render(this.scene, this.camera);
    return new Promise((resolve, reject) => this.canvas.toBlob(b => (b ? resolve(b) : reject(new Error("Could not encode the image"))), "image/png"));
  }

  /** Command. Stop rendering and free GPU resources. */
  dispose() {
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    this.renderer.dispose();
    this.canvas.remove();
  }
}
