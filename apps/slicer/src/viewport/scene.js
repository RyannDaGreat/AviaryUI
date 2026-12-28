/**
 * The 3D view: build plate, models (move / rotate / scale with a gizmo, drag on the plate, face picking) and the toolpath preview.
 * Z is up, units are mm, the bed origin is its front-left corner (the same as G-code). Rendering is on demand.
 * The Svelte wrapper (Viewport.svelte) owns the canvas and tells this class what to show; this class reports user edits through `handlers`.
 */
import {BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  PerspectiveCamera, Plane, PlaneGeometry, Raycaster, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer} from "three";
import {OrbitControls} from "three/examples/jsm/controls/OrbitControls.js";
import {TransformControls} from "three/examples/jsm/controls/TransformControls.js";
import {Toolpath} from "./toolpath.js";

const FOV_DEGREES = 38;
const NEAR = 1, FAR_FACTOR = 40;  // far plane = FAR_FACTOR x the bed diagonal
const GRID_MINOR_MM = 10, GRID_MAJOR_MM = 50;
const DRAG_THRESHOLD_PX = 4;  // a press that moves less than this is a click
const GIZMO_SIZE = 0.9;
const VIEW_ELEVATION = {iso: 0.62, top: 1.5, front: 0.0, back: 0.0, left: 0.0, right: 0.0};  // radians above the horizon
const VIEW_AZIMUTH = {iso: -0.62, top: -Math.PI / 2, front: -Math.PI / 2, back: Math.PI / 2, left: Math.PI, right: 0};  // radians from +X
const VIEW_DISTANCE = 1.05;  // x the bounding radius
const TOP_VIEW_EPSILON = 0.0001;  // OrbitControls misbehaves exactly at the pole
const AXIS_X = "#e5484d", AXIS_Y = "#30a46c", WARN = "#ff9f43", DANGER = "#e5484d";  // axis convention colours and warning tints: fixed data colours, independent of the theme
const MODEL_COLOR_MIX = 0.78;

const MODEL_VERTEX = /* glsl */`
varying vec3 vN; varying vec3 vView;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vN = normalize(transpose(inverse(mat3(modelMatrix))) * normal);
  vec4 viewPosition = viewMatrix * world; vView = -viewPosition.xyz;
  gl_Position = projectionMatrix * viewPosition;
}`;
const MODEL_FRAGMENT = /* glsl */`
uniform vec3 uBase; uniform vec3 uAccent; uniform vec3 uDanger; uniform vec3 uWarn;
uniform float uSelected; uniform float uOutside; uniform float uOverhang;
varying vec3 vN; varying vec3 vView;
void main() {
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(vView);
  float key = max(dot(n, normalize(vec3(0.35, -0.55, 0.85))), 0.0);
  float fill = max(dot(n, normalize(vec3(-0.6, 0.4, 0.3))), 0.0);
  float light = 0.38 + 0.55 * key + 0.2 * fill;
  vec3 col = uBase;
  if (-n.z > uOverhang) col = mix(col, uWarn, 0.85);
  col = mix(col, uAccent, 0.3 * uSelected);
  col = mix(col, uDanger, 0.5 * uOutside);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 2.5) * uSelected;
  col = col * light + uAccent * rim * 0.5;
  if (!gl_FrontFacing) col = mix(col, uDanger, 0.6);
  gl_FragColor = vec4(col, 1.0);
}`;

