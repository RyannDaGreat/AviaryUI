/**
 * Demo: "Logo exploration sheet" for Nightjar Observatory, a fictional public observatory and dark-sky park.
 * Artboard 1 shows eight logo directions with captions, the palette and a type specimen; artboards 2 and 3 show the
 * chosen mark in its final lockups, reversed on dark, as app icons and as a seal.
 */
import {doc, artboard, layer, rect, text, group, solid, NONE, path} from "../doc/model.js";
import {fromD} from "../doc/pathdata.js";
import {PALETTE as P, SHEET, TYPE, CHIPS, BRAND} from "./logos/brand.js";
import {placed, fillOnly, strokeOnly, markNightjar, markAperture, markOrbits, markSeal, markConstellation, markWindow, markMirror, markRidge} from "./logos/marks.js";

// ---- Exploration artboard layout --------------------------------------------------------------------------------
const SHEET_W = 1600, SHEET_H = 1100;
const MARGIN = 64;
const HEADER_MARK_SCALE = 0.3;       // the chosen mark beside the sheet title (60 px across)
const TITLE_BASELINE = 104;
const SUBTITLE_BASELINE = 132;
const RULE_Y = 156;
const GRID_TOP = 184;
const COLS = 4;
const GRID_GAP = 24;
const CARD_H = 252;
const CARD_RADIUS = 16;
const CAPTION_H = 66;               // room under each card for its two caption lines
const ROW_GAP = 26;
const MARK_SCALE = 0.92;            // concept marks are drawn ±100; this fits them in a card with breathing room
const CAPTION_NAME_DY = 28, CAPTION_LINE_DY = 49;
const SECTION_TOP = 896;            // baseline of the "PALETTE" / "TYPOGRAPHY" labels
const CHIP_W = 104, CHIP_H = 72, CHIP_GAP = 14, CHIP_RADIUS = 10;
const TYPE_X = 836;
const CARD_W = (SHEET_W - 2 * MARGIN - (COLS - 1) * GRID_GAP) / COLS;

// ---- Lockup artboards -------------------------------------------------------------------------------------------
const BOARD_GAP = 120;
const SIDE_X = SHEET_W + BOARD_GAP;
const SIDE_W = 1000;
const LOCKUP_H = 490;
const DARK_Y = LOCKUP_H + BOARD_GAP;
const DARK_H = SHEET_H - DARK_Y;
const ICON_SIZES = [148, 96, 60];      // app icon tiles: store, home screen, settings
const ICON_RADIUS_RATIO = 0.225;       // iOS-like corner radius as a fraction of the tile
const ICON_SHADOW = {x: 0, y: 10, blur: 22, color: "#000000", alpha: 0.5};
const ICON_MARK_RATIO = 0.0062;        // mark scale per tile pixel: the disc (r 100) just covers the rounded corners

/** The eight directions: [mark builder, name, rationale, dark card?]. */
const CONCEPTS = [
  [markNightjar, "Nightjar & Moon", "The dusk bird crosses the moon as we open.", true],
  [markAperture, "Aperture", "The dome slit opening onto the evening sky.", false],
  [markOrbits, "Orbits", "A ringed planet riding its dotted orbit.", true],
  [markSeal, "Seal", "A round badge for print, merch and stamps.", false],
  [markWindow, "Night Window", "The name itself as a window onto the sky.", false],
  [markConstellation, "Constellation", "An N charted in stars; extends to every letter.", true],
  [markMirror, "Mirror", "The segmented mirror: precision, the eye.", false],
  [markRidge, "Ridge", "Our hill and its dome at dusk, in a lens.", true],
];

/** Pure function. Text style shorthand. Examples: >>> t(TYPE.text, 12, "#000").size → 12 */
const t = (font, size, color, extra = {}) => ({font, size, fill: solid(color), stroke: NONE, ...extra});

/**
 * Pure function. The top-left corner of grid cell i (row-major).
 *
 * Examples:
 *     >>> cellOrigin(0)
 *     {x: 64, y: 184}
 *     >>> cellOrigin(5).x
 *     438
 */
export function cellOrigin(i) {
  const col = i % COLS, row = Math.floor(i / COLS);
  return {x: MARGIN + col * (CARD_W + GRID_GAP), y: GRID_TOP + row * (CARD_H + CAPTION_H + ROW_GAP)};
}

