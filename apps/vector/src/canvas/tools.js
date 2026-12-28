/**
 * Canvas tools: each tool turns pointer events into document edits (keys are commands: editor/commandlist.js) through the editor store. A tool is
 * {down, move, up, hover, dblclick, cursor}; every handler gets a context `ctx` from the canvas:
 *   ctx.world(e) → {x, y}      pointer in world units          ctx.zoom      current zoom
 *   ctx.hitId(e) → node id     node under the pointer (raw)   ctx.handle(e) overlay handle under the pointer, or null
 *   ctx.lines(exclude)         smart-guide snap lines         ctx.anchorsFor(exclude) anchor points that attract
 */
import {editor} from "../editor/store.svelte.js";
import {rect, ellipse, polygon, star, path as makePath, text as makeText, pt, NONE, solid, linear, artboard as makeArtboard, indexDoc} from "../doc/model.js";
import {translate, scaleAbout, rotateAbout, mul, invert, apply, nodeMatrix, nodeSubpaths, moveAnchor, moveHandle, toPath, nearestOnSubpaths, insertPoint, toggleSmooth, reverseSubpath, localBox, boxesOverlap, isEmptyBox} from "../doc/geom.js";
import {measureText} from "../doc/fonts.js";
import {transformNodes, insertNodes, setProps, locate, parentMatrix, removeNodes, copyNodes, worldBox} from "../editor/commands.js";
import {snapBox, snapPoint, toGrid} from "../editor/snap.js";
import {smoothStroke} from "../doc/paperops.js";
import {produce} from "immer";

const DRAG_START_PX = 3;  // pointer travel before a press becomes a drag, so a click never nudges an object
const SNAP_PX = 6;  // smart guides attract within this many screen pixels
const CLOSE_PX = 8;  // the pen or pencil closes a path when it ends this close to its start (screen pixels)
const DEFAULT_SHAPE = 100;  // a click without a drag makes a shape this size (world units)
const ANGLE_STEP = 15;  // Shift snaps rotation and line angles to multiples of this many degrees
const PENCIL_TOLERANCE_SCALE = 0.75;  // screen pixels of fitting error per step of the pencil's smoothing option

/** Pure function. Distance between two points. Examples: >>> dist({x:0,y:0},{x:3,y:4}) → 5 */
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Pure function. Constrains q around p to the nearest multiple of `step` degrees.
 *
 * Examples:
 *     >>> constrainAngle({x: 0, y: 0}, {x: 10, y: 1}, 45)
 *     {x: 10.05, y: 0}
 */
export function constrainAngle(p, q, step = 45) {
  const a = Math.atan2(q.y - p.y, q.x - p.x), r = dist(p, q);
  const s = Math.round(a / (step * Math.PI / 180)) * step * Math.PI / 180;
  return {x: p.x + r * Math.cos(s), y: p.y + r * Math.sin(s)};
}

/**
 * Pure function. The box from two corners; square with `square`, centred on p with `centred`.
 *
 * Examples:
 *     >>> dragBox({x: 0, y: 0}, {x: 10, y: 4}, true, false)
 *     {x1: 0, y1: 0, x2: 10, y2: 10}
 */
export function dragBox(p, q, square, centred) {
  let dx = q.x - p.x, dy = q.y - p.y;
  if (square) { const s = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * s; dy = Math.sign(dy || 1) * s; }
  if (centred) return {x1: p.x - Math.abs(dx), y1: p.y - Math.abs(dy), x2: p.x + Math.abs(dx), y2: p.y + Math.abs(dy)};
  return {x1: Math.min(p.x, p.x + dx), y1: Math.min(p.y, p.y + dy), x2: Math.max(p.x, p.x + dx), y2: Math.max(p.y, p.y + dy)};
}

/**
 * Query (reads the editor settings). Snaps a world point to guides, anchors and the grid.
 */
function snapped(ctx, p, exclude = []) {
  if (!editor.settings.snap) return {...p, guides: []};
  const r = snapPoint(p, editor.settings.smartGuides ? ctx.lines(exclude) : {xs: [], ys: []}, ctx.anchorsFor(exclude), SNAP_PX / ctx.zoom);
  if (editor.settings.grid && !r.point) {
    const g = editor.settings.gridSize;
    if (!r.guides.some(gd => gd.x1 === gd.x2)) r.x = toGrid(r.x, g);
    if (!r.guides.some(gd => gd.y1 === gd.y2)) r.y = toGrid(r.y, g);
  }
  return r;
}

/** Command. Runs an edit and shows any error in the status bar instead of losing it. */
function attempt(fn) {
  try { fn(); } catch (error) { editor.say(error.message, "error"); throw error; }
}

// ---- Select tool -----------------------------------------------------------------------------------------------

const HANDLE_ANCHOR = {nw: [1, 1], n: [0.5, 1], ne: [0, 1], e: [0, 0.5], se: [0, 0], s: [0.5, 0], sw: [1, 0], w: [1, 0.5]};

