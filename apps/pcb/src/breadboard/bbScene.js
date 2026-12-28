/**
 * The three.js scene of the breadboard view: the board with its hole grid, the parts and wires from project.breadboard, a placement ghost,
 * strip highlights, selection boxes, camera and picking. It draws only when something changes (render on demand) and frees every GPU
 * resource in dispose(). Interaction (tools, drags, edits) lives in Breadboard3D.svelte; this file knows nothing about the store.
 * Board frame: millimetres, x along the columns, z down the screen, y up, board top face at y = 0. The scene shifts the board so its middle is the origin.
 */
import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {RoomEnvironment} from "three/addons/environments/RoomEnvironment.js";
import {hoverMaterial, disposeShared} from "../view3d/partsLib.js";
import {allHoles, holePosition, parseHole, boardExtent, cellPosition, PITCH, DEFAULT_COLUMNS, ROW_GZ, RAIL_GZ, TOP_ROWS, BOTTOM_ROWS} from "./bbGeometry.js";
import {catalogueEntry} from "./bbCatalogue.js";
import {buildPart, buildOffBoard, wireMesh, ghostify} from "./bbParts3d.js";

const FOV_DEG = 35;
const BOARD_THICKNESS = 8.5;  // mm: a real half-size breadboard is about 8.5 mm thick
const CHANNEL_WIDTH = 3.2;  // mm: the groove between the two halves (narrower than the 7.62 mm between rows e and f)
const CHANNEL_FLOOR = 2.2;  // mm of plastic left under the groove
const SNAP_PITCHES = 0.75;  // how close (in pitches) the pointer must be to a hole centre to count as over it
const HOLE_SIZE = 1.05;  // mm: dark square of a hole
const HOLE_RIM = 1.9;  // mm: lighter bevel around it
const HIGHLIGHT_SIZE = 1.9;
const PRINT_PX_PER_MM = 16;  // resolution of the printed letters, numbers and rail stripes
const BOARD_COLOR = "#e7e3d6";
const CHANNEL_COLOR = "#c9c4b2";
const HOLE_COLOR = "#1a1a1c";
const RIM_COLOR = "#b9b4a3";
const PRINT_COLOR = "#4a4a48";
const RAIL_RED = "#d0332a";
const RAIL_BLUE = "#2a5ccc";
const VIEW_MARGIN = 1.1;  // empty room around the board in the fitted views
const ANGLED_MARGIN = 1.3;  // more room in the angled view: the near edge of the board and the tall parts stick out of the flat outline
const ANGLED_ELEVATION_DEG = 48;  // camera elevation of the angled view, above the table
const MIN_NEAR_MM = 0.01;  // the near clip plane must stay above zero, or the projection breaks
const NEAR_PER_DISTANCE = 0.002, FAR_PER_DISTANCE = 20, FAR_ROOM_MM = 1000;  // clip planes follow the camera distance, so any zoom keeps the depth buffer precise and the board unclipped
const SELECT_COLOR = "#ffb454";
const SELECTION_RENDER_ORDER = 10;  // drawn after the opaque parts and the transparent ghosts
const TOP_VIEW_NUDGE = 0.001;  // mm: a camera exactly above its target has no screen-up; this keeps "up" toward the top rows
const ROW_LETTER_PX = 0.95;  // letter size in pitches

/** Query. The value of a CSS custom property on an element, or the fallback. */
function cssVar(el, name, fallback) { return getComputedStyle(el).getPropertyValue(name).trim() || fallback; }

/** Command. Free the geometries (and own materials) of everything under a root. */
function disposeTree(root) {
  root.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.userData?.ghostMaterial) o.userData.ghostMaterial.dispose();
    if (o.userData?.ownMaterial) o.material.dispose();
  });
}

export class BreadboardScene {
  /** @param {HTMLElement} parent element the canvas fills */
  constructor(parent) {
    this.parent = parent;
    this._disposed = false;
    this._raf = 0;
    this.stats = {frames: 0, partRebuilds: 0};
    this.columns = 0;
    this.parts = new Map();
    this.wires = new Map();
    this.selection = new Map();
    this.hover = null;
    this._createRenderer();
    this._createScene();
    this.resize();
  }