/**
 * Pure function. Two-digit concept number.
 *
 * Examples:
 *     >>> conceptNumber(0)
 *     "01"
 */
export const conceptNumber = i => String(i + 1).padStart(2, "0");

/**
 * Near-pure function (new ids). The sheet header: small mark, title, subtitle, project meta and the rule below.
 *
 * Examples:
 *     >>> sheetHeader().name
 *     "Header"
 */
function sheetHeader() {
  const META = [["PROJECT", "NJO · Identity"], ["ROUND", "02 of 03"], ["DATE", "21 Dec 2026"]];
  const META_W = 150;
  const meta = META.map(([label, value], i) => {
    const x = SHEET_W - MARGIN - (META.length - 1 - i) * META_W;
    return group([
      text(x, TITLE_BASELINE - 18, label, {name: "Label", ...t(TYPE.data, 10, SHEET.muted, {spacing: 160, align: "end"})}),
      text(x, TITLE_BASELINE + 4, value, {name: "Value", ...t(TYPE.label, 15, SHEET.ink, {weight: 500, align: "end"})}),
    ], {name: "Meta · " + label.toLowerCase()});
  });
  const markR = 100 * HEADER_MARK_SCALE;
  return group([
    {...placed(markNightjar(), MARGIN + markR, TITLE_BASELINE - 12, HEADER_MARK_SCALE), name: "Header mark"},
    text(MARGIN + 2 * markR + 20, TITLE_BASELINE, BRAND.full, {name: "Title", ...t(TYPE.display, 40, SHEET.ink)}),
    text(MARGIN + 2 * markR + 22, SUBTITLE_BASELINE, "Identity exploration — eight directions for a public observatory & dark-sky park", {name: "Subtitle", ...t(TYPE.text, 14, SHEET.muted)}),
    ...meta,
    rect(MARGIN, RULE_Y, SHEET_W - 2 * MARGIN, 1, {name: "Rule", ...fillOnly(SHEET.hairline)}),
  ], {name: "Header"});
}

/**
 * Near-pure function (new ids). A concept card and its caption (number, name, one-line rationale).
 *
 * Examples:
 *     >>> conceptFrame(0).name
 *     "01 · Nightjar & Moon"
 */
function conceptFrame(i) {
  const [, name, rationale, dark] = CONCEPTS[i];
  const {x, y} = cellOrigin(i);
  const capY = y + CARD_H;
  const card = rect(x, y, CARD_W, CARD_H, {name: "Card", r: CARD_RADIUS, fill: solid(dark ? P.midnight : SHEET.card), stroke: dark ? NONE : solid(SHEET.hairline), strokeWidth: 1});
  const chosen = i === 0 ? [selectedPill(x + CARD_W - 16, y + 16)] : [];
  return group([
    card, ...chosen,
    text(x, capY + CAPTION_NAME_DY, conceptNumber(i), {name: "Number", ...t(TYPE.data, 12, P.dusk, {weight: 700})}),
    text(x + 28, capY + CAPTION_NAME_DY, name, {name: "Concept name", ...t(TYPE.label, 17, SHEET.ink, {weight: 500})}),
    text(x + 28, capY + CAPTION_LINE_DY, rationale, {name: "Rationale", ...t(TYPE.text, 12.5, SHEET.muted)}),
  ], {name: conceptNumber(i) + " · " + name});
}

/**
 * Near-pure function (new ids). The "Selected" tag pinned to the chosen concept's card, right-aligned at (right, top).
 *
 * Examples:
 *     >>> selectedPill(100, 10).name
 *     "Selected tag"
 */
function selectedPill(right, top) {
  const W = 92, H = 24;
  return group([
    rect(right - W, top, W, H, {name: "Pill", r: H / 2, ...fillOnly(P.dusk)}),
    text(right - W / 2, top + H / 2 + 4, "SELECTED", {name: "Pill label", ...t(TYPE.data, 10, "#ffffff", {weight: 700, spacing: 160, align: "middle"})}),
  ], {name: "Selected tag"});
}

/**
 * Near-pure function (new ids). Concept mark i centred in its card.
 *
 * Examples:
 *     >>> conceptMark(1).name
 *     "Aperture"
 */