const select = {
  cursor: "default",
  drag: null,
  down(ctx, e) {
    const p = ctx.world(e), handle = ctx.handle(e);
    if (handle?.startsWith("resize-") || handle?.startsWith("rotate-")) {
      const box = editor.selectionBox;
      this.drag = {kind: handle.startsWith("resize-") ? "resize" : "rotate", handle: handle.split("-")[1], start: p, box, ids: editor.selection};
      editor.begin();
      return;
    }
    const hit = ctx.hitId(e);
    const id = hit && editor.pickable(hit) ? editor.selectable(hit) : null;
    if (id) {
      if (e.shiftKey) {
        editor.select(editor.selection.includes(id) ? editor.selection.filter(s => s !== id) : [...editor.selection, id]);
        this.drag = null;
        return;
      }
      if (!editor.selection.includes(id)) editor.select([id]);
      this.drag = {kind: "move", start: p, box: editor.selectionBox, ids: editor.selection, dup: e.altKey, moved: false, sx: e.clientX, sy: e.clientY};
      return;
    }
    if (!e.shiftKey) editor.select([]);
    this.drag = {kind: "marquee", start: p, add: e.shiftKey, base: editor.selection};
  },
  move(ctx, e) {
    const d = this.drag;
    if (!d) return;
    let p = ctx.world(e);
    if (d.kind === "marquee") { editor.ui.marquee = {x1: Math.min(d.start.x, p.x), y1: Math.min(d.start.y, p.y), x2: Math.max(d.start.x, p.x), y2: Math.max(d.start.y, p.y)}; return; }
    if (d.kind === "move") {
      if (!d.moved) {
        if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < DRAG_START_PX) return;
        d.moved = true;
        editor.begin();
        if (d.dup) {  // Alt-drag leaves the original in place and drags a copy
          const copies = copyNodes(editor.doc, d.ids);
          const container = editor.index.get(d.ids[0])?.ancestors[0];
          editor.preview(doc => insertNodes(doc, copies, container));
          d.origBase = editor.gestureBase;  // one undo step removes the copies again
          editor.gestureBase = editor.doc;
          d.ids = copies.map(c => c.id);
          editor.selection = d.ids;
        }
      }
      let dx = p.x - d.start.x, dy = p.y - d.start.y;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      let guides = [];
      if (editor.settings.snap) {
        const moved = {x1: d.box.x1 + dx, y1: d.box.y1 + dy, x2: d.box.x2 + dx, y2: d.box.y2 + dy};
        const s = snapBox(moved, editor.settings.smartGuides ? ctx.lines(d.ids) : {xs: [], ys: []}, SNAP_PX / ctx.zoom);
        dx += s.dx; dy += s.dy; guides = s.guides;
        if (editor.settings.grid) {
          const g = editor.settings.gridSize;
          if (!s.dx) dx = toGrid(d.box.x1 + dx, g) - d.box.x1;
          if (!s.dy) dy = toGrid(d.box.y1 + dy, g) - d.box.y1;
        }
      }
      editor.guides = guides;
      editor.preview(doc => transformNodes(doc, d.ids, translate(dx, dy)));
      return;
    }
    if (d.kind === "resize") {
      const [ax, ay] = HANDLE_ANCHOR[d.handle];
      const b = d.box, w = b.x2 - b.x1 || 1, h = b.y2 - b.y1 || 1;
      const anchor = e.altKey ? {x: (b.x1 + b.x2) / 2, y: (b.y1 + b.y2) / 2} : {x: b.x1 + ax * w, y: b.y1 + ay * h};
      const moving = {x: b.x1 + (1 - ax) * w, y: b.y1 + (1 - ay) * h};
      if (editor.settings.snap) { const s = snapped(ctx, p, d.ids); editor.guides = s.guides; p = s; }
      let sx = d.handle === "n" || d.handle === "s" ? 1 : (p.x - anchor.x) / (moving.x - anchor.x);
      let sy = d.handle === "e" || d.handle === "w" ? 1 : (p.y - anchor.y) / (moving.y - anchor.y);
      if (e.shiftKey) {
        const s = ["n", "s"].includes(d.handle) ? sy : ["e", "w"].includes(d.handle) ? sx : (Math.abs(sx) > Math.abs(sy) ? sx : sy);
        sx = Math.sign(sx || 1) * Math.abs(s); sy = Math.sign(sy || 1) * Math.abs(s);
      }
      const MIN_SCALE = 1e-4;  // a zero scale would collapse the shape irreversibly (the matrix could not be inverted)
      if (Math.abs(sx) < MIN_SCALE) sx = MIN_SCALE;
      if (Math.abs(sy) < MIN_SCALE) sy = MIN_SCALE;
      editor.preview(doc => transformNodes(doc, d.ids, scaleAbout(sx, sy, anchor.x, anchor.y)));
      return;
    }
    if (d.kind === "rotate") {
      const c = {x: (d.box.x1 + d.box.x2) / 2, y: (d.box.y1 + d.box.y2) / 2};
      let deg = (Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(d.start.y - c.y, d.start.x - c.x)) * 180 / Math.PI;
      if (e.shiftKey) deg = Math.round(deg / ANGLE_STEP) * ANGLE_STEP;
      editor.ui.cursor = null;
      editor.say(`Rotate ${Math.round(((deg % 360) + 540) % 360 - 180)}°`);
      editor.preview(doc => transformNodes(doc, d.ids, rotateAbout(deg, c.x, c.y)));
    }
  },
  up(ctx) {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.kind === "marquee") {
      const m = editor.ui.marquee;
      editor.ui.marquee = null;
      if (!m) return;
      const picked = ctx.selectableIds().filter(id => { const b = worldBox(editor.index, id); return !isEmptyBox(b) && boxesOverlap(b, m); });
      editor.select(d.add ? [...new Set([...d.base, ...picked])] : picked);
      return;
    }
    if (d.kind === "move" && !d.moved) return;
    if (d.origBase) editor.gestureBase = d.origBase;
    editor.end();
  },
  dblclick(ctx, e) {
    const hit = ctx.hitId(e);
    if (!hit || !editor.pickable(hit)) { editor.scope = null; return; }
    const id = editor.selectable(hit), n = editor.index.get(id)?.node;
    if (n?.type === "group") {  // enter the group: the next level down is now selectable
      editor.scope = id;
      editor.select([editor.selectable(hit)]);
    } else if (n?.type === "text") startTextEdit(id);
    else if (n && nodeSubpaths(n)) { editor.tool = "direct"; editor.select([id]); }
  },
};

