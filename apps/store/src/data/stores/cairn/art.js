/**
 * Cairn & Crest Outfitters: procedural 2D product art (SVG markup, viewBox 0 0 800 800).
 * Alpine palette (glacier teal, granite, moss, ember orange, stone fog). Key light from the top left.
 * Every kind draws four views: 0 Front, 1 Angle, 2 Detail, 3 In use (a full scene with its own background).
 * Products in views 0..2 stand on the studio floor at FLOOR_Y.
 */
import {shade, mix, linear, radial, softShadow, studio, esc, n} from "../../../art/kit.js";

const PALETTE = {teal: "#2f6f6a", glacier: "#5fa8a0", granite: "#4a4f55", charcoal: "#2b2f33", moss: "#5a6b3c", ember: "#e0703a", fog: "#dfe3e2", stone: "#d9d3c4", steel: "#b7bec2", gold: "#d9a441", warm: "#ffc978"};
/** Where every studio product touches the floor (views 0..2). */
const FLOOR_Y = 690;
/** Horizontal centre of a shot. */
const CX = 400;
/** Size of a product shot. */
const SIZE = 800;

// ---------------------------------------------------------------- geometry helpers

/**
 * Pure function. A closed SVG path through polygon points with rounded corners (quadratic corners, each corner cut
 * back by its radius, at most half of each edge).
 *
 * Args:
 *     points ([number, number][]): Polygon corners
 *     radius (number|number[]): Corner radius, or one per corner
 *
 * Returns:
 *     string: SVG path data
 *
 * Examples:
 *     roundedPath([[0, 0], [10, 0], [10, 10], [0, 10]], 2)
 *     // "M0 2Q0 0 2 0L8 0Q10 0 10 2L10 8Q10 10 8 10L2 10Q0 10 0 8Z"
 */
export function roundedPath(points, radius) {
  const count = points.length;
  const cut = (p, q, r) => {
    const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1, t = Math.min(r, len / 2) / len;
    return [n(p[0] + dx * t), n(p[1] + dy * t)];
  };
  let d = "";
  points.forEach((point, i) => {
    const r = Array.isArray(radius) ? radius[i] : radius;
    const a = cut(point, points[(i - 1 + count) % count], r), b = cut(point, points[(i + 1) % count], r);
    d += `${i ? "L" : "M"}${a[0]} ${a[1]}Q${n(point[0])} ${n(point[1])} ${b[0]} ${b[1]}`;
  });
  return d + "Z";
}

/**
 * Pure function. A smooth Catmull-Rom curve through points, as cubic Bezier SVG path data.
 *
 * Args:
 *     points ([number, number][]): Points the curve passes through
 *     closed (boolean): Close the loop
 *
 * Returns:
 *     string: SVG path data
 *
 * Examples:
 *     smoothPath([[0, 0], [6, 6], [12, 0]])
 *     // "M0 0C1 1 4 6 6 6C8 6 11 1 12 0"
 */
export function smoothPath(points, closed = false) {
  const count = points.length;
  const at = i => closed ? points[(i + count) % count] : points[Math.max(0, Math.min(count - 1, i))];
  let d = `M${n(points[0][0])} ${n(points[0][1])}`;
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${n(p1[0] + (p2[0] - p0[0]) / 6)} ${n(p1[1] + (p2[1] - p0[1]) / 6)} ${n(p2[0] - (p3[0] - p1[0]) / 6)} ${n(p2[1] - (p3[1] - p1[1]) / 6)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return closed ? d + "Z" : d;
}

/**
 * Pure function. SVG transform that scales a path about a point (used for inset stitch lines and puffy outlines).
 *
 * Examples:
 *     scaleAbout(400, 300, 0.9)  // "translate(400 300) scale(0.9) translate(-400 -300)"
 */
export function scaleAbout(x, y, s, sy = s) {
  return `translate(${n(x)} ${n(y)}) scale(${n(s)}${sy === s ? "" : " " + n(sy)}) translate(${n(-x)} ${n(-y)})`;
}

/**
 * Pure function. Wrap studio-positioned product markup (drawn around (CX, FLOOR_Y)) so that point lands at (x, y),
 * scaled by s and rotated by deg.
 *
 * Examples:
 *     place("<g/>", 400, 690, 1)  // '<g transform="translate(0 0) rotate(0 400 690) scale(1)"><g/></g>'
 */
export function place(markup, x, y, s, deg = 0) {
  return `<g transform="translate(${n(x - CX * s)} ${n(y - FLOOR_Y * s)}) rotate(${deg} ${n(CX * s)} ${n(FLOOR_Y * s)}) scale(${n(s)})">${markup}</g>`;
}

// ---------------------------------------------------------------- material helpers

/**
 * Pure function. Defs shared by every drawing of one SVG: key-light sheen, right/bottom falloff, fabric textures.
 * Textures: rip (ripstop grid), mesh (stretch mesh), dots (powder coat), fleece (pile), brush (brushed metal).
 *
 * Examples:
 *     commonDefs("p1-0")  // '<defs><radialGradient id="p1-0-sheen" …</defs>'
 */
export function commonDefs(uid) {
  const pattern = (name, w, h, body, extra = "") => `<pattern id="${uid}-${name}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"${extra}>${body}</pattern>`;
  return `<defs>${radial(`${uid}-sheen`, [[0, "#ffffff", 0.42], [0.55, "#ffffff", 0.08], [1, "#ffffff", 0]], 0.28, 0.18, 0.75)}` +
    linear(`${uid}-rim`, [[0, "#000", 0], [0.55, "#000", 0], [1, "#000", 0.34]], 0.1, 0, 0.9, 1) +
    pattern("rip", 16, 16, `<path d="M0 .5H16M.5 0V16" stroke="#fff" stroke-opacity=".08" fill="none"/><path d="M0 8.5H16M8.5 0V16" stroke="#000" stroke-opacity=".05" fill="none"/>`) +
    pattern("mesh", 9, 9, `<rect width="9" height="9" fill="#000" opacity=".34"/><path d="M0 0H9V9" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="2.2"/>`, ` patternTransform="rotate(45)"`) +
    pattern("dots", 7, 7, `<circle cx="1.5" cy="1.5" r=".8" fill="#fff" opacity=".1"/><circle cx="5" cy="4.5" r=".8" fill="#000" opacity=".1"/>`) +
    pattern("fleece", 12, 12, `<circle cx="3" cy="3" r="2.4" fill="#fff" opacity=".09"/><circle cx="9" cy="8" r="2.6" fill="#000" opacity=".09"/><circle cx="9" cy="2" r="1.4" fill="#fff" opacity=".06"/><circle cx="3" cy="10" r="1.5" fill="#000" opacity=".06"/>`) +
    pattern("brush", 60, 3, `<path d="M0 1H60" stroke="#fff" stroke-opacity=".16"/><path d="M10 2.5H44" stroke="#000" stroke-opacity=".08"/>`) +
    `</defs>`;
}

/**
 * Pure function. A lit fabric/plastic surface: diagonal key-light gradient, texture overlay, sheen, edge falloff and
 * a thin dark outline. Gradient id is `${uid}-${key}` (key must be unique in the SVG).
 *
 * Args:
 *     uid (string): SVG id prefix
 *     key (string): Unique name of this surface
 *     d (string): Path data
 *     colour (string): Base colour
 *     opts: {hi, lo: light/dark shade amounts, texture: pattern name or "", sheen: 0..1, outline: 0..1}
 *
 * Examples:
 *     lit("p1-0", "body", "M0 0H10V10Z", "#2f6f6a")  // '<defs><linearGradient id="p1-0-body" …/><path …/>…'
 */
export function lit(uid, key, d, colour, {hi = 0.24, lo = -0.34, texture = "rip", sheen = 1, outline = 0.4} = {}) {
  const fill = linear(`${uid}-${key}`, [[0, shade(colour, hi)], [0.5, colour], [1, shade(colour, lo)]], 0, 0, 0.75, 1);
  return `<defs>${fill}</defs><path d="${d}" fill="url(#${uid}-${key})"/>` +
    (texture ? `<path d="${d}" fill="url(#${uid}-${texture})"/>` : "") +
    (sheen ? `<path d="${d}" fill="url(#${uid}-sheen)" opacity="${sheen}"/>` : "") +
    `<path d="${d}" fill="url(#${uid}-rim)"/>` +
    (outline ? `<path d="${d}" fill="none" stroke="${shade(colour, -0.6)}" stroke-width="1.6" opacity="${outline}"/>` : "");
}

/**
 * Pure function. A horizontal cylinder gradient (lit from the left) for bottles, canisters and metal parts.
 * gloss adds a sharp specular stripe.
 *
 * Examples:
 *     cylinder("p1-0-can", "#d9a441")  // '<linearGradient id="p1-0-can" x1="0" y1="0" x2="1" y2="0">…'
 */
export function cylinder(id, colour, gloss = false) {
  const stops = gloss
    ? [[0, shade(colour, -0.45)], [0.1, shade(colour, 0.1)], [0.17, shade(colour, 0.75)], [0.22, shade(colour, 0.2)], [0.5, colour], [0.84, shade(colour, -0.3)], [0.9, shade(colour, 0.12)], [1, shade(colour, -0.5)]]
    : [[0, shade(colour, -0.32)], [0.16, shade(colour, 0.3)], [0.32, shade(colour, 0.1)], [0.62, shade(colour, -0.12)], [0.9, shade(colour, -0.34)], [1, shade(colour, -0.2)]];
  return linear(id, stops, 0, 0, 1, 0);
}

/**
 * Pure function. A dashed stitch line along path data (darker thread on the given fabric colour).
 *
 * Examples:
 *     stitch("M0 0H100", "#2f6f6a")  // '<path d="M0 0H100" fill="none" stroke="#132c2a" … stroke-dasharray="6 4.5"/>'
 */
export function stitch(d, colour, {width = 1.8, opacity = 0.6, dash = "6 4.5", attrs = ""} = {}) {
  return `<path d="${d}" fill="none" stroke="${shade(colour, -0.6)}" stroke-width="${width}" stroke-dasharray="${dash}" stroke-linecap="round" opacity="${opacity}"${attrs}/>`;
}

/**
 * Pure function. Woven webbing strap along path data: base stroke, lighter weave, dark edges.
 *
 * Examples:
 *     webbing("M0 0H100", "#2b2f33", 14)  // '<path d="M0 0H100" … stroke-width="14"/>…'
 */
export function webbing(d, colour, width) {
  return `<path d="${d}" fill="none" stroke="${shade(colour, -0.35)}" stroke-width="${n(width + 2)}" stroke-linecap="butt"/>` +
    `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${n(width)}" stroke-linecap="butt"/>` +
    `<path d="${d}" fill="none" stroke="${shade(colour, 0.25)}" stroke-width="${n(width * 0.6)}" stroke-dasharray="1.5 2.5" opacity=".55"/>`;
}

/**
 * Pure function. A small side-release buckle (matte charcoal plastic) centred at (x, y), rotated deg.
 *
 * Examples:
 *     buckle(100, 100, 30)  // '<g transform="translate(100 100) rotate(0)">…</g>'
 */
export function buckle(x, y, w, deg = 0, colour = PALETTE.charcoal) {
  const h = w * 0.62;
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(deg)})"><rect x="${n(-w / 2)}" y="${n(-h / 2)}" width="${n(w)}" height="${n(h)}" rx="${n(h * 0.3)}" fill="${colour}"/>` +
    `<rect x="${n(-w / 2)}" y="${n(-h / 2)}" width="${n(w)}" height="${n(h * 0.42)}" rx="${n(h * 0.25)}" fill="#fff" opacity=".16"/>` +
    `<rect x="${n(-w * 0.1)}" y="${n(-h * 0.32)}" width="${n(w * 0.2)}" height="${n(h * 0.64)}" rx="${n(w * 0.05)}" fill="#000" opacity=".45"/></g>`;
}

/**
 * Pure function. A zip: dark tape with teeth along path data.
 *
 * Examples:
 *     zipLine("M0 0H100")  // '<path d="M0 0H100" … stroke-width="7"/>…'
 */
export function zipLine(d, width = 7, tape = "#1f2326") {
  return `<path d="${d}" fill="none" stroke="${tape}" stroke-width="${width}" stroke-linecap="round" opacity=".9"/>` +
    `<path d="${d}" fill="none" stroke="#9aa2a6" stroke-width="${n(width * 0.45)}" stroke-dasharray="1.4 1.6"/>`;
}

/**
 * Pure function. A zip puller: metal slider plus a coloured pull tab hanging at angle deg, anchored at (x, y).
 *
 * Examples:
 *     puller(50, 50, "#e0703a")  // '<g transform="translate(50 50) rotate(0)">…</g>'
 */
export function puller(x, y, colour, deg = 0, s = 1) {
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(deg)}) scale(${n(s)})"><rect x="-6" y="-5" width="12" height="12" rx="3" fill="#8d969b"/><rect x="-6" y="-5" width="5" height="12" rx="2" fill="#fff" opacity=".35"/>` +
    `<path d="M-5 6h10l3 22a5 5 0 0 1-5 5h-6a5 5 0 0 1-5-5z" fill="${colour}"/><path d="M-5 6h4l-1 27h-1a5 5 0 0 1-5-5z" fill="#fff" opacity=".25"/><circle cx="0" cy="26" r="2.2" fill="#000" opacity=".35"/></g>`;
}

/**
 * Pure function. The Cairn & Crest mark: three stacked rounded stones, centred at (x, y), height h.
 *
 * Examples:
 *     cairnMark(60, 60, 40, "#e0703a")  // '<g fill="#e0703a"><ellipse …/>…</g>'
 */
export function cairnMark(x, y, h, colour) {
  const u = h / 10;
  return `<g fill="${colour}"><ellipse cx="${n(x)}" cy="${n(y + 3.2 * u)}" rx="${n(4.6 * u)}" ry="${n(1.8 * u)}"/><ellipse cx="${n(x - 0.4 * u)}" cy="${n(y)}" rx="${n(3.4 * u)}" ry="${n(1.4 * u)}"/><ellipse cx="${n(x + 0.2 * u)}" cy="${n(y - 2.7 * u)}" rx="${n(2.2 * u)}" ry="${n(1.2 * u)}"/><ellipse cx="${n(x)}" cy="${n(y - 4.6 * u)}" rx="${n(1.2 * u)}" ry="${n(0.7 * u)}"/></g>`;
}

/**
 * Pure function. A contact shadow under an object: a wide soft one plus a tight dark one.
 *
 * Examples:
 *     contact("p1-0", 400, 200)  // '<defs><filter id="p1-0-cw-shadow" …'
 */
export function contact(uid, cx, rx, y = FLOOR_Y, strength = 1) {
  return softShadow(`${uid}-cw`, cx, y + 4, rx * 1.08, rx * 0.11, 0.26 * strength) + softShadow(`${uid}-ct`, cx, y, rx * 0.86, rx * 0.035, 0.5 * strength);
}

/**
 * Pure function. A blurred drop shadow of a path (for flat-lay shots), offset down-right away from the key light.
 *
 * Examples:
 *     dropShadow("p1-0", "M0 0H10V10Z")  // '<defs><filter id="p1-0-drop" …'
 */
export function dropShadow(uid, d, blur = 14, dx = 12, dy = 18, opacity = 0.3) {
  return `<defs><filter id="${uid}-drop" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${blur}"/></filter></defs>` +
    `<path d="${d}" transform="translate(${dx} ${dy})" fill="#000" opacity="${opacity}" filter="url(#${uid}-drop)"/>`;
}

// ---------------------------------------------------------------- scene helpers

/** Sky, mountain and light colours of the times of day used by the "In use" scenes. */
const TIMES = {
  day: {sky: ["#6f9fb8", "#a9c9d2", "#e2ebe4"], far: "#9fb4c0", mid: "#6e8790", near: "#53684f", light: "#fff4dc", sun: "#fffbe8"},
  golden: {sky: ["#56708f", "#d9a77c", "#f6d49a"], far: "#a8a2b4", mid: "#76758c", near: "#3f4a46", light: "#ffd59a", sun: "#fff0c4"},
  dusk: {sky: ["#1d2744", "#5e4a6e", "#e0865a"], far: "#64587a", mid: "#3d3b58", near: "#22252f", light: "#ffb36b", sun: "#ffc98a"},
  dawn: {sky: ["#58698a", "#d4a3a0", "#f7d7ad"], far: "#a7a6bd", mid: "#717a94", near: "#414b4b", light: "#ffdcb0", sun: "#fff1d6"},
  night: {sky: ["#060b15", "#0f1c2e", "#1c3044"], far: "#1d2c3d", mid: "#142131", near: "#0b121b", light: "#9fb8d6", sun: "#dfe8f5"},
};

/**
 * Near-pure function (advances rng). Points of a jagged mountain ridge from x=-40 to 840 around baseline y.
 *
 * Args:
 *     rng (() => number): Seeded random
 *     y (number): Mean ridge height (SVG y)
 *     amp (number): Peak height above y
 *     peaks (number): Number of peaks across the width
 *
 * Returns:
 *     [number, number][]: Ridge points; peaks are the even entries
 *
 * Examples:
 *     ridgePoints(seeded(1), 400, 120, 3).length  // 9
 */
export function ridgePoints(rng, y, amp, peaks, x0 = -40, x1 = 840) {
  const count = peaks * 2 + 1, step = (x1 - x0) / (count - 1);
  return Array.from({length: count}, (_, i) => [x0 + step * i + (i && i < count - 1 ? (rng() - 0.5) * step * 0.7 : 0),
    i % 2 ? y + amp * (0.05 + rng() * 0.3) : y - amp * (0.55 + rng() * 0.45)]);
}

/**
 * Pure function. A mountain range from ridge points: hazy gradient body, sunlit left faces, optional snow caps.
 *
 * Examples:
 *     mountainRange("p1-3", "far", [[0, 300], [100, 200], [200, 300]], "#9fb4c0", "#e2ebe4", 800)  // '<defs>…'
 */
export function mountainRange(uid, key, points, colour, haze, bottom, {snow = 0, facet = 0.22} = {}) {
  const d = `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}L${points.at(-1)[0]} ${bottom}L${points[0][0]} ${bottom}Z`;
  let s = `<defs>${linear(`${uid}-${key}`, [[0, colour], [1, haze]])}</defs><path d="${d}" fill="url(#${uid}-${key})"/>`;
  for (let i = 2; i < points.length - 1; i += 2) {
    const [px, py] = points[i], [lx, ly] = points[i - 1], depth = Math.min(bottom, py + (bottom - py) * 0.75);
    s += `<path d="M${n(px)} ${n(py)}L${n(lx)} ${n(ly)}L${n(lx + (px - lx) * 0.5)} ${n(depth)}L${n(px + 6)} ${n(depth)}Z" fill="#fff" opacity="${facet}"/>`;
    if (snow) {
      const [rx, ry] = points[i + 1], t = snow;
      s += `<path d="M${n(px)} ${n(py)}L${n(px + (rx - px) * t)} ${n(py + (ry - py) * t)}L${n(px + (rx - px) * t * 0.5)} ${n(py + (ry - py) * t * 0.75)}L${n(px)} ${n(py + (ly - py) * t * 0.9)}L${n(px + (lx - px) * t * 0.6)} ${n(py + (ly - py) * t * 0.7)}L${n(px + (lx - px) * t)} ${n(py + (ly - py) * t)}Z" fill="#fff" opacity=".82"/>`;
    }
  }
  return s;
}

