/**
 * The Perigee illustration and type parts. Every part takes world coordinates, so one part draws on any artboard;
 * the layouts in ../poster.js decide where and how big.
 */
import {rect, ellipse, circle, star, path, text, group, linear, radial, solid, NONE, pt} from "../../doc/model.js";
import {fromD} from "../../doc/pathdata.js";
import {rotateAbout, apply} from "../../doc/geom.js";
import {C, F, BEBAS_CAP, PERIGEE_WIDTH_PER_SIZE} from "./palette.js";

// ---- Pure helpers ------------------------------------------------------------------------------------------------

/**
 * Pure function. A seeded random generator (mulberry32); calling the returned generator advances its own state only.
 *
 * Examples:
 *     >>> const r = seeded(7); [r(), r()].every(v => v >= 0 && v < 1)
 *     true
 *     >>> seeded(7)() === seeded(7)()
 *     true
 */
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. The horizontal gaps of a "louvre" (retro sunset stripes): `count` gaps in the lower part of a band,
 * each thicker than the one above.
 *
 * Args:
 *     top, bottom (number): the band's extent
 *     count (number): number of gaps
 *     start (number): where the first gap sits, as a fraction of the band height
 *     thin, thick (number): first and last gap height as a fraction of one slot
 *
 * Returns:
 *     [{y, h}]
 *
 * Examples:
 *     >>> louvreGaps(0, 100, 2, 0.5, 0.2, 0.6)
 *     [{y: 50, h: 5}, {y: 75, h: 15}]
 */
export function louvreGaps(top, bottom, count, start, thin, thick) {
  const y0 = top + (bottom - top) * start, slot = (bottom - y0) / count;
  return Array.from({length: count}, (_, i) => ({y: y0 + slot * i, h: slot * (thin + (thick - thin) * (count === 1 ? 0 : i / (count - 1)))}));
}

/**
 * Pure function. The solid runs between gaps (the complement of `gaps` inside [top, bottom]).
 *
 * Examples:
 *     >>> complementRuns(0, 100, [{y: 50, h: 5}, {y: 75, h: 15}])
 *     [{y: 0, h: 50}, {y: 55, h: 20}, {y: 90, h: 10}]
 */
export function complementRuns(top, bottom, gaps) {
  const runs = [];
  let y = top;
  for (const g of gaps) { if (g.y > y) runs.push({y, h: g.y - y}); y = g.y + g.h; }
  if (bottom > y) runs.push({y, h: bottom - y});
  return runs;
}

/**
 * Pure function. A linear paint running exactly along a straight segment (endpoints are box fractions, and a
 * segment's box is spanned by its two ends).
 *
 * Examples:
 *     >>> alongSegment(10, 0, 0, 5, ["#000", "#fff"]).x1
 *     1
 */
export function alongSegment(x1, y1, x2, y2, colors) {
  const {stops} = linear(colors);
  return {type: "linear", stops, x1: x1 <= x2 ? 0 : 1, y1: y1 <= y2 ? 0 : 1, x2: x1 <= x2 ? 1 : 0, y2: y1 <= y2 ? 1 : 0};
}

/**
 * Pure function. A ridge profile ([[fx, fy]] fractions of a box, fy 0 = box top) mapped to world points.
 *
 * Examples:
 *     >>> ridgePoints({x: 0, y: 100, w: 200, h: 50}, [[0, 0], [1, 1]])
 *     [[0, 100], [200, 150]]
 */
export function ridgePoints(box, profile) {
  return profile.map(([fx, fy]) => [box.x + fx * box.w, box.y + fy * box.h]);
}

/**
 * Pure function. True when (x, y) lies in a zone: a rectangle {x, y, w, h} or a disc {cx, cy, r}.
 *
 * Examples:
 *     >>> insideZone({cx: 0, cy: 0, r: 5}, 3, 3)
 *     true
 *     >>> insideZone({x: 0, y: 0, w: 10, h: 10}, 12, 5)
 *     false
 */
export function insideZone(z, x, y) {
  return "r" in z ? Math.hypot(x - z.cx, y - z.cy) <= z.r : x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
}

/** Pure function. Text width of "PERIGEE" set in the display face. Examples: >>> Math.round(perigeeWidth(300)) → 738 */
export const perigeeWidth = size => PERIGEE_WIDTH_PER_SIZE * size;