// ---- Direct selection ------------------------------------------------------------------------------------------

/** Pure function. Parses an anchor key "id:sub:index". Examples: >>> parseAnchor("a:0:3") → {id: "a", sub: 0, index: 3} */
export const parseAnchor = key => { const [id, sub, index] = key.split(":"); return {id, sub: +sub, index: +index}; };

/** Query. Subpaths of a node for anchor editing (a text on a path edits its guide), or null. */
export function editableSubpaths(n) {
  if (!n) return null;
  if (n.type === "text") return n.onPath?.subpaths ?? null;
  return nodeSubpaths(n);
}

/** Pure function. A node with new subpaths (shapes become paths; text on a path gets a new guide). */
function withSubpaths(n, subpaths) {
  if (n.type === "text") return {...n, onPath: {...n.onPath, subpaths}};
  const p = n.type === "path" ? n : toPath({...n, m: undefined});
  return {...p, subpaths, m: n.type === "path" ? n.m : n.m};
}

/** Query. The full world matrix of a node (ancestors and its own). */
const worldMatrix = id => mul(parentMatrix(editor.index, id), nodeMatrix(editor.index.get(id).node));

/** Pure function. Delta (dx, dy) in world → in the local space of matrix W. */
const localDelta = (W, dx, dy) => { const inv = invert(W); return {x: inv[0] * dx + inv[2] * dy, y: inv[1] * dx + inv[3] * dy}; };

/** Pure function. Updates one node's subpaths with fn(subpaths) inside a document. */
function editSubpaths(doc, id, fn) {
  const n = indexDoc(doc).get(id)?.node;
  if (!n) return doc;
  const subs = editableSubpaths(n);
  const next = withSubpaths(n, fn(subs.map(sp => ({...sp, pts: sp.pts.slice()}))));
  return produce(doc, draft => { const at = locate(draft, id); at.list[at.index] = next; });
}

