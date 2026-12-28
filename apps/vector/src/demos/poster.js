/**
 * Demo "Poster": PERIGEE, an invented three-night stargazing festival on a dark-sky ridge, in a retro-futurist
 * sunset style. Three artboards share one design system (demos/poster/): the A-ratio poster, a square social post and
 * a wide web banner. Each artboard's content is drawn in its own local coordinates inside named groups that one
 * translate matrix places on the artboard, so every layout below reads in artboard pixels.
 */
import {doc, artboard, layer, group, text, rect, solid, NONE} from "../doc/model.js";
import {translate, rotateAbout} from "../doc/geom.js";
import {C, F, SWATCHES} from "./poster/palette.js";
import {sky, glow, perspectiveGrid, starfield, sun, ridge, ridgePoints, observatory, shootingStar, wordmark, arcText, metaRow, sticker,
  constellation, dimension, orbitArrow, infoColumn} from "./poster/parts.js";

const GAP = 120;  // world space between artboards

/** Mountain crests as fractions of each ridge's box (fy 0 = top of the box); shared by all three artboards. */
const BACK = [[0, 0.55], [0.08, 0.32], [0.17, 0.5], [0.27, 0.1], [0.36, 0.42], [0.44, 0.28], [0.53, 0.5], [0.63, 0.04], [0.72, 0.4], [0.8, 0.22], [0.9, 0.5], [1, 0.3]];
const MID = [[0, 0.55], [0.1, 0.68], [0.22, 0.44], [0.34, 0.7], [0.46, 0.58], [0.58, 0.74], [0.72, 0.28], [0.82, 0.52], [0.92, 0.4], [1, 0.62]];
const FRONT = [[0, 0.5], [0.14, 0.25], [0.3, 0.7], [0.48, 0.4], [0.6, 0.78], [0.75, 0.3], [0.9, 0.62], [1, 0.4]];
const OBSERVATORY_PEAK = 6;
const GRID_RAYS = 19;
const SUN_CLEAR = 1.32;  // stars stay out of this radius (sun radii): the disc and the orbit text around it  // index into MID: its highest crest

const SUBLINE = "Three nights of stars, sound & slow looking.";
const DATES = "20—22.08.2027";

/**
 * Near-pure function (new ids). The parts every artboard shares — sky, stars, sun, mountains, observatory — from a
 * spec in artboard pixels.
 *
 * Args:
 *     w, h (number): artboard size
 *     s (object): {horizon, starsH, starCount, seed, avoid: star keep-out zones, sun: [cx, cy, r, tilt],
 *         back, mid, front: [top, height], obsScale, beamTo: [x, y], gridRows, gridH?: a floor shorter than the ground, faded out}
 *
 * Returns:
 *     {background: Node[], illustration: Node[]}
 *
 * Examples:
 *     >>> // landscape(900, 1260, POSTER_SPEC).illustration[0].name → "Sun"
 */
function landscape(w, h, s) {
  /** Pure function. A full-width band as a box. @example // w=900: box([100, 50]) // {x: 0, y: 100, w: 900, h: 50} */
  const box = ([top, height]) => ({x: 0, y: top, w, h: height});
  const [ox, oy] = ridgePoints(box(s.mid), MID)[OBSERVATORY_PEAK];
  const background = [
    sky({x: 0, y: 0, w, h: s.horizon}),
    starfield({x: 0, y: 0, w, h: s.starsH}, s.starCount, s.seed, [{cx: s.sun[0], cy: s.sun[1], r: s.sun[2] * SUN_CLEAR}, ...s.avoid]),
    {...glow(w / 2, s.horizon, w * 0.7, s.horizon * 0.28, C.coral, 0.55, "Horizon glow"), blur: 12},
  ];
  const illustration = [
    sun(...s.sun),
    {...glow(w / 2, s.back[0] + s.back[1] * 0.55, w * 0.62, s.back[1] * 0.2, C.cream, 0.3, "Mist"), blur: 16},
    ridge(box(s.back), BACK, [C.plum, C.violet], C.coral, "Ridge — far"),
    ridge(box(s.mid), MID, [C.violet, "#22124a"], C.rose, "Ridge — middle"),
    observatory(ox, oy + 2, s.obsScale, ...s.beamTo),
    ridge(box(s.front), FRONT, ["#170d36", C.ink], null, "Ridge — near (ground)", h),  // runs down to the artboard foot
    perspectiveGrid({x: 0, y: s.horizon, w, h: s.gridH ?? h - s.horizon}, GRID_RAYS, s.gridRows, s.gridH !== undefined),
  ];
  return {background, illustration};
}

