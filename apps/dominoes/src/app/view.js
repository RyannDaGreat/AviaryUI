/**
 * The 3D view (three.js). All tiles are ONE instanced mesh (one draw call, thousands of tiles); static boxes are another.
 * The view never owns physics: it draws a pose array (7 floats per tile: x, y, z, qx, qy, qz, qw) it is handed.
 */
import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
import {RoomEnvironment} from "three/addons/environments/RoomEnvironment.js";
import {DOMINO} from "./constants.js";
import {dominoMaterial, gridTexture, skyTexture, linearRGB} from "./materials.js";

const FOV = 50;
const FRAME_FIT = 0.7;  // camera distance as a fraction of what fits the bounding sphere: a layout is rarely a full sphere, so this fills the window better
const DEFAULT_VIEW = [0.45, 0.62, 0.62];  // direction from the layout to the camera: south-east and above
const NEAR = 0.05, FAR = 3000;
const TILE_BEVEL = 0.02, TILE_BEVEL_SEGMENTS = 1;  // one bevel segment: edges catch the light at 108 triangles a tile (two segments cost 300, 12k tiles would be 3.6M)
const FLOOR_SIZE = 1600;  // wide enough that fog hides the edge
const FOG_NEAR = 80, FOG_FAR = 700;
const SHADOW_PADDING = 6;  // shadow frustum margin around the layout, world units
const SHADOW_MIN_HALF = 14;  // smallest half-size of the shadow frustum, so a lone tile still gets a sharp shadow
const MIN_CAPACITY = 64;
const SHADOW_MAP = 2048, SHADOW_MAP_BIG = 4096, SHADOW_BIG_HALF = 60;  // big layouts get a bigger shadow map so tiles keep a crisp shadow
const FOLLOW_SMOOTH = 3;  // follow-camera easing, per second
const FOLLOW_DISTANCE_MIN = 7;
const ORBIT_MIN = 2 * NEAR, ORBIT_MAX = FAR / 2;  // dolly range, set by the camera's clip planes: nearer than the near plane the target vanishes, farther than half the far plane the floor is cut off
const GHOST_OPACITY = 0.85;
const GHOST_TINT = 0xffb84d;
const GHOST_GLOW = 1;  // share of the tint added as light, so a preview of white tiles still shows on a light floor
const BELL_GOLD = 0xd9a441;
const ROD_COLOR = 0x8a8f99;
const ROD_RADIUS = 0.03;

/** Pure function. Smallest power of two >= n (at least MIN_CAPACITY). @example capacityFor(100) // 128 */
export const capacityFor = n => Math.max(MIN_CAPACITY, 2 ** Math.ceil(Math.log2(Math.max(1, n))));

/**
 * Command. Writes the 4x4 matrix of an instance from a pose and a uniform scale into `out` at `at`.
 *
 * @param {Float32Array|number[]} poses - 7 floats per body
 * @param {number} i - body index
 * @param {number} scale - uniform scale
 * @param {Float32Array} out - instance matrix array (16 floats per instance)
 * @param {number} at - instance index
 */
export function writeMatrix(poses, i, scale, out, at) {
  const p = i * 7, [x, y, z, w] = [poses[p + 3], poses[p + 4], poses[p + 5], poses[p + 6]];
  const [xx, yy, zz, xy, xz, yz, wx, wy, wz] = [x * x * 2, y * y * 2, z * z * 2, x * y * 2, x * z * 2, y * z * 2, w * x * 2, w * y * 2, w * z * 2];
  const o = at * 16;
  out[o] = (1 - yy - zz) * scale; out[o + 1] = (xy + wz) * scale; out[o + 2] = (xz - wy) * scale; out[o + 3] = 0;
  out[o + 4] = (xy - wz) * scale; out[o + 5] = (1 - xx - zz) * scale; out[o + 6] = (yz + wx) * scale; out[o + 7] = 0;
  out[o + 8] = (xz + wy) * scale; out[o + 9] = (yz - wx) * scale; out[o + 10] = (1 - xx - yy) * scale; out[o + 11] = 0;
  out[o + 12] = poses[p]; out[o + 13] = poses[p + 1]; out[o + 14] = poses[p + 2]; out[o + 15] = 1;
}