  /** Command. WebGL renderer, or a plain-language error. */
  _createRenderer() {
    try {
      this.renderer = new THREE.WebGLRenderer({antialias: true, powerPreference: "high-performance"});
    } catch (error) {
      throw new Error(`The 3D breadboard needs WebGL, and this browser could not start it (${error.message}). Turn on hardware acceleration in the browser settings, or try another browser.`, {cause: error});
    }
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.95;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = r.domElement;
    this.canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline:none";
    this.parent.appendChild(this.canvas);
  }

  /** Command. Scene, lights, camera, controls, and the groups the content goes in. */
  _createScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(cssVar(this.parent, "--canvas", "#14171c"));
    const pmrem = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose?.();
    pmrem.dispose();
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = 0.55;
    this.camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 1, 2000);
    this.controls = new OrbitControls(this.camera, this.canvas);
    Object.assign(this.controls, {enableDamping: false, zoomToCursor: true, screenSpacePanning: true});
    this.controls.addEventListener("change", () => this.invalidate());
    this.controls.addEventListener("start", () => { this.userMoved = true; });  // once the person moves the camera, a window resize no longer refits the view
    this.view = null;
    this.userMoved = false;
    this.key = new THREE.DirectionalLight(0xfff3e0, 2.4);
    this.key.position.set(-60, 160, 90);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    Object.assign(this.key.shadow.camera, {left: -90, right: 90, top: 70, bottom: -70, near: 10, far: 400});
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.05;
    this.key.shadow.radius = 3;
    this.fill = new THREE.DirectionalLight(0xdfe9ff, 0.8);
    this.fill.position.set(80, 90, -60);
    this.scene.add(this.key, this.key.target, this.fill);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({opacity: 0.3}));
    this.ground.position.y = -BOARD_THICKNESS - 0.02;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
    this.world = new THREE.Group();  // board coordinates; moved so the board centre is the origin
    this.scene.add(this.world);
    this.boardGroup = new THREE.Group();
    this.partsGroup = new THREE.Group();
    this.wiresGroup = new THREE.Group();
    this.ghostGroup = new THREE.Group();
    this.overlayGroup = new THREE.Group();
    this.world.add(this.boardGroup, this.partsGroup, this.wiresGroup, this.ghostGroup, this.overlayGroup);
    this.raycaster = new THREE.Raycaster();
    this.refreshTheme();
  }

  /** Command. Re-read the colours of the page (after a light or dark switch). */
  refreshTheme() {
    this.scene.background = new THREE.Color(cssVar(this.parent, "--canvas", "#14171c"));
    this.accent = cssVar(this.parent, "--accent", "#ffb454");
    this.invalidate();
  }

  /* ---------- board ---------- */

  /** Command. Build (or rebuild for a new length) the board body, printing, holes and highlight overlays. */
  _buildBoard(columns) {
    this._clearGroup(this.boardGroup);
    this._clearGroup(this.overlayGroup);
    this.columns = columns;
    const extent = boardExtent(columns), channelZ = (ROW_GZ.e + ROW_GZ.f) / 2 * PITCH;
    this.extent = extent;
    this.centre = [(extent.x1 + extent.x2) / 2, (extent.z1 + extent.z2) / 2];
    this.world.position.set(-this.centre[0], 0, -this.centre[1]);
    const plastic = new THREE.MeshStandardMaterial({color: BOARD_COLOR, roughness: 0.55});
    const floor = new THREE.MeshStandardMaterial({color: CHANNEL_COLOR, roughness: 0.6});
    const slab = (z1, z2, y1, y2, mat) => {
      const g = new THREE.BoxGeometry(extent.x2 - extent.x1, y2 - y1, z2 - z1).translate((extent.x1 + extent.x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true; m.receiveShadow = true;
      this.boardGroup.add(m);
    };
    slab(extent.z1, channelZ - CHANNEL_WIDTH / 2, -BOARD_THICKNESS, 0, plastic);
    slab(channelZ + CHANNEL_WIDTH / 2, extent.z2, -BOARD_THICKNESS, 0, plastic);
    slab(channelZ - CHANNEL_WIDTH / 2, channelZ + CHANNEL_WIDTH / 2, -BOARD_THICKNESS, -BOARD_THICKNESS + CHANNEL_FLOOR, floor);
    this.boardGroup.userData.materials = [plastic, floor];
    this._buildPrint(columns, extent);
    this._buildHoles(columns);
    const half = HIGHLIGHT_SIZE;
    const quad = new THREE.PlaneGeometry(half, half).rotateX(-Math.PI / 2);
    const count = allHoles(columns).length;
    this.stripMesh = new THREE.InstancedMesh(quad, new THREE.MeshBasicMaterial({color: this.accent, transparent: true, opacity: 0.9, depthWrite: false}), count);
    this.netMesh = new THREE.InstancedMesh(quad.clone(), new THREE.MeshBasicMaterial({color: "#4cc3ff", transparent: true, opacity: 0.55, depthWrite: false}), count);
    for (const m of [this.stripMesh, this.netMesh]) { m.count = 0; m.position.y = 0.1; m.frustumCulled = false; this.overlayGroup.add(m); }
    this._fitShadow(extent);
  }

  /** Command. Keep the shadow camera over the board whatever its length. */
  _fitShadow(extent) {
    const w = (extent.x2 - extent.x1) / 2 + 60, d = (extent.z2 - extent.z1) / 2 + 60;
    Object.assign(this.key.shadow.camera, {left: -w, right: w, top: d, bottom: -d});
    this.key.shadow.camera.updateProjectionMatrix();
  }

  /** Command. The printed letters, numbers, + and - signs and red and blue rail stripes, drawn once on a canvas laid over the board. */
  _buildPrint(columns, extent) {
    const px = PRINT_PX_PER_MM, w = (extent.x2 - extent.x1) * px, h = (extent.z2 - extent.z1) * px;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w); canvas.height = Math.ceil(h);
    const ctx = canvas.getContext("2d");
    const X = x => (x - extent.x1) * px, Z = z => (z - extent.z1) * px;
    ctx.fillStyle = PRINT_COLOR; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `600 ${ROW_LETTER_PX * PITCH * px}px ui-monospace, Menlo, Consolas, monospace`;
    const rowsAt = (rows, fn) => rows.forEach(row => fn(row, ROW_GZ[row] * PITCH));
    const xEnds = [-1.2 * PITCH, (columns - 1 + 1.2) * PITCH];
    rowsAt([...TOP_ROWS, ...BOTTOM_ROWS], (row, z) => xEnds.forEach(x => ctx.fillText(row, X(x), Z(z))));
    ctx.font = `600 ${0.7 * PITCH * px}px ui-monospace, Menlo, Consolas, monospace`;
    for (let c = 1; c <= columns; c++) if (c === 1 || c % 5 === 0) { const x = X((c - 1) * PITCH); ctx.fillText(String(c), x, Z(ROW_GZ.a * PITCH - 1.05 * PITCH)); ctx.fillText(String(c), x, Z(ROW_GZ.j * PITCH + 1.05 * PITCH)); }
    const stripe = (z, color, x1, x2) => { ctx.fillStyle = color; ctx.fillRect(X(x1), Z(z) - 0.2 * px, X(x2) - X(x1), 0.4 * px); };
    const railX1 = 0.2 * PITCH, railX2 = (columns - 1) * PITCH - 0.2 * PITCH;
    stripe((RAIL_GZ["+T"] - 0.75) * PITCH, RAIL_RED, railX1, railX2);
    stripe((RAIL_GZ["-T"] + 0.75) * PITCH, RAIL_BLUE, railX1, railX2);
    stripe((RAIL_GZ["+B"] - 0.75) * PITCH, RAIL_RED, railX1, railX2);
    stripe((RAIL_GZ["-B"] + 0.75) * PITCH, RAIL_BLUE, railX1, railX2);
    ctx.font = `700 ${1.3 * PITCH * px}px ui-monospace, Menlo, Consolas, monospace`;
    for (const [name, gz] of Object.entries(RAIL_GZ)) { ctx.fillStyle = name[0] === "+" ? RAIL_RED : RAIL_BLUE; xEnds.forEach(x => ctx.fillText(name[0] === "+" ? "+" : "\u2212", X(x), Z(gz * PITCH))); }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(extent.x2 - extent.x1, extent.z2 - extent.z1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({map: texture, transparent: true, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2}));
    plane.position.set((extent.x1 + extent.x2) / 2, 0.02, (extent.z1 + extent.z2) / 2);
    plane.userData.ownMaterial = true;
    plane.userData.texture = texture;
    this.boardGroup.add(plane);
  }

  /** Command. One instanced mesh of dark hole squares and one of lighter bevels; remembers where every hole is for picking. */
  _buildHoles(columns) {
    this.holeIds = allHoles(columns);
    this.holeXZ = this.holeIds.map(holePosition);
    const dark = new THREE.PlaneGeometry(HOLE_SIZE, HOLE_SIZE).rotateX(-Math.PI / 2), rim = new THREE.PlaneGeometry(HOLE_RIM, HOLE_RIM).rotateX(-Math.PI / 2);
    const holes = new THREE.InstancedMesh(dark, new THREE.MeshBasicMaterial({color: HOLE_COLOR}), this.holeIds.length);
    const rims = new THREE.InstancedMesh(rim, new THREE.MeshStandardMaterial({color: RIM_COLOR, roughness: 0.8}), this.holeIds.length);
    const m = new THREE.Matrix4();
    this.holeXZ.forEach(([x, z], i) => { m.makeTranslation(x, 0.045, z); holes.setMatrixAt(i, m); m.makeTranslation(x, 0.03, z); rims.setMatrixAt(i, m); });
    for (const mesh of [holes, rims]) { mesh.userData.ownMaterial = true; mesh.receiveShadow = true; this.boardGroup.add(mesh); }
  }

  /** Command. Remove and free everything in a group. */
  _clearGroup(group) {
    for (const child of [...group.children]) {
      group.remove(child);
      child.traverse(o => { if (o.material?.map && o.userData?.texture) o.userData.texture.dispose(); });
      disposeTree(child);
    }
    for (const m of group.userData.materials ?? []) m.dispose();
    group.userData.materials = [];
  }

  /* ---------- content ---------- */

  /**
   * Command. Show a breadboard. Rebuilds only the parts and wires that changed since the last call.
   * @param {{parts: object[], wires: object[], columns?: number}} bb
   */
  setBreadboard(bb) {
    if (this._disposed) throw new Error("The 3D breadboard was closed.");
    const columns = bb.columns ?? DEFAULT_COLUMNS;
    const firstTime = !this.columns;
    if (columns !== this.columns) { this._buildBoard(columns); this.parts.forEach(e => this._detach(e)); this.parts.clear(); this.wires.forEach(e => this._detach(e)); this.wires.clear(); }
    this._syncParts(bb);
    this._syncWires(bb);
    this._refreshSelectionBoxes();
    if (firstTime) this.setView("angled");
    else if (this.view && !this.userMoved) this.setView(this.view);  // a part resting beside the board may have come or gone
    this.invalidate();
  }

  /** Command. Remove one entry's group from the scene and free it. */
  _detach(entry) {
    entry.group.parent?.remove(entry.group);
    disposeTree(entry.group);
  }

  /** Command. Add new parts, replace changed ones, drop removed ones. */
  _syncParts(bb) {
    const wanted = new Set(bb.parts.map(p => p.uid));
    for (const [uid, entry] of this.parts) if (!wanted.has(uid)) { this._detach(entry); this.parts.delete(uid); if (this.hover?.uid === uid) this.hover = null; }
    for (const part of bb.parts) {
      const key = JSON.stringify([part.symbol, part.value, part.legs, part.pose?.rot, part.pose?.span]);
      const old = this.parts.get(part.uid);
      if (old?.key === key) continue;
      if (old) this._detach(old);
      const group = this.makePartGroup(part);
      group.userData = {...group.userData, uid: part.uid, kind: "part"};
      this.partsGroup.add(group);
      this.parts.set(part.uid, {key, group});
      this.stats.partRebuilds++;
    }
  }

  /** Command. Add new wires, replace changed ones, drop removed ones. */
  _syncWires(bb) {
    const wanted = new Set(bb.wires.map(w => w.uid));
    for (const [uid, entry] of this.wires) if (!wanted.has(uid)) { this._detach(entry); this.wires.delete(uid); if (this.hover?.uid === uid) this.hover = null; }
    for (const wire of bb.wires) {
      const key = `${wire.a}|${wire.b}|${wire.color}`;
      const old = this.wires.get(wire.uid);
      if (old?.key === key) continue;
      if (old) this._detach(old);
      const [a, b] = [holePosition(wire.a), holePosition(wire.b)];
      const group = wireMesh([a[0], 0, a[1]], [b[0], 0, b[1]], wire.color);
      const pick = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(a[0], 1, a[1]), new THREE.Vector3((a[0] + b[0]) / 2, 4 + 0.28 * Math.hypot(b[0] - a[0], b[1] - a[1]), (a[1] + b[1]) / 2), new THREE.Vector3(b[0], 1, b[1])]), 12, 1.3, 6), new THREE.MeshBasicMaterial({visible: false}));
      pick.userData.ownMaterial = true;
      group.add(pick);  // a fatter invisible tube so a thin wire is easy to point at
      group.userData = {uid: wire.uid, kind: "wire"};
      this.wiresGroup.add(group);
      this.wires.set(wire.uid, {key, group});
    }
  }

  /** Query. The 3D group for one breadboard part (board coordinates). */
  makePartGroup(part, ghost = false) {
    const legs = part.legs.map(l => { const [x, z] = l.x !== undefined ? [l.x, l.z] : holePosition(l.hole); return {pin: l.pin, x, z}; });
    const spec = {symbol: part.symbol, value: part.value, rot: part.pose?.rot ?? 0, span: part.pose?.span, legs};
    return catalogueEntry(part.symbol).free ? buildOffBoard(spec, this.extent) : buildPart(spec);
  }

  /** Command. Mark which parts and wires are selected (orange boxes around them). */
  setSelection(uids) {
    this._selected = new Set(uids);
    this._refreshSelectionBoxes();
    this.invalidate();
  }

  /** Command. Rebuild the selection boxes for the current selection and groups. */
  _refreshSelectionBoxes() {
    for (const helper of this.selection.values()) { this.overlayGroup.remove(helper); helper.geometry.dispose(); helper.material.dispose(); }
    this.selection.clear();
    for (const uid of this._selected ?? []) {
      const entry = this.parts.get(uid) ?? this.wires.get(uid);
      if (!entry) continue;
      const box = new THREE.Box3();
      this.world.updateMatrixWorld(true);  // a part added this frame has not been drawn yet: its world matrix is still the identity
      entry.group.traverse(o => { if (o.isMesh && o.material?.visible !== false) box.expandByObject(o); });
      if (box.isEmpty()) continue;
      box.min.y = Math.max(box.min.y, 0);  // the legs below the board surface are hidden inside it: the outline stops at the surface
      box.translate(new THREE.Vector3(this.centre[0], 0, this.centre[1]));  // the box is in scene space; the helper lives under `world`, which is shifted by -centre
      const helper = new THREE.Box3Helper(box.expandByScalar(0.4), SELECT_COLOR);
      helper.material.depthTest = false;  // the outline shows through the part it marks and through the parts in front of it
      helper.renderOrder = SELECTION_RENDER_ORDER;
      this.overlayGroup.add(helper);
      this.selection.set(uid, helper);
    }
  }

  /** Command. Tint the part or wire under the pointer (null clears). @param {{uid: string}|null} target */
  setHover(target) {
    if (this.hover?.uid === target?.uid) return;
    this._tint(this.hover, false);
    this.hover = target ? {uid: target.uid} : null;
    this._tint(this.hover, true);
    this.invalidate();
  }

  /** Command. Swap a group's materials for their glowing copies, or back. */
  _tint(target, on) {
    const entry = target && (this.parts.get(target.uid) ?? this.wires.get(target.uid));
    if (!entry) return;
    entry.group.traverse(o => {
      if (!o.isMesh || o.userData.ownMaterial || o.userData.ghost || o.material.visible === false) return;
      if (on) { o.userData.original ??= o.material; o.material = hoverMaterial(o.userData.original); }
      else if (o.userData.original) { o.material = o.userData.original; }
    });
  }

  /**
   * Command. Light up holes: `strip` holes (the strip under the pointer) strongly, `net` holes (everything joined to it by wires) softly.
   * @param {string[]} strip hole ids
   * @param {string[]} net hole ids
   */
  setHighlight(strip, net) {
    const fill = (mesh, ids) => {
      const m = new THREE.Matrix4();
      ids.forEach((id, i) => { const [x, z] = holePosition(id); m.makeTranslation(x, 0, z); mesh.setMatrixAt(i, m); });
      mesh.count = ids.length;
      mesh.instanceMatrix.needsUpdate = true;
    };
    fill(this.stripMesh, strip);
    fill(this.netMesh, net.filter(id => !strip.includes(id)));
    this.stripMesh.material.color.set(this.accent);
    this.invalidate();
  }

  /**
   * Command. Show a placement ghost: a part in green (legal) or red, or a wire being drawn. Null clears it.
   * @param {null | {kind: 'part', part: object, ok: boolean} | {kind: 'wire', a: string, to: number[], color: string, ok: boolean}} ghost
   *   part.legs: [{pin, x, z}] board millimetres (cells, so an illegal spot still draws); wire.to: [x, z] board mm of the free end
   */
  setGhost(ghost) {
    this._clearGroup(this.ghostGroup);
    if (ghost) {
      const markers = [];
      const legs = ghost.kind === "part" ? ghost.part.legs : [];
      const mark = (x, z) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.4, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color: ghost.ok ? 0x35d07f : 0xe5484d, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.95})); m.position.set(x, 0.12, z); m.renderOrder = 5; m.userData.ownMaterial = true; markers.push(m); };
      if (ghost.kind === "part") {
        const group = this.makePartGroup(ghost.part, true);
        ghostify(group, ghost.ok);
        this.ghostGroup.add(group);
        legs.forEach(l => mark(l.x, l.z));
      } else {
        const [ax, az] = holePosition(ghost.a);
        mark(ax, az);
        if (ghost.to) {
          const group = wireMesh([ax, 0, az], [ghost.to[0], 0, ghost.to[1]], ghost.color);
          ghostify(group, ghost.ok);
          this.ghostGroup.add(group);
          mark(ghost.to[0], ghost.to[1]);
        }
      }
      markers.forEach(m => this.ghostGroup.add(m));
    }
    this.invalidate();
  }

  /* ---------- camera ---------- */

  /** Query. What the camera has to show, in scene mm: the board, and any part resting beside it (a battery). @returns {{cx: number, cz: number, hw: number, hd: number, top: number}} centre and half sizes in x and z, and the height of the tallest part */
  _fitBox() {
    const box = new THREE.Box3(new THREE.Vector3(this.extent.x1 - this.centre[0], 0, this.extent.z1 - this.centre[1]), new THREE.Vector3(this.extent.x2 - this.centre[0], 0, this.extent.z2 - this.centre[1]));
    this.world.updateMatrixWorld(true);
    const parts = new THREE.Box3().setFromObject(this.partsGroup);
    if (!parts.isEmpty()) box.union(parts);
    return {cx: (box.min.x + box.max.x) / 2, cz: (box.min.z + box.max.z) / 2, hw: (box.max.x - box.min.x) / 2, hd: (box.max.z - box.min.z) / 2, top: Math.max(box.max.y, 0)};
  }

  /** Query. The camera distance that shows the whole box for the current canvas shape and view ('top' or 'angled'). */
  _fitDistance(name, {hw, hd, top}) {
    const vfov = FOV_DEG * Math.PI / 180, hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    const margin = name === "top" ? VIEW_MARGIN : ANGLED_MARGIN;
    return margin * Math.max(hw / Math.tan(hfov / 2), hd / Math.tan(vfov / 2)) + top;  // a tall part nearer the camera looks wider: its top is `top` mm closer
  }

  /**
   * Command. Move the camera to a standard view.
   * @param {'top'|'angled'} name top: straight down, rows a to j running down the screen. angled: from the front at a slant.
   */
  setView(name) {
    this.view = name;
    this.userMoved = false;
    const fit = this._fitBox(), D = this._fitDistance(name, fit), elevation = name === "top" ? 90 : ANGLED_ELEVATION_DEG, e = elevation * Math.PI / 180;
    this.controls.target.set(fit.cx, 0, fit.cz);
    this.camera.position.set(fit.cx, D * Math.sin(e), fit.cz + (name === "top" ? TOP_VIEW_NUDGE : D * Math.cos(e)));
    this.camera.lookAt(fit.cx, 0, fit.cz);
    this.controls.update();
    this.invalidate();
  }

  /* ---------- picking ---------- */

  /** Command. Set the ray from a client pixel position. */
  _ray(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
  }

  /**
   * Query. The board point under a pixel: where the ray meets the board top, the nearest hole (within a short reach), and the nearest grid cell.
   * @returns {{mm: number[], hole: string|null, cell: {gx: number, gz: number}}|null} null when the ray misses the board plane
   */
  pickBoard(clientX, clientY) {
    this._ray(clientX, clientY);
    const hit = this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (!hit) return null;
    const x = hit.x + this.centre[0], z = hit.z + this.centre[1];
    let best = -1, bestD = SNAP_PITCHES * PITCH;
    this.holeXZ.forEach(([hx, hz], i) => { const d = Math.hypot(hx - x, hz - z); if (d < bestD) { bestD = d; best = i; } });
    const hole = best >= 0 ? this.holeIds[best] : null;
    if (hole) { const h = parseHole(hole); return {mm: [x, z], hole, cell: {gx: h.gx, gz: h.gz}}; }
    const gz = Math.round(z / PITCH), railRow = Object.values(RAIL_GZ).includes(gz);
    return {mm: [x, z], hole: null, cell: {gx: Math.round(x / PITCH + (railRow ? 0.5 : 1)), gz}};
  }

  /** Query. The part or wire under a pixel (nearest to the camera), or null. @returns {{kind: 'part'|'wire', uid: string}|null} */
  pickObject(clientX, clientY) {
    this._ray(clientX, clientY);
    const hits = this.raycaster.intersectObjects([...this.partsGroup.children, ...this.wiresGroup.children], true);
    for (const hit of hits) {
      let o = hit.object;
      while (o && !o.userData.uid) o = o.parent;
      if (o) return {kind: o.userData.kind, uid: o.userData.uid};
    }
    return null;
  }

  /** Query. Client pixel of a point on the board (mm) at a height, for tests and tours. @returns {{x: number, y: number}} */
  project(mmX, mmZ, height = 0) {
    this.camera.updateMatrixWorld(true);
    const v = new THREE.Vector3(mmX - this.centre[0], height, mmZ - this.centre[1]).project(this.camera), r = this.canvas.getBoundingClientRect();
    return {x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height};
  }

  /** Query. Client pixel of a hole centre. @returns {{x: number, y: number}} */
  projectHole(id) { const [x, z] = holePosition(id); return this.project(x, z); }

  /** Query. Client pixel of a grid cell centre (also where there is no hole). */
  projectCell(gx, gz) { const [x, z] = cellPosition(gx, gz); return this.project(x, z); }

  /* ---------- frame loop ---------- */

  /** Command. Match the canvas to its parent's size. */
  resize() {
    const w = Math.max(1, this.parent.clientWidth), h = Math.max(1, this.parent.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.view && !this.userMoved) this.setView(this.view);
    this.invalidate();
  }

  /** Command. Draw soon: one frame, no more until something changes again. */
  invalidate() {
    if (!this._raf && !this._disposed) this._raf = requestAnimationFrame(() => this._tick());
  }

  /** Command. One frame. */
  _tick() {
    this._raf = 0;
    if (this._disposed) return;
    const distance = this.camera.position.distanceTo(this.controls.target);
    this.camera.near = Math.max(MIN_NEAR_MM, distance * NEAR_PER_DISTANCE);
    this.camera.far = distance * FAR_PER_DISTANCE + FAR_ROOM_MM;
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    this.stats.frames++;
  }

  /** Query. Resolves once the pending frame is drawn. For tests. @returns {Promise<void>} */
  whenIdle() { return new Promise(resolve => { const check = () => (this._raf ? setTimeout(check, 20) : resolve()); check(); }); }

  /** Command. Free every GPU resource, stop drawing and remove the canvas. The scene cannot be used afterwards. */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    cancelAnimationFrame(this._raf);
    this._raf = 0;
    this.controls.dispose();
    for (const group of [this.boardGroup, this.partsGroup, this.wiresGroup, this.ghostGroup, this.overlayGroup]) this._clearGroup(group);
    this.parts.clear(); this.wires.clear(); this.selection.clear();
    this.environment.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    disposeShared();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
