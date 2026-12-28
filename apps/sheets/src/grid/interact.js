/**
 * The grid's pointer: select cells, rows and columns by click and drag, point at cells while a formula is typed, resize
 * rows and columns, drag the fill handle, open filter buttons, and scroll while a drag runs past the edge.
 */
import {refInsertionPoint} from "../lib/formula-ref.js";
import {filterButtonBox} from "./render.js";
import {fillTarget, fillOver, autoFillDown} from "../commands/fill.js";
import {autofit} from "../commands/structure.js";
import {MAX_ROWS, MAX_COLS} from "../lib/addr.js";

const EDGE = 3;  // px either side of a header's border that grab it for resizing
const HANDLE_HIT = 5;  // px around the fill handle's centre that grab it (the handle is drawn 6 px wide)
const AUTOSCROLL_GAIN = 0.25;  // px scrolled per frame for each px the pointer is past the edge
const AUTOSCROLL_FLOOR = 2;  // px per frame at the least once the pointer is past the edge, so a drag just outside still moves
const MIN_SIZE = 0;  // a dragged size is never negative; zero hides, as in Excel

export class Pointer {
  /**
   * @param {object} g - what the grid offers: app, scroller(), view(), clientSize(), scrollBy(dx, dy), openFilter(r, c, box), context(info), measureCtx(), focusSink()
   */
  constructor(g) { this.g = g; this.drag = null; this.last = null; this.frame = 0; }

  /** Query. Pointer position relative to the scrolling area's top-left corner. */
  local(e) { const box = this.g.scroller().getBoundingClientRect(); return {x: e.clientX - box.left, y: e.clientY - box.top}; }

  /** Query. Whether a local point is in the cell area (not over a scroll bar). */
  inside(p) { const {w, h} = this.g.clientSize(); return p.x >= 0 && p.y >= 0 && p.x < w && p.y < h; }

  /**
   * Query. What is under a point: {area, r, c, resize?: {axis, index}, filter?: boolean, handle?: boolean}.
   */
  hitTest(p) {
    const {app} = this.g, view = this.g.view(), hit = view.hit(p.x, p.y);
    const out = {...hit};
    if (hit.area === "colHeader") {
      const right = view.colEdge(hit.c) - 1, left = view.colX(hit.c) - 1;
      if (Math.abs(p.x - right) <= EDGE) out.resize = {axis: "col", index: hit.c};
      else if (Math.abs(p.x - left) <= EDGE && hit.c > 0) out.resize = {axis: "col", index: app.sheet.cols.visible(hit.c - 1, -1)};
    } else if (hit.area === "rowHeader") {
      const bottom = view.rowEdge(hit.r) - 1, top = view.rowY(hit.r) - 1;
      if (Math.abs(p.y - bottom) <= EDGE) out.resize = {axis: "row", index: hit.r};
      else if (Math.abs(p.y - top) <= EDGE && hit.r > 0) out.resize = {axis: "row", index: app.sheet.rows.visible(hit.r - 1, -1)};
    } else if (hit.area === "cell") {
      const f = app.sheet.filter;
      if (f && hit.r === f.range.r1 && hit.c >= f.range.c1 && hit.c <= f.range.c2) {
        const b = filterButtonBox(view, hit.r, hit.c);
        if (b && p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h) out.filter = true;
      }
      const handle = this.handleCentre();
      if (handle && Math.abs(p.x - handle.x) <= HANDLE_HIT && Math.abs(p.y - handle.y) <= HANDLE_HIT) out.handle = true;
    }
    return out;
  }

  /** Query. Viewport centre of the fill handle (the last selected range's bottom-right corner), or null when none shows. */
  handleCentre() {
    const {app} = this.g;
    if (app.edit || app.selectedChart) return null;
    const view = this.g.view(), last = app.selection.ranges[app.selection.ranges.length - 1];
    const m = app.sheet.mergeAt(last.r1, last.c1), g = m && last.r1 === last.r2 && last.c1 === last.c2 ? m : last;
    const b = view.box(g), {w, h} = this.g.clientSize();
    const x = b.x + b.w - 1, y = b.y + b.h - 1;
    return x > view.rh && y > view.ch && x < w && y < h ? {x, y} : null;
  }

