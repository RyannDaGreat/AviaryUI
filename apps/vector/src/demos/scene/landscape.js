/**
 * The landscape pieces of the "Illustrated scene" demo, each drawn in its frame's local coordinates (origin top-left)
 * so the same builders make the wide scene and the phone wallpaper: sky, afterglow, stars, aurora, moon, mountain
 * ranges with haze, water, icebergs, reflections, the ice shelf, snow banks, snowfall and a vignette.
 */
import {rect, ellipse, star, path, solid, linear, radial, NONE} from "../../doc/model.js";
import {fromD} from "../../doc/pathdata.js";
import {transformSubpaths} from "../../doc/geom.js";
import {P, G, poly, smooth, dot, round} from "./kit.js";
import {SKY, AURORA, MOON, STAR, RANGE, ICE, WATER, SNOW} from "./palette.js";

const STAR_SPARKLE_INNER = 0.18;     // inner radius of the four-point sparkle stars (thin cross)
const RAY_GAP = 13;                  // spacing of the aurora's curtain rays
const END_FADE = 0.16;               // fraction of an aurora ribbon's length that fades in at each end
const SHIMMER_LINE_HEIGHT = 2.4;     // thickness of a glint line on the water

/**
 * Near-pure function (new ids). The twilight sky gradient down to just past the horizon.
 *
 * Examples:
 *     >>> sky(1920, 610).name
 *     "Gradient"
 */
export function sky(w, horizon) {
  return rect(0, 0, w, horizon + 40, {name: "Gradient", stroke: NONE, fill: linear([
    [0, SKY.top], [0.28, SKY.high], [0.52, SKY.mid], [0.7, SKY.low], [0.83, SKY.rose], [0.93, SKY.peach], [1, SKY.gold]], 90)});
}

/**
 * Near-pure function (new ids). The afterglow of a sun just below the horizon: a wide warm radial bloom and soft
 * light rays, the rays clipped to the sky so none spill onto the water.
 *
 * Examples:
 *     >>> afterglow(1920, 610, 700).children.length
 *     2
 */
export function afterglow(w, horizon, sunX, rayCount = 9) {
  const bloom = ellipse(sunX, horizon, w * 0.5, horizon * 0.62, {name: "Bloom", stroke: NONE, blend: "screen", fill: radial([
    [0, SKY.gold, 0.95], [0.18, SKY.peach, 0.7], [0.45, SKY.rose, 0.32], [1, SKY.rose, 0]])});
  const reach = Math.min(horizon * 0.8, w * 0.3);
  const rays = Array.from({length: rayCount}, (_, i) => {
    const a = -Math.PI / 2 + (i - (rayCount - 1) / 2) * 0.2, spread = 0.035 + (i % 3) * 0.012;
    /** Pure function. The far end [x, y] of a ray turned by s radians from its axis a. @example // sunX=100, horizon=50, reach=10, a=-PI/2: tip(0) // [100, 40] */
    const tip = s => [sunX + Math.cos(a + s) * reach, horizon + Math.sin(a + s) * reach];
    return P(poly([[sunX, horizon], tip(-spread), tip(spread)]), {name: "Ray", fill: linear([[0, SKY.gold, 0], [0.6, SKY.gold, 0.1], [1, SKY.gold, 0.22]], 270)});
  });
  // The blend sits on the clipping group: a clip isolates its children, so a blend inside it would see no backdrop.
  const rayGroup = G("Light rays", [rect(0, 0, w, horizon, {name: "Sky mask", stroke: NONE}), G("Rays", rays, {blur: 8})], {clip: true, blend: "screen"});
  return G("Afterglow", [bloom, rayGroup]);
}

/**
 * Near-pure function (new ids; draws from rng). A star field: one compound path of faint dots and a few bright
 * four-point sparkles with glows. Stars thin out toward the horizon.
 *
 * Args:
 *     rng (function): mulberry32 generator
 *     w, maxY (number): field width and lowest star
 *
 * Examples:
 *     >>> stars(mulberry32(1), 1920, 400).name
 *     "Stars"
 */
