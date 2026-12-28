/**
 * Slide masters and layouts. A master holds the background and the decorations every slide shows; each layout adds
 * its own decorations and the placeholders (title, body, subtitle, picture…) that new slides copy (deck.newSlide).
 * Placeholder kinds: title, subtitle, body, body2, caption, picture, quote, number.
 *
 * A theme's look is drawn here, keyed by its `decor` style (DESIGNS): the master's decorations (on every slide), a
 * special Title layout (it hides the master's and draws its own), a Section Header layout with a bold accent panel on
 * the left, and a small mark under the title of the titled layouts. Every decoration carries `themeDecor: true`, so
 * applying another theme (src/design/theme-ops.js) can swap them while keeping the user's own master elements.
 * Layouts carry `base` (the standard layout they come from), so a renamed or duplicated layout still gets its design.
 * Everything is laid out for the deck's size (default 1280 x 720 slide units).
 */
import {textBody, para, newId} from "./deck.js";

const M = 64;  // slide margin, slide units: two thirds of an inch on a 13.33 in slide
const BASE_H = 720;  // layout heights are designed for a 720-unit-tall slide and scale with the deck's height
const BASE_W = 1280;  // title art is designed for a 1280-unit-wide slide; art beside a left-aligned title shrinks on narrower ones
const PANEL_SHARE = 0.36;  // the Section Header's accent panel: about a third of the width, leaving the title a wide column
const LEFT_TITLE_SHARE = 0.55;  // a left-aligned title slide keeps its text in the left 55%, clear of the theme's art on the right
export const DEFAULT_SIZE = {w: 1280, h: 720};

/** The layouts whose title sits in the standard top band, where themes draw a mark under it. */
const TITLED = new Set(["Title and Content", "Two Content", "Comparison", "Title Only"]);

/**
 * Near-pure function (new id). A placeholder: an empty text shape on a layout, with the prompt shown while it is empty.
 *
 * @param {string} kind - placeholder kind
 * @param {object} box - {x, y, w, h}
 * @param {string} prompt - e.g. "Click to add title"
 * @param {object} defaults - text defaults {font, size, color, b}
 * @param {object} [paraProps] - paragraph props every new paragraph takes (align, list)
 * @param {object} [bodyProps] - text body props (vAlign, autofit)
 * @returns {object}
 *
 * @example placeholder("title", {x: 0, y: 0, w: 10, h: 10}, "Title", {size: 40}).placeholder // "title"
 */
export function placeholder(kind, box, prompt, defaults, paraProps = {}, bodyProps = {}) {
  return {id: newId("ph"), type: "shape", geom: "rect", placeholder: kind, prompt, ...box, rot: 0, opacity: 1,
    fill: {type: "none"}, stroke: null, shadow: null, text: textBody([para("", paraProps)], {vAlign: "top", autofit: "shrink", ...bodyProps, defaults})};
}

const TITLE = {font: "heading", size: 48, color: "text", b: true};
const BODY = {font: "body", size: 26, color: "text"};

/**
 * Near-pure function (new ids). The layouts every master has, laid out for a slide size, with a theme's layout
 * decorations (DESIGNS) when a decor style is given.
 *
 * @param {{w: number, h: number}} [size] - slide size in slide units
 * @param {string} [decor] - theme decor style, e.g. "paper" ("" for none)
 * @returns {object[]}
 *
 * @example standardLayouts().map(l => l.name)[0] // "Title"
 * @example standardLayouts({w: 960, h: 720}, "rule")[0].hideMaster // true
 */