function conceptMark(i) {
  const {x, y} = cellOrigin(i);
  return placed(CONCEPTS[i][0](), x + CARD_W / 2, y + CARD_H / 2, MARK_SCALE);
}

/**
 * Near-pure function (new ids). A small spaced-out section label.
 *
 * Examples:
 *     >>> sectionLabel(0, 0, "PALETTE").text
 *     "PALETTE"
 */
function sectionLabel(x, y, label, color = SHEET.muted) {
  return text(x, y, label, {name: "Section label", ...t(TYPE.data, 11, color, {spacing: 220})});
}

/**
 * Near-pure function (new ids). The palette strip: one chip per identity colour with its name and hex.
 *
 * Examples:
 *     >>> paletteStrip().children.length
 *     7
 */
function paletteStrip() {
  const top = SECTION_TOP + 18;
  /** Near-pure function (new node ids). One palette chip, [key, name, role] at slot i: swatch, name, hex code and role. */
  const chip = ([key, name, role], i) => {
    const x = MARGIN + i * (CHIP_W + CHIP_GAP);
    const edge = key === "mist" ? {stroke: solid(SHEET.hairline), strokeWidth: 1} : {stroke: NONE};
    return group([
      rect(x, top, CHIP_W, CHIP_H, {name: "Swatch", r: CHIP_RADIUS, fill: solid(P[key]), ...edge}),
      text(x, top + CHIP_H + 22, name, {name: "Name", ...t(TYPE.label, 14, SHEET.ink, {weight: 500})}),
      text(x, top + CHIP_H + 39, P[key].toUpperCase(), {name: "Hex", ...t(TYPE.data, 10, SHEET.ink, {opacity: 0.75})}),
      text(x, top + CHIP_H + 55, role, {name: "Role", ...t(TYPE.text, 10, SHEET.muted)}),
    ], {name: "Chip · " + name});
  };
  return group([sectionLabel(MARGIN, SECTION_TOP, "PALETTE"), ...CHIPS.map(chip)], {name: "Palette"});
}

/**
 * Near-pure function (new ids). The type specimen: a large "Aa" and one sample line per type role.
 *
 * Examples:
 *     >>> typeSpecimen().name
 *     "Typography"
 */
function typeSpecimen() {
  const SAMPLE_X = TYPE_X + 150, RIGHT = SHEET_W - MARGIN;
  const ROWS = [  // [baseline, sample, font, size, weight, label]
    [SECTION_TOP + 52, "Nightjar Observatory", TYPE.display, 30, 400, "DISPLAY · DM SERIF DISPLAY"],
    [SECTION_TOP + 92, "Open every clear Friday from dusk", TYPE.text, 17, 400, "TEXT · INTER 400 / 500"],
    [SECTION_TOP + 128, "RA 05h 35m 17s   DEC -05° 23′ 28″", TYPE.data, 13, 400, "DATA · JETBRAINS MONO"],
  ];
  /** Near-pure function (new node ids). One specimen row at baseline y: the sample text, its role label and a hairline. */
  const row = ([y, sample, font, size, weight, label]) => group([
    text(SAMPLE_X, y, sample, {name: "Sample", ...t(font, size, SHEET.ink, {weight})}),
    text(RIGHT, y, label, {name: "Role", ...t(TYPE.data, 9, SHEET.muted, {spacing: 120, align: "end"})}),
    rect(SAMPLE_X, y + 12, RIGHT - SAMPLE_X, 1, {name: "Hairline", ...fillOnly(SHEET.hairline)}),
  ], {name: "Type · " + font});
  return group([
    sectionLabel(TYPE_X, SECTION_TOP, "TYPOGRAPHY"),
    text(TYPE_X - 4, SECTION_TOP + 120, "Aa", {name: "Specimen Aa", ...t(TYPE.display, 104, P.midnight)}),
    ...ROWS.map(row),
  ], {name: "Typography"});
}

/**
 * Near-pure function (new ids). The horizontal lockup: mark, then the name over the spaced descriptor.
 *
 * Args:
 *     x, cy (number): left edge and vertical centre
 *     s (number): mark scale (the mark is 200·s across); the type scales with it
 *     colors ({name, descriptor}): text colours
 *     ring (boolean): ring the mark (for dark grounds)
 *
 * Examples:
 *     >>> horizontalLockup(0, 0, 0.6, {name: "#000", descriptor: "#000"}).name
 *     "Horizontal lockup"
 */
