/**
 * Conditional-format icon sets: one shape table drawn two ways, on a canvas (the grid) and as SVG markup (the dialogs).
 * Each icon is a list of SVG path shapes in a 16 x 16 box. Index 0 is the icon of the lowest values, index count-1 the
 * icon of the highest (cf.js picks the index; `reverse` is applied there).
 */

const BOX = 16;  // shapes are drawn in a 16 x 16 box, scaled to the requested size
const MID = BOX / 2;
const RING = 6.5;  // circle radius: half a pixel of air inside the box at 16 px
const STAR_OUTER = 7, STAR_INNER = 2.8, STAR_CENTER_Y = 8.4;  // a five-point star; its centre sits a little low so it looks centred
const GLYPH_WIDTH = 1.8;  // stroke of the white marks on the symbol circles
const LINE = 1;  // outline stroke (empty star, quarter ring)
const POLE_WIDTH = 1.2;  // flag pole

/** Icons per set; cf.js reads it to split values into bands. */
export const ICON_COUNTS = {arrows3: 3, arrows5: 5, traffic3: 3, symbols3: 3, stars3: 3, flags3: 3, rating5: 5, quarters5: 5};

/** Default icon colours; drawCfIcon and iconSetSvg take a partial override (e.g. a dark-mode ink). */
export const ICON_COLORS = {red: "#d9453c", orange: "#ea7a2f", yellow: "#e3ad1f", green: "#3a9a4f", blue: "#3b78c2", gold: "#e8a317",
  ink: "#4a5560", faint: "#c9ced3", white: "#ffffff"};

const UP_ARROW = [[8, 1.5], [14.5, 8], [10.5, 8], [10.5, 14.5], [5.5, 14.5], [5.5, 8], [1.5, 8]];  // pointing up, centred on (8, 8)
const ARROW_ANGLES = {down: 180, downRight: 135, right: 90, upRight: 45, up: 0};  // degrees clockwise from up
const FLAG = [[4, 2], [13, 2], [11, 5.25], [13, 8.5], [4, 8.5]];
const BAR_X = [1.5, 5, 8.5, 12], BAR_HEIGHTS = [4, 7, 10, 13], BAR_WIDTH = 2.5, BAR_BOTTOM = 14.5;  // rating5: four signal bars

/**
 * Pure function. A closed SVG path through points, rotated clockwise by `degrees` about the box centre.
 *
 * @param {Array<[number, number]>} points
 * @param {number} [degrees]
 * @returns {string}
 *
 * @example polygonPath([[8, 2], [14, 14], [2, 14]]) // "M8 2L14 14L2 14Z"
 * @example polygonPath([[8, 2]], 90) // "M14 8Z"
 */
export function polygonPath(points, degrees = 0) {
  const a = degrees * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
  const round = n => Math.round(n * 1000) / 1000;
  return points.map(([x, y], i) => {
    const dx = x - MID, dy = y - MID;
    return `${i ? "L" : "M"}${round(MID + dx * cos - dy * sin)} ${round(MID + dx * sin + dy * cos)}`;
  }).join("") + "Z";
}

/**
 * Pure function. SVG path of a full circle.
 *
 * @param {number} cx
 * @param {number} cy
 * @param {number} r
 * @returns {string}
 *
 * @example circlePath(8, 8, 6.5) // "M1.5 8a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0Z"
 */
export const circlePath = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

/**
 * Pure function. SVG path of a pie slice from 12 o'clock, clockwise, covering `fraction` (0 < fraction < 1) of a circle.
 *
 * @param {number} fraction
 * @returns {string}
 *
 * @example piePath(0.25) // "M8 8V1.5A6.5 6.5 0 0 1 14.5 8Z"
 */
export function piePath(fraction) {
  const a = fraction * 2 * Math.PI, x = Math.round((MID + RING * Math.sin(a)) * 1000) / 1000, y = Math.round((MID - RING * Math.cos(a)) * 1000) / 1000;
  return `M${MID} ${MID}V${MID - RING}A${RING} ${RING} 0 ${fraction > 0.5 ? 1 : 0} 1 ${x} ${y}Z`;
}

/**
 * Pure function. The ten corners of the five-point star, clockwise from the top point.
 *
 * @returns {Array<[number, number]>}
 *
 * @example starPoints()[0] // [8, 1.4]
 * @example starPoints().length // 10
 */
function starPoints() {
  return Array.from({length: 10}, (_, k) => {
    const a = k * Math.PI / 5, r = k % 2 ? STAR_INNER : STAR_OUTER;
    return [Math.round((MID + r * Math.sin(a)) * 1000) / 1000, Math.round((STAR_CENTER_Y - r * Math.cos(a)) * 1000) / 1000];
  });
}

