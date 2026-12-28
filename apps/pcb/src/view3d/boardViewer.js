/**
 * BoardViewer: the 3D board preview. Framework free: `new BoardViewer(parentElement, {onHover, describePart, background})`.
 * World frame: x = board x, z = board y, y = up, board centre at the origin (see geometry3d.js). It renders only when something changes
 * (camera moves, a texture arrives, an animation runs, the pointer highlights something) and never leaves a frame loop running.
 */
import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {RoomEnvironment} from "three/addons/environments/RoomEnvironment.js";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {placedPads} from "../core/board.js";
import {layerPrimitives, drillList} from "../core/primitives.js";
import {fillZones} from "../core/zones.js";
import {copperLayers} from "../core/model.js";
import {footprintById} from "../core/footprints.js";
import {boardFrame, faceGeometry, fitDistance, hasOutline, holePolygon, keepHoles, wallGeometry} from "./geometry3d.js";
import {
  FINISH_COLORS, FR4_COLOR, LAYER_COPPER, MASK_COLORS, SILK_COLORS, auxPlan, facePalettes, faceSvg, layerPlan, layerSvg, rasterize, texturePlan, wallCanvas,
} from "./boardTexture.js";
import {explodedGap, layerStack, partLift} from "./layerStack.js";
import {buildPart, disposeShared, placePart} from "./parts3d.js";
import {solderGeometry} from "./solder3d.js";
import {hoverMaterial, material} from "./partsLib.js";
import {describeHit, hitTestBoard} from "./describe.js";
import {OVERLAY_PX_PER_MM, drawHoverOverlay, drawNetOverlay, hoverPrims, makeOverlayCanvas, beginOverlay} from "./overlay.js";

export const DEFAULT_OPTIONS = Object.freeze({maskColor: "green", finish: "hasl", silkColor: "white", showParts: true, exploded: false, xray: false, view: "iso", highlightNet: null, autoRotate: false});

const FOV_DEG = 30;
const FIT_MARGIN = 1.22;  // empty space around the board when the view is fitted
const EXPLODED_FIT = 1.0;  // extra distance factor at full explosion: the stack is much taller than the board
const POLE_EPS = 1e-3;  // radians: a straight top or bottom view sits this close to the pole so the camera's up direction stays defined
const VIEW_ANGLES = {top: {theta: 0, phi: POLE_EPS}, bottom: {theta: Math.PI, phi: Math.PI - POLE_EPS}, iso: {theta: -0.55, phi: 0.95}};  // theta: turn about the vertical axis, phi: angle from straight up
const CAMERA_MS = 600;  // camera move duration
const EXPLODE_TAU = 0.13;  // seconds: time constant of the explode / collapse animation
const NEAR_FRACTION = 0.02, FAR_FACTOR = 60;  // clipping planes follow the camera distance so depth precision stays good at any zoom
const MIN_NEAR = 0.05;  // mm: nearer than this the clip plane would cut into the board face, which is 1.6 mm thick
const BUMP_SCALE = 1.4;
const AUTO_ROTATE_SPEED = 1.5;
const HOVER_PICK_PX = 3;  // how many screen pixels of reach a thin track gets when the pointer picks it
const OVERLAY_LIFT = 0.006;  // mm above the face the highlight sheets float
const SHADOW_MAP = 2048;
const LABEL_FONT_PX = 44;
const XRAY_OPACITY = {silk: 1, mask: 0.22, copper: 0.7, core: 0.18};
const SOLID_OPACITY = {silk: 1, mask: 0.84, copper: 1, core: 1};
const ACCENT = "#ffd54a";
const SHEET_GLOW = 0.4;

/** Pure function. A CSS custom property from an element, or a fallback. @example cssVar(document.body, '--x', '#123') // '#123' when --x is unset */
const cssVar = (el, name, fallback) => getComputedStyle(el).getPropertyValue(name).trim() || fallback;
const lerp = (a, b, t) => a + (b - a) * t;

/** Query. Backdrop texture: the theme colour, a little lighter in the middle. */
function backdropTexture(color) {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext("2d"), base = new THREE.Color(color);
  const lighter = base.clone().lerp(new THREE.Color("#ffffff"), 0.09), darker = base.clone().lerp(new THREE.Color("#000000"), 0.18);
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, `#${lighter.getHexString()}`);
  gradient.addColorStop(1, `#${darker.getHexString()}`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 4, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Query. A text label sprite (pill with text) for the exploded view. */
function labelSprite(text, textColor, fillColor) {
  const font = `600 ${LABEL_FONT_PX}px system-ui, sans-serif`, probe = document.createElement("canvas").getContext("2d");
  probe.font = font;
  const pad = LABEL_FONT_PX * 0.5, width = Math.ceil(probe.measureText(text).width + pad * 2), height = Math.ceil(LABEL_FONT_PX * 1.6);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = fillColor;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, height / 2);
  ctx.fill();
  ctx.font = font;
  ctx.fillStyle = textColor;
  ctx.textBaseline = "middle";
  ctx.fillText(text, pad, height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map: texture, transparent: true, depthTest: false, depthWrite: false}));
  sprite.userData.aspect = width / height;
  sprite.renderOrder = 10;
  return sprite;
}

