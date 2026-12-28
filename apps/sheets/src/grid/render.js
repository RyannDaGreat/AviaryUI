/**
 * Draws one frame of the grid on a canvas: fills, gridlines, conditional formats, text (with Excel's overflow into empty
 * neighbours), borders, merges, selection, references being edited, the copy marquee, headers and freeze lines.
 * Every line sits on whole pixels: the line that closes cell c is the last pixel column of c (colX(c + 1) - 1).
 */
import {fontString, autoInk, PX_PER_PT, DEFAULT_SIZE} from "../lib/styles.js";
import {colName, rangeName} from "../lib/addr.js";
import {drawCfIcon} from "../lib/cf-icons.js";

const PAD_X = 3;  // px between text and the cell's side lines at 100% zoom (Excel's inset)
const PAD_Y = 2;  // px between text and the bottom line
const INDENT_PX = 9;  // one indent level, about three characters of the default font
const DESCENT = 0.24;  // share of the font size below the baseline (the bundled faces' metrics)
const LINE_GAP = 1.22;  // wrapped-text line height as a multiple of the font size
const BORDER_WIDTH = {hair: 1, thin: 1, dotted: 1, dashed: 1, medium: 2, thick: 3, double: 3};
const DASHES = {dotted: [1, 1], dashed: [3, 2], hair: [1, 1]};
const SELECTION_LINE = 2;  // px, the selection frame
const HANDLE = 6;  // px, the fill handle square
const MARCH_DASH = [4, 3];  // the copy marquee's dashes

/**
 * Command. Draw the whole frame.
 *
 * @param {CanvasRenderingContext2D} ctx - scaled to CSS px
 * @param {import('./view.js').View} view
 * @param {object} s - wb, sheet, theme, selection, refs, copyRange, fillRange, cf, headerFont, findCell
 */
export function drawGrid(ctx, view, s) {
  const {theme} = s;
  ctx.fillStyle = theme.sheetBg;
  ctx.fillRect(0, 0, view.width, view.height);
  const fonts = new FontCache(ctx);
  for (const pane of view.panes()) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(pane.x0, pane.y0, pane.x1 - pane.x0, pane.y1 - pane.y0);
    ctx.clip();
    drawCells(ctx, view, pane, s, fonts);
    drawSelection(ctx, view, s);
    ctx.restore();
  }
  drawHeaders(ctx, view, s);
}

/** Text-measurement cache: canvas font switches and measureText calls dominate a frame. */
class FontCache {
  constructor(ctx) { this.ctx = ctx; this.current = ""; this.widths = new Map(); }
  /** Command. Set the canvas font if it changed. */
  use(font) { if (font !== this.current) { this.ctx.font = font; this.current = font; } }
  /** Query (cached). Width of text in the current font. */
  width(text) {
    const key = this.current + "\u0000" + text;
    let w = this.widths.get(key);
    if (w === undefined) { w = this.ctx.measureText(text).width; this.widths.set(key, w); }
    return w;
  }
}

/**
 * Pure function. Background of a cell: CF fill over the style fill.
 *
 * @example cellFill({fill: "#ffffcc"}, {style: {fill: "#ffc7ce"}}) // "#ffc7ce"
 */
const cellFill = (style, cf) => cf?.style?.fill ?? style.fill;

/**
 * Command. Fills, gridlines, CF bars and icons, text and borders of one pane.
 */