function horizontalLockup(x, cy, s, colors, ring = false) {
  const d = 200 * s, textX = x + d + 0.22 * d;
  return group([
    {...placed(markNightjar({ring}), x + d / 2, cy, s), name: "Mark"},
    text(textX, cy + 0.14 * d, BRAND.name, {name: "Wordmark", ...t(TYPE.display, 0.6 * d, colors.name)}),
    text(textX + 0.02 * d, cy + 0.43 * d, BRAND.descriptor, {name: "Descriptor", ...t(TYPE.text, 0.112 * d, colors.descriptor, {weight: 500, spacing: 560})}),
  ], {name: "Horizontal lockup"});
}

/**
 * Near-pure function (new ids). The stacked lockup: mark above the centred name and descriptor.
 *
 * Examples:
 *     >>> stackedLockup(0, 0, 0.7).name
 *     "Stacked lockup"
 */
function stackedLockup(cx, top, s) {
  const d = 200 * s;
  return group([
    {...placed(markNightjar(), cx, top + d / 2, s), name: "Mark"},
    text(cx, top + d + 0.42 * d, BRAND.name, {name: "Wordmark", ...t(TYPE.display, 0.42 * d, P.midnight, {align: "middle"})}),
    text(cx, top + d + 0.64 * d, BRAND.descriptor, {name: "Descriptor", ...t(TYPE.text, 0.08 * d, P.dusk, {weight: 500, spacing: 560, align: "middle"})}),
    text(cx, top + d + 0.9 * d, "Open skies since 1931", {name: "Tagline", ...t(TYPE.editorial, 0.11 * d, SHEET.muted, {italic: true, align: "middle"})}),
  ], {name: "Stacked lockup"});
}

/**
 * Near-pure function (new ids). An app-icon tile: a rounded square clipping the mark's night disc.
 *
 * Examples:
 *     >>> appIcon(0, 0, 96).children[0].clip
 *     true
 */
function appIcon(x, y, size) {
  const clip = group([
    rect(x, y, size, size, {name: "Icon mask", r: size * ICON_RADIUS_RATIO, ...fillOnly(P.midnight)}),
    rect(x, y, size, size, {name: "Icon ground", ...fillOnly(P.midnight)}),
    placed(markNightjar(), x + size / 2, y + size / 2, size * ICON_MARK_RATIO),
  ], {name: "Icon art", clip: true, shadow: ICON_SHADOW});
  return group([
    clip,
    text(x + size / 2, y + size + 24, size + " px", {name: "Size", ...t(TYPE.data, 10, P.mist, {align: "middle", opacity: 0.6})}),
  ], {name: "App icon · " + size});
}

/**
 * Near-pure function (new ids). Clear-space guide: a dashed box around an area, with the "x" unit noted.
 *
 * Examples:
 *     >>> clearSpace(0, 0, 100, 50, 10).name
 *     "Clear space"
 */
function clearSpace(x, y, w, h, unit) {
  const dashed = {...strokeOnly(P.dusk, 1, {dash: [4, 4]}), opacity: 0.7};
  return group([
    rect(x - unit, y - unit, w + 2 * unit, h + 2 * unit, {name: "Clear-space box", ...dashed}),
    rect(x, y, w, h, {name: "Lockup box", ...strokeOnly(P.dusk, 0.75), opacity: 0.35}),
    path(fromD(`M${x - unit} ${y + h / 2} L${x} ${y + h / 2}`), {name: "x dimension", ...strokeOnly(P.dusk, 1), markerStart: "arrow", markerEnd: "arrow"}),
    text(x - unit / 2, y + h / 2 - 8, "x", {name: "x label", ...t(TYPE.data, 10, P.dusk, {align: "middle"})}),
    text(x - unit + 6, y - unit - 8, "x = moon radius", {name: "Unit note", ...t(TYPE.data, 9, P.dusk)}),
  ], {name: "Clear space"});
}

/**
 * Near-pure function (new ids). Everything on the "Lockups" artboard.
 *
 * Examples:
 *     >>> lockupBoard().art.name
 *     "Lockups"
 */
