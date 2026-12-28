// Central application state (Svelte 5 runes in a class). The project is a plain object; `rev` signals changes.
import { initKernel } from './kernel.js';
import { rebuild, disposeResult, bodyStats, meshOf, M4, frameFromFace, isDim, ensureSketchRefs, prepareSketch } from './model.js';
import { makeDemo, DEMOS } from './demos.js';
import { newProject, uid } from './builder.js';
import { saveFile, openFile, fsaStatus } from './io.js';
import * as EX from './export.js';
import { sketchCurves } from './sketchgeom.js';

const AUTOSAVE = 'penguin-cad/autosave-v1';
const jsonReplacer = (k, v) => (k[0] === '_' ? undefined : v);

class App {
  _p = $state(newProject());
  rev = $state(0);
  result = $state.raw(null);
  resultRev = $state(0);
  ready = $state(false);
  kernelError = $state('');
  building = $state(false);
  buildMs = $state(0);
  selId = $state(null);
  mode = $state('model');
  sketchId = $state(null);
  rollback = $state(null);
  toasts = $state([]);
  showStart = $state(true);
  dirty = $state(false);
  fileName = $state('');
  pick = $state(null); // {kind:'face'|'edges'|'measure', ...}
  section = $state({ on: false, axis: 'Z', offset: 0, flip: false });
  viewOpts = $state({ ortho: false, edges: true, wire: false, sketches: true, grid: true });
  undoN = $state(0);
  redoN = $state(0);
  dialog = $state(null);
  sketchView = $state.raw({ cx: 0, cy: 0, scale: 4, w: 800, h: 600 });
  sketchRef = $state.raw([]);
  stats = $state.raw(null);
  leftTab = $state('features');
  measure = $state.raw({ pts: [], text: '' });
  viewCmd = $state.raw(null); // {name, t}
  fsa = fsaStatus();
  sketchTool = $state('select');
  sketchSel = $state([]);
  snapOn = $state(true);
  autoCon = $state(true);
  showConstraints = $state(true);
  polySides = $state(6);
  cornerR = $state(6);
  filletR = $state(3);
  dimMode = $state('auto');
  solveInfo = $state.raw(null);

  _undo = [];
  _redo = [];
  _lastKey = null;
  _lastT = 0;
  _rbTimer = null;
  _asTimer = null;
  _handle = null;
  _warnedAutosave = false;

  get project() { this.rev; return this._p; }
  get features() { this.rev; return this._p.features; }
  get params() { this.rev; return this._p.params; }
  get scope() { this.resultRev; return this.result ? this.result.scope : {}; }
  get demos() { return DEMOS; }

  featureById(id) { return this._p.features.find((f) => f.id === id) || null; }
  featureIndex(id) { return this._p.features.findIndex((f) => f.id === id); }
  get selected() { this.rev; return this.selId ? this.featureById(this.selId) : null; }
  get sketch() { this.rev; return this.sketchId ? this.featureById(this.sketchId) : null; }
  statusOf(id) { this.resultRev; return this.result?.status[id] || null; }
  sketchInfo(id) { this.resultRev; return this.result?.sk[id] || null; }

  // ---------- init ----------
  async init() {
    try { this.hasAutosave = !!localStorage.getItem(AUTOSAVE); } catch { /* storage unavailable */ }
    try {
      await initKernel();
      this.ready = true;
    } catch (e) {
      console.error(e);
      this.kernelError = (e && e.message) || String(e);
      this.toast('Could not load the solid kernel (WebAssembly): ' + this.kernelError, 'error', 20000);
      return;
    }
    let restored = false;
    try {
      const s = localStorage.getItem(AUTOSAVE);
      if (s) {
        this.hasAutosave = true;
      }
    } catch { /* storage unavailable */ }
    this.doRebuild();
    return restored;
  }
  hasAutosave = $state(false);
  continueAutosave() {
    try {
      const s = localStorage.getItem(AUTOSAVE);
      if (!s) return false;
      this.loadProject(JSON.parse(s), 'autosave');
      this.showStart = false;
      return true;
    } catch (e) {
      this.toast('Could not restore the autosave: ' + e.message, 'error');
      return false;
    }
  }