  /** Command. Show the cursor that says what a press would do. */
  hover(e) {
    if (this.drag) return;
    const p = this.local(e), el = this.g.scroller();
    if (!this.inside(p)) { el.style.cursor = ""; return; }
    const hit = this.hitTest(p);
    el.style.cursor = hit.resize ? (hit.resize.axis === "col" ? "col-resize" : "row-resize") : hit.handle ? "crosshair" : hit.filter ? "pointer" : hit.area === "colHeader" || hit.area === "rowHeader" ? "pointer" : "";
  }

  /** Command (async). A pointer went down: begin a selection, a resize, a fill or a point, after committing an edit. */
  async down(e) {
    const {app} = this.g;
    if (e.button !== 0 && e.button !== 2) return;
    const p = this.local(e);
    if (!this.inside(p)) return;  // a scroll bar
    const hit = this.hitTest(p);
    if (e.button === 2) { this.contextDown(e, hit); return; }
    app.selectedChart = null;
    this.g.scroller().setPointerCapture(e.pointerId);
    this.last = p;
    if (app.edit) {
      const e1 = app.edit;
      if (hit.area === "cell" && e1.text[0] === "=" && (refInsertionPoint(e1.text, e1.caret) || e1.point)) {
        const cell = this.cellAt(hit);
        app.pointTo(cell, cell);
        this.drag = {kind: "point", anchor: cell};
        return;
      }
      if (!(await app.commitEdit())) { this.g.scroller().releasePointerCapture(e.pointerId); return; }
    }
    this.g.focusSink();
    const view = this.g.view();
    if (hit.area === "corner") { app.selectAll(); return; }
    if (hit.area === "colHeader") {
      if (hit.resize) { this.startResize(hit.resize, p, view); return; }
      if (e.shiftKey) app.selectColumns(app.selection.active.c, hit.c, true); else app.selectColumns(hit.c, hit.c);
      this.drag = {kind: "cols", anchor: e.shiftKey ? app.selection.active.c : hit.c};
      return;
    }
    if (hit.area === "rowHeader") {
      if (hit.resize) { this.startResize(hit.resize, p, view); return; }
      if (e.shiftKey) app.selectRows(app.selection.active.r, hit.r, true); else app.selectRows(hit.r, hit.r);
      this.drag = {kind: "rows", anchor: e.shiftKey ? app.selection.active.r : hit.r};
      return;
    }
    if (hit.filter) { this.g.openFilter(hit.r, hit.c); return; }
    if (hit.handle) {
      const g = app.selection.ranges[app.selection.ranges.length - 1];
      this.drag = {kind: "fill", source: {...g}};
      return;
    }
    const cell = this.cellAt(hit);
    if (e.shiftKey) app.extendTo(cell.r, cell.c);
    else if (e.ctrlKey || e.metaKey) app.addRange(cell.r, cell.c);
    else app.selectCell(cell.r, cell.c, false);
    this.drag = {kind: "select"};
  }

  /** Query. The cell of a hit, the top-left of its merge. */
  cellAt(hit) {
    const m = this.g.app.sheet.mergeAt(hit.r, hit.c);
    return m ? {r: m.r1, c: m.c1} : {r: hit.r, c: hit.c};
  }

