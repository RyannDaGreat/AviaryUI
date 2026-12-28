// Animated title presets, drawn with Canvas 2D on a cleared, transparent canvas of the output size. Works with
// HTMLCanvasElement and OffscreenCanvas contexts (nothing here touches the DOM).
//
// TITLE FIELDS (clip.title; defaultTitle(preset) fills every one):
//   text           main text; "\n" starts a new line
//   subtitle       second text (role in the lower third, the line under split and cinematic); "" for none
//   preset         a TITLE_PRESETS id
//   font, weight   CSS family and weight (TITLE_FONTS lists the bundled families and their weights)
//   italic         bool
//   size           main text size in px at 1080p (scaled by height / 1080, so every resolution frames the same)
//   subtitleSize   subtitle size as a fraction of size
//   color, accent  [r, g, b] 0..1: text colour; accent for bars, cursors, glows, highlights
//   align          "left" | "center" | "right": line alignment around the anchor
//   x, y           the anchor in frame fractions (0..1, y down): the block's centre (left/right edge for those aligns)
//   letterSpacing  extra space between letters in em (0.1 = a tenth of the size)
//   lineHeight     line spacing in em
//   shadow         0..1 soft drop shadow (readability over footage)
//   inDuration     seconds the in-animation takes from the clip start
//   outDuration    seconds the out-animation takes before the clip end
//   (a clip shorter than inDuration + outDuration shares its length between them proportionally)

import {TITLE_FONTS, fontsReady} from "./fonts.js";

export {TITLE_FONTS, fontsReady};

/** The presets, in menu order. */
export const TITLE_PRESETS = [
  {id: "rise", name: "Letter rise", icon: "mdi:arrow-up-bold-outline"},
  {id: "typewriter", name: "Typewriter", icon: "mdi:typewriter"},
  {id: "pop", name: "Scale pop", icon: "mdi:star-four-points-outline"},
  {id: "tracking", name: "Tracking expand", icon: "mdi:arrow-expand-horizontal"},
  {id: "wipe", name: "Bar wipe", icon: "mdi:format-color-highlight"},
  {id: "glitch", name: "Glitch", icon: "mdi:vector-difference"},
  {id: "neon", name: "Neon sign", icon: "mdi:lightbulb-on-outline"},
  {id: "slam", name: "Word slam", icon: "mdi:flash-outline"},
  {id: "lowerThird", name: "Lower third", icon: "mdi:card-account-details-outline"},
  {id: "shimmer", name: "Gold shimmer", icon: "mdi:shimmer"},
  {id: "split", name: "Split reveal", icon: "mdi:view-split-horizontal"},
  {id: "cinematic", name: "Cinematic", icon: "mdi:movie-open-outline"},
  {id: "flip", name: "Letter flip", icon: "mdi:rotate-3d-variant"},
  {id: "outline", name: "Outline to fill", icon: "mdi:format-text-variant-outline"},
];

const BASE_TITLE = {
  text: "Penguin Motion", subtitle: "", font: "Futura PT Medium", weight: 400, italic: false, size: 120, subtitleSize: 0.36,
  color: [1, 1, 1], accent: [0.48, 0.64, 0.97], align: "center", x: 0.5, y: 0.5, letterSpacing: 0, lineHeight: 1.1,
  shadow: 0.35, inDuration: 1, outDuration: 0.6,
};

// Each preset's look: the fields it changes from BASE_TITLE.
const PRESET_LOOKS = {
  rise: {text: "Into the Blue", font: "Futura PT Medium", size: 130, inDuration: 1.1},
  typewriter: {text: "log 01: the ice is singing", font: "JetBrains Mono", weight: 400, size: 64, accent: [0.4, 1, 0.7], inDuration: 1.8, outDuration: 0.8},
  pop: {text: "Let's Go!", font: "Space Grotesk", weight: 700, size: 150, accent: [1, 0.78, 0.25], inDuration: 0.7, outDuration: 0.4},
  tracking: {text: "BEYOND THE HORIZON", font: "Futura PT Book", size: 84, letterSpacing: 0.2, inDuration: 1.6, outDuration: 1},
  wipe: {text: "Chapter One", subtitle: "", font: "Inter", weight: 800, size: 120, accent: [1, 0.36, 0.42], inDuration: 1, outDuration: 0.8},
  glitch: {text: "SIGNAL LOST", font: "Space Grotesk", weight: 700, size: 140, accent: [0.2, 1, 0.9], inDuration: 0.8, outDuration: 0.6},
  neon: {text: "Open Late", font: "Pacifico", size: 150, color: [1, 0.93, 0.97], accent: [1, 0.25, 0.65], shadow: 0, inDuration: 1.2, outDuration: 0.6},
  slam: {text: "BIGGER\nFASTER LOUDER", font: "Bebas Neue", size: 190, accent: [1, 0.82, 0.2], lineHeight: 0.95, inDuration: 1.2, outDuration: 0.4},
  lowerThird: {text: "Ada Fernsby", subtitle: "Expedition lead · South Georgia", font: "Inter", weight: 600, size: 64, subtitleSize: 0.55,
    align: "left", x: 0.08, y: 0.8, accent: [1, 0.62, 0.2], inDuration: 0.9, outDuration: 0.6},
  shimmer: {text: "Golden Hour", font: "DM Serif Display", size: 150, color: [1, 0.84, 0.5], accent: [1, 0.98, 0.88], inDuration: 1.2, outDuration: 0.8},
  split: {text: "NORTHERN LIGHTS", subtitle: "a winter in the far north", font: "Futura PT Medium", size: 100, letterSpacing: 0.12,
    subtitleSize: 0.34, accent: [0.4, 1, 0.75], inDuration: 1.3, outDuration: 0.8},
  cinematic: {text: "THE LONG MIGRATION", subtitle: "IN CINEMAS THIS WINTER", font: "Futura PT Medium", size: 86, letterSpacing: 0.32,
    subtitleSize: 0.38, inDuration: 2, outDuration: 1.2},
  flip: {text: "Flip the Script", font: "Space Grotesk", weight: 700, size: 130, accent: [0.55, 0.45, 1], inDuration: 1.2, outDuration: 0.8},
  outline: {text: "Draw It Out", font: "Playfair Display", weight: 700, size: 150, accent: [1, 0.55, 0.3], inDuration: 1.8, outDuration: 0.8},
};