  // ---------- toasts ----------
  toast(msg, kind = 'info', ms = 4200) {
    const id = Math.random().toString(36).slice(2);
    this.toasts = [...this.toasts, { id, msg, kind }];
    if (kind === 'error') console.warn('[toast]', msg);
    setTimeout(() => { this.toasts = this.toasts.filter((t) => t.id !== id); }, kind === 'error' ? Math.max(ms, 9000) : ms);
  }

  // ---------- undo/redo ----------
  _snap() { return JSON.stringify(this._p, jsonReplacer); }
  pushUndo() {
    this._undo.push(this._snap());
    if (this._undo.length > 200) this._undo.shift();
    this._redo = [];
    this.undoN = this._undo.length;
    this.redoN = 0;
  }
  edit(key, fn) {
    const now = performance.now();
    if (!(key && key === this._lastKey && now - this._lastT < 1500)) this.pushUndo();
    this._lastKey = key;
    this._lastT = now;
    fn(this._p);
    this.touch();
  }
  commit(fn) {
    this.pushUndo();
    this._lastKey = null;
    fn(this._p);
    this.touch();
  }
  touch({ rebuild: rb = true, delay = 60 } = {}) {
    this.rev++;
    this.dirty = true;
    if (rb) this.scheduleRebuild(delay);
    this._autosaveSoon();
  }
  _restore(s) {
    this._p = JSON.parse(s);
    for (const f of this._p.features) if (f.type === 'sketch') ensureSketchRefs(f);
    if (this.mode === 'sketch' && !this.sketch) this.exitSketch();
    if (this.selId && !this.featureById(this.selId)) this.selId = null;
    this.rev++;
    this.dirty = true;
    this.doRebuild();
    this._autosaveSoon();
  }
  undo() {
    if (!this._undo.length) { this.toast('Nothing to undo'); return; }
    this._redo.push(this._snap());
    this._restore(this._undo.pop());
    this.undoN = this._undo.length; this.redoN = this._redo.length;
    this._lastKey = null;
  }
  redo() {
    if (!this._redo.length) { this.toast('Nothing to redo'); return; }
    this._undo.push(this._snap());
    this._restore(this._redo.pop());
    this.undoN = this._undo.length; this.redoN = this._redo.length;
    this._lastKey = null;
  }

  // ---------- rebuild ----------
  scheduleRebuild(delay = 60) {
    clearTimeout(this._rbTimer);
    this._rbTimer = setTimeout(() => this.doRebuild(), delay);
  }
  doRebuild() {
    clearTimeout(this._rbTimer);
    if (!this.ready) return;
    this.building = true;
    let rb = this.rollback;
    if (this.mode === 'sketch' && this.sketchId) rb = this.featureIndex(this.sketchId) + 1;
    else if (this.pick && this.pick.kind === 'edges') rb = Math.max(0, this.featureIndex(this.pick.featId));
    let res;
    try {
      res = rebuild(this._p, { rollback: rb ?? undefined });
    } catch (e) {
      console.error(e);
      this.toast('Rebuild failed: ' + (e.message || e), 'error');
      this.building = false;
      return;
    }
    const old = this.result;
    this.result = res;
    this.buildMs = res.ms;
    try { this.stats = bodyStats(res); } catch { this.stats = null; }
    if (this.mode === 'sketch') { this._computeSketchRef(res); this.solveInfo = res.sk[this.sketchId]?.solve || null; }
    this.resultRev++;
    this.building = false;
    if (old) setTimeout(() => disposeResult(old), 250);
  }
  _computeSketchRef(res) {
    const info = res.sk[this.sketchId];
    const out = [];
    if (info) {
      const f = info.frame;
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const inv = [f.x[0], f.y[0], f.n[0], 0, f.x[1], f.y[1], f.n[1], 0, f.x[2], f.y[2], f.n[2], 0, -dot(f.x, f.o), -dot(f.y, f.o), -dot(f.n, f.o), 1];
      for (const b of res.bodies) {
        try {
          const t = b.m.transform(inv);
          const cs = t.slice(0);
          for (const poly of cs.toPolygons()) out.push(poly.map((p) => [p[0], p[1]]));
          cs.delete(); t.delete();
        } catch (e) { console.warn('sketch ref', e); }
      }
    }
    this.sketchRef = out;
  }