/**
 * Pure function. The shapes of one icon: SVG paths in a 16 x 16 box, each filled and/or stroked.
 *
 * @param {string} set - Key of ICON_COUNTS
 * @param {number} index - 0 (lowest values) .. count - 1 (highest)
 * @param {Partial<typeof ICON_COLORS>} [colors] - Overrides of ICON_COLORS
 * @returns {Array<{d: string, fill?: string, stroke?: string, width?: number}>}
 *
 * @example iconShapes("traffic3", 2) // [{d: "M1.5 8a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0Z", fill: "#3a9a4f"}]
 * @example iconShapes("arrows3", 0)[0].fill // "#d9453c" (a red arrow pointing down)
 */
export function iconShapes(set, index, colors = {}) {
  const k = {...ICON_COLORS, ...colors};
  const count = ICON_COUNTS[set];
  if (!count) throw new Error(`Unknown icon set "${set}"`);
  if (!(Number.isInteger(index) && index >= 0 && index < count)) throw new Error(`Icon index ${index} is outside ${set} (0..${count - 1})`);
  const arrow = (angle, fill) => [{d: polygonPath(UP_ARROW, angle), fill}];
  const circle = fill => ({d: circlePath(MID, MID, RING), fill});
  switch (set) {
    case "arrows3": return arrow(...[[ARROW_ANGLES.down, k.red], [ARROW_ANGLES.right, k.yellow], [ARROW_ANGLES.up, k.green]][index]);
    case "arrows5": return arrow(...[[ARROW_ANGLES.down, k.red], [ARROW_ANGLES.downRight, k.orange], [ARROW_ANGLES.right, k.yellow],
      [ARROW_ANGLES.upRight, k.yellow], [ARROW_ANGLES.up, k.green]][index]);
    case "traffic3": return [circle([k.red, k.yellow, k.green][index])];
    case "symbols3": {
      const glyph = ["M5.5 5.5L10.5 10.5M10.5 5.5L5.5 10.5", "M8 4.2V9M8 11.6V11.7", "M4.8 8.2L7 10.4L11.2 5.8"][index];
      return [circle([k.red, k.yellow, k.green][index]), {d: glyph, stroke: k.white, width: GLYPH_WIDTH}];
    }
    case "stars3": {
      const star = starPoints(), outline = {d: polygonPath(star), stroke: k.gold, width: LINE};
      if (index === 0) return [outline];
      if (index === 1) return [{d: polygonPath([...star.slice(5), star[0]]), fill: k.gold}, outline];  // left half: from the bottom inner corner round to the top
      return [{d: polygonPath(star), fill: k.gold}, outline];
    }
    case "flags3": return [{d: `M3.5 1.5V14.5`, stroke: k.ink, width: POLE_WIDTH}, {d: polygonPath(FLAG), fill: [k.red, k.yellow, k.green][index]}];
    case "rating5": return BAR_X.map((x, i) => ({d: `M${x} ${BAR_BOTTOM}V${BAR_BOTTOM - BAR_HEIGHTS[i]}h${BAR_WIDTH}V${BAR_BOTTOM}Z`, fill: i < index ? k.blue : k.faint}));
    case "quarters5": {
      const ring = {d: circlePath(MID, MID, RING), stroke: k.ink, width: LINE};
      if (index === 0) return [ring];
      if (index === count - 1) return [{d: circlePath(MID, MID, RING), fill: k.ink}, ring];
      return [{d: piePath(index / (count - 1)), fill: k.ink}, ring];
    }
  }
}

/**
 * Command. Paints one icon on a 2D canvas context, its top-left at (x, y), `size` pixels square. Restores the context state.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} set - Key of ICON_COUNTS
 * @param {number} index - 0 (lowest values) .. count - 1
 * @param {number} x
 * @param {number} y
 * @param {number} size
 * @param {Partial<typeof ICON_COLORS>} [colors]
 * @returns {void}
 *
 * @example drawCfIcon(ctx, "arrows3", 2, 4, 3, 14) // paints a green up arrow in the 14 px square at (4, 3)
 */
export function drawCfIcon(ctx, set, index, x, y, size, colors) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / BOX, size / BOX);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const shape of iconShapes(set, index, colors)) {
    const path = new Path2D(shape.d);
    if (shape.fill) { ctx.fillStyle = shape.fill; ctx.fill(path); }
    if (shape.stroke) { ctx.strokeStyle = shape.stroke; ctx.lineWidth = shape.width; ctx.stroke(path); }
  }
  ctx.restore();
}

/**
 * Pure function. SVG markup of one icon (viewBox only: size it with CSS).
 *
 * @param {string} set - Key of ICON_COUNTS
 * @param {number} index - 0 (lowest values) .. count - 1
 * @param {Partial<typeof ICON_COLORS>} [colors]
 * @returns {string}
 *
 * @example iconSetSvg("traffic3", 0)
 * // '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0Z" fill="#d9453c"/></svg>'
 */
export function iconSetSvg(set, index, colors) {
  const paths = iconShapes(set, index, colors).map(({d, fill, stroke, width}) =>
    `<path d="${d}" fill="${fill ?? "none"}"${stroke ? ` stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"` : ""}/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BOX} ${BOX}" aria-hidden="true">${paths.join("")}</svg>`;
}