export class View {
  /**
   * Command. Creates the renderer on `canvas`, sized to `holder`.
   *
   * @param {HTMLCanvasElement} canvas
   * @param {HTMLElement} holder - the element whose size the canvas follows
   */
  constructor(canvas, holder) {
    this.canvas = canvas;
    this.holder = holder;
    this.renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: "high-performance"});
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;  // shadows redraw only when something moved
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, NEAR, FAR);
    this.camera.position.set(14, 12, 14);
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, {enableDamping: true, dampingFactor: 0.12, minDistance: ORBIT_MIN, maxDistance: ORBIT_MAX});  // the camera may orbit below the floor too
    this.controls.mouseButtons = {LEFT: -1, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE};  // left is for the tools
    this.controls.screenSpacePanning = false;
    this.scene.environment = new THREE.PMREMGenerator(this.renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.45;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x445566, 0.7);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE), new THREE.MeshStandardMaterial({roughness: 0.9, metalness: 0}));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
    this.tiles = null; this.statics = null; this.moverMeshes = []; this.scale = null; this.n = 0; this.mode = "orbit";
    this.ghost = {tiles: null, statics: null, movers: [], capacity: 0};
    this.selectionBox = new THREE.Box3Helper(new THREE.Box3(), 0xffb84d);
    this.selectionBox.visible = false;
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color: 0xffb84d, depthTest: false, transparent: true}));
    this.marker.visible = false; this.marker.renderOrder = 10;
    this.scene.add(this.selectionBox, this.marker);
    this.shadowsOn = true;
    this.shadowDirty = true;
    this.followPoint = new THREE.Vector3();
    this.firstPerson = null;
    this.tileGeometry = () => new RoundedBoxGeometry(DOMINO.width, DOMINO.height, DOMINO.thickness, TILE_BEVEL_SEGMENTS, TILE_BEVEL);
    this.#observe();
  }

  #observe() {
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.holder);
    this.resize();
  }

  /** Command. Matches the canvas to its holder. */
  resize() {
    const {clientWidth: w, clientHeight: h} = this.holder;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Command. Applies render scale (device pixel ratio multiplier) and shadow switch. */
  setQuality({scale, shadows}) {
    this.renderer.setPixelRatio(Math.max(0.25, (window.devicePixelRatio || 1) * scale));
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    this.shadowsOn = shadows;
    this.shadowDirty = true;
    this.floor.material.needsUpdate = true;
    for (const m of [this.tiles, this.statics].filter(Boolean)) m.material.needsUpdate = true;
    this.resize();
  }

  /** Command. Re-colours sky, floor and lights from the theme: colours are CSS colour strings. */
  setTheme({sky, horizon, ground, line, dark}) {
    this.scene.background = skyTexture(sky, horizon);
    this.scene.fog = new THREE.Fog(new THREE.Color(horizon), FOG_NEAR, FOG_FAR);
    this.floor.material.map?.dispose();
    const map = gridTexture(ground, line);
    map.repeat.set(FLOOR_SIZE / 5, FLOOR_SIZE / 5);
    this.floor.material.map = map;
    this.floor.material.needsUpdate = true;
    this.hemi.color.set(dark ? 0x8fa6d6 : 0xffffff);
    this.hemi.groundColor.set(dark ? 0x1b2233 : 0x7d8a99);
    this.hemi.intensity = dark ? 0.55 : 0.8;
    this.sun.intensity = dark ? 1.9 : 2.4;
    this.sun.color.set(dark ? 0xdfe8ff : 0xfff4e0);
    this.scene.environmentIntensity = dark ? 0.3 : 0.5;
  }

  /** Command. Builds all instanced meshes for a compiled scene. Frees the previous ones. */
  loadScene(scene) {
    this.n = scene.n;
    this.scale = scene.scale;
    this.#buildTiles(scene);
    this.#buildStatics(scene.statics);
    this.#buildMovers(scene.movers, scene.n);
    this.#fitSun(scene.bounds);
    this.selectionBox.visible = false;
    this.shadowDirty = true;
  }

  /** Command. Fills the tile mesh from a scene. The mesh is reused while the capacity fits (dragging a group rebuilds every frame). */
  #buildTiles(scene) {
    const capacity = capacityFor(scene.n);
    if (this.tiles?.instanceMatrix.count !== capacity) {
      if (this.tiles) { this.scene.remove(this.tiles); this.tiles.geometry.dispose(); this.tiles.dispose(); }
      const geometry = this.tileGeometry();
      geometry.setAttribute("aFace", new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3));
      geometry.setAttribute("aSel", new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1));
      const mesh = new THREE.InstancedMesh(geometry, this.tilesMaterial ??= dominoMaterial(), capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;  // instances spread over the whole field; the mesh bound is not kept up to date
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
      this.tiles = mesh;
      this.scene.add(mesh);
    }
    const mesh = this.tiles, face = mesh.geometry.getAttribute("aFace"), color = mesh.instanceColor;
    for (let i = 0; i < scene.n; i++) {
      writeMatrix(scene.poses, i, scene.scale[i], mesh.instanceMatrix.array, i);
      color.array.set(linearRGB(scene.body[i]), i * 3);
      face.array.set(linearRGB(scene.face[i]), i * 3);
    }
    mesh.geometry.getAttribute("aSel").array.fill(0);
    for (const a of [mesh.instanceMatrix, color, face, mesh.geometry.getAttribute("aSel")]) a.needsUpdate = true;
    mesh.count = scene.n;
  }

  #buildStatics(statics) {
    const capacity = capacityFor(statics.length);
    if (this.statics?.instanceMatrix.count !== capacity) {
      if (this.statics) { this.scene.remove(this.statics); this.statics.geometry.dispose(); this.statics.dispose(); }
      this.statics = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 1, 0.02), this.staticsMaterial ??= new THREE.MeshStandardMaterial({roughness: 0.7, metalness: 0.05}), capacity);
      this.statics.castShadow = this.statics.receiveShadow = true;
      this.statics.frustumCulled = false;
      this.scene.add(this.statics);
    }
    const mesh = this.statics;
    const [matrix, position, quaternion, size, color] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Color()];
    statics.forEach((s, i) => {
      matrix.compose(position.set(s.x, s.y, s.z), quaternion.set(...s.q), size.set(s.sx, s.sy, s.sz));
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.setHex(s.color));
    });
    mesh.count = statics.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  #buildMovers(movers, n) {
    for (const m of this.moverMeshes) { this.scene.remove(m.object); m.rod && this.scene.remove(m.rod); }
    this.moverMeshes = [];
    this.addMovers(movers, n);
  }

  /** Command. Adds meshes for movers beyond those already drawn (thrown balls appear while running). */
  addMovers(movers, n) {
    for (let i = this.moverMeshes.length; i < movers.length; i++) {
      const made = makeMoverMesh(movers[i]);
      made.index = n + i;
      made.spec = movers[i];
      this.scene.add(made.object);
      if (made.rod) this.scene.add(made.rod);
      this.moverMeshes.push(made);
    }
  }

  #fitSun({min, max}) {
    const [cx, cz] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
    const half = Math.max(SHADOW_MIN_HALF, (Math.hypot(max[0] - min[0], max[2] - min[2]) / 2) + SHADOW_PADDING);
    this.sun.position.set(cx + half * 0.6, half * 1.1 + max[1], cz + half * 0.45);
    this.sun.target.position.set(cx, 0, cz);
    const cam = this.sun.shadow.camera;
    Object.assign(cam, {left: -half, right: half, top: half, bottom: -half, near: 1, far: half * 4 + max[1]});
    cam.updateProjectionMatrix();
    const size = half > SHADOW_BIG_HALF ? SHADOW_MAP_BIG : SHADOW_MAP;
    if (this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.sceneHalf = half;
  }

  /**
   * Command. Draws new poses: rewrites the matrices of the listed tiles and places every mover.
   *
   * @param {Float32Array} poses - tiles first, then movers
   * @param {Iterable<number>} dirty - indices whose pose changed (tiles and movers)
   */
  applyPoses(poses, dirty) {
    const m = this.tiles.instanceMatrix.array;
    let changed = false;
    for (const i of dirty) { if (i < this.n) { writeMatrix(poses, i, this.scale[i], m, i); changed = true; } }
    if (changed) { this.tiles.instanceMatrix.needsUpdate = true; this.shadowDirty = true; }
    for (const mv of this.moverMeshes) { placeMover(mv, poses); }
    if (this.moverMeshes.length) this.shadowDirty = true;
  }

  /** Command. Writes every tile's matrix (after a seek). */
  applyAll(poses) {
    const m = this.tiles.instanceMatrix.array;
    for (let i = 0; i < this.n; i++) writeMatrix(poses, i, this.scale[i], m, i);
    this.tiles.instanceMatrix.needsUpdate = true;
    for (const mv of this.moverMeshes) placeMover(mv, poses);
    this.shadowDirty = true;
  }

  /** Command. Highlights tiles (a Set of tile indices) and boxes the selection; `box` = {min, max} or null. */
  setSelection(indices, box) {
    const sel = this.tiles.geometry.getAttribute("aSel");
    sel.array.fill(0);
    for (const i of indices) sel.array[i] = 1;
    sel.needsUpdate = true;
    this.selectionBox.visible = !!box;
    if (box) this.selectionBox.box.set(new THREE.Vector3(...box.min), new THREE.Vector3(...box.max));
  }

  /**
   * Command. Shows a see-through preview of a compiled scene (tiles, statics and props). Null clears it.
   *
   * @param {object|null} scene - result of compile() for the items about to be placed
   */
  setGhost(scene) {
    const g = this.ghost;
    g.movers.forEach(m => { this.scene.remove(m.object); m.rod && this.scene.remove(m.rod); });
    g.movers = [];
    if (!scene) { if (g.tiles) g.tiles.count = 0; if (g.statics) g.statics.count = 0; return; }
    if (!g.tiles || g.tiles.instanceMatrix.count < scene.n) {
      if (g.tiles) { this.scene.remove(g.tiles); g.tiles.geometry.dispose(); }
      const capacity = capacityFor(scene.n);
      g.tiles = new THREE.InstancedMesh(this.tileGeometry(), ghostMaterial(), capacity);
      g.tiles.geometry.setAttribute("aFace", new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3));
      g.tiles.geometry.setAttribute("aSel", new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1));
      g.tiles.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
      g.tiles.frustumCulled = false;
      g.tiles.renderOrder = 5;
      this.scene.add(g.tiles);
    }
    const face = g.tiles.geometry.getAttribute("aFace"), color = g.tiles.instanceColor;
    for (let i = 0; i < scene.n; i++) {
      writeMatrix(scene.poses, i, scene.scale[i], g.tiles.instanceMatrix.array, i);
      color.array.set(linearRGB(scene.body[i]), i * 3);
      face.array.set(linearRGB(scene.face[i]), i * 3);
    }
    g.tiles.count = scene.n;
    for (const a of [g.tiles.instanceMatrix, face, color]) a.needsUpdate = true;
    this.#ghostStatics(scene.statics);
    scene.movers.forEach(spec => {
      const made = makeMoverMesh(spec);
      ghostify(made.object);
      if (made.rod) ghostify(made.rod);
      placeMover({...made, spec}, new Float32Array([...spec.pos, 0, 0, 0, 1]), 0);
      this.scene.add(made.object);
      if (made.rod) this.scene.add(made.rod);
      g.movers.push(made);
    });
  }

  #ghostStatics(statics) {
    const g = this.ghost;
    if (!g.statics || g.statics.instanceMatrix.count < statics.length) {
      if (g.statics) { this.scene.remove(g.statics); g.statics.geometry.dispose(); }
      g.statics = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({color: GHOST_TINT, transparent: true, opacity: GHOST_OPACITY, depthWrite: false}), capacityFor(statics.length));
      g.statics.frustumCulled = false;
      this.scene.add(g.statics);
    }
    const [matrix, position, quaternion, size] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
    statics.forEach((s, i) => g.statics.setMatrixAt(i, matrix.compose(position.set(s.x, s.y, s.z), quaternion.set(...s.q), size.set(s.sx, s.sy, s.sz))));
    g.statics.count = statics.length;
    g.statics.instanceMatrix.needsUpdate = true;
  }

  /** Command. Shows the placement ring at a point (or hides it). */
  setMarker(point) {
    this.marker.visible = !!point;
    if (point) this.marker.position.set(point[0], point[1] + 0.02, point[2]);
  }

  /** Query. The camera's world-space ray through a pointer position: {origin, dir} as plain arrays. */
  rayAt(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    return {origin: ray.ray.origin.toArray(), dir: ray.ray.direction.toArray()};
  }

  /** Query. Window coordinates [x, y] of a world point (for scripted checks and overlays). */
  screenOf(point) {
    const rect = this.canvas.getBoundingClientRect(), v = new THREE.Vector3(...point).project(this.camera);
    return [rect.left + (v.x + 1) / 2 * rect.width, rect.top + (1 - v.y) / 2 * rect.height];
  }

  /** Query. Unit vector the camera looks along, as an array. */
  cameraDirection() { return this.camera.getWorldDirection(new THREE.Vector3()).toArray(); }

  /**
   * Command. Looks at a layout from a viewing direction (default: a 3/4 view from the south-east), at the distance
   * where the whole bounding box fits.
   *
   * @param {{min: number[], max: number[]}} bounds Box corners, [x, y, z].
   * @param {number[]} [from] Direction from the layout toward the camera, [x, y, z]; any length.
   */
  frame({min, max}, from = DEFAULT_VIEW) {
    const centre = new THREE.Vector3((min[0] + max[0]) / 2, Math.max(0, (min[1] + max[1]) / 4), (min[2] + max[2]) / 2);
    const radius = Math.max(3, Math.hypot(max[0] - min[0], max[2] - min[2]) / 2 + (max[1] - min[1]) / 2);
    const distance = radius / Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * FRAME_FIT;
    const unit = new THREE.Vector3(...from).normalize().multiplyScalar(distance);
    this.lookFrom(centre.clone().add(unit).toArray(), centre.toArray());
  }

  /** Command. Places the orbit camera at a position looking at a target. */
  lookFrom(position, target) {
    this.camera.position.set(...position);
    this.controls.target.set(...target);
    this.controls.update();
  }

  /** Command. A top-down view of the same target. */
  topDown() {
    const t = this.controls.target, height = this.camera.position.distanceTo(t);
    this.camera.position.set(t.x, t.y + height, t.z + 0.001);
    this.controls.update();
  }

  /**
   * Command. Switches camera mode: "orbit" (mouse), "follow" (tracks a point, mouse still orbits) or "first" (set each frame).
   */
  setMode(mode) {
    this.mode = mode;
    this.controls.enabled = mode !== "first";
    this.marker.visible = mode === "orbit" && this.marker.visible;
  }

  /** Command. Eases the orbit camera toward a point so the action stays centred, keeping the user's viewing offset. */
  follow(point, dt) {
    if (!point) return;
    const target = this.controls.target, wanted = new THREE.Vector3(...point), step = wanted.clone().sub(target).multiplyScalar(1 - Math.exp(-FOLLOW_SMOOTH * dt));
    target.add(step);
    this.camera.position.add(step);
    const offset = this.camera.position.clone().sub(target), length = offset.length();
    if (length < FOLLOW_DISTANCE_MIN) this.camera.position.copy(target).add(offset.setLength(FOLLOW_DISTANCE_MIN));
  }

  /** Command. Puts the camera at a first-person pose: feet position, yaw (0 looks along +Z), pitch (up positive). */
  setFirstPerson({x, y, z, yaw, pitch}) {
    this.camera.position.set(x, y, z);
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.set(pitch, yaw + Math.PI, 0);  // three's camera looks down -Z; yaw 0 should look along +Z
  }

  /** Command. Draws one frame. */
  render() {
    if (this.mode !== "first") this.controls.update();
    if (this.shadowsOn && this.shadowDirty) { this.renderer.shadowMap.needsUpdate = true; this.shadowDirty = false; }
    this.renderer.render(this.scene, this.camera);
  }

  /** Command. Renders, then returns the canvas as a PNG blob. */
  capturePng() {
    this.render();
    return new Promise((resolve, reject) => this.canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("The canvas could not make an image.")), "image/png"));
  }

  /** Command. Frees GPU resources and stops observing. */
  dispose() {
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
  }
}