  // ---------- project lifecycle ----------
  loadProject(obj, name = '', handle = null) {
    if (!obj || obj.app !== 'penguin-cad' || !Array.isArray(obj.features)) throw new Error('Not a Penguin CAD project file');
    obj.params = obj.params || [];
    for (const f of obj.features) if (f.type === 'sketch') ensureSketchRefs(f);
    this._p = obj;
    this._undo = []; this._redo = [];
    this.undoN = 0; this.redoN = 0;
    this.selId = null; this.mode = 'sketch' === this.mode ? 'model' : this.mode; this.sketchId = null; this.mode = 'model';
    this.rollback = null; this.pick = null;
    this.section = { ...this.section, on: false };
    this.measure = { pts: [], text: '' };
    this.fileName = name;
    this._handle = handle;
    this.dirty = false;
    this.rev++;
    this.doRebuild();
    this.viewCmd = { name: 'fit', t: performance.now() };
    this.showStart = false;
  }
  newProject() {
    this.loadProject(newProject('Untitled'), '');
    this.toast('New empty project. Start with Sketch ▸ a plane.');
  }
  loadDemo(id) {
    const p = makeDemo(id);
    this.loadProject(p, '');
    this.viewCmd = { name: 'iso', t: performance.now() };
    this.toast(`Opened demo “${p.name}”. Try changing a value in the Parameters tab.`);
  }
  async saveProject(saveAs = false) {
    const data = JSON.stringify(this._p, jsonReplacer, 1);
    const base = (this._p.name || 'project').replace(/[^\w\- ]+/g, '').trim() || 'project';
    try {
      const r = await saveFile(base + '.pcad', data, 'application/json', {
        handle: saveAs ? null : this._handle,
        forcePicker: saveAs,
        types: [{ description: 'Penguin CAD project', accept: { 'application/json': ['.pcad'] } }],
      });
      if (!r) return;
      this._handle = r.handle || null;
      this.fileName = r.name;
      this.dirty = false;
      if (r.method === 'download') this.toast(`Saved “${r.name}” to your Downloads. ${this.fsa.ok ? '' : this.fsa.reason}`, 'info', 7000);
      else this.toast(`Saved “${r.name}”.`);
    } catch (e) {
      this.toast('Save failed: ' + (e.message || e), 'error');
    }
  }
  async openProject() {
    try {
      const r = await openFile();
      if (!r) return;
      this.loadProject(JSON.parse(r.text), r.name, r.handle || null);
      this.toast(`Opened “${r.name}”.`);
    } catch (e) {
      this.toast('Could not open that file: ' + (e.message || e), 'error');
    }
  }
  loadFromText(text, name = 'file') {
    try {
      this.loadProject(JSON.parse(text), name);
      return true;
    } catch (e) {
      this.toast('Could not open that file: ' + e.message, 'error');
      return false;
    }
  }
  _autosaveSoon() {
    clearTimeout(this._asTimer);
    this._asTimer = setTimeout(() => {
      try {
        localStorage.setItem(AUTOSAVE, this._snap());
      } catch (e) {
        if (!this._warnedAutosave) {
          this._warnedAutosave = true;
          this.toast('Autosave is unavailable in this browser (' + (e.name || 'storage error') + '). Use File ▸ Save.', 'error');
        }
      }
    }, 800);
  }