const direct = {
  cursor: "default",
  drag: null,
  down(ctx, e) {
    const p = ctx.world(e), handle = ctx.handle(e);
    if (handle?.startsWith("anchor:")) {
      const key = handle.slice(7), a = parseAnchor(key);
      if (e.altKey) {  // Alt-drag pulls new symmetric handles out of the anchor
        editor.anchors = [key];
        this.drag = {kind: "pull", a, start: p};
        editor.begin();
        return;
      }
      if (e.shiftKey) editor.anchors = editor.anchors.includes(key) ? editor.anchors.filter(k => k !== key) : [...editor.anchors, key];
      else if (!editor.anchors.includes(key)) editor.anchors = [key];
      this.drag = {kind: "anchors", start: p, moved: false, sx: e.clientX, sy: e.clientY};
      return;
    }
    if (handle?.startsWith("bez:")) {
      const [, id, sub, index, which] = handle.split(":");
      this.drag = {kind: "handle", a: {id, sub: +sub, index: +index}, which, start: p};
      editor.begin();
      return;
    }
    const hit = ctx.hitId(e);
    if (hit && editor.pickable(hit)) {
      if (e.shiftKey) editor.select(editor.selection.includes(hit) ? editor.selection.filter(s => s !== hit) : [...editor.selection, hit]);
      else if (!editor.selection.includes(hit)) editor.select([hit]);
      editor.anchors = [];
      this.drag = {kind: "move", start: p, ids: editor.selection, moved: false, sx: e.clientX, sy: e.clientY, box: editor.selectionBox};
      return;
    }
    this.drag = {kind: "marquee", start: p, add: e.shiftKey};
    if (!e.shiftKey) editor.anchors = [];
  },
  move(ctx, e) {
    const d = this.drag;
    if (!d) return;
    const p = ctx.world(e);
    if (d.kind === "marquee") { editor.ui.marquee = {x1: Math.min(d.start.x, p.x), y1: Math.min(d.start.y, p.y), x2: Math.max(d.start.x, p.x), y2: Math.max(d.start.y, p.y)}; return; }
    if ((d.kind === "anchors" || d.kind === "move") && !d.moved) {
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < DRAG_START_PX) return;
      d.moved = true;
      editor.begin();
    }
    if (d.kind === "move") {
      let dx = p.x - d.start.x, dy = p.y - d.start.y;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      editor.preview(doc => transformNodes(doc, d.ids, translate(dx, dy)));
      return;
    }
    if (d.kind === "anchors") {
      const keys = editor.anchors.map(parseAnchor);
      const first = keys[0];
      const W0 = worldMatrix(first.id);
      const subs0 = editableSubpaths(indexDoc(editor.gestureBase).get(first.id).node);
      const anchorWorld = apply(W0, subs0[first.sub].pts[first.index].x, subs0[first.sub].pts[first.index].y);
      let target = {x: anchorWorld.x + p.x - d.start.x, y: anchorWorld.y + p.y - d.start.y};
      if (e.shiftKey) target = constrainAngle(anchorWorld, target);
      const s = snapped(ctx, target, keys.map(k => k.id));
      editor.guides = s.guides;
      const dx = s.x - anchorWorld.x, dy = s.y - anchorWorld.y;
      editor.preview(doc => {
        let next = doc;
        const byNode = Map.groupBy(keys, k => k.id);
        for (const [id, list] of byNode) {
          const L = localDelta(worldMatrix(id), dx, dy);
          next = editSubpaths(next, id, subs => { for (const k of list) subs[k.sub].pts[k.index] = moveAnchor(subs[k.sub].pts[k.index], L.x, L.y); return subs; });
        }
        return next;
      });
      return;
    }
    if (d.kind === "handle" || d.kind === "pull") {
      const W = worldMatrix(d.a.id), inv = invert(W), local = apply(inv, p.x, p.y);
      editor.preview(doc => editSubpaths(doc, d.a.id, subs => {
        const q = subs[d.a.sub].pts[d.a.index];
        if (d.kind === "pull") {
          subs[d.a.sub].pts[d.a.index] = {...q, ox: local.x, oy: local.y, ix: 2 * q.x - local.x, iy: 2 * q.y - local.y, k: "sym"};
        } else {
          subs[d.a.sub].pts[d.a.index] = moveHandle(q, d.which, local.x, local.y, e.altKey);
        }
        return subs;
      }));
    }
  },
  up(ctx) {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.kind === "marquee") {
      const m = editor.ui.marquee;
      editor.ui.marquee = null;
      if (!m) { if (!d.add) editor.select([]); return; }
      const keys = [], nodes = new Set();
      for (const id of ctx.selectableIds(true)) {
        const n = editor.index.get(id).node, subs = editableSubpaths(n);
        if (!subs) continue;
        const W = worldMatrix(id);
        subs.forEach((sp, si) => sp.pts.forEach((q, i) => {
          const w = apply(W, q.x, q.y);
          if (w.x >= m.x1 && w.x <= m.x2 && w.y >= m.y1 && w.y <= m.y2) { keys.push(`${id}:${si}:${i}`); nodes.add(id); }
        }));
      }
      const sel = d.add ? [...new Set([...editor.selection, ...nodes])] : [...nodes];
      editor.selection = sel;
      editor.anchors = d.add ? [...new Set([...editor.anchors, ...keys])] : keys;
      return;
    }
    if ((d.kind === "anchors" || d.kind === "move") && !d.moved) return;
    editor.end();
  },
  dblclick(ctx, e) {
    const hit = ctx.hitId(e), handle = ctx.handle(e);
    if (handle?.startsWith("anchor:")) {  // double-click an anchor: toggle smooth / corner
      const a = parseAnchor(handle.slice(7));
      attempt(() => editor.edit(doc => editSubpaths(doc, a.id, subs => { subs[a.sub] = toggleSmooth(subs[a.sub], a.index); return subs; })));
      return;
    }
    if (!hit || !editor.selection.includes(hit)) return;
    const n = editor.index.get(hit).node, subs = editableSubpaths(n);
    if (!subs) { if (n.type === "text") startTextEdit(hit); return; }
    const W = worldMatrix(hit), p = ctx.world(e), local = apply(invert(W), p.x, p.y);
    const near = nearestOnSubpaths(subs, local.x, local.y);
    if (near.distance * ctx.zoom > SNAP_PX * 2) return;
    attempt(() => editor.edit(doc => editSubpaths(doc, hit, s => { s[near.subpath] = insertPoint(s[near.subpath], near.segment, near.t); return s; })));
    editor.anchors = [`${hit}:${near.subpath}:${near.segment + 1}`];
  },
};

/**
 * Command. Deletes the selected anchors (direct selection). A subpath left with one point goes; a node left with no
 * subpaths goes. Returns true if anything was deleted.
 */
export function deleteAnchors() {
  if (!editor.anchors.length) return false;
  const keys = editor.anchors.map(parseAnchor);
  editor.edit(doc => {
    let next = doc;
    for (const [id, list] of Map.groupBy(keys, k => k.id)) {
      const n = indexDoc(next).get(id)?.node;
      if (!n) continue;
      const drop = new Set(list.map(k => `${k.sub}:${k.index}`));
      const subs = editableSubpaths(n).map((sp, si) => ({...sp, pts: sp.pts.filter((_, i) => !drop.has(`${si}:${i}`))})).filter(sp => sp.pts.length > 1);
      if (!subs.length) next = removeNodes(next, [id]);
      else next = editSubpaths(next, id, () => subs.map(sp => (sp.pts.length < 3 ? {...sp, closed: false} : sp)));
    }
    return next;
  });
  editor.anchors = [];
  return true;
}

// ---- Pen -------------------------------------------------------------------------------------------------------

/**
 * Pure function. The document with the pen's point applied: appended when the gesture adds it (`d.add`), then given
 * handles when the pointer has been dragged away from where it was pressed. Previews always start from the document
 * at the press, so this adds the point itself rather than relying on an earlier preview.
 *
 * Args:
 *     doc (Document): the document at the start of the gesture
 *     d ({id, sub, index, add, baseLen, start, close}): the gesture
 *     p ({x, y}|null): the pointer when dragging, else null (a plain click)
 *     breakTangent (boolean): Alt: only the outgoing handle moves, the point becomes a corner
 *
 * Returns:
 *     Document
 */