/**
 * Pure function. A golden glow (a centred drop shadow) for a sparkle of radius r. The blur stays at r because the
 * export's filter region is the shape's box grown by half on each side: a wider blur would be cut off square.
 *
 * Examples:
 *     >>> haloShadow(6)
 *     {x: 0, y: 0, blur: 6, color: "#ffd56b", alpha: 0.9}
 */
export const haloShadow = r => ({x: 0, y: 0, blur: r, color: C.gold, alpha: 0.9});

// ---- Background ---------------------------------------------------------------------------------------------------

/**
 * Near-pure function (new ids). The sunset sky over a box: zenith night down to a coral horizon (five stops).
 *
 * Examples:
 *     >>> sky({x: 0, y: 0, w: 900, h: 820}).name
 *     "Sky"
 */
export function sky(box) {
  const fill = linear([[0, C.night], [0.42, C.indigo], [0.68, C.violet], [0.86, C.rose], [1, C.coral]], 90);
  return rect(box.x, box.y, box.w, box.h, {name: "Sky", fill, stroke: NONE});
}

/**
 * Near-pure function (new ids). A screen-blended glow ellipse with alpha stops (horizon haze, sun corona).
 *
 * Examples:
 *     >>> glow(0, 0, 100, 40, "#ff6f59", 0.6).blend
 *     "screen"
 */
export function glow(cx, cy, rx, ry, color, alpha, name = "Glow") {
  const fill = radial([[0, color, alpha], [0.45, color, alpha * 0.35], [1, color, 0]]);
  return ellipse(cx, cy, rx, ry, {name, fill, stroke: NONE, blend: "screen"});
}

/**
 * Near-pure function (new ids). A retro perspective floor over a box: rays from the middle of its top edge and rows
 * that crowd towards that horizon, as one compound path whose stroke fades in with depth, clipped to the box.
 *
 * Args:
 *     box ({x, y, w, h}): the floor; its top edge is the horizon
 *     rays, rows (number): line counts
 *     fadeOut (boolean): fade the lines out again towards the bottom (keeps copy set over the floor legible)
 *
 * Examples:
 *     >>> perspectiveGrid({x: 0, y: 800, w: 900, h: 460}, 17, 9).children[1].subpaths.length
 *     26
 */
export function perspectiveGrid(box, rays, rows, fadeOut = false) {
  const SPREAD = 1.6, vx = box.x + box.w / 2, bottom = box.y + box.h;  // SPREAD: rays fan out past the box sides
  /** Pure function. An open two-point subpath. @example line(0, 0, 5, 5) // {closed: false, pts: [pt(0, 0), pt(5, 5)]} */
  const line = (x1, y1, x2, y2) => ({closed: false, pts: [pt(x1, y1), pt(x2, y2)]});
  const rayLines = Array.from({length: rays}, (_, i) => line(vx, box.y, vx + (i / (rays - 1) - 0.5) * box.w * SPREAD * 2, bottom));
  const rowLines = Array.from({length: rows}, (_, k) => { const y = box.y + box.h * ((k + 1) / rows) ** 2; return line(box.x, y, box.x + box.w, y); });
  const lines = path([...rayLines, ...rowLines], {name: "Grid lines", fill: NONE, stroke: linear(fadeOut ? [[0, C.rose, 0], [0.45, C.rose, 0.45], [1, C.rose, 0]] : [[0, C.rose, 0], [0.5, C.rose, 0.3], [1, C.rose, 0.6]], 90),
    strokeWidth: 1.2, blend: "screen"});
  return group([rect(box.x, box.y, box.w, box.h, {name: "Floor mask"}), lines], {name: "Perspective grid", clip: true});
}

/**
 * Near-pure function (new ids). A scatter of stars over a box: dots of random size and brightness, and every
 * `TWINKLE_EVERY`-th one a glowing four-point sparkle. The same seed gives the same sky.
 *
 * Args:
 *     box ({x, y, w, h}): where stars may fall
 *     count (number)
 *     seed (number)
 *     avoid ([{x, y, w, h} | {cx, cy, r}]): keep-out zones (type, the sun); stars that land there are dropped
 *
 * Examples:
 *     >>> starfield({x: 0, y: 0, w: 100, h: 100}, 10, 1).children.length
 *     10
 *     >>> starfield({x: 0, y: 0, w: 100, h: 100}, 10, 1, [{x: 0, y: 0, w: 100, h: 100}]).children.length
 *     0
 */
