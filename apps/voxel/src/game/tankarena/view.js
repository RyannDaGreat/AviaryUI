/**
 * What the Tank Arena draws besides the tanks themselves (vehicle assemblies): the shells in flight, the dotted start of the aim arc, a
 * coloured marker over each tank (it bobs over the tank whose turn it is), the ward boxes, and the spark chain's jagged lines. All boxes
 * and straight lines (the game draws nothing round). Command class: it owns three.js objects in the scene.
 */
import * as THREE from "three";
import {HULL} from "./match.js";
import {sweepMesh} from "../effects/blur.js";

/** Most dots the aim preview draws (one per PREVIEW_EVERY seconds of flight; the preview shows the first part of the arc only). */
export const PREVIEW_DOTS = 64;
/** Marker: height over the hull floor (blocks), cube size, bob height and speed (1/s) over the tank whose turn it is. */
const MARKER = {up: 6.2, size: 0.8, bob: 0.35, bobRate: 3};
/** Ward box: blocks of room round the hull, opacity of its faces and edges, pulse rate (1/s). */
const WARD = {room: 0.7, face: 0.16, edge: 0.75, pulse: 4};
/** Spark lines: seconds they show, kinks per jump and how far a kink strays (blocks). */
const ARC = {life: 0.55, kinks: 9, stray: 0.7};
/** Colour of a destroyed tank's marker. */
const WRECK_COLOR = 0x45464c;

export class ArenaView {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.box = new THREE.BoxGeometry(1, 1, 1); this.mats = new Map();
    this.shots = new Map(); this.markers = []; this.wards = []; this.arcs = [];
    this.dots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false}), PREVIEW_DOTS);
    this.dots.count = 0; this.dots.frustumCulled = false; this.group.add(this.dots);
    this.wardGeo = new THREE.BoxGeometry(2 * (HULL.halfWid + WARD.room), HULL.height + 2 * WARD.room + 1.2, 2 * (HULL.halfLen + WARD.room));
    this.wardEdges = new THREE.EdgesGeometry(this.wardGeo);
    this.m4 = new THREE.Matrix4();
  }

  /** Query (cached). A plain colour material. */
  mat(color) {
    if (!this.mats.has(color)) this.mats.set(color, new THREE.MeshBasicMaterial({color}));
    return this.mats.get(color);
  }

  /** Command. Meshes follow the living shots: new ones appear, ended ones go; each spins as it flies, or draws as a streak along its flight when `streaks` (the Motion blur setting). */
  syncShots(shots, dt, streaks) {
    const live = new Set();
    for (const s of shots) {
      if (!s.alive || !s.w.look.size) continue;
      live.add(s.id);
      let mesh = this.shots.get(s.id);
      if (!mesh) { mesh = new THREE.Mesh(this.box, this.mat(s.w.look.color)); mesh.scale.setScalar(s.w.look.size); this.group.add(mesh); this.shots.set(s.id, mesh); }
      const at = [s.pos[0], s.pos[1] + (s.mode === "roll" ? s.w.look.size / 2 : 0), s.pos[2]];
      mesh.position.set(...at);
      mesh.rotation.x += dt * 7; mesh.rotation.y += dt * 5;
      sweepMesh(mesh, mesh.userData.at ?? at, at, s.w.look.size, streaks); // a new shot has no last position: no streak
      mesh.userData.at = at;
      mesh.visible = s.mode !== "dig";
    }
    for (const [id, mesh] of this.shots) if (!live.has(id)) { this.group.remove(mesh); this.shots.delete(id); }
  }

  /** Command. The aim preview: one dot per point (fewer than PREVIEW_DOTS), or none. */
  setPreview(points) {
    const n = Math.min(points.length, PREVIEW_DOTS);
    for (let i = 0; i < n; i++) this.dots.setMatrixAt(i, this.m4.makeTranslation(points[i][0], points[i][1], points[i][2]));
    this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true;
  }

  /**
   * Command. Markers over the tanks and the ward boxes round them.
   * @param {object[]} tanks - match tanks @param {object|null} current @param {number} time - seconds
   */
  syncTanks(tanks, current, time) {
    while (this.markers.length < tanks.length) { const m = new THREE.Mesh(this.box, this.mat(0xffffff)); m.scale.setScalar(MARKER.size); this.group.add(m); this.markers.push(m); }
    while (this.wards.length < tanks.length) {
      const face = new THREE.Mesh(this.wardGeo, new THREE.MeshBasicMaterial({color: 0x7fe0ff, transparent: true, opacity: WARD.face, depthWrite: false}));
      face.add(new THREE.LineSegments(this.wardEdges, new THREE.LineBasicMaterial({color: 0xbff4ff, transparent: true, opacity: WARD.edge})));
      this.group.add(face); this.wards.push(face);
    }
    tanks.forEach((t, i) => {
      const m = this.markers[i], bob = t === current ? Math.sin(time * MARKER.bobRate) * MARKER.bob : 0;
      m.material = this.mat(t.alive ? t.color : WRECK_COLOR);
      m.position.set(t.pos[0], t.pos[1] + MARKER.up + bob, t.pos[2]);
      m.rotation.y = t === current ? time * 1.5 : Math.PI / 4;
      m.visible = true;
      const w = this.wards[i];
      w.visible = t.alive && t.ward > 0;
      if (w.visible) {
        w.position.set(t.pos[0], t.pos[1] + (HULL.height + 1.2) / 2, t.pos[2]); w.rotation.y = t.yaw;
        w.material.opacity = WARD.face * (0.75 + 0.25 * Math.sin(time * WARD.pulse));
      }
    });
    for (let i = tanks.length; i < this.markers.length; i++) { this.markers[i].visible = false; this.wards[i].visible = false; }
  }

  /** Command. A jagged spark line through the points (it fades out). @param {() => number} rand */
  addArc(points, rand) {
    const verts = [];
    for (let j = 0; j + 1 < points.length; j++) {
      const [a, b] = [points[j], points[j + 1]];
      let prev = a;
      for (let k = 1; k <= ARC.kinks; k++) {
        const t = k / ARC.kinks, p = k === ARC.kinks ? b : a.map((c, i) => c + (b[i] - c) * t + (rand() - 0.5) * 2 * ARC.stray);
        verts.push(...prev, ...p); prev = p;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    const line = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({color: 0xd8f2ff, transparent: true, opacity: 1}));
    this.group.add(line); this.arcs.push({line, life: ARC.life});
  }

  /** Command. Fades and drops the spark lines. */
  update(dt) {
    for (const a of this.arcs) { a.life -= dt; a.line.material.opacity = Math.max(0, a.life / ARC.life); }
    for (const a of this.arcs.filter(x => x.life <= 0)) { this.group.remove(a.line); a.line.geometry.dispose(); a.line.material.dispose(); }
    this.arcs = this.arcs.filter(a => a.life > 0);
  }

  /** Command. Hides everything of a match (the arena stays). */
  clear() {
    for (const mesh of this.shots.values()) this.group.remove(mesh);
    this.shots.clear(); this.setPreview([]);
    for (const m of this.markers) m.visible = false;
    for (const w of this.wards) w.visible = false;
    for (const a of this.arcs) a.life = 0;
    this.update(0);
  }

  /** Command. Frees every object. */
  dispose() {
    this.clear();
    this.scene.remove(this.group);
    this.box.dispose(); this.wardGeo.dispose(); this.wardEdges.dispose(); this.dots.geometry.dispose(); this.dots.material.dispose();
    for (const m of this.mats.values()) m.dispose();
    for (const w of this.wards) { w.material.dispose(); w.children[0].material.dispose(); }
  }
}