function penPoint(doc, d, p, breakTangent) {
  return setProps(doc, [d.id], node => ({
    ...(d.close ? {fill: editor.style.fill.type === "none" ? node.fill : editor.style.fill} : {}),
    subpaths: node.subpaths.map((q, i) => {
      if (i !== d.sub) return q;
      const pts = q.pts.slice();
      if (d.add && pts.length === d.baseLen) pts.push(pt(d.start.x, d.start.y));
      if (p) {
        const a = pts[d.index], ox = p.x, oy = p.y, ix = 2 * a.x - p.x, iy = 2 * a.y - p.y;
        pts[d.index] = breakTangent ? {...a, ox, oy, k: "corner"} : {...a, ix, iy, ox, oy, k: "sym"};
      }
      return {...q, pts, closed: d.close ? true : q.closed};
    }),
  }));
}

const pen = {
  cursor: "crosshair",
  drag: null,
  down(ctx, e) {
    let p = ctx.world(e);
    const s = snapped(ctx, p);
    editor.guides = s.guides;
    p = {x: s.x, y: s.y};
    const cur = editor.ui.pen;
    if (cur) {
      const n = editor.index.get(cur.id)?.node;
      if (!n) { editor.ui.pen = null; return this.down(ctx, e); }
      const sp = n.subpaths[cur.sub], last = sp.pts[sp.pts.length - 1], first = sp.pts[0];
      if (e.shiftKey) p = constrainAngle(last, p);
      const closing = sp.pts.length > 1 && dist(first, p) * ctx.zoom < CLOSE_PX;  // back on the first anchor: close the path
      this.drag = closing ? {id: cur.id, sub: cur.sub, index: 0, add: false, close: true, start: first} : {id: cur.id, sub: cur.sub, index: sp.pts.length, add: true, baseLen: sp.pts.length, start: p};
      editor.begin();
      editor.preview(doc => penPoint(doc, this.drag, null, false));
      return;
    }
    // Continue an open path from one of its ends.
    const handle = ctx.handle(e);
    if (handle?.startsWith("anchor:")) {
      const a = parseAnchor(handle.slice(7)), n = editor.index.get(a.id)?.node;
      const sp = n?.type === "path" ? n.subpaths[a.sub] : null;
      if (sp && !sp.closed && (a.index === 0 || a.index === sp.pts.length - 1)) {
        if (a.index === 0) editor.edit(doc => setProps(doc, [a.id], node => ({subpaths: node.subpaths.map((q, i) => (i === a.sub ? reverseSubpath(q) : q))})));
        editor.ui.pen = {id: a.id, sub: a.sub};
        editor.select([a.id]);
        return;
      }
    }
    const node = makePath([{closed: false, pts: [pt(p.x, p.y)]}], {fill: NONE, stroke: editor.style.stroke.type === "none" ? solid("#1d2230") : editor.style.stroke, strokeWidth: editor.style.strokeWidth || 1});
    attempt(() => {
      const container = editor.targetContainer();
      editor.edit(doc => insertNodes(doc, [node], container));  // the first anchor is its own undo step; dragging then pulls its handles
    });
    editor.ui.pen = {id: node.id, sub: 0};
    editor.select([node.id]);
    this.drag = {id: node.id, sub: 0, index: 0, add: false, baseLen: 1, start: p};
    editor.begin();
  },
  move(ctx, e) {
    const d = this.drag;
    const p = ctx.world(e);
    if (!d) {
      editor.ui.penHover = editor.ui.pen ? (e.shiftKey ? (() => { const n = editor.index.get(editor.ui.pen.id)?.node; const sp = n?.subpaths[editor.ui.pen.sub]; return sp ? constrainAngle(sp.pts[sp.pts.length - 1], p) : p; })() : p) : null;
      return;
    }
    if (dist(p, d.start) * ctx.zoom < DRAG_START_PX) return;
    // Dragging pulls the new anchor's handles: the out-handle follows the pointer, the in-handle mirrors it (Alt: only out).
    editor.preview(doc => penPoint(doc, d, p, e.altKey));
  },
  up() {
    const d = this.drag;
    this.drag = null;
    editor.end();
    if (d?.close) { editor.ui.pen = null; editor.ui.penHover = null; }
  },
};

/** Command. Ends the pen's current path (a path of a single point is removed). */
export function finishPen() {
  const cur = editor.ui.pen;
  editor.ui.pen = null;
  editor.ui.penHover = null;
  if (!cur) return;
  const n = editor.index.get(cur.id)?.node;
  if (n && n.subpaths.every(sp => sp.pts.length < 2)) editor.edit(doc => removeNodes(doc, [cur.id]));
}

// ---- Pencil ----------------------------------------------------------------------------------------------------

const pencil = {
  cursor: "crosshair",
  points: null,
  down(ctx, e) { this.points = [ctx.world(e)]; editor.ui.pencil = this.points.slice(); },
  move(ctx, e) {
    if (!this.points) return;
    const p = ctx.world(e), last = this.points[this.points.length - 1];
    if (dist(p, last) * ctx.zoom < 1) return;
    this.points.push(p);
    editor.ui.pencil = this.points.slice();
  },
  async up(ctx) {
    const points = this.points;
    this.points = null;
    if (!points || points.length < 2) { editor.ui.pencil = null; return; }
    const closed = points.length > 4 && dist(points[0], points[points.length - 1]) * ctx.zoom < CLOSE_PX;
    const tolerance = Math.max(0.1, editor.options.smoothing * PENCIL_TOLERANCE_SCALE) / ctx.zoom;
    const sp = await smoothStroke(points, tolerance, closed);
    editor.ui.pencil = null;
    const node = makePath([sp], {fill: closed && editor.style.fill.type !== "none" ? editor.style.fill : NONE, stroke: editor.style.stroke.type === "none" ? solid("#1d2230") : editor.style.stroke, strokeWidth: editor.style.strokeWidth || 1, cap: "round", join: "round", name: "Pencil"});
    attempt(() => { const container = editor.targetContainer(); editor.edit(doc => insertNodes(doc, [node], container)); });
    editor.select([node.id]);
  },
};

