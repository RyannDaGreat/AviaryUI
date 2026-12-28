/**
 * Demo document "Icon set": the Tern icon family (24 duotone-outline glyphs on a 24-unit keyline grid).
 * One "Overview" artboard (the set, a construction view, colourways and sizes) plus a 96 × 96 artboard per icon,
 * so exporting per artboard gives one file per icon. Glyph data: icons/glyphs.js; drawing: icons/draw.js.
 */
import {doc, artboard, layer, rect, text, group, solid, linear, NONE} from "../doc/model.js";
import {GLYPHS, glyph} from "./icons/glyphs.js";
import {drawIcon, PALETTES, STROKE, TINT_SHIFT} from "./icons/draw.js";
import {construction, INK} from "./icons/keyline.js";

const ICON = 96;                  // icon artboard size and overview icon size (4 px per grid unit)
const ICON_GAP = 40;              // gap between the per-icon artboards
const ICONS_PER_ROW = 12;
const OVERVIEW_W = ICONS_PER_ROW * ICON + (ICONS_PER_ROW - 1) * ICON_GAP;  // the overview spans one row of icon boards
const MARGIN = 88;
const PAPER = "#f6f3ec", CARD = "#ffffff", CARD_EDGE = "#e4ddcf", INK_TEXT = "#1f2a44", MUTED = "#7a7f8f";
const DARK_TILE = "#1c2233";
const ACCENT = ["#6a4cff", "#e0559b"];  // the accent tiles' gradient, start → end

const HEADER = {eyebrowY: 100, titleY: 176, subtitleY: 216, pillY: 150, pillH: 32, pillGap: 10};
const SET = {top: 300, cols: 8, cellH: 196, tile: 128, tileR: 28};
const SET_CELL_W = (OVERVIEW_W - 2 * MARGIN) / SET.cols;
const LOWER_TOP = SET.top + 3 * SET.cellH + 64;  // the construction and colourway sections
const PANEL = {top: LOWER_TOP + 24, w: 640, h: 640, r: 28, gridScale: 18, gridX: 88, gridY: 96};
const VARIANTS = {x: MARGIN + PANEL.w + 48, tile: 104, tileR: 24, icon: 64, rowPitch: 152, labelH: 28, noteX: 80};
const VARIANT_IDS = ["home", "chat", "heart", "music", "sun", "lock"];
const SIZES = [20, 24, 32, 48, 64];  // px sizes in the size ramp
const SIZE_RAMP_GLYPH = "settings";
const OVERVIEW_H = PANEL.top + PANEL.h + MARGIN;
const BOARDS_TOP = OVERVIEW_H + 80;
const MONO = "JetBrains Mono";

/**
 * Near-pure function (new ids). A white rounded card with a hairline edge.
 *
 * Examples:
 *     >>> card(0, 0, 10, 10, 2).r
 *     2
 */
function card(x, y, w, h, r, name = "Card") {
  return rect(x, y, w, h, {name, r, fill: solid(CARD), stroke: solid(CARD_EDGE), strokeWidth: 1});
}

/**
 * Near-pure function (new ids). A small caps section heading: a mono number and a title.
 *
 * Examples:
 *     >>> sectionLabel(0, 0, "01", "The set").length
 *     2
 */
function sectionLabel(x, y, number, title) {
  return [text(x, y, number, {font: MONO, size: 12, fill: solid(INK.keyline), spacing: 80}),
    text(x + 32, y, title.toUpperCase(), {font: MONO, size: 12, fill: solid(MUTED), spacing: 120})];
}

/**
 * Near-pure function (new ids). The title block and the spec pills (right aligned).
 *
 * Returns:
 *     {backdrop: Node[], labels: Node[]}
 *
 * Examples:
 *     >>> header().labels.length > 3
 *     true
 */
function header() {
  const labels = [
    text(MARGIN, HEADER.eyebrowY, "PENGUIN SUITE  ·  ICON FAMILY 1.0", {font: MONO, size: 13, fill: solid(INK.keyline), spacing: 140}),
    text(MARGIN, HEADER.titleY, "Tern icons", {font: "Space Grotesk", size: 72, weight: 700, fill: solid(INK_TEXT), spacing: -20}),
    text(MARGIN, HEADER.subtitleY, "24 duotone-outline glyphs for everyday interfaces, drawn on one keyline grid.",
      {font: "Inter", size: 18, fill: solid(MUTED)}),
  ];
  const pills = ["24 × 24 grid", `${STROKE}u stroke`, "round caps + joins", "r 2 corners", `tint +${TINT_SHIFT}`];
  const CHAR_W = 7.2, PAD = 16;  // JetBrains Mono advance at 12 px (0.6 em), and pill side padding
  const backdrop = [];
  let right = OVERVIEW_W - MARGIN;
  for (const label of [...pills].reverse()) {
    const w = label.length * CHAR_W + 2 * PAD;
    backdrop.push(rect(right - w, HEADER.pillY, w, HEADER.pillH, {name: `Pill ${label}`, r: HEADER.pillH / 2,
      fill: solid(CARD), stroke: solid(CARD_EDGE), strokeWidth: 1}));
    labels.push(text(right - w / 2, HEADER.pillY + 20, label, {font: MONO, size: 12, fill: solid(INK_TEXT), align: "middle"}));
    right -= w + HEADER.pillGap;
  }
  return {backdrop, labels};
}