/**
 * Near-pure function (new ids). The 900 × 1260 poster: sun and ridge in the top two thirds, the chrome wordmark on
 * the ground, a four-column info grid at the foot.
 *
 * Returns:
 *     {background, illustration, typography, details: Node[]}
 *
 * Examples:
 *     >>> posterLayout(900, 1260).typography.length > 0
 *     true
 */
function posterLayout(w, h) {
  const M = 60, R = w - M;  // margins
  const SUN = [450, 470, 230, -12], TITLE_SIZE = 317, TITLE_BASE = 1046, SUB_BASE = 1098, RULE_Y = 1122, INFO_BASE = 1150;
  const HERON = {x: 680, y: 132, s: 160};
  const heronStar = [HERON.x + 0.64 * HERON.s, HERON.y + 0.5 * HERON.s];  // HERON's 4th star, where the telescope points
  const {background, illustration} = landscape(w, h, {horizon: 800, starsH: 640, starCount: 70, seed: 7, sun: SUN,
    back: [540, 260], mid: [600, 200], front: [750, 50], obsScale: 1, beamTo: heronStar, gridRows: 9, gridH: 300,
    avoid: [{x: 0, y: 55, w, h: 30}, {cx: 150, cy: 205, r: 84}, {x: 470, y: 150, w: 200, h: 50}]});  // meta row, sticker, caption
  const columns = [["WHEN", "Fri 20 — Sun 22 Aug\nGates 18:00, till dawn"], ["WHERE", "Kestrel Ridge\nDark-Sky Reserve"],
    ["PROGRAMME", "Telescopes, talks &\nambient sets"], ["TICKETS", "perigee.example\nfrom 48 a night"]];
  const colW = (R - M) / columns.length;
  const typography = [
    metaRow(M, R, 72, "PERIGEE · NIGHT-SKY FESTIVAL", DATES),
    arcText(SUN[0], SUN[1], SUN[2] + 42, 207, 333, "LOOK UP  ·  STAY LATE  ·  LOOK UP",
      {font: F.grotesk, weight: 500, size: 15, spacing: 420, fill: solid(C.cream, 0.85)}),
    wordmark(M, TITLE_BASE, TITLE_SIZE),
    text(M, SUB_BASE, SUBLINE, {name: "Subline", font: F.serif, italic: true, size: 28, fill: solid(C.cream)}),
    text(R, SUB_BASE, "N°07", {name: "Edition", font: F.number, weight: 900, size: 28, align: "end", fill: solid(C.gold)}),
    rect(M, RULE_Y, R - M, 1, {name: "Foot rule", fill: solid(C.cream, 0.35), stroke: NONE}),
    group(columns.map(([label, body], i) => infoColumn(M + i * colW, INFO_BASE, label, body)), {name: "Info grid"}),
  ];
  const details = [
    sticker(150, 205, 74, "3", "NIGHTS"),
    constellation(HERON.x, HERON.y, HERON.s, "left"),
    shootingStar(470, 120, 320, 168),
    orbitArrow(SUN[0], SUN[1], SUN[2] * 1.62, SUN[2] * 0.4, SUN[3], 118, 148),
    dimension(700, 664, 700, 792, "ALT 1,840 M"),
    text(36, 780, "52.4° N  ·  BORTLE CLASS 2  ·  DARK-SKY RESERVE", {name: "Edge note", font: F.mono, size: 10, spacing: 200,
      fill: solid(C.cream, 0.6), m: rotateAbout(-90, 36, 780)}),
  ];
  return {background, illustration, typography, details};
}

/**
 * Near-pure function (new ids). The 1080 × 1080 social post: the same sky, the wordmark centred across the foot.
 *
 * Examples:
 *     >>> socialLayout(1080, 1080).details.length > 0
 *     true
 */
