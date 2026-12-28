/**
 * Drawing: a scene is a list of plain draw operations in screen (CSS pixel) coordinates. The same scene paints the live
 * canvas and exports as SVG, so the export always matches the screen.
 *
 * Operations:
 *   {op: 'rect', x, y, w, h, fill}
 *   {op: 'lines', coords: number[] (x1, y1, x2, y2, ...), stroke, width}          many straight segments (grid)
 *   {op: 'path', polylines: Float64Array[] (x0, y0, x1, y1, ...), stroke, width, opacity, dash: number[]|null}
 *   {op: 'fill', rings: Float64Array[], fill, opacity}                            all rings in one nonzero fill
 *   {op: 'circle', x, y, r, fill: string|null, stroke: string|null, width}
 *   {op: 'cross', x, y, r, stroke, width}
 *   {op: 'text', x, y, text, sup: string|null, font, size, color, halo: string|null, align: 'left'|'center'|'right', baseline: 'top'|'middle'|'bottom'}
 *   {op: 'image', x, y, w, h, canvas}                                            (raster content, rarely used)
 */

const HALO_WIDTH = 3;  // px of paper-coloured outline behind labels, so a label stays readable over grid lines and curves
const SUP_SCALE = 0.72;  // superscript size relative to its label
const SUP_RAISE = 0.42;  // superscript baseline raised by this share of the font size

/**
 * Command. Paints a scene onto a 2D canvas context (already scaled for devicePixelRatio).
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {object[]} scene
 * @returns {void}
 */
export function drawScene(ctx, scene) {
  for (const op of scene) DRAW[op.op](ctx, op);
}

const DRAW = {
  rect(ctx, op) { ctx.fillStyle = op.fill; ctx.fillRect(op.x, op.y, op.w, op.h); },
  lines(ctx, op) {
    ctx.beginPath();
    const c = op.coords;
    for (let i = 0; i < c.length; i += 4) { ctx.moveTo(c[i], c[i + 1]); ctx.lineTo(c[i + 2], c[i + 3]); }
    ctx.strokeStyle = op.stroke; ctx.lineWidth = op.width; ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.stroke();
  },
  path(ctx, op) {
    ctx.beginPath();
    for (const line of op.polylines) {
      if (line.length < 4) continue;
      ctx.moveTo(line[0], line[1]);
      for (let i = 2; i < line.length; i += 2) ctx.lineTo(line[i], line[i + 1]);
    }
    ctx.strokeStyle = op.stroke; ctx.lineWidth = op.width; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.setLineDash(op.dash ?? []); ctx.globalAlpha = op.opacity ?? 1;
    ctx.stroke();
    ctx.globalAlpha = 1; ctx.setLineDash([]);
  },
  fill(ctx, op) {
    ctx.beginPath();
    for (const ring of op.rings) {
      if (ring.length < 6) continue;
      ctx.moveTo(ring[0], ring[1]);
      for (let i = 2; i < ring.length; i += 2) ctx.lineTo(ring[i], ring[i + 1]);
      ctx.closePath();
    }
    ctx.fillStyle = op.fill; ctx.globalAlpha = op.opacity ?? 1;
    ctx.fill('nonzero');
    ctx.globalAlpha = 1;
  },
  circle(ctx, op) {
    ctx.beginPath();
    ctx.arc(op.x, op.y, op.r, 0, 2 * Math.PI);
    ctx.globalAlpha = op.opacity ?? 1;
    if (op.fill) { ctx.fillStyle = op.fill; ctx.fill(); }
    if (op.stroke) { ctx.strokeStyle = op.stroke; ctx.lineWidth = op.width; ctx.setLineDash([]); ctx.stroke(); }
    ctx.globalAlpha = 1;
  },
  cross(ctx, op) {
    const r = op.r;
    ctx.beginPath();
    ctx.moveTo(op.x - r, op.y - r); ctx.lineTo(op.x + r, op.y + r);
    ctx.moveTo(op.x + r, op.y - r); ctx.lineTo(op.x - r, op.y + r);
    ctx.strokeStyle = op.stroke; ctx.lineWidth = op.width; ctx.lineCap = 'round'; ctx.setLineDash([]);
    ctx.stroke();
  },
  text(ctx, op) {
    const font = `${op.size}px ${op.font}`;
    const supFont = `${op.size * SUP_SCALE}px ${op.font}`;
    ctx.font = font;
    const mainWidth = ctx.measureText(op.text).width;
    ctx.font = supFont;
    const supWidth = op.sup ? ctx.measureText(op.sup).width : 0;
    const total = mainWidth + supWidth;
    const left = op.align === 'center' ? op.x - total / 2 : op.align === 'right' ? op.x - total : op.x;
    ctx.textAlign = 'left';
    ctx.textBaseline = op.baseline === 'top' ? 'top' : op.baseline === 'bottom' ? 'bottom' : 'middle';
    const parts = [[op.text, font, left, op.y], ...(op.sup ? [[op.sup, supFont, left + mainWidth, op.y - op.size * SUP_RAISE]] : [])];
    for (const [text, partFont, x, y] of parts) {
      ctx.font = partFont;
      if (op.halo) { ctx.strokeStyle = op.halo; ctx.lineWidth = HALO_WIDTH; ctx.lineJoin = 'round'; ctx.setLineDash([]); ctx.strokeText(text, x, y); }
      ctx.fillStyle = op.color; ctx.fillText(text, x, y);
    }
  },
  image(ctx, op) { ctx.drawImage(op.canvas, op.x, op.y, op.w, op.h); },
};