export function stars(rng, w, maxY, faint = 170, bright = 26) {
  /** Near-pure function (advances rng). A y in [0, maxY], crowded towards the top. @example // maxY=400, rng() = 0.5: highUp() // 131.95 */
  const highUp = () => maxY * Math.pow(rng(), 1.6);
  let d = "";
  for (let i = 0; i < faint; i++) d += dot(rng() * w, highUp(), 0.5 + rng() * 1.1);
  const sparkles = Array.from({length: bright}, (_, i) => {
    const x = round(rng() * w), y = round(highUp()), r = 3 + rng() * 6;
    const big = i % 4 === 0;
    return G("Star", [
      ellipse(x, y, r * 1.4, r * 1.4, {name: "Glow", stroke: NONE, fill: radial([[0, STAR, 0.55], [1, STAR, 0]]), blend: "screen"}),
      big ? star(x, y, r * 1.8, 4, STAR_SPARKLE_INNER, {name: "Sparkle", stroke: NONE, fill: solid(STAR)}) : ellipse(x, y, r * 0.28, r * 0.28, {name: "Core", stroke: NONE, fill: solid(STAR)}),
    ]);
  });
  return G("Stars", [P(d, {name: "Faint stars", fill: solid(STAR, 0.75)}), G("Bright stars", sparkles)]);
}

/**
 * Near-pure function (new ids; draws from rng). One aurora ribbon along a smooth curve: a wide violet haze, a green
 * body, a bright mint lower edge (all blurred strokes, screen-blended) and curtain rays clipped to a band above it.
 *
 * Args:
 *     pts ([[x, y]]): the ribbon's lower edge, left to right
 *     height (number): how tall the curtain rays rise
 *
 * Examples:
 *     >>> auroraRibbon(mulberry32(2), [[0, 300], [500, 200], [900, 260]], 160).name
 *     "Ribbon"
 */
export function auroraRibbon(rng, pts, height, name = "Ribbon") {
  const d = smooth(pts);
  /** Pure function. A horizontal paint that is `color` at `alpha` along the ribbon and fades to nothing at both ends. @example fadeEnds("#fff", 0.5).type // "linear" */
  const fadeEnds = (color, alpha) => linear([[0, color, 0], [END_FADE, color, alpha], [1 - END_FADE, color, alpha], [1, color, 0]], 0);
  /** Near-pure function (new node id). One glowing stroke of the ribbon's curve, named n, moved down by dy. */
  const stroke = (n, color, alpha, width, blur, dy = 0) => P(d, {name: n, fill: NONE, stroke: fadeEnds(color, alpha), strokeWidth: width, cap: "round", blur, blend: "screen", m: [1, 0, 0, 1, 0, dy]});
  const xs = pts.map(p => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const y0 = Math.min(...pts.map(p => p[1])) - height * 2;
  const band = d + `L${x1} ${y0}L${x0} ${y0}Z`;
  const rays = [];
  for (let x = x0; x < x1; x += RAY_GAP * (0.6 + rng() * 0.8)) {
    const rw = 2 + rng() * 6, foot = lerpY(pts, x) + 8, t = (x - x0) / (x1 - x0), taper = Math.min(1, t / END_FADE, (1 - t) / END_FADE);
    const rise = height * (0.55 + rng() * 0.6) * (0.4 + 0.6 * taper), a = taper * (0.4 + rng() * 0.4);
    rays.push(rect(round(x), round(foot - rise), round(rw), round(rise), {name: "Ray", stroke: NONE, fill: linear([[0, AURORA.violet, 0], [0.5, AURORA.teal, a * 0.45], [0.88, AURORA.mint, a], [1, AURORA.mint, a * 0.25]], 90)}));
  }
  return G(name, [
    stroke("Violet haze", AURORA.violet, 0.22, height * 1.1, 30, -height * 0.55),
    stroke("Green body", AURORA.green, 0.35, height * 0.45, 16, -height * 0.18),
    G("Curtain", [P(band, {name: "Band"}), G("Rays", rays, {blur: 3})], {clip: true, blend: "screen"}),
    stroke("Bright edge", AURORA.mint, 0.75, 5, 3),
  ]);
}

/**
 * Pure function. The y of a polyline at x (linear between the nearest points, clamped at the ends).
 *
 * Examples:
 *     >>> lerpY([[0, 0], [10, 20]], 5)
 *     10
 */
export function lerpY(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    if (x <= bx) return ay + (by - ay) * (x - ax) / (bx - ax);
  }
  return pts[pts.length - 1][1];
}

