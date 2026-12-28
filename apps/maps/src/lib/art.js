/**
 * Procedural sample pictures for the Penguin Maps demos.
 *
 * Every picture is an original 640x420 scene drawn with SVG gradients, layered shapes and seeded pseudo-random detail.
 * There are no external files and no dependencies. The result is a `data:image/svg+xml` URL that is safe inside a double-quoted
 * attribute or `url("...")` (it holds no double quote, no `#`, no `<` and no `>`).
 */

const WIDTH = 640;
const HEIGHT = 420;
const DATA_URL_PREFIX = "data:image/svg+xml;utf8,";
const COORD_PRECISION = 10; // coordinates are rounded to 0.1 to keep each picture small

export const SCENE_KINDS = [
  "sunset-sea", "mountains", "city-night", "forest", "desert", "snow-peaks", "harbor", "old-town", "lake", "temple",
];

// ---------------------------------------------------------------------------------------------------------------------
// Small pure helpers
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Pure function. Returns a seeded random generator (mulberry32). The returned function advances its own private state and
 * returns the next number in [0, 1); the same seed always gives the same sequence.
 *
 * @param {number} seed
 * @returns {() => number}
 *
 * @example makeRng(1)() === makeRng(1)() // true
 */
export function makeRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. Rounds a number to 0.1 and prints it without trailing zeros.
 *
 * @example num(3.14159) // "3.1"
 * @example num(12) // "12"
 */
export const num = (v) => String(Math.round(v * COORD_PRECISION) / COORD_PRECISION);

/**
 * Pure function. Linear interpolation between a and b.
 *
 * @example lerp(10, 20, 0.25) // 12.5
 */
export const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Near-pure function (advances the generator). Random number in [a, b).
 *
 * @example between(makeRng(1), 5, 6) // a number from 5 up to (not including) 6
 */
export const between = (r, a, b) => lerp(a, b, r());

/**
 * Near-pure function (advances the generator). A random item of the list.
 *
 * @example pick(makeRng(1), ["a", "b"]) // "a" or "b"
 */
export const pick = (r, list) => list[Math.floor(r() * list.length)];

/**
 * Pure function. Blends two "#rrggbb" colours; t=0 gives a, t=1 gives b.
 *
 * @example mix("#000000", "#ffffff", 0.5) // "#808080"
 * @example mix("#ff0000", "#0000ff", 0.25) // "#bf0040"
 */
export function mix(a, b, t) {
  const channel = (hex, i) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  const out = [0, 1, 2].map((i) => Math.round(lerp(channel(a, i), channel(b, i), t)));
  return "#" + out.map((v) => v.toString(16).padStart(2, "0")).join("");
}

/**
 * Pure function. Builds one SVG element string; a missing or empty `inner` gives a self-closing tag. Attribute values use
 * single quotes so the finished document has no double quote.
 *
 * @example el("circle", {cx: 5, r: 2}) // "<circle cx='5' r='2'/>"
 * @example el("g", {opacity: 0.5}, "<path/>") // "<g opacity='0.5'><path/></g>"
 */
export const el = (tag, attrs, inner = "") => {
  const text = Object.entries(attrs).filter(([, v]) => v !== undefined).map(([k, v]) => ` ${k}='${v}'`).join("");
  return inner === "" ? `<${tag}${text}/>` : `<${tag}${text}>${inner}</${tag}>`;
};

/** Pure function. A <path> element with the given path data and fill; `extra` holds more attributes. @example path("M0 0", "red") // "<path d='M0 0' fill='red'/>" */
const path = (d, fill, extra = {}) => el("path", {d, fill, ...extra});
/** Pure function. A <rect> element. @example rect(1, 2, 3, 4, "red") // "<rect x='1' y='2' width='3' height='4' fill='red'/>" */
const rect = (x, y, w, h, fill, extra = {}) => el("rect", {x: num(x), y: num(y), width: num(w), height: num(h), fill, ...extra});
/** Pure function. A <circle> element. @example circle(1, 2, 3, "red") // "<circle cx='1' cy='2' r='3' fill='red'/>" */
const circle = (x, y, radius, fill, extra = {}) => el("circle", {cx: num(x), cy: num(y), r: num(radius), fill, ...extra});
/** Pure function. An <ellipse> element. @example ellipse(1, 2, 3, 4, "red") // "<ellipse cx='1' cy='2' rx='3' ry='4' fill='red'/>" */
const ellipse = (x, y, rx, ry, fill, extra = {}) => el("ellipse", {cx: num(x), cy: num(y), rx: num(rx), ry: num(ry), fill, ...extra});
/** Pure function. A <g> element around already built content. @example group({opacity: 0.5}, "<path/>") // "<g opacity='0.5'><path/></g>" */
const group = (attrs, inner) => el("g", attrs, inner);
/** Pure function. A reference to a gradient or clip path by id. @example url("sky") // "url(#sky)" */
const url = (id) => `url(#${id})`;

/**
 * Pure function. A linear gradient definition. stops are [offset, colour, opacity?]; the vector defaults to top-to-bottom.
 *
 * @example lin("a", [[0, "#000"], [1, "#fff"]]) // "<linearGradient id='a' x1='0' y1='0' x2='0' y2='1'><stop .../><stop .../></linearGradient>"
 */
const lin = (id, stops, [x1, y1, x2, y2] = [0, 0, 0, 1], units) =>
  el("linearGradient", {id, x1, y1, x2, y2, gradientUnits: units}, stops.map(([offset, color, opacity]) =>
    el("stop", {offset, "stop-color": color, "stop-opacity": opacity})).join(""));

/**
 * Pure function. A radial gradient definition in user space (centre cx, cy, radius rr in picture pixels).
 *
 * @example rad("g", [[0, "#fff"], [1, "#fff", 0]], 100, 100, 50) // "<radialGradient id='g' ...>...</radialGradient>"
 */
const rad = (id, stops, cx, cy, rr) =>
  el("radialGradient", {id, cx, cy, r: rr, gradientUnits: "userSpaceOnUse"}, stops.map(([offset, color, opacity]) =>
    el("stop", {offset, "stop-color": color, "stop-opacity": opacity})).join(""));

/**
 * Pure function. Joins points [x, y] into SVG path coordinates.
 *
 * @example joinPoints([[0, 0], [10, 5.55]]) // "0 0L10 5.6"
 */
export const joinPoints = (points) => points.map(([x, y]) => `${num(x)} ${num(y)}`).join("L");

/**
 * Pure function. A closed polygon path through the points.
 *
 * @example polygon([[0, 0], [4, 0], [2, 3]]) // "M0 0L4 0L2 3Z"
 */
export const polygon = (points) => `M${joinPoints(points)}Z`;

/**
 * Pure function. Closes a polyline down to a floor line, so that it can be filled as ground or sky.
 *
 * @example areaUnder([[0, 5], [10, 7]], 20) // "M0 20L0 5L10 7L10 20Z"
 */
export const areaUnder = (line, floor = HEIGHT) => polygon([[line[0][0], floor], ...line, [line[line.length - 1][0], floor]]);

/**
 * Near-pure function (advances the generator). A smooth value-noise curve: t in [0, 1] gives a number in [0, 1].
 * octaves is a list of [cells, weight]; each octave interpolates random values on a lattice with that many cells.
 * With `ridged` the curve is folded so that peaks become sharp tips.
 *
 * @example fractal(makeRng(1), [[3, 1], [8, 0.5]])(0.5) // some number in [0, 1]
 */