  /** Command. Begin dragging a header border; the selected rows or columns that include it resize together. */
  startResize(resize, p, view) {
    const {app} = this.g, sel = app.selection.ranges;
    const whole = sel.some(g => resize.axis === "col" ? g.r1 === 0 && g.r2 === MAX_ROWS - 1 && resize.index >= g.c1 && resize.index <= g.c2 : g.c1 === 0 && g.c2 === MAX_COLS - 1 && resize.index >= g.r1 && resize.index <= g.r2);
    const g = whole ? sel.find(x => resize.axis === "col" ? resize.index >= x.c1 && resize.index <= x.c2 : resize.index >= x.r1 && resize.index <= x.r2) : null;
    const indexes = g ? Array.from({length: (resize.axis === "col" ? g.c2 - g.c1 : g.r2 - g.r1) + 1}, (_, i) => (resize.axis === "col" ? g.c1 : g.r1) + i) : [resize.index];
    const size = resize.axis === "col" ? app.sheet.cols.size(resize.index) : app.sheet.rows.size(resize.index);
    const edge = resize.axis === "col" ? view.colEdge(resize.index) - 1 : view.rowEdge(resize.index) - 1;
    this.drag = {kind: "resize", axis: resize.axis, indexes, startPos: resize.axis === "col" ? p.x : p.y, size, edge, zoom: view.z, next: size};
  }

  /** Command. The pointer moved with a button down: continue the drag, and scroll when it is past the edge. */
  move(e) {
    if (!this.drag) { this.hover(e); return; }
    this.last = this.local(e);
    this.apply(this.last);
    this.autoscroll();
  }

  /** Command. Apply the drag for a pointer position. */
  apply(p) {
    const {app} = this.g, d = this.drag;
    if (!d) return;
    const {w, h} = this.g.clientSize(), view = this.g.view();
    const clamp = {x: Math.min(Math.max(p.x, view.rh + 1), w - 1), y: Math.min(Math.max(p.y, view.ch + 1), h - 1)};
    const at = view.hit(clamp.x, clamp.y);
    switch (d.kind) {
      case "select": app.extendTo(at.r, at.c); break;
      case "point": app.pointTo(d.anchor, this.cellAt(at)); break;
      case "cols": app.selectColumns(d.anchor, view.hit(Math.min(Math.max(p.x, view.rh + 1), w - 1), view.ch).c, true); break;
      case "rows": app.selectRows(d.anchor, view.hit(view.rh, Math.min(Math.max(p.y, view.ch + 1), h - 1)).r, true); break;
      case "resize": {
        const delta = ((d.axis === "col" ? p.x : p.y) - d.startPos) / d.zoom;
        d.next = Math.max(MIN_SIZE, Math.round(d.size + delta));
        app.guide = d.axis === "col" ? {x: Math.round(d.edge + (d.next - d.size) * d.zoom)} : {y: Math.round(d.edge + (d.next - d.size) * d.zoom)};
        break;
      }
      case "fill": app.fillPreview = fillTarget(d.source, {r: at.r, c: at.c}) ? previewRange(d.source, fillTarget(d.source, {r: at.r, c: at.c})) : null; break;
      default: throw new Error(`Unknown drag ${d.kind}`);
    }
  }