function drawCells(ctx, view, pane, s, fonts) {
  const {wb, sheet, theme, cf} = s;
  const {c0, c1, r0, r1} = pane;
  const z = view.z;
  const merges = sheet.merges.filter(m => m.r2 >= r0 && m.r1 <= r1 && m.c2 >= c0 && m.c1 <= c1);
  const covered = (r, c) => { const m = sheet.mergeAt(r, c); return m && (m.r1 !== r || m.c1 !== c) ? m : null; };

  // Cache per cell for the pane: style, cf result, fill.
  const cells = [];
  for (let r = r0; r <= r1; r++) {
    if (view.rowH(r) === 0) continue;
    for (let c = c0; c <= c1; c++) {
      if (view.colW(c) === 0) continue;
      const style = wb.style(sheet, r, c);
      const rule = cf?.at(r, c) ?? null;
      cells.push({r, c, style, cf: rule, fill: cellFill(style, rule)});
    }
  }

  // Gridlines.
  if (sheet.gridlines) {
    ctx.fillStyle = theme.gridline;
    for (let c = c0; c <= c1 + 1; c++) { const x = (c === c0 ? view.colX(c) : view.colEdge(c - 1)) - 1; if (view.colW(c - 1) > 0 || c === c0) ctx.fillRect(x, pane.y0, 1, pane.y1 - pane.y0); }
    for (let r = r0; r <= r1 + 1; r++) { const y = (r === r0 ? view.rowY(r) : view.rowEdge(r - 1)) - 1; ctx.fillRect(pane.x0, y, pane.x1 - pane.x0, 1); }
  }

  // Fills (they cover the gridlines around them, as in Excel) and merged areas (they cover the lines inside).
  for (const cell of cells) {
    if (covered(cell.r, cell.c)) continue;
    const m = sheet.mergeAt(cell.r, cell.c);
    const box = view.box(m ?? {r1: cell.r, c1: cell.c, r2: cell.r, c2: cell.c});
    if (cell.fill) { ctx.fillStyle = cell.fill; ctx.fillRect(box.x - 1, box.y - 1, box.w + 1, box.h + 1); }
    else if (m) { ctx.fillStyle = theme.sheetBg; ctx.fillRect(box.x, box.y, box.w - 1, box.h - 1); }
  }
  for (const m of merges) {  // anchors scrolled out of the pane still own the area
    if (m.r1 >= r0 && m.c1 >= c0) continue;
    const style = wb.style(sheet, m.r1, m.c1), fill = cellFill(style, cf?.at(m.r1, m.c1));
    const box = view.box(m);
    ctx.fillStyle = fill ?? theme.sheetBg;
    if (fill) ctx.fillRect(box.x - 1, box.y - 1, box.w + 1, box.h + 1); else ctx.fillRect(box.x, box.y, box.w - 1, box.h - 1);
  }

  // Data bars and icons (under the text).
  for (const cell of cells) {
    if (!cell.cf || (!cell.cf.dataBar && !cell.cf.icon)) continue;
    const x = view.colX(cell.c), y = view.rowY(cell.r), w = view.colW(cell.c) - 1, h = view.rowH(cell.r) - 1;
    const bar = cell.cf.dataBar;
    if (bar) {
      const inset = Math.max(1, Math.round(2 * z));
      const bx = x + inset + Math.round(bar.from * (w - 2 * inset)), bw = Math.round((bar.to - bar.from) * (w - 2 * inset));
      const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      grad.addColorStop(0, bar.color);
      grad.addColorStop(1, mixAlpha(bar.color, 0.25));
      ctx.fillStyle = bar.negative ? theme.negativeBar : grad;
      ctx.fillRect(bx, y + inset, bw, h - 2 * inset);
      ctx.fillStyle = bar.negative ? theme.negativeBar : bar.color;
      ctx.fillRect(bar.negative ? bx : bx + bw - 1, y + inset, 1, h - 2 * inset);
    }
    if (cell.cf.icon) {
      const size = Math.min(h - 2, Math.round(16 * z));
      drawCfIcon(ctx, cell.cf.icon.set, cell.cf.icon.index, x + Math.round(PAD_X * z), y + Math.round((h - size) / 2), size, theme.iconColors);
    }
  }

  // Text, row by row (a row's long text may spill into the empty cells to its right or left).
  const byRow = new Map();
  for (const cell of cells) { if (!byRow.has(cell.r)) byRow.set(cell.r, []); byRow.get(cell.r).push(cell); }
  for (const [r, row] of byRow) {
    for (const cell of row) drawCellText(ctx, view, pane, s, fonts, cell, covered);
    // a long text from a cell left of the pane can spill in
    if (row.length && !sheet.mergeAt(r, c0)) {
      for (let c = c0 - 1; c >= 0; c--) {
        if (view.colW(c) === 0) continue;
        if (wb.isEmpty(sheet, r, c)) continue;
        if (!sheet.mergeAt(r, c)) drawCellText(ctx, view, pane, s, fonts, {r, c, style: wb.style(sheet, r, c), cf: cf?.at(r, c) ?? null}, covered, true);
        break;
      }
    }
  }
  for (const m of merges) if (m.r1 < r0 || m.c1 < c0) drawCellText(ctx, view, pane, s, fonts, {r: m.r1, c: m.c1, style: wb.style(sheet, m.r1, m.c1), cf: cf?.at(m.r1, m.c1) ?? null}, () => null);

  // Borders.
  for (const cell of cells) {
    const st = cell.style;
    if (!(st.borderTop || st.borderRight || st.borderBottom || st.borderLeft)) continue;
    const m = sheet.mergeAt(cell.r, cell.c);
    const g = m ?? {r1: cell.r, c1: cell.c, r2: cell.r, c2: cell.c};
    if (m && (m.r1 !== cell.r || m.c1 !== cell.c)) {  // a covered cell's own outer borders still draw on the merge's edge
      const box = view.box({r1: cell.r, c1: cell.c, r2: cell.r, c2: cell.c});
      if (st.borderBottom && cell.r === m.r2) drawBorder(ctx, st.borderBottom, "h", box.x - 1, box.y + box.h - 1, box.w + 1, theme);
      if (st.borderRight && cell.c === m.c2) drawBorder(ctx, st.borderRight, "v", box.x + box.w - 1, box.y - 1, box.h + 1, theme);
      continue;
    }
    const box = view.box(g);
    if (st.borderTop) drawBorder(ctx, st.borderTop, "h", box.x - 1, box.y - 1, box.w + 1, theme);
    if (st.borderBottom) drawBorder(ctx, st.borderBottom, "h", box.x - 1, box.y + box.h - 1, box.w + 1, theme);
    if (st.borderLeft) drawBorder(ctx, st.borderLeft, "v", box.x - 1, box.y - 1, box.h + 1, theme);
    if (st.borderRight) drawBorder(ctx, st.borderRight, "v", box.x + box.w - 1, box.y - 1, box.h + 1, theme);
  }
}