/**
 * Pure function. Escapes text for XML.
 *
 * @param {string} text
 * @returns {string}
 * @example escapeXml('a < b & "c"') // 'a &lt; b &amp; &quot;c&quot;'
 */
export function escapeXml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Pure function. SVG path data for polylines (open) or rings (closed), rounded to 0.01 px.
 *
 * @param {Float64Array[]|number[][]} lines
 * @param {boolean} closed
 * @returns {string}
 * @example pathData([[0, 0, 10, 0, 10, 10]], true) // 'M0 0L10 0L10 10Z'
 */
export function pathData(lines, closed) {
  const round = v => Math.round(v * 100) / 100;  // 0.01 px: invisible, keeps files small
  let d = '';
  for (const line of lines) {
    if (line.length < 4) continue;
    d += `M${round(line[0])} ${round(line[1])}`;
    for (let i = 2; i < line.length; i += 2) d += `L${round(line[i])} ${round(line[i + 1])}`;
    if (closed) d += 'Z';
  }
  return d;
}

/**
 * Pure function. The scene as a standalone SVG document string.
 *
 * @param {object[]} scene
 * @param {number} width
 * @param {number} height
 * @returns {string}
 * @example sceneToSvg([{op: 'rect', x: 0, y: 0, w: 10, h: 10, fill: '#fff'}], 10, 10).startsWith('<svg') // true
 */
export function sceneToSvg(scene, width, height) {
  const body = scene.map(op => SVG[op.op](op)).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n${body}\n</svg>\n`;
}

const SVG = {
  rect: op => `<rect x="${op.x}" y="${op.y}" width="${op.w}" height="${op.h}" fill="${op.fill}"/>`,
  lines(op) {
    const lines = [];
    for (let i = 0; i < op.coords.length; i += 4) lines.push([op.coords[i], op.coords[i + 1], op.coords[i + 2], op.coords[i + 3]]);
    return `<path d="${pathData(lines, false)}" stroke="${op.stroke}" stroke-width="${op.width}" fill="none"/>`;
  },
  path: op => `<path d="${pathData(op.polylines, false)}" stroke="${op.stroke}" stroke-width="${op.width}" fill="none" stroke-linejoin="round" stroke-linecap="round"${op.dash ? ` stroke-dasharray="${op.dash.join(' ')}"` : ''}${op.opacity !== undefined ? ` stroke-opacity="${op.opacity}"` : ''}/>`,
  fill: op => `<path d="${pathData(op.rings, true)}" fill="${op.fill}" fill-rule="nonzero"${op.opacity !== undefined ? ` fill-opacity="${op.opacity}"` : ''}/>`,
  circle: op => `<circle cx="${op.x}" cy="${op.y}" r="${op.r}" fill="${op.fill ?? 'none'}"${op.stroke ? ` stroke="${op.stroke}" stroke-width="${op.width}"` : ''}${op.opacity !== undefined ? ` opacity="${op.opacity}"` : ''}/>`,
  cross: op => `<path d="M${op.x - op.r} ${op.y - op.r}L${op.x + op.r} ${op.y + op.r}M${op.x + op.r} ${op.y - op.r}L${op.x - op.r} ${op.y + op.r}" stroke="${op.stroke}" stroke-width="${op.width}" stroke-linecap="round"/>`,
  text(op) {
    const anchor = {left: 'start', center: 'middle', right: 'end'}[op.align];
    const baseline = {top: 'hanging', middle: 'central', bottom: 'text-after-edge'}[op.baseline];
    const sup = op.sup ? `<tspan dy="${-op.size * SUP_RAISE}" font-size="${op.size * SUP_SCALE}">${escapeXml(op.sup)}</tspan>` : '';
    const halo = op.halo ? ` stroke="${op.halo}" stroke-width="${HALO_WIDTH}" stroke-linejoin="round" paint-order="stroke"` : '';
    return `<text x="${op.x}" y="${op.y}" font-family="${escapeXml(op.font)}" font-size="${op.size}" fill="${op.color}" text-anchor="${anchor}" dominant-baseline="${baseline}"${halo}>${escapeXml(op.text)}${sup}</text>`;
  },
  image: op => `<image x="${op.x}" y="${op.y}" width="${op.w}" height="${op.h}" href="${op.canvas.toDataURL('image/png')}"/>`,
};