/**
 * Near-pure function (advances rng). A full landscape background for an "In use" scene: sky, sun glow, stars at
 * night, three mountain ranges. Everything above `horizon`; draw the ground on top of it.
 *
 * Examples:
 *     landscape("p1-3", seeded(1), "dusk", {horizon: 520})  // '<defs>…</defs><rect …/>…'
 */
export function landscape(uid, rng, time, {horizon = 520, sunX = 600, sunY = 420, stars = 0, snow = 0.22} = {}) {
  const t = TIMES[time];
  let s = `<defs>${linear(`${uid}-sky`, [[0, t.sky[0]], [0.62, t.sky[1]], [1, t.sky[2]]])}${radial(`${uid}-sun`, [[0, t.sun, 0.95], [0.12, t.sun, 0.5], [1, t.sun, 0]], 0.5, 0.5, 0.5)}</defs>` +
    `<rect width="${SIZE}" height="${SIZE}" fill="url(#${uid}-sky)"/><circle cx="${sunX}" cy="${sunY}" r="330" fill="url(#${uid}-sun)"/>`;
  for (let i = 0; i < stars; i++) s += `<circle cx="${n(rng() * SIZE)}" cy="${n(rng() * horizon * 0.75)}" r="${n(0.6 + rng() * 1.3)}" fill="#fff" opacity="${n(0.35 + rng() * 0.6)}"/>`;
  s += mountainRange(uid, "far", ridgePoints(rng, horizon - 150, 150, 3), t.far, t.sky[2], horizon + 40, {snow, facet: 0.16});
  s += mountainRange(uid, "mid", ridgePoints(rng, horizon - 60, 90, 4), t.mid, mix(t.mid, t.sky[2], 0.45), horizon + 60, {snow: snow * 0.6, facet: 0.12});
  s += mountainRange(uid, "near", ridgePoints(rng, horizon + 10, 50, 3), t.near, mix(t.near, t.mid, 0.4), SIZE, {facet: 0.07});
  return s;
}

/**
 * Near-pure function (advances rng). A boulder: an irregular lit stone sitting on y, with a contact shadow.
 *
 * Examples:
 *     rock("p1-3", "r1", seeded(2), 300, 700, 260, 120, "#6b7176")  // '<defs>…'
 */
export function rock(uid, key, rng, cx, y, w, h, colour) {
  const pts = [[cx - w / 2, y], [cx - w * 0.47, y - h * (0.45 + rng() * 0.2)], [cx - w * 0.25, y - h * (0.9 + rng() * 0.1)], [cx + w * (0.05 + rng() * 0.1), y - h],
    [cx + w * 0.35, y - h * (0.75 + rng() * 0.15)], [cx + w / 2, y - h * (0.3 + rng() * 0.2)], [cx + w * 0.45, y]];
  const d = roundedPath(pts, w * 0.12), ridgeX = cx + w * (0.02 + rng() * 0.12), crackX = cx + w * (rng() - 0.5) * 0.5;
  return softShadow(`${uid}-${key}s`, cx + w * 0.05, y, w * 0.55, h * 0.1, 0.45) + lit(uid, key, d, colour, {hi: 0.3, lo: -0.45, texture: "dots", outline: 0.2}) +
    `<defs><clipPath id="${uid}-${key}c"><path d="${d}"/></clipPath></defs><g clip-path="url(#${uid}-${key}c)">` +
    `<path d="M${n(cx - w)} ${n(y - h * 1.2)}H${n(ridgeX + w * 0.1)}L${n(ridgeX - w * 0.05)} ${n(y - h * 0.55)}L${n(cx - w * 0.6)} ${n(y - h * 0.35)}Z" fill="#fff" opacity=".13"/>` +
    `<path d="M${n(ridgeX + w * 0.1)} ${n(y - h * 1.2)}L${n(ridgeX - w * 0.05)} ${n(y - h * 0.55)}L${n(ridgeX + w * 0.05)} ${n(y + 10)}H${n(cx + w)}V${n(y - h * 1.2)}Z" fill="#000" opacity=".14"/>` +
    `<path d="M${n(cx - w)} ${n(y - h * 0.18)}Q${n(cx)} ${n(y - h * 0.3)} ${n(cx + w)} ${n(y - h * 0.1)}V${n(y + 10)}H${n(cx - w)}Z" fill="#000" opacity=".18"/>` +
    `<path d="M${n(crackX)} ${n(y - h * 0.95)}l${n(w * 0.04)} ${n(h * 0.25)}l${n(-w * 0.03)} ${n(h * 0.2)}l${n(w * 0.05)} ${n(h * 0.3)}" fill="none" stroke="#000" stroke-width="2" opacity=".3"/>` +
    `<circle cx="${n(cx - w * 0.2)}" cy="${n(y - h * 0.7)}" r="${n(h * 0.05)}" fill="#c9c46a" opacity=".35"/><circle cx="${n(cx - w * 0.15)}" cy="${n(y - h * 0.62)}" r="${n(h * 0.03)}" fill="#c9c46a" opacity=".3"/></g>`;
}

/**
 * Near-pure function (advances rng). Grass tufts: short curved blades in a band.
 *
 * Examples:
 *     tufts(seeded(1), 3, 0, 800, 700, 780, "#53684f")  // '<path d="M…" …/>'
 */
export function tufts(rng, count, x0, x1, y0, y1, colour) {
  let d = "";
  for (let i = 0; i < count; i++) {
    const x = x0 + rng() * (x1 - x0), y = y0 + rng() * (y1 - y0), h = 10 + rng() * 22;
    for (let b = -2; b <= 2; b++) d += `M${n(x + b * 3)} ${n(y)}q${n(b * 2)} ${n(-h * 0.6)} ${n(b * 5 + (rng() - 0.5) * 6)} ${n(-h)}`;
  }
  return `<path d="${d}" fill="none" stroke="${colour}" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>`;
}

/**
 * Pure function. A coloured light wash over a whole scene (radial, from a light source).
 *
 * Examples:
 *     lightWash("p1-3", "fire", 600, 600, "#ffb36b", 0.5)  // '<defs>…</defs><rect …/>'
 */
export function lightWash(uid, key, cx, cy, colour, opacity, r = 0.6) {
  return `<defs>${radial(`${uid}-${key}`, [[0, colour, opacity], [1, colour, 0]], cx / SIZE, cy / SIZE, r)}</defs><rect width="${SIZE}" height="${SIZE}" fill="url(#${uid}-${key})"/>`;
}

/**
 * Pure function. A darkening vignette around the frame edges (photographic falloff).
 *
 * Examples:
 *     vignette("p1-3", 0.4)  // '<defs>…</defs><rect …/>'
 */
export function vignette(uid, strength = 0.35) {
  return `<defs>${radial(`${uid}-vig`, [[0.55, "#000", 0], [1, "#000", strength]], 0.5, 0.5, 0.75)}</defs><rect width="${SIZE}" height="${SIZE}" fill="url(#${uid}-vig)"/>`;
}

/**
 * Pure function. A ground plane from y down to the frame bottom, with a gently curved horizon.
 *
 * Examples:
 *     groundPlane("p1-3", "g", 560, "#53684f", "#2f3b2c")  // '<defs>…</defs><path …/>'
 */
export function groundPlane(uid, key, y, top, bottom, bulge = -14) {
  return `<defs>${linear(`${uid}-${key}`, [[0, top], [1, bottom]])}</defs><path d="M-10 ${y}Q400 ${y + bulge} 810 ${y + 6}V810H-10Z" fill="url(#${uid}-${key})"/>`;
}

// ---------------------------------------------------------------- backpack

/**
 * Pure function. Backpack proportions from params: width by style, body height scaled by params.height.
 *
 * Examples:
 *     packGeometry({style: "trek", height: 1}).W  // 336
 */
export function packGeometry(p) {
  const W = {day: 320, trek: 336, expedition: 350}[p.style] ?? 336;
  const bodyH = (p.style === "day" ? 430 : 450) * p.height, bottom = FLOOR_Y - 4, top = bottom - bodyH;
  return {W, bodyH, bottom, top, L: CX - W / 2, R: CX + W / 2};
}

/**
 * Near-pure function (advances ctx.rng in scenes only). Backpack: front, side profile, buckle close-up, trail scene.
 */
function drawBackpack(p, ctx) {
  return [packFront, packSide, packDetail, packScene][ctx.view](p, ctx);
}

/** Pure function. Backpack front view (see drawBackpack). Example: packFront(kinds.backpack.defaults, ctx) // '<…>' */
function packFront(p, ctx) {
  const {uid} = ctx, {W, bodyH, bottom, top, L, R} = packGeometry(p);
  const body = roundedPath([[L, bottom], [R, bottom], [R + 12, bottom - bodyH * 0.5], [R - 14, top], [L + 14, top], [L - 12, bottom - bodyH * 0.5]],
    [60, 60, 260, p.style === "day" ? W * 0.45 : 46, p.style === "day" ? W * 0.45 : 46, 260]);
  const hasLid = p.lid && p.lid !== "false";
  let s = contact(uid, CX, W * 0.62);
  if (p.style !== "day") {
    const wing = p.style === "expedition" ? 78 : 46, y = bottom - bodyH * 0.2;
    for (const side of [-1, 1]) {
      const edge = side < 0 ? L - wing : R + wing, root = side < 0 ? L + 30 : R - 30;
      const pad = mix(p.trim, PALETTE.granite, 0.45), wingD = roundedPath([[root, y - 46], [edge, y - 22], [edge + side * 4, y + 18], [root, y + 44]], [10, 18, 18, 10]);
      s += webbing(`M${edge - side * 10} ${y - 2}h${side * 34}`, p.trim, 14) + (side < 0 ? buckle(edge + side * 26, y - 2, 30, 0) : "");
      s += lit(uid, `wing${side}`, wingD, pad, {texture: "mesh", sheen: 0.7, outline: 0.6}) + stitch(wingD, pad, {attrs: ` transform="${scaleAbout((root + edge) / 2, y, 0.9, 0.8)}"`});
    }
  }
  s += `<defs><clipPath id="${uid}-pk"><path d="${body}"/></clipPath></defs>`;
  s += lit(uid, "body", body, p.colour);
  s += `<g clip-path="url(#${uid}-pk)"><rect x="${L - 20}" y="${n(bottom - bodyH * 0.14)}" width="${W + 40}" height="${n(bodyH * 0.16)}" fill="${p.trim}"/>` +
    `<rect x="${L - 20}" y="${n(bottom - bodyH * 0.14)}" width="${W + 40}" height="${n(bodyH * 0.16)}" fill="url(#${uid}-rim)"/>` +
    stitch(`M${L} ${n(bottom - bodyH * 0.14 + 5)}H${R}`, p.trim, {opacity: 0.8}) + `</g>`;
  s += stitch(body, p.colour, {attrs: ` transform="${scaleAbout(CX, bottom - bodyH / 2, 0.955, 0.97)}"`});
  for (const t of [0.3, 0.58]) {
    const y = top + bodyH * t;
    s += webbing(`M${n(L - 16)} ${n(y + 8)}L${n(L + 44)} ${n(y)}`, p.accent, 12) + buckle(L + 46, y, 26, -8);
    s += webbing(`M${n(R + 16)} ${n(y + 8)}L${n(R - 44)} ${n(y)}`, p.accent, 12) + buckle(R - 46, y, 26, 8);
  }
  if (p.style === "day") {
    s += `<defs><clipPath id="${uid}-dz"><rect x="0" y="0" width="800" height="${n(bottom - bodyH * 0.24)}"/></clipPath></defs>` +
      `<g clip-path="url(#${uid}-dz)">${zipLine(body, 6).replace(/<path /g, `<path transform="${scaleAbout(CX, bottom, 0.86, 0.93)}" `)}</g>` +
      puller(R - 50, top + 58, p.accent, -30) + puller(R - 30, top + 82, p.accent, -20);
  }
  const px0 = CX - W * 0.34, px1 = CX + W * 0.34, py0 = top + bodyH * (p.style === "day" ? 0.46 : 0.4), py1 = bottom - bodyH * 0.18;
  if (p.frontPanel === "shove") {
    const d = roundedPath([[px0, py0 + 10], [CX, py0 + 22], [px1, py0 + 10], [px1 + 6, py1], [px0 - 6, py1]], [8, 60, 8, 34, 34]);
    s += lit(uid, "meshpocket", d, p.trim, {texture: "mesh", sheen: 0.6}) + `<path d="M${px0} ${py0 + 10}Q${CX} ${py0 + 34} ${px1} ${py0 + 10}" fill="none" stroke="${p.accent}" stroke-width="8" stroke-linecap="round"/>`;
  } else if (p.frontPanel === "bungee") {
    const ys = [0, 1, 2, 3].map(i => py0 + (py1 - py0) * (0.06 + i * 0.29));
    let cord = `M${px0 + 8} ${n(ys[0])}`;
    ys.slice(1).forEach((y, i) => { cord += `L${i % 2 ? px0 + 8 : px1 - 8} ${n(y)}`; });
    let cord2 = `M${px1 - 8} ${n(ys[0])}`;
    ys.slice(1).forEach((y, i) => { cord2 += `L${i % 2 ? px1 - 8 : px0 + 8} ${n(y)}`; });
    for (const y of ys) for (const x of [px0 + 8, px1 - 8]) s += `<rect x="${x - 7}" y="${n(y - 6)}" width="14" height="12" rx="4" fill="${p.trim}"/>`;
    s += `<path d="${cord} ${cord2}" fill="none" stroke="#000" stroke-width="7" opacity=".25" transform="translate(3 4)" stroke-linejoin="round"/>` +
      `<path d="${cord} ${cord2}" fill="none" stroke="${p.accent}" stroke-width="5.5" stroke-linejoin="round"/>` +
      `<path d="${cord} ${cord2}" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="3 3" opacity=".45"/>` +
      `<rect x="${CX - 9}" y="${n(ys[0] - 16)}" width="18" height="24" rx="6" fill="${PALETTE.charcoal}"/>`;
  } else {
    const d = roundedPath([[px0, py0], [px1, py0], [px1 + 4, py1], [px0 - 4, py1]], 36);
    s += lit(uid, "pocket", d, shade(p.colour, -0.04), {sheen: 1});
    s += zipLine(`M${px0 + 4} ${n(py1 - 28)}V${n(py0 + 32)}Q${px0 + 6} ${py0 + 10} ${px0 + 30} ${py0 + 10}H${px1 - 30}Q${px1 - 6} ${py0 + 10} ${px1 - 4} ${py0 + 32}V${n(py1 - 28)}`, 6) + puller(px1 - 40, py0 + 10, p.accent, 12);
  }
  if (p.pockets % 2 === 1) {
    const y = top + bodyH * (p.style === "day" ? 0.3 : 0.15);
    s += zipLine(`M${n(CX - W * 0.27)} ${n(y + 6)}Q${CX} ${n(y - 6)} ${n(CX + W * 0.27)} ${n(y + 6)}`, 6) + puller(CX + W * 0.2, y + 2, p.accent, -8);
  }
  const ly = top + bodyH * (p.style === "day" ? 0.37 : 0.27);
  s += `<rect x="${CX - 32}" y="${n(ly - 17)}" width="64" height="34" rx="7" fill="${p.trim}"/><rect x="${CX - 28}" y="${n(ly - 13)}" width="56" height="26" rx="5" fill="none" stroke="${shade(p.trim, 0.35)}" stroke-dasharray="3 2.5"/>` + cairnMark(CX, ly, 20, p.accent);
  if (p.pockets >= 2) {
    for (const side of [-1, 1]) {
      const e = side < 0 ? L - 16 : R + 16, i = side < 0 ? L + 40 : R - 40, y0 = bottom - bodyH * 0.4;
      const d = `M${e} ${n(y0)}Q${n(e + side * 10)} ${n(bottom - bodyH * 0.12)} ${n(i - side * 10)} ${bottom - 6}L${i} ${bottom - 6}L${n(i - side * 6)} ${n(y0 + 20)}Z`;
      s += lit(uid, `sp${side}`, d, p.trim, {texture: "mesh", sheen: 0.5}) + `<path d="M${e} ${n(y0)}L${n(i - side * 6)} ${n(y0 + 20)}" stroke="${p.accent}" stroke-width="6" stroke-linecap="round"/>`;
    }
  }
  if (p.style === "expedition") {
    for (const side of [-1, 1]) {
      const x = CX + side * W * 0.42;
      s += webbing(`M${n(x)} ${n(top + bodyH * 0.36)}V${n(bottom - bodyH * 0.2)}`, p.trim, 12);
      for (let k = 1; k < 5; k++) s += `<rect x="${n(x - 8)}" y="${n(top + bodyH * 0.36 + k * bodyH * 0.084)}" width="16" height="3" fill="${shade(p.trim, -0.5)}"/>`;
      s += `<path d="M${n(CX + side * W * 0.18 - 10)} ${bottom - 30}v24a10 10 0 0 0 20 0v-24" fill="none" stroke="${shade(p.trim, 0.35)}" stroke-width="7" transform="translate(0 -14)"/>`;
    }
  }
  const lidTop = hasLid ? top - 54 : top;
  if (hasLid) {
    const lid = roundedPath([[L - 8, top + 28], [R + 8, top + 28], [R - 12, top - 54], [L + 12, top - 54]], [26, 26, 44, 44]);
    s += `<path d="M${L + 20} ${top + 30}Q${CX} ${top + 44} ${R - 20} ${top + 30}" stroke="#000" stroke-width="12" opacity=".18" fill="none"/>`;
    s += lit(uid, "lid", lid, shade(p.colour, 0.04));
    s += zipLine(`M${L + 14} ${top + 12}Q${CX} ${top + 22} ${R - 14} ${top + 12}`, 6) + puller(R - 50, top + 16, p.accent, 10);
    s += stitch(lid, p.colour, {attrs: ` transform="${scaleAbout(CX, top - 13, 0.95, 0.82)}"`});
    for (const side of [-1, 1]) s += webbing(`M${n(CX + side * W * 0.24)} ${top - 30}V${top + 60}`, p.accent, 12) + buckle(CX + side * W * 0.24, top + 48, 24, 90);
  }
  s += `<path d="M${CX - 20} ${lidTop + 4}q20 -38 40 0" fill="none" stroke="${p.trim}" stroke-width="8" stroke-linecap="round"/>`;
  return s;
}