export function starfield(box, count, seed, avoid = []) {
  const TWINKLE_EVERY = 9, DOT_MIN = 0.6, DOT_RANGE = 1.5, SPARKLE_R = 6, SPARKLE_INNER = 0.28;
  const r = seeded(seed);
  const kids = Array.from({length: count}, (_, i) => {
    const x = box.x + r() * box.w, y = box.y + Math.pow(r(), 1.4) * box.h;  // denser towards the zenith
    if (i % TWINKLE_EVERY === TWINKLE_EVERY - 1) {
      const size = SPARKLE_R * (0.7 + r() * 0.6);
      return star(x, y, size, 4, SPARKLE_INNER, {name: "Sparkle", fill: solid(C.cream), stroke: NONE, shadow: haloShadow(size)});
    }
    return circle(x, y, DOT_MIN + r() * DOT_RANGE, {name: "Star", fill: solid(C.cream, 0.35 + r() * 0.65), stroke: NONE});
  });
  return group(kids.filter(k => !avoid.some(z => insideZone(z, k.cx, k.cy))), {name: "Starfield"});
}

// ---- Illustration -------------------------------------------------------------------------------------------------

/**
 * Near-pure function (new ids). An elliptical orbit split at its long axis into the half behind the planet and the
 * half in front, tilted by `tilt` degrees.
 *
 * Returns:
 *     {back: Node, front: Node}
 *
 * Examples:
 *     >>> orbit(0, 0, 100, 20, -12, {stroke: solid("#fff")}).front.type
 *     "path"
 */
export function orbit(cx, cy, rx, ry, tilt, style) {
  const m = rotateAbout(tilt, cx, cy), common = {fill: NONE, ...style, m};
  const back = path(fromD(`M${cx - rx} ${cy} A${rx} ${ry} 0 0 1 ${cx + rx} ${cy}`), {name: "Orbit (behind)", ...common});
  const front = path(fromD(`M${cx + rx} ${cy} A${rx} ${ry} 0 0 1 ${cx - rx} ${cy}`), {name: "Orbit (in front)", ...common});
  return {back, front};
}

/**
 * Pure function. The world point at angle `deg` on a tilted ellipse (0° = right end, 90° = bottom).
 *
 * Examples:
 *     >>> orbitPoint(0, 0, 10, 5, 0, 90)
 *     {x: 0, y: 5}
 */
export function orbitPoint(cx, cy, rx, ry, tilt, deg) {
  const a = deg * Math.PI / 180, p = apply(rotateAbout(tilt, cx, cy), cx + rx * Math.cos(a), cy + ry * Math.sin(a));
  return {x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100};
}

/**
 * Near-pure function (new ids). The Perigee sun: corona glow, two orbits (one dashed), a striped disc and a moon.
 * The disc is a clip inside a clip: the circle clips a group clipped by the louvre's solid runs, so the stripes are
 * true gaps that show the sky behind.
 *
 * Args:
 *     cx, cy, r (number): the disc
 *     tilt (number): orbit tilt in degrees
 *
 * Examples:
 *     >>> sun(450, 470, 230, -12).name
 *     "Sun"
 */