function fractal(r, octaves, ridged = false) {
  const lattices = octaves.map(([cells]) => Array.from({length: cells + 2}, () => r()));
  const total = octaves.reduce((sum, [, weight]) => sum + weight, 0);
  return (t) => {
    let value = 0;
    octaves.forEach(([cells, weight], k) => {
      const x = t * cells;
      const i = Math.floor(x);
      const u = (1 - Math.cos((x - i) * Math.PI)) / 2;
      value += weight * lerp(lattices[k][i], lattices[k][i + 1], u);
    });
    const v = value / total;
    return ridged ? 1 - Math.abs(1 - 2 * v) : v;
  };
}

/**
 * Near-pure function (advances the generator). A ridge line across the picture from left to right as [x, y] points.
 *
 * @param {Function} r
 * @param {{base: number, amp: number, octaves: number[][], step?: number, ridged?: boolean}} o base is the y of the lowest
 *   point; the curve rises up to amp pixels above it.
 * @returns {number[][]} points, x from 0 to the picture width
 */
function ridgeLine(r, {base, amp, octaves, step = 16, ridged = false}) {
  const height = fractal(r, octaves, ridged);
  const points = [];
  for (let x = 0; x <= WIDTH; x += step) points.push([x, base - amp * height(x / WIDTH)]);
  if (points[points.length - 1][0] < WIDTH) points.push([WIDTH, base - amp * height(1)]);
  return points;
}

/**
 * Near-pure function (advances the generator). Small stars in three sizes, as three path elements.
 *
 * @example stars(makeRng(1), 40, 200).startsWith("<path") // true
 */
export function stars(r, count, yMax, color = "#ffffff") {
  const sizes = [[1.2, 0.9, 0.6], [2, 0.7, 0.28], [3, 0.5, 0.12]]; // [stroke width, opacity, share of the stars]
  return sizes.map(([w, opacity, share]) => {
    const d = Array.from({length: Math.round(count * share)}, () => `M${num(r() * WIDTH)} ${num(yMax * r() ** 1.4)}h0`).join("");
    return el("path", {d, stroke: color, "stroke-width": w, "stroke-linecap": "round", opacity});
  }).join("");
}

/**
 * Near-pure function (advances the generator). Distant birds as little "v" strokes.
 *
 * @example birds(makeRng(1), [[100, 80]]).startsWith("<path") // true
 */
export function birds(r, spots, color = "#2a2040", size = 1) {
  const d = spots.map(([x, y]) => {
    const s = size * between(r, 0.8, 1.3);
    return `M${num(x)} ${num(y)}q${num(3 * s)}-${num(4 * s)} ${num(6 * s)} 0q${num(3 * s)}-${num(4 * s)} ${num(6 * s)} 0`;
  }).join("");
  return path(d, "none", {stroke: color, "stroke-width": 1.3, "stroke-linecap": "round"});
}

/**
 * Pure function. A tiered conifer as a closed polygon path, apex at (x, y - h), trunk base at (x, y).
 *
 * @example conifer(50, 100, 20, 40, 3).startsWith("M50 60L") // true
 */
export function conifer(x, y, w, h, tiers = 4) {
  const top = y - h;
  const left = [];
  for (let k = 1; k <= tiers; k++) {
    const half = (w * (0.35 + 0.65 * k / tiers)) / 2;
    const yk = top + h * 0.92 * k / tiers;
    left.push([x - half, yk]);
    if (k < tiers) left.push([x - half * 0.45, yk - h * 0.05]);
  }
  const right = left.map(([px, py]) => [2 * x - px, py]).reverse();
  return polygon([[x, top], ...left, [x - w * 0.04, y], [x + w * 0.04, y], ...right]);
}

/**
 * Pure function. Wraps a scene body in the SVG document: full-size viewBox, no scripts, single-quoted attributes.
 *
 * @example svgDocument("<defs/>", "<rect/>").startsWith("<svg xmlns='http://www.w3.org/2000/svg'") // true
 */
export const svgDocument = (defs, body) =>
  el("svg", {xmlns: "http://www.w3.org/2000/svg", viewBox: `0 0 ${WIDTH} ${HEIGHT}`, width: WIDTH, height: HEIGHT},
    (defs ? `<defs>${defs}</defs>` : "") + body);

/**
 * Pure function. Percent-encodes only what a data URL needs (%, #, <, >) and turns every newline into a space.
 *
 * @example encodeSvg("<svg a='#f'/>") // "%3Csvg a='%23f'/%3E"
 */