/** Pure function. Backpack side profile (shoulder strap, hip belt, side pocket). Example: packSide(p, ctx) // '<…>' */
function packSide(p, ctx) {
  const {uid} = ctx, {W, bodyH, bottom, top} = packGeometry(p);
  const D = W * 0.68, front = CX - D * 0.6, back = CX + D * 0.4, hasLid = p.lid && p.lid !== "false";
  const body = roundedPath([[back - 4, bottom], [back, top + 20], [back - 34, top], [front + 26, top + 14], [front - 26, bottom - bodyH * 0.5], [front + 6, bottom]],
    [40, 30, p.style === "day" ? 90 : 40, p.style === "day" ? 90 : 46, 240, 50]);
  let s = contact(uid, CX + 20, D * 0.95);
  if (p.style !== "day") {
    const y = bottom - bodyH * 0.22, reach = p.style === "expedition" ? 120 : 90;
    s += lit(uid, "hip", roundedPath([[back - 40, y - 40], [back + reach, y - 22], [back + reach, y + 30], [back - 40, y + 44]], 26), mix(p.trim, PALETTE.granite, 0.45), {texture: "mesh", sheen: 0.7, outline: 0.6});
    s += webbing(`M${back + reach - 14} ${y + 4}h40`, p.trim, 13) + buckle(back + reach + 26, y + 4, 30, 0);
  }
  s += `<defs><clipPath id="${uid}-pk"><path d="${body}"/></clipPath></defs>` + lit(uid, "body", body, shade(p.colour, -0.03));
  s += `<g clip-path="url(#${uid}-pk)"><rect x="0" y="${n(bottom - bodyH * 0.14)}" width="800" height="${n(bodyH * 0.16)}" fill="${p.trim}"/>` +
    stitch(`M0 ${n(bottom - bodyH * 0.14 + 5)}H800`, p.trim, {opacity: 0.8}) + `<rect x="${back - 16}" y="0" width="30" height="800" fill="${p.trim}"/></g>`;
  s += stitch(body, p.colour, {attrs: ` transform="${scaleAbout(CX - 20, bottom - bodyH / 2, 0.93, 0.97)}"`});
  for (const t of [0.32, 0.6]) {
    const y = top + bodyH * t;
    s += webbing(`M${back - 14} ${n(y - 16)}L${n(front + 30)} ${n(y + 6)}`, p.accent, 12) + buckle(front + 30, y + 6, 26, 8);
  }
  if (p.pockets >= 2) {
    const y0 = bottom - bodyH * 0.32;
    s += `<rect x="${n(front + 16)}" y="${n(y0 - 50)}" width="54" height="80" rx="10" fill="url(#${uid}-btl)"/><defs>${cylinder(`${uid}-btl`, PALETTE.glacier)}</defs><rect x="${n(front + 22)}" y="${n(y0 - 66)}" width="42" height="20" rx="5" fill="${PALETTE.charcoal}"/>`;
    const d = roundedPath([[front - 14, y0], [front + D * 0.55, y0 + 14], [front + D * 0.6, bottom - bodyH * 0.12], [front + 4, bottom - bodyH * 0.1]], [10, 10, 20, 30]);
    s += lit(uid, "sp", d, p.trim, {texture: "mesh", sheen: 0.5}) + `<path d="M${n(front - 14)} ${n(y0)}L${n(front + D * 0.55)} ${n(y0 + 14)}" stroke="${p.accent}" stroke-width="6" stroke-linecap="round"/>`;
  }
  const strap = `M${back - 4} ${n(top + bodyH * 0.1)}C${back + 78} ${n(top + bodyH * 0.14)} ${back + 84} ${n(top + bodyH * 0.48)} ${back + 16} ${n(top + bodyH * 0.7)}`;
  s += `<path d="${strap}" fill="none" stroke="#000" stroke-width="38" opacity=".18" transform="translate(6 8)"/><path d="${strap}" fill="none" stroke="${p.trim}" stroke-width="38" stroke-linecap="round"/>` +
    `<path d="${strap}" fill="none" stroke="#fff" stroke-width="20" opacity=".1" transform="translate(-5 -2)"/>` + stitch(strap, p.trim, {attrs: ` transform="translate(-2 0)"`, opacity: 0.9}).replace(shade(p.trim, -0.6), shade(p.trim, 0.3));
  s += webbing(`M${back + 50} ${n(top + bodyH * 0.16)}L${back - 6} ${n(top + 4)}`, p.accent, 10);
  s += buckle(back + 70, top + bodyH * 0.36, 26, 80);
  if (hasLid) {
    const lid = roundedPath([[back - 6, top + 26], [front - 18, top + 34], [front - 8, top - 46], [back - 30, top - 52]], [24, 26, 40, 40]);
    s += lit(uid, "lid", lid, shade(p.colour, 0.04)) + zipLine(`M${front - 6} ${top + 14}Q${CX} ${top + 4} ${back - 16} ${top + 8}`, 6) + puller(front + 30, top + 12, p.accent, 15);
  }
  s += `<path d="M${back - 30} ${(hasLid ? top - 50 : top) + 4}q16 -34 34 0" fill="none" stroke="${p.trim}" stroke-width="8" stroke-linecap="round"/>`;
  return s;
}

/** Pure function. Backpack detail: webbing, side-release buckle, zip and woven logo patch on the fabric. Example: packDetail(p, ctx) // '<…>' */
function packDetail(p, ctx) {
  const {uid} = ctx;
  let s = lit(uid, "fab", "M0 0H800V800H0Z", p.colour, {outline: 0});
  s += lit(uid, "fab2", "M0 0H800V230Q400 270 0 230Z", shade(p.colour, 0.06), {outline: 0}) + stitch("M0 244Q400 284 800 244", p.colour, {width: 2.6}) + stitch("M0 258Q400 298 800 258", p.colour, {width: 2.6});
  s += zipLine("M0 150Q400 190 800 150", 16) + puller(560, 168, p.accent, -12, 3.2);
  s += `<path d="M0 470H800" stroke="#000" stroke-width="92" opacity=".22" transform="translate(6 12)"/>` + webbing("M-10 470H810", p.trim, 76);
  s += `<path d="M352 420h-60a50 50 0 0 0 0 100h60z" fill="${PALETTE.charcoal}"/><path d="M302 432h48v76h-48a38 38 0 0 1 0-76z" fill="#000" opacity=".35"/>` +
    `<g transform="translate(6 10)" opacity=".25"><rect x="340" y="406" width="200" height="128" rx="30" fill="#000"/></g>` +
    `<rect x="340" y="406" width="200" height="128" rx="30" fill="${PALETTE.charcoal}"/><rect x="340" y="406" width="200" height="56" rx="26" fill="#fff" opacity=".14"/>` +
    `<rect x="420" y="430" width="40" height="80" rx="10" fill="#000" opacity=".4"/><path d="M352 416q90 -14 176 0" stroke="#fff" stroke-width="3" opacity=".3" fill="none"/>`;
  s += `<path d="M560 810L700 520" stroke="#000" stroke-width="44" opacity=".2" transform="translate(6 10)"/>` + webbing("M560 810L700 520", p.accent, 38) +
    `<g transform="translate(694 532) rotate(-64)"><rect x="-44" y="-30" width="88" height="60" rx="10" fill="${PALETTE.charcoal}"/><rect x="-36" y="-22" width="20" height="44" rx="4" fill="#000" opacity=".5"/><rect x="16" y="-22" width="20" height="44" rx="4" fill="#000" opacity=".5"/><rect x="-44" y="-30" width="88" height="22" rx="10" fill="#fff" opacity=".14"/></g>` +
    stitch("M590 760L620 774M610 718L640 732", p.accent, {width: 3, dash: "4 3"});
  s += `<rect x="96" y="590" width="300" height="120" rx="16" fill="${shade(p.trim, -0.1)}" transform="translate(5 8)" opacity=".4"/><rect x="96" y="590" width="300" height="120" rx="16" fill="${p.trim}"/>` +
    `<rect x="108" y="602" width="276" height="96" rx="10" fill="none" stroke="${shade(p.trim, 0.4)}" stroke-width="2.4" stroke-dasharray="7 5"/>` + cairnMark(164, 650, 70, p.accent) +
    `<text x="214" y="646" font-family="sans-serif" font-weight="700" font-size="28" letter-spacing="2" fill="${PALETTE.fog}">${esc((ctx.product.brand || "Cairn & Crest").toUpperCase())}</text>` +
    `<text x="214" y="680" font-family="sans-serif" font-size="18" letter-spacing="3" fill="${shade(PALETTE.fog, -0.25)}">OUTFITTERS</text>`;
  return s + vignette(uid, 0.3);
}

/** Near-pure function (advances ctx.rng). Backpack in use: resting against a boulder beside a mountain trail. */
function packScene(p, ctx) {
  const {uid, rng} = ctx;
  let s = landscape(uid, rng, "day", {horizon: 470, sunX: 160, sunY: 140});
  s += groundPlane(uid, "g", 500, "#7d8f5c", "#3e4c33");
  s += `<path d="M560 500Q470 560 430 640Q380 740 300 810H610Q600 700 620 620Q640 550 600 500Z" fill="#b6a88c" opacity=".85"/><path d="M560 500Q470 560 430 640Q380 740 300 810" fill="none" stroke="#8a7d64" stroke-width="3" opacity=".5"/>`;
  s += tufts(rng, 26, 0, 800, 520, 800, "#4c5c36");
  s += rock(uid, "rk", rng, 220, 720, 300, 210, "#7b8186");
  s += place(packSide(p, ctx), 430, 740, 0.72, -4);
  s += tufts(rng, 10, 0, 800, 740, 800, "#3a4a2c");
  return s + lightWash(uid, "sunw", 160, 140, TIMES.day.light, 0.35, 0.9) + vignette(uid, 0.28);
}

// ---------------------------------------------------------------- tent

/**
 * Pure function. Tent silhouette path for a style: dome (low wide arch), geodesic (steeper), cabin (near-vertical walls).
 *
 * Examples:
 *     tentShape("dome", 100, 700, 600, 290, 400)  // "M100 700C…Z"
 */
export function tentShape(style, x0, base, w, h, apexX) {
  const x1 = x0 + w;
  if (style === "cabin") return roundedPath([[x0, base], [x0 + w * 0.05, base - h * 0.7], [apexX - w * 0.24, base - h], [apexX + w * 0.24, base - h], [x1 - w * 0.05, base - h * 0.7], [x1, base]], [4, 30, 26, 26, 30, 4]);
  const steep = style === "geodesic" ? 0.1 : 0.02, round = style === "geodesic" ? 0.2 : 0.3;
  return `M${n(x0)} ${base}C${n(x0 + w * steep)} ${n(base - h * 0.8)} ${n(apexX - w * round)} ${n(base - h)} ${n(apexX)} ${n(base - h)}` +
    `C${n(apexX + w * round)} ${n(base - h)} ${n(x1 - w * steep)} ${n(base - h * 0.8)} ${n(x1)} ${base}Q${n(apexX)} ${base + 8} ${n(x0)} ${base}Z`;
}

/** Pure function. Tent proportions by style. Example: tentSize("dome") // {w: 600, h: 290} */
export function tentSize(style) {
  return {dome: {w: 600, h: 290}, geodesic: {w: 560, h: 340}, cabin: {w: 580, h: 360}}[style] ?? {w: 600, h: 290};
}

/** Near-pure function (advances ctx.rng in scenes only). Tent: front, 3/4 angle, guyline detail, dusk ridge scene. */
function drawTent(p, ctx) {
  return [tentFront, tentAngle, tentDetail, tentScene][ctx.view](p, ctx);
}

/**
 * Pure function. One tent body (shared by front and angle views): inner tent and floor under the fly hem, fly,
 * pole sleeves, seams, snow skirt, guylines. glow lights it from inside (night scenes).
 */
function tentBody(p, ctx, {w, h, apexX, x0, glow = false}) {
  const {uid} = ctx, base = FLOOR_Y - 6, hem = base - 16, x1 = x0 + w, fly = tentShape(p.style, x0, hem, w, h, apexX);
  let s = `<path d="M${x0 + 30} ${base}L${x0 + 40} ${hem - 20}H${x1 - 40}L${x1 - 30} ${base}Z" fill="${p.accent}"/><path d="M${x0 + 28} ${base}h${w - 56}v-9h${-(w - 56)}z" fill="${p.floor}"/>`;
  for (const side of [-1, 1]) {
    const ax = side < 0 ? x0 + w * 0.12 : x1 - w * 0.12, ay = hem - h * 0.5, gx = side < 0 ? x0 - 60 : x1 + 60;
    s += `<path d="M${n(ax)} ${n(ay)}L${n(gx)} ${base + 2}" stroke="${p.accent}" stroke-width="2" opacity=".9"/><path d="M${n(gx)} ${base - 14}v20" stroke="#8d969b" stroke-width="4" stroke-linecap="round"/>`;
  }
  s += `<defs><clipPath id="${uid}-flyclip"><path d="${fly}"/></clipPath></defs>` + lit(uid, "fly", fly, p.colour, {hi: 0.26, lo: -0.3});
  s += `<g clip-path="url(#${uid}-flyclip)">`;
  for (const k of [-1, 1]) s += stitch(`M${n(apexX)} ${n(hem - h)}Q${n(apexX + k * w * 0.18)} ${n(hem - h * 0.4)} ${n(apexX + k * w * 0.27)} ${hem}`, p.colour, {opacity: 0.4}) +
    `<path d="M${n(apexX)} ${n(hem - h)}Q${n(apexX + k * w * 0.18)} ${n(hem - h * 0.4)} ${n(apexX + k * w * 0.27)} ${hem}" fill="none" stroke="#fff" stroke-width="5" opacity=".1"/>`;
  const poles = Math.max(1, p.poles);
  for (let i = 0; i < poles; i++) {
    const t = poles === 1 ? 0.5 : i / (poles - 1), a = x0 + w * (0.02 + 0.32 * t), b = x1 - w * (0.34 - 0.32 * t), lift = h * (p.style === "cabin" ? 1.1 : 1.36);
    const d = `M${n(a)} ${hem}C${n(a + (b - a) * 0.05)} ${n(hem - lift)} ${n(b - (b - a) * 0.05)} ${n(hem - lift)} ${n(b)} ${hem}`;
    s += `<path d="${d}" fill="none" stroke="#000" stroke-width="13" opacity=".14" transform="translate(3 4)"/><path d="${d}" fill="none" stroke="${shade(p.colour, -0.18)}" stroke-width="12"/>` +
      `<path d="${d}" fill="none" stroke="#fff" stroke-width="3" opacity=".25" transform="translate(-2 -2)"/>`;
  }
  if (p.style === "geodesic") s += `<path d="M${x0} ${hem - 14}H${x1}V${hem + 4}H${x0}Z" fill="${p.floor}" opacity=".85"/>` + stitch(`M${x0} ${hem - 10}H${x1}`, p.floor, {opacity: 0.9}).replace(shade(p.floor, -0.6), shade(p.floor, 0.4));
  if (p.style === "cabin") for (const k of [-1, 1]) {
    const wx = apexX + k * w * 0.3;
    s += `<rect x="${n(wx - 50)}" y="${n(hem - h * 0.62)}" width="100" height="70" rx="10" fill="${p.floor}" opacity=".85"/><rect x="${n(wx - 50)}" y="${n(hem - h * 0.62)}" width="100" height="70" rx="10" fill="url(#${uid}-mesh)"/>` +
      `<rect x="${n(wx - 50)}" y="${n(hem - h * 0.62)}" width="100" height="70" rx="10" fill="none" stroke="${p.accent}" stroke-width="4"/>`;
  }
  s += `</g><path d="${fly}" fill="none" stroke="${p.accent}" stroke-width="3" opacity=".55" stroke-dasharray="${n(w * 0.4)} ${n(w * 2)}" stroke-dashoffset="${n(-w * 0.05)}"/>`;
  if (glow) s += `<defs>${radial(`${uid}-glow`, [[0, PALETTE.warm, 0.85], [0.6, "#ff9a4a", 0.35], [1, "#ff9a4a", 0]], 0.5, 0.75, 0.65)}</defs><path d="${fly}" fill="url(#${uid}-glow)"/>`;
  return s;
}

/** Pure function. Tent vestibule or D-door at the front of the fly. glow lights the opening. */
function tentDoor(p, ctx, cx, h, glow) {
  const base = FLOOR_Y - 22, top = base - h * (p.style === "cabin" ? 0.82 : 0.9);
  if (p.vestibule && p.vestibule !== "false") {
    const d = `M${cx} ${n(top)}C${cx - 70} ${n(top + h * 0.3)} ${cx - 150} ${n(base - 50)} ${cx - 180} ${base + 6}H${cx + 180}C${cx + 150} ${n(base - 50)} ${cx + 70} ${n(top + h * 0.3)} ${cx} ${n(top)}Z`;
    const open = `M${cx} ${n(top + 40)}C${cx + 30} ${n(top + h * 0.45)} ${cx + 70} ${n(base - 60)} ${cx + 104} ${base + 4}H${cx}Z`;
    return lit(ctx.uid, "vest", d, shade(p.colour, -0.06), {hi: 0.12, lo: -0.4}) +
      `<path d="${open}" fill="${glow ? PALETTE.warm : shade(p.floor, -0.3)}"/><path d="${open}" fill="url(#${ctx.uid}-mesh)" opacity="${glow ? 0.25 : 0.6}"/>` +
      `<path d="M${cx + 104} ${base + 4}C${cx + 76} ${n(base - 50)} ${cx + 36} ${n(top + h * 0.45)} ${cx + 6} ${n(top + 40)}" fill="none" stroke="${shade(p.colour, -0.25)}" stroke-width="16" stroke-linecap="round"/>` +
      zipLine(`M${cx} ${n(top + 8)}V${base}`, 5) + puller(cx, top + 70, p.accent, 0, 0.9) + `<circle cx="${cx + 18}" cy="${n(top + h * 0.38)}" r="5" fill="${p.accent}"/>`;
  }
  const d = `M${cx - 90} ${base}V${n(top + 60)}Q${cx - 90} ${n(top)} ${cx} ${n(top)}Q${cx + 90} ${n(top)} ${cx + 90} ${n(top + 60)}V${base}Z`;
  return `<path d="${d}" fill="${glow ? PALETTE.warm : shade(p.floor, -0.2)}"/><path d="${d}" fill="url(#${ctx.uid}-mesh)" opacity="${glow ? 0.3 : 0.7}"/>` +
    `<path d="M${cx - 90} ${base}V${n(top + 60)}Q${cx - 90} ${n(top)} ${cx} ${n(top)}" fill="none" stroke="${p.accent}" stroke-width="4"/>` +
    lit(ctx.uid, "roll", `M${cx + 4} ${n(top + 4)}Q${cx + 92} ${n(top + 4)} ${cx + 94} ${n(top + 60)}V${base}H${cx + 64}V${n(top + 70)}Q${cx + 60} ${n(top + 32)} ${cx + 4} ${n(top + 30)}Z`, shade(p.colour, -0.1)) +
    zipLine(`M${cx - 90} ${base}V${n(top + 60)}Q${cx - 90} ${n(top)} ${cx} ${n(top)}`, 4) + puller(cx - 90, top + 120, p.accent, 0, 0.9);
}

/** Pure function. Tent front view. Example: tentFront(kinds.tent.defaults, ctx) // '<…>' */
function tentFront(p, ctx, glow = false) {
  const {w, h} = tentSize(p.style);
  return contact(ctx.uid, CX, w * 0.6) + tentBody(p, ctx, {w, h, apexX: CX, x0: CX - w / 2, glow}) + tentDoor(p, ctx, CX, h, glow);
}

