/**
 * How the words of an in-world sign are laid out, and the rules that decide whether a player can read them. Pure code, no canvas and no three.js, so the
 * sign test (tests/signs.mjs) runs the very same fitting the game draws with. The text plane (landmarks/props.js) paints with `fitText`; the reading view
 * (ui/SignReader.svelte) shows the same strings; the test judges every sign kind with `judge`.
 */

/** Colours of the plane styles: background, text, border. The reading view paints its picture of the sign from the same table. */
export const STYLES = {
  sign: {bg: "#5a3c22", fg: "#f2e6c8", edge: "#2e1c0e"},
  plaque: {bg: "#e4e0d4", fg: "#2c2a28", edge: "#8a847a"},
  screen: {bg: "#0c1a24", fg: "#7fe8ff", edge: "#1c2c38"},
  warning: {bg: "#d8b030", fg: "#241c08", edge: "#241c08"},
  chalk: {bg: "#2a2e2c", fg: "#d8d4c0", edge: "#4a4e48"},
};

/** Canvas pixels per block of a text plane (a pixel look: no smoothing). */
export const PIXELS_PER_BLOCK = 20;
/** Share of the plane's height a line of text takes at most, the line spacing, the share of the height all lines may use, and the share of the width a line may use. */
export const LINE_SHARE = 0.72, LINE_SPACING = 1.1, HEIGHT_USE = 0.9, WIDTH_USE = 0.94;
/** Share of the width the wrapping uses when it counts characters, and the width of one character as a share of the font size (the pixel faces are about this wide). */
export const WRAP_USE = 0.92, CHAR_WIDTH = 0.5;
/** Fewest characters a wrapped line may hold: below this the wrap would cut every word. */
const MIN_COLUMNS = 4;
/** The fitting loop shrinks the font by this many canvas pixels a step (1: with 2, a board whose first size is odd could never land on a size of 10). */
const SHRINK_STEP = 1;
/** The fitting loop has to stop somewhere: a font of 1 canvas pixel is the last size a canvas can draw (0 draws nothing). */
const LAST_SIZE = 1;

/** The rules a sign must pass to count as readable. The reasons sit with each number. */
export const LEGIBLE = {
  /** Smallest font (canvas pixels at PIXELS_PER_BLOCK) that stays readable: the pixel faces ("Jersey 10") are drawn on a 10 pixel grid, so a smaller font loses letter shapes. */
  minFontPx: 10,
  /** The distance (blocks) a sign has to be readable from: the owner's rule is 8 blocks, about the width of a village street. */
  distance: 8,
  /** Window height (pixels) and vertical field of view (degrees) of the reference screen: the default 78 degree view (settings.js) on a 720p window, the smallest common one. */
  screenHeight: 720, fov: 78,
  /** Smallest font height on the reference screen (pixels): a 16 pixel font is the smallest a first-grade reader gets through without squinting. */
  minScreenPx: 16,
  /** Smallest contrast ratio (WCAG, 1 to 21) of the text on its board: 4.5 is the AA level for normal text. */
  minContrast: 4.5,
};

/**
 * Pure function. Where the picture and the words of a board go, in the board's own unit. A board at least as wide as it is tall has the picture in a square at the left (as tall as the
 * board, but at most half its width: the words keep at least half the width) and the words beside it. A tall narrow board (a banner) has the picture in a square at the top, as wide as the board,
 * and the words below. Both leave the words a room above zero at any board size, which a board has to have to ever be made readable: an icon as tall as a banner is wide left the words no
 * width, so the board never became readable and the growth loop of `growthFor` never ended, which froze the game next to any shop with a banner sign. Without an icon the words have the whole board.
 *
 * @param {number} w - board width
 * @param {number} h - board height (same unit)
 * @param {boolean} icon - whether the board has a picture
 * @returns {{icon: {x: number, y: number, side: number}|null, text: {x: number, y: number, w: number, h: number}}} the picture's square and the words' rectangle, from the board's top left
 *
 * @example textBox(4.6, 1.2, true) // {icon: {x: 0, y: 0, side: 1.2}, text: {x: 1.2, y: 0, w: 3.4, h: 1.2}} (a wide board: the picture at the left)
 * @example textBox(2, 1.4, true).text.w // 1 (the picture takes half the width, not 1.4)
 * @example textBox(1.3, 3.2, true) // {icon: {x: 0, y: 0, side: 1.3}, text: {x: 0, y: 1.3, w: 1.3, h: 1.9}} (a banner: the picture on top)
 * @example textBox(2, 1, false).text // {x: 0, y: 0, w: 2, h: 1}
 */