  // ---------- exports ----------
  _meshes() {
    if (!this.result || !this.result.bodies.length) return [];
    return this.result.bodies.map((b) => ({ ...meshOf(b.m), name: b.name || b.id }));
  }
  async exportModel(kind) {
    const meshes = this._meshes();
    if (!meshes.length) { this.toast('Nothing to export: the model has no solid body yet.', 'error'); return; }
    const name = (this._p.name || 'model').replace(/[^\w\- ]+/g, '').trim() || 'model';
    try {
      let data, ext, mime;
      if (kind === 'stl') { data = EX.exportSTL(meshes, { binary: true, name }); ext = 'stl'; mime = 'model/stl'; }
      else if (kind === 'obj') { data = EX.exportOBJ(meshes, { name }); ext = 'obj'; mime = 'text/plain'; }
      else { data = EX.exportSTEP(meshes, { name }); ext = 'step'; mime = 'application/step'; }
      const r = await saveFile(`${name}.${ext}`, data, mime, { forcePicker: true, types: [{ description: ext.toUpperCase(), accept: { [mime]: ['.' + ext] } }] });
      if (r) this.toast(`Exported ${r.name} (${meshes.reduce((s, m) => s + m.indices.length / 3, 0)} triangles${kind === 'step' ? ', faceted B-rep' : ''}).`);
    } catch (e) {
      this.toast('Export failed: ' + (e.message || e), 'error');
    }
  }
  currentSketchFeature() {
    if (this.sketch) return this.sketch;
    const s = this.selected;
    if (s && s.type === 'sketch') return s;
    const all = this._p.features.filter((f) => f.type === 'sketch');
    return all[all.length - 1] || null;
  }
  async exportSketch(kind) {
    const sk = this.currentSketchFeature();
    if (!sk) { this.toast('Select or create a sketch to export it as SVG/DXF.', 'error'); return; }
    const curves = sketchCurves(sk, { construction: true });
    if (!curves.length) { this.toast('This sketch is empty.', 'error'); return; }
    const name = (sk.name || 'sketch').replace(/[^\w\- ]+/g, '').trim() || 'sketch';
    try {
      const data = kind === 'svg' ? EX.curvesToSVG(curves, { title: sk.name }) : EX.curvesToDXF(curves);
      const mime = kind === 'svg' ? 'image/svg+xml' : 'application/dxf';
      const r = await saveFile(`${name}.${kind}`, data, mime, { forcePicker: true, types: [{ description: kind.toUpperCase(), accept: { [mime]: ['.' + kind] } }] });
      if (r) this.toast(`Exported sketch “${sk.name}” as ${r.name}.`);
    } catch (e) {
      this.toast('Export failed: ' + (e.message || e), 'error');
    }
  }