/**
 * Near-pure function (new ids). A crescent moon with a soft halo; the crescent is two arcs of different widths.
 *
 * Examples:
 *     >>> moon(100, 100, 40).name
 *     "Moon"
 */
export function moon(cx, cy, r) {
  const crescent = `M${cx} ${cy - r}A${r} ${r} 0 1 0 ${cx} ${cy + r}A${r * 0.62} ${r} 0 1 1 ${cx} ${cy - r}Z`;
  return G("Moon", [
    ellipse(cx, cy, r * 5, r * 5, {name: "Halo", stroke: NONE, blend: "screen", fill: radial([[0, MOON.glow, 0.35], [0.3, MOON.glow, 0.12], [1, MOON.glow, 0]])}),
    ellipse(cx, cy, r * 1.15, r * 1.15, {name: "Earthshine", stroke: NONE, fill: solid("#c9c6e6", 0.06)}),
    P(crescent, {name: "Crescent", fill: linear([MOON.face, MOON.shade], 135), shadow: {x: 0, y: 0, blur: 24, color: MOON.glow, alpha: 0.9}}),
  ]);
}

/**
 * Pure function. A jagged ridge line: alternating peaks and valleys across the width, peak heights shaped by an
 * envelope so ranges can dip where the afterglow shows.
 *
 * Args:
 *     rng (function): generator;  w (number): width;  base (number): y of the range foot
 *     minH, maxH (number): peak heights above base;  envelope (function x → 0..1)
 *
 * Returns:
 *     [[x, y]]: starts and ends below base, peaks at odd indices
 *
 * Examples:
 *     >>> ridge(mulberry32(3), 400, 600, 50, 100, () => 1).length > 3
 *     true
 */
export function ridge(rng, w, base, minH, maxH, envelope, step = 110) {
  const pts = [[-40, base]];
  let x = -40;
  for (let i = 0; x < w - step * 0.3; i++) {
    x += step * (0.5 + rng() * 0.7);
    const e = envelope(Math.min(w, Math.max(0, x)) / w);
    const peak = i % 2 === 0;
    const hgt = peak ? minH + (maxH - minH) * rng() : (minH * 0.3 + rng() * minH * 0.5);
    pts.push([x, base - hgt * e]);
  }
  pts.push([w + 40, base]);
  return pts;
}

/**
 * Near-pure function (new ids). One mountain range from a ridge: hazy silhouette, shadow facets on the far side of
 * each peak, snow caps split into a warm lit half and a cool shaded half.
 *
 * Args:
 *     pts ([[x, y]]): ridge from ridge()
 *     base (number): foot y;  colors ({base, shade, snow})
 *
 * Examples:
 *     >>> mountainRange(ridge(mulberry32(3), 400, 600, 50, 100, () => 1), 600, RANGE[0], "Far").name
 *     "Far"
 */