function socialLayout(w, h) {
  const M = 72, R = w - M;
  const SUN = [540, 440, 230, -12], TITLE_SIZE = 350, TITLE_BASE = h - M;
  const HERON = {x: 850, y: 118, s: 140};
  const heronStar = [HERON.x + 0.64 * HERON.s, HERON.y + 0.5 * HERON.s];
  const {background, illustration} = landscape(w, h, {horizon: 770, starsH: 620, starCount: 80, seed: 11, sun: SUN,
    back: [530, 240], mid: [600, 170], front: [720, 50], obsScale: 1.1, beamTo: heronStar, gridRows: 8,
    avoid: [{x: 0, y: 70, w, h: 30}, {cx: 180, cy: 230, r: 92}, {x: 820, y: 270, w: 200, h: 70}]});  // meta row, sticker, caption
  const typography = [
    metaRow(M, R, 86, "PERIGEE · N°07", DATES),
    arcText(SUN[0], SUN[1], SUN[2] + 44, 212, 328, "LOOK UP  ·  STAY LATE  ·  LOOK UP",
      {font: F.grotesk, weight: 500, size: 17, spacing: 420, fill: solid(C.cream, 0.85)}),
    wordmark(w / 2, TITLE_BASE, TITLE_SIZE, "middle"),
  ];
  const details = [
    sticker(180, 230, 82, "3", "NIGHTS"),
    constellation(HERON.x, HERON.y, HERON.s, "below"),
    shootingStar(300, 360, 170, 410),
  ];
  return {background, illustration, typography, details};
}

/**
 * Near-pure function (new ids). The 1500 × 500 banner: wordmark and subline on the left, the sun rising on the right.
 *
 * Examples:
 *     >>> bannerLayout(1500, 500).typography.length > 0
 *     true
 */
function bannerLayout(w, h) {
  const M = 56, R = w - M;
  const SUN = [1170, 272, 158, -10], TITLE_SIZE = 236, TITLE_BASE = 318, HORIZON = 440;
  const {background, illustration} = landscape(w, h, {horizon: HORIZON, starsH: 300, starCount: 90, seed: 23, sun: SUN,
    back: [290, 150], mid: [345, 95], front: [410, 30], obsScale: 0.85, beamTo: [900, 150], gridRows: 3,  // the telescope tracks the meteor
    avoid: [{x: 0, y: 42, w, h: 30}, {x: 40, y: 140, w: 640, h: 200}, {cx: 790, cy: 225, r: 76}]});  // meta row, wordmark, sticker
  const typography = [
    metaRow(M, R, 58, "PERIGEE · NIGHT-SKY FESTIVAL · N°07", DATES),
    wordmark(M, TITLE_BASE, TITLE_SIZE),
    text(M, 372, SUBLINE, {name: "Subline", font: F.serif, italic: true, size: 30, fill: solid(C.cream),
      shadow: {x: 0, y: 2, blur: 8, color: C.ink, alpha: 0.7}}),
    text(M, h - 18, "KESTREL RIDGE DARK-SKY RESERVE  ·  PERIGEE.EXAMPLE", {name: "Foot line", font: F.mono, size: 11, spacing: 200, fill: solid(C.cream, 0.8)}),
    arcText(SUN[0], SUN[1], SUN[2] + 34, 214, 326, "LOOK UP  ·  STAY LATE",
      {font: F.grotesk, weight: 500, size: 14, spacing: 420, fill: solid(C.cream, 0.85)}),
  ];
  const details = [
    sticker(790, 225, 66, "3", "NIGHTS"),
    shootingStar(1010, 112, 900, 150),
  ];
  return {background, illustration, typography, details};
}

/**
 * Near-pure function (new ids). The Perigee demo document: three artboards laid out in a row with GAP between them,
 * four named layers, each holding one named group per artboard.
 *
 * Returns:
 *     Document
 *
 * Examples:
 *     >>> build().artboards.map(a => a.name)
 *     ["Poster — A ratio", "Social — square", "Banner — wide"]
 */
export default function build() {
  const POSTER = [900, 1260], SOCIAL = [1080, 1080], BANNER = [1500, 500];
  const boards = [
    {name: "Poster — A ratio", x: 0, y: 0, size: POSTER, layout: posterLayout},
    {name: "Social — square", x: POSTER[0] + GAP, y: 0, size: SOCIAL, layout: socialLayout},
    {name: "Banner — wide", x: POSTER[0] + GAP, y: SOCIAL[1] + GAP, size: BANNER, layout: bannerLayout},
  ];
  const drawn = boards.map(b => ({...b, parts: b.layout(...b.size)}));
  /** Near-pure function (new node ids). One layer holding the `key` parts of every board, each board's parts in a group moved to the board's position. */
  const layerOf = (name, key) => layer(name, drawn.map(b => group(b.parts[key], {name: b.name.split(" — ")[0] + " · " + name, m: translate(b.x, b.y)})));
  return doc("Perigee — festival poster",
    boards.map(b => artboard(b.name, b.x, b.y, ...b.size, C.night)),
    [layerOf("Background", "background"), layerOf("Illustration", "illustration"), layerOf("Typography", "typography"), layerOf("Details", "details")],
    SWATCHES);
}