  // ---------- features ----------
  nextName(prefix) {
    const n = this._p.features.filter((f) => (f.name || '').startsWith(prefix)).length + 1;
    return `${prefix} ${n}`;
  }
  addFeature(f, { select = true } = {}) {
    this.commit((p) => {
      if (this.rollback != null) { p.features.splice(this.rollback, 0, f); this.rollback += 1; }
      else p.features.push(f);
    });
    if (select) this.selId = f.id;
    return f;
  }
  addSketch(plane) {
    const f = { id: uid('sk'), type: 'sketch', name: this.nextName('Sketch'), plane, entities: [], constraints: [] };
    ensureSketchRefs(f);
    this.addFeature(f);
    this.enterSketch(f.id);
    return f;
  }
  addSketchOnStd(name) { return this.addSketch({ kind: 'std', name, offset: '0' }); }
  addSketchOnFace(face) {
    const frame = frameFromFace(face.normal, face.centroid);
    return this.addSketch({ kind: 'face', frame, attach: { n: face.normal.slice(), c: face.centroid.slice() }, offset: '0' });
  }
  startSketchOnFace() {
    this.pick = { kind: 'face', hint: 'Click a flat face of the model to sketch on it (Esc to cancel)', cb: (face) => { this.pick = null; this.addSketchOnFace(face); } };
  }
  enterSketch(id) {
    this.mode = 'sketch';
    this.sketchId = id;
    this.selId = id;
    this.pick = null;
    this.doRebuild();
  }
  exitSketch() {
    if (this.mode !== 'sketch') return;
    this.mode = 'model';
    this.sketchId = null;
    this.sketchRef = [];
    this.doRebuild();
  }
  profileSketchCandidate() {
    const s = this.selected;
    if (s && s.type === 'sketch') return s;
    const used = new Set(this._p.features.filter((f) => f.sketch).map((f) => f.sketch));
    const sketches = this._p.features.filter((f) => f.type === 'sketch');
    return [...sketches].reverse().find((f) => !used.has(f.id)) || sketches[sketches.length - 1] || null;
  }
  addExtrude(op = null) {
    const sk = this.profileSketchCandidate();
    if (!sk) { this.toast('Create a sketch with a closed profile first (Sketch menu).', 'error'); return; }
    const hasBody = (this.result?.bodies.length || 0) > 0;
    const o = op || (hasBody ? 'join' : 'new');
    const f = {
      id: uid('ex'), type: 'extrude', name: this.nextName(o === 'cut' ? 'Cut' : 'Extrude'), sketch: sk.id, regions: 'all',
      dist: '10', dist2: '0', mode: 'one', reverse: false, taper: '0', op: o, target: 'all',
    };
    this.addFeature(f);
  }
  addRevolve(op = null) {
    const sk = this.profileSketchCandidate();
    if (!sk) { this.toast('Create a sketch with a closed profile first (Sketch menu).', 'error'); return; }
    const hasBody = (this.result?.bodies.length || 0) > 0;
    const f = { id: uid('rv'), type: 'revolve', name: this.nextName('Revolve'), sketch: sk.id, regions: 'all', axis: 'AY', angle: '360', reverse: false, op: op || (hasBody ? 'join' : 'new'), target: 'all' };
    this.addFeature(f);
  }
  addFillet(mode = 'fillet') {
    if (!this.result?.bodies.length) { this.toast('Create a solid first.', 'error'); return; }
    const f = { id: uid('fi'), type: 'fillet', name: this.nextName(mode === 'chamfer' ? 'Chamfer' : 'Fillet'), target: 'all', mode, size: '1', edges: [] };
    this.addFeature(f);
    this.beginEdgePick(f.id);
  }
  beginEdgePick(featId) {
    this.pick = { kind: 'edges', featId, hint: 'Click edges to add/remove them. Edges are shown before this feature is applied. Done to finish.' };
    this.doRebuild();
  }
  toggleEdge(featId, ref) {
    this.edit('edge' + featId, (p) => {
      const f = p.features.find((x) => x.id === featId);
      if (!f) return;
      const i = f.edges.findIndex((e) => Math.hypot(e.p[0] - ref.p[0], e.p[1] - ref.p[1], e.p[2] - ref.p[2]) < 0.05 && Math.abs(e.len - ref.len) < 0.05);
      if (i >= 0) f.edges.splice(i, 1); else f.edges.push(ref);
    });
  }
  geometryFeatures() {
    return this._p.features.filter((f) => (f.type === 'extrude' || f.type === 'revolve') && !f.suppressed);
  }
  addPattern(kind = 'linear') {
    const src = this.geometryFeatures().slice(-1)[0];
    if (!src) { this.toast('Pattern needs an extrude/revolve feature to repeat.', 'error'); return; }
    const f = { id: uid('pa'), type: 'pattern', name: this.nextName(kind === 'linear' ? 'Linear pattern' : 'Circular pattern'), kind, source: src.id, dir: kind === 'linear' ? 'X' : 'Z', count: '3', spacing: '20', count2: '1', spacing2: '20', dir2: 'Y', cx: '0', cy: '0', cz: '0', angle: '360' };
    this.addFeature(f);
  }
  addMirror() {
    const src = this.geometryFeatures().slice(-1)[0];
    if (!src && !this.result?.bodies.length) { this.toast('Create a solid first.', 'error'); return; }
    const f = { id: uid('mi'), type: 'mirror', name: this.nextName('Mirror'), source: src ? src.id : 'body', plane: 'YZ', offset: '0', target: 'all' };
    this.addFeature(f);
  }
  addMove() {
    if (!this.result?.bodies.length) { this.toast('Create a solid first.', 'error'); return; }
    const f = { id: uid('mv'), type: 'move', name: this.nextName('Move body'), target: this.result.bodies[this.result.bodies.length - 1].id, tx: '0', ty: '0', tz: '20', rx: '0', ry: '0', rz: '0' };
    this.addFeature(f);
  }
  deleteFeature(id) {
    const f = this.featureById(id);
    if (!f) return;
    const dependents = this._p.features.filter((x) => x.sketch === id || x.source === id);
    this.commit((p) => {
      p.features = p.features.filter((x) => x.id !== id);
    });
    if (this.selId === id) this.selId = null;
    if (this.sketchId === id) this.exitSketch();
    if (this.rollback != null) this.rollback = Math.min(this.rollback, this._p.features.length);
    if (dependents.length) this.toast(`Deleted “${f.name}”. ${dependents.length} later feature(s) referenced it and now show an error.`, 'info', 6000);
  }
  toggleSuppress(id) {
    this.commit((p) => { const f = p.features.find((x) => x.id === id); if (f) f.suppressed = !f.suppressed; });
  }
  toggleHide(id) {
    this.edit('hide' + id, (p) => { const f = p.features.find((x) => x.id === id); if (f) f.hidden = !f.hidden; });
  }
  moveFeature(id, dir) {
    const i = this.featureIndex(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= this._p.features.length) return;
    this.commit((p) => { const [f] = p.features.splice(i, 1); p.features.splice(j, 0, f); });
  }
  duplicateFeature(id) {
    const f = this.featureById(id);
    if (!f || f.type === 'sketch') { this.toast('Only non-sketch features can be duplicated.'); return; }
    const c = JSON.parse(JSON.stringify(f, jsonReplacer));
    c.id = uid(f.type.slice(0, 2));
    c.name = f.name + ' copy';
    this.addFeature(c);
  }
  setRollback(idx) {
    this.rollback = idx;
    this.doRebuild();
  }
  rename(id, name) {
    this.edit('rename' + id, (p) => { const f = p.features.find((x) => x.id === id); if (f && name.trim()) f.name = name.trim(); });
  }