  /** Command. Scroll the sheet while the pointer is held outside the cell area, until it comes back or lets go. */
  autoscroll() {
    if (this.frame || !this.drag || this.drag.kind === "resize") return;
    const step = () => {
      this.frame = 0;
      if (!this.drag || !this.last) return;
      const view = this.g.view(), {w, h} = this.g.clientSize(), p = this.last;
      const past = (v, lo, hi) => v < lo ? v - lo : v > hi ? v - hi : 0;
      const dx = this.drag.kind === "rows" ? 0 : past(p.x, view.rh, w), dy = this.drag.kind === "cols" ? 0 : past(p.y, view.ch, h);
      if (!dx && !dy) return;
      const speed = d => Math.sign(d) * Math.max(AUTOSCROLL_FLOOR, Math.abs(d) * AUTOSCROLL_GAIN);
      this.g.scrollBy(dx ? speed(dx) : 0, dy ? speed(dy) : 0);
      this.apply(p);
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  /** Command (async). The pointer was released: finish the drag. */
  async up(e) {
    const d = this.drag, {app} = this.g, at = this.local(e);
    this.drag = null;
    this.last = null;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (this.g.scroller().hasPointerCapture(e.pointerId)) this.g.scroller().releasePointerCapture(e.pointerId);
    if (!d) return;
    if (d.kind === "resize") {
      app.guide = null;
      if (d.next !== d.size) this.applySize(d);
    } else if (d.kind === "fill") {
      const target = fillTarget(d.source, this.fillAt(at));
      app.fillPreview = null;
      if (target) await app.guard(() => fillOver(app, d.source, target, e.ctrlKey || e.metaKey));
    }
    this.g.focusSink();
  }

  /** Query. The cell under a local point, held inside the cell area (the fill drag's end). */
  fillAt(p) {
    const view = this.g.view(), {w, h} = this.g.clientSize();
    return view.hit(Math.min(Math.max(p.x, view.rh + 1), w - 1), Math.min(Math.max(p.y, view.ch + 1), h - 1));
  }

  /** Command. Set the size the resize drag ended on. */
  applySize(d) {
    const {app} = this.g;
    app.wb.setSizes(app.sheet, d.axis, d.indexes, d.next, d.axis === "col" ? "Column width" : "Row height");
  }

  /** Command (async). Double-click: edit a cell, autofit a header border, or fill down from the handle. */
  async dblclick(e) {
    const {app} = this.g, p = this.local(e);
    if (!this.inside(p)) return;
    const hit = this.hitTest(p);
    if (hit.resize) {
      const ctx = this.g.measureCtx();
      const g = {r1: hit.resize.axis === "row" ? hit.resize.index : 0, r2: hit.resize.axis === "row" ? hit.resize.index : MAX_ROWS - 1, c1: hit.resize.axis === "col" ? hit.resize.index : 0, c2: hit.resize.axis === "col" ? hit.resize.index : MAX_COLS - 1};
      app.selectRanges([g], {r: g.r1, c: g.c1});
      await app.guard(() => autofit(app, hit.resize.axis, ctx));
      return;
    }
    if (hit.handle) {
      const source = app.selection.ranges[app.selection.ranges.length - 1], target = autoFillDown(app, source);
      if (target) await app.guard(() => fillOver(app, source, target, false));
      return;
    }
    if (hit.area === "cell" && !hit.filter && !app.edit) {
      const cell = this.cellAt(hit);
      app.selectCell(cell.r, cell.c, false);
      app.startEdit("edit");
    }
  }

  /** Command. Right button: select what is under it (unless it is already selected), then ask for the context menu. */
  contextDown(e, hit) {
    const {app} = this.g;
    if (hit.area === "cell" && !app.isSelected(hit.r, hit.c)) { const cell = this.cellAt(hit); app.selectCell(cell.r, cell.c, false); }
    if (hit.area === "colHeader" && !app.selection.ranges.some(g => g.r1 === 0 && g.r2 === MAX_ROWS - 1 && hit.c >= g.c1 && hit.c <= g.c2)) app.selectColumns(hit.c, hit.c);
    if (hit.area === "rowHeader" && !app.selection.ranges.some(g => g.c1 === 0 && g.c2 === MAX_COLS - 1 && hit.r >= g.r1 && hit.r <= g.r2)) app.selectRows(hit.r, hit.r);
    this.g.context({x: e.clientX, y: e.clientY, area: hit.area});
  }
}

/**
 * Pure function. The marching preview of a fill drag: the source with the new cells.
 *
 * @example previewRange({r1: 1, c1: 1, r2: 2, c2: 1}, {dir: "down", range: {r1: 3, c1: 1, r2: 6, c2: 1}}) // {r1: 1, c1: 1, r2: 6, c2: 1}
 */
export const previewRange = (source, {range}) => ({r1: Math.min(source.r1, range.r1), c1: Math.min(source.c1, range.c1), r2: Math.max(source.r2, range.r2), c2: Math.max(source.c2, range.c2)});