/** Pure function. Tent 3/4 view: long side, vestibule wedge to the left, second door on the side when doors = 2. */
function tentAngle(p, ctx) {
  const {uid} = ctx, {w: w0, h: h0} = tentSize(p.style), w = w0 * 1.08, h = h0 * 0.94, x0 = CX - w / 2 + 40, base = FLOOR_Y - 22;
  let s = contact(uid, CX, w * 0.66) + tentBody(p, ctx, {w, h, apexX: x0 + w * 0.56, x0});
  if (p.doors >= 2) {
    const cx = x0 + w * 0.6, top = base - h * 0.72;
    s += `<path d="M${cx - 70} ${base}V${n(top + 50)}Q${cx - 70} ${n(top)} ${cx} ${n(top)}Q${cx + 70} ${n(top)} ${cx + 70} ${n(top + 50)}V${base}" fill="none" stroke="${shade(p.colour, -0.4)}" stroke-width="5" opacity=".6"/>` +
      zipLine(`M${cx - 70} ${base}V${n(top + 50)}Q${cx - 70} ${n(top)} ${cx} ${n(top)}`, 4) + puller(cx - 70, top + 90, p.accent, 0, 0.9);
  }
  if (p.vestibule && p.vestibule !== "false") {
    const tip = x0 - 70, top = base - h * 0.86;
    const d = `M${n(x0 + w * 0.3)} ${n(top)}C${n(x0 + w * 0.1)} ${n(top + 40)} ${n(tip + 30)} ${n(base - 40)} ${n(tip)} ${base + 6}H${n(x0 + w * 0.36)}Z`;
    s += lit(uid, "vest", d, shade(p.colour, -0.05), {hi: 0.3, lo: -0.2}) + zipLine(`M${n(x0 + w * 0.28)} ${n(top + 10)}Q${n(x0 + w * 0.12)} ${n(base - 80)} ${n(x0 + w * 0.08)} ${base}`, 4) +
      puller(x0 + w * 0.2, base - 120, p.accent, 10, 0.9) + `<path d="M${n(tip + 10)} ${base - 4}L${n(tip - 50)} ${base + 4}" stroke="${p.accent}" stroke-width="2"/>`;
  }
  const vx = x0 + w * 0.56;
  s += `<path d="M${n(vx - 40)} ${n(base - h * 0.98)}Q${n(vx)} ${n(base - h * 1.08)} ${n(vx + 40)} ${n(base - h * 0.98)}L${n(vx + 30)} ${n(base - h * 0.9)}H${n(vx - 30)}Z" fill="${shade(p.colour, -0.15)}"/>` +
    `<path d="M${n(vx - 30)} ${n(base - h * 0.9)}H${n(vx + 30)}" stroke="${shade(p.floor, -0.3)}" stroke-width="6"/>`;
  return s;
}

/** Pure function. Tent detail: fly hem with guy-out loop, tensioner, guyline and stake in the ground. */
function tentDetail(p, ctx) {
  const {uid} = ctx;
  const fly = "M-10 -10H810V120C640 220 360 430 -10 650Z";
  let s = groundPlane(uid, "soil", 600, "#7b6a52", "#4d4232", -30) + tufts(ctx.rng, 14, 380, 800, 620, 800, "#5a6b3c");
  s += `<path d="M120 610 C 330 520 560 520 760 650" fill="none" stroke="${p.floor}" stroke-width="40" opacity=".0"/>`;
  s += `<path d="M790 -10C610 260 360 470 -10 700" fill="none" stroke="#000" stroke-width="40" opacity=".12" transform="translate(10 20)"/>`;
  s += lit(uid, "fly", fly, p.colour, {outline: 0}) + `<path d="M810 120C640 220 360 430 -10 650" fill="none" stroke="${p.floor}" stroke-width="26"/>` +
    stitch("M810 104C640 202 360 412 -10 632", p.colour, {width: 2.6});
  s += `<path d="M-10 390C200 300 360 160 520 -10" fill="none" stroke="#fff" stroke-width="40" opacity=".12"/><path d="M-10 390C200 300 360 160 520 -10" fill="none" stroke="${shade(p.colour, -0.3)}" stroke-width="3" opacity=".5"/>`;
  s += webbing("M-10 300C150 230 260 140 360 -10", shade(p.colour, -0.18), 30);
  s += `<path d="M456 360q30 40 58 24" fill="none" stroke="${p.floor}" stroke-width="10" stroke-linecap="round"/><path d="M500 380L700 700" stroke="${p.accent}" stroke-width="5"/>` +
    `<path d="M500 380L700 700" stroke="#fff" stroke-width="1.5" stroke-dasharray="4 4" opacity=".5"/>`;
  s += `<g transform="translate(590 525) rotate(-32)"><rect x="-22" y="-44" width="44" height="88" rx="14" fill="${shade(p.accent, -0.1)}"/><rect x="-22" y="-44" width="18" height="88" rx="9" fill="#fff" opacity=".25"/>` +
    `<circle cy="-20" r="7" fill="#000" opacity=".5"/><circle cy="18" r="7" fill="#000" opacity=".5"/></g>`;
  s += `<path d="M690 690L760 800" stroke="#000" stroke-width="18" opacity=".2"/><path d="M684 640L744 760" stroke="#9aa3a8" stroke-width="12" stroke-linecap="round"/><path d="M684 640L744 760" stroke="#fff" stroke-width="3" opacity=".5"/>` +
    `<path d="M668 640a18 18 0 1 1 30 -4" fill="none" stroke="#9aa3a8" stroke-width="5"/>`;
  return s + vignette(uid, 0.3);
}

/** Near-pure function (advances ctx.rng). Tent in use: pitched on a ridge at dusk, lit warm from inside. */
function tentScene(p, ctx) {
  const {uid, rng} = ctx;
  let s = landscape(uid, rng, "dusk", {horizon: 500, sunX: 640, sunY: 520, stars: 50, snow: 0.18});
  s += `<path d="M-10 600Q200 520 420 560T810 590V810H-10Z" fill="#20232b"/><path d="M-10 600Q200 520 420 560T810 590" fill="none" stroke="#e0865a" stroke-width="2" opacity=".35"/>`;
  s += softShadow(`${uid}-pool`, 430, 640, 260, 30, 0.0) + `<ellipse cx="430" cy="645" rx="230" ry="34" fill="${PALETTE.warm}" opacity=".16"/>`;
  s += place(tentFront(p, ctx, true), 430, 650, 0.58);
  s += tufts(rng, 18, 0, 800, 650, 800, "#30343b");
  return s + vignette(uid, 0.35);
}

// ---------------------------------------------------------------- sleeping bag

/**
 * Pure function. Outline points of a lying sleeping bag (head left, foot right) with puffy chambers along the top.
 *
 * Examples:
 *     bagOutline({style: "mummy", baffles: 9, loft: 1}).top.length  // 11
 */
export function bagOutline(p, x0 = CX - 320, x1 = CX + 320, floor = FLOOR_Y - 4) {
  const loft = p.loft, chambers = Math.max(1, p.baffles), head = p.style === "quilt" ? x0 + 40 : x0 + 150;
  const halfAt = x => { const t = (x - x0) / (x1 - x0); return (p.style === "quilt" ? 92 - 30 * t : 112 - 46 * t) * loft; };
  const seams = Array.from({length: chambers + 1}, (_, i) => head + (x1 - 30 - head) * (i / chambers));
  const top = seams.map(x => [x, floor - 2 * halfAt(x)]);
  return {seams, top, halfAt, head, floor, x0, x1};
}

/** Near-pure function (advances ctx.rng in scenes only). Sleeping bag: lying, flat-lay from above, hood close-up, by a campfire. */
function drawSleepingBag(p, ctx) {
  return [bagFront, bagAngle, bagDetail, bagScene][ctx.view](p, ctx);
}

/** Pure function. Sleeping bag lying on the floor, head left; baffles across, hood (mummy) or open end (quilt). */
function bagFront(p, ctx, shadow = true) {
  const {uid} = ctx, o = bagOutline(p), {floor, x0, x1, halfAt} = o, puff = 9 * p.loft;
  const topPts = [];
  o.top.forEach(([x, y], i) => {
    topPts.push([x, y + puff * 0.4]);
    if (i < o.top.length - 1) { const mx = (x + o.top[i + 1][0]) / 2; topPts.push([mx, floor - 2 * halfAt(mx) - puff]); }
  });
  const quilt = p.style === "quilt";
  const headPts = quilt ? [[x0 + 30, floor - 2], [x0 + 6, floor - 2 * halfAt(x0) * 0.6], [x0 + 26, floor - 2 * halfAt(x0) - 6]]
    : [[x0 + 30, floor - 2], [x0 + 2, floor - 80 * p.loft], [x0 + 30, floor - 190 * p.loft], [x0 + 100, floor - 236 * p.loft]];
  const pts = [...headPts, ...topPts, [x1 - 6, floor - 2 * halfAt(x1) * 0.55], [x1 - 40, floor - 2]];
  const d = smoothPath(pts, true);
  let s = shadow ? contact(uid, CX, 340) : "";
  s += `<defs><clipPath id="${uid}-bagclip"><path d="${d}"/></clipPath>${linear(`${uid}-puff`, [[0, "#fff", 0.32], [0.45, "#fff", 0.05], [1, "#000", 0.28]])}</defs>` + lit(uid, "bag", d, p.colour, {hi: 0.2, lo: -0.4, sheen: 0.8});
  s += `<g clip-path="url(#${uid}-bagclip)">`;
  o.seams.forEach((x, i) => {
    if (i < o.seams.length - 1) {
      const nx = o.seams[i + 1];
      s += `<path d="M${n(x + 6)} ${floor}Q${n(x + 2)} ${n(floor - halfAt(x))} ${n(x + 8)} ${n(floor - 2 * halfAt(x) - 20)}H${n(nx - 4)}Q${n(nx - 10)} ${n(floor - halfAt(nx))} ${n(nx - 4)} ${floor}Z" fill="url(#${uid}-puff)" opacity=".7"/>`;
    }
    s += `<path d="M${n(x)} ${floor + 4}Q${n(x - 10)} ${n(floor - halfAt(x))} ${n(x + 2)} ${n(floor - 2 * halfAt(x) - 20)}" fill="none" stroke="${shade(p.colour, -0.55)}" stroke-width="3" opacity=".55"/>` +
      `<path d="M${n(x + 3)} ${floor + 4}Q${n(x - 7)} ${n(floor - halfAt(x))} ${n(x + 5)} ${n(floor - 2 * halfAt(x) - 20)}" fill="none" stroke="#fff" stroke-width="1.4" opacity=".18"/>`;
  });
  s += `<path d="M${x0} ${floor - 34}Q${CX} ${floor - 14} ${x1} ${floor - 28}" fill="none" stroke="#000" stroke-width="22" opacity=".1"/>`;
  s += `</g>`;
  const zy = floor - 34 * p.loft;
  s += zipLine(`M${n(o.head)} ${n(zy)}Q${n(CX)} ${n(zy + 14)} ${n(CX + 140)} ${n(zy + 8)}`, 5) + puller(CX + 140, zy + 8, p.lining, -70, 1.1);
  if (quilt) {
    const fx = x0 + 16, fy = floor - 2 * halfAt(x0);
    s += lit(uid, "fold", `M${fx + 10} ${n(fy + 4)}L${fx + 170} ${n(fy - 2)}Q${fx + 120} ${n(fy + 60)} ${fx + 30} ${n(fy + 120)}Z`, p.lining, {texture: "", hi: 0.3, lo: -0.2}) +
      `<path d="M${fx + 170} ${n(fy - 2)}Q${fx + 120} ${n(fy + 60)} ${fx + 30} ${n(fy + 120)}" fill="none" stroke="${shade(p.lining, -0.4)}" stroke-width="3" opacity=".5"/>` +
      `<path d="M${fx + 40} ${floor - 2}v-40" stroke="${p.lining}" stroke-width="6" stroke-linecap="round"/>`;
  } else {
    const hx = x0 + 70, hy = floor - 120 * p.loft;
    s += `<ellipse cx="${hx}" cy="${n(hy)}" rx="${n(42 * p.loft)}" ry="${n(78 * p.loft)}" fill="${shade(p.lining, -0.15)}" transform="rotate(14 ${hx} ${n(hy)})"/>` +
      `<ellipse cx="${hx + 8}" cy="${n(hy + 8)}" rx="${n(26 * p.loft)}" ry="${n(56 * p.loft)}" fill="${shade(p.lining, -0.55)}" transform="rotate(14 ${hx} ${n(hy)})"/>` +
      `<ellipse cx="${hx}" cy="${n(hy)}" rx="${n(42 * p.loft)}" ry="${n(78 * p.loft)}" fill="none" stroke="${shade(p.colour, -0.3)}" stroke-width="8" transform="rotate(14 ${hx} ${n(hy)})"/>` +
      `<path d="M${hx + 30} ${n(hy + 70 * p.loft)}l20 30" stroke="${p.lining}" stroke-width="3"/><rect x="${hx + 44}" y="${n(hy + 96 * p.loft)}" width="14" height="20" rx="5" fill="${PALETTE.charcoal}"/>`;
  }
  s += cairnMark(x1 - 70, floor - halfAt(x1 - 70) * 1.1, 26, shade(p.colour, 0.35));
  return s;
}

/** Pure function. Sleeping bag flat-lay from above (hood at top), zip folded open to show the lining. */
function bagAngle(p, ctx) {
  const {uid} = ctx, quilt = p.style === "quilt", top = 70, bottom = 720, loft = p.loft;
  const sw = (quilt ? 160 : 150) * loft, fw = 92 * loft;
  const half = y => { const t = (y - top) / (bottom - top); return quilt ? sw - (sw - fw) * t * t : (t < 0.18 ? sw * (0.72 + t * 1.5) : sw - (sw - fw) * (t - 0.18) / 0.82); };
  const ys = Array.from({length: 13}, (_, i) => top + 40 + (bottom - top - 60) * i / 12);
  const pts = [[CX, top], ...ys.map(y => [CX + half(y), y]), [CX + fw * 0.6, bottom], [CX - fw * 0.6, bottom], ...ys.reverse().map(y => [CX - half(y), y])];
  const d = smoothPath(pts, true);
  let s = dropShadow(uid, d) + `<defs><clipPath id="${uid}-bagclip"><path d="${d}"/></clipPath>${linear(`${uid}-puff`, [[0, "#fff", 0.28], [0.5, "#fff", 0.02], [1, "#000", 0.25]])}</defs>`;
  s += lit(uid, "bag", d, p.colour, {sheen: 0.8});
  s += `<g clip-path="url(#${uid}-bagclip)">`;
  const start = quilt ? top + 20 : top + 190, chambers = Math.max(1, p.baffles);
  for (let i = 0; i < chambers; i++) {
    const y0 = start + (bottom - start) * i / chambers, y1 = start + (bottom - start) * (i + 1) / chambers;
    s += `<path d="M0 ${n(y0 + 12)}Q${CX} ${n(y0 + 26)} 800 ${n(y0 + 12)}V${n(y1 + 4)}Q${CX} ${n(y1 + 18)} 0 ${n(y1 + 4)}Z" fill="url(#${uid}-puff)" opacity=".75"/>` +
      `<path d="M0 ${n(y1 + 6)}Q${CX} ${n(y1 + 20)} 800 ${n(y1 + 6)}" fill="none" stroke="${shade(p.colour, -0.55)}" stroke-width="3" opacity=".5"/>`;
  }
  s += `<rect x="0" y="0" width="${CX - 40}" height="800" fill="url(#${uid}-rim)" opacity=".0"/></g>`;
  if (quilt) {
    s += lit(uid, "fold", `M${n(CX - half(top + 30) + 6)} ${top + 26}H${n(CX - 30)}L${n(CX - half(top + 200) + 20)} ${top + 210}Z`, p.lining, {texture: "", hi: 0.3}) +
      webbing(`M${n(CX - sw)} 420H${n(CX + sw)}`, p.lining, 10) + webbing(`M${n(CX - sw * 0.9)} 560H${n(CX + sw * 0.9)}`, p.lining, 10);
  } else {
    const fold = `M${n(CX + 30)} 210L${n(CX + half(470) - 10)} 470Q${n(CX + 120)} 360 ${n(CX + 30)} 210Z`;
    s += `<path d="M${n(CX + 30)} 210L${n(CX + half(470) - 10)} 470L${n(CX + 30)} 470Z" fill="${shade(p.lining, -0.2)}"/>` + lit(uid, "fold", fold, p.lining, {texture: "", hi: 0.25}) +
      zipLine(`M${n(CX + 30)} 210L${n(CX + half(470) - 10)} 470`, 5) + puller(CX + half(470) - 14, 468, p.lining, -30);
    s += `<ellipse cx="${CX}" cy="${top + 85}" rx="${n(68 * loft)}" ry="${n(58 * loft)}" fill="${shade(p.lining, -0.1)}"/><ellipse cx="${CX}" cy="${top + 92}" rx="${n(46 * loft)}" ry="${n(40 * loft)}" fill="${shade(p.lining, -0.55)}"/>` +
      `<ellipse cx="${CX}" cy="${top + 85}" rx="${n(68 * loft)}" ry="${n(58 * loft)}" fill="none" stroke="${shade(p.colour, -0.3)}" stroke-width="10"/>` +
      `<path d="M${CX - 20} ${n(top + 85 + 58 * loft)}l-10 30M${CX + 20} ${n(top + 85 + 58 * loft)}l10 30" stroke="${p.lining}" stroke-width="3"/>`;
  }
  s += cairnMark(CX - sw * 0.45, 620, 30, shade(p.colour, 0.35));
  return s;
}

/** Pure function. Sleeping bag close-up: puffy baffles, hood drawcord with cord lock, lining at the opening. */
function bagDetail(p, ctx) {
  const {uid} = ctx, rows = 5;
  let s = `<rect width="800" height="800" fill="${shade(p.colour, -0.4)}"/><defs>${linear(`${uid}-ch`, [[0, shade(p.colour, -0.35)], [0.35, shade(p.colour, 0.22)], [0.6, p.colour], [1, shade(p.colour, -0.45)]])}</defs>`;
  for (let i = 0; i < rows; i++) {
    const y0 = 120 + i * 150 * p.loft, y1 = y0 + 150 * p.loft;
    const d = `M-10 ${n(y0 + 10)}Q400 ${n(y0 - 30)} 810 ${n(y0 + 10)}V${n(y1 + 10)}Q400 ${n(y1 - 30)} -10 ${n(y1 + 10)}Z`;
    s += `<path d="${d}" fill="url(#${uid}-ch)"/><path d="${d}" fill="url(#${uid}-rip)"/>` + stitch(`M-10 ${n(y1 + 8)}Q400 ${n(y1 - 32)} 810 ${n(y1 + 8)}`, p.colour, {width: 2.4, dash: "8 6"});
  }
  s += `<path d="M-10 -10H810V90Q500 210 -10 150Z" fill="${p.lining}"/><path d="M-10 -10H810V90Q500 210 -10 150Z" fill="url(#${uid}-sheen)"/>` +
    `<path d="M810 90Q500 210 -10 150" fill="none" stroke="${shade(p.colour, -0.2)}" stroke-width="40"/><path d="M810 90Q500 210 -10 150" fill="none" stroke="#fff" stroke-width="6" opacity=".18" transform="translate(0 -12)"/>`;
  s += `<path d="M300 170Q320 260 420 300" fill="none" stroke="${shade(p.lining, -0.1)}" stroke-width="9" stroke-linecap="round"/><path d="M340 176Q370 250 430 286" fill="none" stroke="${shade(p.lining, -0.1)}" stroke-width="9" stroke-linecap="round"/>` +
    `<g transform="translate(440 310) rotate(-30)"><rect x="-30" y="-46" width="60" height="92" rx="22" fill="${PALETTE.charcoal}"/><rect x="-30" y="-46" width="24" height="92" rx="12" fill="#fff" opacity=".16"/><circle r="12" fill="#000" opacity=".5"/></g>` +
    `<path d="M460 350q30 60 10 120" fill="none" stroke="${shade(p.lining, -0.1)}" stroke-width="9" stroke-linecap="round"/>`;
  s += `<path d="M620 120L760 810" stroke="#000" stroke-width="40" opacity=".18"/>` + zipLine("M610 110L750 810", 18) + puller(668, 420, p.lining, -12, 3);
  return s + vignette(uid, 0.35);
}