export function textBox(w, h, icon) {
  if (!icon) return {icon: null, text: {x: 0, y: 0, w, h}};
  if (w < h) return {icon: {x: 0, y: 0, side: w}, text: {x: 0, y: w, w, h: h - w}};
  const side = Math.min(h, w / 2);
  return {icon: {x: 0, y: 0, side}, text: {x: side, y: 0, w: w - side, h}};
}

/**
 * Pure function. The lines of a text, wrapped to a column count (existing newlines kept).
 *
 * @param {string} text
 * @param {number} columns - characters per line
 * @returns {string[]}
 *
 * @example wrapText("STAY INSIDE AFTER DARK", 10) // ["STAY", "INSIDE", "AFTER DARK"]
 */
export function wrapText(text, columns) {
  const out = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      if (line && (line + " " + word).length > columns) { out.push(line); line = word; } else line = line ? line + " " + word : word;
    }
    out.push(line);
  }
  return out;
}

/**
 * Pure function. Wraps a text and finds the biggest font that fits a board: the same loop the text plane paints with.
 *
 * @param {string} text
 * @param {number} width - board width in canvas pixels, less the icon if the board has one
 * @param {number} height - board height in canvas pixels
 * @param {(line: string, size: number) => number} widthOf - how wide a line is at a font size (the canvas measures it; the test uses a flat estimate)
 * @returns {{size: number, lines: string[]}} font size (canvas pixels) and the wrapped lines
 *
 * @example fitText("BAKERY", 92, 24, (l, s) => l.length * s * 0.5) // {size: 17, lines: ["BAKERY"]}
 * @example fitText("RIDGE TRAIL\nRIVER 70 DOWN\nSTEEP. NO SHADE.", 72, 24, (l, s) => l.length * s * 0.5).size // 6 (too much text for a small board)
 */
export function fitText(text, width, height, widthOf) {
  if (!(Number.isFinite(width) && Number.isFinite(height))) throw new RangeError(`fitText: the board size must be a number, got ${width} x ${height} for ${JSON.stringify(text)}`); // with NaN no size ever fits, the loop below would not end
  let size = Math.floor(height * LINE_SHARE), lines;
  for (;;) {
    const columns = Math.max(MIN_COLUMNS, Math.floor((width * WRAP_USE) / (size * CHAR_WIDTH)));
    lines = wrapText(text, columns);
    if (lines.length * size * LINE_SPACING <= height * HEIGHT_USE && lines.every(l => widthOf(l, size) <= width * WIDTH_USE) || size <= LAST_SIZE) break;
    size -= SHRINK_STEP;
  }
  return {size, lines};
}

/**
 * Pure function. Relative luminance of a "#rrggbb" colour (WCAG), 0 to 1.
 * @example luminance("#ffffff") // 1
 */
export function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Pure function. WCAG contrast ratio of two "#rrggbb" colours, 1 (same) to 21 (black on white).
 * @example contrast("#000000", "#ffffff") // 21
 * @example contrast("#5a3c22", "#f2e6c8").toFixed(1) // "8.3": the sign style
 */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Pure function. How tall a length of the world looks on the reference screen, in pixels.
 *
 * @param {number} blocks - length in blocks, facing the viewer
 * @param {number} distance - blocks away
 * @param {number} [fov] - vertical field of view in degrees
 * @param {number} [screenHeight] - window height in pixels
 * @example screenPixels(1, 8, 78, 720) // 55.5 (one block at 8 blocks, a 720p window, the 78 degree view)
 */