export function mountainRange(pts, base, colors, name) {
  const silhouette = P(poly([...pts, [pts[pts.length - 1][0], base + 30], [pts[0][0], base + 30]]), {name: "Silhouette", fill: linear([[0, colors.base], [1, colors.shade]], 90)});
  const facets = [], caps = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i], prev = pts[i - 1], next = pts[i + 1];
    if (py > prev[1] || py > next[1]) continue;  // only peaks get facets
    const hgt = base - py, footX = px + (next[0] - px) * 0.25;
    facets.push(P(poly([[px, py], next, [next[0] - (next[0] - px) * 0.1, base + 30], [footX, base + 30]]), {name: "Shadow facet", fill: linear([[0, colors.shade], [1, colors.shade, 0.2]], 90)}));
    if (hgt < 40) continue;  // low hills carry no snow
    const f = 0.28 + (hgt > 120 ? 0.12 : 0);
    /** Pure function. The point a fraction t of the way from the peak [px, py] to a. @example // px=0, py=0: lerp([10, 20], 0.5) // [5, 10] */
    const lerp = (a, t) => [px + (a[0] - px) * t, py + (a[1] - py) * t];
    const L = lerp(prev, f), R = lerp(next, f * 0.9), mid = [px + (R[0] - px) * 0.25, py + hgt * f * 0.95];
    /** Pure function. n points between a and b, alternately dipped by 6% and raised by 5% of the peak height. @example // hgt=100: jag([0, 0], [10, 0], 1) // [[5, 6]] */
    const jag = (a, b, n) => Array.from({length: n}, (_, k) => {
      const t = (k + 1) / (n + 1), dip = k % 2 ? -hgt * 0.05 : hgt * 0.06;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + dip];
    });
    caps.push(P(poly([[px, py], L, ...jag(L, mid, 3), mid]), {name: "Snow lit", fill: linear([[0, "#ffffff"], [1, colors.snow]], 90)}));
    caps.push(P(poly([[px, py], mid, ...jag(mid, R, 2), R]), {name: "Snow shade", fill: linear([[0, colors.snow], [1, colors.shade]], 90), opacity: 0.85}));
  }
  return G(name, [silhouette, G("Facets", facets), G("Snow caps", caps)]);
}

/**
 * Near-pure function (new ids). A band of haze rising from y to the base: atmospheric perspective between ranges.
 *
 * Examples:
 *     >>> haze(1920, 400, 610, "#f7b98e", 0.5).name
 *     "Haze"
 */
export function haze(w, y, base, color, alpha) {
  return rect(-10, y, w + 20, base - y + 4, {name: "Haze", stroke: NONE, fill: linear([[0, color, 0], [0.7, color, alpha * 0.6], [1, color, alpha]], 90)});
}

/**
 * Near-pure function (new ids). The sea from the horizon down: sky-tinted gradient and a warm glow column under
 * the afterglow.
 *
 * Examples:
 *     >>> water(1920, 610, 1080, 700).name
 *     "Sea"
 */
export function water(w, horizon, h, sunX) {
  return G("Sea", [
    rect(0, horizon, w, h - horizon, {name: "Water", stroke: NONE, fill: linear([[0, WATER.glow], [0.08, WATER.rose], [0.3, WATER.mid], [0.65, WATER.deep], [1, WATER.abyss]], 90)}),
    ellipse(sunX, horizon + 8, w * 0.07, (h - horizon) * 0.55, {name: "Glow column", stroke: NONE, blend: "screen", blur: 12, fill: radial([[0, SKY.gold, 0.7], [0.4, SKY.peach, 0.3], [1, SKY.peach, 0]], 0.5, 0.1, 0.6)}),
    rect(0, horizon - 1, w, 3, {name: "Horizon line", stroke: NONE, fill: linear([[0, SKY.gold, 0], [sunX / w, "#fff2d0", 0.9], [1, SKY.gold, 0]], 0), blur: 1}),
  ]);
}

/**
 * Near-pure function (new ids; draws from rng). Glint lines on the water, densest under the glow column and
 * shrinking with distance, screen-blended.
 *
 * Examples:
 *     >>> shimmer(mulberry32(4), 1920, 610, 1080, 700, 30).children.length
 *     30
 */