/** Near-pure function (advances ctx.rng). Sleeping bag in use: on a pad beside a campfire under the stars. */
function bagScene(p, ctx) {
  const {uid, rng} = ctx;
  let s = landscape(uid, rng, "night", {horizon: 470, sunX: 200, sunY: 120, stars: 110, snow: 0.2});
  s += groundPlane(uid, "g", 520, "#1c2420", "#0e1311");
  s += lightWash(uid, "fire0", 640, 660, "#ff8a3d", 0.45, 0.55);
  s += `<path d="M90 708L120 640H600L640 708Z" fill="${PALETTE.moss}"/><path d="M90 708L120 640H600L640 708Z" fill="url(#${uid}-rip)"/><path d="M90 708H640V716H90Z" fill="${shade(PALETTE.moss, -0.4)}"/>`;
  s += place(bagFront(p, ctx, false), 360, 688, 0.78);
  s += `<path d="M570 760L740 700M580 700L730 765" stroke="#5a3a24" stroke-width="20" stroke-linecap="round"/><path d="M570 760L740 700M580 700L730 765" stroke="#ffb36b" stroke-width="4" opacity=".4" transform="translate(0 -6)"/>` +
    `<defs>${radial(`${uid}-flame`, [[0, "#fff4c2"], [0.4, "#ffc24a"], [0.8, "#e0703a"], [1, "#c0392b", 0]], 0.5, 0.85, 0.7)}</defs>` +
    `<path d="M655 735C600 700 620 640 650 600C650 640 670 650 676 620C690 650 720 680 700 735Z" fill="url(#${uid}-flame)"/>` +
    `<path d="M662 735C640 710 650 680 664 660C666 690 690 700 690 735Z" fill="#fff4c2" opacity=".8"/>`;
  s += lightWash(uid, "fire1", 660, 690, "#ffb36b", 0.3, 0.35);
  return s + vignette(uid, 0.4);
}

// ---------------------------------------------------------------- jacket

/**
 * Pure function. Jacket outline pieces (torso, sleeves) as point lists around the centre line.
 *
 * Examples:
 *     jacketPieces().torso.length  // 8
 */
export function jacketPieces(cx = CX) {
  const torso = [[cx - 58, 170], [cx - 168, 206], [cx - 160, 330], [cx - 156, 640], [cx + 156, 640], [cx + 160, 330], [cx + 168, 206], [cx + 58, 170]];
  const sleeve = side => [[cx + side * 160, 200], [cx + side * 212, 240], [cx + side * 252, 598], [cx + side * 186, 614], [cx + side * 148, 334]];
  return {torso, left: sleeve(-1), right: sleeve(1)};
}

/** Near-pure function (advances ctx.rng in scenes only). Jacket: front, back, zip close-up, hanging in a hut. */
function drawJacket(p, ctx) {
  return [q => jacketView(p, q, false), q => jacketView(p, q, true), q => jacketDetail(p, q), q => jacketScene(p, q)][ctx.view](ctx);
}

/** Pure function. Horizontal down-baffle seams across a shape region between y0 and y1 (count = baffles). */
function baffleSeams(p, x0, x1, y0, y1, slope = 0) {
  const count = Math.max(1, p.baffles), step = (y1 - y0) / count;
  let s = "";
  for (let i = 0; i < count; i++) {
    const y = y0 + step * (i + 1);
    s += `<path d="M${x0} ${n(y - step * 0.85)}H${x1}" stroke="#fff" stroke-width="${n(step * 0.32)}" opacity=".09" transform="skewY(${slope})"/>` +
      `<path d="M${x0} ${n(y)}Q${n((x0 + x1) / 2)} ${n(y + 6)} ${x1} ${n(y)}" fill="none" stroke="#000" stroke-width="${n(step * 0.2)}" opacity=".1" transform="skewY(${slope})"/>` +
      `<path d="M${x0} ${n(y)}Q${n((x0 + x1) / 2)} ${n(y + 6)} ${x1} ${n(y)}" fill="none" stroke="#000" stroke-width="2.4" opacity=".35" transform="skewY(${slope})"/>`;
  }
  return s;
}

/** Pure function. Jacket front (back = false) or back view; hood/collar, zip, pockets, baffles or taped seams by style. */
function jacketView(p, ctx, back, shadow = true) {
  const {uid} = ctx, {torso, left, right} = jacketPieces(), style = p.style, hood = p.hood && p.hood !== "false";
  const texture = style === "fleece" ? "fleece" : "rip", opts = {texture, sheen: style === "shell" ? 1 : 0.8, hi: style === "shell" ? 0.3 : 0.22};
  const tD = roundedPath(torso, style === "down" ? 30 : 22), lD = roundedPath(left, [20, 30, 20, 14, 10]), rD = roundedPath(right, [20, 30, 20, 14, 10]);
  let s = shadow ? contact(uid, CX, 230, FLOOR_Y, 0.6) : "";
  if (hood && !back) s += `<path d="M${CX - 92} 196C${CX - 104} 100 ${CX - 60} 54 ${CX} 54C${CX + 60} 54 ${CX + 104} 100 ${CX + 92} 196Z" fill="${shade(p.colour, -0.5)}"/>`;
  for (const [key, d, pts, side] of [["sl", lD, left, -1], ["sr", rD, right, 1]]) {
    s += `<defs><clipPath id="${uid}-${key}c"><path d="${d}"/></clipPath></defs>` + lit(uid, key, d, shade(p.colour, -0.04), opts) + `<g clip-path="url(#${uid}-${key}c)">`;
    if (style === "down") s += baffleSeams(p, CX + side * 140, CX + side * 270, 236, 600, side * -6);
    if (style === "shell") s += `<path d="M${CX + side * 186} 228L${CX + side * 222} 600" stroke="#fff" stroke-width="5" opacity=".14"/>`;
    s += `<path d="M${CX + side * 186} 592L${CX + side * 254} 576V640H${CX + side * 186}Z" fill="${shade(p.colour, -0.25)}"/>` + stitch(`M${CX + side * 186} 590L${CX + side * 254} 574`, p.colour) + `</g>`;
    if (style === "shell" && !back) s += zipLine(`M${CX + side * 156} 300L${CX + side * 166} 410`, 4) + puller(CX + side * 166, 410, p.accent, 0, 0.7);
    if (style === "shell") s += `<rect x="${n(CX + side * 220 - 16)}" y="600" width="32" height="20" rx="5" fill="${p.accent}" transform="rotate(${-side * 6} ${CX + side * 220} 610)"/>`;
  }
  s += `<defs><clipPath id="${uid}-tc"><path d="${tD}"/></clipPath></defs>` + lit(uid, "torso", tD, p.colour, opts) + `<g clip-path="url(#${uid}-tc)">`;
  if (style === "down") s += baffleSeams(p, CX - 180, CX + 180, 200, 600);
  if (style === "shell") s += `<path d="M${CX - 170} 262Q${CX} 236 ${CX + 170} 262M${CX - 104} 262L${CX - 96} 640M${CX + 104} 262L${CX + 96} 640" fill="none" stroke="#fff" stroke-width="7" opacity=".12"/>` +
    `<path d="M${CX - 170} 262Q${CX} 236 ${CX + 170} 262M${CX - 104} 262L${CX - 96} 640M${CX + 104} 262L${CX + 96} 640" fill="none" stroke="#000" stroke-width="1.5" opacity=".25"/>`;
  if (style === "fleece") s += `<path d="M${CX - 170} 168L${CX - 110} 168L${CX - 100} 250Q${CX - 140} 262 ${CX - 180} 250Z" fill="${shade(p.colour, -0.2)}"/><path d="M${CX + 170} 168L${CX + 110} 168L${CX + 100} 250Q${CX + 140} 262 ${CX + 180} 250Z" fill="${shade(p.colour, -0.2)}"/>`;
  s += `<path d="M${CX - 170} 612H${CX + 170}V650H${CX - 170}Z" fill="${shade(p.colour, -0.22)}"/>` + stitch(`M${CX - 170} 612H${CX + 170}`, p.colour) + `</g>`;
  if (!back) {
    s += zipLine(`M${CX} 176V640`, 7) + puller(CX, 232, p.accent, 4);
    if (style === "shell") s += `<path d="M${CX + 10} 180V640" stroke="${shade(p.colour, -0.35)}" stroke-width="3" opacity=".6"/>`;
    if (p.pockets >= 2) for (const side of [-1, 1]) s += zipLine(`M${CX + side * 70} 452L${CX + side * 112} 560`, 4.5) + puller(CX + side * 70, 454, p.accent, -side * 20, 0.8);
    if (style === "fleece") s += lit(uid, "chest", roundedPath([[CX + 46, 260], [CX + 128, 254], [CX + 132, 360], [CX + 52, 366]], 10), p.accent, {texture: "", outline: 0.4}) + zipLine(`M${CX + 52} 272H${CX + 124}`, 4) + puller(CX + 118, 272, shade(p.accent, -0.3), 0, 0.7);
    else if (p.pockets % 2 === 1) s += zipLine(`M${CX - 80} 268V370`, 4.5) + puller(CX - 80, 274, p.accent, 0, 0.8);
    s += cairnMark(style === "fleece" ? CX - 92 : CX + 92, 300, 30, style === "fleece" ? shade(p.colour, 0.4) : p.accent);
  } else {
    s += `<path d="M${CX - 160} 250Q${CX} 286 ${CX + 160} 250" fill="none" stroke="#000" stroke-width="2" opacity=".25"/>` + cairnMark(CX + 110, 236, 26, p.accent);
  }
  for (const side of [-1, 1]) s += `<path d="M${CX + side * 140} 640v20" stroke="${shade(p.colour, -0.5)}" stroke-width="2"/><rect x="${CX + side * 140 - 7}" y="656" width="14" height="20" rx="5" fill="${p.accent}"/>`;
  if (hood) {
    const hd = back ? `M${CX - 98} 206C${CX - 110} 96 ${CX - 62} 52 ${CX} 52C${CX + 62} 52 ${CX + 110} 96 ${CX + 98} 206Q${CX} 228 ${CX - 98} 206Z`
      : `M${CX - 100} 206C${CX - 112} 96 ${CX - 64} 48 ${CX} 48C${CX + 64} 48 ${CX + 112} 96 ${CX + 100} 206L${CX + 20} 196C${CX + 66} 170 ${CX + 64} 96 ${CX} 92C${CX - 64} 96 ${CX - 66} 170 ${CX - 20} 196Z`;
    s += lit(uid, "hood", hd, shade(p.colour, 0.03), opts);
    if (style === "down") s += `<g opacity=".8">${[110, 150].map(y => `<path d="M${CX - 96} ${y + 30}Q${CX} ${y - 30} ${CX + 96} ${y + 30}" fill="none" stroke="#000" stroke-width="2.4" opacity=".3"/>`).join("")}</g>`;
    if (style === "shell" && !back) s += `<path d="M${CX - 66} 104Q${CX} 64 ${CX + 66} 104" fill="none" stroke="${shade(p.colour, -0.2)}" stroke-width="14" stroke-linecap="round"/><path d="M${CX - 60} 98Q${CX} 60 ${CX + 60} 98" fill="none" stroke="#fff" stroke-width="3" opacity=".3"/>`;
    if (back) s += `<path d="M${CX} 54V210" stroke="#000" stroke-width="2" opacity=".25"/><rect x="${CX - 12}" y="120" width="24" height="12" rx="4" fill="${p.accent}"/>`;
    else s += `<path d="M${CX - 46} 190l-6 34M${CX + 46} 190l6 34" stroke="${p.accent}" stroke-width="2.5"/><rect x="${CX - 58}" y="220" width="12" height="18" rx="4" fill="${PALETTE.charcoal}"/><rect x="${CX + 46}" y="220" width="12" height="18" rx="4" fill="${PALETTE.charcoal}"/>`;
  } else {
    const cd = back ? `M${CX - 70} 196Q${CX} 210 ${CX + 70} 196L${CX + 66} 146Q${CX} 156 ${CX - 66} 146Z` : `M${CX - 72} 192L${CX - 68} 136Q${CX - 30} 128 ${CX - 6} 140L${CX} 200L${CX + 6} 140Q${CX + 30} 128 ${CX + 68} 136L${CX + 72} 192Q${CX} 214 ${CX - 72} 192Z`;
    s += lit(uid, "collar", cd, shade(p.colour, -0.05), opts) + stitch(cd, p.colour, {attrs: ` transform="${scaleAbout(CX, 170, 0.9, 0.8)}"`});
  }
  return s;
}

/** Pure function. Jacket close-up at the chest: zip with a large puller, logo, baffles / taped seam with beads / fleece pile. */
function jacketDetail(p, ctx) {
  const {uid} = ctx, texture = p.style === "fleece" ? "fleece" : "rip";
  let s = lit(uid, "fab", "M-10 -10H810V810H-10Z", p.colour, {texture, outline: 0});
  if (p.style === "down") {
    for (let i = 0; i < 4; i++) {
      const y = 40 + i * 200;
      s += `<path d="M-10 ${y + 40}Q400 ${y + 70} 810 ${y + 40}" stroke="#fff" stroke-width="70" opacity=".1" fill="none"/><path d="M-10 ${y + 200}Q400 ${y + 230} 810 ${y + 200}" stroke="#000" stroke-width="50" opacity=".14" fill="none"/>` +
        stitch(`M-10 ${y + 198}Q400 ${y + 228} 810 ${y + 198}`, p.colour, {width: 3, dash: "9 6", opacity: 0.8});
    }
  }
  if (p.style === "shell") {
    s += `<path d="M-10 300Q400 230 810 300" stroke="#fff" stroke-width="22" opacity=".12" fill="none"/><path d="M-10 300Q400 230 810 300" stroke="#000" stroke-width="2" opacity=".25" fill="none"/>`;
    const rng = ctx.rng;
    for (let i = 0; i < 26; i++) {
      const x = 40 + rng() * 720, y = 40 + rng() * 720, r = 4 + rng() * 12;
      s += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r)}" ry="${n(r * 0.85)}" fill="#000" opacity=".16" transform="translate(2 3)"/><ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r)}" ry="${n(r * 0.85)}" fill="${shade(p.colour, 0.3)}" opacity=".7"/>` +
        `<circle cx="${n(x - r * 0.35)}" cy="${n(y - r * 0.35)}" r="${n(r * 0.28)}" fill="#fff" opacity=".9"/>`;
    }
  }
  if (p.style === "fleece") s += lit(uid, "chest", roundedPath([[440, 140], [820, 120], [820, 760], [460, 760]], 30), p.accent, {texture: "", outline: 0.5}) + zipLine("M470 200H820", 14) + puller(640, 200, shade(p.accent, -0.35), -6, 2.8);
  s += `<path d="M280 -10V810" stroke="#000" stroke-width="40" opacity=".18" transform="translate(8 0)"/>` + zipLine("M280 -10V810", 26) + puller(280, 300, p.accent, 6, 3.6);
  s += cairnMark(p.style === "fleece" ? 140 : 560, 560, 120, p.style === "fleece" ? shade(p.colour, 0.4) : p.accent) + stitch(`M${p.style === "fleece" ? 70 : 490} 640H${p.style === "fleece" ? 210 : 630}`, p.colour, {opacity: 0});
  return s + vignette(uid, 0.3);
}

/** Near-pure function (advances ctx.rng). Jacket in use: hanging on a peg in a timber hut, mountains through the window. */
function jacketScene(p, ctx) {
  const {uid, rng} = ctx;
  let s = `<defs>${linear(`${uid}-plank`, [[0, "#8a6646"], [0.5, "#a37b55"], [1, "#7a5a3d"]], 0, 0, 1, 0)}</defs><rect width="800" height="800" fill="#6b4e35"/>`;
  for (let x = 0; x < 800; x += 100) {
    s += `<rect x="${x + 2}" y="0" width="96" height="800" fill="url(#${uid}-plank)"/>`;
    for (let k = 0; k < 3; k++) s += `<path d="M${n(x + 15 + rng() * 70)} 0q${n((rng() - 0.5) * 20)} 400 0 800" stroke="#5a3e28" stroke-width="1.5" opacity=".35" fill="none"/>`;
  }
  s += `<defs><clipPath id="${uid}-winclip"><rect x="40" y="110" width="210" height="300"/></clipPath></defs><g clip-path="url(#${uid}-winclip)"><g transform="translate(40 110) scale(.3 .42)">${landscape(uid, rng, "day", {horizon: 600, sunX: 200, sunY: 200})}</g></g>` +
    `<path d="M30 100H260V420H30Z M40 110V410H250V110Z" fill="#4a3424" fill-rule="evenodd"/><path d="M145 110V410M40 260H250" stroke="#4a3424" stroke-width="10"/><rect x="20" y="420" width="250" height="18" fill="#5a3e28"/>`;
  s += lightWash(uid, "win", 160, 260, "#fff3d6", 0.35, 0.7);
  s += `<rect x="300" y="88" width="480" height="26" fill="#4a3424"/><rect x="300" y="88" width="480" height="8" fill="#fff" opacity=".1"/>`;
  for (const x of [360, 500, 700]) s += `<rect x="${x - 8}" y="96" width="16" height="34" rx="6" fill="#3a281a"/>`;
  s += softShadow(`${uid}-js`, 520, 420, 200, 260, 0.35);
  s += `<g transform="translate(500 120) scale(.82) translate(-400 -66) rotate(2 400 66)">${jacketView(p, ctx, false, false)}</g>`;
  s += `<path d="M500 120q-10 -40 0 -24" fill="none" stroke="${shade(p.colour, -0.4)}" stroke-width="3"/>`;
  s += `<rect x="300" y="700" width="500" height="110" fill="#4a3424"/><rect x="300" y="700" width="500" height="10" fill="#fff" opacity=".08"/>`;
  return s + vignette(uid, 0.45);
}

// ---------------------------------------------------------------- boots

/**
 * Pure function. Boot shaft heights by style (collar height above the floor).
 *
 * Examples:
 *     bootHeight("alpine")  // 430
 */
export function bootHeight(style) {
  return {mid: 360, alpine: 430, trail: 220}[style] ?? 360;
}

/** Near-pure function (advances ctx.rng in scenes only). Boots: side profile, front pair, lacing close-up, rocky trail. */
function drawBoots(p, ctx) {
  return [bootSide, bootPair, bootDetail, bootScene][ctx.view](p, ctx);
}