/**
 * Near-pure function (new ids). The full set: 24 icons on cards in an 8 × 3 grid with names.
 *
 * Returns:
 *     {backdrop, icons, labels}: Node[] each
 *
 * Examples:
 *     >>> theSet().icons.length
 *     24
 */
function theSet() {
  const out = {backdrop: [], icons: [], labels: sectionLabel(MARGIN, SET.top - 28, "01", "The set")};
  GLYPHS.forEach((g, i) => {
    const cx = MARGIN + (i % SET.cols + 0.5) * SET_CELL_W, top = SET.top + Math.floor(i / SET.cols) * SET.cellH;
    const tx = cx - SET.tile / 2, inset = (SET.tile - ICON) / 2;
    out.backdrop.push(card(tx, top, SET.tile, SET.tile, SET.tileR, `Tile ${g.label}`));
    out.icons.push(drawIcon(g, tx + inset, top + inset, ICON));
    out.labels.push(text(cx, top + SET.tile + 28, g.label, {font: "Inter", size: 15, weight: 600, fill: solid(INK_TEXT), align: "middle"}),
      text(cx, top + SET.tile + 47, `icon-${g.id}`, {font: MONO, size: 11, fill: solid(MUTED), align: "middle"}));
  });
  return out;
}

/**
 * Near-pure function (new ids). The construction panel: the camera glyph on its keyline grid, with a legend.
 *
 * Returns:
 *     {backdrop, keylines, icons, labels}: Node[] each
 *
 * Examples:
 *     >>> constructionPanel().backdrop.length
 *     1
 */
function constructionPanel() {
  const x = MARGIN, y = PANEL.top;
  const built = construction(glyph("camera"), x + PANEL.gridX, y + PANEL.gridY, PANEL.gridScale);
  const legendY = y + PANEL.h - 44;
  const legend = [["keyline shapes", INK.keyline], ["padding (2u)", INK.pad], ["centre line + anchors", INK.skeleton]];
  const LEGEND_PITCH = 168, LEGEND_X = 56;  // px between legend entries, and the legend's inset in the panel
  const swatches = legend.map(([, color], i) => rect(x + LEGEND_X + i * LEGEND_PITCH, legendY - 10, 12, 12,
    {name: "Legend swatch", r: 3, fill: solid(color, 0.85), stroke: NONE}));
  const legendText = legend.map(([label], i) => text(x + LEGEND_X + i * LEGEND_PITCH + 20, legendY, label,
    {font: MONO, size: 12, fill: solid(INK.note)}));
  return {
    backdrop: [card(x, y, PANEL.w, PANEL.h, PANEL.r, "Construction panel")],
    keylines: [...built.keylines, group(swatches, {name: "Legend"})],
    icons: built.icons,
    labels: [...sectionLabel(x, LOWER_TOP, "02", "Construction · Camera"), ...built.labels, ...legendText],
  };
}

/**
 * Near-pure function (new ids). Six icons in three colourways (light, dark, accent gradient), then a size ramp.
 *
 * Returns:
 *     {backdrop, icons, labels}: Node[] each
 *
 * Examples:
 *     >>> colourways().icons.length
 *     23
 */