/** Query. A CSS colour token (e.g. "--canvas") resolved to a three Color; works for color-mix() and any syntax the browser resolves. */
function tokenColor(name) {
  const probe = document.createElement("span");
  probe.style.color = `var(${name})`;
  document.body.append(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  return new Color(resolved);
}

/** Pure function. Line-segment vertex positions of the bed grid: a line every `step` mm over [0, sizeX] x [0, sizeY] (z = 0). */
function gridPositions(sizeX, sizeY, step, skipEvery = 0) {
  const out = [];
  for (let x = 0; x <= sizeX; x += step) if (!skipEvery || x % skipEvery) out.push(x, 0, 0, x, sizeY, 0);
  for (let y = 0; y <= sizeY; y += step) if (!skipEvery || y % skipEvery) out.push(0, y, 0, sizeX, y, 0);
  return new Float32Array(out);
}

const lines = (positions, color, opacity = 1) => {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  return new LineSegments(geometry, new LineBasicMaterial({color, transparent: opacity < 1, opacity}));
};

export class SceneView {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} handlers {onPick(id|null, faceIndex|null), onMoveStart(id), onMove(id, x, y), onMoveEnd(id), onGizmoStart(id), onGizmo(id, {pos, quat, scale}), onGizmoEnd(id)}
   */
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.renderer = new WebGLRenderer({canvas, antialias: true});
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(FOV_DEGREES, 1, NEAR, 2000);
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;
    this.controls.addEventListener("change", () => this.invalidate());
    this.bedGroup = new Group();
    this.modelGroup = new Group();
    this.previewGroup = new Group();
    this.previewGroup.visible = false;
    this.scene.add(this.bedGroup, this.modelGroup, this.previewGroup);
    this.models = new Map();  // id -> {mesh, tri, material}
    this.bed = {x: 220, y: 220, z: 250};
    this.mode = "prepare";
    this.tool = "move";
    this.layFlat = false;
    this.toolpath = null;
    this.raycaster = new Raycaster();
    this.nozzle = new Mesh(new ConeGeometry(1.2, 3.5, 16).rotateX(-Math.PI / 2), new MeshBasicMaterial({color: "#ffffff"}));
    this.nozzle.visible = false;
    this.previewGroup.add(this.nozzle);
    this.#makeGizmo();
    this.#listen();
    this.applyTheme();
    this.setBed(this.bed.x, this.bed.y, this.bed.z);
    this.setView("iso");
  }

  /** Command. Schedules one render on the next animation frame. */
  invalidate() {
    if (this.frame || this.disposed) return;
    this.frame = requestAnimationFrame(() => { this.frame = 0; this.renderer.render(this.scene, this.camera); });
  }

  /** Command. Matches the canvas to its CSS size. */
  resize(width, height) {
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }

  // ---- theme and bed ----
  /** Command. Reads the page's colour tokens into the scene (call after the theme or family changes). */
  applyTheme() {
    this.colors = {canvas: tokenColor("--canvas"), bed: tokenColor("--raised"), line: tokenColor("--line"), strong: tokenColor("--strong-line"), accent: tokenColor("--accent"), muted: tokenColor("--muted"), text: tokenColor("--text"),
      panel: tokenColor("--panel")};
    this.scene.background = this.colors.canvas;
    this.#buildBed();
    for (const entry of this.models.values()) this.#paintModel(entry);
    this.nozzle.material.color.copy(this.colors.text);
    this.invalidate();
  }

  /** Command. Sets the build volume; rebuilds the bed drawing when it changed. */
  setBed(x, y, z) {
    const changed = x !== this.bed.x || y !== this.bed.y || z !== this.bed.z;
    this.bed = {x, y, z};
    if (changed || !this.bedGroup.children.length) this.#buildBed();
  }

  #buildBed() {
    this.bedGroup.children.forEach(child => { child.geometry?.dispose(); child.material?.dispose(); });
    this.bedGroup.clear();
    const {x, y, z} = this.bed, c = this.colors;
    const plate = new Mesh(new PlaneGeometry(x, y).translate(x / 2, y / 2, -0.05), new MeshBasicMaterial({color: c.bed}));
    const minor = lines(gridPositions(x, y, GRID_MINOR_MM, GRID_MAJOR_MM), c.line, 0.7), major = lines(gridPositions(x, y, GRID_MAJOR_MM), c.strong, 0.9);
    const border = lines(new Float32Array([0, 0, 0, x, 0, 0, x, 0, 0, x, y, 0, x, y, 0, 0, y, 0, 0, y, 0, 0, 0, 0]), c.text, 0.9);
    const volume = lines(new Float32Array([0, 0, z, x, 0, z, x, 0, z, x, y, z, x, y, z, 0, y, z, 0, y, z, 0, 0, z, 0, 0, 0, 0, 0, z, x, 0, 0, x, 0, z, x, y, 0, x, y, z, 0, y, 0, 0, y, z]), c.strong, 0.45);
    const axisLength = Math.min(30, x / 4);
    const axisX = lines(new Float32Array([0, 0, 0.1, axisLength, 0, 0.1]), new Color(AXIS_X)), axisY = lines(new Float32Array([0, 0, 0.1, 0, axisLength, 0.1]), new Color(AXIS_Y));
    const front = new Mesh(new ConeGeometry(4, 8, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(x / 2, -8, 0), new MeshBasicMaterial({color: c.muted}));  // a small arrow marks the front edge
    plate.renderOrder = -2;
    this.bedGroup.add(plate, minor, major, border, volume, axisX, axisY, front);
    this.camera.far = Math.hypot(x, y, z) * FAR_FACTOR;
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }

  // ---- models ----
  #paintModel(entry) {
    const u = entry.material.uniforms;
    u.uBase.value.copy(this.colors.muted).lerp(this.colors.text, MODEL_COLOR_MIX).lerp(this.colors.accent, 0.35);
    u.uAccent.value.copy(this.colors.accent);
  }

  #makeModel(model) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(model.tri, 3));
    geometry.computeVertexNormals();
    const material = new ShaderMaterial({
      vertexShader: MODEL_VERTEX, fragmentShader: MODEL_FRAGMENT, side: DoubleSide,
      uniforms: {uBase: {value: new Color()}, uAccent: {value: new Color()}, uDanger: {value: new Color(DANGER)}, uWarn: {value: new Color(WARN)}, uSelected: {value: 0}, uOutside: {value: 0}, uOverhang: {value: 2}},
    });
    const mesh = new Mesh(geometry, material);
    mesh.userData.id = model.id;
    mesh.frustumCulled = false;  // the bounding sphere of a re-centred soup is right, but a mirrored/scaled mesh is cheap to draw anyway
    this.modelGroup.add(mesh);
    const entry = {mesh, tri: model.tri, material};
    this.#paintModel(entry);
    return entry;
  }

  /**
   * Command. Shows these models.
   * @param {object[]} models see lib/placement.js
   * @param {number|null} selected id of the selected model
   * @param {Set<number>} outside ids of models that do not fit the plate (tinted)
   * @param {number|null} overhangSine sin(support angle) to paint overhangs red; null = off
   */
  setModels(models, selected, outside, overhangSine) {
    const keep = new Set(models.map(m => m.id));
    for (const [id, entry] of this.models) if (!keep.has(id)) { entry.mesh.geometry.dispose(); entry.material.dispose(); this.modelGroup.remove(entry.mesh); this.models.delete(id); }
    for (const model of models) {
      let entry = this.models.get(model.id);
      if (entry && entry.tri !== model.tri) { entry.mesh.geometry.dispose(); entry.material.dispose(); this.modelGroup.remove(entry.mesh); entry = null; }
      if (!entry) { entry = this.#makeModel(model); this.models.set(model.id, entry); }
      entry.mesh.position.set(...model.pos);
      entry.mesh.quaternion.set(...model.quat);
      entry.mesh.scale.set(...model.scale);
      const u = entry.material.uniforms;
      u.uSelected.value = model.id === selected ? 1 : 0;
      u.uOutside.value = outside.has(model.id) ? 1 : 0;
      u.uOverhang.value = overhangSine ?? 2;
    }
    this.#attachGizmo(selected);
    this.invalidate();
  }

  // ---- gizmo ----
  #makeGizmo() {
    this.gizmo = new TransformControls(this.camera, this.canvas);
    this.gizmo.size = GIZMO_SIZE;
    this.gizmo.setScaleSnap(null);
    this.gizmoHelper = this.gizmo.getHelper();
    this.scene.add(this.gizmoHelper);
    this.gizmo.addEventListener("change", () => this.invalidate());
    this.gizmo.addEventListener("dragging-changed", event => {
      this.controls.enabled = !event.value;
      const id = this.gizmo.object?.userData.id;
      if (id === undefined) return;
      if (event.value) this.handlers.onGizmoStart(id);
      else this.handlers.onGizmoEnd(id);
    });
    this.gizmo.addEventListener("objectChange", () => {
      const mesh = this.gizmo.object;
      this.handlers.onGizmo(mesh.userData.id, {pos: mesh.position.toArray(), quat: mesh.quaternion.toArray(), scale: mesh.scale.toArray()});
    });
  }

  #attachGizmo(selected) {
    const entry = this.models.get(selected);
    const show = entry && this.mode === "prepare" && !this.layFlat && !this.gizmo.dragging;
    if (!show) { if (!this.gizmo.dragging) this.gizmo.detach(); return; }
    if (this.gizmo.object !== entry.mesh) this.gizmo.attach(entry.mesh);
    this.gizmo.setMode(this.tool === "move" ? "translate" : this.tool);
    this.gizmo.showZ = this.tool !== "move";  // moving is on the plate (X, Y); lifting a model off the bed is never wanted
  }

  /** Command. Chooses the tool: "move" | "rotate" | "scale". */
  setTool(tool) { this.tool = tool; this.#attachGizmo(this.gizmo.object?.userData.id); this.invalidate(); }

  /** Command. Face-picking mode (lay flat). */
  setLayFlat(on) { this.layFlat = on; this.canvas.style.cursor = on ? "crosshair" : ""; this.#attachGizmo(this.gizmo.object?.userData.id); this.invalidate(); }

  // ---- pointer ----
  #ndc(event) {
    const rect = this.canvas.getBoundingClientRect();
    return new Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  }

  #hit(event) {
    if (this.mode !== "prepare") return null;
    this.raycaster.setFromCamera(this.#ndc(event), this.camera);
    const hits = this.raycaster.intersectObjects([...this.models.values()].map(entry => entry.mesh), false);
    return hits[0] ?? null;
  }

  #listen() {
    let press = null;
    this.canvas.addEventListener("pointerdown", event => {
      if (event.button !== 0 || this.gizmo.axis !== null && this.gizmo.object) return;
      const hit = this.#hit(event);
      press = {x: event.clientX, y: event.clientY, hit, moved: false, drag: null};
      if (hit && !this.layFlat && this.tool === "move") {
        const id = hit.object.userData.id;
        this.handlers.onPick(id, null);
        const plane = new Plane(new Vector3(0, 0, 1), -hit.point.z);
        press.drag = {id, plane, start: hit.point.clone(), origin: hit.object.position.clone(), started: false};
        this.controls.enabled = false;
        this.canvas.setPointerCapture(event.pointerId);
      }
    }, {capture: true});
    this.canvas.addEventListener("pointermove", event => {
      if (!press) return;
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > DRAG_THRESHOLD_PX) press.moved = true;
      const drag = press.drag;
      if (!drag || !press.moved) return;
      this.raycaster.setFromCamera(this.#ndc(event), this.camera);
      const point = this.raycaster.ray.intersectPlane(drag.plane, new Vector3());
      if (!point) return;
      if (!drag.started) { drag.started = true; this.handlers.onMoveStart(drag.id); }
      this.handlers.onMove(drag.id, drag.origin.x + point.x - drag.start.x, drag.origin.y + point.y - drag.start.y);
    });
    this.canvas.addEventListener("pointerup", event => {
      if (!press || event.button !== 0) return;
      const {drag, moved, hit} = press;
      press = null;
      if (drag) { this.controls.enabled = true; if (drag.started) this.handlers.onMoveEnd(drag.id); return; }
      if (moved) return;  // an orbit or pan
      if (hit) this.handlers.onPick(hit.object.userData.id, hit.faceIndex);
      else this.handlers.onPick(null, null);
    });
  }

  /** Query. Page coordinates (px) of a point given in bed mm; used by the tests to click on models. */
  screenOf(x, y, z) {
    const p = new Vector3(x, y, z).project(this.camera), rect = this.canvas.getBoundingClientRect();
    return {x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height};
  }

  // ---- camera ----
  /** Command. Puts the camera on a standard view: "iso" | "top" | "front" | "back" | "left" | "right", framing the plate (or the preview). */
  setView(name) {
    const target = this.#focus(), radius = target.radius * VIEW_DISTANCE / Math.tan((FOV_DEGREES * Math.PI) / 360);
    const elevation = Math.min(VIEW_ELEVATION[name], Math.PI / 2 - TOP_VIEW_EPSILON), azimuth = VIEW_AZIMUTH[name];
    this.controls.target.copy(target.centre);
    this.camera.position.set(target.centre.x + radius * Math.cos(elevation) * Math.cos(azimuth), target.centre.y + radius * Math.cos(elevation) * Math.sin(azimuth), target.centre.z + radius * Math.sin(elevation));
    this.camera.lookAt(target.centre);
    this.controls.update();
    this.invalidate();
  }

  #focus() {
    const {x, y, z} = this.bed;
    if (this.mode === "preview" && this.toolpath) {
      const b = this.toolpath.parsed.stats.bounds, centre = new Vector3((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2);
      return {centre, radius: Math.max(20, Math.hypot(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ) / 2)};
    }
    const height = Math.min(z, Math.max(x, y) / 2);  // a very tall build volume must not push the camera away from the plate
    return {centre: new Vector3(x / 2, y / 2, height / 4), radius: Math.hypot(x, y, height) / 2};
  }

  // ---- preview ----
  /** Command. Switches between the models ("prepare") and the toolpath ("preview"). */
  setMode(mode) {
    this.mode = mode;
    this.modelGroup.visible = mode === "prepare";
    this.previewGroup.visible = mode === "preview";
    this.#attachGizmo(this.gizmo.object?.userData.id);
    this.invalidate();
  }

  /** Command. Shows a parsed G-code (or nothing) as the toolpath. */
  setToolpath(parsed) {
    if (this.toolpath) { this.previewGroup.remove(this.toolpath.mesh, this.toolpath.travel); this.toolpath.dispose(); this.toolpath = null; }
    if (parsed && parsed.n) {
      this.toolpath = new Toolpath(parsed);
      this.previewGroup.add(this.toolpath.mesh, this.toolpath.travel);
    }
    this.nozzle.visible = false;
    this.invalidate();
  }

  /**
   * Command. Applies the preview state; returns {layer, position} of the playhead, or null when there is no toolpath.
   * @param {object} state {head, colorBy, showTravel, singleLayer, hidden}
   */
  setPreview(state) {
    if (!this.toolpath) return null;
    const {layer} = this.toolpath.update(state);
    const position = this.toolpath.headPosition(state.head);
    this.nozzle.visible = state.head < this.toolpath.parsed.n;
    this.nozzle.position.copy(position).add(new Vector3(0, 0, 1.75));
    this.invalidate();
    return {layer, position};
  }

  /** Command. Frees everything. */
  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.gizmo.dispose();
    this.controls.dispose();
    this.setToolpath(null);
    this.renderer.dispose();
  }
}