export function sun(cx, cy, r, tilt) {
  const CORONA = 1.9, RING = [1.5, 0.32], DASHED_RING = [1.74, 0.4], MOON_R = 0.085, MOON_AT = 62;
  const top = cy - r, bottom = cy + r;
  const runs = complementRuns(top, bottom, louvreGaps(top, bottom, 6, 0.54, 0.12, 0.55));
  const louvre = group(runs.map(s => rect(cx - r, s.y, 2 * r, s.h, {name: "Run", fill: solid(C.cream), stroke: NONE})), {name: "Louvre mask"});
  const discFill = linear([[0, C.gold], [0.32, C.amber], [0.6, C.coral], [0.82, C.rose], [1, C.plum]], 90);
  const surface = [
    rect(cx - r, top, 2 * r, 2 * r, {name: "Disc gradient", fill: discFill, stroke: NONE}),
    circle(cx - r * 0.38, cy - r * 0.42, r * 0.75, {name: "Highlight", fill: radial([[0, "#ffffff", 0.75], [1, "#ffffff", 0]]), stroke: NONE, blend: "overlay"}),
    circle(cx + r * 0.42, cy - r * 0.18, r * 0.13, {name: "Crater", fill: solid(C.plum, 0.28), stroke: NONE, blend: "multiply"}),
    circle(cx + r * 0.2, cy - r * 0.55, r * 0.07, {name: "Crater", fill: solid(C.plum, 0.24), stroke: NONE, blend: "multiply"}),
    circle(cx - r * 0.55, cy + r * 0.12, r * 0.09, {name: "Crater", fill: solid(C.plum, 0.22), stroke: NONE, blend: "multiply"}),
  ];
  const disc = group([circle(cx, cy, r, {name: "Disc mask"}), group([louvre, ...surface], {name: "Striped disc", clip: true})], {name: "Disc", clip: true});
  const ring = orbit(cx, cy, r * RING[0], r * RING[1], tilt, {stroke: solid(C.cream, 0.75), strokeWidth: 2.5});
  const dashed = orbit(cx, cy, r * DASHED_RING[0], r * DASHED_RING[1], tilt, {stroke: solid(C.gold, 0.85), strokeWidth: 2, dash: [0.1, 9], cap: "round"});
  const m = orbitPoint(cx, cy, r * RING[0], r * RING[1], tilt, MOON_AT);
  const moon = circle(m.x, m.y, r * MOON_R, {name: "Moon", fill: radial([[0, "#d9fffa"], [0.55, C.teal], [1, "#167f86"]], 0.35, 0.3, 0.75), stroke: NONE,
    shadow: {x: 0, y: 4, blur: 14, color: C.ink, alpha: 0.6}});
  return group([glow(cx, cy, r * CORONA, r * CORONA, C.coral, 0.55, "Corona"), dashed.back, ring.back, disc, ring.front, dashed.front, moon], {name: "Sun"});
}

/**
 * Near-pure function (new ids). A mountain ridge: a polygon from a profile down to the box bottom, with a gradient,
 * plus an optional screen-blended rim light along its crest.
 *
 * Args:
 *     box ({x, y, w, h}): the ridge's extent; the bottom edge is the horizon line
 *     profile ([[fx, fy]]): crest points as box fractions
 *     colors ([top, bottom]): fill gradient
 *     rim (string | null): crest light colour
 *     floor (number): where the body ends below (default the box bottom; lower it to make the ridge the ground)
 *
 * Examples:
 *     >>> ridge({x: 0, y: 0, w: 100, h: 50}, [[0, 0.5], [1, 0.2]], ["#000", "#111"], null, "Back").name
 *     "Back"
 */
export function ridge(box, profile, colors, rim, name, floor = box.y + box.h) {
  const crest = ridgePoints(box, profile), bottom = floor;
  const body = path([{closed: true, pts: [pt(box.x, bottom), ...crest.map(([x, y]) => pt(x, y)), pt(box.x + box.w, bottom)]}],
    {name: "Body", fill: linear(colors, 90), stroke: NONE});
  if (!rim) return group([body], {name});
  const light = path([{closed: false, pts: crest.map(([x, y]) => pt(x, y))}],
    {name: "Rim light", fill: NONE, stroke: solid(rim, 0.7), strokeWidth: 1.5, join: "round", blend: "screen"});
  return group([body, light], {name});
}

/**
 * Near-pure function (new ids). A domed observatory standing at (x, y) (the middle of its base), `s` px per unit,
 * with a lit slit and a screen-blended telescope beam towards (tx, ty).
 *
 * Examples:
 *     >>> observatory(600, 700, 1, 800, 200).name
 *     "Observatory"
 */