export function standardLayouts(size = DEFAULT_SIZE, decor = "") {
  const {w: W, h: H} = size;
  const k = H / BASE_H;
  const y = v => Math.round(v * k);
  const half = (W - 3 * M) / 2;
  const design = DESIGNS[decor] ?? DESIGNS.none;
  const panel = Math.round(W * PANEL_SHARE);
  const leftTitle = design.titleAlign === "left";
  const titleW = leftTitle ? Math.round(W * LEFT_TITLE_SHARE) : W - M * 4;
  const align = leftTitle ? "left" : "center";
  const layout = (name, elements, extra = {}) => {
    const art = name === "Title" ? design.title(W, H) : name === "Section Header" ? design.section(W, H, panel) : genericArt(name, W, H);
    const titled = TITLED.has(name) ? scaledY(design.titled(W, H), k) : [];
    return {id: newId("layout"), name, base: name, background: art.background ?? null, ...(art.hideMaster ? {hideMaster: true} : {}),
      elements: [...(art.elements ?? []), ...titled, ...elements], ...extra};
  };
  return [
    layout("Title", [
      placeholder("title", {x: M * 2, y: y(200), w: titleW, h: y(170)}, "Click to add title", {...TITLE, size: 72}, {align}, {vAlign: "bottom"}),
      placeholder("subtitle", {x: M * 2, y: y(390), w: titleW, h: y(90)}, "Click to add subtitle", {...BODY, size: 30, color: "muted"}, {align}),
    ]),
    layout("Title and Content", [
      placeholder("title", {x: M, y: y(40), w: W - 2 * M, h: y(110)}, "Click to add title", TITLE, {}, {vAlign: "middle"}),
      placeholder("body", {x: M, y: y(170), w: W - 2 * M, h: y(480)}, "Click to add text", BODY, {list: "bullet"}),
    ]),
    layout("Section Header", [
      placeholder("title", {x: panel + M, y: y(190), w: W - panel - 2 * M, h: y(210)}, "Section title", {...TITLE, size: 60}, {}, {vAlign: "bottom"}),
      placeholder("subtitle", {x: panel + M, y: y(414), w: W - panel - 2 * M, h: y(100)}, "Section subtitle", {...BODY, color: "accent1"}),
    ]),
    layout("Two Content", [
      placeholder("title", {x: M, y: y(40), w: W - 2 * M, h: y(110)}, "Click to add title", TITLE, {}, {vAlign: "middle"}),
      placeholder("body", {x: M, y: y(170), w: half, h: y(480)}, "Click to add text", BODY, {list: "bullet"}),
      placeholder("body2", {x: 2 * M + half, y: y(170), w: half, h: y(480)}, "Click to add text", BODY, {list: "bullet"}),
    ]),
    layout("Comparison", [
      placeholder("title", {x: M, y: y(40), w: W - 2 * M, h: y(110)}, "Click to add title", TITLE, {}, {vAlign: "middle"}),
      placeholder("caption", {x: M, y: y(160), w: half, h: y(60)}, "Left heading", {...BODY, b: true, color: "accent1"}),
      placeholder("body", {x: M, y: y(230), w: half, h: y(420)}, "Click to add text", BODY, {list: "bullet"}),
      placeholder("subtitle", {x: 2 * M + half, y: y(160), w: half, h: y(60)}, "Right heading", {...BODY, b: true, color: "accent2"}),
      placeholder("body2", {x: 2 * M + half, y: y(230), w: half, h: y(420)}, "Click to add text", BODY, {list: "bullet"}),
    ]),
    layout("Title Only", [
      placeholder("title", {x: M, y: y(40), w: W - 2 * M, h: y(110)}, "Click to add title", TITLE, {}, {vAlign: "middle"}),
    ]),
    layout("Picture with Caption", [
      placeholder("picture", {x: M, y: M, w: Math.round(W * 0.5625), h: H - 2 * M}, "Picture", {...BODY, color: "muted"}, {align: "center"}, {vAlign: "middle"}),
      placeholder("title", {x: Math.round(W * 0.65625), y: y(140), w: W - Math.round(W * 0.65625) - M, h: y(160)}, "Caption title", {...TITLE, size: 40}, {}, {vAlign: "bottom"}),
      placeholder("caption", {x: Math.round(W * 0.65625), y: y(320), w: W - Math.round(W * 0.65625) - M, h: y(280)}, "Caption text", {...BODY, size: 22, color: "muted"}),
    ]),
    layout("Quote", [
      placeholder("quote", {x: M * 2, y: y(160), w: W - M * 4, h: y(300)}, "Quote", {font: "heading", size: 52, color: "text", i: true}, {align: "center"}, {vAlign: "middle"}),
      placeholder("caption", {x: M * 2, y: y(480), w: W - M * 4, h: y(60)}, "Who said it", {...BODY, size: 24, color: "accent1"}, {align: "center"}),
    ]),
    layout("Big Number", [
      placeholder("number", {x: M, y: y(110), w: W - 2 * M, h: y(300)}, "42", {font: "heading", size: 200, color: "accent1", b: true}, {align: "center"}, {vAlign: "bottom"}),
      placeholder("caption", {x: M * 2, y: y(450), w: W - M * 4, h: y(120)}, "What the number means", {...BODY, size: 30, color: "muted"}, {align: "center"}),
    ]),
    layout("Blank", []),
  ];
}

/* ---------- decoration builders (near-pure: each makes new ids) ---------- */

/** Near-pure function (new id). A decoration shape: fixed theme art, recognised by `themeDecor`. @example deco({x: 0}).themeDecor // true */
function deco(props) {
  return {id: newId("deco"), type: "shape", geom: "rect", x: 0, y: 0, w: 10, h: 10, rot: 0, flipH: false, flipV: false, opacity: 1,
    fill: {type: "none"}, stroke: null, shadow: null, themeDecor: true, ...props};
}

/** Pure function. A solid fill. @example solid("accent1") // {type: "solid", color: "accent1"} */
const solid = color => ({type: "solid", color});