export const encodeSvg = (svg) => svg.replace(/%/g, "%25").replace(/#/g, "%23").replace(/</g, "%3C").replace(/>/g, "%3E").replace(/\s*\n\s*/g, " ");

// ---------------------------------------------------------------------------------------------------------------------
// Scenes. Each takes a seeded generator and returns {defs, body} strings.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Near-pure function (advances the generator). Draws sunset over a calm sea.
 * Returns {defs, body}: SVG strings for the 640x420 picture.
 */
function sunsetSea(r) {
  const palette = pick(r, [
    {top: "#1b1a4a", mid: "#7a2f86", low: "#e0506b", hot: "#ff9a4d", glow: "#ffe08a"},
    {top: "#16315f", mid: "#5a4a9c", low: "#e8708a", hot: "#ffb36b", glow: "#fff0b0"},
  ]);
  const horizon = between(r, 236, 262);
  const sunX = between(r, 200, 440);
  const sunR = between(r, 30, 42);
  const defs = [
    lin("sky", [[0, palette.top], [0.4, palette.mid], [0.7, palette.low], [0.9, palette.hot], [1, palette.glow]]),
    lin("sea", [[0, mix(palette.hot, palette.low, 0.4)], [0.2, mix(palette.low, "#3a2a6b", 0.6)], [0.6, "#2a2060"], [1, "#0f1238"]]),
    rad("glow", [[0, palette.glow, 0.95], [0.25, palette.hot, 0.55], [1, palette.hot, 0]], sunX, horizon - 6, 230),
    lin("disc", [[0, "#fff7d8"], [1, palette.glow]]),
    rad("seaglow", [[0, palette.hot, 0.65], [1, palette.hot, 0]], 0.5, 0.5, 0.5).replace("userSpaceOnUse", "objectBoundingBox"),
  ].join("");

  let sky = rect(0, 0, WIDTH, horizon + 2, url("sky")) + rect(0, 0, WIDTH, horizon + 2, url("glow"));
  sky += stars(r, 14, horizon * 0.35, "#ffe9d0");
  sky += circle(sunX, horizon - sunR * 0.3, sunR, url("disc"));
  for (let i = 0; i < 8; i++) { // long cloud streaks, dark on top and lit from below
    const y = between(r, 40, horizon - 30);
    const x = between(r, -30, WIDTH - 60);
    const rx = between(r, 50, 150);
    const lit = mix("#4a2470", palette.hot, Math.min(1, (y / horizon) ** 1.2));
    sky += ellipse(x + rx / 2, y, rx, between(r, 3, 8), lit, {opacity: 0.85});
    sky += ellipse(x + rx / 2 + 6, y + 4, rx * 0.8, 1.8, palette.glow, {opacity: 0.55});
  }
  // a low island and a hazy far shore on the horizon
  const island = ridgeLine(r, {base: horizon, amp: 20, octaves: [[4, 1], [10, 0.5]], step: 10}).filter(([x]) => x < 150);
  sky += path(areaUnder(island, horizon + 1), mix(palette.low, "#2a1648", 0.65));

  let sea = rect(0, horizon, WIDTH, HEIGHT - horizon, url("sea"));
  sea += ellipse(sunX, horizon + 40, 230, 60, url("seaglow"));
  let glitter = "";
  let glitterCore = "";
  for (let k = 0; k < 36; k++) { // the sun path: dashes that widen and spread toward the viewer
    const y = horizon + 3 + k ** 1.32 * 5.2;
    const w = (10 + k * 3.4) * between(r, 0.55, 1.2);
    const x = sunX + (r() - 0.5) * (8 + k * 1.6) - w / 2;
    const h = 1.2 + k * 0.07;
    const d = `M${num(x)} ${num(y)}h${num(w)}v${num(h)}h-${num(w)}z`;
    if (k < 16) glitterCore += d; else glitter += d;
  }
  sea += path(glitter, palette.glow, {opacity: 0.55}) + path(glitterCore, "#fff4c4", {opacity: 0.85});
  let waves = "";
  for (let k = 0; k < 56; k++) {
    const y = horizon + 6 + r() ** 1.7 * (HEIGHT - horizon - 8);
    const w = 6 + (y - horizon) * between(r, 0.12, 0.35);
    waves += `M${num(r() * WIDTH)} ${num(y)}h${num(w)}v1.2h-${num(w)}z`;
  }
  sea += path(waves, "#0b0c30", {opacity: 0.35});
  // a small sailing boat near the sun path
  const boatX = sunX + (sunX < WIDTH / 2 ? 110 : -110);
  const boatY = horizon + 16;
  sea += path(`M${boatX - 14} ${boatY}h28l-5 5h-18z`, "#150f2e") +
    path(`M${boatX} ${boatY - 1}V${boatY - 34}L${boatX + 14} ${boatY - 3}z`, "#150f2e") +
    path(`M${boatX - 2} ${boatY - 1}V${boatY - 26}L${boatX - 12} ${boatY - 3}z`, "#150f2e");
  sea += path(`M${boatX - 12} ${boatY + 7}h24`, "none", {stroke: palette.hot, "stroke-width": 1.5, opacity: 0.6});
  const flock = birds(r, [[between(r, 60, 200), between(r, 60, 110)], [between(r, 220, 340), between(r, 40, 90)], [between(r, 400, 560), between(r, 70, 130)]]);
  return {defs, body: sky + sea + flock};
}

/**
 * Near-pure function (advances the generator). Draws a snowy range above a green valley.
 * Returns {defs, body}: SVG strings for the 640x420 picture.
 */
function mountains(r) {
  const haze = "#d9ecf6";
  const defs = [
    lin("sky", [[0, "#3e8bd0"], [0.7, "#a9d6ee"], [1, "#f1f6ee"]]),
    rad("sun", [[0, "#ffffff", 0.95], [0.2, "#fff7d6", 0.6], [1, "#fff7d6", 0]], 500, 70, 120),
    lin("mist", [[0, haze, 0], [1, haze, 0.8]]),
    lin("meadow", [[0, "#5d9a3e"], [1, "#2f6a2a"]]),
  ].join("");
  let body = rect(0, 0, WIDTH, HEIGHT, url("sky")) + rect(0, 0, WIDTH, 220, url("sun")) + circle(500, 70, 16, "#fffdf0");
  for (let i = 0; i < 3; i++) { // soft clouds: a white mass with a pale blue underside
    const cx = between(r, 60, 580);
    const cy = between(r, 40, 120);
    const s = between(r, 0.7, 1.3);
    body += group({opacity: 0.92}, ellipse(cx, cy + 8 * s, 70 * s, 12 * s, "#c9e0f0") + ellipse(cx - 20 * s, cy, 34 * s, 16 * s, "#fff") +
      ellipse(cx + 12 * s, cy - 6 * s, 30 * s, 18 * s, "#fff") + ellipse(cx + 40 * s, cy + 2 * s, 28 * s, 12 * s, "#fff"));
  }
  const layers = [
    {base: 200, amp: 120, octaves: [[3, 1], [8, 0.5], [19, 0.22]], ridged: true, step: 10, snow: 100},
    {base: 232, amp: 105, octaves: [[4, 1], [9, 0.5], [22, 0.2]], ridged: true, step: 10, snow: 140},
    {base: 268, amp: 80, octaves: [[3, 1], [8, 0.5], [18, 0.2]], ridged: false, step: 14},
    {base: 308, amp: 70, octaves: [[3, 1], [7, 0.5], [16, 0.2]], ridged: false, step: 16},
    {base: 350, amp: 70, octaves: [[2, 1], [6, 0.5], [14, 0.2]], ridged: false, step: 20},
  ];
  const far = "#8fb1d4";
  const near = "#1f4f3d";
  let defsLayers = "";
  layers.forEach((layer, i) => {
    const color = mix(far, near, (i / (layers.length - 1)) ** 0.85);
    const line = ridgeLine(r, layer);
    defsLayers += el("path", {id: `r${i}`, d: areaUnder(line)});
    body += el("use", {href: `#r${i}`, fill: color});
    if (layer.snow) { // snow above an uneven snow line, clipped to the ridge
      defsLayers += el("clipPath", {id: `c${i}`}, el("use", {href: `#r${i}`}));
      const edge = ridgeLine(r, {base: layer.snow + 50, amp: 50, octaves: [[10, 1], [24, 0.5]], step: 12});
      body += group({"clip-path": url(`c${i}`)}, path(`M0 0H${WIDTH}V${edge[edge.length - 1][1]}L${joinPoints(edge.slice().reverse())}Z`, "#f4f8fc", {opacity: 0.94}));
    }
    const top = Math.min(...line.map(([, y]) => y));
    body += rect(0, top + 30, WIDTH, HEIGHT - top - 30, url("mist"), {opacity: 0.55});
  });
  body += rect(0, 372, WIDTH, 48, url("meadow"));
  let flowers = "";
  for (let k = 0; k < 40; k++) flowers += `M${num(r() * WIDTH)} ${num(between(r, 378, 416))}h0`;
  body += path(flowers, "none", {stroke: "#ffe066", "stroke-width": 2.6, "stroke-linecap": "round"});
  flowers = "";
  for (let k = 0; k < 30; k++) flowers += `M${num(r() * WIDTH)} ${num(between(r, 378, 416))}h0`;
  body += path(flowers, "none", {stroke: "#ffffff", "stroke-width": 2.2, "stroke-linecap": "round", opacity: 0.9});
  let pines = "";
  for (const [x, y, w, h] of [[30, 420, 70, 190], [78, 420, 52, 130], [590, 420, 80, 210], [548, 420, 56, 140], [128, 380, 36, 80], [510, 380, 34, 76]]) {
    pines += conifer(x + between(r, -6, 6), y, w, h, 5);
  }
  body += path(pines, "#10332a");
  return {defs: defs + defsLayers, body};
}

/**
 * Near-pure function (advances the generator). Draws a skyline at night with a moon and a river.
 * Returns {defs, body}: SVG strings for the 640x420 picture.
 */
function cityNight(r) {
  const defs = [
    lin("sky", [[0, "#080a2a"], [0.5, "#2a1f5c"], [0.85, "#7a3a8a"], [1, "#e07a9a"]]),
    rad("moon", [[0, "#fffbe6", 0.8], [0.35, "#cfd8ff", 0.25], [1, "#cfd8ff", 0]], 120, 80, 110),
    lin("river", [[0, "#2a1f4c"], [1, "#07081c"]]),
    rad("lamp", [[0, "#ffe9a8", 0.9], [1, "#ffe9a8", 0]], 0.5, 0.5, 0.5).replace("userSpaceOnUse", "objectBoundingBox"),
  ].join("");
  const waterline = 352;
  let body = rect(0, 0, WIDTH, waterline, url("sky")) + stars(r, 45, 170, "#fff4e0") + rect(0, 0, WIDTH, 230, url("moon"));
  body += circle(120, 80, 24, "#fdf6dc") + circle(112, 74, 5, "#e6dcc0", {opacity: 0.7}) + circle(130, 90, 7, "#e6dcc0", {opacity: 0.6}) +
    circle(128, 68, 3, "#e6dcc0", {opacity: 0.6});
  body += ellipse(WIDTH / 2, waterline, 420, 70, "#e0508a", {opacity: 0.35});
  const windowColors = ["#ffd98a", "#ffe9b0", "#9fe7ff", "#ff9ad1"];
  const rows = [
    {base: waterline, minH: 70, maxH: 150, minW: 22, maxW: 44, color: "#3b2f78", density: 0.0, windows: 0.1, gap: 0},
    {base: waterline, minH: 70, maxH: 190, minW: 26, maxW: 52, color: "#1f1a4e", density: 0.0, windows: 0.17, gap: 0},
    {base: waterline, minH: 50, maxH: 130, minW: 34, maxW: 66, color: "#0d0d2a", density: 0.0, windows: 0.26, gap: 0},
  ];
  for (const [index, row] of rows.entries()) {
    let x = -10 - index * 8;
    let shell = "";
    const lit = windowColors.map(() => "");
    const antennas = [];
    while (x < WIDTH) {
      const w = between(r, row.minW, row.maxW);
      const h = between(r, row.minH, row.maxH) * (index === 1 && r() < 0.18 ? 1.3 : 1);
      const top = row.base - h;
      const stepped = r() < 0.35;
      shell += `M${num(x)} ${row.base}V${num(top)}` + (stepped ? `h${num(w * 0.2)}v-${num(between(r, 8, 18))}h${num(w * 0.6)}v${num(between(r, 8, 18))}h${num(w * 0.2)}` : `h${num(w)}`) + `V${row.base}z`;
      if (r() < 0.22) antennas.push(`M${num(x + w / 2)} ${num(top - (stepped ? 14 : 0))}v-${num(between(r, 10, 26))}`);
      const cols = Math.floor((w - 6) / 9);
      const lines = Math.floor((h - 10) / 12);
      for (let cx = 0; cx < cols; cx++) for (let cy = 0; cy < lines; cy++) {
        if (r() < row.windows) lit[r() < 0.82 ? (r() < 0.6 ? 0 : 1) : (r() < 0.5 ? 2 : 3)] += `M${Math.round(x + 4 + cx * 9)} ${Math.round(top + 8 + cy * 12)}h3v4h-3z`;
      }
      x += w + between(r, 0, 4);
    }
    body += path(shell, row.color) + path(antennas.join(""), "none", {stroke: row.color, "stroke-width": 1.6});
    lit.forEach((d, i) => { if (d) body += path(d, windowColors[i], {opacity: index === 0 ? 0.6 : index === 1 ? 0.85 : 1}); });
  }
  body += rect(0, waterline, WIDTH, HEIGHT - waterline, url("river"));
  let streaks = "";
  for (let k = 0; k < 36; k++) {
    const h = between(r, 6, 34);
    streaks += `M${num(r() * WIDTH)} ${num(waterline + 4 + r() ** 1.5 * 40)}v${num(h)}`;
  }
  body += path(streaks, "none", {stroke: "#ffd98a", "stroke-width": 2, opacity: 0.35});
  let ripples = "";
  for (let k = 0; k < 22; k++) ripples += `M${num(r() * WIDTH)} ${num(between(r, waterline + 4, HEIGHT - 4))}h${num(between(r, 10, 40))}`;
  body += path(ripples, "none", {stroke: "#8f86d8", "stroke-width": 1, opacity: 0.4});
  // quay with street lamps
  body += rect(0, 396, WIDTH, 24, "#0a0a1e");
  for (let x = 40; x < WIDTH; x += 120) {
    body += rect(x, 372, 1.6, 26, "#0a0a1e") + ellipse(x + 1, 372, 16, 16, url("lamp"));
    body += circle(x + 1, 372, 2.6, "#fff4c4");
  }
  return {defs, body};
}

/**
 * Near-pure function (advances the generator). Draws tall trees in morning mist with light shafts.
 * Returns {defs, body}: SVG strings for the 640x420 picture.
 */
function forest(r) {
  const defs = [
    lin("sky", [[0, "#a9d19c"], [0.5, "#e9f2c2"], [1, "#f6f0b8"]]),
    lin("ray", [[0, "#fffbe0", 0.55], [1, "#fffbe0", 0]]),
    lin("mist", [[0, "#f2f7d8", 0], [0.5, "#f2f7d8", 0.5], [1, "#f2f7d8", 0]]),
    lin("floor", [[0, "#3c6e3a"], [1, "#1c3a22"]]),
    lin("bark", [[0, "#2a2018"], [0.35, "#4d3a2a"], [0.5, "#3a2c20"], [1, "#1a130e"]], [0, 0, 1, 0]),
  ].join("");
  let body = rect(0, 0, WIDTH, HEIGHT, url("sky"));
  let rays = "";
  for (let k = 0; k < 6; k++) {
    const x = between(r, -60, 360);
    const spread = between(r, 30, 90);
    rays += path(polygon([[x, -10], [x + between(r, 14, 40), -10], [x + 200 + spread, HEIGHT], [x + 120, HEIGHT]]), url("ray"), {opacity: between(r, 0.35, 0.8)});
  }
  const treeLines = [
    {base: 215, amp: 34, color: "#b8d3a8", tooth: 7},
    {base: 250, amp: 44, color: "#8fb98a", tooth: 9},
    {base: 292, amp: 60, color: "#5f9166", tooth: 12},
    {base: 340, amp: 78, color: "#3a6c52", tooth: 15},
  ];
  for (const layer of treeLines) {
    const crown = ridgeLine(r, {base: layer.base, amp: layer.amp, octaves: [[5, 1], [12, 0.5]], step: layer.tooth * 2});
    const saw = [];
    crown.forEach(([x, y], i) => {
      saw.push([x, y - between(r, 4, layer.tooth * 1.8)]);
      if (i < crown.length - 1) saw.push([x + layer.tooth, y + between(r, 0, layer.tooth * 0.4)]);
    });
    body += path(areaUnder(saw), layer.color);
    body += rect(0, layer.base - layer.amp * 0.4, WIDTH, layer.amp * 1.1, url("mist"), {opacity: 0.8});
  }
  body += rays;
  let trees = "";
  for (const [x, w] of [[44, 40], [128, 24], [470, 30], [585, 46]]) {
    trees += rect(x - w / 2, -4, w, HEIGHT, url("bark"), {transform: `skewX(${num(between(r, -2, 2))})`});
  }
  body += trees;
  body += path(areaUnder(ridgeLine(r, {base: 392, amp: 24, octaves: [[4, 1], [10, 0.5]], step: 20})), url("floor"));
  let ferns = "";
  for (const [x, y] of [[190, 404], [330, 410], [540, 400], [90, 412]]) {
    for (let k = -4; k <= 4; k++) {
      const tipX = x + k * between(r, 9, 14);
      ferns += `M${x} ${y}Q${num(x + k * 5)} ${num(y - 22)} ${num(tipX)} ${num(y - 22 + Math.abs(k) * 4)}`;
    }
  }
  body += path(ferns, "none", {stroke: "#7ec06a", "stroke-width": 3, "stroke-linecap": "round", opacity: 0.95});
  for (const [x, y, s] of [[260, 408, 1], [415, 402, 0.7]]) { // two toadstools
    body += rect(x - 2.5 * s, y - 8 * s, 5 * s, 9 * s, "#f3ead0") + path(`M${num(x - 10 * s)} ${num(y - 8 * s)}Q${x} ${num(y - 24 * s)} ${num(x + 10 * s)} ${num(y - 8 * s)}z`, "#c8362e") +
      circle(x - 3 * s, y - 14 * s, 1.5 * s, "#fff") + circle(x + 4 * s, y - 12 * s, 1.2 * s, "#fff");
  }
  return {defs, body};
}

/**
 * Near-pure function (advances the generator). Draws dunes and mesas under a hot sky.
 * Returns {defs, body}: SVG strings for the 640x420 picture.
 */
function desert(r) {
  const defs = [
    lin("sky", [[0, "#4f8fd0"], [0.45, "#9cc7e6"], [0.8, "#f8d9a0"], [1, "#f6b86b"]]),
    rad("sun", [[0, "#fffbe8", 0.95], [0.18, "#fff0c0", 0.6], [1, "#fff0c0", 0]], 470, 130, 170),
    lin("mesa", [[0, "#cf8f86"], [1, "#e7b09a"]]),
    lin("haze", [[0, "#f6dcb0", 0], [0.5, "#f6dcb0", 0.4], [1, "#f6dcb0", 0]]),
  ].join("");
  const horizon = 236;
  let body = rect(0, 0, WIDTH, HEIGHT, url("sky")) + rect(0, 0, WIDTH, HEIGHT, url("sun")) + circle(470, 130, 22, "#fffbe8");
  for (let k = 0; k < 4; k++) { // thin high clouds
    const x = between(r, 0, 500);
    body += ellipse(x + 60, between(r, 40, 120), between(r, 50, 110), 2.5, "#ffffff", {opacity: 0.5});
  }
  let mesas = "";
  let x = -20;
  while (x < WIDTH) {
    const w = between(r, 70, 170);
    const h = between(r, 30, 84);
    const b = horizon + 8;
    mesas += polygon([[x, b], [x + w * 0.06, b - h * 0.55], [x + w * 0.1, b - h * 0.55], [x + w * 0.14, b - h], [x + w * 0.86, b - h], [x + w * 0.9, b - h * 0.55], [x + w * 0.94, b - h * 0.55], [x + w, b]]);
    x += w + between(r, 10, 120);
  }
  body += path(mesas, url("mesa"));
  body += rect(0, horizon - 30, WIDTH, 60, url("haze"));
  const dunes = [
    {base: 262, amp: 40, color: "#e8b070", step: 16},
    {base: 296, amp: 56, color: "#d98f52", step: 16},
    {base: 340, amp: 68, color: "#bf6c38", step: 16},
    {base: 396, amp: 62, color: "#9c4f2b", step: 20},
  ];
  for (const dune of dunes) {
    const line = ridgeLine(r, {base: dune.base, amp: dune.amp, octaves: [[2, 1], [5, 0.6], [11, 0.2]], step: dune.step, ridged: true});
    body += path(areaUnder(line), dune.color);
    let shadow = "";
    for (let i = 1; i < line.length - 1; i++) {
      if (line[i][1] <= line[i - 1][1] && line[i][1] < line[i + 1][1]) { // a crest: shade its right-hand slope
        let j = i;
        while (j < line.length - 1 && line[j + 1][1] >= line[j][1]) j++;
        if (j > i && line[j][1] - line[i][1] > 5) shadow += `M${joinPoints(line.slice(i, j + 1))}Q${num(line[i][0])} ${num(line[j][1])} ${num(line[i][0])} ${num(line[i][1])}Z`;
      }
    }
    body += path(shadow, mix(dune.color, "#4a1c18", 0.45), {opacity: 0.8});
  }
  // a saguaro cactus on the front dune
  const cx = 130;
  const baseY = 404;
  const stroke = {fill: "none", stroke: "#2f5d3a", "stroke-linecap": "round", "stroke-linejoin": "round"};
  body += path(`M${cx} ${baseY}V${baseY - 120}`, "none", {...stroke, "stroke-width": 13});
  body += path(`M${cx} ${baseY - 48}H${cx - 26}V${baseY - 84}M${cx} ${baseY - 66}H${cx + 24}V${baseY - 98}`, "none", {...stroke, "stroke-width": 9});
  body += path(`M${cx - 3} ${baseY - 4}V${baseY - 114}M${cx - 26} ${baseY - 52}V${baseY - 80}M${cx + 24} ${baseY - 70}V${baseY - 94}`, "none",
    {stroke: "#4e8a55", "stroke-width": 2, "stroke-linecap": "round", opacity: 0.8});
  body += birds(r, [[between(r, 260, 340), 80], [between(r, 360, 420), 100]], "#5a3a2c");
  return {defs, body};
}

/**
 * Near-pure function (advances the generator). A jagged peak: its light face, shadow face and outline as closed paths.
 * The light and shadow faces are split along a rough ridge running from the summit down to the base.
 *
 * @returns {{lit: string, dark: string}} path data for the sunlit and the shaded faces
 */
function peak(r, cx, topY, halfWidth, baseY) {
  const steps = 10;
  const slope = (sign) => Array.from({length: steps + 1}, (_, k) => {
    const t = k / steps; // 0 at the base, 1 at the summit
    const jitter = k === 0 || k === steps ? 0 : (r() - 0.5) * 16;
    return [cx + sign * halfWidth * (1 - t) + jitter, lerp(baseY, topY, t ** 0.9) + (r() - 0.5) * 10 * (k === steps ? 0 : 1)];
  });
  const left = slope(-1);
  const right = slope(1);
  const spine = Array.from({length: steps}, (_, k) => {
    const t = (k + 1) / steps;
    return [cx + (r() - 0.45) * halfWidth * 0.5 * t + halfWidth * 0.1 * t, lerp(topY, baseY, t ** 1.1)];
  });
  return {lit: polygon([...left, ...spine]), dark: polygon([right[right.length - 1], ...right.slice(0, -1).reverse(), ...spine.slice().reverse()])};
}

/**
 * Near-pure function (advances the generator). Draws sharp snow peaks at dawn with a hut.
 * Returns {defs, body}: SVG strings for the 640x420 picture.
 */
function snowPeaks(r) {
  const defs = [
    lin("sky", [[0, "#26377a"], [0.4, "#6f78bd"], [0.75, "#f2aab0"], [1, "#ffe0b6"]]),
    lin("lit", [[0, "#fff7ec"], [0.6, "#f8d5c8"], [1, "#caa7b6"]], [0, 0, 0, 1]),
    lin("dark", [[0, "#a9b5e6"], [0.6, "#6872b2"], [1, "#444a86"]], [0, 0, 0, 1]),
    lin("far", [[0, "#ffe9e0"], [1, "#a9a2cf"]]),
    lin("cloud", [[0, "#ffffff", 0.9], [1, "#ffd9d2", 0]]),
    lin("slope", [[0, "#2d3466"], [1, "#12173a"]]),
    lin("snowfield", [[0, "#dfe4fb"], [1, "#9aa6d8"]]),
  ].join("");
  let body = rect(0, 0, WIDTH, HEIGHT, url("sky")) + stars(r, 50, 130, "#ffffff");
  body += ellipse(WIDTH * 0.5, 290, 420, 90, "#ffd9b0", {opacity: 0.5});
  for (const [cx, top, half] of [[90, 190, 120], [250, 170, 130], [500, 180, 150]]) {
    const p = peak(r, cx + between(r, -20, 20), top, half, 330);
    body += path(p.lit, url("far"), {opacity: 0.85}) + path(p.dark, "#8e92c8", {opacity: 0.8});
  }
  body += rect(0, 285, WIDTH, 60, url("cloud"), {opacity: 0.8});
  for (const [cx, top, half, base] of [[130, 120, 190, 380], [470, 70, 250, 390], [340, 150, 130, 380]]) {
    const p = peak(r, cx + between(r, -16, 16), top, half, base);
    body += path(p.lit, url("lit")) + path(p.dark, url("dark"));
  }
  for (let k = 0; k < 6; k++) { // cloud banks hiding the lower slopes
    body += ellipse(between(r, 0, WIDTH), between(r, 316, 360), between(r, 80, 170), between(r, 10, 20), "#fff2ee", {opacity: between(r, 0.55, 0.85)});
  }
  body += path(areaUnder(ridgeLine(r, {base: 392, amp: 60, octaves: [[3, 1], [7, 0.5], [15, 0.2]], step: 16})), url("slope"));
  body += path(areaUnder(ridgeLine(r, {base: 420, amp: 30, octaves: [[3, 1], [8, 0.4]], step: 16}), HEIGHT), url("snowfield"));
  let firs = "";
  for (const [x, y, w, h] of [[40, 400, 40, 90], [84, 410, 30, 60], [560, 404, 44, 100], [606, 412, 32, 66], [20, 420, 30, 48], [528, 414, 26, 50]]) firs += conifer(x, y, w, h, 5);
  body += path(firs, "#0b102c");
  // a small hut with one lit window
  const hx = 360;
  const hy = 392;
  body += rect(hx, hy - 14, 26, 14, "#1a1c3c") + path(`M${hx - 3} ${hy - 14}L${hx + 13} ${hy - 26}L${hx + 29} ${hy - 14}z`, "#e9eeff") + rect(hx + 8, hy - 10, 6, 6, "#ffcf6e");
  body += ellipse(hx + 11, hy - 7, 14, 12, "#ffcf6e", {opacity: 0.18});
  return {defs, body};
}

/**
 * Near-pure function (advances the generator). Draws boats and painted houses in a harbor.
 * Returns {defs, body}: SVG strings for the 640x420 picture.
 */
function harbor(r) {
  const horizon = 226;
  const defs = [
    lin("sky", [[0, "#4f9fd2"], [0.65, "#bfe4ee"], [1, "#ffe8bc"]]),
    rad("sun", [[0, "#fffbe8", 0.95], [0.2, "#fff0c0", 0.5], [1, "#fff0c0", 0]], 150, horizon - 20, 190),
    lin("water", [[0, "#8fd0dc"], [0.35, "#3e93b0"], [1, "#12506c"]]),
    el("g", {id: "sailboat"}, path("M-26 0H26Q20 11 8 11H-10Q-20 11-26 0z", "currentColor") + path("M0-2V-62L24-6z", "#fff6e2") + path("M-3-2V-50L-22-6z", "#f3d9b0") +
      path("M0-62V-70", "none", {stroke: "#4a3a34", "stroke-width": 1.5})),
    el("g", {id: "trawler"}, path("M-30 0H32L24 12H-22z", "currentColor") + rect(-8, -16, 18, 16, "#f2ecdc") + rect(-5, -12, 4, 5, "#2f5266") + rect(2, -12, 4, 5, "#2f5266") +
      rect(-10, -19, 22, 3, "#c8452f") + path("M-22 0V-28M-24-22H-4", "none", {stroke: "#4a3a34", "stroke-width": 1.6})),
  ].join("");
  let body = rect(0, 0, WIDTH, horizon + 2, url("sky")) + rect(0, 0, WIDTH, horizon + 2, url("sun")) + circle(150, horizon - 20, 16, "#fffdf0");
  body += ellipse(420, 60, 90, 8, "#fff", {opacity: 0.7}) + ellipse(230, 100, 60, 6, "#fff", {opacity: 0.55});
  body += path(areaUnder(ridgeLine(r, {base: horizon, amp: 46, octaves: [[3, 1], [8, 0.4]], step: 14}).filter(([x]) => x > 330), horizon + 1), "#6f9a86", {opacity: 0.9});
  // a lighthouse on the headland at the right
  const lx = 560;
  body += path(polygon([[lx - 70, horizon + 2], [lx - 40, horizon - 22], [lx + 40, horizon - 28], [lx + 70, horizon + 2]]), "#6d7f6a");
  body += path(polygon([[lx - 9, horizon - 24], [lx + 9, horizon - 24], [lx + 5, horizon - 96], [lx - 5, horizon - 96]]), "#f6f2ea");
  body += path(polygon([[lx - 7, horizon - 52], [lx + 7, horizon - 52], [lx + 6, horizon - 66], [lx - 6, horizon - 66]]), "#c8452f");
  body += rect(lx - 7, horizon - 104, 14, 8, "#ffd36e") + path(`M${lx - 9} ${horizon - 104}L${lx} ${horizon - 114}L${lx + 9} ${horizon - 104}z`, "#c8452f");
  // painted houses along the quay on the left
  const palette = ["#f2c14e", "#e4785a", "#f4ead0", "#78b0c8", "#e8a0a0", "#9cc48a", "#d98c4a"];
  let x = -6;
  while (x < 330) {
    const w = between(r, 26, 44);
    const h = between(r, 30, 60);
    const color = pick(r, palette);
    const y = horizon + 4;
    body += rect(x, y - h, w, h, color) + path(`M${num(x - 2)} ${num(y - h)}L${num(x + w / 2)} ${num(y - h - between(r, 10, 18))}L${num(x + w + 2)} ${num(y - h)}z`, "#b5472f");
    let windows = "";
    for (let wx = x + 5; wx < x + w - 6; wx += 10) for (let wy = y - h + 8; wy < y - 8; wy += 14) windows += `M${num(wx)} ${num(wy)}h5v7h-5z`;
    body += path(windows, "#3f4a5c", {opacity: 0.8});
    x += w + between(r, 0, 3);
  }
  body += rect(0, horizon, WIDTH, HEIGHT - horizon, url("water"));
  body += rect(0, horizon + 1, 340, 7, "#5a4a44", {opacity: 0.55});
  const boats = [[210, 262, 0.9, "#c8452f", "#sailboat"], [330, 300, 1.25, "#2f6a8c", "#sailboat"], [470, 268, 0.8, "#f2c14e", "#sailboat"], [90, 318, 1.5, "#d97b3a", "#trawler"], [520, 344, 1.35, "#3a7a5c", "#trawler"]];
  for (const [bx, by, s, color, shape] of boats) {
    body += el("use", {href: shape, transform: `translate(${bx} ${by + 4 * s}) scale(${s} ${-s})`, color, opacity: 0.28});
    body += el("use", {href: shape, transform: `translate(${bx} ${by}) scale(${s})`, color});
  }
  let ripples = "";
  for (let k = 0; k < 70; k++) {
    const y = horizon + 8 + r() ** 1.3 * 180;
    ripples += `M${num(r() * WIDTH)} ${num(y)}h${num(between(r, 6, 8 + (y - horizon) * 0.3))}`;
  }
  body += path(ripples, "none", {stroke: "#e4f6f8", "stroke-width": 1.2, opacity: 0.4});
  body += path("M0 392H640V420H0z", "#4a382f") + path("M0 392H640", "none", {stroke: "#6d5446", "stroke-width": 3});
  for (let px = 30; px < WIDTH; px += 90) body += rect(px, 380, 8, 20, "#33261f") + circle(px + 4, 380, 4.4, "#33261f");
  body += circle(404, 314, 3, "#e0402f") + circle(160, 282, 2.6, "#f2c14e") + birds(r, [[between(r, 240, 300), 70], [between(r, 330, 400), 96], [between(r, 420, 470), 60]], "#ffffff", 1.2);
  return {defs, body};
}

/**
 * Near-pure function (advances the generator). Draws terracotta roofs and a bell tower on a hillside.
 * Returns {defs, body}: SVG strings for the 640x420 picture.
 */
function oldTown(r) {
  const horizon = 205;
  const defs = [
    lin("sky", [[0, "#4a86c8"], [0.6, "#a8d0e8"], [1, "#ffdca8"]]),
    rad("sun", [[0, "#fffbe8", 0.9], [0.25, "#ffe0a0", 0.5], [1, "#ffe0a0", 0]], 90, 120, 240),
    lin("river", [[0, "#cfe3ea"], [1, "#6fa5c0"]]),
    lin("haze", [[0, "#bfe0ee", 0.7], [1, "#bfe0ee", 0]]),
    lin("lane", [[0, "#b09a86"], [1, "#6d5a4c"]]),
  ].join("");
  let body = rect(0, 0, WIDTH, HEIGHT, url("sky")) + rect(0, 0, WIDTH, HEIGHT, url("sun"));
  body += ellipse(380, 60, 100, 7, "#fff", {opacity: 0.6}) + ellipse(150, 90, 60, 5, "#fff", {opacity: 0.5}) + birds(r, [[260, 80], [300, 62], [330, 90], [560, 120]], "#3a3050");
  body += rect(0, horizon - 4, WIDTH, 34, url("river")); // the river behind the roofs
  body += path(areaUnder(ridgeLine(r, {base: horizon - 2, amp: 26, octaves: [[3, 1], [9, 0.4]], step: 12}).filter(([x]) => x > 420), horizon), "#8fa8b8");
  const walls = ["#f2d6a2", "#e8b07a", "#f4e4c1", "#d98c6c", "#e7c7c0", "#f0c8a0", "#b8d0d8", "#e9d58a"];
  const rows = [
    {base: 238, h: [26, 44], w: [30, 52], tone: 0.5, win: 0},
    {base: 268, h: [32, 52], w: [34, 56], tone: 0.34, win: 0},
    {base: 304, h: [38, 60], w: [36, 60], tone: 0.2, win: 1},
    {base: 346, h: [46, 70], w: [40, 66], tone: 0.08, win: 1},
    {base: 396, h: [54, 80], w: [44, 72], tone: 0, win: 2},
  ];
  const towerX = 440;
  rows.forEach((row, index) => {
    const wallPaths = {};
    let roofs = "";
    let windows = "";
    let x = -10 - between(r, 0, 20);
    while (x < WIDTH + 10) {
      const w = between(r, row.w[0], row.w[1]);
      const h = between(r, row.h[0], row.h[1]);
      const color = pick(r, walls);
      const top = row.base - h;
      wallPaths[color] = (wallPaths[color] || "") + `M${num(x)} ${row.base}V${num(top)}h${num(w)}V${row.base}z`;
      if (r() < 0.8) roofs += `M${num(x - 3)} ${num(top)}L${num(x + w * 0.5)} ${num(top - w * 0.26)}L${num(x + w + 3)} ${num(top)}z`;
      for (let wx = x + 6; wx < x + w - 8; wx += 16) for (let k = 0; k < row.win; k++) windows += `M${Math.round(wx)} ${Math.round(top + 9 + k * 17)}h6v9h-6z`;
      x += w + between(r, 0, 3);
    }
    for (const [color, d] of Object.entries(wallPaths)) body += path(d, mix(color, "#c4dce8", row.tone));
    body += path(roofs, mix("#c0502f", "#c4dce8", row.tone * 1.1)) + path(windows, "#4a3640", {opacity: 0.75});
    if (index === 1) { // the bell tower stands in the second row, in front of the first
      const t = row.base;
      body += rect(towerX - 22, t - 150, 44, 150, "#f1e2c0") + rect(towerX - 22, t - 150, 10, 150, "#dcc79a", {opacity: 0.8});
      body += path(`M${towerX - 12} ${t - 118}v-24a12 12 0 0 1 24 0v24z`, "#3a2c36");
      body += path(`M${towerX - 25} ${t - 150}L${towerX} ${t - 208}L${towerX + 25} ${t - 150}z`, "#c0502f") + rect(towerX - 1, t - 222, 2, 16, "#3a2c36");
      body += circle(towerX, t - 80, 9, "#fff8e4", {stroke: "#3a2c36", "stroke-width": 1.4}) + path(`M${towerX} ${t - 80}v-6M${towerX} ${t - 80}h5`, "none", {stroke: "#3a2c36", "stroke-width": 1.2});
      body += path(`M${towerX - 70} ${t - 28}a30 30 0 0 1 60 0z`, "#f6f0e2") + path(`M${towerX - 40} ${t - 58}v-8`, "none", {stroke: "#c0502f", "stroke-width": 2});
    }
    if (index < rows.length - 1) body += rect(0, row.base - 70, WIDTH, 74, url("haze"), {opacity: 0.35 + row.tone * 0.4});
  });
  body += path(areaUnder(ridgeLine(r, {base: 420, amp: 14, octaves: [[3, 1]], step: 40}), HEIGHT), url("lane"));
  body += rect(560, 330, 3, 70, "#2b2430") + path("M562 332h-20", "none", {stroke: "#2b2430", "stroke-width": 2}) + rect(536, 332, 11, 14, "#ffe29a");
  return {defs, body};
}

/**
 * Near-pure function (advances the generator). Draws a mirror-calm lake at dusk with a jetty.
 * Returns {defs, body}: SVG strings for the 640x420 picture.
 */
function lake(r) {
  const horizon = 232;
  const defs = [
    lin("sky", [[0, "#26325c"], [0.45, "#8a6fa8"], [0.8, "#f09a8a"], [1, "#ffd9a0"]]),
    rad("sun", [[0, "#fff4d0", 0.9], [0.3, "#ffc890", 0.45], [1, "#ffc890", 0]], 330, horizon - 40, 190),
    lin("water", [[0, "#c8789a", 0.35], [1, "#1a2548", 0.75]]),
    lin("mist", [[0, "#ffd9d0", 0], [0.5, "#ffd9d0", 0.55], [1, "#ffd9d0", 0]]),
  ].join("");
  const sceneDefs = el("clipPath", {id: "above"}, rect(0, 0, WIDTH, horizon)) + el("clipPath", {id: "below"}, rect(0, horizon, WIDTH, HEIGHT - horizon));
  let upper = rect(0, 0, WIDTH, horizon, url("sky")) + rect(0, 0, WIDTH, horizon, url("sun")) + stars(r, 30, 90, "#ffeedd") + circle(330, horizon - 44, 14, "#fff4d8");
  const ranges = [
    {base: 238, amp: 110, octaves: [[3, 1], [8, 0.5], [18, 0.2]], ridged: true, step: 10, color: "#a98ab8"},
    {base: 240, amp: 80, octaves: [[3, 1], [7, 0.5], [16, 0.2]], ridged: true, step: 12, color: "#7d6a9e"},
    {base: 240, amp: 50, octaves: [[3, 1], [8, 0.4]], ridged: false, step: 14, color: "#4e4a7a"},
  ];
  for (const range of ranges) upper += path(areaUnder(ridgeLine(r, range), horizon + 1), range.color);
  upper += rect(0, horizon - 40, WIDTH, 42, url("mist"), {opacity: 0.8});
  let pines = "";
  for (const [x, w, h] of [[24, 40, 120], [66, 30, 80], [112, 26, 56], [610, 44, 130], [566, 30, 84], [530, 24, 54], [150, 20, 34]]) pines += conifer(x, horizon + 2, w, h, 5);
  upper += path(pines, "#171c3a");
  upper += path(areaUnder([[0, horizon], [WIDTH, horizon]], horizon + 4), "#171c3a");
  const sceneId = "scene";
  const reflect = `translate(0 ${2 * horizon}) scale(1 -1)`;
  let body = group({"clip-path": url("above")}, el("use", {href: `#${sceneId}`})) +
    group({"clip-path": url("below")}, el("use", {href: `#${sceneId}`, transform: reflect, opacity: 0.8})) + rect(0, horizon, WIDTH, HEIGHT - horizon, url("water"));
  let ripples = "";
  for (let k = 0; k < 90; k++) {
    const y = horizon + 3 + r() ** 1.5 * (HEIGHT - horizon - 30);
    ripples += `M${num(r() * WIDTH)} ${num(y)}h${num(between(r, 8, 30 + (y - horizon) * 0.4))}`;
  }
  body += path(ripples, "none", {stroke: "#ffe6d8", "stroke-width": 1, opacity: 0.35});
  body += rect(0, horizon + 2, WIDTH, 24, url("mist"), {opacity: 0.5});
  // a wooden jetty with a canoe, and reeds and lily pads in the foreground
  body += path("M0 330H210L260 350H0z", "#3a2a2c") + path("M0 330H210", "none", {stroke: "#6a4a42", "stroke-width": 3});
  for (let x = 20; x < 220; x += 40) body += rect(x, 330, 5, 34, "#2a1d20");
  body += path("M250 372Q300 392 360 372Q320 384 250 372z", "#8a3a2a") + path("M250 372Q300 392 360 372", "none", {stroke: "#c8683f", "stroke-width": 2});
  let pads = "";
  for (let k = 0; k < 10; k++) pads += ellipse(between(r, 380, 640), between(r, 380, 412), between(r, 10, 20), between(r, 3, 6), "#3f7a4a", {opacity: 0.9});
  body += pads;
  let reeds = "";
  for (let k = 0; k < 14; k++) {
    const x = between(r, 440, 640);
    reeds += `M${num(x)} 420Q${num(x + between(r, -10, 10))} ${num(between(r, 350, 380))} ${num(x + between(r, -20, 20))} ${num(between(r, 320, 360))}`;
  }
  body += path(reeds, "none", {stroke: "#15201f", "stroke-width": 2.2, "stroke-linecap": "round"});
  return {defs: defs + sceneDefs + el("g", {id: sceneId}, upper), body};
}

/**
 * Near-pure function (advances the generator). Draws a pagoda on a rock against a red sun.
 * Returns {defs, body}: SVG strings for the 640x420 picture.
 */
function temple(r) {
  const defs = [
    lin("sky", [[0, "#2a1d4e"], [0.35, "#8c2f55"], [0.65, "#e5603f"], [1, "#ffbf72"]]),
    rad("sun", [[0, "#fff1c8", 1], [0.5, "#ffd69a", 0.9], [0.52, "#ffb870", 0.35], [1, "#ff9a5a", 0]], 320, 170, 230),
    lin("mist", [[0, "#ffb08a", 0], [1, "#ffb08a", 0.7]]),
    lin("rock", [[0, "#2a1428"], [1, "#12081a"]]),
  ].join("");
  let body = rect(0, 0, WIDTH, HEIGHT, url("sky")) + stars(r, 40, 100, "#ffe0c8") + rect(0, 0, WIDTH, HEIGHT, url("sun")) + circle(320, 170, 82, "#fff0cc");
  const ranges = [
    {base: 300, amp: 130, octaves: [[3, 1], [8, 0.5], [18, 0.2]], ridged: true, step: 10, color: "#c8506a"},
    {base: 320, amp: 110, octaves: [[3, 1], [7, 0.5], [16, 0.2]], ridged: true, step: 12, color: "#8c3a62"},
    {base: 350, amp: 90, octaves: [[2, 1], [6, 0.5], [14, 0.2]], ridged: true, step: 14, color: "#582d58"},
  ];
  for (const range of ranges) {
    body += path(areaUnder(ridgeLine(r, range)), range.color);
    body += rect(0, range.base - 60, WIDTH, 80, url("mist"), {opacity: 0.5});
  }
  // the rock and a five-tier pagoda
  const px = 320;
  body += path(polygon([[170, 420], [210, 360], [250, 346], [290, 330], [350, 328], [400, 342], [446, 360], [490, 420]]), url("rock"));
  const dark = "#1c0c20";
  let tower = "";
  const tiers = 5;
  for (let k = 0; k < tiers; k++) {
    const w = 78 - k * 11; // roof half-width
    const y = 318 - k * 38; // eave line
    tower += rect(px - w * 0.5, y - 34, w, 34, dark);
    tower += path(`M${px - w - 8} ${y - 8}Q${px - w * 0.55} ${y + 4} ${px - w * 0.3} ${y - 1}L${px} ${y - 22}L${px + w * 0.3} ${y - 1}Q${px + w * 0.55} ${y + 4} ${px + w + 8} ${y - 8}Q${px + w * 0.5} ${y + 8} ${px} ${y + 8}Q${px - w * 0.5} ${y + 8} ${px - w - 8} ${y - 8}z`, dark);
  }
  tower += rect(px - 1.6, 318 - tiers * 38 - 22, 3.2, 38, dark);
  tower += circle(px, 318 - tiers * 38 - 18, 4, dark);
  body += tower;
  let glow = "";
  for (let k = 0; k < tiers; k++) {
    const w = 78 - k * 11;
    const y = 318 - k * 38;
    glow += `M${num(px - 3)} ${y - 26}h6v14h-6z` + (w > 40 ? `M${num(px - w * 0.3)} ${y - 24}h5v10h-5zM${num(px + w * 0.3 - 5)} ${y - 24}h5v10h-5z` : "");
  }
  body += path(glow, "#ffcf6e");
  // twisted pines and stone lanterns on the rock
  let pines = "";
  for (const [x, y, s] of [[214, 362, 1], [430, 356, 1.1], [188, 384, 0.8]]) {
    pines += `M${x} ${y}q${num(8 * s)}-${num(30 * s)} ${num(-4 * s)}-${num(54 * s)}`;
  }
  body += path(pines, "none", {stroke: dark, "stroke-width": 4, "stroke-linecap": "round"});
  for (const [x, y, s] of [[214, 308, 1], [430, 300, 1.1], [188, 342, 0.8]]) {
    body += ellipse(x - 4 * s, y, 24 * s, 7 * s, dark) + ellipse(x + 16 * s, y + 12 * s, 18 * s, 6 * s, dark) + ellipse(x - 20 * s, y + 14 * s, 16 * s, 5 * s, dark);
  }
  let steps = "";
  for (let k = 0; k < 7; k++) steps += `M${num(300 - k * 5)} ${338 + k * 12}h${num(40 + k * 10)}v5h-${num(40 + k * 10)}z`;
  body += path(steps, "#6a3a4c", {opacity: 0.8});
  body += path(areaUnder(ridgeLine(r, {base: 420, amp: 36, octaves: [[3, 1], [8, 0.4]], step: 20}), HEIGHT), dark);
  let petals = "";
  for (let k = 0; k < 34; k++) petals += `M${num(r() * WIDTH)} ${num(r() * 400)}h0`;
  body += path(petals, "none", {stroke: "#ffc0cf", "stroke-width": 3.2, "stroke-linecap": "round", opacity: 0.75});
  body += birds(r, [[120, 90], [150, 70], [520, 110], [480, 84]], "#ffe8d0", 1.4);
  return {defs, body};
}

const SCENES = {
  "sunset-sea": sunsetSea, mountains, "city-night": cityNight, forest, desert, "snow-peaks": snowPeaks, harbor, "old-town": oldTown, lake, temple,
};

/**
 * Pure function. Returns a `data:image/svg+xml` URL of an original 640x420 picture. The same kind and seed always
 * give the same picture; another seed moves the sun, reshuffles the ridges and changes small details.
 *
 * @param {string} kind one of SCENE_KINDS
 * @param {number} [seed=1] any integer
 * @returns {string} a data URL, under 12 KB, with no double quote, `#`, `<` or `>` in it
 *
 * @example sceneDataUrl("mountains", 3).startsWith("data:image/svg+xml;utf8,%3Csvg") // true
 * @example sceneDataUrl("lake") === sceneDataUrl("lake", 1) // true
 * @example sceneDataUrl("moon") // throws Error: Unknown scene kind "moon"
 */
export function sceneDataUrl(kind, seed = 1) {
  const draw = SCENES[kind];
  if (!draw) throw new Error(`Unknown scene kind "${kind}". Known kinds: ${SCENE_KINDS.join(", ")}`);
  const {defs, body} = draw(makeRng(seed * 7919 + 13));
  return DATA_URL_PREFIX + encodeSvg(svgDocument(defs, body));
}