export function shimmer(rng, w, horizon, bottom, sunX, count) {
  return G("Shimmer", Array.from({length: count}, () => {
    const t = Math.pow(rng(), 1.3), y = horizon + 6 + t * (bottom - horizon - 6);
    const near = rng() < 0.65, x = near ? sunX + (rng() - 0.5) * (80 + t * 360) : rng() * w;
    const len = (14 + rng() * 60) * (0.4 + t), hgt = SHIMMER_LINE_HEIGHT * (0.5 + t);
    return rect(round(x - len / 2), round(y), round(len), round(hgt), {name: "Glint", r: hgt / 2, stroke: NONE, fill: solid(near ? "#ffe2c0" : "#b9c4f0", near ? 0.55 : 0.25), blend: "screen"});
  }));
}

/** Iceberg drawing: silhouette points (waterline y = 0) and faceted faces as point-index lists with a paint key. */
const BERG = {
  pts: {A: [0, 0], B: [22, -44], C: [52, -70], D: [78, -124], E: [104, -150], F: [126, -174], G: [150, -142], H: [176, -156],
    I: [204, -112], J: [238, -94], K: [270, -48], L: [300, 0], M: [96, -72], N: [150, -84], O: [205, -58], Q: [60, -22], R: [250, -20]},
  outline: "ABCDEFGHIJKL",
  faces: [["ABCMQ", "warm"], ["CDEM", "lit"], ["EFNM", "light"], ["FGN", "mid"], ["GHN", "light"], ["HION", "shade"], ["IJKRO", "shade"],
    ["KLR", "deep"], ["QMNOR", "mid"], ["AQRL", "base"]],
  ridges: ["BCDEF", "GH"],
};

/**
 * Pure function. The paint of an iceberg face by its key (lit faces warm toward the afterglow, far faces blue).
 *
 * Examples:
 *     >>> bergPaint("deep").type
 *     "linear"
 */
export function bergPaint(key) {
  const pairs = {warm: [ICE.warm, ICE.lit], lit: [ICE.lit, ICE.light], light: [ICE.light, ICE.mid], mid: [ICE.mid, ICE.shade],
    shade: [ICE.shade, ICE.deep], deep: [ICE.deep, "#3f5f97"], base: [ICE.mid, ICE.shade]};
  return linear(pairs[key], 90);
}

/**
 * Pure function. Path data for a list of iceberg point letters (ignoring any letter not in the table).
 *
 * Examples:
 *     >>> bergD("AFL")
 *     "M0 0L126 -174L300 0Z"
 */
const bergD = (letters, closed = true) => poly([...letters].filter(k => BERG.pts[k]).map(k => BERG.pts[k]), closed);

/**
 * Near-pure function (new ids). An iceberg above the water, faceted, with bright ridge edges.
 *
 * Args:
 *     m (number[]): placement matrix (waterline at local y = 0, 300 wide)
 *
 * Examples:
 *     >>> iceberg([1, 0, 0, 1, 0, 0], "Berg").name
 *     "Berg"
 */
export function iceberg(m, name) {
  return G(name, [
    ...BERG.faces.map(([letters, key]) => P(bergD(letters), {name: "Facet " + key, fill: bergPaint(key)})),
    ...BERG.ridges.map(letters => P(bergD(letters, false), {name: "Ridge glint", fill: NONE, stroke: solid("#ffffff", 0.85), strokeWidth: 1.6, cap: "round", join: "round"})),
  ], {m});
}

/**
 * Near-pure function (new ids). The parts of an iceberg seen through and on the water: the pale submerged bulk and
 * the mirrored reflection. Both belong inside a group clipped to the water.
 *
 * Examples:
 *     >>> icebergWaterParts([1, 0, 0, 1, 0, 0], "Berg").length
 *     2
 */