/**
 * Pure function. A "#rrggbb" colour with an alpha, as rgba().
 *
 * @example mixAlpha("#ff0000", 0.5) // "rgba(255, 0, 0, 0.5)"
 */
export function mixAlpha(hex, alpha) {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${n >> 16 & 255}, ${n >> 8 & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Command. One border line centred on a gridline pixel (thicker styles grow to both sides).
 */
function drawBorder(ctx, border, dir, x, y, length, theme) {
  const width = BORDER_WIDTH[border.style] ?? 1;
  ctx.fillStyle = border.color ?? theme.borderInk;
  const before = Math.floor((width - 1) / 2);
  const dash = DASHES[border.style];
  if (border.style === "double") {
    for (const d of [-1, 1]) dir === "h" ? ctx.fillRect(x, y + d, length, 1) : ctx.fillRect(x + d, y, 1, length);
    return;
  }
  if (dash) {
    const [on, off] = dash;
    for (let t = 0; t < length; t += on + off) dir === "h" ? ctx.fillRect(x + t, y, Math.min(on, length - t), 1) : ctx.fillRect(x, y + t, 1, Math.min(on, length - t));
    return;
  }
  if (dir === "h") ctx.fillRect(x - before, y - before, length + 2 * before, width);
  else ctx.fillRect(x - before, y - before, width, length + 2 * before);
}

/**
 * Pure function. Break text into lines that fit `width` (by words; a word longer than the line breaks by characters).
 *
 * @param {string} text
 * @param {number} width
 * @param {(t: string) => number} measure
 * @returns {string[]}
 *
 * @example wrapText("one two three", 9, t => t.length) // ["one two", "three"]
 */
export function wrapText(text, width, measure) {
  const lines = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/(?<=\s)/)) {
      const next = line + word;
      if (measure(next.trimEnd()) <= width || !line) {
        if (measure(next.trimEnd()) > width && !line) {  // one word wider than the cell: break it by characters
          let part = "";
          for (const ch of word) { if (measure(part + ch) > width && part) { lines.push(part); part = ""; } part += ch; }
          line = part;
        } else line = next;
      } else { lines.push(line.trimEnd()); line = word; }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

/**
 * Command. Draw a cell's text with its alignment, wrap, overflow and decorations.
 */
function drawCellText(ctx, view, pane, s, fonts, cell, covered, fromLeft = false) {
  const {wb, sheet, theme} = s;
  const {r, c, style} = cell;
  if (covered(r, c)) return;
  if (cell.cf?.hideValue) return;
  const m = sheet.mergeAt(r, c);
  const box = view.box(m ?? {r1: r, c1: c, r2: r, c2: c});
  if (box.w <= 1 || box.h <= 1) return;
  const z = view.z;
  const st = cell.cf?.style ? {...style, ...cell.cf.style} : style;
  const font = fontString(st, z);
  fonts.use(font);
  const pad = Math.round(PAD_X * z), indent = (st.indent ?? 0) * INDENT_PX * z;
  const digit = fonts.width("0");
  const room = box.w - 1 - 2 * pad - indent;
  const shown = wb.display(sheet, r, c, Math.max(1, Math.floor(room / digit)));
  let text = shown.text;
  if (!text) return;
  const value = wb.value(sheet, r, c);
  const isNumber = typeof value === "number" && !wb.showFormulas;
  const fill = cellFill(style, cell.cf);
  const ink = shown.color ?? st.color ?? (value?.error ? theme.errorInk : autoInk(fill, theme.text));
  ctx.fillStyle = ink;
  let align = st.hAlign ?? "general";
  if (align === "general") align = isNumber ? "right" : typeof value === "boolean" || value?.error ? "center" : "left";
  if (align === "fill") align = "left";
  if (align === "justify") align = "left";
  if (align === "centerAcross") align = "center";
  const size = (st.size ?? DEFAULT_SIZE) * PX_PER_PT * z;
  const iconRoom = cell.cf?.icon ? Math.round(18 * z) : 0;

  if (st.wrap && !isNumber) {
    const lines = wrapText(text, room - iconRoom, t => fonts.width(t));
    const lineH = size * LINE_GAP;
    const total = lines.length * lineH;
    const top = st.vAlign === "top" ? box.y + PAD_Y * z : st.vAlign === "middle" ? box.y + (box.h - 1 - total) / 2 : box.y + box.h - 1 - PAD_Y * z - total;
    ctx.save();
    ctx.beginPath(); ctx.rect(box.x, box.y, box.w - 1, box.h - 1); ctx.clip();
    lines.forEach((line, i) => {
      const w = fonts.width(line);
      const x = align === "right" ? box.x + box.w - 1 - pad - w : align === "center" ? box.x + (box.w - 1 - w) / 2 : box.x + pad + indent + iconRoom;
      const baseline = top + (i + 1) * lineH - (lineH - size) / 2 - size * DESCENT;
      ctx.fillText(line, x, baseline);
      decorate(ctx, st, x, baseline, w, size);
    });
    ctx.restore();
    return;
  }

  let w = fonts.width(text);
  if (isNumber && w > room && !shown.text.includes("E")) {  // a fixed-format number that does not fit shows hashes, as in Excel
    text = "#".repeat(Math.max(1, Math.floor(room / fonts.width("#"))));
    w = fonts.width(text);
  }
  // Spill into empty neighbours (text only, not in merges).
  let left = box.x, right = box.x + box.w - 1;
  if (!isNumber && !m && w > room) {
    const empty = cc => cc >= 0 && view.colW(cc) >= 0 && wb.isEmpty(sheet, r, cc) && !sheet.mergeAt(r, cc);
    const limitRight = pane.x1, limitLeft = pane.x0;
    if (align === "left" || align === "center") {
      let cc = c + 1, need = align === "center" ? (w - room) / 2 : w - room;
      while (need > 0 && right < limitRight && empty(cc)) { const cw = view.colW(cc); eraseLine(ctx, view, s, r, cc); right += cw; need -= cw; cc++; }
    }
    if (align === "right" || align === "center") {
      let cc = c - 1, need = align === "center" ? (w - room) / 2 : w - room;
      while (need > 0 && left > limitLeft && empty(cc)) { const cw = view.colW(cc); eraseLine(ctx, view, s, r, cc + 1); left -= cw; need -= cw; cc--; }
    }
  }
  if (fromLeft && right <= pane.x0) return;
  ctx.fillStyle = ink;  // eraseLine painted with the background colour
  const x = align === "right" ? box.x + box.w - 1 - pad - w : align === "center" ? box.x + (box.w - 1 - w) / 2 : box.x + pad + indent + iconRoom;
  const baseline = st.vAlign === "top" ? box.y + PAD_Y * z + size * (1 - DESCENT) : st.vAlign === "middle" ? box.y + (box.h - 1) / 2 + size * (0.5 - DESCENT) : box.y + box.h - 1 - PAD_Y * z - size * DESCENT * 0.5;
  ctx.save();
  ctx.beginPath(); ctx.rect(left, box.y, right - left, box.h - 1); ctx.clip();
  if (text.includes("\n")) text = text.replace(/\n/g, " ");
  ctx.fillText(text, x, baseline);
  decorate(ctx, st, x, baseline, w, size);
  ctx.restore();
}

/**
 * Command. Hide the gridline at the left edge of column cc in row r, under spilled text (paint the cell background on it).
 */
function eraseLine(ctx, view, s, r, cc) {
  const {wb, sheet, theme, cf} = s;
  const style = wb.style(sheet, r, cc);
  const fill = cellFill(style, cf?.at(r, cc));
  const prev = wb.style(sheet, r, cc - 1);
  if (style.borderLeft || prev.borderRight) return;
  ctx.fillStyle = fill ?? theme.sheetBg;
  ctx.fillRect(view.colX(cc) - 1, view.rowY(r), 1, view.rowH(r) - 1);
}

/** Command. Underline and strike-through lines under/through drawn text. */
function decorate(ctx, st, x, baseline, w, size) {
  const thickness = Math.max(1, Math.round(size / 14));
  if (st.underline) ctx.fillRect(x, Math.round(baseline + size * 0.1), w, thickness);
  if (st.strike) ctx.fillRect(x, Math.round(baseline - size * 0.3), w, thickness);
}

/**
 * Command. Selection fill and frame, the active cell, the fill handle, the fill preview, the copy marquee and the
 * references of the formula being edited.
 */
function drawSelection(ctx, view, s) {
  const {selection, theme, sheet} = s;
  if (!selection) return;
  const expand = g => { const m = sheet.mergeAt(g.r1, g.c1); return m && g.r1 === g.r2 && g.c1 === g.c2 ? m : g; };
  const clipBox = g => { const b = view.box(g); return b; };
  ctx.fillStyle = theme.selectionFill;
  const active = selection.active;
  const activeRange = expand({r1: active.r, c1: active.c, r2: active.r, c2: active.c});
  for (const g of selection.ranges) {
    const b = clipBox(expand(g));
    if (g.r1 === g.r2 && g.c1 === g.c2 && selection.ranges.length === 1) continue;
    ctx.fillRect(b.x, b.y, b.w - 1, b.h - 1);
  }
  // the active cell stays unshaded
  if (selection.ranges.length > 1 || selection.ranges[0].r1 !== selection.ranges[0].r2 || selection.ranges[0].c1 !== selection.ranges[0].c2) {
    const a = clipBox(activeRange);
    const style = s.wb.style(sheet, active.r, active.c);
    ctx.fillStyle = cellFill(style, s.cf?.at(active.r, active.c)) ?? theme.sheetBg;
    ctx.globalCompositeOperation = "destination-over";  // under what is drawn: do not hide the text
    ctx.globalCompositeOperation = "source-over";
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.restore();
    void a;
  }

  // References of the formula being edited: coloured frames.
  for (const ref of s.refs ?? []) {
    const b = view.box(ref.range);
    ctx.fillStyle = mixAlpha(ref.color, 0.1);
    ctx.fillRect(b.x, b.y, b.w - 1, b.h - 1);
    strokeBox(ctx, b, ref.color, 1);
  }

  const last = expand(selection.ranges[selection.ranges.length - 1]);
  if (!s.editing) {
    const b = clipBox(last);
    strokeBox(ctx, b, theme.accent, SELECTION_LINE);
    if (selection.ranges.length > 1) strokeBox(ctx, clipBox(activeRange), theme.accent, 1);
    if (!s.hideHandle) {
      ctx.fillStyle = theme.sheetBg;
      ctx.fillRect(b.x + b.w - 1 - HANDLE / 2 - 1, b.y + b.h - 1 - HANDLE / 2 - 1, HANDLE + 2, HANDLE + 2);
      ctx.fillStyle = theme.accent;
      ctx.fillRect(b.x + b.w - 1 - HANDLE / 2, b.y + b.h - 1 - HANDLE / 2, HANDLE, HANDLE);
    }
  } else {
    strokeBox(ctx, clipBox(activeRange), theme.accent, SELECTION_LINE);
  }
  if (s.fillRange) {
    ctx.save();
    ctx.setLineDash(MARCH_DASH);
    strokeBox(ctx, clipBox(s.fillRange), theme.accent, 1, true);
    ctx.restore();
  }
  if (s.copyRange && s.copyRange.sheet === sheet) {
    ctx.save();
    ctx.setLineDash(MARCH_DASH);
    ctx.lineDashOffset = -s.march;
    strokeBox(ctx, clipBox(s.copyRange.range), theme.accent, 1, true);
    ctx.restore();
  }
  if (s.findCell) strokeBox(ctx, clipBox(expand({r1: s.findCell.r, c1: s.findCell.c, r2: s.findCell.r, c2: s.findCell.c})), theme.findInk, SELECTION_LINE);
}

/**
 * Command. A frame of `width` px whose outer edge covers the box's closing lines (left/top line pixels are the previous
 * cells' last pixels).
 */
function strokeBox(ctx, b, color, width, dashed = false) {
  if (dashed) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.strokeRect(b.x - 0.5, b.y - 0.5, b.w, b.h);
    return;
  }
  ctx.fillStyle = color;
  const x0 = b.x - 1, y0 = b.y - 1, x1 = b.x + b.w - 1, y1 = b.y + b.h - 1;  // the four line pixel positions
  const inner = width - 1;
  ctx.fillRect(x0, y0, x1 - x0 + 1, width);
  ctx.fillRect(x0, y1 - inner, x1 - x0 + 1, width);
  ctx.fillRect(x0, y0, width, y1 - y0 + 1);
  ctx.fillRect(x1 - inner, y0, width, y1 - y0 + 1);
}

/**
 * Command. Column letters, row numbers, the corner, selected-header highlight, filter buttons and freeze lines.
 */
function drawHeaders(ctx, view, s) {
  const {theme, sheet, selection} = s;
  const {rh, ch, width, height} = view;
  const selCols = new Set(), selRows = new Set(), fullCols = new Set(), fullRows = new Set();
  const maxRow = 1048575, maxCol = 16383;
  for (const g of selection?.ranges ?? []) {
    const whole = g.r1 === 0 && g.r2 === maxRow, wholeRow = g.c1 === 0 && g.c2 === maxCol;
    const panes = view.panes();
    const visCols = [Math.min(...panes.map(p => p.c0)), Math.max(...panes.map(p => p.c1))];
    const visRows = [Math.min(...panes.map(p => p.r0)), Math.max(...panes.map(p => p.r1))];
    for (let c = Math.max(g.c1, visCols[0]); c <= Math.min(g.c2, visCols[1]); c++) { selCols.add(c); if (whole) fullCols.add(c); }
    for (let r = Math.max(g.r1, visRows[0]); r <= Math.min(g.r2, visRows[1]); r++) { selRows.add(r); if (wholeRow) fullRows.add(r); }
  }
  ctx.font = s.headerFont;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  // column header
  ctx.fillStyle = theme.headerBg;
  ctx.fillRect(rh, 0, width - rh, ch);
  ctx.fillRect(0, ch, rh, height - ch);
  const filter = sheet.filter;
  for (const pane of view.panes()) {
    if (pane.y0 === view.ch) {  // panes touching the top: draw their column letters
      ctx.save(); ctx.beginPath(); ctx.rect(pane.x0, 0, pane.x1 - pane.x0, ch); ctx.clip();
      for (let c = pane.c0; c <= pane.c1; c++) {
        const x = view.colX(c), w = view.colW(c);
        if (!w) continue;
        if (selCols.has(c)) { ctx.fillStyle = fullCols.has(c) ? theme.headerFull : theme.headerSel; ctx.fillRect(x, 0, w - 1, ch - 1); }
        ctx.fillStyle = theme.headerLine;
        ctx.fillRect(x + w - 1, 0, 1, ch);
        ctx.fillStyle = selCols.has(c) ? theme.headerSelText : theme.headerText;
        ctx.fillText(colName(c), x + w / 2, ch / 2 + 0.5);
        if (selCols.has(c)) { ctx.fillStyle = theme.accent; ctx.fillRect(x - 1, ch - SELECTION_LINE, w + 1, SELECTION_LINE); }
      }
      ctx.restore();
    }
    if (pane.x0 === view.rh) {
      ctx.save(); ctx.beginPath(); ctx.rect(0, pane.y0, rh, pane.y1 - pane.y0); ctx.clip();
      for (let r = pane.r0; r <= pane.r1; r++) {
        const y = view.rowY(r), h = view.rowH(r);
        if (!h) continue;
        if (selRows.has(r)) { ctx.fillStyle = fullRows.has(r) ? theme.headerFull : theme.headerSel; ctx.fillRect(0, y, rh - 1, h - 1); }
        ctx.fillStyle = theme.headerLine;
        ctx.fillRect(0, y + h - 1, rh, 1);
        const filtered = filter && r > filter.range.r1 && r <= filter.range.r2 && sheet.filterHidden.size;
        ctx.fillStyle = selRows.has(r) ? theme.headerSelText : filtered ? theme.accent : theme.headerText;
        ctx.fillText(String(r + 1), rh / 2, y + h / 2 + 0.5);
        if (selRows.has(r)) { ctx.fillStyle = theme.accent; ctx.fillRect(rh - SELECTION_LINE, y - 1, SELECTION_LINE, h + 1); }
      }
      ctx.restore();
    }
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  // header outer lines and the corner
  ctx.fillStyle = theme.headerLine;
  ctx.fillRect(0, ch - 1, width, 1);
  ctx.fillRect(rh - 1, 0, 1, height);
  ctx.fillStyle = theme.headerBg;
  ctx.fillRect(0, 0, rh - 1, ch - 1);
  ctx.fillStyle = theme.headerText;
  ctx.beginPath();  // the select-all triangle
  const t = Math.round(ch * 0.45);
  ctx.moveTo(rh - 4, ch - 4); ctx.lineTo(rh - 4, ch - 4 - t); ctx.lineTo(rh - 4 - t, ch - 4); ctx.closePath();
  ctx.globalAlpha = 0.45; ctx.fill(); ctx.globalAlpha = 1;
  // freeze lines
  ctx.fillStyle = theme.freezeLine;
  if (view.fc) ctx.fillRect(rh + view.fw - 1, 0, 1, height);
  if (view.fr) ctx.fillRect(0, ch + view.fh - 1, width, 1);
  // filter buttons on the header cells of the filter range
  if (filter) {
    const r = filter.range.r1;
    for (let c = filter.range.c1; c <= filter.range.c2; c++) {
      const b = filterButtonBox(view, r, c);
      if (!b || b.x + b.w <= rh || b.y + b.h <= ch) continue;
      const on = filter.criteria?.[c - filter.range.c1] && (filter.criteria[c - filter.range.c1].values || filter.criteria[c - filter.range.c1].condition);
      ctx.save(); ctx.beginPath(); ctx.rect(rh, ch, width - rh, height - ch); ctx.clip();
      ctx.fillStyle = on ? theme.accent : theme.headerBg;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = theme.headerLine;
      ctx.fillRect(b.x, b.y, b.w, 1); ctx.fillRect(b.x, b.y + b.h - 1, b.w, 1); ctx.fillRect(b.x, b.y, 1, b.h); ctx.fillRect(b.x + b.w - 1, b.y, 1, b.h);
      ctx.fillStyle = on ? theme.accentContrast : theme.headerText;
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2, a = b.w * 0.18;
      ctx.beginPath(); ctx.moveTo(cx - a * 1.4, cy - a * 0.6); ctx.lineTo(cx + a * 1.4, cy - a * 0.6); ctx.lineTo(cx, cy + a * 0.9); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  void rangeName;
}

/**
 * Query. Box of the filter button in a header cell (square, at the cell's right, the cell's height minus its line).
 */
export function filterButtonBox(view, r, c) {
  const x = view.colX(c), y = view.rowY(r), w = view.colW(c), h = view.rowH(r);
  if (!w || !h) return null;
  const size = Math.min(h - 1, w - 1);
  return {x: x + w - 1 - size, y: y + h - 1 - size, w: size, h: size};
}