/** Pure function. A soft glow: a radial fill fading from a colour to transparent. @example glowFill("accent1/50").stops[1].color // "accent1/0" */
const glowFill = color => ({type: "radial", stops: [{pos: 0, color}, {pos: 1, color: `${color.split("/")[0]}/0`}]});

/** Pure function. A linear gradient fill through evenly spaced colours. @example linear(90, ["a", "b"]).stops[1] // {pos: 1, color: "b"} */
const linear = (angle, colors) => ({type: "gradient", angle, stops: colors.map((color, i) => ({pos: i / (colors.length - 1), color}))});

/** Near-pure function (new id). A rectangle. */
const box = (x, y, w, h, fill, extra = {}) => deco({x, y, w, h, fill, ...extra});

/** Near-pure function (new id). An ellipse by its centre and radii. */
const oval = (cx, cy, rx, ry, fill, extra = {}) => deco({geom: "ellipse", x: cx - rx, y: cy - ry, w: 2 * rx, h: 2 * ry, fill, ...extra});

/** Near-pure function (new id). A soft glow centred on (cx, cy). */
const glow = (cx, cy, rx, ry, color) => oval(cx, cy, rx, ry, glowFill(color));

/** Near-pure function (new id). An outline (no fill). */
const outline = (geom, x, y, w, h, color, width, extra = {}) => deco({geom, x, y, w, h, stroke: {color, width, dash: "solid"}, ...extra});

/** Near-pure function (new id). A four-point sparkle centred on (cx, cy). */
const sparkle = (cx, cy, r, color) => deco({geom: "star4", adj: 0.18, x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, fill: solid(color)});

/** Near-pure function (new id). An arch standing on (x, y + h): a stadium whose lower half runs off the slide's bottom. */
const arch = (x, top, w, H, fill, extra = {}) => deco({geom: "roundRect", adj: 1, x, y: top, w, h: (H - top) + w, fill, ...extra});

/** A leaf outline in the 24-unit icon box: pointed at both ends, fuller on its upper side, lying along the x axis. */
const LEAF_PATH = "M1 12C5 5.5 14 3.5 23 11.5C15 19 6 19.5 1 12Z";
const LEAF_DEPTH = 0.36;  // the leaf's box height as a share of its length: a slender leaf (its outline fills two thirds of the box)

/** Near-pure function (new id). A leaf (an icon-geometry shape) centred on (cx, cy), turned about its centre. */
const leaf = (cx, cy, length, color, rot) => deco({geom: "icon", icon: "leaf", iconPath: LEAF_PATH, x: cx - length / 2, y: cy - length * LEAF_DEPTH / 2,
  w: length, h: length * LEAF_DEPTH, fill: solid(color), rot});

/**
 * Pure function. Deterministic scattered points (a small linear congruential generator), so a theme draws the same
 * stars every time.
 *
 * @param {number} n - how many
 * @param {number} seed
 * @param {{x: number, y: number, w: number, h: number}} area
 * @returns {{x: number, y: number, t: number}[]} t: a third random value 0–1 (size, opacity)
 *
 * @example scatter(2, 7, {x: 0, y: 0, w: 100, h: 100}).length // 2
 * @example scatter(1, 7, {x: 0, y: 0, w: 100, h: 100})[0].x === scatter(1, 7, {x: 0, y: 0, w: 100, h: 100})[0].x // true
 */
export function scatter(n, seed, area) {
  let s = seed;
  const next = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };  // Numerical Recipes LCG constants
  return Array.from({length: n}, () => ({x: area.x + next() * area.w, y: area.y + next() * area.h, t: next()}));
}

/** Near-pure function (new ids). Tiny stars over an area. */
function stars(n, seed, area, color = "text") {
  const OPACITIES = [35, 55, 80];  // three brightnesses read as depth
  return scatter(n, seed, area).map(p => { const r = 1 + p.t * 2.2; return oval(p.x, p.y, r, r, solid(`${color}/${OPACITIES[Math.floor(p.t * 3)]}`)); });
}

/** Near-pure function (new ids). Confetti over an area: dots, squares, triangles and rings in the accents. */
function confetti(n, seed, area, avoid = null) {
  const ACCENTS = ["accent1", "accent2", "accent3", "accent4", "accent5"];
  const SIZE = 10, SPREAD = 12;  // slide units: confetti pieces 10–22 units across
  return scatter(n * 2, seed, area).filter(p => !avoid || p.x < avoid.x || p.x > avoid.x + avoid.w || p.y < avoid.y || p.y > avoid.y + avoid.h).slice(0, n).map((p, i) => {
    const color = ACCENTS[i % ACCENTS.length], s = SIZE + p.t * SPREAD;
    switch (i % 4) {
      case 0: return oval(p.x, p.y, s / 2, s / 2, solid(color));
      case 1: return box(p.x, p.y, s * 0.8, s * 0.8, solid(color), {rot: Math.round(p.t * 90)});
      case 2: return deco({geom: "triangle", x: p.x, y: p.y, w: s, h: s * 0.9, fill: solid(color), rot: Math.round(p.t * 120)});
      default: return outline("ellipse", p.x, p.y, s, s, color, 3);
    }
  });
}

