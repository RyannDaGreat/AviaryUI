/**
 * Grid geometry for one frame: where each row and column sits in the viewport, with headers, zoom, frozen panes and
 * scroll. All positions are whole CSS pixels so every line lands on one pixel column.
 */

/**
 * Near-pure function (reads the sheet's cached axes). The frame's geometry.
 *
 * @param {object} p
 * @param {import('../lib/workbook.svelte.js').Sheet} p.sheet
 * @param {number} p.width - viewport px (without scroll bars)
 * @param {number} p.height
 * @param {number} p.scrollX - scroll offset of the unfrozen area, px
 * @param {number} p.scrollY
 * @param {number} p.rowHeader - row header width px
 * @param {number} p.colHeader - column header height px
 * @returns {View}
 *
 * @example // makeView({sheet, width: 800, height: 600, scrollX: 0, scrollY: 0, rowHeader: 40, colHeader: 20}).colX(1) // 104 (40 + 64)
 */
export function makeView({sheet, width, height, scrollX, scrollY, rowHeader, colHeader}) {
  return new View(sheet, width, height, Math.round(scrollX), Math.round(scrollY), rowHeader, colHeader);
}

export class View {
  constructor(sheet, width, height, sx, sy, rowHeader, colHeader) {
    Object.assign(this, {sheet, width, height, sx, sy, rh: rowHeader, ch: colHeader});
    this.z = sheet.zoom;
    this.rows = sheet.rows;
    this.cols = sheet.cols;
    this.fr = sheet.freeze.rows;
    this.fc = sheet.freeze.cols;
    this.fw = Math.round(this.cols.offset(this.fc) * this.z);  // frozen columns' width
    this.fh = Math.round(this.rows.offset(this.fr) * this.z);
    this.fcOffset = this.cols.offset(this.fc);
    this.frOffset = this.rows.offset(this.fr);
  }

  /** Query. Viewport x where column c starts (may be off screen). */
  colX(c) {
    return c < this.fc ? this.rh + Math.round(this.cols.offset(c) * this.z) : this.rh + this.fw + Math.round((this.cols.offset(c) - this.fcOffset) * this.z) - this.sx;
  }
  /** Query. Viewport y where row r starts. */
  rowY(r) {
    return r < this.fr ? this.ch + Math.round(this.rows.offset(r) * this.z) : this.ch + this.fh + Math.round((this.rows.offset(r) - this.frOffset) * this.z) - this.sy;
  }
  /**
   * Query. Viewport x where column c ends (the start of c + 1 in the same pane). The last frozen column ends at the frozen
   * edge, where the next column's own start moves with the scroll.
   */
  colEdge(c) { return c < this.fc ? this.rh + Math.round(this.cols.offset(c + 1) * this.z) : this.colX(c + 1); }
  /** Query. Viewport y where row r ends (see colEdge). */
  rowEdge(r) { return r < this.fr ? this.ch + Math.round(this.rows.offset(r + 1) * this.z) : this.rowY(r + 1); }
  /** Query. Drawn width of column c (0 if hidden). Uses the next start, so widths add up with no rounding gaps. */
  colW(c) { return this.colEdge(c) - this.colX(c); }
  /** Query. Drawn height of row r. */
  rowH(r) { return this.rowEdge(r) - this.rowY(r); }

  /**
   * Query. Cell under a viewport point: {r, c, area} where area is 'cell', 'colHeader', 'rowHeader' or 'corner'.
   * Points past the frozen boundary map into the scrolled area.
   */
  hit(x, y) {
    const c = x < this.rh ? -1 : x < this.rh + this.fw ? this.cols.indexAt((x - this.rh) / this.z) : this.cols.indexAt((x - this.rh - this.fw + this.sx) / this.z + this.fcOffset);
    const r = y < this.ch ? -1 : y < this.ch + this.fh ? this.rows.indexAt((y - this.ch) / this.z) : this.rows.indexAt((y - this.ch - this.fh + this.sy) / this.z + this.frOffset);
    const area = c < 0 && r < 0 ? "corner" : r < 0 ? "colHeader" : c < 0 ? "rowHeader" : "cell";
    return {r: Math.max(r, 0), c: Math.max(c, 0), area};
  }

  /**
   * Query. The panes to draw: frozen corner, frozen rows, frozen columns, and the scrolled area, each with its clip box
   * (viewport px) and its first and last visible row and column.
   */
  panes() {
    const {rh, ch, fw, fh, width, height, fr, fc} = this;
    const out = [];
    const scrolledCols = [this.cols.indexAt(this.sx / this.z + this.fcOffset), this.cols.indexAt((this.sx + width - rh - fw) / this.z + this.fcOffset)];
    const scrolledRows = [this.rows.indexAt(this.sy / this.z + this.frOffset), this.rows.indexAt((this.sy + height - ch - fh) / this.z + this.frOffset)];
    const frozenCols = [0, fc - 1], frozenRows = [0, fr - 1];
    const add = (x0, y0, x1, y1, [c0, c1], [r0, r1]) => { if (x1 > x0 && y1 > y0 && c1 >= c0 && r1 >= r0) out.push({x0, y0, x1, y1, c0, c1, r0, r1}); };
    add(rh + fw, ch + fh, width, height, scrolledCols, scrolledRows);
    add(rh + fw, ch, width, ch + fh, scrolledCols, frozenRows);
    add(rh, ch + fh, rh + fw, height, frozenCols, scrolledRows);
    add(rh, ch, rh + fw, ch + fh, frozenCols, frozenRows);
    return out;
  }

  /** Query. Viewport box of a range {x, y, w, h} (unclipped; for a merge pass its full range). */
  box({r1, c1, r2, c2}) {
    const x = this.colX(c1), y = this.rowY(r1);
    return {x, y, w: this.colEdge(c2) - x, h: this.rowEdge(r2) - y};
  }

  /** Query. Scroll offsets that bring a cell fully into view (unchanged when it is already visible or frozen). */
  scrollFor(r, c) {
    let {sx, sy} = this;
    if (c >= this.fc) {
      const left = Math.round((this.cols.offset(c) - this.fcOffset) * this.z), right = Math.round((this.cols.offset(c + 1) - this.fcOffset) * this.z);
      const room = this.width - this.rh - this.fw;
      if (left < sx) sx = left; else if (right > sx + room) sx = Math.min(left, right - room);
    }
    if (r >= this.fr) {
      const top = Math.round((this.rows.offset(r) - this.frOffset) * this.z), bottom = Math.round((this.rows.offset(r + 1) - this.frOffset) * this.z);
      const room = this.height - this.ch - this.fh;
      if (top < sy) sy = top; else if (bottom > sy + room) sy = Math.min(top, bottom - room);
    }
    return {x: sx, y: sy};
  }
}