export class BoardViewer {
  /**
   * Command. Make the viewer inside `parent`. Throws a plain-language Error when WebGL is not available.
   * @param {HTMLElement} parent the canvas fills it (set its size with CSS)
   * @param {{onHover?: (info: object|null, at: {x: number, y: number}|null) => void, describePart?: (fpi: object) => (string|object|null), background?: string}} [callbacks]
   *   onHover gets the plain-words description of what is under the pointer (null when nothing) and the pointer position in client pixels.
   *   background: scene colour (CSS); default: the parent's --canvas custom property
   */
  constructor(parent, {onHover, describePart, background} = {}) {
    this.parent = parent;
    this.onHover = onHover;
    this.describePart = describePart;
    this.opts = {...DEFAULT_OPTIONS};
    this.data = null;
    this.stats = {rebuildMs: 0, frameMs: 0, frames: 0, texture: null, parts: 0};
    this._disposed = false;
    this._raf = 0;
    this._pending = 0;
    this._texGen = 0;
    this._layerGen = 0;
    this._last = performance.now();
    this._explode = 0;
    this._cameraMove = null;
    this._hover = {key: null, part: null, layer: null, side: null};
    this._pointer = null;
    this.faceTex = {top: {}, bottom: {}};
    this.partsMap = new Map();
    this.body = null;
    this.layerSet = null;
    this.overlays = {};
    this._createRenderer();
    this._createScene(background ?? cssVar(parent, "--canvas", "#14171c"));
    this._bindEvents();
    this.resize();
  }

  /* ---------- set-up ---------- */

  /** Command. WebGL renderer, or a plain-language error. */
  _createRenderer() {
    try {
      this.renderer = new THREE.WebGLRenderer({antialias: true, powerPreference: "high-performance"});
    } catch (error) {
      throw new Error(`The 3D preview needs WebGL, and this browser could not start it (${error.message}). Turn on hardware acceleration in the browser settings, or try another browser.`, {cause: error});
    }
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.95;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;  // (PCFSoftShadowMap was removed from three; PCF with a blur radius is the soft option)
    this.canvas = r.domElement;
    this.canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline:none";
    this.parent.appendChild(this.canvas);
  }