export function observatory(x, y, s, tx, ty) {
  const DOME_R = 18, W = 2 * DOME_R, BASE_H = 18, SLIT_W = 5, HALO_R = 30, BEAM_END = 26;  // BEAM_END: half the beam width where it fades out
  const domeY = y - BASE_H * s;
  const beam = path([{closed: true, pts: [pt(x - SLIT_W * s / 2, domeY - DOME_R * s * 0.6), pt(tx - BEAM_END * s, ty), pt(tx + BEAM_END * s, ty), pt(x + SLIT_W * s / 2, domeY - DOME_R * s * 0.6)]}],
    {name: "Beam", fill: alongSegment(x, domeY, tx, ty, [[0, C.gold, 0.55], [1, C.gold, 0]]), stroke: NONE, blend: "screen"});
  const base = rect(x - W * s / 2, domeY, W * s, BASE_H * s + 2, {name: "Base", fill: solid(C.ink), stroke: NONE});
  const dome = path(fromD(`M${x - DOME_R * s} ${domeY} A${DOME_R * s} ${DOME_R * s} 0 0 1 ${x + DOME_R * s} ${domeY} Z`),
    {name: "Dome", fill: linear(["#3a2a66", C.ink], 0), stroke: NONE});
  const slit = rect(x - SLIT_W * s / 2, domeY - DOME_R * s * 0.95, SLIT_W * s, DOME_R * s * 0.85, {name: "Slit", fill: solid(C.gold), stroke: NONE});
  const door = rect(x - 3 * s, y - 9 * s, 6 * s, 9 * s, {name: "Door", r: 3 * s, fill: solid(C.amber), stroke: NONE});
  const halo = glow(x, domeY, HALO_R * s, HALO_R * s, C.amber, 0.7, "Lamp glow");  // behind the building, which stays a silhouette
  return group([beam, halo, base, dome, slit, door], {name: "Observatory"});
}

/**
 * Near-pure function (new ids). A shooting star from tail (x1, y1) to head (x2, y2): a stroke that fades in along
 * its length (alpha stops), slightly blurred, with a glowing head.
 *
 * Examples:
 *     >>> shootingStar(0, 0, 100, 40).children.length
 *     3
 */
export function shootingStar(x1, y1, x2, y2, width = 2) {
  const trail = path([{closed: false, pts: [pt(x1, y1), pt(x2, y2)]}], {name: "Trail", fill: NONE,
    stroke: alongSegment(x1, y1, x2, y2, [[0, C.cream, 0], [0.7, C.cream, 0.6], [1, C.cream, 1]]), strokeWidth: width, cap: "round", blur: 0.6});
  const HALO = 6;  // halo radius in stroke widths
  const head = circle(x2, y2, width * 1.3, {name: "Head", fill: solid("#ffffff"), stroke: NONE});
  return group([trail, glow(x2, y2, width * HALO, width * HALO, C.gold, 0.9, "Head glow"), head], {name: "Shooting star"});
}

// ---- Typography ---------------------------------------------------------------------------------------------------

/**
 * Near-pure function (new ids). The PERIGEE wordmark: the letters clip a chrome gradient, which a louvre clips in
 * turn (the same stripes as the sun), with a coral glow. Clip inside clip: text ∩ louvre runs.
 *
 * Args:
 *     x, baseline (number): left end of the baseline
 *     size (number): font size (cap height is BEBAS_CAP × size)
 *     align (string): start|middle (x is the centre for middle)
 *
 * Examples:
 *     >>> wordmark(60, 1046, 317).name
 *     "Wordmark"
 */
export function wordmark(x, baseline, size, align = "start") {
  const w = perigeeWidth(size), left = align === "middle" ? x - w / 2 : x;
  const top = baseline - size * BEBAS_CAP, PAD = size * 0.05;  // the gradient box overhangs the glyphs a little
  const letters = text(x, baseline, "PERIGEE", {name: "PERIGEE (mask)", font: F.display, size, align});
  const chrome = linear([[0, C.cream], [0.38, C.gold], [0.58, C.amber], [0.58, C.coral], [0.8, C.rose], [1, C.plum]], 90);
  const runs = complementRuns(top - PAD, baseline + PAD, louvreGaps(top, baseline, 4, 0.62, 0.12, 0.4));
  const mask = group(runs.map(s => rect(left - PAD, s.y, w + 2 * PAD, s.h, {name: "Run", fill: solid(C.cream), stroke: NONE})), {name: "Louvre mask"});
  const fill = rect(left - PAD, top - PAD, w + 2 * PAD, baseline - top + 2 * PAD, {name: "Chrome", fill: chrome, stroke: NONE});
  return group([letters, group([mask, fill], {name: "Striped chrome", clip: true})], {name: "Wordmark", clip: true,
    shadow: {x: 0, y: size * 0.025, blur: size * 0.1, color: C.rose, alpha: 0.42}});
}

/**
 * Near-pure function (new ids). Text set along an arc of a circle (centre cx, cy, radius r) from angle a1 to a2
 * (degrees, clockwise from +x, so 200 → 340 runs over the top), centred on the arc.
 *
 * Examples:
 *     >>> arcText(0, 0, 100, 200, 340, "HELLO", {}).onPath.offset
 *     50
 */