/**
 * Pure function. Elements moved down in proportion to the slide's height (for art designed on a 720-unit-tall slide
 * that sits at a fixed height, like the mark under a title).
 *
 * @param {object[]} elements
 * @param {number} k - deck height / 720
 * @returns {object[]}
 *
 * @example scaledY([{y: 150}], 2)[0].y // 300
 */
function scaledY(elements, k) {
  return k === 1 ? elements : elements.map(el => ({...el, y: Math.round(el.y * k)}));
}

/** Near-pure function (new ids). The decorations every theme gives the Quote and Big Number layouts. */
function genericArt(name, W, H) {
  const k = H / BASE_H;
  if (name === "Quote") {
    const mark = deco({x: M * 2 - 24, y: Math.round(40 * k), w: 200, h: 220, text: textBody([para("\u201C")], {padding: [0, 0, 0, 0], defaults: {font: "heading", size: 240, color: "accent1/35"}})});
    return {elements: [mark]};
  }
  if (name === "Big Number") return {elements: [box(W / 2 - 40, Math.round(430 * k), 80, 4, solid("accent1"))]};
  return {};
}

/**
 * Each decor style's art. master(W, H): elements on every slide. titled(W, H): a mark under the standard title.
 * title(W, H): the Title layout ({elements, background?, hideMaster?}). section(W, H, P): the Section Header's left
 * panel of width P. titleAlign: "left" puts the title slide's text in the left column.
 */