  // ---------- parameters ----------
  addParam() {
    this.commit((p) => {
      let n = 1;
      while (p.params.some((x) => x.name === 'p' + n)) n++;
      p.params.push({ name: 'p' + n, expr: '10', note: '' });
    });
  }
  deleteParam(i) { this.commit((p) => { p.params.splice(i, 1); }); }

  // ---------- views / misc ----------
  toggleMeasure() {
    if (this.pick?.kind === 'measure') { this.cancelPick(); this.measure = { pts: [], text: '' }; return; }
    this.measure = { pts: [], text: '' };
    this.pick = { kind: 'measure', mode: 'point', hint: 'Click two points (vertices snap) to measure' };
  }
  toggleSection() {
    const on = !this.section.on;
    let offset = this.section.offset;
    if (on && this.stats) { const i = { X: 0, Y: 1, Z: 2 }[this.section.axis]; offset = +((this.stats.min[i] + this.stats.max[i]) / 2).toFixed(2); }
    this.section = { ...this.section, on, offset };
  }
  view(name) { this.viewCmd = { name, t: performance.now() }; }
  cancelPick() {
    if (!this.pick) return;
    const wasEdges = this.pick.kind === 'edges';
    this.pick = null;
    if (wasEdges) this.doRebuild();
  }
  sketchApply(fn, key = null) {
    const sk = this.sketch;
    if (!sk) return;
    this.edit(key, () => { fn(sk); this.solveInfo = prepareSketch(sk, this.scope, []); });
  }
  sketchLive(fn) {
    const sk = this.sketch;
    if (!sk) return;
    const o = fn(sk);
    this.solveInfo = prepareSketch(sk, this.scope, [], o && o.drag ? { drag: o.drag } : undefined);
    this.rev++;
  }
  dimConstraints(sk) { return sk.constraints.filter(isDim); }
  m4 = M4;
}

export const app = new App();
if (typeof window !== 'undefined') window.__app = app;