/** Command. A see-through, tinted copy of the tile material for previews. */
function ghostMaterial() {
  const material = dominoMaterial(GHOST_OPACITY);
  material.emissive = new THREE.Color(GHOST_TINT).multiplyScalar(GHOST_GLOW);
  return material;
}

/** Command. Makes every material under an object see-through and tinted (a preview prop). */
function ghostify(object) {
  object.traverse(o => {
    if (!o.material) return;
    o.material = o.material.clone();
    Object.assign(o.material, {transparent: true, opacity: GHOST_OPACITY, depthWrite: false});
  });
}

/** Command. Builds the mesh(es) of a mover spec: a ball, a pendulum bob with its rod, or a bell. */
function makeMoverMesh(spec) {
  if (spec.kind === "bell") {
    const k = spec.k, profile = [[0.0, 0.8], [0.1, 0.74], [0.16, 0.55], [0.24, 0.1], [0.34, -0.38], [0.46, -0.66], [0.5, -0.7], [0.0, -0.7]].map(([r, y]) => new THREE.Vector2(r * k, y * k));
    const bell = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), new THREE.MeshStandardMaterial({color: BELL_GOLD, metalness: 0.7, roughness: 0.3, side: THREE.DoubleSide}));
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.1 * k, 16, 12), new THREE.MeshStandardMaterial({color: 0x3a2a1a, roughness: 0.6}));
    clapper.position.y = -0.62 * k;
    bell.add(clapper);
    bell.castShadow = true;
    const object = new THREE.Group();
    object.add(bell);
    return {object, rod: null};
  }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(spec.r, 32, 20), new THREE.MeshStandardMaterial({color: spec.color, roughness: 0.25, metalness: 0.1}));
  ball.castShadow = true;
  const object = new THREE.Group();
  object.add(ball);
  if (spec.kind !== "bob") return {object, rod: null};
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(ROD_RADIUS, ROD_RADIUS, 1, 8), new THREE.MeshStandardMaterial({color: ROD_COLOR, roughness: 0.5, metalness: 0.4}));
  rod.castShadow = true;
  return {object, rod};
}

/** Command. Moves a mover's mesh to its pose; the rod of a pendulum spans pivot to bob. */
function placeMover(made, poses, indexOverride) {
  const p = (indexOverride ?? made.index) * 7;
  made.object.position.set(poses[p], poses[p + 1], poses[p + 2]);
  made.object.quaternion.set(poses[p + 3], poses[p + 4], poses[p + 5], poses[p + 6]);
  if (!made.rod || !made.spec?.pivot) return;
  const [bob, pivot] = [made.object.position, new THREE.Vector3(...made.spec.pivot)], span = bob.clone().sub(pivot);
  made.rod.position.copy(pivot).add(bob).multiplyScalar(0.5);
  made.rod.scale.set(1, span.length(), 1);
  made.rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), span.normalize());
}