// ---- Shapes and lines ------------------------------------------------------------------------------------------

/**
 * Near-pure function (new ids). A shape node of the tool's kind filling the box, or from centre c with radius r
 * for polygons and stars.
 */
function shapeFor(tool, b) {
  const style = {fill: editor.style.fill, stroke: editor.style.stroke, strokeWidth: editor.style.strokeWidth};
  const cx = (b.x1 + b.x2) / 2, cy = (b.y1 + b.y2) / 2, w = b.x2 - b.x1, h = b.y2 - b.y1;
  if (tool === "rect") return rect(b.x1, b.y1, w, h, {...style, r: editor.options.cornerRadius});
  if (tool === "ellipse") return ellipse(cx, cy, w / 2, h / 2, style);
  if (tool === "polygon") return polygon(cx, cy, Math.min(w, h) / 2, editor.options.sides, style);
  return star(cx, cy, Math.min(w, h) / 2, editor.options.points, editor.options.inner, style);
}

/** Command (the returned handler object holds drag state and edits the document). Builds the drag-to-draw tool for "rect", "ellipse", "polygon" or "star". */
const shape = tool => ({
  cursor: "crosshair",
  drag: null,
  down(ctx, e) {
    const s = snapped(ctx, ctx.world(e));
    editor.guides = s.guides;
    this.drag = {start: {x: s.x, y: s.y}, id: null, sx: e.clientX, sy: e.clientY};
  },
  move(ctx, e) {
    const d = this.drag;
    if (!d) return;
    if (!d.id && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < DRAG_START_PX) return;
    const s = snapped(ctx, ctx.world(e));
    editor.guides = s.guides;
    const fromCentre = tool === "polygon" || tool === "star" ? !e.altKey : e.altKey;  // polygons and stars grow from their centre
    const b = dragBox(d.start, s, e.shiftKey || tool === "polygon" || tool === "star", fromCentre);
    if (!d.id) {
      attempt(() => {
        d.container = editor.targetContainer();
        editor.begin();
      });
      d.id = true;
    }
    const node = shapeFor(tool, b);
    if (d.nodeId) node.id = d.nodeId; else d.nodeId = node.id;
    editor.preview(doc => insertNodes(doc, [node], d.container));
  },
  up() {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (!d.id) {  // a click: a default-size shape centred on the point
      const half = DEFAULT_SHAPE / 2;
      const node = shapeFor(tool, {x1: d.start.x - half, y1: d.start.y - half, x2: d.start.x + half, y2: d.start.y + half});
      attempt(() => { const container = editor.targetContainer(); editor.edit(doc => insertNodes(doc, [node], container)); });
      editor.select([node.id]);
      return;
    }
    editor.end();
    editor.select([d.nodeId]);
  },
});

const line = {
  cursor: "crosshair",
  drag: null,
  down(ctx, e) { const s = snapped(ctx, ctx.world(e)); this.drag = {start: {x: s.x, y: s.y}, nodeId: null}; },
  move(ctx, e) {
    const d = this.drag;
    if (!d) return;
    let s = snapped(ctx, ctx.world(e));
    editor.guides = s.guides;
    if (e.shiftKey) s = constrainAngle(d.start, s, ANGLE_STEP * 3);
    if (dist(s, d.start) * ctx.zoom < DRAG_START_PX) return;
    if (!d.nodeId) attempt(() => { d.container = editor.targetContainer(); editor.begin(); });
    const node = makePath([{closed: false, pts: [pt(d.start.x, d.start.y), pt(s.x, s.y)]}], {fill: NONE, stroke: editor.style.stroke.type === "none" ? solid("#1d2230") : editor.style.stroke, strokeWidth: editor.style.strokeWidth || 1, name: "Line"});
    if (d.nodeId) node.id = d.nodeId; else d.nodeId = node.id;
    editor.preview(doc => insertNodes(doc, [node], d.container));
  },
  up() {
    const d = this.drag;
    this.drag = null;
    if (!d?.nodeId) return;
    editor.end();
    editor.select([d.nodeId]);
  },
};

// ---- Text ------------------------------------------------------------------------------------------------------

/** Command. Starts typing into a text node. */
export function startTextEdit(id) {
  editor.select([id]);
  editor.editingText = id;
}