export function screenPixels(blocks, distance, fov = LEGIBLE.fov, screenHeight = LEGIBLE.screenHeight) {
  return (blocks / distance) * (screenHeight / 2) / Math.tan((fov * Math.PI / 360));
}

/**
 * Pure function. Judges one text plane against the legibility rules. The width of a line is estimated flat (CHAR_WIDTH of the font size), so the
 * verdict is the game's own fit, within the difference between the real font and the estimate.
 *
 * @param {{text?: string, texts?: string[], w: number, h: number, icon?: string, style?: string, colors?: {bg: string, fg: string, edge: string}}} spec - a textplane record (landmarks/props.js); `colors` replaces the style's
 * @returns {{ok: boolean, why: string[], fontPx: number, screenPx: number, ratio: number}}
 *
 * @example judge({text: "BAKERY", w: 4.6, h: 1.2, icon: "bread", style: "sign"}).ok // true
 * @example judge({text: "RIDGE TRAIL\nRIVER 70 DOWN\nSTEEP. NO SHADE.", w: 3.6, h: 1.2, style: "sign"}).why // ["font 6 px is under 10 px"]
 */
export function judge(spec) {
  const w = Math.max(32, Math.round(spec.w * PIXELS_PER_BLOCK)), h = Math.max(16, Math.round(spec.h * PIXELS_PER_BLOCK));
  const room = textBox(w, h, !!spec.icon).text;
  const style = spec.colors ?? STYLES[spec.style ?? "sign"] ?? STYLES.sign;
  const texts = spec.texts ?? [spec.text];
  const fonts = texts.map(t => fitText(t, room.w, room.h, (l, s) => l.length * s * CHAR_WIDTH).size), fontPx = Math.min(...fonts);
  const screenPx = screenPixels(fontPx / PIXELS_PER_BLOCK, LEGIBLE.distance), ratio = contrast(style.bg, style.fg), why = [];
  if (fontPx < LEGIBLE.minFontPx) why.push(`font ${fontPx} px is under ${LEGIBLE.minFontPx} px`);
  if (screenPx < LEGIBLE.minScreenPx) why.push(`${screenPx.toFixed(0)} px on screen at ${LEGIBLE.distance} blocks is under ${LEGIBLE.minScreenPx} px`);
  if (ratio < LEGIBLE.minContrast) why.push(`contrast ${ratio.toFixed(1)} is under ${LEGIBLE.minContrast}`);
  return {ok: !why.length, why, fontPx, screenPx, ratio};
}

/**
 * Pure function. The smallest uniform growth factor (at least 1) that makes a text plane pass the font rules, found by trying 5 percent steps. A plane that
 * already passes returns 1. Used by the text plane itself, so a sign built too small for its words grows to be readable instead of drawing mush.
 *
 * @param {object} spec - as for `judge`
 * @returns {number}
 *
 * @example growthFor({text: "BAKERY", w: 4.6, h: 1.2, icon: "bread"}) // 1
 * @example growthFor({text: "RIDGE TRAIL\nRIVER 70 DOWN\nSTEEP. NO SHADE.", w: 3.6, h: 1.2}) > 1 // true
 * @example growthFor({text: "FURNITURE AND DECOR", w: 1.3, h: 3, icon: "chair_oak"}) > 1 // true: a tall banner with a picture grows and stops (it used to grow for ever)
 */
export function growthFor(spec) {
  if (!(spec.w > 0 && spec.h > 0)) throw new RangeError(`growthFor: a board needs a size above 0, got ${spec.w} x ${spec.h} for ${JSON.stringify(spec.text ?? spec.texts)}`); // a board of no size is never readable at any growth: the loop below would not end
  const GROW_STEP = 1.05; // finer than the eye notices on a board, coarse enough to stop in a few tries
  let k = 1;
  while (judge({...spec, w: spec.w * k, h: spec.h * k}).fontPx < LEGIBLE.minFontPx) k *= GROW_STEP; // terminates: a bigger board always fits a bigger font
  return k;
}