const DESIGNS = {
  none: {master: () => [], titled: () => [], title: () => ({}), section: (W, H, P) => ({elements: [box(0, 0, P, H, solid("accent1"))]})},

  aurora: {
    master: (W, H) => [
      glow(W - 140, -20, 380, 280, "accent1/55"), glow(110, H + 40, 350, 260, "accent2/45"),
      sparkle(W - 110, 70, 11, "accent1/80"), sparkle(W - 160, 118, 5, "text/60"),
    ],
    titled: () => [box(M + 12, 150, 180, 3, linear(90, ["accent1", "accent2"]))],
    title: (W, H) => ({hideMaster: true, background: linear(160, ["background", "surface"]), elements: [
      glow(250, 50, 450, 310, "accent1/60"), glow(W - 210, 100, 430, 300, "accent5/50"), glow(W * 0.45, H + 20, 450, 280, "accent2/45"),
      deco({geom: "wave", x: -40, y: 0, w: W + 80, h: Math.round(H * 0.32), flipV: true, fill: linear(90, ["accent2/0", "accent2/40", "accent1/45", "accent5/0"])}),
      deco({geom: "wave", x: -40, y: 0, w: W + 80, h: Math.round(H * 0.2), flipV: true, flipH: true, fill: linear(90, ["accent5/0", "accent5/35", "accent2/30", "accent2/0"])}),
      sparkle(W * 0.18, H * 0.2, 12, "text/80"), sparkle(W * 0.83, H * 0.16, 9, "text/70"), sparkle(W * 0.9, H * 0.78, 14, "accent1/80"), sparkle(W * 0.1, H * 0.82, 7, "text/60"),
    ]}),
    section: (W, H, P) => ({hideMaster: true, elements: [
      box(0, 0, P, H, linear(160, ["accent1", "accent5"])), glow(60, H - 60, 260, 220, "accent2/70"),
      sparkle(P - 80, 90, 16, "background/90"), sparkle(P - 130, 150, 7, "background/70"), sparkle(90, 200, 5, "background/60"),
    ]}),
  },

  rule: {
    master: (W, H) => {
      const y = H - 46;
      return [box(M, y, W / 2 - 20 - M, 1.5, solid("muted/45")), box(W / 2 + 20, y, W / 2 - 20 - M, 1.5, solid("muted/45")),
        deco({geom: "diamond", x: W / 2 - 6, y: y - 5.25, w: 12, h: 12, fill: solid("accent1")})];
    },
    titled: () => [box(M + 12, 150, 64, 3, solid("accent1"))],
    title: (W, H) => ({hideMaster: true, elements: [
      box(M * 2, H * 0.208, W - M * 4, 2, solid("text/70")), box(M * 2, H * 0.208 + 8, W - M * 4, 1, solid("text/40")),
      box(M * 2, H - 160, W - M * 4, 1, solid("text/40")), box(M * 2, H - 152, W - M * 4, 2, solid("text/70")),
      deco({geom: "diamond", x: W / 2 - 7, y: H - 162, w: 14, h: 14, fill: solid("accent1")}),
    ]}),
    section: (W, H, P) => ({hideMaster: true, elements: [
      box(0, 0, P, H, solid("surface")), box(P - 14, 0, 2, H, solid("accent1")), box(P - 8, 0, 1, H, solid("accent1/50")),
      outline("ellipse", P / 2 - P * 0.24, H / 2 - P * 0.24, P * 0.48, P * 0.48, "accent1/60", 2),
      deco({geom: "diamond", x: P / 2 - 10, y: H / 2 - 10, w: 20, h: 20, fill: solid("accent1")}),
    ]}),
  },

  band: {
    titleAlign: "left",
    master: (W, H) => [box(0, 0, 16, H, solid("accent1")),
      box(W - M - 50, 26, 14, 14, solid("accent1")), box(W - M - 32, 26, 14, 14, solid("accent2")), box(W - M - 14, 26, 14, 14, solid("accent3"))],
    titled: () => [box(M + 12, 148, 48, 6, solid("accent1"))],
    title: (W, H) => {
      const s = Math.min(1, W / BASE_W);  // the art shrinks with a narrower slide, so it stays clear of the left-aligned title
      return {hideMaster: true, elements: [
        box(0, 0, 16, H, solid("accent1")),
        oval(W - 150 * s, H * 0.42, 280 * s, 280 * s, solid("accent1")), oval(W - 170 * s, H - 120 * s, 110 * s, 110 * s, solid("accent2")),
        box(W - 500 * s, 96, 92 * s, 92 * s, solid("accent3"), {rot: 12}), outline("ellipse", W - 520 * s, H - 200 * s, 120 * s, 120 * s, "text", 3),
        box(0, H - 14, W * 0.5, 14, solid("accent1")), box(W * 0.5, H - 14, W * 0.3, 14, solid("accent2")), box(W * 0.8, H - 14, W * 0.2, 14, solid("accent3")),
      ]};
    },
    section: (W, H, P) => ({hideMaster: true, elements: [
      box(0, 0, P, H, solid("accent1")), oval(P - 40, H - 90, 150, 150, solid("accent2")), box(M, M, 56, 56, solid("accent3")),
      box(P, 0, 16, H, solid("text")),
    ]}),
  },

  orbs: {
    master: (W, H) => [
      glow(W - 90, H - 50, 230, 230, "accent2/55"), glow(90, 50, 230, 230, "accent1/50"),
      ...stars(26, 11, {x: 0, y: 0, w: W, h: H}), sparkle(W - 220, 60, 8, "text/80"), sparkle(150, H - 70, 6, "text/60"),
    ],
    titled: () => [box(M + 12, 150, 60, 4, linear(90, ["accent1", "accent2"]), {geom: "roundRect", adj: 1})],
    title: (W, H) => ({hideMaster: true, elements: [
      glow(160, 80, 420, 330, "accent1/45"), glow(W - 210, H - 170, 420, 360, "accent2/45"),
      ...stars(70, 23, {x: 0, y: 0, w: W, h: H}),
      oval(W - 200, H - 150, 190, 190, {type: "radial", cx: 35, cy: 30, stops: [{pos: 0, color: "accent1"}, {pos: 0.6, color: "accent2/85"}, {pos: 1, color: "surface"}]}),
      outline("ellipse", W - 520, H - 215, 640, 130, "accent1/70", 3, {rot: -14}),
      sparkle(W * 0.2, H * 0.22, 12, "text/85"), sparkle(W * 0.72, H * 0.12, 8, "text/70"), sparkle(W * 0.08, H * 0.7, 10, "accent2/80"),
    ]}),
    section: (W, H, P) => ({hideMaster: true, elements: [
      box(0, 0, P, H, linear(160, ["surface", "background"])),
      glow(P * 0.5, H * 0.74, P * 0.5, H * 0.4, "accent1/60"), glow(P * 0.55, H * 0.2, P * 0.45, H * 0.3, "accent2/45"),  // both fade out by the panel's edge
      ...stars(30, 5, {x: 0, y: 0, w: P, h: H}), ...stars(18, 41, {x: P, y: 0, w: W - P, h: H}),
      oval(P * 0.62, H * 0.36, 58, 58, {type: "radial", cx: 35, cy: 30, stops: [{pos: 0, color: "accent1"}, {pos: 0.6, color: "accent2/85"}, {pos: 1, color: "surface"}]}),
      outline("ellipse", P * 0.62 - 110, H * 0.36 - 22, 220, 44, "accent1/70", 2, {rot: -14}),
      sparkle(P * 0.2, H * 0.18, 10, "text/80"), box(P - 1, 0, 2, H, solid("accent1/50")),
    ]}),
  },

  wave: {
    master: (W, H) => [
      deco({geom: "wave", x: 0, y: H - 70, w: W, h: 70, flipH: true, fill: solid("accent1/30")}),
      deco({geom: "wave", x: 0, y: H - 46, w: W, h: 46, fill: solid("accent1")}),
    ],
    titled: () => [box(M + 12, 150, 56, 3, solid("accent2"))],
    title: (W, H) => ({hideMaster: true, elements: [
      deco({geom: "triangle", x: W * 0.5, y: H - 300, w: 600, h: 300, fill: solid("accent1/16")}),
      deco({geom: "triangle", x: W * 0.28, y: H - 250, w: 520, h: 250, fill: solid("accent1/10")}),
      oval(W - 210, 150, 58, 58, solid("accent4")),
      deco({geom: "wave", x: 0, y: H - 190, w: W, h: 190, flipH: true, fill: solid("accent2/35")}),
      deco({geom: "wave", x: 0, y: H - 150, w: W, h: 150, fill: solid("accent1/55")}),
      deco({geom: "wave", x: 0, y: H - 100, w: W, h: 100, flipH: true, fill: solid("accent1")}),
    ]}),
    section: (W, H, P) => ({hideMaster: true, elements: [
      box(0, 0, P, H, solid("accent1")), oval(P / 2, 170, 52, 52, solid("accent4")),
      deco({geom: "wave", x: 0, y: H - 200, w: P, h: 200, fill: solid("background/18")}),
      deco({geom: "wave", x: 0, y: H - 130, w: P, h: 130, flipH: true, fill: solid("background/30")}),
      deco({geom: "wave", x: P, y: H - 46, w: W - P, h: 46, fill: solid("accent1/30")}),
    ]}),
  },

  frame: {
    master: (W, H) => [outline("rect", 24, 24, W - 48, H - 48, "accent1/60", 2), outline("rect", 32, 32, W - 64, H - 64, "accent1/22", 1)],
    titled: () => [box(M + 12, 150, 40, 3, solid("accent1"))],
    title: (W, H) => ({hideMaster: true, background: {type: "radial", stops: [{pos: 0, color: "surface"}, {pos: 1, color: "background"}]}, elements: [
      outline("rect", 28, 28, W - 56, H - 56, "accent1", 2), outline("rect", 40, 40, W - 80, H - 80, "accent1/40", 1),
      box(W / 2 - 70, H * 0.529, 140, 2, solid("accent1")),
      deco({geom: "diamond", x: W / 2 - 84, y: H * 0.529 - 4, w: 10, h: 10, fill: solid("accent1")}), deco({geom: "diamond", x: W / 2 + 74, y: H * 0.529 - 4, w: 10, h: 10, fill: solid("accent1")}),
    ]}),
    section: (W, H, P) => ({hideMaster: true, elements: [
      box(0, 0, P, H, solid("surface")), glow(P / 2, 0, P * 0.6, H * 0.5, "accent1/22"),
      outline("rect", 24, 24, P - 48, H - 48, "accent1/60", 2), box(P - 1, 0, 2, H, solid("accent1")),
      outline("rect", P + 24, 24, W - P - 48, H - 48, "accent1/22", 1),
    ]}),
  },

  corner: {
    master: (W, H) => [
      leaf(W - 70, H - 36, 170, "accent1", -32), leaf(W - 150, H - 14, 150, "accent6", -8), leaf(W - 26, H - 120, 150, "accent1/60", -72),
      leaf(28, 18, 110, "accent6/70", 28), leaf(84, 6, 90, "accent1/45", 8),
    ],
    titled: () => [oval(M + 18, 153, 6, 6, solid("accent1")), box(M + 30, 152, 44, 2, solid("accent1/60"))],
    title: (W, H) => ({hideMaster: true, elements: [
      oval(W / 2, H / 2, 420, 260, glowFill("surface")),
      leaf(60, 40, 260, "accent1", 30), leaf(150, 10, 220, "accent6", 8), leaf(10, 150, 220, "accent1/60", 62), leaf(220, 50, 140, "accent2/70", -12), leaf(40, 250, 150, "accent6/60", 80),
      leaf(W - 80, H - 50, 280, "accent1", -32), leaf(W - 210, H - 16, 240, "accent6", -8), leaf(W - 24, H - 190, 240, "accent1/60", -72), leaf(W - 300, H - 60, 150, "accent2/70", 14), leaf(W - 60, H - 300, 150, "accent6/60", -84),
      oval(260, 110, 7, 7, solid("accent2")), oval(W - 330, H - 130, 6, 6, solid("accent2")), oval(W - 140, H - 250, 5, 5, solid("accent4")),
    ]}),
    section: (W, H, P) => ({hideMaster: true, elements: [
      box(0, 0, P, H, solid("surface")),
      leaf(80, H - 70, 300, "accent1", -38), leaf(220, H - 30, 260, "accent6", -10), leaf(30, H - 230, 240, "accent1/60", -74), leaf(320, H - 120, 160, "accent2/70", 18),
      leaf(P - 60, 60, 180, "accent6/60", 30), box(P - 1, 0, 2, H, solid("accent1/40")),
    ]}),
  },

  grid: {
    master: (W, H) => {
      const marks = [];
      const INSET = 20, ARM = 24;  // slide units: crop marks sit 20 in from each corner, arms 24 long
      for (const [x, sx] of [[INSET, 1], [W - INSET, -1]]) for (const [y, sy] of [[INSET, 1], [H - INSET, -1]]) {
        marks.push(box(sx > 0 ? x : x - ARM, sy > 0 ? y : y - 2, ARM, 2, solid("accent1/70")), box(sx > 0 ? x : x - 2, sy > 0 ? y : y - ARM, 2, ARM, solid("accent1/70")));
      }
      return [box(0, 0, W, H, {type: "pattern", pattern: "grid", color: "accent1/14", spacing: 40}), ...marks];
    },
    titled: (W) => [box(M, 152, W - 2 * M, 1.5, solid("accent1/60")), box(M, 146, 2, 14, solid("accent1"))],
    title: (W, H) => ({hideMaster: true, elements: [
      box(0, 0, W, H, {type: "pattern", pattern: "grid", color: "accent1/10", spacing: 20}),
      box(0, 0, W, H, {type: "pattern", pattern: "grid", color: "accent1/20", spacing: 100}),
      deco({geom: "ellipse", x: W / 2 - 300, y: H / 2 - 300, w: 600, h: 600, stroke: {color: "accent1/45", width: 1.5, dash: "dash"}}),
      box(W / 2, 0, 1, 160, solid("accent1/40")), box(W / 2, H - 200, 1, 200, solid("accent1/40")),
      box(M * 2, H - 64, W - M * 4, 1, solid("accent1/60")), box(M * 2, H - 72, 1, 16, solid("accent1/60")), box(W - M * 2, H - 72, 1, 16, solid("accent1/60")),
      outline("rect", W - 300, H - 150, 236, 70, "accent1/60", 1.5), box(W - 300, H - 115, 236, 1, solid("accent1/40")), box(W - 180, H - 150, 1, 35, solid("accent1/40")),
    ]}),
    section: (W, H, P) => ({hideMaster: true, elements: [
      box(0, 0, P, H, solid("surface")), box(0, 0, P, H, {type: "pattern", pattern: "grid", color: "accent1/18", spacing: 20}),
      box(P, 0, W - P, H, {type: "pattern", pattern: "grid", color: "accent1/10", spacing: 40}),
      deco({geom: "ellipse", x: P / 2 - 120, y: H / 2 - 120, w: 240, h: 240, stroke: {color: "accent1/70", width: 1.5, dash: "dash"}}),
      box(P / 2 - 140, H / 2, 280, 1, solid("accent1/50")), box(P / 2, H / 2 - 140, 1, 280, solid("accent1/50")), box(P - 1, 0, 2, H, solid("accent1")),
    ]}),
  },

  sunset: {
    master: (W, H) => [glow(W - 60, -40, 280, 220, "accent1/25"), box(0, H - 8, W, 8, linear(90, ["accent2", "accent1", "accent3"]))],
    titled: () => [box(M + 12, 150, 72, 4, linear(90, ["accent2", "accent3"]))],
    title: (W, H) => {
      const r = 250, cy = H + 40;  // the sun sets: its centre just below the slide's bottom edge
      const bars = [[H - 150, 6], [H - 112, 9], [H - 72, 13], [H - 30, 18]].map(([y, h]) => box(W / 2 - r - 10, y, 2 * r + 20, h, solid("background")));
      return {hideMaster: true, background: linear(180, ["background", "surface"]), elements: [
        glow(W / 2, H, 520, 330, "accent1/40"), oval(W / 2, cy, r, r, linear(180, ["accent3", "accent1", "accent2"])), ...bars,
        box(0, H - 8, W, 8, linear(90, ["accent2", "accent1", "accent3"])),
      ]};
    },
    section: (W, H, P) => ({hideMaster: true, elements: [
      box(0, 0, P, H, linear(180, ["accent3", "accent1", "accent2"])), oval(P / 2, H * 0.42, 100, 100, solid("background/22")),
      ...[[H - 190, 6], [H - 150, 9], [H - 104, 13], [H - 52, 18]].map(([y, h]) => box(0, y, P, h, solid("background/85"))),
    ]}),
  },

  confetti: {
    master: (W, H) => [...confetti(9, 3, {x: W - 200, y: 12, w: 180, h: 110}), ...confetti(8, 9, {x: 12, y: H - 62, w: 170, h: 48})],  // the lower cluster stays under the body placeholder (it ends 70 units above the bottom)
    titled: () => [box(M + 12, 147, 56, 8, solid("accent1"), {geom: "roundRect", adj: 1})],
    title: (W, H) => ({hideMaster: true, elements: [
      oval(70, 40, 210, 210, solid("accent3")), oval(W - 70, H - 30, 190, 190, solid("accent2")), oval(W - 150, 100, 45, 45, solid("accent1")),
      outline("ellipse", 120, H - 190, 120, 120, "accent5", 10),
      ...confetti(40, 17, {x: 20, y: 20, w: W - 40, h: H - 40}, {x: M * 2, y: 170, w: W - M * 4, h: 330}),
    ]}),
    section: (W, H, P) => ({hideMaster: true, elements: [
      box(0, 0, P, H, solid("accent1")), oval(P - 20, H - 60, 160, 160, solid("accent3")),
      ...scatter(14, 29, {x: 20, y: 20, w: P - 60, h: H - 220}).map((p, i) => (i % 2 ? oval(p.x, p.y, 7, 7, solid("background/80")) : box(p.x, p.y, 11, 11, solid("background/60"), {rot: 30}))),
      ...confetti(8, 31, {x: W - 200, y: 12, w: 180, h: 110}),
    ]}),
  },

  swiss: {
    titleAlign: "left",
    master: (W) => [box(0, 0, W, 10, solid("text")), box(W - M - 20, 22, 20, 20, solid("accent1"))],
    titled: (W) => [box(M, 156, W - 2 * M, 2, solid("text"))],
    title: (W, H) => {
      const s = Math.min(1, W / BASE_W), block = Math.round(330 * s);  // the accent block narrows with the slide, clear of the left-aligned title
      return {hideMaster: true, elements: [
        box(0, 0, W, 16, solid("text")), box(W - block, 16, block, Math.round(H * 0.6), solid("accent1")),
        oval(W - block / 2, Math.round(H * 0.6) + 16, 70 * s, 70 * s, solid("text")), box(M * 2, H - 120, W - M * 4, 4, solid("text")),
      ]};
    },
    section: (W, H, P) => ({hideMaster: true, elements: [
      box(0, 0, P, H, solid("accent1")), box(0, 0, W, 10, solid("text")), box(M, H - M - 110, 110, 110, solid("text")),
      oval(P - M - 40, M + 50, 40, 40, solid("background")),
    ]}),
  },

  arches: {
    master: (W, H) => [arch(W - 220, H - 150, 120, H, solid("accent1/25")), arch(W - 150, H - 108, 96, H, {type: "none"}, {stroke: {color: "accent1/70", width: 2, dash: "solid"}})],
    titled: () => [box(M + 12, 151, 48, 2, solid("accent1")), oval(M + 66, 152, 4, 4, solid("accent1"))],
    title: (W, H) => ({hideMaster: true, elements: [
      arch(-40, H - 250, 280, H, solid("accent1")), arch(190, H - 190, 200, H, {type: "none"}, {stroke: {color: "accent2", width: 3, dash: "solid"}}),
      arch(W - 300, H - 330, 250, H, solid("accent3/70")), arch(W - 130, H - 200, 180, H, solid("accent2/55")),
      oval(W - 250, 140, 36, 36, solid("accent1")),
    ]}),
    section: (W, H, P) => ({hideMaster: true, elements: [
      box(0, 0, P, H, solid("accent1")), arch(P / 2 - 110, Math.round(H * 0.3), 220, H, solid("background/20")),
      arch(P / 2 - 70, Math.round(H * 0.48), 140, H, {type: "none"}, {stroke: {color: "background/70", width: 2, dash: "solid"}}),
      oval(P / 2 + 120, Math.round(H * 0.22), 26, 26, solid("background/80")),
    ]}),
  },
};

/** Every decor style the masters can draw. */
export const DECOR_STYLES = Object.keys(DESIGNS).filter(key => key !== "none");

/**
 * Near-pure function (new ids). The decorations a theme's master draws on every slide.
 *
 * @param {string} decor - theme decor style
 * @param {{w: number, h: number}} [size] - slide size
 * @returns {object[]} shape elements (each `themeDecor: true`)
 *
 * @example decorations("band").length > 0 // true
 * @example decorations("unknown") // []
 */
export function decorations(decor, size = DEFAULT_SIZE) {
  return (DESIGNS[decor] ?? DESIGNS.none).master(size.w, size.h);
}

/**
 * Near-pure function (new ids). A slide master for a theme: background, decorations and the standard layouts.
 *
 * @param {object} theme
 * @param {{w: number, h: number}} [size] - slide size
 * @returns {object}
 *
 * @example // buildMaster(themeById("paper")).layouts.length === 10
 */
export function buildMaster(theme, size = DEFAULT_SIZE) {
  return {id: newId("master"), name: `${theme.name} master`, background: {type: "solid", color: "background"},
    elements: decorations(theme.decor, size), layouts: standardLayouts(size, theme.decor)};
}