const textTool = {
  cursor: "text",
  down(ctx, e) {
    const hit = ctx.hitId(e);
    const n = hit && editor.pickable(hit) ? editor.index.get(hit).node : null;
    if (n?.type === "text") { startTextEdit(hit); return; }
    const p = ctx.world(e);
    const style = {font: editor.options.font, size: editor.options.size, fill: editor.style.fill.type === "none" ? solid("#1d2230") : editor.style.fill, stroke: NONE, strokeWidth: 0};
    if (n && nodeSubpaths(n) && (e.altKey || n.fill?.type === "none")) {  // on an unfilled path (or Alt on any shape): text on the path
      const guide = nodeSubpaths(n).map(sp => ({...sp, pts: sp.pts.map(q => ({...q}))}));
      const t = makeText(0, 0, "Text on a path", {...style, onPath: {subpaths: guide, offset: 0}, m: n.m, size: Math.max(12, editor.options.size / 2)});
      const container = editor.index.get(hit).ancestors.at(-1);
      editor.edit(doc => {
        const at = locate(doc, hit);
        return insertNodes(removeNodes(doc, [hit]), [t], container, at.index);
      });
      startTextEdit(t.id);
      return;
    }
    const t = makeText(p.x, p.y, "", style);
    // Same key as the typing (see TextEdit): creating the text and typing into it is one undo step, so undo never leaves an empty text object behind.
    attempt(() => { const container = editor.targetContainer(); editor.edit(doc => insertNodes(doc, [t], container), "text:" + t.id); });
    startTextEdit(t.id);
  },
};

// ---- Gradient --------------------------------------------------------------------------------------------------

/** Query. The world matrix and local box of a node, for mapping gradient fractions to world points. */
export function gradientFrame(id) {
  const n = editor.index.get(id)?.node;
  if (!n) return null;
  const b = localBox(n, measureText);
  if (isEmptyBox(b)) return null;
  const W = worldMatrix(id);
  const w = Math.max(b.x2 - b.x1, 1e-6), h = Math.max(b.y2 - b.y1, 1e-6);
  return {
    toWorld: (fx, fy) => apply(W, b.x1 + fx * w, b.y1 + fy * h),
    toFrac: (x, y) => { const l = apply(invert(W), x, y); return {x: (l.x - b.x1) / w, y: (l.y - b.y1) / h}; },
  };
}

/** Pure function. Rounds a gradient fraction for storage. */
const frac = v => Math.round(v * 1e4) / 1e4;

const gradient = {
  cursor: "crosshair",
  drag: null,
  down(ctx, e) {
    const handle = ctx.handle(e);
    const id = editor.selection[0];
    if (handle?.startsWith("grad:") && id) {
      this.drag = {id, part: handle.split(":")[1], frame: gradientFrame(id)};
      editor.begin();
      return;
    }
    const hit = ctx.hitId(e);
    const target = hit && editor.pickable(hit) ? editor.selectable(hit) : id;
    if (!target) return;
    const n = editor.index.get(target).node;
    if (n.type === "group") { editor.say("Gradients apply to shapes, paths and text: select one inside the group.", "error"); return; }
    editor.select([target]);
    const frame = gradientFrame(target);
    if (!frame) return;
    const f = frame.toFrac(...Object.values(ctx.world(e)));
    const base = n.fill?.stops ? n.fill : linear([n.fill?.color ?? "#4d9de0", "#ffffff"], 0);
    editor.begin();
    this.drag = {id: target, part: "new", frame, start: f, base};
  },
  move(ctx, e) {
    const d = this.drag;
    if (!d) return;
    const p = ctx.world(e), f = d.frame.toFrac(p.x, p.y);
    editor.preview(doc => setProps(doc, [d.id], n => {
      const g = d.part === "new" ? d.base : n.fill;
      if (g.type === "radial") {
        if (d.part === "new" || d.part === "c") {
          if (d.part === "new") return {fill: {...g, cx: frac(d.start.x), cy: frac(d.start.y), fx: frac(d.start.x), fy: frac(d.start.y), r: frac(Math.max(0.01, Math.hypot(f.x - d.start.x, f.y - d.start.y)))}};
          return {fill: {...g, cx: frac(f.x), cy: frac(f.y), fx: frac(f.x), fy: frac(f.y)}};
        }
        return {fill: {...g, r: frac(Math.max(0.01, Math.hypot(f.x - g.cx, f.y - g.cy)))}};
      }
      if (d.part === "new") return {fill: {...g, x1: frac(d.start.x), y1: frac(d.start.y), x2: frac(f.x), y2: frac(f.y)}};
      if (d.part === "a") return {fill: {...g, x1: frac(f.x), y1: frac(f.y)}};
      return {fill: {...g, x2: frac(f.x), y2: frac(f.y)}};
    }));
  },
  up() { this.drag = null; editor.end(); },
};

// ---- Eyedropper ------------------------------------------------------------------------------------------------

const STYLE_KEYS = ["fill", "stroke", "strokeWidth", "dash", "cap", "join", "miter", "markerStart", "markerEnd", "opacity", "blend", "shadow", "blur"];
const TEXT_KEYS = ["font", "size", "weight", "italic", "spacing", "leading"];

const eyedropper = {
  cursor: "copy",
  down(ctx, e) {
    const hit = ctx.hitId(e);
    if (!hit) return;
    const src = editor.index.get(hit).node;
    const picked = Object.fromEntries(STYLE_KEYS.filter(k => k in src).map(k => [k, src[k]]));
    if (!editor.selection.length) {
      editor.style = {fill: src.fill ?? editor.style.fill, stroke: src.stroke ?? editor.style.stroke, strokeWidth: src.strokeWidth ?? editor.style.strokeWidth};
      editor.say("Picked style for new shapes");
      return;
    }
    editor.edit(doc => setProps(doc, editor.selection.filter(id => id !== hit), n => ({...picked, ...(n.type === "text" && src.type === "text" ? Object.fromEntries(TEXT_KEYS.map(k => [k, src[k]])) : {})})));
    editor.say("Applied picked style");
  },
};

