// Editor model: tools, painting, selection, clipboard, undo/redo. No DOM.
import { ENT_DEFS, entDefaults, entRect, entSize, TILE_DEFS } from './defs.js';
import { LAYERS, cloneLevel, addEnt, resizeLevel } from './level.js';

export class Editor {
  constructor(level) {
    this.level = level;
    this.undoStack = []; this.redoStack = [];
    this.tool = 'pencil';
    this.layer = 'main';
    this.brush = { kind: 'tile', id: 1 };
    this.rectFilled = true;
    this.sel = null; // {x0,y0,x1,y1}
    this.selEnts = []; // entity objects
    this.clip = null;
    this.stroke = null;
    this.listeners = new Set();
    this.rev = 0;
    this.dirty = false;
    this.preview = null; // {cells:[[x,y]...]} for line/rect
    this.floating = null; // dragging selection
    this.pasting = null;
  }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  changed() { this.rev++; this.dirty = true; for (const f of this.listeners) f(); }
  touch() { this.rev++; for (const f of this.listeners) f(); }

  setLevel(level) {
    this.level = level; this.undoStack = []; this.redoStack = []; this.sel = null; this.selEnts = []; this.dirty = false;
    this.stroke = null; this.preview = null; this.floating = null; this.pasting = null; this.touch();
  }
  inBounds(x, y) { return x >= 0 && y >= 0 && x < this.level.w && y < this.level.h; }
  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }

  push(action) {
    this.undoStack.push(action); if (this.undoStack.length > 300) this.undoStack.shift();
    this.redoStack.length = 0; this.changed();
  }
  undo() {
    const a = this.undoStack.pop(); if (!a) return null;
    a.undo(); this.redoStack.push(a); this.pruneSel(); this.changed(); return a.label;
  }
  redo() {
    const a = this.redoStack.pop(); if (!a) return null;
    a.redo(); this.undoStack.push(a); this.pruneSel(); this.changed(); return a.label;
  }
  pruneSel() { this.selEnts = this.selEnts.filter((e) => this.level.ents.includes(e)); }

  // ---- tile primitives -------------------------------------------------
  getTile(layer, x, y) { return this.inBounds(x, y) ? this.level.layers[layer][y * this.level.w + x] : 0; }
  // records into the active stroke map
  setTileRec(map, layer, x, y, id) {
    if (!this.inBounds(x, y)) return;
    const arr = this.level.layers[layer], i = y * this.level.w + x;
    if (arr[i] === id) return;
    const k = layer + ':' + i;
    const rec = map.get(k);
    if (rec) rec.to = id; else map.set(k, { layer, i, from: arr[i], to: id });
    arr[i] = id;
  }
  commitMap(map, label, extra) {
    const recs = [...map.values()].filter((r) => r.from !== r.to);
    const ents = extra || { add: [], remove: [] };
    if (!recs.length && !ents.add.length && !ents.remove.length) return false;
    const lv = this.level;
    const removeIdx = ents.remove.map((e) => ({ e, i: lv.ents.indexOf(e) }));
    this.push({
      label,
      undo: () => {
        for (const r of recs) lv.layers[r.layer][r.i] = r.from;
        for (const e of ents.add) { const i = lv.ents.indexOf(e); if (i >= 0) lv.ents.splice(i, 1); }
        for (const { e, i } of [...removeIdx].sort((a, b) => a.i - b.i)) lv.ents.splice(Math.min(i, lv.ents.length), 0, e);
      },
      redo: () => {
        for (const r of recs) lv.layers[r.layer][r.i] = r.to;
        for (const e of ents.remove) { const i = lv.ents.indexOf(e); if (i >= 0) lv.ents.splice(i, 1); }
        for (const e of ents.add) lv.ents.push(e);
      },
    });
    return true;
  }

  // ---- entity helpers --------------------------------------------------
  entAt(x, y) {
    const ents = this.level.ents;
    for (let i = ents.length - 1; i >= 0; i--) {
      const r = entRect(ents[i]);
      if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return ents[i];
    }
    return null;
  }
  makeEntity(type, x, y, props) {
    const lv = this.level;
    return { id: lv.nextId++, type, x, y, props: { ...entDefaults(type), ...(props || {}) } };
  }
  // place an entity as one undoable action (replaces unique type / same-cell same-type)
  placeEntity(type, x, y, props, rec) {
    if (!this.inBounds(x, y)) return null;
    const lv = this.level;
    const probe = { type, x, y, props: { ...entDefaults(type), ...(props || {}) } };
    const sz = entSize(probe);
    if (x + sz.w > lv.w) probe.x = lv.w - sz.w;
    if (y - sz.h + 1 < 0) probe.y = sz.h - 1;
    const remove = [];
    const d = ENT_DEFS[type];
    for (const e of lv.ents) {
      if (d.unique && e.type === type) remove.push(e);
      else if (e.type === type && e.x === probe.x && e.y === probe.y) remove.push(e);
      else {
        // same-category items shouldn't stack on the same anchor either
        const r1 = entRect(e), r2 = entRect(probe);
        if (ENT_DEFS[e.type].cat === d.cat && d.cat !== 'core' && r1.x0 === r2.x0 && r1.y0 === r2.y0 && sz.w === 1 && entSize(e).w === 1) remove.push(e);
      }
    }
    const ent = this.makeEntity(type, probe.x, probe.y, props);
    if (rec) { rec.add.push(ent); rec.remove.push(...remove.filter((e) => !rec.remove.includes(e))); for (const e of remove) { const i = lv.ents.indexOf(e); if (i >= 0) lv.ents.splice(i, 1); } lv.ents.push(ent); return ent; }
    const map = new Map();
    const ex = { add: [ent], remove };
    for (const e of remove) { const i = lv.ents.indexOf(e); if (i >= 0) lv.ents.splice(i, 1); }
    lv.ents.push(ent);
    this.commitMap(map, 'Place ' + ENT_DEFS[type].label, ex);
    return ent;
  }
  removeEntities(list, label = 'Delete') {
    const lv = this.level;
    const ex = { add: [], remove: list.filter((e) => lv.ents.includes(e)) };
    if (!ex.remove.length) return;
    // record indices before removing
    const idx = ex.remove.map((e) => lv.ents.indexOf(e));
    for (const e of ex.remove) lv.ents.splice(lv.ents.indexOf(e), 1);
    const removeIdx = ex.remove.map((e, k) => ({ e, i: idx[k] }));
    this.push({
      label,
      undo: () => { for (const { e, i } of [...removeIdx].sort((a, b) => a.i - b.i)) lv.ents.splice(Math.min(i, lv.ents.length), 0, e); },
      redo: () => { for (const e of ex.remove) { const i = lv.ents.indexOf(e); if (i >= 0) lv.ents.splice(i, 1); } },
    });
    this.selEnts = this.selEnts.filter((e) => !ex.remove.includes(e));
  }
  setEntProp(ent, key, value) {
    const old = ent.props[key];
    if (old === value) return;
    ent.props[key] = value;
    this.push({ label: 'Edit ' + key, undo: () => { ent.props[key] = old; }, redo: () => { ent.props[key] = value; } });
  }
  moveEntities(list, dx, dy) {
    const lv = this.level;
    const moves = [];
    for (const e of list) {
      const sz = entSize(e);
      const nx = Math.max(0, Math.min(lv.w - sz.w, e.x + dx)), ny = Math.max(sz.h - 1, Math.min(lv.h - 1, e.y + dy));
      if (nx !== e.x || ny !== e.y) moves.push({ e, ox: e.x, oy: e.y, nx, ny });
    }
    if (!moves.length) return;
    for (const m of moves) { m.e.x = m.nx; m.e.y = m.ny; }
    this.push({ label: 'Move', undo: () => { for (const m of moves) { m.e.x = m.ox; m.e.y = m.oy; } }, redo: () => { for (const m of moves) { m.e.x = m.nx; m.e.y = m.ny; } } });
  }

  // ---- strokes (pencil / eraser) ----------------------------------------
  beginStroke(erase) {
    this.stroke = { map: new Map(), erase, last: null, ents: { add: [], remove: [] }, placed: new Set() };
  }
  strokeTo(x, y) {
    const s = this.stroke; if (!s) return;
    const pts = s.last ? line(s.last[0], s.last[1], x, y) : [[x, y]];
    s.last = [x, y];
    for (const [px, py] of pts) this.applyCell(px, py, s);
    this.touch();
  }
  applyCell(x, y, s) {
    if (!this.inBounds(x, y)) return;
    const lv = this.level;
    if (s.erase) {
      const e = this.entAt(x, y);
      if (e && (this.layer === 'ents' || true)) {
        if (!s.ents.remove.includes(e)) { s.ents.remove.push(e); const i = lv.ents.indexOf(e); if (i >= 0) lv.ents.splice(i, 1); this.selEnts = this.selEnts.filter((q) => q !== e); }
        return;
      }
      if (this.layer !== 'ents') this.setTileRec(s.map, this.layer, x, y, 0);
      return;
    }
    if (this.brush.kind === 'tile') {
      const layer = this.layer === 'ents' ? 'main' : this.layer;
      this.setTileRec(s.map, layer, x, y, this.brush.id);
    } else {
      const key = x + ',' + y;
      if (s.placed.has(key)) return;
      s.placed.add(key);
      this.placeEntity(this.brush.type, x, y, this.brush.props, s.ents);
    }
  }
  endStroke(label) {
    const s = this.stroke; if (!s) return;
    this.stroke = null;
    const ok = this.commitMap(s.map, label || (s.erase ? 'Erase' : 'Paint'), s.ents);
    if (s.ents.add.length === 1 && !s.erase) { this.selEnts = [s.ents.add[0]]; this.sel = null; }
    if (!ok) this.touch(); else this.touch();
  }

  // ---- shapes ------------------------------------------------------------
  shapeCells(tool, x0, y0, x1, y1, filled) {
    if (tool === 'line') return line(x0, y0, x1, y1);
    const out = [];
    const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) if (filled || x === ax || x === bx || y === ay || y === by) out.push([x, y]);
    return out;
  }
  commitShape(cells, erase) {
    const map = new Map(), ents = { add: [], remove: [] };
    const s = { map, erase, ents, placed: new Set() };
    for (const [x, y] of cells) this.applyCell(x, y, s);
    this.commitMap(map, erase ? 'Erase shape' : 'Draw shape', ents);
  }
  floodFill(x, y) {
    if (!this.inBounds(x, y) || this.brush.kind !== 'tile') return;
    const layer = this.layer === 'ents' ? 'main' : this.layer;
    const lv = this.level, arr = lv.layers[layer];
    const target = arr[y * lv.w + x], nv = this.brush.id;
    if (target === nv) return;
    const map = new Map();
    const stack = [[x, y]]; let n = 0;
    const seen = new Uint8Array(lv.w * lv.h);
    while (stack.length && n < 40000) {
      const [cx, cy] = stack.pop();
      if (!this.inBounds(cx, cy)) continue;
      const i = cy * lv.w + cx;
      if (seen[i] || arr[i] !== target) continue;
      seen[i] = 1; n++;
      this.setTileRec(map, layer, cx, cy, nv);
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
    this.commitMap(map, 'Fill');
  }

  // ---- selection / clipboard ---------------------------------------------
  selectRect(x0, y0, x1, y1) {
    const lv = this.level;
    const r = { x0: Math.max(0, Math.min(x0, x1)), y0: Math.max(0, Math.min(y0, y1)), x1: Math.min(lv.w - 1, Math.max(x0, x1)), y1: Math.min(lv.h - 1, Math.max(y0, y1)) };
    this.sel = r;
    this.selEnts = lv.ents.filter((e) => { const q = entRect(e); return q.x0 >= r.x0 && q.x1 <= r.x1 && q.y0 >= r.y0 && q.y1 <= r.y1; });
    this.touch();
  }
  clearSel() { this.sel = null; this.selEnts = []; this.touch(); }
  captureRegion(r) {
    const lv = this.level, w = r.x1 - r.x0 + 1, h = r.y1 - r.y0 + 1;
    const tiles = {};
    for (const L of LAYERS) {
      const a = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = lv.layers[L][(r.y0 + y) * lv.w + r.x0 + x];
      tiles[L] = a;
    }
    const ents = lv.ents.filter((e) => { const q = entRect(e); return q.x0 >= r.x0 && q.x1 <= r.x1 && q.y0 >= r.y0 && q.y1 <= r.y1; })
      .map((e) => ({ type: e.type, dx: e.x - r.x0, dy: e.y - r.y0, props: { ...e.props } }));
    return { w, h, tiles, ents };
  }
  copy() { if (!this.sel) return false; this.clip = this.captureRegion(this.sel); return true; }
  cut() { if (!this.copy()) return false; this.deleteSelection('Cut'); return true; }
  deleteSelection(label = 'Delete') {
    const r = this.sel;
    const map = new Map(), ents = { add: [], remove: [] };
    if (r) {
      for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) for (const L of LAYERS) this.setTileRec(map, L, x, y, 0);
      for (const e of this.level.ents.filter((e) => { const q = entRect(e); return q.x0 >= r.x0 && q.x1 <= r.x1 && q.y0 >= r.y0 && q.y1 <= r.y1; })) {
        if (e.type === 'start') continue; // never delete the only start via region delete
        ents.remove.push(e);
      }
    } else if (this.selEnts.length) {
      for (const e of this.selEnts) if (e.type !== 'start') ents.remove.push(e);
    }
    for (const e of ents.remove) { const i = this.level.ents.indexOf(e); if (i >= 0) this.level.ents.splice(i, 1); }
    this.selEnts = [];
    this.commitMap(map, label, ents);
    this.touch();
  }
  // stamp a buffer at (ox,oy); if clearSrc given, clears it first (move)
  stamp(buf, ox, oy, clearSrc, label = 'Paste') {
    const lv = this.level;
    const map = new Map(), ents = { add: [], remove: [] };
    if (clearSrc) {
      for (let y = clearSrc.y0; y <= clearSrc.y1; y++) for (let x = clearSrc.x0; x <= clearSrc.x1; x++) for (const L of LAYERS) this.setTileRec(map, L, x, y, 0);
      for (const e of lv.ents.filter((e) => { const q = entRect(e); return q.x0 >= clearSrc.x0 && q.x1 <= clearSrc.x1 && q.y0 >= clearSrc.y0 && q.y1 <= clearSrc.y1; })) {
        ents.remove.push(e); const i = lv.ents.indexOf(e); if (i >= 0) lv.ents.splice(i, 1);
      }
    }
    for (let y = 0; y < buf.h; y++) for (let x = 0; x < buf.w; x++) for (const L of LAYERS) {
      const v = buf.tiles[L][y * buf.w + x];
      if (v) this.setTileRec(map, L, ox + x, oy + y, v);
    }
    const created = [];
    for (const e of buf.ents) {
      const d = ENT_DEFS[e.type];
      if (d.unique && lv.ents.some((q) => q.type === e.type && !ents.remove.includes(q))) {
        const old = lv.ents.find((q) => q.type === e.type && !ents.remove.includes(q));
        ents.remove.push(old); lv.ents.splice(lv.ents.indexOf(old), 1);
      }
      const nx = ox + e.dx, ny = oy + e.dy;
      if (!this.inBounds(nx, ny)) continue;
      const ne = this.makeEntity(e.type, nx, ny, e.props);
      lv.ents.push(ne); ents.add.push(ne); created.push(ne);
    }
    this.commitMap(map, label, ents);
    this.selEnts = created;
    this.sel = { x0: ox, y0: oy, x1: Math.min(lv.w - 1, ox + buf.w - 1), y1: Math.min(lv.h - 1, oy + buf.h - 1) };
    this.touch();
  }

  // ---- level-wide ----------------------------------------------------------
  snapshotFull() { return cloneLevel(this.level); }
  restoreFull(snap) {
    const lv = this.level, c = cloneLevel(snap);
    Object.assign(lv, c);
  }
  applySettings(patch, label = 'Level settings') {
    const lv = this.level;
    const resize = ('w' in patch && patch.w !== lv.w) || ('h' in patch && patch.h !== lv.h);
    const before = this.snapshotFull();
    for (const k of Object.keys(patch)) if (k !== 'w' && k !== 'h' && k !== 'anchorX' && k !== 'anchorY') lv[k] = patch[k];
    if (resize) resizeLevel(lv, patch.w ?? lv.w, patch.h ?? lv.h, patch.anchorX || 'left', patch.anchorY || 'bottom');
    const after = this.snapshotFull();
    const same = JSON.stringify([before.name, before.author, before.theme, before.backdrop, before.parallax, before.timeLimit, before.music, before.gravity, before.w, before.h]) ===
      JSON.stringify([after.name, after.author, after.theme, after.backdrop, after.parallax, after.timeLimit, after.music, after.gravity, after.w, after.h]);
    if (same) { this.touch(); return; }
    this.push({ label, undo: () => this.restoreFull(before), redo: () => this.restoreFull(after) });
    this.selEnts = []; this.sel = null; this.pruneSel();
  }
  clearLayer(layer) {
    const lv = this.level, map = new Map();
    for (let i = 0; i < lv.w * lv.h; i++) if (lv.layers[layer][i]) this.setTileRec(map, layer, i % lv.w, (i / lv.w) | 0, 0);
    this.commitMap(map, 'Clear layer');
  }
}

export function line(x0, y0, x1, y1) {
  const pts = []; let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
  for (let i = 0; i < 4000; i++) {
    pts.push([x0, y0]);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
  return pts;
}