/** Pure function. One boot in side profile, toe to the right: lugged sole, midsole, upper panels, laces and hooks. */
function bootSide(p, ctx, shadow = true) {
  const {uid} = ctx, F = FLOOR_Y, H = bootHeight(p.style), x0 = CX - 240, x1 = CX + 250, alpine = p.style === "alpine", trail = p.style === "trail";
  const soleH = alpine ? 40 : 30, midH = trail ? 40 : alpine ? 18 : 26, sy = F - soleH - midH;
  const upper = smoothPath([[x0 + 6, sy + 4], [x0 - 4, sy - H * 0.3], [x0 + 22, sy - H * 0.7], [x0 + 30, F - H], [x0 + 150, F - H + 12], [x0 + 172, F - H - 16],
    [x0 + 210, F - H * 0.72], [x0 + 320, sy - 120], [x1 - 50, sy - 78], [x1, sy - 24], [x1 - 6, sy + 6], [CX, sy + 8]], true);
  let s = shadow ? contact(uid, CX + 10, 270) : "";
  s += `<path d="M${x0 + 2} ${F}L${x0 - 6} ${sy}H${x1 - 10}Q${x1 + 24} ${sy + 2} ${x1 + 12} ${F - 20}Q${x1 + 4} ${F} ${x1 - 30} ${F}Z" fill="${p.sole}"/>`;
  for (let x = x0 + 10; x < x1 - 30; x += 34) s += `<path d="M${x} ${F}v-10h20v10z" fill="#000" opacity=".45"/>`;
  s += `<path d="M${x0 - 6} ${sy}H${x1 - 10}Q${x1 + 24} ${sy + 2} ${x1 + 12} ${F - 20}" fill="none" stroke="#fff" stroke-width="3" opacity=".15"/>`;
  s += lit(uid, "midsole", `M${x0 - 6} ${sy + midH}L${x0 - 2} ${sy}H${x1 - 6}Q${x1 + 18} ${sy + 4} ${x1 + 16} ${sy + midH}Z`, alpine ? shade(p.sole, 0.15) : trail ? PALETTE.fog : PALETTE.stone, {texture: "", hi: 0.3, outline: 0.3});
  if (trail) s += `<path d="M${x0 + 60} ${sy + 26}Q${CX} ${sy + 6} ${x1 - 40} ${sy + 22}" stroke="${p.accent}" stroke-width="6" fill="none"/>`;
  s += `<defs><clipPath id="${uid}-up"><path d="${upper}"/></clipPath></defs>` + lit(uid, "upper", upper, p.colour, {texture: trail ? "mesh" : "dots", hi: 0.3, lo: -0.4});
  s += `<g clip-path="url(#${uid}-up)">`;
  if (!alpine) s += `<path d="M${x0 + 130} ${sy}Q${x0 + 190} ${sy - H * 0.36} ${x0 + 290} ${sy - 110}L${x1 - 60} ${sy}Z" fill="${shade(p.colour, 0.12)}"/><path d="M${x0 + 130} ${sy}Q${x0 + 190} ${sy - H * 0.36} ${x0 + 290} ${sy - 110}L${x1 - 60} ${sy}Z" fill="url(#${uid}-mesh)" opacity=".7"/>`;
  s += lit(uid, "heel", `M${x0 - 20} ${sy + 10}V${n(sy - H * 0.42)}Q${x0 + 70} ${n(sy - H * 0.36)} ${x0 + 110} ${sy + 10}Z`, shade(p.colour, -0.22), {texture: "dots", outline: 0.3}) +
    stitch(`M${x0 - 10} ${n(sy - H * 0.38)}Q${x0 + 64} ${n(sy - H * 0.32)} ${x0 + 100} ${sy + 4}`, p.colour);
  const randTop = alpine ? 56 : 34;
  s += lit(uid, "toe", `M${x1 - 170} ${sy + 10}Q${x1 - 150} ${sy - randTop - 30} ${x1 - 40} ${sy - randTop - 12}Q${x1 + 10} ${sy - randTop + 10} ${x1 + 10} ${sy + 10}Z`, alpine ? p.sole : shade(p.colour, -0.25), {texture: alpine ? "" : "dots", outline: 0.3});
  if (alpine) s += `<path d="M${x0 - 20} ${sy + 10}V${sy - randTop + 16}Q${CX} ${sy - randTop - 6} ${x1 + 10} ${sy - randTop + 8}V${sy + 10}Z" fill="${p.sole}" opacity=".92"/>` +
    `<path d="M${x0 - 20} ${sy - randTop + 16}Q${CX} ${sy - randTop - 6} ${x1 + 10} ${sy - randTop + 8}" stroke="#fff" stroke-width="2" opacity=".2" fill="none"/>`;
  s += stitch(`M${x0 + 100} ${sy - 6}Q${CX} ${sy - 12} ${x1 - 30} ${sy - 4}`, p.colour, {opacity: 0.5});
  s += `<path d="M${x0 + 20} ${F - H + 8}Q${x0 + 90} ${F - H - 6} ${x0 + 160} ${F - H + 16}" fill="none" stroke="${mix(p.colour, PALETTE.charcoal, 0.6)}" stroke-width="22" stroke-linecap="round"/>`;
  if (alpine) s += `<path d="M${x0} ${F - H + 50}Q${x0 + 90} ${F - H + 30} ${x0 + 180} ${F - H + 52}" stroke="${p.accent}" stroke-width="10" fill="none"/>`;
  s += `</g>`;
  s += lit(uid, "tongue", `M${x0 + 150} ${F - H + 20}L${x0 + 168} ${F - H - 20}Q${x0 + 196} ${F - H - 22} ${x0 + 204} ${F - H + 4}L${x0 + 230} ${F - H * 0.55}Z`, mix(p.colour, PALETTE.charcoal, 0.4), {texture: "", outline: 0.3});
  const a = [x0 + 168, F - H + 24], b = [x0 + 316, sy - 100], eyes = 6;
  for (let i = 0; i < eyes; i++) {
    const t = i / (eyes - 1), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, isHook = i < p.hooks;
    s += isHook ? `<path d="M${n(x - 4)} ${n(y + 8)}q-2 -16 12 -16q6 0 6 8" fill="none" stroke="#c7ccd0" stroke-width="5" stroke-linecap="round"/><path d="M${n(x - 4)} ${n(y + 8)}q-2 -16 12 -16" fill="none" stroke="#fff" stroke-width="1.5" opacity=".6"/>`
      : `<circle cx="${n(x)}" cy="${n(y)}" r="6" fill="#9aa2a6"/><circle cx="${n(x)}" cy="${n(y)}" r="3" fill="#222"/>`;
    s += `<path d="M${n(x)} ${n(y)}l${-16} ${-14}" stroke="${p.accent}" stroke-width="6" stroke-linecap="round"/>`;
  }
  s += `<path d="M${a[0] - 4} ${a[1] - 6}c-40 -10 -50 30 -10 26c-20 30 20 44 24 4" fill="none" stroke="${p.accent}" stroke-width="6" stroke-linecap="round"/><path d="M${a[0] - 4} ${a[1] - 2}l-12 60m14 -60l10 56" stroke="${p.accent}" stroke-width="5" stroke-linecap="round"/>`;
  s += `<path d="M${x0 + 24} ${F - H + 4}q-14 -44 14 -40" fill="none" stroke="${p.accent}" stroke-width="7" stroke-linecap="round"/>`;
  s += cairnMark(x0 + 90, sy - H * 0.5, 34, shade(p.colour, 0.4));
  return s;
}

/** Pure function. One boot seen from the front (toe towards the viewer), centred at cx, scaled by s. */
function bootFrontOne(p, ctx, cx, s, key) {
  const {uid} = ctx, F = FLOOR_Y, H = bootHeight(p.style) * s, w = 74 * s, alpine = p.style === "alpine", trail = p.style === "trail";
  const sole = (alpine ? 40 : 30) * s, mid = (trail ? 40 : alpine ? 18 : 26) * s, sy = F - sole - mid;
  const body = smoothPath([[cx - w, sy + 6], [cx - w * 1.04, sy - 60 * s], [cx - w * 0.86, sy - H * 0.45], [cx - w * 0.84, F - H], [cx + w * 0.84, F - H], [cx + w * 0.86, sy - H * 0.45], [cx + w * 1.04, sy - 60 * s], [cx + w, sy + 6]], true);
  let o = `<path d="M${n(cx - w * 1.08)} ${F}V${n(sy + 6)}Q${cx} ${n(sy - 10 * s)} ${n(cx + w * 1.08)} ${n(sy + 6)}V${F}Z" fill="${p.sole}"/>` +
    lit(uid, `${key}m`, `M${n(cx - w * 1.08)} ${n(sy + mid)}V${n(sy)}Q${cx} ${n(sy - 12 * s)} ${n(cx + w * 1.08)} ${n(sy)}V${n(sy + mid)}Z`, alpine ? shade(p.sole, 0.15) : trail ? PALETTE.fog : PALETTE.stone, {texture: "", outline: 0.3});
  o += lit(uid, `${key}u`, body, p.colour, {texture: trail ? "mesh" : "dots", hi: 0.3, lo: -0.4});
  o += lit(uid, `${key}t`, `M${n(cx - w)} ${n(sy + 4)}Q${n(cx - w)} ${n(sy - 70 * s)} ${cx} ${n(sy - 74 * s)}Q${n(cx + w)} ${n(sy - 70 * s)} ${n(cx + w)} ${n(sy + 4)}Z`, alpine ? p.sole : shade(p.colour, -0.22), {texture: "", outline: 0.3});
  o += lit(uid, `${key}g`, `M${n(cx - w * 0.4)} ${n(F - H - 18 * s)}H${n(cx + w * 0.4)}L${n(cx + w * 0.3)} ${n(sy - 80 * s)}H${n(cx - w * 0.3)}Z`, mix(p.colour, PALETTE.charcoal, 0.4), {texture: "", outline: 0.3});
  const rows = Math.round((H - 90 * s) / (34 * s));
  for (let i = 0; i < rows; i++) {
    const y = sy - 90 * s - i * 34 * s, hook = i >= rows - p.hooks;
    o += `<path d="M${n(cx - w * 0.42)} ${n(y)}L${n(cx + w * 0.42)} ${n(y - 22 * s)}M${n(cx + w * 0.42)} ${n(y)}L${n(cx - w * 0.42)} ${n(y - 22 * s)}" stroke="${p.accent}" stroke-width="${n(6 * s)}" stroke-linecap="round"/>`;
    for (const k of [-1, 1]) o += hook ? `<circle cx="${n(cx + k * w * 0.48)}" cy="${n(y)}" r="${n(6 * s)}" fill="none" stroke="#c7ccd0" stroke-width="${n(3.5 * s)}"/>` : `<circle cx="${n(cx + k * w * 0.46)}" cy="${n(y)}" r="${n(4.5 * s)}" fill="#9aa2a6"/>`;
  }
  o += `<path d="M${n(cx - w * 0.84)} ${n(F - H + 8 * s)}H${n(cx + w * 0.84)}" stroke="${mix(p.colour, PALETTE.charcoal, 0.6)}" stroke-width="${n(18 * s)}" stroke-linecap="round"/>`;
  return o;
}

/** Pure function. Boots as a pair seen from the front. */
function bootPair(p, ctx) {
  return contact(ctx.uid, CX, 230) + bootFrontOne(p, ctx, CX + 92, 0.96, "b") + bootFrontOne(p, ctx, CX - 92, 1, "a");
}

/** Pure function. Boot lacing close-up: tongue, laces over speed hooks and eyelets, stitched leather. */
function bootDetail(p, ctx) {
  const {uid} = ctx;
  let s = lit(uid, "lth", "M-10 -10H810V810H-10Z", p.colour, {texture: "dots", outline: 0, hi: 0.3, lo: -0.45});
  s += lit(uid, "tng", "M300 -10H520L560 810H260Z", mix(p.colour, PALETTE.charcoal, 0.45), {texture: p.style === "trail" ? "mesh" : "", outline: 0.4}) + stitch("M316 -10L280 810M504 -10L540 810", PALETTE.charcoal, {width: 2.4}).replace(shade(PALETTE.charcoal, -0.6), shade(p.colour, 0.3));
  for (const side of [-1, 1]) s += stitch(`M${400 + side * 210} -10L${400 + side * 236} 810`, p.colour, {width: 2.6}) + stitch(`M${400 + side * 226} -10L${400 + side * 252} 810`, p.colour, {width: 2.6});
  for (let i = 0; i < 5; i++) {
    const y = 80 + i * 160, hook = i < p.hooks;
    s += `<path d="M230 ${y}L570 ${y + 100}M570 ${y}L230 ${y + 100}" stroke="#000" stroke-width="30" opacity=".2" transform="translate(6 10)"/>` +
      `<path d="M230 ${y}L570 ${y + 100}M570 ${y}L230 ${y + 100}" stroke="${p.accent}" stroke-width="26" stroke-linecap="round"/>` +
      `<path d="M230 ${y}L570 ${y + 100}M570 ${y}L230 ${y + 100}" stroke="#fff" stroke-width="10" stroke-dasharray="3 6" opacity=".35"/>`;
    for (const x of [214, 586]) s += hook ? `<path d="M${x - 24} ${y + 24}q-6 -50 30 -48q22 2 18 26" fill="none" stroke="#7d868b" stroke-width="16" stroke-linecap="round"/><path d="M${x - 24} ${y + 24}q-6 -50 30 -48" fill="none" stroke="#fff" stroke-width="4" opacity=".6"/>`
      : `<circle cx="${x}" cy="${y}" r="22" fill="#9aa2a6"/><circle cx="${x - 5}" cy="${y - 5}" r="10" fill="#fff" opacity=".5"/><circle cx="${x}" cy="${y}" r="11" fill="#222"/>`;
  }
  return s + vignette(uid, 0.32);
}

/** Near-pure function (advances ctx.rng). Boot in use: on a granite slab on a rocky trail, morning light. */
function bootScene(p, ctx) {
  const {uid, rng} = ctx;
  let s = landscape(uid, rng, "golden", {horizon: 440, sunX: 140, sunY: 330});
  s += groundPlane(uid, "g", 470, "#8a8466", "#4f4a3b");
  for (let i = 0; i < 7; i++) s += rock(uid, `p${i}`, rng, 40 + rng() * 720, 520 + i * 18, 40 + rng() * 60, 20 + rng() * 26, "#8d8f8c");
  s += rock(uid, "slab", rng, 420, 760, 640, 170, "#80858a");
  s += place(bootSide(p, ctx), 430, 680, 0.78, -3);
  s += tufts(rng, 10, 0, 800, 740, 800, "#5c6a3a");
  return s + lightWash(uid, "sunw", 140, 330, TIMES.golden.light, 0.35, 0.9) + vignette(uid, 0.3);
}

// ---------------------------------------------------------------- bottle

/**
 * Pure function. Bottle proportions: body width/height, total height by shape and height param.
 *
 * Examples:
 *     bottleGeometry({shape: "bottle", height: 1}).bodyH  // 330
 */
export function bottleGeometry(p) {
  return p.shape === "tumbler" ? {w: 196, wBottom: 160, bodyH: 300 * p.height} : {w: 150, wBottom: 150, bodyH: 330 * p.height};
}

/** Near-pure function (advances ctx.rng in scenes only). Bottle: front, cap off, cap close-up, lakeside rock. */
function drawBottle(p, ctx) {
  return [bottleFront, bottleOpen, bottleDetail, bottleScene][ctx.view](p, ctx);
}

/** Pure function. Powder-coated or gloss body with etched mark; returns markup and the body top y. */
function bottleBody(p, ctx, cx, key) {
  const {uid} = ctx, g = bottleGeometry(p), F = FLOOR_Y, top = F - g.bodyH, tumbler = p.shape === "tumbler", gloss = p.finish === "gloss";
  const shoulder = tumbler ? 0 : 50, neck = 108;
  const d = tumbler
    ? `M${n(cx - g.w / 2)} ${n(top)}H${n(cx + g.w / 2)}L${n(cx + g.wBottom / 2)} ${F - 10}Q${cx} ${F + 6} ${n(cx - g.wBottom / 2)} ${F - 10}Z`
    : `M${n(cx - neck / 2)} ${n(top - shoulder)}H${n(cx + neck / 2)}C${n(cx + neck / 2)} ${n(top - 10)} ${n(cx + g.w / 2)} ${n(top - 20)} ${n(cx + g.w / 2)} ${n(top + 30)}V${F - 14}Q${cx + g.w / 2} ${F + 2} ${cx} ${F + 2}Q${cx - g.w / 2} ${F + 2} ${n(cx - g.w / 2)} ${F - 14}V${n(top + 30)}C${n(cx - g.w / 2)} ${n(top - 20)} ${n(cx - neck / 2)} ${n(top - 10)} ${n(cx - neck / 2)} ${n(top - shoulder)}Z`;
  let s = `<defs>${cylinder(`${uid}-${key}`, p.colour, gloss)}</defs><path d="${d}" fill="url(#${uid}-${key})"/>` + (gloss ? "" : `<path d="${d}" fill="url(#${uid}-dots)"/>`);
  s += `<path d="${d}" fill="none" stroke="${shade(p.colour, -0.6)}" stroke-width="1.5" opacity=".4"/>`;
  if (gloss) s += `<path d="M${n(cx - g.w * 0.3)} ${n(top + 40)}V${F - 40}" stroke="#fff" stroke-width="5" opacity=".55" stroke-linecap="round"/>`;
  const my = top + g.bodyH * 0.42;
  s += cairnMark(cx, my, 46, shade(p.colour, 0.5)) + `<text x="${cx}" y="${n(my + 50)}" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="700" letter-spacing="3" fill="${shade(p.colour, 0.5)}">CAIRN&amp;CREST</text>`;
  return {markup: s, top: top - shoulder};
}

/** Pure function. Bottle cap (loop cap) or tumbler slide lid sitting on top at y. */
function bottleCap(p, ctx, cx, y, key) {
  const {uid} = ctx;
  if (p.shape === "tumbler") {
    const w = bottleGeometry(p).w + 8;
    return `<defs>${cylinder(`${uid}-${key}`, p.cap)}</defs><path d="M${n(cx - w / 2)} ${y + 4}V${y - 26}Q${cx} ${y - 40} ${n(cx + w / 2)} ${y - 26}V${y + 4}Z" fill="url(#${uid}-${key})"/>` +
      `<ellipse cx="${cx}" cy="${y - 28}" rx="${n(w / 2 - 6)}" ry="12" fill="${shade(p.cap, 0.15)}"/><rect x="${cx + 18}" y="${y - 34}" width="40" height="10" rx="5" fill="${shade(p.cap, -0.5)}"/><rect x="${cx + 22}" y="${y - 33}" width="20" height="8" rx="4" fill="${shade(p.cap, 0.35)}"/>`;
  }
  const w = 114;
  let s = `<defs>${cylinder(`${uid}-${key}`, p.cap)}${cylinder(`${uid}-${key}m`, PALETTE.steel, true)}</defs>` +
    `<rect x="${cx - 56}" y="${y - 6}" width="112" height="14" fill="url(#${uid}-${key}m)"/><rect x="${cx - 56}" y="${y - 6}" width="112" height="14" fill="url(#${uid}-brush)"/>` +
    `<path d="M${cx - 26} ${y - 74}C${cx - 26} ${y - 118} ${cx + 26} ${y - 118} ${cx + 26} ${y - 74}" fill="none" stroke="${shade(p.cap, -0.1)}" stroke-width="16"/><path d="M${cx - 26} ${y - 74}C${cx - 26} ${y - 112} ${cx + 18} ${y - 116} ${cx + 22} ${y - 86}" fill="none" stroke="#fff" stroke-width="3" opacity=".25"/>` +
    `<path d="M${n(cx - w / 2)} ${y - 4}V${y - 66}Q${cx} ${y - 82} ${n(cx + w / 2)} ${y - 66}V${y - 4}Q${cx} ${y + 4} ${n(cx - w / 2)} ${y - 4}Z" fill="url(#${uid}-${key})"/>`;
  for (let i = 1; i < 12; i++) s += `<path d="M${n(cx - w / 2 + i * w / 12)} ${y - 60}V${y - 10}" stroke="#000" stroke-width="2" opacity="${n(0.12 + 0.1 * Math.abs(i / 12 - 0.35))}"/>`;
  return s + `<ellipse cx="${cx}" cy="${y - 68}" rx="${n(w / 2 - 4)}" ry="9" fill="${shade(p.cap, 0.18)}"/>`;
}

/** Pure function. Bottle front view, cap on. Example: bottleFront(kinds.bottle.defaults, ctx) // '<…>' */
function bottleFront(p, ctx, shadow = true) {
  const g = bottleGeometry(p), body = bottleBody(p, ctx, CX, "body");
  return (shadow ? contact(ctx.uid, CX, g.w * 0.75) : "") + body.markup + bottleCap(p, ctx, CX, body.top, "cap");
}