// ---- Artboards -------------------------------------------------------------------------------------------------

/** Pure function. The artboard under a world point, topmost first. */
const artboardAt = (doc, p) => [...doc.artboards].reverse().find(a => p.x >= a.x && p.x <= a.x + a.w && p.y >= a.y && p.y <= a.y + a.h);

const artboardTool = {
  cursor: "default",
  drag: null,
  down(ctx, e) {
    const p = ctx.world(e), handle = ctx.handle(e);
    const selected = editor.doc.artboards.find(a => a.id === editor.artboardId);
    if (handle?.startsWith("resize-") && selected) {
      this.drag = {kind: "resize", handle: handle.split("-")[1], board: selected, start: p};
      editor.begin();
      return;
    }
    const board = artboardAt(editor.doc, p);
    if (board) {
      editor.selection = [];
      editor.artboardId = board.id;
      // The artwork that sits inside the artboard moves with it.
      const inside = ctx.selectableIds().filter(id => { const b = worldBox(editor.index, id); return !isEmptyBox(b) && b.x1 >= board.x && b.y1 >= board.y && b.x2 <= board.x + board.w && b.y2 <= board.y + board.h; });
      this.drag = {kind: "move", board, start: p, inside, moved: false};
      return;
    }
    editor.artboardId = null;
    this.drag = {kind: "new", start: p, id: null};
  },
  move(ctx, e) {
    const d = this.drag;
    if (!d) return;
    const s = snapped(ctx, ctx.world(e));
    editor.guides = s.guides;
    const p = {x: s.x, y: s.y};
    if (d.kind === "move") {
      if (!d.moved) { d.moved = true; editor.begin(); }
      const dx = Math.round(p.x - d.start.x), dy = Math.round(p.y - d.start.y);
      editor.preview(doc => {
        const moved = produce(doc, draft => { const a = draft.artboards.find(b => b.id === d.board.id); a.x = d.board.x + dx; a.y = d.board.y + dy; });
        return d.inside.length ? transformNodes(moved, d.inside, translate(dx, dy)) : moved;
      });
      return;
    }
    if (d.kind === "resize") {
      const b = d.board, h = d.handle;
      let x1 = b.x, y1 = b.y, x2 = b.x + b.w, y2 = b.y + b.h;
      if (h.includes("w")) x1 = Math.min(Math.round(p.x), x2 - 1);
      if (h.includes("e")) x2 = Math.max(Math.round(p.x), x1 + 1);
      if (h.includes("n")) y1 = Math.min(Math.round(p.y), y2 - 1);
      if (h.includes("s")) y2 = Math.max(Math.round(p.y), y1 + 1);
      editor.preview(doc => produce(doc, draft => { Object.assign(draft.artboards.find(a => a.id === b.id), {x: x1, y: y1, w: x2 - x1, h: y2 - y1}); }));
      return;
    }
    const b = dragBox(d.start, p, e.shiftKey, false);
    if (b.x2 - b.x1 < 2) return;
    if (!d.id) { d.board = makeArtboard(`Artboard ${editor.doc.artboards.length + 1}`, 0, 0, 1, 1); d.id = d.board.id; editor.begin(); }
    const rounded = {x: Math.round(b.x1), y: Math.round(b.y1), w: Math.round(b.x2 - b.x1), h: Math.round(b.y2 - b.y1)};
    editor.preview(doc => produce(doc, draft => { draft.artboards.push({...d.board, ...rounded}); }));
  },
  up() {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.kind === "move" && !d.moved) return;
    editor.end();
    if (d.kind === "new" && d.id) editor.artboardId = d.id;
  },
};

// ---- Hand and zoom ---------------------------------------------------------------------------------------------

const hand = {
  cursor: "grab",
  drag: null,
  down(ctx, e) { this.drag = {x: e.clientX, y: e.clientY, view: editor.view}; editor.ui.cursor = "grabbing"; },
  move(ctx, e) {
    const d = this.drag;
    if (!d) return;
    editor.viewActions?.setViewport({zoom: d.view.zoom, panX: d.view.panX + e.clientX - d.x, panY: d.view.panY + e.clientY - d.y});
  },
  up() { this.drag = null; editor.ui.cursor = null; },
};

const ZOOM_STEP = 2;  // the zoom tool doubles or halves per click
const zoom = {
  cursor: "zoom-in",
  drag: null,
  down(ctx, e) { this.drag = {start: ctx.world(e), out: e.altKey}; },
  move(ctx, e) {
    const d = this.drag;
    if (!d || d.out) return;
    const p = ctx.world(e);
    editor.ui.marquee = {x1: Math.min(d.start.x, p.x), y1: Math.min(d.start.y, p.y), x2: Math.max(d.start.x, p.x), y2: Math.max(d.start.y, p.y)};
  },
  up(ctx) {
    const d = this.drag, m = editor.ui.marquee;
    this.drag = null;
    editor.ui.marquee = null;
    if (!d) return;
    if (m && (m.x2 - m.x1) * ctx.zoom > DRAG_START_PX * 2) { ctx.zoomToRect(m); return; }
    ctx.zoomAt(d.start, d.out ? 1 / ZOOM_STEP : ZOOM_STEP);
  },
};

export const TOOL_HANDLERS = {
  select, direct, pen, pencil, line, text: textTool, gradient, eyedropper, artboard: artboardTool, hand, zoom,
  rect: shape("rect"), ellipse: shape("ellipse"), polygon: shape("polygon"), star: shape("star"),
};
