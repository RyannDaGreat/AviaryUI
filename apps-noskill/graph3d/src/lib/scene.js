// Three.js scene: renderer, camera, axes/grid, clipping, picking and snapshots.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { niceTicks } from './colors.js';
import { fmtNum } from './expr.js';

export const THEMES = {
  dark: { bg0: '#0a1226', bg1: '#1a2c52', grid: '#6e8fc4', gridA: 0.28, label: '#b4c6e2', box: '#7b9bd0', boxA: 0.55, axis: ['#ff7b7b', '#5fe0a0', '#62b4ff'], marker: '#ffe27a' },
  light: { bg0: '#f8fbff', bg1: '#d6e4f6', grid: '#7087a8', gridA: 0.42, label: '#2c3e57', box: '#5b7599', boxA: 0.7, axis: ['#d23b3b', '#16965a', '#2164c8'], marker: '#d97a00' },
};

function disposeObject(o) {
  o.traverse((c) => {
    if (c.geometry) c.geometry.dispose();
    if (c.material && !c.userData.sharedMat) {
      const ms = Array.isArray(c.material) ? c.material : [c.material];
      ms.forEach((m) => m.dispose());
    }
  });
}

export class Scene3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.localClippingEnabled = true;
    this.scene = new THREE.Scene();
    this.theme = 'dark';
    this.bounds = { x: [-5, 5], y: [-5, 5], z: [-5, 5] };
    this.equal = false;
    this.view = { grid: true, axes: true, box: true, labels: true, walls: true };
    this.s = [1, 1, 1]; this.c = [0, 0, 0]; this.h = [5, 5, 5];
    this.size = { w: 300, h: 200 };
    this.objects = new Map();
    this.lineMats = new Set();
    this.projs = new Set();
    this.walls = { x: 1, y: 1 };
    this.labelCache = new Map();
    this.needsRender = true;
    this.listeners = new Set();

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
    this.camera.up.set(0, 0, 1);
    this.camera.position.set(10.5, -13, 9);
    this.scene.add(this.camera);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.rotateSpeed = 0.85;
    this.controls.zoomSpeed = 1.0;
    this.controls.minDistance = 1.5;
    this.controls.maxDistance = 120;
    this.controls.zoomToCursor = false;
    this.controls.target.set(0, 0, 0);
    this.controls.addEventListener('change', () => { this.needsRender = true; this.updateWalls(); this.emit('camera'); });
    this.controls.update();

    // lights: head-light follows the camera
    this.scene.add(new THREE.HemisphereLight(0xdce8ff, 0x2a3350, 0.7));
    const key = new THREE.DirectionalLight(0xffffff, 1.7);
    key.position.set(2, 1.5, 4);
    this.camera.add(key);
    key.target.position.set(0, 0, -5);
    this.camera.add(key.target);
    const fill = new THREE.DirectionalLight(0xaac4ff, 0.55);
    fill.position.set(-4, -2, 1);
    this.camera.add(fill);
    fill.target.position.set(0, 0, -5);
    this.camera.add(fill.target);
    try {
      const pm = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environmentIntensity = 0.38;
      pm.dispose();
    } catch (e) { console.warn('environment map unavailable', e); }

    this.dataGroup = new THREE.Group();
    this.dispGroup = new THREE.Group();
    this.axesGroup = new THREE.Group();
    this.traceGroup = new THREE.Group();
    this.clipHelper = new THREE.Group();
    this.scene.add(this.axesGroup, this.dataGroup, this.dispGroup, this.traceGroup, this.clipHelper);

    // clip planes (display space). index layout per axis k: [2k]=min side, [2k+1]=max side
    this.planes = [];
    for (let i = 0; i < 6; i++) this.planes.push(new THREE.Plane(new THREE.Vector3(), 0));
    this.clip = {
      all: this.planes,
      x: [this.planes[2], this.planes[3], this.planes[4], this.planes[5]],
      y: [this.planes[0], this.planes[1], this.planes[4], this.planes[5]],
      z: [this.planes[0], this.planes[1], this.planes[2], this.planes[3]],
    };
    this.clipBox = { on: false, min: [-5, -5, -5], max: [5, 5, 5] };

    this.raycaster = new THREE.Raycaster();
    this.tween = null;
    this.setBounds(this.bounds, false);
    this.makeTraceMarker();
    this.animate = this.animate.bind(this);
    this.running = true;
    this.raf = requestAnimationFrame(this.animate);
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(ev) { this.listeners.forEach((f) => f(ev)); }
  requestRender() { this.needsRender = true; }

  animate(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.animate);
    if (this.tween) this.stepTween(now);
    const changed = this.controls.update();
    if (this.needsRender || changed) {
      this.needsRender = false;
      this.renderer.render(this.scene, this.camera);
      this.emit('frame');
    }
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.controls.dispose();
    this.objects.forEach((o) => this.removeObject(o.rowId));
    disposeObject(this.axesGroup);
    this.renderer.dispose();
  }

  resize(w, h) {
    w = Math.max(50, Math.floor(w)); h = Math.max(50, Math.floor(h));
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.lineMats.forEach((m) => m.resolution.set(w, h));
    this.needsRender = true;
  }

  setTheme(name) {
    this.theme = THEMES[name] ? name : 'dark';
    this.labelCache.forEach((t) => t.dispose());
    this.labelCache.clear();
    this.rebuildAxes();
    this.makeTraceMarker();
    this.updateClipHelper();
    this.emit('theme');
    this.needsRender = true;
  }

  get T() { return THEMES[this.theme]; }

  // ---------- coordinate mapping ----------
  setBounds(bounds, equal) {
    this.bounds = { x: bounds.x.slice(), y: bounds.y.slice(), z: bounds.z.slice() };
    this.equal = !!equal;
    const ax = ['x', 'y', 'z'];
    const ranges = ax.map((a) => Math.max(bounds[a][1] - bounds[a][0], 1e-9));
    const mx = Math.max(...ranges);
    for (let k = 0; k < 3; k++) {
      const half = this.equal ? (ranges[k] / mx) * 5 : 5;
      this.h[k] = Math.max(half, 0.05);
      this.s[k] = (2 * this.h[k]) / ranges[k];
      this.c[k] = (bounds[ax[k]][0] + bounds[ax[k]][1]) / 2;
    }
    this.dataGroup.scale.set(this.s[0], this.s[1], this.s[2]);
    this.dataGroup.position.set(-this.c[0] * this.s[0], -this.c[1] * this.s[1], -this.c[2] * this.s[2]);
    this.dataGroup.updateMatrixWorld(true);
    this.rebuildAxes();
    this.updateClip();
    this.needsRender = true;
  }

  toD(x, y, z) {
    return [(x - this.c[0]) * this.s[0], (y - this.c[1]) * this.s[1], (z - this.c[2]) * this.s[2]];
  }
  toData(X, Y, Z) {
    return [X / this.s[0] + this.c[0], Y / this.s[1] + this.c[1], Z / this.s[2] + this.c[2]];
  }

  setViewOptions(v) {
    Object.assign(this.view, v);
    this.rebuildAxes();
    this.controls.autoRotate = !!v.autoRotate;
    this.controls.autoRotateSpeed = 1.6;
    this.needsRender = true;
  }

  // ---------- clipping ----------
  setClipBox(c) {
    this.clipBox = { on: !!c.on, min: c.min.slice(), max: c.max.slice() };
    this.updateClip();
  }
  updateClip() {
    const ax = ['x', 'y', 'z'];
    for (let k = 0; k < 3; k++) {
      let lo = this.bounds[ax[k]][0], hi = this.bounds[ax[k]][1];
      let slack = 0.004 * this.h[k];
      if (this.clipBox.on) {
        const cl = Math.max(lo, Math.min(this.clipBox.min[k], this.clipBox.max[k]));
        const ch = Math.min(hi, Math.max(this.clipBox.min[k], this.clipBox.max[k]));
        if (cl > lo) { lo = cl; }
        if (ch < hi) { hi = ch; }
      }
      const dlo = (lo - this.c[k]) * this.s[k] - slack, dhi = (hi - this.c[k]) * this.s[k] + slack;
      const nlo = new THREE.Vector3(), nhi = new THREE.Vector3();
      nlo.setComponent(k, 1); nhi.setComponent(k, -1);
      this.planes[2 * k].set(nlo, -dlo);
      this.planes[2 * k + 1].set(nhi, dhi);
    }
    this.updateClipHelper();
    this.needsRender = true;
  }
  updateClipHelper() {
    disposeObject(this.clipHelper);
    this.clipHelper.clear();
    if (!this.clipBox.on) return;
    const lo = [], hi = [];
    const ax = ['x', 'y', 'z'];
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.max(this.bounds[ax[k]][0], Math.min(this.clipBox.min[k], this.clipBox.max[k]));
      hi[k] = Math.min(this.bounds[ax[k]][1], Math.max(this.clipBox.min[k], this.clipBox.max[k]));
    }
    const a = this.toD(lo[0], lo[1], lo[2]), b = this.toD(hi[0], hi[1], hi[2]);
    const pts = boxEdges(a, b);
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const m = new THREE.LineDashedMaterial({ color: this.theme === 'dark' ? '#ffd166' : '#b86e00', dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.9 });
    const l = new THREE.LineSegments(g, m);
    l.computeLineDistances();
    this.clipHelper.add(l);
  }

  // ---------- materials ----------
  lineMaterial(opts) {
    const m = new LineMaterial({ resolution: new THREE.Vector2(this.size.w, this.size.h), ...opts });
    this.lineMats.add(m);
    return m;
  }

  // ---------- graph objects ----------
  addObject(rowId, obj) {
    this.removeObject(rowId);
    obj.rowId = rowId;
    (obj.space === 'display' ? this.dispGroup : this.dataGroup).add(obj.root);
    this.objects.set(rowId, obj);
    (obj.projs || []).forEach((p) => this.projs.add(p));
    this.updateWalls(true);
    this.needsRender = true;
  }
  removeObject(rowId) {
    const o = this.objects.get(rowId);
    if (!o) return;
    o.root.removeFromParent();
    (o.projs || []).forEach((p) => this.projs.delete(p));
    (o.lineMats || []).forEach((m) => { this.lineMats.delete(m); m.dispose(); });
    disposeObject(o.root);
    this.objects.delete(rowId);
    this.needsRender = true;
  }

  triangleCount() {
    let n = 0;
    this.objects.forEach((o) => { n += o.tris || 0; });
    return n;
  }

  // ---------- axes, grid, labels ----------
  labelSprite(text, color, height, bold) {
    const key = `${text}|${color}|${bold ? 1 : 0}`;
    let tex = this.labelCache.get(key);
    if (!tex) {
      const c = document.createElement('canvas');
      const ctx = c.getContext('2d');
      const px = 56;
      ctx.font = `${bold ? '700 ' : '500 '}${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      const w = Math.ceil(ctx.measureText(text).width) + 16;
      c.width = w; c.height = px + 16;
      ctx.font = `${bold ? '700 ' : '500 '}${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      ctx.fillStyle = color;
      ctx.fillText(text, w / 2, c.height / 2 + 2);
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.userData = { aspect: c.width / c.height };
      this.labelCache.set(key, tex);
    }
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(height * tex.userData.aspect, height, 1);
    sp.userData.sharedMat = false;
    return sp;
  }

  rebuildAxes() {
    disposeObject(this.axesGroup);
    this.axesGroup.clear();
    this.projs.forEach((p) => { if (p.fixed) this.projs.delete(p); });
    const T = this.T, v = this.view, h = this.h, b = this.bounds;
    const D = (x, y, z) => this.toD(x, y, z);
    const lo = D(b.x[0], b.y[0], b.z[0]), hi = D(b.x[1], b.y[1], b.z[1]);
    const gridMat = () => new THREE.LineBasicMaterial({ color: T.grid, transparent: true, opacity: T.gridA, depthWrite: false });
    const tx = niceTicks(b.x[0], b.x[1], 8), ty = niceTicks(b.y[0], b.y[1], 8), tz = niceTicks(b.z[0], b.z[1], 8);

    if (v.box) {
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(boxEdges(lo, hi), 3));
      this.axesGroup.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: T.box, transparent: true, opacity: T.boxA })));
    }
    // grids (floor fixed at zmin; walls are positioned in updateWalls)
    this.gridGroups = {};
    if (v.grid) {
      const floor = [];
      for (const t of tx) { const X = D(t, 0, 0)[0]; floor.push(X, lo[1], lo[2], X, hi[1], lo[2]); }
      for (const t of ty) { const Y = D(0, t, 0)[1]; floor.push(lo[0], Y, lo[2], hi[0], Y, lo[2]); }
      const gf = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(floor, 3)), gridMat());
      this.axesGroup.add(gf);
      if (v.walls) {
        const wx = [], wy = [];
        for (const t of ty) { const Y = D(0, t, 0)[1]; wx.push(0, Y, lo[2], 0, Y, hi[2]); }
        for (const t of tz) { const Z = D(0, 0, t)[2]; wx.push(0, lo[1], Z, 0, hi[1], Z); }
        for (const t of tx) { const X = D(t, 0, 0)[0]; wy.push(X, 0, lo[2], X, 0, hi[2]); }
        for (const t of tz) { const Z = D(0, 0, t)[2]; wy.push(lo[0], 0, Z, hi[0], 0, Z); }
        const gx = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wx, 3)), gridMat());
        const gy = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wy, 3)), gridMat());
        this.axesGroup.add(gx, gy);
        this.gridGroups = { x: gx, y: gy };
      }
    }
    // axes through the origin (clamped into the box)
    if (v.axes) {
      const cl = (a, k) => Math.min(Math.max(0, b[a][0]), b[a][1]);
      const o = D(cl('x'), cl('y'), cl('z'));
      const segs = [lo[0], o[1], o[2], hi[0], o[1], o[2], o[0], lo[1], o[2], o[0], hi[1], o[2], o[0], o[1], lo[2], o[0], o[1], hi[2]];
      const cols = [];
      for (let k = 0; k < 3; k++) { const c = new THREE.Color(T.axis[k]); cols.push(c.r, c.g, c.b, c.r, c.g, c.b); }
      const lg = new LineSegmentsGeometry().setPositions(segs).setColors(cols);
      const lm = new LineMaterial({ linewidth: 2.2, vertexColors: true, resolution: new THREE.Vector2(this.size.w, this.size.h) });
      this.lineMats.add(lm);
      this.axesGroup.userData.lm = lm;
      this.axesGroup.add(new LineSegments2(lg, lm));
      // arrow heads + names
      const names = ['x', 'y', 'z'];
      for (let k = 0; k < 3; k++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 14), new THREE.MeshBasicMaterial({ color: T.axis[k] }));
        const end = [o[0], o[1], o[2]]; end[k] = hi[k];
        cone.position.set(end[0], end[1], end[2]);
        if (k === 0) cone.rotation.z = -Math.PI / 2; else if (k === 2) cone.rotation.x = Math.PI / 2;
        this.axesGroup.add(cone);
        if (v.labels) {
          const sp = this.labelSprite(names[k], T.axis[k], 0.62, true);
          const p = [end[0], end[1], end[2]]; p[k] += 0.55;
          sp.position.set(p[0], p[1], p[2]);
          this.axesGroup.add(sp);
        }
      }
      // ticks
      if (v.labels) {
        const addTicks = (ticks, k, off) => {
          for (const t of ticks) {
            const p = [o[0], o[1], o[2]];
            const data = [0, 0, 0]; data[k] = t;
            p[k] = D(data[0], data[1], data[2])[k];
            p[off.axis] += off.d;
            if (k === 2) { p[0] -= 0.1; }
            const sp = this.labelSprite(fmtNum(t, 4), T.label, 0.34, false);
            sp.position.set(p[0], p[1], p[2]);
            this.axesGroup.add(sp);
          }
        };
        addTicks(tx, 0, { axis: 1, d: -0.42 });
        addTicks(ty, 1, { axis: 0, d: -0.42 });
        addTicks(tz, 2, { axis: 0, d: -0.45 });
      }
    }
    this.updateWalls(true);
  }

  updateWalls(force) {
    const cp = this.camera.position;
    const nx = cp.x > 0 ? -1 : 1, ny = cp.y > 0 ? -1 : 1;
    if (!force && nx === this.walls.x && ny === this.walls.y) return;
    this.walls = { x: nx, y: ny };
    if (this.gridGroups) {
      if (this.gridGroups.x) this.gridGroups.x.position.x = nx * this.h[0];
      if (this.gridGroups.y) this.gridGroups.y.position.y = ny * this.h[1];
    }
    const b = this.bounds;
    this.projs.forEach((p) => {
      const range = [b.x, b.y, b.z][p.axis];
      const eps = (range[1] - range[0]) * 0.0015;
      if (p.axis === 2) p.obj.position.z = b.z[0] + eps;
      else if (p.axis === 0) p.obj.position.x = nx < 0 ? b.x[0] + eps : b.x[1] - eps;
      else p.obj.position.y = ny < 0 ? b.y[0] + eps : b.y[1] - eps;
    });
    this.needsRender = true;
  }

  // ---------- camera ----------
  setCameraState(st) {
    if (!st) return;
    this.camera.position.fromArray(st.pos);
    this.controls.target.fromArray(st.target);
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.updateWalls(true);
    this.needsRender = true;
  }
  getCameraState() {
    return { pos: this.camera.position.toArray().map((v) => +v.toFixed(4)), target: this.controls.target.toArray().map((v) => +v.toFixed(4)) };
  }
  viewPreset(name) {
    const d = 26;
    const dirs = {
      iso: [0.55, -0.68, 0.48], top: [0.0001, -0.0001, 1], front: [0, -1, 0.0001], right: [1, 0, 0.0001], back: [0, 1, 0.0001], left: [-1, 0, 0.0001],
      x: [1, 0, 0.0001], y: [0, 1, 0.0001], z: [0.0001, -0.0001, 1],
    };
    const v = new THREE.Vector3(...(dirs[name] || dirs.iso)).normalize().multiplyScalar(d);
    this.tweenTo(v, new THREE.Vector3(0, 0, 0));
  }
  goTo(st) { this.tweenTo(new THREE.Vector3(...st.pos), new THREE.Vector3(...st.target)); }
  tweenTo(pos, target) {
    this.tween = { t0: performance.now(), dur: 450, p0: this.camera.position.clone(), p1: pos, g0: this.controls.target.clone(), g1: target };
    this.needsRender = true;
  }
  stepTween(now) {
    const tw = this.tween;
    const k = Math.min(1, (performance.now() - tw.t0) / tw.dur);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const o0 = tw.p0.clone().sub(tw.g0), o1 = tw.p1.clone().sub(tw.g1);
    const len = o0.length() + (o1.length() - o0.length()) * e;
    const dir = o0.clone().normalize().lerp(o1.clone().normalize(), e).normalize();
    this.controls.target.lerpVectors(tw.g0, tw.g1, e);
    this.camera.position.copy(this.controls.target).add(dir.multiplyScalar(len));
    this.controls.update();
    if (k >= 1) this.tween = null;
    this.needsRender = true;
  }
  rotateBy(dAz, dEl) {
    const off = this.camera.position.clone().sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(new THREE.Vector3(off.x, off.z, -off.y)); // z-up -> y-up helper
    sph.theta += dAz; sph.phi = Math.min(Math.max(sph.phi - dEl, 0.02), Math.PI - 0.02);
    const v = new THREE.Vector3().setFromSpherical(sph);
    this.camera.position.set(v.x, -v.z, v.y).add(this.controls.target);
    this.controls.update();
    this.needsRender = true;
  }
  zoomBy(f) {
    const off = this.camera.position.clone().sub(this.controls.target).multiplyScalar(f);
    this.camera.position.copy(this.controls.target).add(off);
    this.controls.update();
    this.needsRender = true;
  }

  // ---------- picking / tracing ----------
  pointerRay(cx, cy) {
    const r = this.canvas.getBoundingClientRect();
    const nx = ((cx - r.left) / r.width) * 2 - 1, ny = -((cy - r.top) / r.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    return { sx: cx - r.left, sy: cy - r.top, w: r.width, h: r.height };
  }
  inClip(p) {
    const ax = ['x', 'y', 'z'];
    for (let k = 0; k < 3; k++) {
      let lo = this.bounds[ax[k]][0], hi = this.bounds[ax[k]][1];
      if (this.clipBox.on) { lo = Math.max(lo, Math.min(this.clipBox.min[k], this.clipBox.max[k])); hi = Math.min(hi, Math.max(this.clipBox.min[k], this.clipBox.max[k])); }
      const sl = (hi - lo) * 0.002;
      if (p[k] < lo - sl || p[k] > hi + sl) return false;
    }
    return true;
  }
  /** returns { rowId, kind, point:[x,y,z] (data), uv, t, index } or null */
  pick(cx, cy) {
    const px = this.pointerRay(cx, cy);
    this.dataGroup.updateMatrixWorld(true);
    let best = null;
    // meshes
    const meshes = [];
    this.objects.forEach((o) => { if (o.root.visible && o.pickMeshes) meshes.push(...o.pickMeshes); });
    if (meshes.length) {
      const hits = this.raycaster.intersectObjects(meshes, false);
      for (const h of hits) {
        const local = this.dataGroup.worldToLocal(h.point.clone());
        const p = [local.x, local.y, local.z];
        if (!this.inClip(p)) continue;
        best = { rowId: h.object.userData.rowId, kind: 'mesh', point: p, uv: h.uv ? [h.uv.x, h.uv.y] : null, dist: h.distance };
        break;
      }
    }
    // curves and points: nearest in screen space
    const v = new THREE.Vector3(), v2 = new THREE.Vector3();
    const toScreen = (x, y, z, out) => {
      out.set(x, y, z).applyMatrix4(this.dataGroup.matrixWorld);
      const d = out.distanceTo(this.camera.position);
      out.project(this.camera);
      out.x = (out.x * 0.5 + 0.5) * px.w; out.y = (-out.y * 0.5 + 0.5) * px.h;
      return d;
    };
    let curveBest = null;
    const TH = 14;
    this.objects.forEach((o) => {
      if (!o.root.visible) return;
      if (o.pickCurve) {
        const c = o.pickCurve;
        const P = c.positions, n = c.n;
        let prevOk = false;
        let ax = 0, ay = 0, ad = 0;
        for (let i = 0; i <= n; i++) {
          if (!c.ok[i]) { prevOk = false; continue; }
          const d = toScreen(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], v2);
          const bx = v2.x, by = v2.y;
          if (prevOk && c.seg[i - 1]) {
            const dx = bx - ax, dy = by - ay;
            const l2 = dx * dx + dy * dy;
            let t = l2 > 0 ? ((px.sx - ax) * dx + (px.sy - ay) * dy) / l2 : 0;
            t = Math.max(0, Math.min(1, t));
            const qx = ax + dx * t, qy = ay + dy * t;
            const dist = Math.hypot(px.sx - qx, px.sy - qy);
            if (dist < TH && (!curveBest || dist < curveBest.dist)) {
              const j = i - 1;
              const pt = [0, 1, 2].map((k) => P[j * 3 + k] + (P[i * 3 + k] - P[j * 3 + k]) * t);
              if (this.inClip(pt)) curveBest = { rowId: o.rowId, kind: 'curve', point: pt, t: c.ts[j] + (c.ts[i] - c.ts[j]) * t, index: t < 0.5 ? j : i, dist, depth: ad + (d - ad) * t };
            }
          }
          ax = bx; ay = by; ad = d; prevOk = true;
        }
      }
      if (o.pickPoints) {
        o.pickPoints.forEach((p, idx) => {
          const d = toScreen(p[0], p[1], p[2], v2);
          const dist = Math.hypot(px.sx - v2.x, px.sy - v2.y);
          if (dist < TH + 4 && (!curveBest || dist < curveBest.dist)) curveBest = { rowId: o.rowId, kind: 'point', point: p.slice(), index: idx, dist, depth: d };
        });
      }
    });
    if (curveBest) {
      if (!best || curveBest.depth <= best.dist + 0.6) best = curveBest;
    }
    void v;
    return best;
  }

  // ---------- trace marker ----------
  makeTraceMarker() {
    disposeObject(this.traceGroup);
    this.traceGroup.clear();
    this.marker = new THREE.Group();
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), new THREE.MeshBasicMaterial({ color: this.T.marker }));
    const ring = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), new THREE.MeshBasicMaterial({ color: this.T.marker, transparent: true, opacity: 0.22, depthWrite: false }));
    this.marker.add(m, ring);
    this.dropLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: this.T.marker, dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.85 }));
    this.dropLines.frustumCulled = false;
    this.traceGroup.add(this.marker, this.dropLines);
    this.traceGroup.visible = false;
  }
  setPinned(points) {
    if (this.pinGroup) { disposeObject(this.pinGroup); this.pinGroup.removeFromParent(); }
    this.pinGroup = new THREE.Group();
    const geo = new THREE.SphereGeometry(0.13, 14, 10);
    const mat = new THREE.MeshBasicMaterial({ color: this.T.marker });
    points.forEach((p) => {
      const m = new THREE.Mesh(geo, mat);
      const d = this.toD(p[0], p[1], p[2]);
      m.position.set(d[0], d[1], d[2]);
      m.userData.sharedMat = true;
      this.pinGroup.add(m);
    });
    this.scene.add(this.pinGroup);
    this.needsRender = true;
  }
  setTrace(pt) {
    if (!pt) { this.traceGroup.visible = false; this.needsRender = true; return; }
    const d = this.toD(pt[0], pt[1], pt[2]);
    this.marker.position.set(d[0], d[1], d[2]);
    const lo = this.toD(this.bounds.x[0], this.bounds.y[0], this.bounds.z[0]);
    const hi = this.toD(this.bounds.x[1], this.bounds.y[1], this.bounds.z[1]);
    const wx = this.walls.x < 0 ? lo[0] : hi[0], wy = this.walls.y < 0 ? lo[1] : hi[1];
    const pos = [d[0], d[1], d[2], d[0], d[1], lo[2], d[0], d[1], d[2], wx, d[1], d[2], d[0], d[1], d[2], d[0], wy, d[2]];
    this.dropLines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.dropLines.computeLineDistances();
    this.traceGroup.visible = true;
    this.needsRender = true;
  }

  // ---------- snapshot ----------
  snapshot({ scale = 1, transparent = false } = {}) {
    const { w, h } = this.size;
    const max = this.renderer.capabilities.maxTextureSize || 4096;
    const k = Math.max(1, Math.min(scale, Math.floor(max / Math.max(w, h)), 4));
    const pr = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w * k, h * k, false);
    this.lineMats.forEach((m) => m.resolution.set(w * k, h * k));
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    const out = document.createElement('canvas');
    out.width = w * k; out.height = h * k;
    const ctx = out.getContext('2d');
    if (!transparent) {
      const T = this.T;
      const g = ctx.createLinearGradient(0, 0, 0, out.height);
      g.addColorStop(0, T.bg0); g.addColorStop(1, T.bg1);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, out.width, out.height);
    }
    ctx.drawImage(this.canvas, 0, 0);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.lineMats.forEach((m) => m.resolution.set(w, h));
    this.needsRender = true;
    return new Promise((resolve, reject) => {
      out.toBlob((b) => (b ? resolve(b) : reject(new Error('The browser could not encode the PNG'))), 'image/png');
    });
  }

  thumbnail(wid = 360, hei = 225, zoom = 1) {
    this.renderer.render(this.scene, this.camera);
    const c = document.createElement('canvas');
    c.width = wid; c.height = hei;
    const ctx = c.getContext('2d');
    const T = this.T;
    const g = ctx.createLinearGradient(0, 0, 0, hei);
    g.addColorStop(0, T.bg0); g.addColorStop(1, T.bg1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, wid, hei);
    const sw = this.canvas.width, sh = this.canvas.height;
    const ar = wid / hei;
    let cw = sw, ch = sw / ar;
    if (ch > sh) { ch = sh; cw = sh * ar; }
    cw /= zoom; ch /= zoom;
    ctx.drawImage(this.canvas, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, wid, hei);
    return c.toDataURL('image/jpeg', 0.86);
  }
}

function boxEdges(a, b) {
  const [x0, y0, z0] = a, [x1, y1, z1] = b;
  const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const e = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  const out = [];
  e.forEach(([i, j]) => out.push(...c[i], ...c[j]));
  return out;
}