/** Pure function. Bottle with its cap off and lying beside it, steel mouth showing. */
function bottleOpen(p, ctx) {
  const {uid} = ctx, g = bottleGeometry(p), bx = CX - 70, body = bottleBody(p, ctx, bx, "body"), mouthW = p.shape === "tumbler" ? g.w - 8 : 96;
  let s = contact(uid, bx, g.w * 0.75) + softShadow(`${uid}-cs`, CX + 150, FLOOR_Y, 90, 10, 0.4) + body.markup;
  s += `<defs>${cylinder(`${uid}-mouth`, PALETTE.steel, true)}</defs><ellipse cx="${bx}" cy="${n(body.top)}" rx="${n(mouthW / 2 + 6)}" ry="14" fill="url(#${uid}-mouth)"/>` +
    `<ellipse cx="${bx}" cy="${n(body.top + 2)}" rx="${n(mouthW / 2 - 4)}" ry="9" fill="#2a2f33"/><ellipse cx="${bx}" cy="${n(body.top + 4)}" rx="${n(mouthW / 2 - 12)}" ry="5" fill="#59626a"/>`;
  s += `<g transform="rotate(${p.shape === "tumbler" ? 0 : -78} ${CX + 150} ${FLOOR_Y - 60})">${bottleCap(p, ctx, CX + 150, FLOOR_Y + (p.shape === "tumbler" ? 0 : -6), "cap")}</g>`;
  return s;
}

/** Pure function. Close-up of the cap, loop and shoulder (the front view scaled up around the cap). */
function bottleDetail(p, ctx) {
  const top = FLOOR_Y - bottleGeometry(p).bodyH;
  return `<g transform="translate(400 ${p.shape === "tumbler" ? 360 : 330}) scale(2.3) translate(-400 ${n(-top + (p.shape === "tumbler" ? 0 : 40))})">${bottleFront(p, ctx, false)}</g>` + vignette(ctx.uid, 0.25);
}

/** Near-pure function (advances ctx.rng). Bottle in use: on a lakeside rock with the mountains mirrored in the water. */
function bottleScene(p, ctx) {
  const {uid, rng} = ctx;
  let s = landscape(uid, rng, "day", {horizon: 430, sunX: 620, sunY: 140, snow: 0.3});
  s += `<defs>${linear(`${uid}-lake`, [[0, "#6f9aa6"], [1, "#2c5560"]])}</defs><rect y="470" width="800" height="330" fill="url(#${uid}-lake)"/>`;
  s += `<g opacity=".35" transform="translate(0 940) scale(1 -1)">${mountainRange(uid, "refl", ridgePoints(rng, 420, 120, 4), "#5d7880", "#7fa3ad", 470)}</g>`;
  for (let i = 0; i < 14; i++) s += `<path d="M${n(rng() * 800)} ${n(500 + rng() * 240)}h${n(30 + rng() * 80)}" stroke="#fff" stroke-width="2" opacity=".25"/>`;
  s += `<path d="M-10 470Q300 456 810 470" stroke="#e2ebe4" stroke-width="3" opacity=".6" fill="none"/>`;
  s += rock(uid, "rk", rng, 470, 800, 640, 200, "#7c8286");
  s += place(bottleFront(p, ctx), 470, 640, 0.72);
  return s + lightWash(uid, "sunw", 620, 140, TIMES.day.light, 0.3, 0.9) + vignette(uid, 0.28);
}

// ---------------------------------------------------------------- stove

/** Pure function. Gas canister height by size. Example: canisterHeight("large") // 190 */
export function canisterHeight(size) {
  return size === "large" ? 190 : 110;
}

/** Pure function. Studio zoom for the stove views (a stove is small next to a pack). Example: stoveZoom("small") // 1.55 */
export function stoveZoom(size) {
  return size === "large" ? 1.3 : 1.55;
}

/** Near-pure function (advances ctx.rng in scenes only). Stove: front, elevated 3/4, burner flame close-up, dawn camp. */
function drawStove(p, ctx) {
  const markup = [stoveFront, stoveAbove, stoveDetail, stoveScene][ctx.view](p, ctx);
  return ctx.view < 2 ? place(markup, CX, FLOOR_Y, stoveZoom(p.canister)) : markup;
}

/** Pure function. Gas canister (colour) with a printed label band; returns markup and the top (valve seat) y. */
function canister(p, ctx, cx) {
  const {uid} = ctx, F = FLOOR_Y, h = canisterHeight(p.canister), w = 230, top = F - h;
  const d = `M${cx - w / 2} ${F - 16}V${top + 30}Q${cx - w / 2} ${top - 10} ${cx - 50} ${top - 26}Q${cx} ${top - 34} ${cx + 50} ${top - 26}Q${cx + w / 2} ${top - 10} ${cx + w / 2} ${top + 30}V${F - 16}Q${cx + w / 2} ${F} ${cx + w / 2 - 20} ${F}H${cx - w / 2 + 20}Q${cx - w / 2} ${F} ${cx - w / 2} ${F - 16}Z`;
  const by = top + h * 0.38, bh = Math.max(36, h * 0.36);
  let s = `<defs>${cylinder(`${uid}-can`, p.colour, true)}${cylinder(`${uid}-band`, PALETTE.charcoal, true)}</defs><path d="${d}" fill="url(#${uid}-can)"/>` +
    `<rect x="${cx - w / 2}" y="${n(by)}" width="${w}" height="${n(bh)}" fill="url(#${uid}-band)"/><rect x="${cx - w / 2}" y="${n(by + bh - 7)}" width="${w}" height="5" fill="${p.accent}"/>` +
    `<text x="${cx - 30}" y="${n(by + bh / 2 + 5)}" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="15" letter-spacing="2" fill="${PALETTE.fog}">ALPINE MIX</text>` +
    `<text x="${cx + 64}" y="${n(by + bh / 2 + 5)}" text-anchor="middle" font-family="sans-serif" font-size="13" fill="${shade(PALETTE.fog, -0.3)}">${p.canister === "large" ? "230" : "100"} g</text>` +
    `<path d="${d}" fill="none" stroke="${shade(p.colour, -0.6)}" stroke-width="1.5" opacity=".4"/><path d="M${cx - w / 2 + 6} ${F - 18}H${cx + w / 2 - 6}" stroke="#000" stroke-width="3" opacity=".2"/>`;
  return {markup: s, top: top - 30};
}

/** Pure function. Burner: valve body, flame-adjust wire, brushed head and folding serrated pot-support arms. */
function burner(p, ctx, cx, y) {
  const {uid} = ctx, head = y - 92;
  let s = `<defs>${cylinder(`${uid}-st`, PALETTE.steel, true)}${cylinder(`${uid}-br`, "#c9a35a", true)}</defs>`;
  const arm = (dx, dy, back) => {
    const ex = cx + dx, ey = head + dy, d = `M${cx + dx * 0.18} ${head + 16}L${n(ex)} ${n(ey)}`;
    return `<path d="${d}" stroke="${back ? "#7e878c" : "#000"}" stroke-width="${back ? 9 : 12}" opacity="${back ? 1 : 0.25}" transform="translate(0 ${back ? 0 : 4})"/>` +
      `<path d="${d}" stroke="${back ? "#8d969b" : "#c3c9cc"}" stroke-width="${back ? 8 : 10}" stroke-linecap="round"/>` + (back ? "" : `<path d="${d}" stroke="#fff" stroke-width="2.5" opacity=".6" transform="translate(0 -3)"/>`) +
      `<path d="${d}" stroke="${back ? "#6c757a" : "#9aa3a8"}" stroke-width="5" stroke-dasharray="3 5" transform="translate(0 ${back ? -5 : -7})"/>`;
  };
  const arms = p.arms >= 4 ? [[-96, -22, true], [96, -22, true], [-150, 6, false], [150, 6, false]] : [[-140, -14, true], [140, -14, true], [-20, 26, false]];
  arms.filter(a => a[2]).forEach(([dx, dy]) => { s += arm(dx, dy, true); });
  s += `<rect x="${cx - 32}" y="${y - 44}" width="64" height="48" rx="8" fill="url(#${uid}-br)"/><rect x="${cx - 32}" y="${y - 44}" width="64" height="48" rx="8" fill="url(#${uid}-brush)"/>` +
    `<path d="M${cx + 30} ${y - 22}C${cx + 90} ${y - 22} ${cx + 110} ${y - 2} ${cx + 118} ${y + 26}" fill="none" stroke="#c3c9cc" stroke-width="5"/><path d="M${cx + 104} ${y - 6}C${cx + 112} ${y + 4} ${cx + 116} ${y + 16} ${cx + 120} ${y + 34}" fill="none" stroke="${p.accent}" stroke-width="12" stroke-linecap="round"/>` +
    `<rect x="${cx - 12}" y="${head + 20}" width="24" height="${y - head - 62}" fill="url(#${uid}-st)"/>` +
    `<path d="M${cx - 64} ${head + 22}L${cx - 70} ${head - 6}H${cx + 70}L${cx + 64} ${head + 22}Z" fill="url(#${uid}-st)"/><path d="M${cx - 64} ${head + 22}L${cx - 70} ${head - 6}H${cx + 70}L${cx + 64} ${head + 22}Z" fill="url(#${uid}-brush)"/>` +
    `<ellipse cx="${cx}" cy="${head - 6}" rx="70" ry="13" fill="#9aa3a8"/><ellipse cx="${cx}" cy="${head - 6}" rx="52" ry="8" fill="#5d666b"/>`;
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; s += `<circle cx="${n(cx + Math.cos(a) * 61)}" cy="${n(head - 6 + Math.sin(a) * 10.5)}" r="1.8" fill="#2a2f33"/>`; }
  arms.filter(a => !a[2]).forEach(([dx, dy]) => { s += arm(dx, dy, false); });
  return {markup: s, head: head - 6};
}

/** Pure function. Stove front view on its canister. Example: stoveFront(kinds.stove.defaults, ctx) // '<…>' */
function stoveFront(p, ctx, shadow = true) {
  const can = canister(p, ctx, CX);
  return (shadow ? contact(ctx.uid, CX, 150) : "") + can.markup + burner(p, ctx, CX, can.top).markup;
}

/** Pure function. Stove from above at 3/4: canister top ellipse, burner ring, radial pot-support arms. */
function stoveAbove(p, ctx) {
  const {uid} = ctx, h = canisterHeight(p.canister) * 0.7, F = FLOOR_Y - 40, cx = CX, top = F - h, rx = 115, ry = 62;
  let s = contact(uid, cx, 150) + `<defs>${cylinder(`${uid}-can`, p.colour, true)}${radial(`${uid}-dome`, [[0, shade(p.colour, 0.6)], [0.5, p.colour], [1, shade(p.colour, -0.4)]], 0.35, 0.3, 0.75)}${radial(`${uid}-hd`, [[0, "#eef1f2"], [0.7, "#9aa3a8"], [1, "#5d666b"]], 0.4, 0.35, 0.7)}</defs>`;
  s += `<path d="M${cx - rx} ${top}V${F}A${rx} ${ry} 0 0 0 ${cx + rx} ${F}V${top}Z" fill="url(#${uid}-can)"/><path d="M${cx - rx} ${n(top + h * 0.4)}A${rx} ${ry} 0 0 0 ${cx + rx} ${n(top + h * 0.4)}V${n(top + h * 0.75)}A${rx} ${ry} 0 0 1 ${cx - rx} ${n(top + h * 0.75)}Z" fill="${PALETTE.charcoal}"/>` +
    `<ellipse cx="${cx}" cy="${top}" rx="${rx}" ry="${ry}" fill="url(#${uid}-dome)"/><ellipse cx="${cx}" cy="${top}" rx="${rx - 8}" ry="${ry - 5}" fill="none" stroke="#fff" stroke-width="2" opacity=".35"/>`;
  const hy = top - 90;
  s += `<rect x="${cx - 26}" y="${top - 34}" width="52" height="34" rx="6" fill="#c9a35a"/><path d="M${cx + 24} ${top - 18}Q${cx + 110} ${top - 10} ${cx + 140} ${top + 30}" fill="none" stroke="#c3c9cc" stroke-width="5"/>` +
    `<path d="M${cx + 120} ${top + 6}Q${cx + 132} ${top + 16} ${cx + 142} ${top + 34}" fill="none" stroke="${p.accent}" stroke-width="12" stroke-linecap="round"/><rect x="${cx - 10}" y="${hy + 10}" width="20" height="${top - hy - 40}" fill="#9aa3a8"/>`;
  const count = p.arms >= 4 ? 4 : 3;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (i / count) * Math.PI * 2 + 0.5, ex = cx + Math.cos(a) * 190, ey = hy + Math.sin(a) * 100, back = Math.sin(a) < 0;
    const d = `M${cx + Math.cos(a) * 50} ${n(hy + Math.sin(a) * 26)}L${n(ex)} ${n(ey)}`;
    if (back) s += `<path d="${d}" stroke="#8d969b" stroke-width="10" stroke-linecap="round"/>`;
  }
  s += `<ellipse cx="${cx}" cy="${hy + 10}" rx="64" ry="34" fill="#6c757a"/><ellipse cx="${cx}" cy="${hy}" rx="66" ry="34" fill="url(#${uid}-hd)"/><ellipse cx="${cx}" cy="${hy}" rx="46" ry="23" fill="#4a5257"/><ellipse cx="${cx}" cy="${hy}" rx="24" ry="12" fill="#30363a"/>`;
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; s += `<circle cx="${n(cx + Math.cos(a) * 56)}" cy="${n(hy + Math.sin(a) * 29)}" r="2" fill="#2a2f33"/>`; }
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (i / count) * Math.PI * 2 + 0.5, ex = cx + Math.cos(a) * 190, ey = hy + Math.sin(a) * 100, back = Math.sin(a) < 0;
    const d = `M${n(cx + Math.cos(a) * 50)} ${n(hy + Math.sin(a) * 26)}L${n(ex)} ${n(ey)}`;
    if (!back) s += `<path d="${d}" stroke="#000" stroke-width="12" opacity=".2" transform="translate(4 6)"/><path d="${d}" stroke="#c3c9cc" stroke-width="11" stroke-linecap="round"/><path d="${d}" stroke="#fff" stroke-width="3" opacity=".55" transform="translate(-1 -3)"/>`;
  }
  return s;
}

/** Pure function. Close-up of the burner head lit with a blue flame ring. */
function stoveDetail(p, ctx) {
  const {uid} = ctx;
  let s = `<rect width="800" height="800" fill="#1d2226" opacity=".75"/>` + `<g transform="translate(400 470) scale(2.4) translate(-400 ${-(FLOOR_Y - canisterHeight(p.canister) - 30 - 98)})">${stoveFront(p, ctx, false)}</g>`;
  s += `<defs>${linear(`${uid}-fl`, [[0, "#d6f0ff", 0], [0.4, "#7cc4ff", 0.75], [0.85, "#2f6fff", 0.9], [1, "#ffffff", 0.9]])}${radial(`${uid}-fg`, [[0, "#5aa8ff", 0.5], [1, "#5aa8ff", 0]], 0.5, 0.6, 0.5)}</defs>` +
    `<ellipse cx="400" cy="440" rx="240" ry="110" fill="url(#${uid}-fg)"/>`;
  for (let i = 0; i < 15; i++) {
    const x = 270 + i * 18.5, hgt = 90 + 40 * Math.sin(i * 1.7) ** 2;
    s += `<path d="M${n(x - 9)} 452Q${n(x - 6)} ${n(452 - hgt * 0.6)} ${n(x + 2)} ${n(452 - hgt)}Q${n(x + 10)} ${n(452 - hgt * 0.5)} ${n(x + 9)} 452Z" fill="url(#${uid}-fl)"/>`;
  }
  return s + vignette(uid, 0.45);
}

/** Near-pure function (advances ctx.rng). Stove in use: boiling a pot at a dawn camp, steam rising. */
function stoveScene(p, ctx) {
  const {uid, rng} = ctx;
  let s = landscape(uid, rng, "dawn", {horizon: 450, sunX: 560, sunY: 430});
  s += groundPlane(uid, "g", 490, "#6c6a5c", "#3a3a33");
  s += `<path d="M90 520L150 440L210 520Z" fill="${PALETTE.ember}" opacity=".85"/><path d="M150 440L180 520H210Z" fill="#000" opacity=".25"/>`;
  s += rock(uid, "rk", rng, 400, 790, 600, 130, "#7a7f83");
  const sx = 400, sy = 690, sc = 0.82, can = canister(p, ctx, CX), br = burner(p, ctx, CX, can.top);
  const potY = br.head - 6, potW = 230, potH = 140;
  const pot = `<defs>${cylinder(`${uid}-pot`, "#aab2b6", true)}</defs><path d="M${CX - potW / 2} ${potY}V${potY - potH}H${CX + potW / 2}V${potY}Q${CX} ${potY + 12} ${CX - potW / 2} ${potY}Z" fill="url(#${uid}-pot)"/>` +
    `<path d="M${CX - potW / 2} ${potY - potH}V${potY}" stroke="#fff" opacity=".0"/><ellipse cx="${CX}" cy="${potY - potH}" rx="${potW / 2 + 4}" ry="16" fill="#8d969b"/><ellipse cx="${CX}" cy="${potY - potH - 4}" rx="${potW / 2 - 6}" ry="12" fill="#c3c9cc"/>` +
    `<rect x="${CX - 14}" y="${potY - potH - 22}" width="28" height="12" rx="5" fill="${PALETTE.charcoal}"/><path d="M${CX + potW / 2} ${potY - potH + 30}h60" stroke="${PALETTE.charcoal}" stroke-width="10" stroke-linecap="round"/>` +
    `<path d="M${CX - 60} ${potY + 2}Q${CX} ${potY - 26} ${CX + 60} ${potY + 2}" fill="#5aa8ff" opacity=".7"/>`;
  s += place(contact(uid, CX, 150) + can.markup + br.markup + pot, sx, sy, sc);
  const steamTop = sy - (FLOOR_Y - (potY - potH)) * sc;
  for (let i = 0; i < 3; i++) {
    const x = sx - 40 + i * 40;
    s += `<path d="M${x} ${n(steamTop - 10)}c-30 -40 30 -70 0 -110s30 -70 0 -110" fill="none" stroke="#fff" stroke-width="${14 - i * 3}" stroke-linecap="round" opacity="${0.3 - i * 0.06}"/>`;
  }
  return s + lightWash(uid, "sunw", 560, 430, TIMES.dawn.light, 0.35, 0.8) + vignette(uid, 0.3);
}

// ---------------------------------------------------------------- headlamp

/** Near-pure function (advances ctx.rng in scenes only). Headlamp: front, strap loop 3/4, lens close-up, night beam on a rock. */
function drawHeadlamp(p, ctx) {
  return [lampFront, lampAngle, lampDetail, lampScene][ctx.view](p, ctx);
}

/** Pure function. Elastic strap along path data, with a reflective stripe pattern or plain. */
function strap(p, d, width, back = false) {
  const base = back ? shade(p.strap, -0.3) : p.strap;
  return `<path d="${d}" fill="none" stroke="${shade(base, -0.4)}" stroke-width="${width + 3}"/><path d="${d}" fill="none" stroke="${base}" stroke-width="${width}"/>` +
    (p.strapPattern === "stripe" ? `<path d="${d}" fill="none" stroke="${back ? "#8c9498" : "#dfe6e8"}" stroke-width="${n(width * 0.22)}" stroke-dasharray="14 7"/>` : `<path d="${d}" fill="none" stroke="#fff" stroke-width="${n(width * 0.3)}" opacity=".08"/>`);
}