/**
 * Pure function. A new title with every field set to the preset's look (see TITLE FIELDS at the top of this file).
 *
 * @param {string} [preset] - a TITLE_PRESETS id
 * @returns {object}
 *
 * @example defaultTitle("typewriter").font // "JetBrains Mono"
 * @example defaultTitle("lowerThird").align // "left"
 */
export function defaultTitle(preset = "rise") {
  if (!PRESET_LOOKS[preset]) throw new Error(`Unknown title preset "${preset}"`);
  return structuredClone({...BASE_TITLE, ...PRESET_LOOKS[preset], preset});
}

// ───────────────────────────── Pure helpers: timing and easing ─────────────────────────────

/** Pure function. Clamps x to 0..1. @example clamp01(1.4) // 1 */
const clamp01 = x => Math.min(Math.max(x, 0), 1);
/** Pure function. Cubic ease out. @example easeOutCubic(0.5) // 0.875 */
const easeOutCubic = x => 1 - (1 - x) ** 3;
/** Pure function. Cubic ease in. @example easeInCubic(0.5) // 0.125 */
const easeInCubic = x => x ** 3;
/** Pure function. Cubic ease in and out. @example easeInOutCubic(0.25) // 0.0625 */
const easeInOutCubic = x => x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
/** Pure function. Exponential ease out. @example easeOutExpo(0.5).toFixed(3) // "0.969" */
const easeOutExpo = x => x >= 1 ? 1 : 1 - 2 ** (-10 * x);
/**
 * Pure function. Ease out that overshoots past 1 and settles (the "pop").
 *
 * @example easeOutBack(0.6, 1.7).toFixed(2) // "1.10"
 */
const easeOutBack = (x, overshoot = 1.70158) => 1 + (overshoot + 1) * (x - 1) ** 3 + overshoot * (x - 1) ** 2;
/** Pure function. Ease in that pulls back below 0 first. @example easeInBack(0.2).toFixed(3) // "-0.046" */
const easeInBack = (x, overshoot = 1.70158) => (overshoot + 1) * x ** 3 - overshoot * x ** 2;
/** Pure function. Linear interpolation. @example lerp(10, 20, 0.25) // 12.5 */
const lerp = (a, b, k) => a + (b - a) * k;

/**
 * Pure function. Deterministic pseudo-random 0..1 from two numbers (flicker and glitch patterns that repeat exactly on
 * every render of the same frame, so preview and export agree).
 *
 * @example hash(3, 7) === hash(3, 7) // true
 * @example hash(3, 7) >= 0 && hash(3, 7) < 1 // true
 */
function hash(a, b = 0) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Pure function. In and out progress at clip time t. A clip shorter than inDuration + outDuration shares its length
 * between the two in the same proportion.
 *
 * @param {number} t - seconds from the clip start
 * @param {number} duration - the clip length in seconds
 * @param {{inDuration: number, outDuration: number}} title
 * @returns {{in: number, out: number, inD: number, outD: number}} in: 0..1 (1 when done), out: 0..1 (0 until it starts)
 *
 * @example phases(0.5, 5, {inDuration: 1, outDuration: 0.5}).in // 0.5
 * @example phases(4.75, 5, {inDuration: 1, outDuration: 0.5}).out // 0.5
 * @example phases(0.5, 1, {inDuration: 1, outDuration: 1}).in // 1 (each half a second)
 */
export function phases(t, duration, title) {
  const total = title.inDuration + title.outDuration;
  const share = total > duration && total > 0 ? duration / total : 1;
  const inD = title.inDuration * share, outD = title.outDuration * share;
  return {
    in: inD > 0 ? clamp01(t / inD) : (t >= 0 ? 1 : 0),
    out: outD > 0 ? clamp01((t - (duration - outD)) / outD) : (t >= duration ? 1 : 0),
    inD, outD,
  };
}

/**
 * Pure function. Staggered progress of item i of n: each item runs over (1 - spread) of the whole, starting evenly
 * spaced across the first `spread`.
 *
 * @param {number} p - overall progress 0..1
 * @param {number} i - item index
 * @param {number} n - item count
 * @param {number} spread - 0 (all together) .. <1 (strictly one after another)
 * @returns {number} 0..1
 *
 * @example stagger(0.5, 0, 3, 0.5) // 1 (the first item has finished)
 * @example stagger(0.5, 2, 3, 0.5) // 0 (the last has not started)
 */
export function stagger(p, i, n, spread) {
  if (n <= 1) return clamp01(p);
  return clamp01((p - spread * i / (n - 1)) / (1 - spread));
}

/**
 * Pure function. A CSS colour from [r, g, b] 0..1 and an alpha.
 *
 * @example css([1, 0.5, 0], 0.5) // "rgba(255,128,0,0.5)"
 */