function lockupBoard() {
  const X = SIDE_X, DIVIDER = X + 560;
  const H_MARK = 0.58, H_LEFT = X + 72, H_CY = 250;
  const lockupW = 200 * H_MARK * 3.55, lockupH = 200 * H_MARK;
  return {
    art: group([
      horizontalLockup(H_LEFT, H_CY, H_MARK, {name: P.midnight, descriptor: P.dusk}),
      stackedLockup(X + 780, 118, 0.62),
    ], {name: "Lockups"}),
    guides: group([
      sectionLabel(X + 48, 64, "HORIZONTAL LOCKUP"),
      sectionLabel(DIVIDER + 48, 64, "STACKED LOCKUP"),
      path(fromD(`M${DIVIDER} 40 L${DIVIDER} ${LOCKUP_H - 40}`), {name: "Divider", ...strokeOnly(SHEET.hairline, 1, {dash: [2, 5], cap: "round"})}),
      clearSpace(H_LEFT, H_CY - lockupH / 2, lockupW, lockupH, 26),
      text(X + 48, LOCKUP_H - 48, "Minimum size  ·  mark 24 px  ·  lockup 120 px wide", {name: "Minimum size", ...t(TYPE.data, 10, SHEET.muted)}),
      text(DIVIDER + 48, LOCKUP_H - 48, "For signage, tickets and square formats", {name: "Usage", ...t(TYPE.data, 10, SHEET.muted)}),
    ], {name: "Lockup guides"}),
  };
}

/**
 * Near-pure function (new ids). Everything on the "Reversed & icons" artboard.
 *
 * Examples:
 *     >>> darkBoard().art.name
 *     "Reversed"
 */
function darkBoard() {
  const X = SIDE_X, Y = DARK_Y, DIVIDER = X + 600;
  const ICON_GAP = 44, ICON_TOP = Y + 268;
  let iconX = X + 72;
  const icons = ICON_SIZES.map(size => {
    const icon = appIcon(iconX, ICON_TOP + (ICON_SIZES[0] - size), size);
    iconX += size + ICON_GAP;
    return icon;
  });
  return {
    art: group([
      horizontalLockup(X + 72, Y + 150, 0.5, {name: P.mist, descriptor: P.moonlight}, true),
      group(icons, {name: "App icons"}),
      placed(markSeal({ground: SHEET.deep, ink: P.moonlight}), DIVIDER + 200, Y + DARK_H / 2 + 6, 1.4),
    ], {name: "Reversed"}),
    guides: group([
      sectionLabel(X + 48, Y + 64, "REVERSED", P.mist),
      sectionLabel(X + 48, ICON_TOP - 28, "APP ICON", P.mist),
      sectionLabel(DIVIDER + 48, Y + 64, "SEAL", P.mist),
      path(fromD(`M${DIVIDER} ${Y + 40} L${DIVIDER} ${Y + DARK_H - 40}`), {name: "Divider", ...strokeOnly(P.mist, 1, {dash: [2, 5], cap: "round", opacity: 0.3})}),
    ], {name: "Dark guides"}),
  };
}

/**
 * Near-pure function (new ids). Builds the Logo exploration sheet document.
 *
 * Examples:
 *     >>> build().artboards.map(a => a.name)
 *     ["Exploration", "Lockups", "Reversed & icons"]
 */
export default function build() {
  const indices = CONCEPTS.map((_, i) => i);
  const lockups = lockupBoard(), dark = darkBoard();
  const boards = [
    artboard("Exploration", 0, 0, SHEET_W, SHEET_H, SHEET.paper),
    artboard("Lockups", SIDE_X, 0, SIDE_W, LOCKUP_H, SHEET.card),
    artboard("Reversed & icons", SIDE_X, DARK_Y, SIDE_W, DARK_H, SHEET.deep),
  ];
  const layers = [
    layer("Grid & captions", [sheetHeader(), group(indices.map(conceptFrame), {name: "Concept cards"})]),
    layer("Concepts", indices.map(conceptMark)),
    layer("Palette & type", [paletteStrip(), typeSpecimen()]),
    layer("Lockups", [lockups.art, dark.art]),
    layer("Guides", [lockups.guides, dark.guides]),
  ];
  return doc(BRAND.full + " — logo exploration", boards, layers, [...Object.values(P), SHEET.paper, SHEET.ink]);
}