export function icebergWaterParts(m, name) {
  const flipY = [m[0], m[1], -m[2], -m[3], m[4], m[5]];
  return [
    P("M-40 0C-50 60 40 190 150 210C250 200 340 90 330 0Z", {name: name + " underwater", fill: linear([[0, ICE.under, 0.4], [0.6, ICE.under, 0.08], [1, ICE.under, 0]], 90), blur: 6, m}),
    P(bergD(BERG.outline), {name: name + " reflection", fill: linear([[0, ICE.light, 0.5], [0.5, ICE.mid, 0.2], [1, ICE.mid, 0]], 90), blur: 2, m: flipY}),
  ];
}

/**
 * Near-pure function (new ids). A smooth snow bank whose top follows `top` points, filled down to `bottom`, with a
 * warm rim light along its crest and a cool shade at its foot.
 *
 * Args:
 *     top ([[x, y]]): crest points left to right;  bottom (number): fill to this y
 *     hollows ([[cx, cy, rx, ry]]): soft blue dips multiplied onto the snow, clipped to the bank
 *
 * Examples:
 *     >>> snowBank([[0, 900], [960, 860], [1920, 900]], 1080, "Bank").name
 *     "Bank"
 */
export function snowBank(top, bottom, name, tones = {}, hollows = []) {
  const {from = SNOW.lit, mid = SNOW.light, to = SNOW.mid, rim = SNOW.warm} = tones;
  const shade = hollows.map(([cx, cy, rx, ry]) => ellipse(cx, cy, rx, ry, {name: "Hollow", stroke: NONE, blend: "multiply", blur: ry * 0.5, fill: radial([[0, SNOW.shade, 0.55], [1, SNOW.shade, 0]])}));
  const x0 = top[0][0], x1 = top[top.length - 1][0];
  const d = smooth(top) + `L${x1} ${bottom}L${x0} ${bottom}Z`;
  const shape = fromD(d);
  const crest = path([...shape, ...transformSubpaths(shape, [1, 0, 0, 1, 0, 6])], {name: "Crest light", stroke: NONE, fillRule: "evenodd", fill: solid(rim, 0.9), blur: 1.5});
  return G(name, [
    path(shape, {name: "Snow", stroke: NONE, fill: linear([[0, from], [0.35, mid], [1, to]], 90)}),
    G("Shading", [path(shape, {name: "Mask", stroke: NONE}), ...shade, crest], {clip: true}),
  ]);
}

/**
 * Near-pure function (new ids; draws from rng). Falling snow in three depths: a far field of dots in one compound
 * path, mid flakes, and a few big out-of-focus flakes near the viewer.
 *
 * Examples:
 *     >>> snowfall(mulberry32(5), 1920, 1080).name
 *     "Snowfall"
 */
export function snowfall(rng, w, h, far = 160, mid = 46, near = 9) {
  let d = "";
  for (let i = 0; i < far; i++) d += dot(rng() * w, rng() * h, 0.8 + rng() * 1.2);
  /** Near-pure function (advances rng, new node id). One soft white flake of radius r at a random spot. */
  const flake = (r, alpha, blur) => ellipse(round(rng() * w), round(rng() * h), r, r, {name: "Flake", stroke: NONE, fill: radial([[0, "#ffffff", alpha], [0.6, "#ffffff", alpha * 0.8], [1, "#ffffff", 0]]), blur});
  return G("Snowfall", [
    P(d, {name: "Far flakes", fill: solid("#ffffff", 0.55)}),
    G("Mid flakes", Array.from({length: mid}, () => flake(2.2 + rng() * 2.6, 0.95, 0))),
    G("Near flakes (bokeh)", Array.from({length: near}, () => flake(8 + rng() * 10, 0.4, 3))),
  ]);
}

/**
 * Near-pure function (new ids). A multiplied radial vignette that darkens the corners toward night blue.
 *
 * Examples:
 *     >>> vignette(1920, 1080).blend
 *     "multiply"
 */
export function vignette(w, h) {
  return rect(0, 0, w, h, {name: "Vignette", stroke: NONE, blend: "multiply", fill: radial([[0, "#ffffff", 0], [0.62, "#ffffff", 0], [1, "#3a3f7e", 0.55]], 0.5, 0.45, 0.72)});
}