function colourways() {
  const out = {backdrop: [], icons: [], labels: sectionLabel(VARIANTS.x, LOWER_TOP, "03", "Colourways · sizes")};
  const width = OVERVIEW_W - MARGIN - VARIANTS.x;
  const gap = (width - VARIANT_IDS.length * VARIANTS.tile) / (VARIANT_IDS.length - 1);
  const rows = [
    ["Light", "ink on paper", "light", t => card(...t, VARIANTS.tileR, "Tile light")],
    ["Dark", "for night themes", "dark", t => rect(...t, {name: "Tile dark", r: VARIANTS.tileR, fill: solid(DARK_TILE), stroke: NONE})],
    ["Accent", "on the brand gradient", "accent", t => rect(...t, {name: "Tile accent", r: VARIANTS.tileR, fill: linear(ACCENT, 45), stroke: NONE})],
  ];
  rows.forEach(([name, note, paletteKey, tile], row) => {
    const top = PANEL.top + row * VARIANTS.rowPitch;
    out.labels.push(text(VARIANTS.x, top + 14, name, {font: "Inter", size: 14, weight: 600, fill: solid(INK_TEXT)}),
      text(VARIANTS.x + VARIANTS.noteX, top + 14, note, {font: MONO, size: 11, fill: solid(MUTED)}));
    VARIANT_IDS.forEach((id, i) => {
      const tx = VARIANTS.x + i * (VARIANTS.tile + gap), ty = top + VARIANTS.labelH, inset = (VARIANTS.tile - VARIANTS.icon) / 2;
      out.backdrop.push(tile([tx, ty, VARIANTS.tile, VARIANTS.tile]));
      out.icons.push(drawIcon(glyph(id), tx + inset, ty + inset, VARIANTS.icon, PALETTES[paletteKey]));
    });
  });
  const rampTop = PANEL.top + 3 * VARIANTS.rowPitch, cardTop = rampTop + VARIANTS.labelH, cardH = PANEL.top + PANEL.h - cardTop;
  out.labels.push(text(VARIANTS.x, rampTop + 14, "Sizes", {font: "Inter", size: 14, weight: 600, fill: solid(INK_TEXT)}),
    text(VARIANTS.x + VARIANTS.noteX, rampTop + 14, "the stroke scales with the icon", {font: MONO, size: 11, fill: solid(MUTED)}));
  out.backdrop.push(card(VARIANTS.x, cardTop, width, cardH, VARIANTS.tileR, "Size ramp card"));
  const baseline = cardTop + 28 + Math.max(...SIZES), pitch = width / SIZES.length;
  SIZES.forEach((size, i) => {
    const cx = VARIANTS.x + (i + 0.5) * pitch;
    out.icons.push(drawIcon(glyph(SIZE_RAMP_GLYPH), cx - size / 2, baseline - size, size));
    out.labels.push(text(cx, baseline + 28, `${size} px`, {font: MONO, size: 11, fill: solid(MUTED), align: "middle"}));
  });
  return out;
}

/**
 * Near-pure function (new ids). One 96 × 96 artboard per icon (rows of 12 under the overview) and their icons.
 *
 * Returns:
 *     {boards: Artboard[], icons: Node[]}
 *
 * Examples:
 *     >>> iconBoards().boards[0].name
 *     "icon-home"
 */
function iconBoards() {
  const boards = [], icons = [];
  GLYPHS.forEach((g, i) => {
    const x = (i % ICONS_PER_ROW) * (ICON + ICON_GAP), y = BOARDS_TOP + Math.floor(i / ICONS_PER_ROW) * (ICON + ICON_GAP);
    boards.push(artboard(`icon-${g.id}`, x, y, ICON, ICON, "#ffffff"));
    icons.push(drawIcon(g, x, y, ICON));
  });
  return {boards, icons};
}

/**
 * Near-pure function (new ids). Builds the Icon set demo document.
 *
 * Returns:
 *     Document
 *
 * Examples:
 *     >>> build().artboards.length
 *     25
 */
export default function build() {
  const parts = [header(), theSet(), constructionPanel(), colourways()];
  /** Pure function. All the `key` lists of the parts, joined. @example // parts = [{icons: [a]}, {}, {icons: [b]}]: pick("icons") // [a, b] */
  const pick = key => parts.flatMap(p => p[key] ?? []);
  const boards = iconBoards();
  const footer = text(MARGIN, OVERVIEW_H - 36, "Original artwork · every glyph is editable paths, shapes and groups.",
    {font: MONO, size: 11, fill: solid(MUTED)});
  return doc("Icon set", [artboard("Overview", 0, 0, OVERVIEW_W, OVERVIEW_H, PAPER), ...boards.boards], [
    layer("Backdrop", pick("backdrop")),
    layer("Keylines", pick("keylines")),
    layer("Icons", [group(pick("icons"), {name: "Overview icons"}), group(boards.icons, {name: "Artboard icons"})]),
    layer("Labels", [...pick("labels"), footer]),
  ], [INK_TEXT, "#ffffff", PAPER, PALETTES.light.tint, PALETTES.dark.tint, DARK_TILE, ...ACCENT, INK.keyline, INK.pad, INK.skeleton, MUTED]);
}