/** Pure function. Lamp housing facing the viewer, centred at (cx, cy): body, bezel, reflector, LED, button, lumens. glow lights it. */
function lampHousing(p, ctx, cx, cy, glow = false) {
  const {uid} = ctx, w = 220, h = 128;
  let s = `<defs>${radial(`${uid}-refl`, [[0, "#ffffff"], [0.25, "#e7ecee"], [0.55, "#8c969b"], [0.8, "#dfe5e8"], [1, "#6c757a"]], 0.45, 0.42, 0.55)}</defs>` +
    `<rect x="${cx - w / 2 + 10}" y="${cy - h / 2 - 6}" width="${w - 20}" height="${h + 12}" rx="30" fill="${PALETTE.charcoal}"/>`;
  s += lit(uid, "hs", roundedPath([[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]], 36), p.colour, {texture: "dots", hi: 0.3});
  s += `<circle cx="${cx - 18}" cy="${cy}" r="52" fill="${shade(p.colour, -0.45)}"/><circle cx="${cx - 18}" cy="${cy}" r="46" fill="url(#${uid}-refl)"/>` +
    `<circle cx="${cx - 18}" cy="${cy}" r="12" fill="${glow ? "#fffbe6" : "#f3e7b0"}"/><circle cx="${cx - 18}" cy="${cy}" r="5" fill="#fff"/>` +
    `<path d="M${cx - 50} ${cy - 22}a40 40 0 0 1 30 -26" fill="none" stroke="#fff" stroke-width="5" opacity=".7" stroke-linecap="round"/>`;
  s += `<circle cx="${cx + 66}" cy="${cy - 20}" r="11" fill="#5b1f1a"/><circle cx="${cx + 66}" cy="${cy - 20}" r="6" fill="#c4453c"/>` +
    `<text x="${cx + 66}" y="${cy + 30}" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="15" fill="${shade(p.colour, 0.6)}">${esc(p.lumens)}</text>` +
    `<text x="${cx + 66}" y="${cy + 46}" text-anchor="middle" font-family="sans-serif" font-size="10" letter-spacing="1.5" fill="${shade(p.colour, 0.45)}">LUMENS</text>`;
  s += `<rect x="${cx + 30}" y="${cy - h / 2 - 14}" width="50" height="18" rx="8" fill="${PALETTE.charcoal}"/><rect x="${cx + 34}" y="${cy - h / 2 - 12}" width="42" height="6" rx="3" fill="#fff" opacity=".2"/>`;
  if (glow) s += `<defs>${radial(`${uid}-led`, [[0, "#fffdf0", 0.95], [0.3, "#fff2c0", 0.5], [1, "#fff2c0", 0]], 0.5, 0.5, 0.5)}</defs><circle cx="${cx - 18}" cy="${cy}" r="120" fill="url(#${uid}-led)"/>`;
  return s;
}

/** Pure function. Headlamp front: strap loop lying behind, housing upright at the front. */
function lampFront(p, ctx, glow = false, shadow = true) {
  const cy = FLOOR_Y - 140, loopY = FLOOR_Y - 120;
  return (shadow ? contact(ctx.uid, CX, 290) : "") + strap(p, `M${CX - 280} ${loopY}A280 92 0 0 1 ${CX + 280} ${loopY}`, 34, true) +
    strap(p, `M${CX - 280} ${loopY}A280 92 0 0 0 ${CX + 280} ${loopY}`, 34) + lampHousing(p, ctx, CX, cy, glow);
}

/** Pure function. Headlamp 3/4: the strap stands as an upright loop, the housing on its front turned towards the viewer. */
function lampAngle(p, ctx) {
  const {uid} = ctx, rx = 120, ry = 200, ex = CX + 70, ey = FLOOR_Y - 8 - ry, hx = ex - rx + 6, faceSquash = 0.78;
  const top = `${ex} ${ey - ry}`, bottom = `${ex} ${ey + ry}`, faceRight = hx + 220 * faceSquash / 2;
  let s = contact(uid, ex - 30, 190) + strap(p, `M${top}A${rx} ${ry} 0 0 1 ${bottom}`, 36, true) + strap(p, `M${bottom}A${rx} ${ry} 0 0 1 ${top}`, 36);
  s += `<rect x="${hx - 30}" y="${ey - 70}" width="60" height="140" rx="16" fill="${PALETTE.charcoal}"/>`;
  s += lit(uid, "side", `M${n(faceRight - 12)} ${ey - 62}L${n(faceRight + 30)} ${ey - 50}Q${n(faceRight + 38)} ${ey} ${n(faceRight + 30)} ${ey + 50}L${n(faceRight - 12)} ${ey + 62}Z`, shade(p.colour, -0.3), {texture: "", hi: 0.1});
  s += `<g transform="translate(${hx} ${ey}) scale(${faceSquash} 1) translate(${-CX} ${-ey})">${lampHousing(p, ctx, CX, ey)}</g>`;
  return s;
}

/** Pure function. Close-up of the lens, reflector, LEDs and printed lumens (front view scaled up). */
function lampDetail(p, ctx) {
  const cy = FLOOR_Y - 140;
  return `<g transform="translate(400 400) scale(2.7) translate(-400 ${-cy})">${lampFront(p, ctx, false, false)}</g>` + vignette(ctx.uid, 0.3);
}

/** Near-pure function (advances ctx.rng). Headlamp in use: switched on, on a rock at night, its beam across the frame. */
function lampScene(p, ctx) {
  const {uid, rng} = ctx;
  let s = landscape(uid, rng, "night", {horizon: 470, sunX: 640, sunY: 120, stars: 120, snow: 0.2});
  s += groundPlane(uid, "g", 520, "#1a2229", "#0b1014");
  s += rock(uid, "rk", rng, 300, 760, 460, 170, "#3c444b");
  const lx = 300 - 18 * 0.55, ly = 590 - 140 * 0.55;
  s += `<defs>${linear(`${uid}-beam`, [[0, "#fff6d6", 0.7], [1, "#fff6d6", 0]], 0, 0, 1, 0)}</defs><path d="M${n(lx)} ${n(ly - 14)}L820 260V620L${n(lx)} ${n(ly + 14)}Z" fill="url(#${uid}-beam)"/>`;
  s += `<ellipse cx="660" cy="640" rx="200" ry="40" fill="#fff6d6" opacity=".12"/>`;
  s += place(lampFront(p, ctx, true), 300, 600, 0.55);
  return s + vignette(uid, 0.4);
}

// ---------------------------------------------------------------- kinds

/**
 * Near-pure function (advances ctx.rng). Wraps a kind's view drawer with the shared defs of one SVG.
 *
 * Examples:
 *     withDefs(drawBottle)(kinds.bottle.defaults, ctx)  // '<defs>…</defs>…'
 */
function withDefs(drawer) {
  return (params, ctx) => commonDefs(ctx.uid) + drawer(params, ctx);
}

export const kinds = {
  backpack: {
    label: "Backpack",
    defaults: {colour: PALETTE.teal, accent: PALETTE.ember, trim: PALETTE.charcoal, style: "trek", height: 1.0, pockets: 2, lid: true, frontPanel: "zip"},
    spec: {height: {min: 0.8, max: 1.3, step: 0.05}, pockets: {min: 0, max: 3, step: 1}},
    draw: withDefs(drawBackpack),
  },
  tent: {
    label: "Tent",
    defaults: {colour: PALETTE.ember, accent: PALETTE.stone, floor: "#3a3f44", style: "dome", doors: 2, vestibule: true, poles: 2},
    spec: {doors: {min: 1, max: 2, step: 1}, poles: {min: 2, max: 5, step: 1}},
    draw: withDefs(drawTent),
  },
  "sleeping-bag": {
    label: "Sleeping bag",
    defaults: {colour: PALETTE.teal, lining: PALETTE.ember, style: "mummy", baffles: 9, loft: 1.0},
    spec: {baffles: {min: 6, max: 14, step: 1}, loft: {min: 0.8, max: 1.3, step: 0.05}},
    draw: withDefs(drawSleepingBag),
  },
  jacket: {
    label: "Jacket",
    defaults: {colour: PALETTE.teal, accent: PALETTE.ember, style: "down", hood: true, baffles: 7, pockets: 2},
    spec: {baffles: {min: 5, max: 10, step: 1}, pockets: {min: 0, max: 3, step: 1}},
    draw: withDefs(drawJacket),
  },
  boots: {
    label: "Boots",
    defaults: {colour: "#7a5a3c", accent: PALETTE.ember, sole: PALETTE.charcoal, style: "mid", hooks: 3},
    spec: {hooks: {min: 0, max: 5, step: 1}},
    draw: withDefs(drawBoots),
  },
  bottle: {
    label: "Bottle",
    defaults: {colour: PALETTE.teal, cap: PALETTE.charcoal, shape: "bottle", finish: "matte", height: 1.0},
    spec: {height: {min: 0.8, max: 1.3, step: 0.05}},
    draw: withDefs(drawBottle),
  },
  stove: {
    label: "Stove",
    defaults: {colour: PALETTE.gold, accent: PALETTE.ember, canister: "small", arms: 3},
    spec: {arms: {min: 3, max: 4, step: 1}},
    draw: withDefs(drawStove),
  },
  headlamp: {
    label: "Headlamp",
    defaults: {colour: PALETTE.teal, strap: PALETTE.charcoal, strapPattern: "stripe", lumens: 400},
    draw: withDefs(drawHeadlamp),
  },
};

/**
 * Pure function. Studio backdrop for views 0..2: cool fog wall, a soft floor plane and a faint horizon line.
 *
 * Examples:
 *     backdrop({uid: "p1-0"})  // '<defs>…</defs><rect width="800" …/>…'
 */
export function backdrop(ctx) {
  const {uid} = ctx;
  return studio(uid, "#d3dbdb") + `<defs>${linear(`${uid}-floor`, [[0, "#c3cccd", 0], [0.08, "#c3cccd", 0.65], [1, "#aab5b6", 0.9]])}${linear(`${uid}-hz`, [[0, "#fff", 0], [0.5, "#fff", 0.5], [1, "#fff", 0]], 0, 0, 1, 0)}</defs>` +
    `<rect y="560" width="800" height="240" fill="url(#${uid}-floor)"/><rect y="568" width="800" height="3" fill="url(#${uid}-hz)"/>`;
}

/**
 * Pure function. A pine silhouette standing at (x, y) (its base), h tall: stacked tiers and a short trunk.
 *
 * Examples:
 *     pine(100, 500, 60, "#1d2128")  // '<path d="M100 440L…Z" fill="#1d2128"/>'
 */
export function pine(x, y, h, colour) {
  const tiers = 4, w = h * 0.36;
  let d = "";
  for (let i = 0; i < tiers; i++) {
    const top = y - h + (h * 0.8 * i) / tiers, base = top + h * 0.34, half = w * (0.45 + (0.55 * (i + 1)) / tiers);
    d += `M${n(x)} ${n(top)}L${n(x + half)} ${n(base)}L${n(x - half)} ${n(base)}Z`;
  }
  return `<path d="${d}M${n(x - h * 0.03)} ${n(y - h * 0.12)}h${n(h * 0.06)}V${n(y)}h${n(-h * 0.06)}Z" fill="${colour}"/>`;
}

/**
 * Pure function. A small dome tent glowing from inside, base centred at (x, y), w wide: ember fly, lit door,
 * guylines and a warm pool of light on the ground.
 *
 * Examples:
 *     glowingTent("hero", 980, 470, 120)  // '<ellipse … fill="url(#hero-pool)"/>…'
 */
export function glowingTent(uid, x, y, w) {
  const h = w * 0.55, l = x - w / 2, r = x + w / 2;
  const fly = `M${n(l)} ${y}C${n(l + w * 0.04)} ${n(y - h * 0.8)} ${n(x - w * 0.22)} ${n(y - h)} ${x} ${n(y - h)}C${n(x + w * 0.22)} ${n(y - h)} ${n(r - w * 0.04)} ${n(y - h * 0.8)} ${n(r)} ${y}Z`;
  return `<defs>${radial(`${uid}-pool`, [[0, PALETTE.warm, 0.75], [0.4, "#ffb36b", 0.3], [1, "#ffb36b", 0]], 0.5, 0.5, 0.5)}` +
    `${radial(`${uid}-halo`, [[0, "#ffe0a0", 0.55], [1, "#ffe0a0", 0]], 0.5, 0.5, 0.5)}${linear(`${uid}-fly`, [[0, shade(PALETTE.ember, 0.25)], [1, shade(PALETTE.ember, -0.25)]], 0, 0, 1, 1)}</defs>` +
    `<circle cx="${x}" cy="${n(y - h * 0.5)}" r="${n(w * 1.3)}" fill="url(#${uid}-halo)"/><ellipse cx="${x}" cy="${n(y + 4)}" rx="${n(w * 1.6)}" ry="${n(w * 0.28)}" fill="url(#${uid}-pool)"/>` +
    `<path d="M${n(l + 6)} ${n(y - h * 0.45)}L${n(l - w * 0.35)} ${n(y + 6)}M${n(r - 6)} ${n(y - h * 0.45)}L${n(r + w * 0.35)} ${n(y + 6)}" stroke="${PALETTE.stone}" stroke-width="1.2" opacity=".55"/>` +
    `<path d="${fly}" fill="url(#${uid}-fly)"/>` +
    `<path d="M${n(x + w * 0.04)} ${n(y - h)}C${n(x + w * 0.22)} ${n(y - h)} ${n(r - w * 0.04)} ${n(y - h * 0.8)} ${n(r)} ${y}H${n(x + w * 0.16)}Z" fill="#000" opacity=".22"/>` +
    `<path d="M${n(x - w * 0.36)} ${n(y - h * 0.62)}Q${x} ${n(y - h * 1.12)} ${n(x + w * 0.36)} ${n(y - h * 0.62)}" fill="none" stroke="${shade(PALETTE.ember, -0.35)}" stroke-width="2"/>` +
    `<path d="M${n(x - w * 0.02)} ${n(y - h * 0.86)}Q${n(x - w * 0.2)} ${n(y - h * 0.4)} ${n(x - w * 0.24)} ${y}H${n(x + w * 0.12)}Q${n(x + w * 0.06)} ${n(y - h * 0.4)} ${n(x - w * 0.02)} ${n(y - h * 0.86)}Z" fill="#ffe7b0"/>` +
    `<path d="M${n(x - w * 0.02)} ${n(y - h * 0.86)}Q${n(x - w * 0.2)} ${n(y - h * 0.4)} ${n(x - w * 0.24)} ${y}" fill="none" stroke="${PALETTE.warm}" stroke-width="3"/>` +
    `<path d="M${n(l)} ${y}H${n(r)}" stroke="#1d2128" stroke-width="3"/>`;
}

/**
 * Near-pure function (advances ctx.rng). Store banner (1600x600): layered ridgelines at golden hour with a low sun
 * behind the peaks, warm haze between the ranges, and a glowing tent on a pine-dotted shoulder of the near ridge
 * (x ≈ 1000, inside the middle 1000 px). The left ~45% stays low and calm for the overlaid title.
 */
export function hero(ctx) {
  const {uid, rng} = ctx, W = 1600, H = 600, tentX = 1010, tentY = 478, tentW = 110;
  const range = (key, pts, colour, haze, bottom, opts) => mountainRange(uid, key, pts, colour, haze, bottom, opts);
  const mist = (key, y, h, colour, opacity) => `<defs>${linear(`${uid}-${key}`, [[0, colour, 0], [0.5, colour, opacity], [1, colour, 0]])}</defs><rect y="${y}" width="${W}" height="${h}" fill="url(#${uid}-${key})"/>`;
  let s = `<defs>${linear(`${uid}-sky`, [[0, "#22384f"], [0.35, "#5a5f78"], [0.62, "#c98f6f"], [0.82, "#f2c58a"], [1, "#f9e2b0"]])}` +
    `${radial(`${uid}-sun`, [[0, "#fff6d8", 1], [0.05, "#ffe9b8", 0.95], [0.12, "#ffd38a", 0.55], [0.45, "#ffb870", 0.18], [1, "#ffb870", 0]], 0.5, 0.5, 0.5)}` +
    `${linear(`${uid}-calm`, [[0, "#15202d", 0.42], [0.45, "#15202d", 0.12], [0.7, "#15202d", 0]], 0, 0, 1, 0)}</defs>` +
    `<rect width="${W}" height="${H}" fill="url(#${uid}-sky)"/>`;
  for (let i = 0; i < 40; i++) s += `<circle cx="${n(rng() * W * 0.8)}" cy="${n(rng() * 150)}" r="${n(0.5 + rng() * 0.9)}" fill="#fff" opacity="${n(0.15 + rng() * 0.45)}"/>`;
  s += `<circle cx="1180" cy="300" r="620" fill="url(#${uid}-sun)"/><circle cx="1180" cy="300" r="30" fill="#fff8e4"/>`;
  s += range("far", [[-40, 430], [260, 400], [520, 412], [780, 300], [900, 340], [1060, 215], [1200, 318], [1360, 236], [1500, 300], [1640, 270]], "#a8a1b6", "#f2c58a", 540, {snow: 0.24, facet: 0.2});
  s += mist("m1", 350, 160, "#f6cf98", 0.45);
  s += range("mid", [[-40, 482], [220, 462], [500, 472], [720, 390], [860, 428], [1000, 352], [1140, 420], [1320, 372], [1480, 430], [1640, 400]], "#6c6a86", "#c49485", 580, {snow: 0.1, facet: 0.16});
  s += mist("m2", 430, 120, "#e8b48a", 0.35);
  s += range("near", [[-40, 548], [260, 532], [560, 546], [760, 500], [900, tentY + 4], [tentX + 80, tentY], [1180, 440], [1340, 488], [1500, 462], [1640, 500]], "#3b3f4e", "#262a35", H, {facet: 0.1});
  for (const [x, y, h] of [[1150, 456, 46], [1176, 450, 60], [1206, 462, 40], [1270, 476, 52], [1300, 482, 38], [1420, 478, 58], [1452, 470, 44], [860, 512, 34], [826, 520, 44]]) s += pine(x, y, h, "#1c2029");
  s += glowingTent(uid, tentX, tentY, tentW);
  s += `<path d="M-10 ${H}L-10 572Q400 556 760 566T1200 548Q1420 538 1610 552V${H}Z" fill="#1c1f27"/>`;
  return s + `<rect width="${W}" height="${H}" fill="url(#${uid}-calm)"/>`;
}

/**
 * Pure function. Logo mark (120x120): a stacked-stone cairn in a glacier-teal badge with an ember sun behind the peak.
 *
 * Examples:
 *     logo({uid: "logo-cairn"})  // '<defs>…</defs><rect …/>…'
 */
export function logo(ctx) {
  const {uid} = ctx;
  const stones = [[60, 92, 34, 12, "#e7ecea"], [58, 70, 26, 10, "#cfd7d5"], [62, 51, 19, 9, "#e7ecea"], [60, 35, 12, 7, "#cfd7d5"]];
  return `<defs>${linear(`${uid}-bg`, [[0, "#3f8780"], [1, "#1f4f4b"]], 0, 0, 1, 1)}</defs><rect x="4" y="4" width="112" height="112" rx="28" fill="url(#${uid}-bg)"/>` +
    `<circle cx="86" cy="34" r="12" fill="${PALETTE.ember}"/>` +
    stones.map(([x, y, rx, ry, c]) => `<ellipse cx="${x}" cy="${y + 2.5}" rx="${rx}" ry="${ry}" fill="#000" opacity=".25"/><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/><ellipse cx="${x - rx * 0.25}" cy="${y - ry * 0.35}" rx="${rx * 0.55}" ry="${ry * 0.35}" fill="#fff" opacity=".5"/>`).join("");
}