export function arcText(cx, cy, r, a1, a2, content, style) {
  /** Pure function. The point at angle a (degrees, clockwise from +x) on the circle: a -> [x, y]. @example // cx=0, cy=0, r=100: at(0) // [100, 0] */
  const at = a => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)];
  const [x1, y1] = at(a1), [x2, y2] = at(a2), large = Math.abs(a2 - a1) > 180 ? 1 : 0;
  return text(0, 0, content, {name: "Orbit text", align: "middle", ...style, onPath: {subpaths: fromD(`M${x1} ${y1} A${r} ${r} 0 ${large} 1 ${x2} ${y2}`), offset: 50}});
}

/**
 * Near-pure function (new ids). A row of small mono meta text — left and right — over a hairline that ends in a
 * square marker.
 *
 * Args:
 *     x1, x2 (number): row extent
 *     baseline (number): text baseline; the rule sits RULE_GAP below
 *     left, right (string)
 *
 * Examples:
 *     >>> metaRow(60, 840, 80, "A", "B").children.length
 *     3
 */
export function metaRow(x1, x2, baseline, left, right) {
  const RULE_GAP = 16, SIZE = 12, SPACING = 180;
  const style = {font: F.mono, size: SIZE, spacing: SPACING, fill: solid(C.cream, 0.9)};
  const rule = path([{closed: false, pts: [pt(x1, baseline + RULE_GAP), pt(x2, baseline + RULE_GAP)]}],
    {name: "Rule", fill: NONE, stroke: solid(C.cream, 0.45), strokeWidth: 1, markerEnd: "square"});
  return group([text(x1, baseline, left, {name: "Meta left", ...style}), text(x2, baseline, right, {name: "Meta right", ...style, align: "end"}), rule], {name: "Meta row"});
}

/**
 * Near-pure function (new ids). A starburst sticker with a big number and a label, tilted, with a drop shadow and a
 * dashed inner ring.
 *
 * Examples:
 *     >>> sticker(100, 100, 70, "3", "NIGHTS").name
 *     "Sticker"
 */
export function sticker(cx, cy, R, big, label) {
  const POINTS = 20, INNER = 0.88, TILT = -12;
  const burst = star(cx, cy, R, POINTS, INNER, {name: "Burst", fill: radial([C.gold, C.amber], 0.4, 0.35, 0.7), stroke: NONE,
    shadow: {x: 0, y: R * 0.08, blur: R * 0.25, color: C.ink, alpha: 0.5}});
  const ring = circle(cx, cy, R * 0.72, {name: "Dashed ring", fill: NONE, stroke: solid(C.ink, 0.7), strokeWidth: 1.5, dash: [0.1, 5], cap: "round"});
  const num = text(cx, cy + R * 0.3, big, {name: "Number", font: F.display, size: R * 0.86, align: "middle", fill: solid(C.ink)});
  const word = text(cx, cy + R * 0.52, label, {name: "Label", font: F.grotesk, weight: 700, size: R * 0.15, spacing: 220, align: "middle", fill: solid(C.ink)});
  return group([burst, ring, num, word], {name: "Sticker", m: rotateAbout(TILT, cx, cy)});
}

/**
 * Near-pure function (new ids). The invented constellation "The Heron": sparkles joined by a dashed line with round
 * end markers, and a caption whose leader ends in an arrow.
 *
 * Args:
 *     x, y (number): top-left of the figure
 *     s (number): figure size in px
 *     captionSide (string): "left" (level with the first star) or "below" (under the last star)
 *
 * Examples:
 *     >>> constellation(600, 140, 200, "left").name
 *     "Constellation — The Heron"
 */