  /** Command. Scene, lights, camera, controls, backdrop and shadow catcher. */
  _createScene(background) {
    this.scene = new THREE.Scene();
    this.backdrop = backdropTexture(background);
    this.scene.background = this.backdrop;
    const pmrem = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose?.();
    pmrem.dispose();
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = 0.5;
    this.camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 0.1, 1000);
    this.camera.position.set(0, 60, 60);
    this.controls = new OrbitControls(this.camera, this.canvas);
    Object.assign(this.controls, {enableDamping: true, dampingFactor: 0.09, zoomToCursor: true, screenSpacePanning: true, minDistance: MIN_NEAR * 4, rotateSpeed: 0.8, autoRotateSpeed: AUTO_ROTATE_SPEED});  // minDistance: the clip plane would cut the board nearer than this
    this.controls.addEventListener("change", () => this.invalidate());
    this.controls.addEventListener("start", () => { this._cameraMove = null; });
    this.key = new THREE.DirectionalLight(0xfff3e0, 2.6);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.02;
    this.key.shadow.radius = 4;
    this.fill = new THREE.DirectionalLight(0xdfe9ff, 0.9);
    this.under = new THREE.DirectionalLight(0xffffff, 1.1);
    this.scene.add(this.key, this.key.target, this.fill, this.under);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({opacity: 0.32}));
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.parts = new THREE.Group();
    this.world.add(this.parts);
    this.raycaster = new THREE.Raycaster();
    const el = this.parent;
    this.theme = {text: cssVar(el, "--text", "#eeeeee"), panel: cssVar(el, "--panel", "#222222")};
  }

  /** Command. Pointer events: hover picking. */
  _bindEvents() {
    this._onMove = e => { this._pointer = {x: e.clientX, y: e.clientY}; if (e.buttons) this._clearHover(); else this._scheduleHover(); };
    this._onLeave = () => { this._pointer = null; this._clearHover(); };
    this.canvas.addEventListener("pointermove", this._onMove);
    this.canvas.addEventListener("pointerleave", this._onLeave);
    this.canvas.addEventListener("pointerdown", this._onLeave);
  }

  /* ---------- public API ---------- */

  /**
   * Command. Show a board. Rebuilds what changed (body shape, textures, parts) and reuses the rest; frees what it drops.
   * Resolves when the textures are drawn (the board is already visible with flat colours before that).
   * @param {object} board project.board
   * @param {Record<string, object>} [custom] project.library.footprints
   * @param {{fills?: object[], pads?: object[]}} [cache] copper pours and placed pads when the caller already has them; pours default to fillZones(board, pads)
   * @returns {Promise<void>}
   */
  async setBoard(board, custom = {}, {fills, pads} = {}) {
    if (this._disposed) throw new Error("The 3D viewer was closed.");
    if (!hasOutline(board)) throw new Error("The board has no outline yet, so there is nothing to show in 3D. Draw the board outline first.");
    const started = performance.now();
    const placed = pads ?? placedPads(board, custom);
    const pours = fills ?? (board.zones?.length ? fillZones(board, placed) : []);
    const prims = layerPrimitives(board, custom, {pads: placed, fills: pours});
    const previous = this.data;
    this.data = {board, custom, fills: pours, pads: placed, prims, frame: boardFrame(board.outline), thickness: board.thickness ?? 1.6, layers: copperLayers(board).length};
    this._buildBody(previous);
    this._syncParts();
    this._syncSolder();
    this._buildOverlays();
    this._drawNetOverlays();
    this._layerGen++;
    if (this.layerSet) this._disposeLayers();
    this.stats.rebuildMs = Math.round(performance.now() - started);
    if (!previous || previous.frame.w !== this.data.frame.w || previous.frame.h !== this.data.frame.h) this._applyView(this.opts.view, true);
    this._applyLayout();
    this.invalidate();
    const jobs = [this._refreshFaceTextures()];
    if (this._layered()) jobs.push(this._buildLayers());
    await Promise.all(jobs);
    this.stats.rebuildMs = Math.round(performance.now() - started);
  }

  /**
   * Command. Change options (any subset): maskColor, finish, silkColor, showParts, exploded, xray, view, highlightNet, autoRotate.
   * @param {Partial<typeof DEFAULT_OPTIONS>} options
   * @returns {Promise<void>} resolves when new textures are drawn
   */
  async setOptions(options) {
    const before = this.opts;
    this.opts = {...before, ...Object.fromEntries(Object.entries(options ?? {}).filter(([k]) => k in DEFAULT_OPTIONS))};
    const o = this.opts, changed = key => o[key] !== before[key];
    this.controls.autoRotate = o.autoRotate;
    this.parts.visible = o.showParts;
    const jobs = [];
    if (this.data) {
      if (["maskColor", "finish", "silkColor"].some(changed)) { this._recolor(); jobs.push(this._refreshFaceTextures()); if (this.layerSet) { this._disposeLayers(); this._layerGen++; } }
      if (changed("highlightNet")) this._drawNetOverlays();
      if (this._layered() && !this.layerSet) jobs.push(this._buildLayers());
    }
    if (changed("view") && o.view !== "free") this._applyView(o.view, false);
    else if (changed("exploded") && this.data) this._animateTo({dist: this._fitDistance()});  // keep the angle the person chose, only back off so the taller stack fits
    this._applyLayout();
    this.invalidate();
    await Promise.all(jobs);
  }

  /**
   * Command. Fly the camera to look at a board point, keeping the viewing angle (zoom to a part).
   * @param {number} x board mm
   * @param {number} y board mm
   * @param {number} distance camera distance in mm
   * @param {{theta?: number, phi?: number, instant?: boolean}} [angles] new angle (radians: turn about the vertical axis, angle from straight up)
   */
  focusPoint(x, y, distance, {theta, phi, instant = false} = {}) {
    const {frame} = this.data;
    this._animateTo({theta, phi, dist: distance, target: [x - frame.cx, 0, y - frame.cy]}, instant);
  }

  /** Command. Animate (or, with instant, jump) the camera back to the current view preset, fitted (the iso view when the view was free). */
  resetView(instant = false) { this._applyView(this.opts.view === "free" ? "iso" : this.opts.view, instant); }

  /**
   * Query. The current picture as a PNG data URL.
   * @returns {string}
   */
  screenshot() {
    this._render();
    return this.canvas.toDataURL("image/png");
  }

  /** Command. Match the canvas to its parent's size. */
  resize() {
    const w = Math.max(1, this.parent.clientWidth), h = Math.max(1, this.parent.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }

  /** Command. Draw soon (one frame, or more while something animates). */
  invalidate() {
    if (!this._raf && !this._disposed) this._raf = requestAnimationFrame(now => this._tick(now));
  }

  /**
   * Query. Where a board point (mm) appears on the screen, in client pixels. Used to point at parts in tests and tours.
   * @param {number} x board mm
   * @param {number} y board mm
   * @param {'top'|'bottom'} [side] which face the point lies on
   * @param {number} [height] world height in mm instead of the face (0 is the middle of the board: a point on the cut edge)
   * @returns {{x: number, y: number}}
   */
  projectBoardPoint(x, y, side = "top", height = null) {
    const {frame, thickness} = this.data, v = new THREE.Vector3(x - frame.cx, height ?? (side === "top" ? 1 : -1) * thickness / 2, y - frame.cy);
    this.camera.updateMatrixWorld(true);
    v.project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return {x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height};
  }

  /**
   * Command. Run the hover logic at a client position now (as if the pointer were there). Returns what it found.
   * @returns {object|null} the description or null
   */
  hoverAt(clientX, clientY) {
    this._pointer = {x: clientX, y: clientY};
    return this._doHover();
  }

  /** Query. Resolves when textures are drawn and every animation has stopped. For tests. @returns {Promise<void>} */
  whenIdle() {
    return new Promise(resolve => { const check = () => (this._pending === 0 && !this._raf && !this._cameraMove ? resolve() : setTimeout(check, 25)); check(); });
  }

  /** Command. Free every GPU resource, stop drawing and remove the canvas. The viewer cannot be used afterwards. */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    cancelAnimationFrame(this._raf);
    cancelAnimationFrame(this._hoverRaf);
    this._raf = 0;
    this.canvas.removeEventListener("pointermove", this._onMove);
    this.canvas.removeEventListener("pointerleave", this._onLeave);
    this.canvas.removeEventListener("pointerdown", this._onLeave);
    this.controls.dispose();
    this._clearHover();
    this._disposeBody();
    this._disposeLayers();
    this._disposeOverlays();
    for (const entry of this.partsMap.values()) this._disposePart(entry.root);
    this.partsMap.clear();
    this.solder?.geometry.dispose();
    for (const side of ["top", "bottom"]) for (const slot of Object.values(this.faceTex[side])) slot.texture.dispose();
    this.backdrop.dispose();
    this.environment.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    disposeShared();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }

  /* ---------- frame loop ---------- */

  /** Command. One frame: advance animations and damping, render, and ask for another frame only while something still moves. */
  _tick(now) {
    this._raf = 0;
    if (this._disposed) return;
    const dt = Math.min(0.1, Math.max(0.001, (now - this._last) / 1000));
    this._last = now;
    let busy = this._stepExplode(dt);
    busy = this._stepCamera(now) || busy;
    busy = this.controls.update(dt) || busy;
    busy = this.controls.autoRotate || busy;
    this._render();
    if (busy) this.invalidate();
  }

  /** Command. Draw the scene now. */
  _render() {
    const t0 = performance.now(), dist = this.camera.position.distanceTo(this.controls.target), size = this.data ? Math.max(this.data.frame.w, this.data.frame.h) : 50;
    this.camera.near = Math.max(MIN_NEAR, dist * NEAR_FRACTION);
    this.camera.far = dist * FAR_FACTOR + size * 20;
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    this.stats.frameMs = Math.round((performance.now() - t0) * 100) / 100;
    this.stats.frames++;
  }

  /* ---------- board body ---------- */

  /** Query. Whether sheets (exploded or X-ray) are showing instead of the whole board. */
  _layered() { return this._explode > 0.001 || this.opts.exploded || this.opts.xray; }

  /** Command. Build the body (faces, walls, hole barrels) when the outline, holes, thickness or layer count changed; always refresh colours. */
  _buildBody(previous) {
    const {board, frame, pads, thickness, layers} = this.data;
    const holes = keepHoles(drillList(board, pads), board.outline), key = JSON.stringify([board.outline, holes, thickness, layers]);
    this.data.holes = holes;
    if (this.body?.key === key && previous) { this._recolor(); return; }
    this._disposeBody();
    const holePolys = holes.map(holePolygon), top = thickness / 2, bottom = -thickness / 2;
    const geometry = {
      topFace: faceGeometry(board.outline, holePolys, frame, top, true),
      bottomFace: faceGeometry(board.outline, holePolys, frame, bottom, false),
      plane: faceGeometry(board.outline, holePolys, frame, 0, true),
      walls: wallGeometry(board.outline, frame, bottom, top, true),
    };
    const barrels = holes.map(h => ({plated: !(h.plated === false), g: wallGeometry(holePolygon(h), frame, bottom, top, false)}));
    const pick = (plated) => { const list = barrels.filter(b => b.plated === plated).map(b => b.g); const merged = list.length ? mergeGeometries(list, false) : null; list.forEach(g => g.dispose()); return merged; };
    geometry.platedBarrels = pick(true);
    geometry.npthBarrels = pick(false);
    const wallTexture = new THREE.CanvasTexture(wallCanvas(thickness, layers, this.opts.maskColor));
    wallTexture.colorSpace = THREE.SRGBColorSpace;
    wallTexture.wrapS = wallTexture.wrapT = THREE.RepeatWrapping;
    wallTexture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const faceMaterial = () => new THREE.MeshPhysicalMaterial({color: MASK_COLORS[this.opts.maskColor].base, roughness: 0.45, metalness: 0, clearcoat: 0.22, clearcoatRoughness: 0.42, bumpScale: BUMP_SCALE});
    const materials = {
      top: faceMaterial(), bottom: faceMaterial(),
      wall: new THREE.MeshStandardMaterial({map: wallTexture, roughness: 0.62}),
      core: new THREE.MeshStandardMaterial({color: FR4_COLOR, roughness: 0.75, transparent: true, opacity: 1}),
      plated: new THREE.MeshStandardMaterial({color: FINISH_COLORS[this.opts.finish].color, metalness: 1, roughness: 0.32, side: THREE.DoubleSide}),
      npth: new THREE.MeshStandardMaterial({color: FR4_COLOR, roughness: 0.7, side: THREE.DoubleSide}),
      overlay: {top: new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, toneMapped: false}), bottom: new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, toneMapped: false})},
      hoverOverlay: {top: new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, toneMapped: false}), bottom: new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, toneMapped: false})},
    };
    const mesh = (geo, mat, pickData, cast = false) => { const m = new THREE.Mesh(geo, mat); m.userData.pick = pickData; m.receiveShadow = true; m.castShadow = cast; return m; };
    const meshes = {
      topFace: mesh(geometry.topFace, materials.top, {type: "face", side: "top"}, true),
      bottomFace: mesh(geometry.bottomFace, materials.bottom, {type: "face", side: "bottom"}, true),
      coreTop: mesh(geometry.topFace, materials.core, {type: "core"}),
      coreBottom: mesh(geometry.bottomFace, materials.core, {type: "core"}),
      walls: mesh(geometry.walls, materials.wall, {type: "wall"}, true),
    };
    if (geometry.platedBarrels) meshes.plated = mesh(geometry.platedBarrels, materials.plated, {type: "hole", plated: true});
    if (geometry.npthBarrels) meshes.npth = mesh(geometry.npthBarrels, materials.npth, {type: "hole", plated: false});
    const group = new THREE.Group();
    for (const m of Object.values(meshes)) group.add(m);
    meshes.coreTop.visible = meshes.coreBottom.visible = false;
    for (const side of ["top", "bottom"]) {
      const o = new THREE.Mesh(side === "top" ? geometry.topFace : geometry.bottomFace, materials.overlay[side]), h = new THREE.Mesh(o.geometry, materials.hoverOverlay[side]);
      o.position.y = h.position.y = side === "top" ? OVERLAY_LIFT : -OVERLAY_LIFT;
      o.renderOrder = 1;
      h.renderOrder = 2;
      o.visible = h.visible = false;
      meshes[`net_${side}`] = o;
      meshes[`hover_${side}`] = h;
      group.add(o, h);
    }
    this.world.add(group);
    this.body = {key, group, geometry, materials, meshes, wallTexture, wallKey: `${thickness}|${layers}|${this.opts.maskColor}`, planeGeometry: geometry.plane};
    this._reattachFaceTextures();
    this._recolor();
  }

  /** Command. Mask colour and finish: repaint the wall stripes and tint the barrels; flat fallback colour of the faces. */
  _recolor() {
    if (!this.body) return;
    const {materials, wallTexture} = this.body, {thickness, layers} = this.data;
    materials.plated.color.set(FINISH_COLORS[this.opts.finish].color);
    for (const side of ["top", "bottom"]) if (!this.faceTex[side].color) materials[side].color.set(MASK_COLORS[this.opts.maskColor].base);
    const wallKey = `${thickness}|${layers}|${this.opts.maskColor}`;
    if (wallKey !== this.body.wallKey) {
      wallTexture.image = wallCanvas(thickness, layers, this.opts.maskColor);
      wallTexture.needsUpdate = true;
      this.body.wallKey = wallKey;
    }
  }

  /** Command. Free the body's geometry, materials and textures. */
  _disposeBody() {
    if (!this.body) return;
    const {group, geometry, materials, wallTexture} = this.body;
    this.world.remove(group);
    for (const g of Object.values(geometry)) g?.dispose();
    for (const m of [materials.top, materials.bottom, materials.wall, materials.core, materials.plated, materials.npth, ...Object.values(materials.overlay), ...Object.values(materials.hoverOverlay)]) { m.map?.dispose(); m.dispose(); }
    wallTexture.dispose();
    this.body = null;
  }

  /* ---------- face textures ---------- */

  /** Command. Draw whichever of the six face images changed (colour, rm and bump for top and bottom); the images whose drawing text is unchanged are kept. */
  async _refreshFaceTextures() {
    if (!this.data || !this.body) return;
    const gen = ++this._texGen, {frame, prims} = this.data;
    this._pending++;
    try {
      const plan = texturePlan(frame.w, frame.h, this.renderer.capabilities.maxTextureSize), aux = auxPlan(plan), palettes = facePalettes(this.opts.maskColor, this.opts.finish, this.opts.silkColor);
      this.stats.texture = plan;
      const jobs = [];
      for (const side of ["top", "bottom"]) for (const slot of ["color", "rm", "bump"]) {
        const size = slot === "color" ? plan : aux, svg = faceSvg(prims, frame, side, palettes[slot], size);
        if (this.faceTex[side][slot]?.svg === svg) continue;
        jobs.push(rasterize(svg, size, `${side} ${slot}`, slot === "bump" ? 1 : 0).then(canvas => ({side, slot, svg, canvas})));
      }
      const done = await Promise.all(jobs);
      if (gen !== this._texGen || this._disposed) return;
      for (const {side, slot, svg, canvas} of done) this._setFaceTexture(side, slot, svg, canvas);
      this.invalidate();
    } finally { this._pending--; }
  }

  /** Command. Install one image as a texture on a face material, freeing the one it replaces. */
  _setFaceTexture(side, slot, svg, canvas) {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = slot === "color" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.faceTex[side][slot]?.texture.dispose();
    this.faceTex[side][slot] = {svg, texture};
    this._reattachFaceTextures(side);
  }

  /** Command. Point the face materials at the current textures (also after the body was rebuilt). */
  _reattachFaceTextures(only) {
    if (!this.body) return;
    for (const side of only ? [only] : ["top", "bottom"]) {
      const m = this.body.materials[side], t = this.faceTex[side];
      if (t.color) { m.map = t.color.texture; m.color.set("#ffffff"); }
      if (t.rm) { m.roughnessMap = m.metalnessMap = m.clearcoatMap = t.rm.texture; m.roughness = 1; m.metalness = 1; m.clearcoat = 1; }
      if (t.bump) m.bumpMap = t.bump.texture;
      m.needsUpdate = true;
    }
  }

  /* ---------- parts ---------- */

  /** Command. Build the 3D parts for the board's footprints; parts whose model did not change are only moved. */
  _syncParts() {
    const {board, custom, frame, thickness} = this.data, wanted = new Set();
    board.footprints.forEach((fpi, index) => {
      const uid = fpi.uid ?? `f${index}`, fp = footprintById(fpi.fp, custom), key = JSON.stringify([fpi.fp, fpi.value, thickness, custom[fpi.fp] ?? 0]);
      wanted.add(uid);
      let entry = this.partsMap.get(uid);
      if (!entry || entry.key !== key) {
        if (entry) this._disposePart(entry.root);
        const root = buildPart(fp, {...fpi, uid}, {thickness});
        root.traverse(o => { if (o.isMesh) o.userData.partUid = uid; });
        this.parts.add(root);
        entry = {key, root};
        this.partsMap.set(uid, entry);
      }
      Object.assign(entry, {fpi, fp, uid});
      entry.root.userData.ref = fpi.ref;
      placePart(entry.root, fpi, frame, thickness);
      entry.root.userData.baseY = entry.root.position.y;
      entry.root.userData.side = fpi.side === "bottom" ? -1 : 1;
    });
    for (const [uid, entry] of this.partsMap) if (!wanted.has(uid)) { this._disposePart(entry.root); this.partsMap.delete(uid); }
    this.stats.parts = this.partsMap.size;
  }

  /** Command. Rebuild the one mesh holding every through-hole solder joint (skipped for mounting holes, which carry no leg). */
  _syncSolder() {
    if (this.solder) { this.parts.remove(this.solder); this.solder.geometry.dispose(); this.solder = null; }
    const {board, custom, pads, frame, thickness} = this.data, sides = new Map();
    for (const fpi of board.footprints) if (footprintById(fpi.fp, custom).family !== "hole") sides.set(fpi.uid, fpi.side === "bottom" ? "bottom" : "top");
    const geometry = solderGeometry(pads, uid => sides.get(uid), frame, thickness);
    if (!geometry) return;
    this.solder = new THREE.Mesh(geometry, material("tin"));
    this.solder.castShadow = true;
    this.parts.add(this.solder);
  }

  /** Command. Remove a part and free its geometry (materials are shared; label sheets own theirs). */
  _disposePart(root) {
    this.parts.remove(root);
    root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.userData.ownMaterial) o.material.dispose(); } });
  }

  /* ---------- exploded and X-ray sheets ---------- */

  /** Command. Draw every layer as its own sheet (silkscreen, mask, copper, ...) and add labels. Lazy: only when exploded or X-ray is first used. */
  async _buildLayers() {
    if (!this.data || this._disposed) return;
    const gen = ++this._layerGen;
    this._pending++;
    try {
      const {frame, prims, board, thickness, layers} = this.data, plan = layerPlan(frame), gap = explodedGap(frame.w, frame.h);
      const mask = MASK_COLORS[this.opts.maskColor].base, colors = {mask, silk: SILK_COLORS[this.opts.silkColor], finish: FINISH_COLORS[this.opts.finish].color};
      const stack = layerStack(layers, thickness, gap);
      const canvases = await Promise.all(stack.map(s => rasterize(layerSvg(prims, frame, s.kind, s.layer, {...colors, copper: LAYER_COPPER[s.layer]}, plan), plan, s.label)));
      if (gen !== this._layerGen || this._disposed || !this.body) return;
      this._disposeLayers();
      const group = new THREE.Group(), items = [], outlinePoints = board.outline.map(([x, y]) => new THREE.Vector3(x - frame.cx, 0, y - frame.cy));
      stack.forEach((s, i) => {
        const texture = new THREE.CanvasTexture(canvases[i]);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
        const common = {map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: SHEET_GLOW};  // the glow keeps shaded sheets readable
        const mat = s.kind === "copper" ? new THREE.MeshStandardMaterial({...common, metalness: 0.7, roughness: 0.4}) : s.kind === "mask" ? new THREE.MeshPhysicalMaterial({...common, roughness: 0.4, clearcoat: 0.4}) : new THREE.MeshStandardMaterial({...common, roughness: 0.8});
        const mesh = new THREE.Mesh(this.body.planeGeometry, mat);
        mesh.userData.pick = {type: "layer", layer: s.key};
        const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(outlinePoints), new THREE.LineBasicMaterial({color: ACCENT, toneMapped: false}));
        outline.visible = false;
        mesh.add(outline);
        const label = labelSprite(s.label, this.theme.text, this.theme.panel);
        group.add(mesh, label);
        items.push({...s, mesh, label, outline, texture});
      });
      const core = labelSprite("FR-4 core", this.theme.text, this.theme.panel);
      group.add(core);
      this.world.add(group);
      this.layerSet = {group, items, core, gap, stack};
      this._applyLayout();
      this.invalidate();
    } finally { this._pending--; }
  }

  /** Command. Free the layer sheets. */
  _disposeLayers() {
    if (!this.layerSet) return;
    const {group, items, core} = this.layerSet;
    this.world.remove(group);
    for (const it of items) { it.mesh.material.dispose(); it.texture.dispose(); it.outline.geometry.dispose(); it.outline.material.dispose(); it.label.material.map.dispose(); it.label.material.dispose(); }
    core.material.map.dispose();
    core.material.dispose();
    this.layerSet = null;
  }

  /** Command. Place everything for the current explode amount and X-ray state: sheet heights, parts, labels, which faces show, opacities, ground, lights. */
  _applyLayout() {
    if (!this.data || !this.body) return;
    const {frame, layers, thickness} = this.data, e = this._explode, layered = this._layered(), xray = this.opts.xray, opacity = xray ? XRAY_OPACITY : SOLID_OPACITY;
    const gap = explodedGap(frame.w, frame.h), lift = partLift(layers, gap);
    const {meshes, materials} = this.body;
    meshes.topFace.visible = meshes.bottomFace.visible = !layered;
    meshes.coreTop.visible = meshes.coreBottom.visible = layered;
    materials.core.opacity = opacity.core;
    materials.core.depthWrite = !xray;  // a see-through sheet must not hide the sheets behind it
    materials.wall.transparent = xray;
    materials.wall.depthWrite = !xray;
    materials.wall.opacity = xray ? 0.55 : 1;
    if (this.solder) this.solder.visible = !layered;  // joints sit on the faces, which are replaced by sheets
    for (const entry of this.partsMap.values()) entry.root.position.y = entry.root.userData.baseY + entry.root.userData.side * e * lift;
    const reach = frame.w / 2 + Math.max(frame.w, frame.h) * 0.06, labelHeight = Math.max(1.4, Math.max(frame.w, frame.h) * 0.032);
    if (this.layerSet) {
      for (const it of this.layerSet.items) {
        it.mesh.visible = layered;
        it.mesh.position.y = lerp(it.natural, it.exploded, e);
        it.mesh.material.opacity = opacity[it.kind];
        it.label.visible = e > 0.5;
        it.label.position.set(reach, it.mesh.position.y, 0);
        it.label.scale.set(labelHeight * it.label.userData.aspect, labelHeight, 1);
        it.label.center.set(0, 0.5);
      }
      const core = this.layerSet.core;
      core.visible = e > 0.5;
      core.position.set(reach, 0, 0);
      core.scale.set(labelHeight * core.userData.aspect, labelHeight, 1);
      core.center.set(0, 0.5);
    }
    for (const side of ["top", "bottom"]) { meshes[`net_${side}`].visible = !layered && !!this.opts.highlightNet; }
    const box = new THREE.Box3().setFromObject(this.body.group);
    box.union(new THREE.Box3().setFromObject(this.parts));
    const size = Math.max(frame.w, frame.h), lowest = Math.min(box.min.y, -thickness / 2 - e * lift);
    this.ground.scale.set(size * 8, 1, size * 8);
    this.ground.position.y = lowest - 0.05;
    const span = size * 0.9 + e * lift;
    Object.assign(this.key.shadow.camera, {left: -span, right: span, top: span, bottom: -span, near: 0.1, far: size * 8 + lift * 2});
    this.key.shadow.camera.updateProjectionMatrix();
    const dir = new THREE.Vector3(-0.3, 1, 0.4).normalize().multiplyScalar(size * 2.2);
    this.key.position.copy(dir);
    this.key.target.position.set(0, 0, 0);
    this.fill.position.set(0.9, 0.5, -0.8).multiplyScalar(size * 2);
    this.under.position.set(-0.3, -1, 0.4).multiplyScalar(size * 2);
  }

  /** Command. Move the explode amount toward its target; returns true while it is still moving. */
  _stepExplode(dt) {
    const target = this.opts.exploded ? 1 : 0;
    if (this._explode === target) return false;
    const next = lerp(this._explode, target, 1 - Math.exp(-dt / EXPLODE_TAU));
    this._explode = Math.abs(next - target) < 0.002 ? target : next;
    this._applyLayout();
    return this._explode !== target;
  }

  /* ---------- camera ---------- */

  /** Query. Camera distance that fits the whole board (more when exploded). */
  _fitDistance() {
    const {frame} = this.data, stretch = 1 + EXPLODED_FIT * (this.opts.exploded ? 1 : 0);
    return fitDistance(frame.w, frame.h, FOV_DEG, this.camera.aspect) * FIT_MARGIN * stretch;
  }

  /** Command. Go to a view preset (top, bottom, iso), fitted to the board. */
  _applyView(view, instant) {
    if (!this.data || view === "free") return;
    const angles = VIEW_ANGLES[view] ?? VIEW_ANGLES.iso;
    this._animateTo({...angles, dist: this._fitDistance(), target: [0, 0, 0]}, instant);
  }

  /** Command. Move the camera to a pose {theta, phi, dist, target} (any part may be missing: it stays as it is). Instant, or eased over CAMERA_MS. */
  _animateTo(pose, instant = false) {
    const offset = this.camera.position.clone().sub(this.controls.target), dist0 = offset.length() || 1;
    const from = {theta: Math.atan2(offset.x, offset.z), phi: Math.acos(THREE.MathUtils.clamp(offset.y / dist0, -1, 1)), dist: dist0, target: this.controls.target.clone()};
    const to = {theta: pose.theta ?? from.theta, phi: pose.phi ?? from.phi, dist: pose.dist ?? from.dist, target: new THREE.Vector3(...(pose.target ?? from.target.toArray()))};
    let dTheta = to.theta - from.theta;
    dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));  // shortest way round
    this._cameraMove = {from, to, dTheta, start: performance.now(), ms: instant ? 0 : CAMERA_MS};
    if (instant) { this._stepCamera(performance.now() + 1); this.controls.update(); }
    this.invalidate();
  }

  /** Command. Advance the camera animation; returns true while it runs. */
  _stepCamera(now) {
    const m = this._cameraMove;
    if (!m) return false;
    const raw = m.ms === 0 ? 1 : Math.min(1, (now - m.start) / m.ms), k = raw < 0.5 ? 4 * raw ** 3 : 1 - (-2 * raw + 2) ** 3 / 2;
    const theta = m.from.theta + m.dTheta * k, phi = lerp(m.from.phi, m.to.phi, k), dist = Math.exp(lerp(Math.log(m.from.dist), Math.log(m.to.dist), k));
    const target = m.from.target.clone().lerp(m.to.target, k);
    this.controls.target.copy(target);
    this.camera.position.set(target.x + dist * Math.sin(phi) * Math.sin(theta), target.y + dist * Math.cos(phi), target.z + dist * Math.sin(phi) * Math.cos(theta));
    this.camera.lookAt(target);
    if (raw >= 1) this._cameraMove = null;
    return raw < 1;
  }

  /* ---------- overlays (net highlight, hover) ---------- */

  /** Command. Make the overlay canvases and textures for the current board. */
  _buildOverlays() {
    this._disposeOverlays();
    const {frame} = this.data, px = Math.min(OVERLAY_PX_PER_MM, this.renderer.capabilities.maxTextureSize / Math.max(frame.w, frame.h));
    for (const kind of ["net", "hover"]) for (const side of ["top", "bottom"]) {
      const target = makeOverlayCanvas(frame, px), texture = new THREE.CanvasTexture(target.canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      this.overlays[`${kind}_${side}`] = {target, texture};
    }
  }

  /** Command. Free the overlay textures. */
  _disposeOverlays() {
    for (const o of Object.values(this.overlays)) o.texture.dispose();
    this.overlays = {};
  }

  /** Command. Attach overlay textures to the overlay materials once the body exists, and draw the net highlight. */
  _attachOverlays() {
    if (!this.body) return;
    for (const side of ["top", "bottom"]) {
      this.body.materials.overlay[side].map = this.overlays[`net_${side}`].texture;
      this.body.materials.hoverOverlay[side].map = this.overlays[`hover_${side}`].texture;
      this.body.materials.overlay[side].needsUpdate = true;
      this.body.materials.hoverOverlay[side].needsUpdate = true;
    }
  }

  /** Command. Draw (or clear) the net highlight on both faces. */
  _drawNetOverlays() {
    if (!this.data || !this.body) return;
    this._attachOverlays();
    const {frame, prims} = this.data, net = this.opts.highlightNet;
    for (const side of ["top", "bottom"]) {
      const o = this.overlays[`net_${side}`];
      if (net) drawNetOverlay(o.target, frame, prims.get(side === "top" ? "F.Cu" : "B.Cu") ?? [], net); else beginOverlay(o.target, frame);
      o.texture.needsUpdate = true;
      this.body.meshes[`net_${side}`].visible = !!net && !this._layered();
    }
    this.invalidate();
  }

  /* ---------- hover ---------- */

  /** Command. Run the hover test on the next animation frame (several pointer moves in one frame cost one test). */
  _scheduleHover() {
    if (this._hoverRaf) return;
    this._hoverRaf = requestAnimationFrame(() => { this._hoverRaf = 0; this._doHover(); });
  }

  /** Query. The objects the pointer can pick, in no particular order. */
  _pickables() {
    const list = [];
    if (this.opts.showParts) for (const {root} of this.partsMap.values()) root.traverse(o => { if (o.isMesh && !o.userData.ownMaterial) list.push(o); });
    if (!this.body) return list;
    const {meshes} = this.body, exploded = this._explode > 0.5 || this.opts.exploded;
    for (const key of ["walls", "plated", "npth"]) if (meshes[key]) list.push(meshes[key]);
    if (exploded && this.layerSet) { list.push(...this.layerSet.items.map(i => i.mesh), meshes.coreTop, meshes.coreBottom); } else list.push(meshes.topFace, meshes.bottomFace);
    return list;
  }

  /** Command. Find what is under the pointer, show its highlight, tell the caller. @returns {object|null} the description */
  _doHover() {
    if (!this.data || !this._pointer || this._disposed) return null;
    const rect = this.canvas.getBoundingClientRect();
    this.scene.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    const ndc = new THREE.Vector2(((this._pointer.x - rect.left) / rect.width) * 2 - 1, -(((this._pointer.y - rect.top) / rect.height) * 2 - 1));
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObjects(this._pickables(), false)[0];
    const resolved = hit ? this._resolve(hit, rect) : null;
    this._showHover(resolved);
    this.onHover?.(resolved?.info ?? null, resolved ? {x: this._pointer.x, y: this._pointer.y} : null);
    return resolved?.info ?? null;
  }

  /** Query. Turn a ray hit into {info, part?, layer?, side?, boardHit?, key}. */
  _resolve(hit, rect) {
    const {board, custom, pads, fills, prims, frame, thickness} = this.data, o = hit.object, context = {pads, describePart: this.describePart, options: {...this.opts, thickness}, board};
    if (o.userData.partUid !== undefined) {
      const entry = this.partsMap.get(o.userData.partUid);
      return {info: describeHit({type: "part", fpi: entry.fpi, fp: entry.fp}, context), part: entry.root, key: `part:${o.userData.partUid}`};
    }
    const pick = o.userData.pick;
    if (pick.type === "layer") return {info: describeHit({type: "layer", layer: pick.layer}, context), layer: o, key: `layer:${pick.layer}`};
    if (pick.type === "face") {
      const x = frame.x1 + hit.uv.x * frame.w, y = frame.y1 + (1 - hit.uv.y) * frame.h;
      const pxPerMm = rect.height / (2 * Math.tan((FOV_DEG * Math.PI) / 360) * hit.distance), tolerance = HOVER_PICK_PX / pxPerMm;
      const boardHit = hitTestBoard(board, pads, x, y, pick.side, {prims, fills, tolerance, custom});
      if (!boardHit) return null;
      const key = `face:${pick.side}:${boardHit.kind}:${boardHit.pad ? `${boardHit.pad.ref}.${boardHit.pad.n}.${boardHit.pad.x}.${boardHit.pad.y}` : boardHit.track?.uid ?? boardHit.via?.uid ?? boardHit.net ?? ""}`;
      return {info: describeHit({type: "surface", side: pick.side, hit: boardHit}, context), side: pick.side, boardHit, key};
    }
    return {info: describeHit(pick, context), key: `body:${pick.type}`};
  }

  /** Command. Apply the highlight for a resolved hover: tint a part, outline a layer sheet, or light a pad / trace / via on the face. */
  _showHover(resolved) {
    const key = resolved?.key ?? null;
    if (key === this._hover.key) return;
    this._clearHover(true);
    this._hover.key = key;
    if (!resolved) { this.invalidate(); return; }
    if (resolved.part) {
      resolved.part.traverse(o => { if (o.isMesh && !o.userData.ownMaterial) { o.userData.original ??= o.material; o.material = hoverMaterial(o.userData.original); } });
      this._hover.part = resolved.part;
    }
    if (resolved.layer) { resolved.layer.children[0].visible = true; this._hover.layer = resolved.layer; }
    if (resolved.boardHit) {
      const prims = hoverPrims(resolved.boardHit, this.data.fills), o = this.overlays[`hover_${resolved.side}`];
      drawHoverOverlay(o.target, this.data.frame, prims);
      o.texture.needsUpdate = true;
      this._attachOverlays();
      this.body.meshes[`hover_${resolved.side}`].visible = prims.length > 0;
      this._hover.side = resolved.side;
    }
    this.invalidate();
  }

  /** Command. Remove whatever hover highlight is showing. `keepKey`: do not forget the hover key (internal use while switching). */
  _clearHover(keepKey = false) {
    const h = this._hover;
    if (h.part) { h.part.traverse(o => { if (o.isMesh && o.userData.original) o.material = o.userData.original; }); h.part = null; }
    if (h.layer) { h.layer.children[0].visible = false; h.layer = null; }
    if (h.side && this.body) { this.body.meshes[`hover_${h.side}`].visible = false; h.side = null; }
    if (!keepKey && h.key !== null) { h.key = null; this.onHover?.(null, null); this.invalidate(); }
  }
}