export function css(rgb, alpha = 1) {
  const [r, g, b] = rgb.map(c => Math.round(clamp01(c) * 255));
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Pure function. The CSS font shorthand of a title at a pixel size.
 *
 * @example fontString({font: "Inter", weight: 600, italic: false}, 64) // '600 64px "Inter"'
 */
export function fontString(title, px) {
  return `${title.italic ? "italic " : ""}${title.weight} ${px}px "${title.font}"`;
}

/**
 * Pure function. Splits a line's characters into words: [{start, end}] index ranges (end exclusive), spaces excluded.
 *
 * @example wordRanges([..."big red"]) // [{start: 0, end: 3}, {start: 4, end: 7}]
 */
export function wordRanges(chars) {
  const words = [];
  let start = -1;
  chars.forEach((ch, i) => {
    const space = /\s/.test(ch);
    if (!space && start < 0) start = i;
    if (space && start >= 0) { words.push({start, end: i}); start = -1; }
  });
  if (start >= 0) words.push({start, end: chars.length});
  return words;
}

// ───────────────────────────── Layout ─────────────────────────────

const PREFIX_CACHE = new Map();       // font + line -> prefix widths; text rarely changes, so this stays small
const PREFIX_CACHE_LIMIT = 512;       // cleared past this so a long editing session cannot grow memory without bound

/**
 * Query (reads font metrics from ctx; caches them). The left offset of every character of a line without extra
 * spacing (kerning kept: offsets are prefix widths), plus each character's own width.
 *
 * @param {CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D} ctx - font already set
 * @param {string[]} chars
 * @returns {{offsets: number[], widths: number[], total: number}}
 */
function prefixWidths(ctx, chars) {
  const key = `${ctx.font}|${chars.join("")}`;
  let entry = PREFIX_CACHE.get(key);
  if (entry) return entry;
  const offsets = [], widths = [];
  let prefix = "";
  for (const ch of chars) {
    offsets.push(ctx.measureText(prefix).width);
    widths.push(ctx.measureText(ch).width);
    prefix += ch;
  }
  entry = {offsets, widths, total: ctx.measureText(prefix).width};
  if (PREFIX_CACHE.size > PREFIX_CACHE_LIMIT) PREFIX_CACHE.clear();
  PREFIX_CACHE.set(key, entry);
  return entry;
}

/**
 * Query (font metrics). Lays out a block of text: every glyph's left x and baseline y, the cap height and the bounding
 * box. Sets ctx.font.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text - may contain "\n"
 * @param {object} style - {font, weight, italic, align, lineHeight}
 * @param {number} px - font size in output pixels
 * @param {number} spacing - extra letter spacing in em
 * @param {number} anchorX - output pixels: block centre (align center) or the left/right edge
 * @param {number} centerY - output pixels: the vertical centre of the block (cap top of the first line to the last baseline)
 * @returns {{px, cap, font, glyphs: {ch, x, y, w, line, index}[], lines: {glyphs, width, left, y}[], box: {left, right, top, bottom}}}
 */
function layoutText(ctx, text, style, px, spacing, anchorX, centerY) {
  ctx.font = fontString(style, px);
  const cap = ctx.measureText("H").actualBoundingBoxAscent || px * 0.7;
  const track = spacing * px;
  const lineGap = px * style.lineHeight;
  const rows = text.split("\n");
  const firstBaseline = centerY - (cap + lineGap * (rows.length - 1)) / 2 + cap;
  const glyphs = [], lines = [];
  rows.forEach((row, lineIndex) => {
    const chars = [...row];
    const {offsets, widths, total} = prefixWidths(ctx, chars);
    const width = total + track * Math.max(chars.length - 1, 0);
    const left = style.align === "left" ? anchorX : style.align === "right" ? anchorX - width : anchorX - width / 2;
    const y = firstBaseline + lineIndex * lineGap;
    const lineGlyphs = chars.map((ch, i) => ({ch, x: left + offsets[i] + track * i, y, w: widths[i], line: lineIndex, index: glyphs.length + i}));
    glyphs.push(...lineGlyphs);
    lines.push({glyphs: lineGlyphs, width, left, y});
  });
  const box = {
    left: Math.min(...lines.map(line => line.left)), right: Math.max(...lines.map(line => line.left + line.width)),
    top: firstBaseline - cap, bottom: firstBaseline + lineGap * (rows.length - 1),
  };
  return {px, cap, font: ctx.font, glyphs, lines, box};
}

/**
 * Query (font metrics). The main text's layout for a title at the output size.
 *
 * @returns {ReturnType<typeof layoutText>}
 */
function layoutTitle(ctx, title, width, height, {spacing = title.letterSpacing, centerY = title.y * height} = {}) {
  return layoutText(ctx, title.text, title, title.size * height / 1080, spacing, title.x * width, centerY);
}

/**
 * Query (font metrics). The subtitle's layout, its cap top `gap` em of the main size below `top`.
 *
 * @returns {ReturnType<typeof layoutText>}
 */
function layoutSubtitle(ctx, title, width, height, top, {weight = 400, spacing = title.letterSpacing} = {}) {
  const px = title.size * title.subtitleSize * height / 1080;
  ctx.font = fontString({...title, weight}, px);
  const cap = ctx.measureText("H").actualBoundingBoxAscent || px * 0.7;
  const rows = title.subtitle.split("\n").length;
  const blockH = cap + px * title.lineHeight * (rows - 1);
  return layoutText(ctx, title.subtitle, {...title, weight}, px, spacing, title.x * width, top + blockH / 2);
}

// ───────────────────────────── Drawing primitives ─────────────────────────────

/** Command. Sets (or clears, for strength 0) the soft drop shadow on ctx. */
function setShadow(ctx, title, px, strength = title.shadow) {
  ctx.shadowColor = strength > 0 ? `rgba(0,0,0,${strength})` : "transparent";
  ctx.shadowBlur = strength > 0 ? px * 0.12 : 0;
  ctx.shadowOffsetY = strength > 0 ? px * 0.03 : 0;
}

/**
 * Command. Draws one glyph transformed about its centre (cap-height middle). Paint is the fill by default.
 *
 * @param {CanvasRenderingContext2D} ctx - font, fillStyle and shadow already set
 * @param {{ch, x, y, w}} glyph
 * @param {{font: string, cap: number}} layout - the glyph's layout (its font is set here: layouts may be made in any order)
 * @param {{dx?, dy?, scale?, scaleX?, scaleY?, rotate?, skewX?, alpha?, blur?}} motion
 * @param {(ctx, ch: string, x: number, y: number) => void} [paint]
 */
function drawGlyph(ctx, glyph, layout, motion, paint = (c, ch, x, y) => c.fillText(ch, x, y)) {
  const {dx = 0, dy = 0, scale = 1, scaleX = 1, scaleY = 1, rotate = 0, skewX = 0, alpha = 1, blur = 0} = motion;
  if (alpha <= 0.002 || glyph.ch === " ") return;
  const cap = layout.cap;
  ctx.save();
  ctx.font = layout.font;
  ctx.globalAlpha *= clamp01(alpha);
  if (blur > 0.25) ctx.filter = `blur(${blur.toFixed(2)}px)`;
  ctx.translate(glyph.x + glyph.w / 2 + dx, glyph.y - cap / 2 + dy);
  if (rotate) ctx.rotate(rotate);
  if (skewX) ctx.transform(1, 0, skewX, 1, 0, 0);
  ctx.scale(scale * scaleX, scale * scaleY);
  paint(ctx, glyph.ch, -glyph.w / 2, cap / 2);
  ctx.restore();
}

/**
 * Command. Draws every glyph of a layout in place, untransformed: for gradient fills, which canvas evaluates in the
 * current transform (drawGlyph's per-glyph transform would shift the gradient onto every glyph).
 */
function drawLayoutFlat(ctx, layout) {
  ctx.font = layout.font;
  for (const glyph of layout.glyphs) if (glyph.ch !== " ") ctx.fillText(glyph.ch, glyph.x, glyph.y);
}

/** Command. Draws every glyph of a layout with no motion. */
function drawLayout(ctx, layout) {
  for (const glyph of layout.glyphs) drawGlyph(ctx, glyph, layout, {});
}

/**
 * Command. The generic subtitle: under the main block, fading and rising in after the main text, out with it.
 *
 * @param {number} p - 0..1 visibility progress
 */
function drawSubtitle(ctx, title, layout, width, height, p) {
  if (!title.subtitle || p <= 0) return;
  const sub = layoutSubtitle(ctx, title, width, height, layout.box.bottom + layout.px * 0.45);
  ctx.save();
  ctx.fillStyle = css(title.color, 0.85);
  setShadow(ctx, title, sub.px);
  ctx.globalAlpha = easeOutCubic(p);
  ctx.translate(0, (1 - easeOutCubic(p)) * sub.px * 0.6);
  drawLayout(ctx, sub);
  ctx.restore();
}

/** Pure function. Subtitle progress: follows the main in-animation late, leaves with the out. @example subtitleProgress({in: 1, out: 0}) // 1 */
const subtitleProgress = ph => clamp01((ph.in - 0.5) / 0.5) * (1 - ph.out);

// ───────────────────────────── Presets ─────────────────────────────
// Each preset: Command (ctx, title, ph, t, duration, width, height) drawing on a cleared canvas.

const PRESETS = {
  /** Letters rise from below one after another, sharpening from a blur; out they sink and blur away. */
  rise(ctx, title, ph, t, duration, width, height) {
    const L = layoutTitle(ctx, title, width, height);
    ctx.fillStyle = css(title.color);
    setShadow(ctx, title, L.px);
    const n = L.glyphs.length;
    for (const g of L.glyphs) {
      const e = easeOutCubic(stagger(ph.in, g.index, n, 0.6));
      const o = easeInCubic(stagger(ph.out, g.index, n, 0.4));
      drawGlyph(ctx, g, L, {dy: (1 - e) * L.px * 0.55 - o * L.px * 0.3, alpha: e * (1 - o), blur: (1 - e) * L.px * 0.12 + o * L.px * 0.1});
    }
    drawSubtitle(ctx, title, L, width, height, subtitleProgress(ph));
  },

  /** Characters appear one at a time behind a solid cursor that blinks once typing stops; out it deletes backwards. */
  typewriter(ctx, title, ph, t, duration, width, height) {
    const L = layoutTitle(ctx, title, width, height);
    const n = L.glyphs.length;
    const shown = ph.out > 0 ? Math.round(n * (1 - ph.out)) : Math.floor(n * ph.in);
    ctx.fillStyle = css(title.color);
    setShadow(ctx, title, L.px);
    L.glyphs.slice(0, shown).forEach(g => drawGlyph(ctx, g, L, {}));
    const next = L.glyphs[shown];
    const last = L.glyphs[n - 1];
    const cursorX = next ? next.x : last ? last.x + last.w + title.letterSpacing * L.px : L.box.left;
    const cursorY = next ? next.y : last ? last.y : L.box.bottom;
    const typing = (ph.in > 0 && ph.in < 1) || (ph.out > 0 && ph.out < 1);
    const BLINK_HZ = 1.1;  // a terminal cursor's usual blink rate
    const visible = typing || (t * BLINK_HZ) % 1 < 0.55;
    if (visible && ph.out < 1 && t >= 0) {
      ctx.fillStyle = css(title.accent);
      ctx.fillRect(cursorX + L.px * 0.04, cursorY - L.cap * 1.12, L.px * 0.5, L.cap * 1.32);
    }
    drawSubtitle(ctx, title, L, width, height, subtitleProgress(ph));
  },

  /** The whole title pops in from small with an overshoot and a ring burst; out it pulls back and vanishes. */
  pop(ctx, title, ph, t, duration, width, height) {
    const L = layoutTitle(ctx, title, width, height);
    const cx = (L.box.left + L.box.right) / 2, cy = (L.box.top + L.box.bottom) / 2;
    const ring = easeOutCubic(clamp01(ph.in * 1.4));
    if (ring > 0 && ring < 1) {
      ctx.save();
      ctx.strokeStyle = css(title.accent, 1 - ring);
      ctx.lineWidth = L.px * 0.08 * (1 - ring);
      ctx.beginPath();
      ctx.ellipse(cx, cy, (L.box.right - L.box.left) * 0.6 * ring + 1, (L.box.bottom - L.box.top + L.px) * 0.9 * ring + 1, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const scale = ph.out > 0 ? 1 - easeInBack(ph.out, 2.2) : lerp(0.2, 1, easeOutBack(ph.in, 2.4));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((1 - easeOutCubic(ph.in)) * -0.12);
    ctx.scale(Math.max(scale, 0), Math.max(scale, 0));
    ctx.translate(-cx, -cy);
    ctx.globalAlpha = clamp01(ph.in * 4) * (1 - clamp01(ph.out * 1.5 - 0.5));
    ctx.fillStyle = css(title.color);
    setShadow(ctx, title, L.px);
    drawLayout(ctx, L);
    ctx.restore();
    drawSubtitle(ctx, title, L, width, height, subtitleProgress(ph));
  },

  /** Letters drift apart from tight to wide while fading up, and keep breathing outward until they fade. */
  tracking(ctx, title, ph, t, duration, width, height) {
    const e = easeOutExpo(ph.in);
    const drift = duration > 0 ? clamp01(t / duration) : 0;
    const spacing = title.letterSpacing - 0.25 * (1 - e) + 0.06 * drift + 0.12 * easeInCubic(ph.out);
    const L = layoutTitle(ctx, title, width, height, {spacing});
    ctx.fillStyle = css(title.color);
    setShadow(ctx, title, L.px);
    ctx.globalAlpha = easeInOutCubic(ph.in) * (1 - easeInOutCubic(ph.out));
    for (const g of L.glyphs) drawGlyph(ctx, g, L, {blur: (1 - e) * L.px * 0.08 + ph.out * L.px * 0.08});
    ctx.globalAlpha = 1;
    drawSubtitle(ctx, title, L, width, height, subtitleProgress(ph));
  },

  /** An accent bar sweeps across and peels away to reveal the text; out it sweeps back over and takes it away. */
  wipe(ctx, title, ph, t, duration, width, height) {
    const L = layoutTitle(ctx, title, width, height);
    const pad = L.px * 0.18;
    const top = L.box.top - pad, h = L.box.bottom - L.box.top + pad * 2 + L.px * 0.12;
    const left = L.box.left - pad, w = L.box.right - L.box.left + pad * 2;
    // a bar [a, b] in 0..1 of the width; the text shows left of a once the bar has passed
    let a, b, reveal;
    if (ph.out > 0) {
      const p = easeInOutCubic(ph.out);
      a = p < 0.5 ? 0 : (p - 0.5) * 2;
      b = p < 0.5 ? p * 2 : 1;
      reveal = p < 0.5 ? 1 : 0;
      if (p < 0.5) { ctx.save(); ctx.beginPath(); ctx.rect(left + w * b, top - L.px, width, h + L.px * 2); ctx.clip(); }
    } else {
      const p = easeInOutCubic(ph.in);
      a = p < 0.5 ? 0 : (p - 0.5) * 2;
      b = p < 0.5 ? p * 2 : 1;
      reveal = p < 0.5 ? 0 : a;
      ctx.save(); ctx.beginPath(); ctx.rect(0, top - L.px, left + w * reveal, h + L.px * 2); ctx.clip();
    }
    if (reveal > 0) {
      ctx.fillStyle = css(title.color);
      setShadow(ctx, title, L.px);
      drawLayout(ctx, L);
    }
    ctx.restore();
    setShadow(ctx, title, L.px, 0);
    ctx.fillStyle = css(title.accent);
    if (b > a) ctx.fillRect(left + w * a, top, w * (b - a), h);
    // a short accent rule stays under the text
    const rule = easeOutCubic(clamp01((ph.in - 0.7) / 0.3)) * (1 - easeInCubic(clamp01(ph.out * 2)));
    if (rule > 0) ctx.fillRect(left + pad, top + h + L.px * 0.12, L.px * 1.2 * rule, L.px * 0.07);
    drawSubtitle(ctx, title, L, width, height, subtitleProgress(ph));
  },

  /** RGB-split slices jump and tear, settle into a clean title with the odd burst, and tear apart again on the way out. */
  glitch(ctx, title, ph, t, duration, width, height) {
    const L = layoutTitle(ctx, title, width, height);
    const GLITCH_FPS = 24;  // the jumps step at film rate: glitches read as discrete frames, not smooth motion
    const frame = Math.floor(t * GLITCH_FPS);
    const burst = hash(frame, 1) > 0.93 ? 0.5 : 0;
    const amount = Math.max(1 - easeOutCubic(ph.in), ph.out, burst);
    const visible = hash(frame, 2) < ph.in * 1.3 && hash(frame, 3) > ph.out * 1.2 - 0.1;
    if (!visible) return;
    const top = L.box.top - L.px * 0.2, bottom = L.box.bottom + L.px * 0.3;
    const SLICES = 9;  // horizontal tears across the text
    const sliceH = (bottom - top) / SLICES;
    const channels = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let s = 0; s < SLICES; s++) {
      const tear = hash(frame, s + 10) < amount ? (hash(frame, s + 30) - 0.5) * L.px * 1.2 * amount : 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, top + s * sliceH, width, sliceH + 0.5);
      ctx.clip();
      channels.forEach((mask, c) => {
        const split = (c - 1) * L.px * (0.02 + 0.12 * amount);
        ctx.fillStyle = css(title.color.map((v, k) => v * mask[k]));
        ctx.save();
        ctx.translate(tear + split, 0);
        drawLayout(ctx, L);
        ctx.restore();
      });
      ctx.restore();
    }
    ctx.restore();
    // blocky accent noise while it glitches
    ctx.fillStyle = css(title.accent, 0.8);
    const BLOCKS = 6;
    for (let k = 0; k < BLOCKS; k++) {
      if (hash(frame, k + 50) > amount * 0.8) continue;
      const bx = lerp(L.box.left, L.box.right, hash(frame, k + 60)), by = lerp(top, bottom, hash(frame, k + 70));
      ctx.fillRect(bx, by, L.px * (0.2 + hash(frame, k + 80)), L.px * 0.05 * (1 + 2 * hash(frame, k + 90)));
    }
    drawSubtitle(ctx, title, L, width, height, subtitleProgress(ph));
  },

  /** A neon sign: dim glass tubes stutter alight letter by letter, hum while on, and flicker off. */
  neon(ctx, title, ph, t, duration, width, height) {
    const L = layoutTitle(ctx, title, width, height);
    const n = L.glyphs.length;
    const FLICKER_FPS = 30;  // how often the stutter pattern changes
    const frame = Math.floor(t * FLICKER_FPS);
    const hum = 0.92 + 0.08 * Math.sin(t * 50);
    for (const g of L.glyphs) {
      const p = stagger(ph.in, g.index, n, 0.5);
      const q = stagger(ph.out, n - 1 - g.index, n, 0.5);
      const lit = (p >= 1 || hash(frame, g.index) < p * p) && (q <= 0 || hash(frame, g.index + 99) > q)
        && !(hash(Math.floor(t * 4), g.index + 7) > 0.985 && hash(frame, g.index + 3) > 0.5);   // rare stutters while on
      const fade = 1 - easeInCubic(q);
      // unlit glass
      ctx.shadowColor = "transparent";
      ctx.fillStyle = css(title.accent.map(c => c * 0.35), 0.35 * fade);
      drawGlyph(ctx, g, L, {});
      if (!lit) continue;
      ctx.shadowColor = css(title.accent, 0.9);
      ctx.fillStyle = css(title.accent, 0.9);
      ctx.shadowBlur = L.px * 0.35;
      drawGlyph(ctx, g, L, {alpha: hum});
      ctx.shadowBlur = L.px * 0.1;
      drawGlyph(ctx, g, L, {alpha: hum});
      ctx.shadowColor = css(title.accent, 1);
      ctx.shadowBlur = L.px * 0.04;
      ctx.fillStyle = css(title.color);
      drawGlyph(ctx, g, L, {scale: 0.985, alpha: hum});
    }
    ctx.shadowColor = "transparent";
    drawSubtitle(ctx, title, L, width, height, subtitleProgress(ph));
  },

  /** Words slam in one at a time from huge, shaking the frame on impact; the last word lands in the accent colour. */
  slam(ctx, title, ph, t, duration, width, height) {
    const L = layoutTitle(ctx, title, width, height);
    const words = L.lines.flatMap(line => wordRanges(line.glyphs.map(g => g.ch)).map(range => line.glyphs.slice(range.start, range.end)));
    const SLAM_TIME = 0.22;  // seconds a word takes to land
    const gap = words.length > 1 ? Math.max(ph.inD - SLAM_TIME, 0) / (words.length - 1) : 0;
    let shake = 0;
    words.forEach((_, i) => {
      const since = t - i * gap - SLAM_TIME;
      if (since > 0) shake += Math.exp(-since * 14) * Math.sin(since * 70);
    });
    ctx.save();
    ctx.translate(shake * L.px * 0.05, shake * L.px * 0.03);
    setShadow(ctx, title, L.px);
    words.forEach((word, i) => {
      const p = clamp01((t - i * gap) / SLAM_TIME);
      if (p <= 0) return;
      const e = easeInCubic(p);
      const o = easeInCubic(clamp01(ph.out * 1.3 - (words.length - 1 - i) / words.length * 0.3));
      const left = word[0].x, right = word.at(-1).x + word.at(-1).w;
      const cx = (left + right) / 2, cy = word[0].y - L.cap / 2;
      const scale = lerp(3.2, 1, e) * (1 + o * 0.6);
      ctx.save();
      ctx.globalAlpha = clamp01(p * 3) * (1 - o);
      if (p < 1 || o > 0) ctx.filter = `blur(${((1 - e) * L.px * 0.06 + o * L.px * 0.08).toFixed(2)}px)`;
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -cy);
      ctx.fillStyle = css(i === words.length - 1 ? title.accent : title.color);
      for (const g of word) drawGlyph(ctx, g, L, {});
      ctx.restore();
    });
    ctx.restore();
    drawSubtitle(ctx, title, L, width, height, subtitleProgress(ph));
  },

  /** Lower third: an accent bar grows, the name slides out of it, the role follows; out they slide back and the bar folds. */
  lowerThird(ctx, title, ph, t, duration, width, height) {
    const px = title.size * height / 1080;
    const barW = px * 0.09, gapX = px * 0.35;
    const name = layoutText(ctx, title.text, title, px, title.letterSpacing, title.x * width + barW + gapX, title.y * height - px * 0.35);
    const role = title.subtitle
      ? layoutSubtitle(ctx, {...title, x: (title.x * width + barW + gapX) / width}, width, height, name.box.bottom + px * 0.4)
      : null;
    const top = name.box.top - px * 0.3, bottom = (role ? role.box.bottom : name.box.bottom) + px * 0.32;
    const barX = title.x * width;
    const grow = easeOutCubic(clamp01(ph.in / 0.4)) * (1 - easeInCubic(clamp01((ph.out - 0.5) / 0.5)));
    const slideName = easeOutExpo(clamp01((ph.in - 0.2) / 0.6)) * (1 - easeInCubic(clamp01(ph.out / 0.6)));
    const slideRole = easeOutExpo(clamp01((ph.in - 0.4) / 0.6)) * (1 - easeInCubic(clamp01(ph.out / 0.5)));
    const textW = Math.max(name.box.right, role ? role.box.right : 0) - barX;
    // a soft dark plate behind the text for legibility over any footage
    const plate = slideName;
    if (plate > 0) {
      const gradient = ctx.createLinearGradient(barX, 0, barX + textW + px * 1.5, 0);
      gradient.addColorStop(0, "rgba(0,0,0,0.45)");
      gradient.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(barX, top, (textW + px * 1.5) * plate, bottom - top);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(barX + barW, top - px, width, bottom - top + px * 2);
    ctx.clip();
    setShadow(ctx, title, px, title.shadow * 0.6);
    ctx.fillStyle = css(title.color);
    ctx.save();
    ctx.translate(-(1 - slideName) * (textW + gapX), 0);
    drawLayout(ctx, name);
    ctx.restore();
    if (role) {
      ctx.fillStyle = css(title.color.map((c, k) => lerp(c, title.accent[k], 0.35)), 0.9);
      ctx.translate(-(1 - slideRole) * (textW + gapX), 0);
      drawLayout(ctx, role);
    }
    ctx.restore();
    setShadow(ctx, title, px, 0);
    ctx.fillStyle = css(title.accent);
    const barH = (bottom - top) * grow;
    ctx.fillRect(barX, (top + bottom) / 2 - barH / 2, barW, barH);
  },

  /** Rich gold text rises into focus, and a bright highlight band sweeps across it every few seconds. */
  shimmer(ctx, title, ph, t, duration, width, height) {
    const L = layoutTitle(ctx, title, width, height);
    const e = easeOutCubic(ph.in);
    const SWEEP_PERIOD = 2.6;  // seconds between highlight sweeps
    const sweep = ((t - ph.inD * 0.6) / SWEEP_PERIOD) % 1;
    const s = t < ph.inD * 0.6 ? -1 : lerp(-0.3, 1.3, easeInOutCubic(clamp01(sweep * 1.6)));
    const w = L.box.right - L.box.left, h = L.box.bottom - L.box.top + L.px * 0.3;
    const gradient = ctx.createLinearGradient(L.box.left, L.box.top, L.box.left + w + h, L.box.bottom + h * 0.5);
    const dark = title.color.map(c => c * 0.72);
    const BAND = 0.09;  // half width of the highlight band, in gradient fractions
    const stops = [[0, dark], [0.35, title.color], [s - BAND, title.color], [s, title.accent], [s + BAND, title.color], [0.75, title.color], [1, dark]]
      .filter(([k]) => k >= 0 && k <= 1).sort((a, b) => a[0] - b[0]);
    for (const [k, c] of stops) gradient.addColorStop(k, css(c));
    ctx.save();
    ctx.globalAlpha = e * (1 - easeInCubic(ph.out));
    ctx.translate(0, (1 - e) * L.px * 0.25 - ph.out * L.px * 0.1);
    if (e < 1 || ph.out > 0) ctx.filter = `blur(${((1 - e) * L.px * 0.08 + ph.out * L.px * 0.06).toFixed(2)}px)`;
    setShadow(ctx, title, L.px);
    ctx.fillStyle = gradient;
    drawLayoutFlat(ctx, L);
    ctx.restore();
    drawSubtitle(ctx, title, L, width, height, subtitleProgress(ph));
  },

  /** A line draws out from the centre; the title rises out of it and the subtitle drops below it, both masked by it. */
  split(ctx, title, ph, t, duration, width, height) {
    const px = title.size * height / 1080;
    const lineY = title.y * height;
    const gapY = px * 0.32;
    const probe = layoutTitle(ctx, title, width, height);
    const blockH = probe.box.bottom - probe.box.top;
    const L = layoutTitle(ctx, title, width, height, {centerY: lineY - gapY - blockH / 2});
    const sub = title.subtitle ? layoutSubtitle(ctx, title, width, height, lineY + gapY, {spacing: title.letterSpacing * 1.6}) : null;
    const line = easeInOutCubic(clamp01(ph.in / 0.45)) * (1 - easeInOutCubic(clamp01((ph.out - 0.5) / 0.5)));
    const up = easeOutExpo(clamp01((ph.in - 0.3) / 0.7)) * (1 - easeInCubic(clamp01(ph.out / 0.6)));
    const down = easeOutExpo(clamp01((ph.in - 0.45) / 0.55)) * (1 - easeInCubic(clamp01(ph.out / 0.5)));
    const lineW = (Math.max(L.box.right - L.box.left, sub ? sub.box.right - sub.box.left : 0) + px * 0.8) * line;
    const cx = title.align === "left" ? title.x * width + lineW / 2 : title.align === "right" ? title.x * width - lineW / 2 : title.x * width;
    setShadow(ctx, title, px);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, width, lineY - px * 0.02); ctx.clip();
    ctx.translate(0, (1 - up) * (blockH + gapY + px * 0.3));
    ctx.fillStyle = css(title.color);
    drawLayout(ctx, L);
    ctx.restore();
    if (sub) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, lineY + px * 0.02, width, height); ctx.clip();
      ctx.translate(0, -(1 - down) * (sub.box.bottom - sub.box.top + gapY + px * 0.2));
      ctx.fillStyle = css(title.color, 0.85);
      drawLayout(ctx, sub);
      ctx.restore();
    }
    setShadow(ctx, title, px, 0);
    ctx.fillStyle = css(title.accent);
    ctx.fillRect(cx - lineW / 2, lineY - px * 0.02, lineW, px * 0.04);
  },

  /** A slow, wide-spaced fade with a gentle push in; the subtitle follows, everything dissolves at the end. */
  cinematic(ctx, title, ph, t, duration, width, height) {
    const push = duration > 0 ? clamp01(t / duration) : 0;
    const L = layoutTitle(ctx, title, width, height, {spacing: title.letterSpacing + 0.04 * push});
    const e = easeInOutCubic(ph.in);
    const o = easeInOutCubic(ph.out);
    const cx = (L.box.left + L.box.right) / 2, cy = (L.box.top + L.box.bottom) / 2;
    ctx.save();
    ctx.translate(cx, cy);
    const scale = lerp(1.06, 1, easeOutCubic(ph.in)) - 0.02 * push;
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);
    ctx.globalAlpha = e * (1 - o);
    if (e < 1 || o > 0) ctx.filter = `blur(${((1 - e) * L.px * 0.1 + o * L.px * 0.06).toFixed(2)}px)`;
    ctx.fillStyle = css(title.color);
    setShadow(ctx, title, L.px);
    drawLayout(ctx, L);
    ctx.restore();
    if (title.subtitle) {
      const sub = layoutSubtitle(ctx, title, width, height, L.box.bottom + L.px * 0.7, {spacing: title.letterSpacing * 1.5});
      const s = easeInOutCubic(clamp01((t - ph.inD * 0.55) / Math.max(ph.inD, 1e-3))) * (1 - o);
      ctx.save();
      ctx.globalAlpha = s * 0.9;
      ctx.fillStyle = css(title.color);
      setShadow(ctx, title, sub.px);
      drawLayout(ctx, sub);
      ctx.restore();
      // thin rules either side of the subtitle
      ctx.fillStyle = css(title.color, 0.5 * s);
      const ruleY = (sub.box.top + sub.box.bottom) / 2, ruleW = L.px * 0.9 * s;
      ctx.fillRect(sub.box.left - L.px * 0.35 - ruleW, ruleY, ruleW, Math.max(1, L.px * 0.012));
      ctx.fillRect(sub.box.right + L.px * 0.35, ruleY, ruleW, Math.max(1, L.px * 0.012));
    }
  },

  /** Letters flip up into place on their horizontal axis one after another, shading as they turn; out they flip away. */
  flip(ctx, title, ph, t, duration, width, height) {
    const L = layoutTitle(ctx, title, width, height);
    const n = L.glyphs.length;
    setShadow(ctx, title, L.px);
    for (const g of L.glyphs) {
      const p = stagger(ph.in, g.index, n, 0.6);
      const q = stagger(ph.out, g.index, n, 0.5);
      const angle = ph.out > 0 ? easeInCubic(q) * Math.PI / 2 : (1 - easeOutBack(p, 1.4)) * -Math.PI / 2;
      if (p <= 0 || q >= 1) continue;
      const turn = Math.abs(angle) / (Math.PI / 2);
      const shade = lerp(1, 0.35, Math.min(turn, 1));
      ctx.fillStyle = css(title.color.map((c, k) => lerp(title.accent[k], c, shade) * shade));
      drawGlyph(ctx, g, L, {scaleY: Math.cos(angle), skewX: Math.sin(angle) * 0.25, dy: Math.sin(angle) * L.cap * 0.3, alpha: clamp01(p * 3) * (1 - easeInCubic(q))});
    }
    drawSubtitle(ctx, title, L, width, height, subtitleProgress(ph));
  },

  /** Each letter's outline draws itself like a pen stroke, then the fill floods in; out the fill drains and the strokes undraw. */
  outline(ctx, title, ph, t, duration, width, height) {
    const L = layoutTitle(ctx, title, width, height);
    const n = L.glyphs.length;
    const PATH_EM = 4.5;   // a glyph outline's length is roughly this many em: dashes this long draw it end to end
    const pathLength = L.px * PATH_EM;
    const fillP = easeOutCubic(clamp01((ph.in - 0.6) / 0.4)) * (1 - easeInCubic(clamp01(ph.out / 0.5)));
    ctx.lineWidth = Math.max(1, L.px * 0.022);
    ctx.lineJoin = "round";
    for (const g of L.glyphs) {
      const draw = easeInOutCubic(stagger(clamp01(ph.in / 0.75), g.index, n, 0.5)) * (1 - easeInOutCubic(stagger(clamp01((ph.out - 0.4) / 0.6), g.index, n, 0.5)));
      if (draw <= 0) continue;
      ctx.strokeStyle = css(title.accent);
      ctx.setLineDash([pathLength * draw, pathLength]);
      drawGlyph(ctx, g, L, {}, (c, ch, x, y) => c.strokeText(ch, x, y));
      if (fillP > 0) {
        ctx.fillStyle = css(title.color);
        drawGlyph(ctx, g, L, {alpha: fillP});
      }
    }
    ctx.setLineDash([]);
    drawSubtitle(ctx, title, L, width, height, subtitleProgress(ph));
  },
};

/**
 * Command. Draws a title at clip time t on a cleared transparent canvas of width x height (Canvas 2D or OffscreenCanvas
 * 2D context). Leaves the context's state as it found it.
 *
 * @param {CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D} ctx
 * @param {object} title - see TITLE FIELDS
 * @param {number} t - seconds from the clip start
 * @param {number} duration - the clip length in seconds
 * @param {number} width - output pixels
 * @param {number} height - output pixels
 */
export function drawTitle(ctx, title, t, duration, width, height) {
  const draw = PRESETS[title.preset];
  if (!draw) throw new Error(`Unknown title preset "${title.preset}"`);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  if (t >= 0 && t <= duration) draw(ctx, title, phases(t, duration, title), t, duration, width, height);
  ctx.restore();
}