export function constellation(x, y, s, captionSide) {
  const HERON = [[0, 0.15], [0.24, 0.3], [0.46, 0.22], [0.64, 0.5], [0.9, 0.58], [1, 0.9]];
  const SPARKLE_R = 7, CAPTION_GAP = 18;
  const p = HERON.map(([fx, fy]) => [x + fx * s, y + fy * s]);
  const line = path([{closed: false, pts: p.map(([px, py]) => pt(px, py))}], {name: "Figure line", fill: NONE, stroke: solid(C.cream, 0.6),
    strokeWidth: 1.5, dash: [0.1, 6], cap: "round", join: "round", markerStart: "circle", markerEnd: "circle"});
  const stars = p.map(([px, py], i) => star(px, py, SPARKLE_R * (i % 2 ? 0.75 : 1.1), 4, 0.3, {name: "Heron star", fill: solid(C.cream), stroke: NONE,
    shadow: haloShadow(SPARKLE_R * (i % 2 ? 0.75 : 1.1))}));
  // "left": the caption sits level with the first star, a short leader arrow pointing right at it.
  // "below": the caption hangs under the last star, end-aligned to it, a leader arrow pointing up at it.
  const LEADER = 28, CAPTION_SIZE = 11, LINE_GAP = 1.6;
  const [fx, fy] = p[0], [lx, ly] = p[p.length - 1], below = captionSide === "below";
  const lead = below ? [[lx, ly + CAPTION_GAP + LEADER], [lx, ly + CAPTION_GAP]] : [[fx - CAPTION_GAP - LEADER, fy], [fx - CAPTION_GAP, fy]];
  const [cx, cy] = below ? [lx - 10, ly + CAPTION_GAP + LEADER] : [lead[0][0] - 8, fy + CAPTION_SIZE * 0.35];
  const caption = text(cx, cy, "THE HERON\nfig. 3 · rises 22:40", {name: "Caption", font: F.mono, size: CAPTION_SIZE, spacing: 120, leading: LINE_GAP,
    fill: solid(C.cream, 0.85), align: "end"});
  const leader = path([{closed: false, pts: lead.map(([a, b]) => pt(a, b))}],
    {name: "Leader", fill: NONE, stroke: solid(C.cream, 0.7), strokeWidth: 1, markerEnd: "arrow"});
  return group([line, ...stars, leader, caption], {name: "Constellation — The Heron"});
}

/**
 * Near-pure function (new ids). A dimension line between two points with bar ends and a mono label beside it
 * (e.g. the observatory's altitude).
 *
 * Examples:
 *     >>> dimension(10, 0, 10, 100, "1,840 m").name
 *     "Dimension"
 */
export function dimension(x1, y1, x2, y2, label) {
  const LABEL_GAP = 8;
  const line = path([{closed: false, pts: [pt(x1, y1), pt(x2, y2)]}], {name: "Dimension line", fill: NONE, stroke: solid(C.cream, 0.6),
    strokeWidth: 1, dash: [3, 3], markerStart: "bar", markerEnd: "bar"});
  const tag = text(x1 + LABEL_GAP, (y1 + y2) / 2 + 4, label, {name: "Dimension label", font: F.mono, size: 10, spacing: 100, fill: solid(C.cream, 0.75)});
  return group([line, tag], {name: "Dimension"});
}

/**
 * Near-pure function (new ids). A short arc beside an orbit with an open arrowhead, showing which way it turns.
 *
 * Examples:
 *     >>> orbitArrow(0, 0, 100, 20, -12, 150, 185).markerEnd
 *     "open"
 */
export function orbitArrow(cx, cy, rx, ry, tilt, a1, a2) {
  const p1 = orbitPoint(cx, cy, rx, ry, 0, a1), p2 = orbitPoint(cx, cy, rx, ry, 0, a2);
  return path(fromD(`M${p1.x} ${p1.y} A${rx} ${ry} 0 0 1 ${p2.x} ${p2.y}`), {name: "Orbit direction", fill: NONE, stroke: solid(C.gold),
    strokeWidth: 2, cap: "round", markerEnd: "open", m: rotateAbout(tilt, cx, cy)});
}

/**
 * Near-pure function (new ids). A column of the info grid: a mono label over a few lines of body copy.
 *
 * Examples:
 *     >>> infoColumn(60, 1150, "WHERE", "Kestrel Ridge").children.length
 *     2
 */
export function infoColumn(x, baseline, label, body) {
  const LABEL_SIZE = 10, BODY_SIZE = 13, BODY_DROP = 22;
  return group([
    text(x, baseline, label, {name: "Label", font: F.mono, weight: 700, size: LABEL_SIZE, spacing: 220, fill: solid(C.gold)}),
    text(x, baseline + BODY_DROP, body, {name: "Body", font: F.sans, size: BODY_SIZE, leading: 1.45, fill: solid(C.cream, 0.88)}),
  ], {name: "Info — " + label.toLowerCase()});
}
