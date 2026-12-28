/**
 * Ember Hollow Roasters — procedural SVG product art (viewBox 0 0 800 800), the studio backdrop, the hero banner and
 * the logo mark. Key light from the top-left everywhere; products stand on the floor line y = EQUIP_FLOOR.
 *
 * Kinds: coffee-bag, mug, dripper, canister, gift-box (pantry and gifts) and kettle, grinder, french-press, scale
 * (equipment). Shared material helpers (metal, wood, tubes, beans, rooms) come first, then one section per kind.
 */
import {shade, mix, linear, radial, softShadow, grainFilter, studio, esc, inkOn, luminance, n, hexToRgb} from "../../../art/kit.js";

/* ───────────────────────────── materials ───────────────────────────── */

/**
 * Pure function. Hue (degrees), saturation and lightness (0..1) of a hex colour.
 *
 * Examples:
 *     metalHsl("#b87348")  // {h: 23, s: 0.44, l: 0.5}  (rounded)
 */
function metalHsl(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return {h: (h * 60 + 360) % 360, s, l};
}

/** Below this lightness a colour reads as dark powder coat, not bare metal. */
const METAL_DARK_LIGHTNESS = 0.25;
/** Under this saturation a colour is a neutral grey (steel, aluminium). */
const METAL_NEUTRAL_SATURATION = 0.1;
/** Warm metals (copper, brass): saturated, mid lightness. */
const METAL_WARM = {minSaturation: 0.3, minLightness: 0.35, maxLightness: 0.66};

/**
 * Pure function. How a metal part looks: "matte" (powder coat), "brushed" (bare steel/aluminium) or "polished"
 * (mirror copper/brass). An explicit finish other than "matte" wins; "matte" means "as the colour suggests", so the
 * Brushed Steel and Copper swatches of a product whose finish param is "matte" still read as bare metal.
 *
 * Examples:
 *     metalLook("#2a2826", "matte")  // "matte"     (matte black)
 *     metalLook("#b9b6b0", "matte")  // "brushed"   (brushed steel swatch)
 *     metalLook("#b87348", "matte")  // "polished"  (copper swatch)
 *     metalLook("#e8dfcf", "matte")  // "matte"     (cream paint)
 *     metalLook("#2a2826", "polished")  // "polished"
 */
function metalLook(colour, finish = "matte") {
  if (finish !== "matte") return finish;
  const {s, l} = metalHsl(colour);
  if (s < METAL_NEUTRAL_SATURATION && l > METAL_DARK_LIGHTNESS) return "brushed";
  if (s > METAL_WARM.minSaturation && l > METAL_WARM.minLightness && l < METAL_WARM.maxLightness) return "polished";
  return "matte";
}

/**
 * Pure function. Gradient stops across a vertical cylinder (left to right) lit from the top-left: a highlight on the
 * left, a core shadow on the right and a rim reflection at the right edge. Polished metal gets sharp environment bands.
 *
 * Examples:
 *     metalStops("#2a2826", "matte").length  // 6
 *     metalStops("#b87348", "polished")[2]   // [0.17, "#f1dbcc"]  (bright window reflection)
 */
function metalStops(c, look) {
  if (look === "polished") return [[0, shade(c, -0.5)], [0.08, shade(c, -0.05)], [0.17, shade(c, 0.75)], [0.22, shade(c, 0.28)],
    [0.32, shade(c, -0.22)], [0.47, shade(c, 0.18)], [0.62, c], [0.79, shade(c, -0.5)], [0.9, shade(c, -0.25)], [0.96, shade(c, 0.3)], [1, shade(c, -0.4)]];
  if (look === "brushed") return [[0, shade(c, -0.4)], [0.1, shade(c, 0.05)], [0.24, shade(c, 0.5)], [0.36, shade(c, 0.18)],
    [0.56, shade(c, -0.04)], [0.8, shade(c, -0.38)], [0.93, shade(c, -0.12)], [1, shade(c, -0.42)]];
  return [[0, shade(c, -0.2)], [0.16, shade(c, 0.14)], [0.36, shade(c, 0.05)], [0.74, shade(c, -0.3)], [0.92, shade(c, -0.12)], [1, shade(c, -0.32)]];
}

/**
 * Pure function. A filter def that paints fine horizontal brushing streaks inside the element's shape (and nothing
 * else): use on a copy of a shape with a low opacity.
 *
 * Examples:
 *     metalBrushFilter("p1-brush")  // '<filter id="p1-brush" …><feTurbulence baseFrequency="0.004 0.6" …/>…</filter>'
 */
function metalBrushFilter(id, seed = 5) {
  return `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.6" numOctaves="2" seed="${seed}"/>` +
    `<feColorMatrix type="matrix" values="2.2 0 0 0 -0.6  2.2 0 0 0 -0.6  2.2 0 0 0 -0.6  0 0 0 0 1"/><feComposite in2="SourceAlpha" operator="in"/></filter>`;
}

/**
 * Pure function. Gradient stops for a lit wooden part (walnut, oak): warm highlight on the left, deep right edge.
 *
 * Examples:
 *     woodStops("#6b4a33")[0]  // [0, "#4b3424"]
 */
function woodStops(c) {
  return [[0, shade(c, -0.3)], [0.22, shade(c, 0.28)], [0.45, shade(c, 0.08)], [0.8, shade(c, -0.32)], [1, shade(c, -0.5)]];
}

/**
 * Near-pure function (advances rng). Wavy wood-grain lines inside a box, as SVG paths; clip them to the part yourself.
 *
 * Args:
 *     rng (function): Seeded random in [0, 1)
 *     x, y, w, h (number): Box the lines span
 *     colour (string): Wood colour (lines are a darker shade)
 *     count (number): Number of lines
 *     vertical (boolean): Lines run top to bottom (true) or left to right (false)
 *
 * Examples:
 *     woodGrainLines(seeded(1), 0, 0, 40, 200, "#6b4a33", 5, true)  // '<path d="M…" …/>…' (5 paths)
 */
function woodGrainLines(rng, x, y, w, h, colour, count, vertical) {
  const ink = shade(colour, -0.45);
  return Array.from({length: count}, (_, i) => {
    const t = (i + 0.5 + (rng() - 0.5) * 0.6) / count, wave = (rng() - 0.5) * (vertical ? w : h) * 0.18, op = n(0.18 + rng() * 0.22);
    const d = vertical
      ? `M${n(x + w * t)},${n(y)} C${n(x + w * t + wave)},${n(y + h * 0.33)} ${n(x + w * t - wave)},${n(y + h * 0.66)} ${n(x + w * t + wave * 0.5)},${n(y + h)}`
      : `M${n(x)},${n(y + h * t)} C${n(x + w * 0.33)},${n(y + h * t + wave)} ${n(x + w * 0.66)},${n(y + h * t - wave)} ${n(x + w)},${n(y + h * t + wave * 0.5)}`;
    return `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${n(0.8 + rng() * 1.4)}" opacity="${op}"/>`;
  }).join("");
}

/* ───────────────────────────── tubes (spouts, handles, crank arms) ───────────────────────────── */

/** Direction the key light comes from (top-left), unit vector in screen space (y down). */
const TUBE_LIGHT = [-0.6, -0.8];

/**
 * Pure function. Point on a cubic Bezier at t (0..1).
 *
 * Examples:
 *     tubeBezierPoint([[0, 0], [0, 10], [10, 10], [10, 0]], 0.5)  // [5, 7.5]
 */
function tubeBezierPoint([p0, p1, p2, p3], t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
}

/**
 * Pure function. Samples along a chain of cubic Beziers with a width that tapers linearly along each segment.
 * Each sample has its position, unit normal (left of travel) and width, and `lit` = how much the normal faces the key
 * light (-1..1), used to place highlight and shadow bands on the lit side.
 *
 * Args:
 *     segments (Array<{curve: number[][], w: [number, number]}>): Bezier control points and start/end widths
 *     steps (number): Samples per segment
 *
 * Examples:
 *     tubeSamples([{curve: [[0, 0], [10, 0], [20, 0], [30, 0]], w: [10, 4]}], 2).map(s => s.w)  // [10, 7, 4]
 *     tubeSamples([{curve: [[0, 0], [10, 0], [20, 0], [30, 0]], w: [10, 4]}], 2)[0].lit  // 0.8 (normal points up)
 */
function tubeSamples(segments, steps = 14) {
  const out = [];
  segments.forEach(({curve, w}, si) => {
    for (let i = si === 0 ? 0 : 1; i <= steps; i++) {
      const t = i / steps, [x, y] = tubeBezierPoint(curve, t);
      const [ax, ay] = tubeBezierPoint(curve, Math.max(0, t - 0.01)), [bx, by] = tubeBezierPoint(curve, Math.min(1, t + 0.01));
      const len = Math.hypot(bx - ax, by - ay) || 1, nx = (by - ay) / len, ny = -(bx - ax) / len;
      out.push({x, y, nx, ny, w: w[0] + (w[1] - w[0]) * t, lit: nx * TUBE_LIGHT[0] + ny * TUBE_LIGHT[1]});
    }
  });
  return out;
}

/**
 * Pure function. Closed outline path of a tube from tubeSamples.
 *
 * Examples:
 *     tubeOutline(tubeSamples([{curve: [[0, 0], [10, 0], [20, 0], [30, 0]], w: [10, 4]}], 1))  // "M0,5 L30,2 L30,-2 L0,-5 Z"
 */
function tubeOutline(samples) {
  const side = sign => samples.map(s => `${n(s.x + s.nx * s.w / 2 * sign)},${n(s.y + s.ny * s.w / 2 * sign)}`);
  return `M${side(1).join(" L")} L${side(-1).reverse().join(" L")} Z`;
}

/**
 * Pure function. A band along a tube between two offsets given as fractions of the half-width (-1..1, +1 = the normal
 * side). With `lightAware`, both offsets slide towards the lit side by `lit`, so a highlight band follows the light as
 * the tube bends.
 *
 * Examples:
 *     tubeBand(tubeSamples([{curve: [[0, 0], [10, 0], [20, 0], [30, 0]], w: [10, 10]}], 1), -0.2, 0.2, false)
 *     // "M0,-1 L30,-1 L30,1 L0,1 Z"
 */
function tubeBand(samples, from, to, lightAware = true) {
  const edge = f => samples.map(s => {
    const o = (lightAware ? f + s.lit * 0.5 : f) * s.w / 2;
    return `${n(s.x + s.nx * o)},${n(s.y + s.ny * o)}`;
  });
  return `M${edge(from).join(" L")} L${edge(to).reverse().join(" L")} Z`;
}

/* ───────────────────────────── shared scene pieces ───────────────────────────── */

/**
 * Pure function. Convex hull (counter-clockwise in screen space) of points, as [x, y] pairs. Used for the silhouette
 * of extruded shapes.
 *
 * Examples:
 *     equipHull([[0, 0], [2, 0], [1, 1], [2, 2], [0, 2]])  // [[0, 0], [0, 2], [2, 2], [2, 0]]
 */
function equipHull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = list => list.reduce((h, q) => { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); return h; }, []);
  const lower = half(p), upper = half([...p].reverse());
  return [...lower.slice(0, -1), ...upper.slice(0, -1)].reverse();
}

/** Roasted coffee bean colour. */
const EQUIP_BEAN = "#4a2c1c";

/**
 * Pure function. One roasted coffee bean: an oval with its centre crease and a small highlight.
 *
 * Examples:
 *     equipBean(100, 200, 10, 30)  // '<g transform="translate(100,200) rotate(30)">…</g>'
 */
function equipBean(x, y, r, angle, colour = EQUIP_BEAN) {
  return `<g transform="translate(${n(x)},${n(y)}) rotate(${n(angle)})"><ellipse rx="${n(r)}" ry="${n(r * 0.72)}" fill="${colour}"/>` +
    `<ellipse cx="${n(-r * 0.25)}" cy="${n(-r * 0.3)}" rx="${n(r * 0.5)}" ry="${n(r * 0.22)}" fill="${shade(colour, 0.35)}" opacity="0.55"/>` +
    `<path d="M${n(-r * 0.85)},${n(r * 0.05)} C${n(-r * 0.3)},${n(-r * 0.25)} ${n(r * 0.3)},${n(r * 0.3)} ${n(r * 0.85)},${n(-r * 0.05)}" fill="none" stroke="${shade(colour, -0.55)}" stroke-width="${n(r * 0.16)}" stroke-linecap="round"/></g>`;
}

/**
 * Near-pure function (advances rng). A scatter of beans in an ellipse, smaller and denser towards the back.
 *
 * Examples:
 *     equipBeans(seeded(2), 400, 700, 120, 30, 9, 11)  // nine equipBean groups
 */
function equipBeans(rng, cx, cy, rx, ry, count, size) {
  const beans = Array.from({length: count}, () => {
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng());
    return [cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, rng() * 180];
  }).sort((p, q) => p[1] - q[1]);
  return beans.map(([x, y, ang]) => equipBean(x, y, size * (0.85 + (y - cy + ry) / (2 * ry) * 0.3), ang, mix(EQUIP_BEAN, "#2a1810", rng() * 0.6))).join("");
}

/**
 * Pure function. Two or three soft rising steam wisps from (x, y), each rising `height`.
 *
 * Examples:
 *     equipSteam("p1-st", 400, 300, 160)  // '<defs>…</defs><g filter="url(#p1-st-blur)">…</g>'
 */
function equipSteam(id, x, y, height, wisps = 3) {
  const defs = `<defs>${linear(`${id}-fade`, [[0, "#ffffff", 0], [0.5, "#ffffff", 0.5], [1, "#ffffff", 0]], 0, 1, 0, 0)}` +
    `<filter id="${id}-blur" x="-50%" y="-20%" width="200%" height="140%"><feGaussianBlur stdDeviation="${n(height * 0.025)}"/></filter></defs>`;
  const paths = Array.from({length: wisps}, (_, i) => {
    const dx = (i - (wisps - 1) / 2) * height * 0.12, sway = (i % 2 ? 1 : -1) * height * 0.12;
    return `<path d="M${n(x + dx)},${n(y)} C${n(x + dx + sway)},${n(y - height * 0.3)} ${n(x + dx - sway)},${n(y - height * 0.6)} ${n(x + dx + sway * 0.6)},${n(y - height)}" fill="none" stroke="url(#${id}-fade)" stroke-width="${n(height * 0.06)}" stroke-linecap="round"/>`;
  }).join("");
  return `${defs}<g filter="url(#${id}-blur)">${paths}</g>`;
}

/**
 * Near-pure function (advances rng). A warm morning interior for "In use" scenes, 800 x 800: plaster wall with
 * window light falling across it from the top-left, and a wooden counter/table top from `counterY` down.
 *
 * Args:
 *     id (string): Unique id prefix
 *     rng (function): Seeded random
 *     opts.wall (string): Wall colour
 *     opts.wood (string): Counter wood colour
 *     opts.counterY (number): Where the counter meets the wall
 *     opts.tiles (boolean): Draw a tiled backsplash (café counter) instead of plain plaster
 *
 * Examples:
 *     equipRoom("p1", seeded(1), {wall: "#e8d5b9", wood: "#8a5a3a", counterY: 540})  // '<defs>…</defs><rect …/>…'
 */
function equipRoom(id, rng, {wall = "#e8d5b9", wood = "#8a5a3a", counterY = 540, tiles = false} = {}) {
  const sun = "#f6d9a8";
  const defs = `<defs>${linear(`${id}-wall`, [[0, shade(wall, 0.18)], [0.7, wall], [1, shade(wall, -0.16)]])}` +
    linear(`${id}-top`, [[0, shade(wood, -0.35)], [0.25, shade(wood, -0.05)], [1, shade(wood, 0.12)]]) +
    radial(`${id}-sun`, [[0, sun, 0.75], [0.6, sun, 0.35], [1, sun, 0]], 0.35, 0.35, 0.7) +
    linear(`${id}-edge`, [[0, "#000", 0.35], [1, "#000", 0]]) + `</defs>`;
  const wallRect = `<rect width="800" height="${counterY}" fill="url(#${id}-wall)"/>`;
  const tileRows = tiles ? Array.from({length: Math.ceil(counterY / 46)}, (_, r) => {
    const y = counterY - (r + 1) * 46, offset = r % 2 ? 0 : 46;
    const joints = Array.from({length: 10}, (_, c) => `<line x1="${c * 92 + offset}" y1="${y}" x2="${c * 92 + offset}" y2="${y + 46}"/>`).join("");
    return `<line x1="0" y1="${y}" x2="800" y2="${y}"/>${joints}`;
  }).join("") : "";
  const tileLayer = tiles ? `<g stroke="${shade(wall, -0.22)}" stroke-width="2" opacity="0.55">${tileRows}</g>` : "";
  // window light on the wall: four panes skewed down-right, with soft mullion gaps between them
  const pane = (x, y) => `<path d="M${x},${y} l150,40 l-30,150 l-150,-40 Z"/>`;
  const windowLight = `<defs><filter id="${id}-soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="6"/></filter></defs><g fill="url(#${id}-sun)" opacity="0.6" filter="url(#${id}-soft)">${pane(70, -20)}${pane(240, 26)}${pane(36, 150)}${pane(206, 196)}${pane(2, 320)}${pane(172, 366)}</g>`;
  const counter = `<rect y="${counterY}" width="800" height="${800 - counterY}" fill="url(#${id}-top)"/>`;
  const grain = Array.from({length: 22}, (_, i) => {
    const t = (i + rng() * 0.5) / 22, y = counterY + (800 - counterY) * t ** 1.5, wav = (rng() - 0.5) * 8 * (0.3 + t);
    const seam = i % 6 === 5;
    return `<path d="M0,${n(y)} C220,${n(y + wav)} 520,${n(y - wav)} 800,${n(y + wav * 0.6)}" fill="none" stroke="${shade(wood, seam ? -0.6 : -0.4)}" stroke-width="${n(seam ? 1.6 + t * 1.5 : 0.7 + t * 1.6)}" opacity="${n(seam ? 0.55 : 0.12 + rng() * 0.2)}"/>`;
  }).join("");
  const sunOnTop = `<path d="M-40,${counterY + 20} L420,${counterY + 50} L470,${counterY + 200} L-40,${counterY + 170} Z" fill="${sun}" opacity="0.18"/>`;
  const backEdge = `<rect y="${counterY}" width="800" height="14" fill="url(#${id}-edge)"/>`;
  return defs + wallRect + tileLayer + windowLight + counter + grain + sunOnTop + backEdge;
}

/**
 * Pure function. A long soft shadow cast to the right (key light from the top-left) from an object standing at
 * (x, y) with footprint half-width `w` and height `h`.
 *
 * Examples:
 *     equipCastShadow("p1-cs", 400, 650, 80, 300)  // '<defs><filter …/></defs><path … filter="url(#p1-cs)"/>'
 */
function equipCastShadow(id, x, y, w, h, opacity = 0.22) {
  const reach = h * 0.55, lift = h * 0.08;
  return `<defs><filter id="${id}" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="${n(w * 0.12)}"/></filter></defs>` +
    `<path d="M${n(x - w)},${n(y)} L${n(x + w * 0.2)},${n(y - w * 0.12)} L${n(x + w + reach)},${n(y - lift)} L${n(x + w + reach * 0.9)},${n(y + w * 0.12)} L${n(x + w)},${n(y + w * 0.12)} Z" fill="#2b1d16" opacity="${opacity}" filter="url(#${id})"/>`;
}

/**
 * Pure function. A ceramic pour-over cone sitting on a glass carafe of brewed coffee, standing at (x, floorY),
 * scaled by s (s = 1 is about 270 units tall). Returns markup and the point where a pour should land.
 *
 * Examples:
 *     equipPourOver("p1-po", 300, 640, 1).target  // [300, 380]  (centre of the coffee bed)
 */
function equipPourOver(id, x, floorY, s, cone = "#ece4d6") {
  const glassStroke = "#ffffff";
  const defs = `<defs>${linear(`${id}-cf`, [[0, "#5a2e17"], [0.35, "#2a150b"], [1, "#160b06"]], 0, 0, 1, 0)}` +
    linear(`${id}-cone`, [[0, shade(cone, -0.12)], [0.25, shade(cone, 0.35)], [0.6, cone], [1, shade(cone, -0.3)]], 0, 0, 1, 0) +
    `<clipPath id="${id}-clip"><path d="M-70,-10 C-80,-60 -64,-118 -40,-138 L-36,-158 L36,-158 L40,-138 C64,-118 80,-60 70,-10 Q68,0 58,0 L-58,0 Q-68,0 -70,-10 Z"/></clipPath></defs>`;
  const body = "M-70,-10 C-80,-60 -64,-118 -40,-138 L-36,-158 L36,-158 L40,-138 C64,-118 80,-60 70,-10 Q68,0 58,0 L-58,0 Q-68,0 -70,-10 Z";
  const coffee = `<g clip-path="url(#${id}-clip)"><rect x="-90" y="-62" width="180" height="70" fill="url(#${id}-cf)"/><ellipse cx="0" cy="-62" rx="76" ry="7" fill="#7a4a2a"/></g>`;
  const glass = `<path d="${body}" fill="#ffffff" fill-opacity="0.16" stroke="${glassStroke}" stroke-opacity="0.75" stroke-width="2.5"/>` +
    `<path d="M-58,-30 C-64,-70 -52,-112 -34,-130" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity="0.6"/>` +
    `<path d="M56,-40 C60,-74 52,-104 40,-122" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity="0.4"/>`;
  const flange = `<ellipse cx="0" cy="-160" rx="54" ry="10" fill="${shade(cone, -0.25)}"/><ellipse cx="0" cy="-164" rx="54" ry="10" fill="${shade(cone, 0.1)}"/>`;
  const conePath = "M-24,-166 L-84,-262 A84,15 0 0 0 84,-262 L24,-166 A24,6 0 0 1 -24,-166 Z";
  const handle = `<path d="M70,-228 C104,-232 104,-186 64,-192" fill="none" stroke="${shade(cone, -0.15)}" stroke-width="12" stroke-linecap="round"/>`;
  const top = `<ellipse cx="0" cy="-262" rx="84" ry="15" fill="${shade(cone, -0.35)}"/><path d="M-78,-262 Q-60,-280 -40,-268 Q-20,-282 0,-268 Q20,-282 40,-268 Q60,-280 78,-262 A78,12 0 0 1 -78,-262 Z" fill="#f7f1e6"/>` +
    `<ellipse cx="0" cy="-258" rx="66" ry="10" fill="#3a2215"/><ellipse cx="-6" cy="-259" rx="38" ry="5" fill="#6b4329" opacity="0.8"/>`;
  const markup = `${defs}<g transform="translate(${n(x)},${n(floorY)}) scale(${n(s)})">${coffee}${glass}${flange}${handle}<path d="${conePath}" fill="url(#${id}-cone)"/>${top}</g>`;
  return {markup, target: [x, floorY - 258 * s]};
}

/**
 * Pure function. A small stoneware cup of black coffee standing at (x, floorY), scaled by s (s = 1 is ~90 tall).
 *
 * Examples:
 *     equipCup("p1-cup", 600, 700, 1, "#d8ccb6")  // '<defs>…</defs><g transform="translate(600,700) scale(1)">…</g>'
 */
function equipCup(id, x, floorY, s, glaze) {
  const defs = `<defs>${linear(id, [[0, shade(glaze, -0.15)], [0.22, shade(glaze, 0.3)], [0.55, glaze], [1, shade(glaze, -0.35)]], 0, 0, 1, 0)}</defs>`;
  const body = `<path d="M-50,-90 L-44,-12 Q-42,0 -30,0 L30,0 Q42,0 44,-12 L50,-90 A50,10 0 0 1 -50,-90 Z" fill="url(#${id})"/>`;
  const handle = `<path d="M47,-72 C80,-72 80,-28 44,-30" fill="none" stroke="${shade(glaze, -0.2)}" stroke-width="10"/>`;
  const rim = `<ellipse cx="0" cy="-90" rx="50" ry="10" fill="${shade(glaze, 0.2)}"/><ellipse cx="0" cy="-89" rx="44" ry="8" fill="#2a160b"/><ellipse cx="-8" cy="-90" rx="22" ry="3" fill="#7a4a2a" opacity="0.7"/>`;
  return `${defs}<g transform="translate(${n(x)},${n(floorY)}) scale(${n(s)})">${handle}${body}${rim}</g>`;
}

/* ───────────────────────────── kettle ───────────────────────────── */

/** Kettle proportions in local units (origin = body bottom centre, y up is negative). */
const KETTLE = {half: 118, taper: 0.93, height: 210, shoulder: 36, lidHalf: 70, lidDome: 34, baseHeight: 30, baseOverhang: 24, spoutReach: 150, handleReach: 84};

/**
 * Pure function. The spout tip (pour point) of kettleFigure in its local units, and the unit spout direction there.
 *
 * Examples:
 *     kettleTipPoint(-1, 1)  // {x: -268, y: -226.8, dx: -0.79, dy: 0.61}  (approximately)
 */
function kettleTipPoint(dir, fore) {
  const curve = kettleSpoutCurves(dir, fore)[1].curve;
  const [x, y] = tubeBezierPoint(curve, 1), [px, py] = tubeBezierPoint(curve, 0.97), len = Math.hypot(x - px, y - py);
  return {x, y, dx: (x - px) / len, dy: (y - py) / len};
}

/**
 * Pure function. The two Bezier segments (with widths) of the gooseneck spout: out from the low body, up past the
 * shoulder, then out and slightly down to the tip.
 *
 * Examples:
 *     kettleSpoutCurves(1, 1)[0].w  // [30, 17]
 */
function kettleSpoutCurves(dir, fore) {
  const {half: W, height: H, spoutReach: R} = KETTLE, X = v => dir * (W + (v - W) * fore);
  return [
    {curve: [[dir * (W - 16), -44], [X(W + 64), -48], [X(W + 44), -H * 0.72], [X(W + 56), -H * 1.0]], w: [30, 17]},
    {curve: [[X(W + 56), -H * 1.0], [X(W + 64), -H * 1.18], [X(W + R * 0.72), -H * 1.22], [X(W + R), -H * 1.08]], w: [17, 11]},
  ];
}

/**
 * Pure function. A gooseneck kettle in local units (origin = bottom centre of the body, or of the power base when
 * electric). The spout points to `dir` (-1 left, +1 right); `elev` is the camera elevation (ellipse ratio of the
 * rims); `fore` foreshortens the spout and handle for a turned view.
 *
 * Args:
 *     p (Object): Kettle params {colour, handle, finish, electric, thermometer}
 *     id (string): Unique id prefix
 *     opts.dir (number): -1 or 1
 *     opts.elev (number): 0.1 (eye level) .. 0.35 (from above)
 *     opts.fore (number): 1 = profile, < 1 = turned towards the camera
 *     opts.base (boolean): Draw the power base under it (default p.electric)
 *
 * Returns:
 *     {markup: string, lift: number}: lift = how far the lowest point sits below the origin (place origin at floor - lift)
 *
 * Examples:
 *     kettleFigure(kinds.kettle.defaults, "p1", {dir: -1, elev: 0.12, fore: 1}).lift  // 50.98
 */
function kettleFigure(p, id, {dir, elev, fore, base = p.electric}) {
  const {half: W, height: H, shoulder: r, lidHalf: L, lidDome: D, baseHeight: bh, baseOverhang} = KETTLE;
  const c = p.colour, look = metalLook(c, p.finish), e = elev, Rb = W + baseOverhang;
  const baseDark = mix("#1c1a19", c, 0.12);
  const defs = `<defs>${linear(`${id}-kb`, metalStops(c, look), 0, 0, 1, 0)}` +
    linear(`${id}-kv`, [[0, "#ffffff", 0.14], [0.35, "#ffffff", 0], [0.8, "#000000", 0], [1, "#000000", 0.28]]) +
    linear(`${id}-kl`, metalStops(shade(c, 0.06), look), 0, 0, 1, 0) +
    linear(`${id}-kw`, woodStops(p.handle), 0, 0, 1, 0) +
    linear(`${id}-kbase`, [[0, shade(baseDark, 0.08)], [0.25, shade(baseDark, 0.22)], [0.7, baseDark], [1, shade(baseDark, -0.4)]], 0, 0, 1, 0) +
    (look === "brushed" ? metalBrushFilter(`${id}-brush`) : "") + `</defs>`;

  const Wt = W * KETTLE.taper;
  const body = `M${n(-Wt)},${-H + r} C${n(-Wt)},${n(-H + r * 0.25)} ${n(-Wt + r * 0.35)},${-H} ${n(-(Wt - r))},${-H} A${n(Wt - r)},${n((Wt - r) * e)} 0 0 1 ${n(Wt - r)},${-H} ` +
    `C${n(Wt - r * 0.35)},${-H} ${n(Wt)},${n(-H + r * 0.25)} ${n(Wt)},${-H + r} L${W},0 A${W},${n(W * e)} 0 0 1 ${-W},0 Z`;
  const bodyLayers = `<path d="${body}" fill="url(#${id}-kb)"/>` +
    (look === "brushed" ? `<path d="${body}" fill="#000" filter="url(#${id}-brush)" opacity="0.07"/>` : "") +
    `<path d="${body}" fill="url(#${id}-kv)"/>` +
    // shoulder catch light and a warm bounce from the floor along the bottom edge
    `<path d="M${n(-Wt + 5)},${-H + r * 0.7} A${n(Wt - 5)},${n((Wt - 5) * e)} 0 0 0 ${n(Wt - 5)},${-H + r * 0.7}" fill="none" stroke="#fff" stroke-width="${look === "matte" ? 3 : 4}" opacity="${look === "matte" ? 0.22 : 0.45}"/>` +
    `<path d="M${-W + 4},-4 A${W - 4},${n((W - 4) * e)} 0 0 0 ${W - 4},-4" fill="none" stroke="${shade(c, 0.45)}" stroke-width="3" opacity="0.3"/>` +
    (look === "matte" ? "" : `<rect x="${n(-W * 0.66)}" y="${-H + r + 6}" width="${look === "polished" ? 10 : 18}" height="${H - r - 30}" rx="6" fill="#fff" opacity="${look === "polished" ? 0.55 : 0.18}"/>`);

  // top ring around the lid, then the domed lid and its knob (or dial thermometer)
  const ring = `<ellipse cx="0" cy="${-H}" rx="${n(Wt - r)}" ry="${n((Wt - r) * e)}" fill="${shade(c, look === "matte" ? 0.08 : 0.2)}"/>` +
    `<ellipse cx="0" cy="${-H}" rx="${L + 4}" ry="${n((L + 4) * e)}" fill="${shade(c, -0.55)}"/>`;
  const lid = `M${-L},${-H} C${n(-L * 0.95)},${n(-H - D * 0.75)} ${n(-L * 0.5)},${-H - D} 0,${-H - D} C${n(L * 0.5)},${-H - D} ${n(L * 0.95)},${n(-H - D * 0.75)} ${L},${-H} A${L},${n(L * e)} 0 0 1 ${-L},${-H} Z`;
  const lidLayers = `<path d="${lid}" fill="url(#${id}-kl)"/><path d="${lid}" fill="url(#${id}-kv)" opacity="0.7"/>` +
    `<path d="M${n(-L * 0.7)},${n(-H - D * 0.55)} Q${n(-L * 0.4)},${n(-H - D * 0.95)} ${n(-L * 0.05)},${n(-H - D * 0.98)}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="${look === "matte" ? 0.2 : 0.5}"/>`;
  const knobTop = -H - D;
  const knob = p.thermometer
    ? `<rect x="-5" y="${knobTop - 22}" width="10" height="24" fill="${shade(c, -0.3)}"/>` +
      `<circle cx="0" cy="${knobTop - 44}" r="27" fill="${shade("#b9b6b0", -0.2)}"/><circle cx="0" cy="${knobTop - 44}" r="23" fill="#f4efe6"/>` +
      Array.from({length: 11}, (_, i) => { const a = Math.PI * (0.8 + i * 0.14); return `<line x1="${n(Math.cos(a) * 17)}" y1="${n(knobTop - 44 + Math.sin(a) * 17)}" x2="${n(Math.cos(a) * 21)}" y2="${n(knobTop - 44 + Math.sin(a) * 21)}" stroke="#2b1d16" stroke-width="1.6"/>`; }).join("") +
      `<path d="M${n(Math.cos(Math.PI * 0.85) * 16)},${n(knobTop - 44 + Math.sin(Math.PI * 0.85) * 16)} A16,16 0 0 1 ${n(Math.cos(Math.PI * 1.55) * 16)},${n(knobTop - 44 + Math.sin(Math.PI * 1.55) * 16)}" fill="none" stroke="#b4532f" stroke-width="3" opacity="0.7"/>` +
      `<line x1="0" y1="${knobTop - 44}" x2="12" y2="${knobTop - 58}" stroke="#b4532f" stroke-width="2.4" stroke-linecap="round"/><circle cx="0" cy="${knobTop - 44}" r="3" fill="#2b1d16"/>` +
      `<path d="M-18,${knobTop - 54} A22,22 0 0 1 2,${knobTop - 66}" fill="none" stroke="#fff" stroke-width="3" opacity="0.7"/>`
    : `<path d="M-12,${knobTop + 2} L-10,${knobTop - 18} Q-10,${knobTop - 27} 0,${knobTop - 27} Q10,${knobTop - 27} 10,${knobTop - 18} L12,${knobTop + 2} Z" fill="url(#${id}-kw)"/>` +
      `<ellipse cx="-3" cy="${knobTop - 19}" rx="3" ry="5" fill="#fff" opacity="0.3"/>`;

  // gooseneck spout: shadow band away from the light, highlight band on the lit side, dark opening at the tip
  const spout = tubeSamples(kettleSpoutCurves(dir, fore));
  const spoutMid = look === "matte" ? shade(c, 0.02) : look === "polished" ? shade(c, -0.08) : shade(c, -0.04);
  const tip = kettleTipPoint(dir, fore), tipW = 11;
  const spoutLayers = `<path d="${tubeOutline(spout)}" fill="${spoutMid}"/>` +
    `<path d="${tubeBand(spout, -1, -0.35)}" fill="${shade(c, -0.45)}" opacity="0.7"/>` +
    `<path d="${tubeBand(spout, 0.15, 0.55)}" fill="${shade(c, look === "matte" ? 0.18 : 0.55)}" opacity="${look === "matte" ? 0.7 : 0.85}"/>` +
    (look === "polished" ? `<path d="${tubeBand(spout, 0.3, 0.42)}" fill="#fff" opacity="0.7"/>` : "") +
    `<ellipse cx="${n(tip.x)}" cy="${n(tip.y)}" rx="${tipW * 0.5}" ry="${tipW * 0.26}" transform="rotate(${n(Math.atan2(tip.dy, tip.dx) * 180 / Math.PI + 90)} ${n(tip.x)} ${n(tip.y)})" fill="${shade(c, -0.7)}" stroke="${shade(c, 0.3)}" stroke-width="1.5"/>` +
    `<path d="M${dir * (W - 6)},-62 L${dir * (W + 4)},-60 L${dir * (W + 4)},-26 L${dir * (W - 6)},-24 Z" fill="${shade(c, -0.25)}"/>`;

  // counterweighted walnut handle on the far side, on two short metal posts
  const h = -dir, HX = v => h * (W + (v - W) * fore);
  const handle = tubeSamples([
    {curve: [[HX(W + 14), -H + 30], [HX(W + 80), -H + 24], [HX(W + KETTLE.handleReach), -H + 64], [HX(W + 76), -H * 0.52]], w: [24, 26]},
    {curve: [[HX(W + 76), -H * 0.52], [HX(W + 68), -H * 0.3], [HX(W + 40), -54], [HX(W + 12), -48]], w: [26, 20]},
  ]);
  const wallAt = y => W + (Wt - W) * (-y) / (H - r);   // body half-width at height y (the body tapers)
  const posts = [[-H + 30, 12], [-48, 10]].map(([y, t]) => { const inner = h * (wallAt(y) - 6); return `<rect x="${n(Math.min(inner, HX(W + 18)))}" y="${y - t / 2}" width="${n(Math.abs(HX(W + 18) - inner))}" height="${t}" rx="3" fill="${shade(c, look === "matte" ? -0.2 : -0.1)}"/>`; }).join("");
  const handleLayers = posts + `<path d="${tubeOutline(handle)}" fill="${p.handle}"/>` +
    `<path d="${tubeBand(handle, -1, -0.3)}" fill="${shade(p.handle, -0.45)}" opacity="0.8"/>` +
    `<path d="${tubeBand(handle, 0.1, 0.5)}" fill="${shade(p.handle, 0.35)}" opacity="0.75"/>` +
    [-0.55, -0.1, 0.35].map(f => `<path d="${tubeBand(handle, f, f + 0.05, false)}" fill="${shade(p.handle, -0.5)}" opacity="0.25"/>`).join("");

  // power base: a low puck with a steel ring, a status LED and a toggle
  const baseLayers = base
    ? `<path d="M${-Rb},0 L${-Rb},${bh} A${Rb},${n(Rb * e)} 0 0 0 ${Rb},${bh} L${Rb},0 Z" fill="url(#${id}-kbase)"/>` +
      `<ellipse cx="0" cy="0" rx="${Rb}" ry="${n(Rb * e)}" fill="${shade(baseDark, 0.12)}"/>` +
      `<ellipse cx="0" cy="0" rx="${Rb - 3}" ry="${n((Rb - 3) * e)}" fill="none" stroke="#d8d4cc" stroke-width="2" opacity="0.6"/>` +
      `<circle cx="${n(-Rb * 0.42)}" cy="${n(bh * 0.55 + Rb * e * 0.92)}" r="4" fill="#f0a24a"/><circle cx="${n(-Rb * 0.42)}" cy="${n(bh * 0.55 + Rb * e * 0.92)}" r="9" fill="#f0a24a" opacity="0.25"/>` +
      `<rect x="${n(Rb * 0.22)}" y="${n(bh * 0.3 + Rb * e * 0.95)}" width="26" height="10" rx="5" fill="${shade(baseDark, 0.25)}"/>`
    : "";
  const bodyShift = base ? `transform="translate(0,${-4})"` : "";
  const markup = `${defs}${baseLayers}<g ${bodyShift}>${handleLayers}${spoutLayers}${bodyLayers}${ring}${lidLayers}${knob}</g>`;
  return {markup, lift: base ? bh + Rb * e : W * e};
}

/** Floor line for studio views 0..2 (shared with the other kinds in this store). */
const EQUIP_FLOOR = 652;

/**
 * Pure function. Close-up of the kettle's spout tip pouring a thin stream onto a blooming coffee bed (view 2).
 *
 * Examples:
 *     kettleDetail(kinds.kettle.defaults, "p1")  // '<defs>…</defs>…' (800 x 800 content, drawn over the backdrop)
 */
function kettleDetail(p, id) {
  const c = p.colour, look = metalLook(c, p.finish);
  const spout = tubeSamples([
    {curve: [[-60, 900], [80, 820], [160, 560], [230, 400]], w: [96, 70]},
    {curve: [[230, 400], [290, 262], [420, 210], [540, 300]], w: [70, 44]},
  ], 20);
  const [tx, ty] = [540, 300], ang = Math.atan2(300 - 262, 540 - 488) * 180 / Math.PI;
  const mid = look === "matte" ? shade(c, 0.02) : shade(c, -0.06);
  const stream = `M${tx + 6},${ty + 14} C${tx + 18},${ty + 70} ${tx + 22},${ty + 180} ${tx + 22},${ty + 420}`;
  const defs = `<defs>${linear(`${id}-water`, [[0, "#ffffff", 0.85], [0.5, "#dfe9ee", 0.55], [1, "#ffffff", 0.7]], 0, 0, 1, 0)}` +
    radial(`${id}-bed`, [[0, "#6b3f22"], [0.55, "#4a2a17"], [1, "#2a170c"]], 0.45, 0.4, 0.6) +
    linear(`${id}-cone`, [[0, "#d9cfbf"], [0.3, "#f6f0e6"], [1, "#c9bda9"]], 0, 0, 1, 0) + `</defs>`;
  const bed = `<path d="M240,800 L270,700 A330,70 0 0 1 900,700 L900,800 Z" fill="url(#${id}-cone)"/>` +
    `<ellipse cx="585" cy="705" rx="300" ry="58" fill="#f7f1e6"/><ellipse cx="585" cy="712" rx="270" ry="48" fill="url(#${id}-bed)"/>` +
    Array.from({length: 26}, (_, i) => { const a = i * 2.4, d = 30 + (i * 37) % 200; return `<circle cx="${n(570 + Math.cos(a) * d)}" cy="${n(716 + Math.sin(a) * d * 0.18)}" r="${n(2 + (i % 4))}" fill="#c08a55" opacity="0.6"/>`; }).join("") +
    `<ellipse cx="562" cy="722" rx="40" ry="9" fill="#c08a55" opacity="0.55"/><ellipse cx="562" cy="722" rx="22" ry="5" fill="#e6c08f" opacity="0.7"/>`;
  const water = `<path d="${stream}" fill="none" stroke="url(#${id}-water)" stroke-width="9" stroke-linecap="round"/>` +
    `<path d="${stream}" fill="none" stroke="#fff" stroke-width="2.5" opacity="0.9" transform="translate(-2,0)"/>` +
    `<path d="M${tx - 4},${ty + 8} C${tx + 6},${ty + 30} ${tx + 10},${ty + 20} ${tx + 12},${ty + 18}" fill="none" stroke="#fff" stroke-width="5" opacity="0.6"/>`;
  const tube = `<path d="${tubeOutline(spout)}" fill="${mid}"/>` +
    `<path d="${tubeBand(spout, -1, -0.3)}" fill="${shade(c, -0.5)}" opacity="0.75"/>` +
    `<path d="${tubeBand(spout, 0.1, 0.55)}" fill="${shade(c, look === "matte" ? 0.16 : 0.5)}" opacity="0.8"/>` +
    `<path d="${tubeBand(spout, 0.32, 0.42)}" fill="#fff" opacity="${look === "matte" ? 0.18 : 0.65}"/>` +
    `<path d="${tubeBand(spout, -0.92, -0.82)}" fill="${shade(c, 0.35)}" opacity="0.35"/>`;
  const lip = `<ellipse cx="${tx}" cy="${ty}" rx="22" ry="10" transform="rotate(${n(ang + 90)} ${tx} ${ty})" fill="${shade(c, -0.75)}" stroke="${shade(c, look === "matte" ? 0.25 : 0.6)}" stroke-width="3"/>`;
  return defs + bed + softShadow(`${id}-ds`, 420, 820, 260, 26, 0.2) + tube + lip + water + equipSteam(`${id}-st`, tx - 10, ty - 30, 170, 2);
}

/**
 * Near-pure function (advances rng). The kettle in use: lifted off its base on a sunlit café counter, pouring a thin
 * stream into a pour-over cone on a carafe, with beans and a cup (view 3, a full 800 x 800 scene).
 *
 * Examples:
 *     kettleScene(kinds.kettle.defaults, "p1", seeded(3))  // '<defs>…</defs><rect …/>…'
 */
function kettleScene(p, id, rng) {
  const counterY = 500, floor = 700, s = 1.06, tilt = -24, kx = 590, ky = 560;
  const room = equipRoom(`${id}-room`, rng, {wall: "#e9d6bb", wood: "#9a6a44", counterY, tiles: true});
  const pour = equipPourOver(`${id}-po`, 245, floor, 1.18);
  const kettle = kettleFigure(p, `${id}-k`, {dir: -1, elev: 0.14, fore: 0.95, base: false});
  const tip = kettleTipPoint(-1, 0.95), rad = tilt * Math.PI / 180;
  const tipX = kx + s * (tip.x * Math.cos(rad) - (tip.y - 0) * Math.sin(rad)), tipY = ky + s * (tip.x * Math.sin(rad) + tip.y * Math.cos(rad));
  const [bx, by] = pour.target;
  const stream = `M${n(tipX)},${n(tipY + 3)} C${n(tipX - 16)},${n(tipY + 30)} ${n(bx + 8)},${n(by - 60)} ${n(bx + 6)},${n(by)}`;
  const baseLeft = p.electric ? (() => {
    const b = kettleFigure(p, `${id}-b`, {dir: -1, elev: 0.14, fore: 1, base: true});
    return `<g transform="translate(640,${floor + 20}) scale(0.8)"><g clip-path="url(#${id}-baseclip)">${b.markup}</g></g>`;
  })() : "";
  const baseClip = `<defs><clipPath id="${id}-baseclip"><rect x="-200" y="-6" width="400" height="80"/></clipPath></defs>`;
  return room + equipCastShadow(`${id}-cs1`, 250, floor, 80, 270) + pour.markup +
    softShadow(`${id}-cup`, 120, 742, 60, 10, 0.3) + equipCup(`${id}-cupg`, 120, 742, 0.9, "#d8ccb6") +
    baseClip + (p.electric ? softShadow(`${id}-bs`, 640, floor + 24, 120, 12, 0.35) : "") + baseLeft +
    `<path d="${stream}" fill="none" stroke="#fff" stroke-width="4.5" opacity="0.75" stroke-linecap="round"/>` +
    `<path d="${stream}" fill="none" stroke="#cfe0e6" stroke-width="1.6" opacity="0.9" transform="translate(1.5,0)"/>` +
    `<g transform="translate(${kx},${ky}) rotate(${tilt}) scale(${s})">${kettle.markup}</g>` +
    equipSteam(`${id}-st`, bx, by - 20, 150) + equipBeans(rng, 470, 752, 150, 22, 14, 11);
}

/* ───────────────────────────── solid geometry ───────────────────────────── */

/**
 * Pure function. The visible side of an upright cylinder of radius R between screen heights yTop < yBottom, seen with
 * rim ellipse ratio e: the band between the front halves of the two rim ellipses.
 *
 * Examples:
 *     equipCylinderSide(10, -20, 0, 0.2)  // "M-10,-20 A10,2 0 0 0 10,-20 L10,0 A10,2 0 0 1 -10,0 Z"
 */
function equipCylinderSide(R, yTop, yBottom, e, x = 0) {
  return `M${n(x - R)},${n(yTop)} A${n(R)},${n(R * e)} 0 0 0 ${n(x + R)},${n(yTop)} L${n(x + R)},${n(yBottom)} A${n(R)},${n(R * e)} 0 0 1 ${n(x - R)},${n(yBottom)} Z`;
}

/**
 * Pure function. Vertical flute/knurl lines around the front of a cylinder (spaced by the cosine, so they bunch up
 * at the edges like real grooves), as SVG lines.
 *
 * Examples:
 *     equipFlutes(10, -20, 0, 0.2, 3, "#000", 0.3)  // three <line> elements
 */
function equipFlutes(R, yTop, yBottom, e, count, colour, opacity, x = 0) {
  return Array.from({length: count}, (_, i) => {
    const a = Math.PI * (i + 0.5) / count, lx = x - R * Math.cos(a), dy = R * e * Math.sin(a);
    return `<line x1="${n(lx)}" y1="${n(yTop + dy)}" x2="${n(lx)}" y2="${n(yBottom + dy)}" stroke="${colour}" stroke-width="${n(0.6 + 1.6 * Math.sin(a))}" opacity="${opacity}"/>`;
  }).join("");
}

/**
 * Pure function. Points around a rounded rectangle centred on 0 with half-sizes a, b and corner radius r.
 *
 * Examples:
 *     equipRoundRect(10, 5, 0, 1)  // [[10, 5], [10, 5], [-10, 5], [-10, 5], [-10, -5], [-10, -5], [10, -5], [10, -5]]
 */
function equipRoundRect(a, b, r, steps = 6) {
  const corners = [[a - r, b - r, 0], [-(a - r), b - r, 90], [-(a - r), -(b - r), 180], [a - r, -(b - r), 270]];
  return corners.flatMap(([cx, cy, start]) => Array.from({length: steps + 1}, (_, i) => {
    const t = (start + 90 * i / steps) * Math.PI / 180;
    return [n(cx + Math.cos(t) * r), n(cy + Math.sin(t) * r)];
  }));
}

/**
 * Pure function. SVG path through points, closed.
 *
 * Examples:
 *     equipPoly([[0, 0], [10, 0], [5, 8]])  // "M0,0 L10,0 L5,8 Z"
 */
function equipPoly(points) {
  return `M${points.map(([x, y]) => `${n(x)},${n(y)}`).join(" L")} Z`;
}

/**
 * Pure function. A rounded box (half-sizes a across, b deep, corner radius r, `height` tall) standing on the floor,
 * turned by theta (radians) and seen from above with top-face squash k. Origin = floor under its centre.
 * Returns the silhouette and top face (points), the x where the front-right corner shows (0..1 across the
 * silhouette, for the face-break in the side gradient), and SVG matrices that map flat drawings onto the faces:
 * mTop (u right, v towards the camera), mFront (u right, y up negative from the floor), mSide (v, y).
 *
 * Examples:
 *     equipPrism(100, 50, 10, 30, 0, 0.5).mTop  // "matrix(1,0,-0,0.5,0,-30)"
 *     equipPrism(100, 50, 10, 30, 0, 0.5).cornerFrac  // 1
 */
function equipPrism(a, b, r, height, theta, k) {
  const c = Math.cos(theta), s = Math.sin(theta);
  const proj = ([u, v]) => [u * c - v * s, (u * s + v * c) * k];
  const ring = equipRoundRect(a, b, r).map(proj), top = ring.map(([x, y]) => [x, y - height]);
  const hull = equipHull([...top, ...ring]), xs = hull.map(q => q[0]), minX = Math.min(...xs), maxX = Math.max(...xs);
  const m = (...v) => `matrix(${v.map(n).join(",")})`;
  return {
    hull, top, minX, maxX, bottom: Math.max(...hull.map(q => q[1])),
    cornerFrac: n((proj([a, b])[0] - minX) / (maxX - minX)),
    mTop: m(c, k * s, -s, k * c, 0, -height), mFront: m(c, k * s, 0, 1, -b * s, b * c * k), mSide: m(-s, k * c, 0, 1, a * c, a * s * k),
  };
}

/**
 * Pure function. Side-gradient stops for an equipPrism in a matte finish: the front face lit from the left, then a
 * darker side face after the corner at cornerFrac.
 *
 * Examples:
 *     equipPrismStops("#2a2826", 1).length  // 4  (front view: one face)
 */
function equipPrismStops(c, cornerFrac) {
  if (cornerFrac > 0.97) return [[0, shade(c, -0.12)], [0.2, shade(c, 0.14)], [0.75, shade(c, -0.12)], [1, shade(c, -0.35)]];
  return [[0, shade(c, 0.06)], [cornerFrac * 0.4, shade(c, 0.16)], [cornerFrac - 0.03, shade(c, -0.06)], [cornerFrac + 0.01, shade(c, -0.3)], [1, shade(c, -0.42)]];
}

/**
 * Near-pure function (advances rng). A shallow stoneware bowl heaped with beans at (x, y) (rim centre), rim radius R.
 *
 * Examples:
 *     equipBowl("p1-bw", seeded(1), 150, 700, 70, "#d8ccb6")  // '<defs>…</defs>…'
 */
function equipBowl(id, rng, x, y, R, glaze) {
  const e = 0.3, depth = R * 0.55;
  const defs = `<defs>${linear(id, [[0, shade(glaze, -0.1)], [0.25, shade(glaze, 0.3)], [0.6, glaze], [1, shade(glaze, -0.35)]], 0, 0, 1, 0)}</defs>`;
  const body = `<path d="M${n(x - R)},${n(y)} C${n(x - R)},${n(y + depth)} ${n(x - R * 0.4)},${n(y + depth + R * e * 0.6)} ${n(x)},${n(y + depth + R * e * 0.6)} C${n(x + R * 0.4)},${n(y + depth + R * e * 0.6)} ${n(x + R)},${n(y + depth)} ${n(x + R)},${n(y)} Z" fill="url(#${id})"/>`;
  const rim = `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(R)}" ry="${n(R * e)}" fill="${shade(glaze, -0.25)}"/>`;
  return defs + softShadow(id, x, y + depth + R * e * 0.4, R * 0.9, R * 0.12, 0.3) + body + rim +
    equipBeans(rng, x, y - R * e * 0.1, R * 0.8, R * e * 0.75, 16, R * 0.13) + equipBeans(rng, x, y - R * e * 0.5, R * 0.5, R * e * 0.4, 6, R * 0.13);
}

/* ───────────────────────────── grinder ───────────────────────────── */

/** Hand grinder proportions in local units (origin = floor under the body, y up negative). */
const GRINDER = {R: 60, cupTop: 118, neck: 124, woodLow: 178, woodHigh: 276, bodyTop: 330, collar: 346, capTop: 360, armY: 386, arm: 160, knob: 76};
/** Burr grinder proportions: box half-width, half-depth, corner radius, height; hopper radii and height. */
const GRINDER_BURR = {a: 92, b: 120, r: 30, height: 300, hopperLow: 50, hopperHigh: 78, hopperTall: 150};

/**
 * Pure function. A hand grinder (tall cylinder: knurled catch cup, body with a wooden grip band, steel collar, crank
 * arm with a wooden knob) in local units, origin = floor under the body centre.
 *
 * Args:
 *     p (Object): {colour, accent}
 *     id (string): Unique id prefix
 *     opts.e (number): Rim ellipse ratio (camera elevation)
 *     opts.armDir (number): Crank arm towards -1 left / +1 right
 *     opts.fore (number): Arm foreshortening (1 = side on)
 *     opts.cupAside (boolean): The catch cup is unscrewed and stands beside the grinder, full of grounds
 *
 * Examples:
 *     grinderHandFigure({colour: "#4a4c4f", accent: "#7a5235"}, "p1", {e: 0.14, armDir: 1, fore: 1, cupAside: false})
 *     // '<defs>…</defs><g>…</g>'
 */
function grinderHandFigure(p, id, {e, armDir, fore, cupAside}) {
  const G = GRINDER, R = G.R, c = p.colour, look = metalLook(c, "matte"), steel = "#c4c1bb", w = p.accent;
  const defs = `<defs>${linear(`${id}-gb`, metalStops(c, look), 0, 0, 1, 0)}${linear(`${id}-gs`, metalStops(steel, "brushed"), 0, 0, 1, 0)}` +
    linear(`${id}-gw`, woodStops(w), 0, 0, 1, 0) + linear(`${id}-gv`, [[0, "#fff", 0.12], [0.5, "#fff", 0], [1, "#000", 0.22]]) +
    `<clipPath id="${id}-band"><path d="${equipCylinderSide(R + 1, -G.woodHigh, -G.woodLow, e)}"/></clipPath>` +
    (look === "brushed" ? metalBrushFilter(`${id}-brush`, 11) : "") + `</defs>`;
  const side = (r, top, bottom, fill) => `<path d="${equipCylinderSide(r, top, bottom, e)}" fill="${fill}"/>`;
  const seam = (r, y, op = 0.6) => `<path d="M${-r},${y} A${r},${n(r * e)} 0 0 0 ${r},${y}" fill="none" stroke="${shade(c, -0.6)}" stroke-width="2" opacity="${op}"/>` +
    `<path d="M${-r},${y + 2.5} A${r},${n(r * e)} 0 0 0 ${r},${y + 2.5}" fill="none" stroke="#fff" stroke-width="1.2" opacity="0.25"/>`;
  const shift = cupAside ? G.neck - 10 : 0;
  const neck = side(R - 5, -G.neck, -G.cupTop + 10, shade(c, -0.35)) +
    Array.from({length: 3}, (_, i) => `<path d="M${-R + 5},${-G.cupTop - 4 + i * 4 + 8} A${R - 5},${n((R - 5) * e)} 0 0 0 ${R - 5},${-G.cupTop - 4 + i * 4 + 8}" fill="none" stroke="${shade(c, 0.2)}" stroke-width="1" opacity="0.5"/>`).join("");
  const cup = (x0) => `<g transform="translate(${x0},0)">${side(R, -G.cupTop, 0, `url(#${id}-gb)`)}${side(R, -G.cupTop, 0, `url(#${id}-gv)`)}` +
    equipFlutes(R, -78, -22, e, 34, shade(c, -0.5), 0.35) + equipFlutes(R, -78, -22, e, 17, shade(c, 0.5), 0.18) + seam(R, -82, 0.4) + seam(R, -18, 0.4) +
    (cupAside ? `<ellipse cx="0" cy="${-G.cupTop}" rx="${R}" ry="${n(R * e)}" fill="${shade(c, 0.15)}"/><ellipse cx="0" cy="${-G.cupTop}" rx="${R - 5}" ry="${n((R - 5) * e)}" fill="#3a2214"/>` +
      `<ellipse cx="-4" cy="${-G.cupTop - 4}" rx="${R - 14}" ry="${n((R - 14) * e)}" fill="#5a3620"/>` +
      Array.from({length: 40}, (_, i) => `<circle cx="${n(Math.cos(i * 2.39) * (R - 12) * Math.sqrt((i + 0.5) / 40))}" cy="${n(-G.cupTop - 3 + Math.sin(i * 2.39) * (R - 12) * e * Math.sqrt((i + 0.5) / 40))}" r="1.6" fill="${i % 2 ? "#7a4a2a" : "#2a170c"}"/>`).join("") : "") + `</g>`;
  const body = side(R, -G.bodyTop, -G.neck, `url(#${id}-gb)`) +
    (look === "brushed" ? `<path d="${equipCylinderSide(R, -G.bodyTop, -G.neck, e)}" fill="#000" filter="url(#${id}-brush)" opacity="0.06"/>` : "") +
    side(R, -G.bodyTop, -G.neck, `url(#${id}-gv)`) + seam(R, -G.neck, 0.7);
  const band = `<path d="${equipCylinderSide(R + 1, -G.woodHigh, -G.woodLow, e)}" fill="url(#${id}-gw)"/>` +
    `<g clip-path="url(#${id}-band)">${equipFlutes(R + 1, -G.woodHigh - 4, -G.woodLow + 4, e, 22, shade(w, -0.5), 0.22)}</g>` +
    seam(R + 1, -G.woodHigh, 0.5) + seam(R + 1, -G.woodLow, 0.5);
  const collar = side(R + 4, -G.collar, -G.bodyTop, `url(#${id}-gs)`) + seam(R + 4, -G.bodyTop, 0.5) +
    `<ellipse cx="0" cy="${-G.collar}" rx="${R + 4}" ry="${n((R + 4) * e)}" fill="${shade(steel, 0.2)}"/>` +
    `<path d="M-40,${-G.collar} C-40,${-G.capTop + 2} -22,${-G.capTop} 0,${-G.capTop} C22,${-G.capTop} 40,${-G.capTop + 2} 40,${-G.collar} A40,${n(40 * e)} 0 0 1 -40,${-G.collar} Z" fill="url(#${id}-gs)"/>` +
    `<rect x="-6" y="${-G.armY + 2}" width="12" height="${G.armY - G.capTop}" fill="url(#${id}-gs)"/>`;
  const ax = armDir * G.arm * fore, ay = -G.armY - 14;
  const arm = tubeSamples([{curve: [[0, -G.armY], [ax * 0.35, -G.armY - 2], [ax * 0.7, ay + 4], [ax, ay]], w: [24, 15]}]);
  const armLayers = `<path d="${tubeOutline(arm)}" fill="${shade(steel, -0.1)}"/><path d="${tubeBand(arm, -1, -0.3)}" fill="${shade(steel, -0.45)}" opacity="0.7"/>` +
    `<path d="${tubeBand(arm, 0.1, 0.55)}" fill="#fff" opacity="0.55"/>` +
    `<ellipse cx="0" cy="${-G.armY}" rx="16" ry="${n(16 * Math.max(e, 0.3))}" fill="${shade(steel, -0.25)}"/><polygon points="${[0, 1, 2, 3, 4, 5].map(i => `${n(Math.cos(i * Math.PI / 3) * 11)},${n(-G.armY - 3 + Math.sin(i * Math.PI / 3) * 11 * Math.max(e, 0.3))}`).join(" ")}" fill="${shade(steel, 0.15)}" stroke="${shade(steel, -0.4)}" stroke-width="1"/>`;
  const kt = ay - G.knob;
  const knobPath = `M${n(ax - 9)},${ay} C${n(ax - 10)},${ay - 14} ${n(ax - 20)},${ay - 26} ${n(ax - 20)},${n(ay - 46)} C${n(ax - 20)},${kt + 6} ${n(ax - 10)},${kt} ${n(ax)},${kt} C${n(ax + 10)},${kt} ${n(ax + 20)},${kt + 6} ${n(ax + 20)},${n(ay - 46)} C${n(ax + 20)},${ay - 26} ${n(ax + 10)},${ay - 14} ${n(ax + 9)},${ay} Z`;
  const knob = `<defs><clipPath id="${id}-knob"><path d="${knobPath}"/></clipPath></defs><path d="${knobPath}" fill="url(#${id}-gw)"/>` +
    `<g clip-path="url(#${id}-knob)">${equipFlutes(20, kt - 10, ay, 0, 9, shade(w, -0.5), 0.25, ax)}</g>` +
    `<ellipse cx="${n(ax - 8)}" cy="${n(ay - 50)}" rx="4" ry="16" fill="#fff" opacity="0.28"/>` +
    `<ellipse cx="${n(ax)}" cy="${ay + 1}" rx="11" ry="4" fill="${shade(steel, -0.2)}"/>`;
  const main = `<g transform="translate(0,${shift})">${neck}${cupAside ? "" : cup(0)}${body}${band}${collar}${armLayers}${knob}</g>`;
  return defs + main + (cupAside ? cup(armDir * -175) : "");
}

/**
 * Pure function. An electric flat-burr grinder (rounded box with a grounds recess, grind dial, tinted glass hopper
 * of beans and a wooden lid) in local units, origin = floor under the body centre.
 *
 * Args:
 *     p (Object): {colour, accent, hopper}
 *     id (string): Unique id prefix
 *     opts.theta (number): Turn in radians (0 = front)
 *     opts.k (number): Top-face squash (camera elevation)
 *
 * Returns:
 *     {markup: string, lift: number}: lift = lowest point below the origin
 *
 * Examples:
 *     grinderBurrFigure(kinds.grinder.defaults, "p1", {theta: 0, k: 0.2}).lift  // 24
 */
function grinderBurrFigure(p, id, {theta, k}) {
  const B = GRINDER_BURR, c = p.colour, prism = equipPrism(B.a, B.b, B.r, B.height, theta, k), steel = "#c4c1bb";
  const dark = shade(c, -0.7), ink = mix(c, "#1d1a16", metalHsl(c).l > 0.5 ? 0.65 : 0) === c ? "#e8dfcf" : mix(c, "#1d1a16", 0.65);
  const defs = `<defs>${linear(`${id}-bb`, equipPrismStops(c, prism.cornerFrac), 0, 0, 1, 0)}` +
    linear(`${id}-bt`, [[0, shade(c, 0.22)], [1, shade(c, 0.02)]], 0, 0, 1, 1) +
    linear(`${id}-bs`, metalStops(steel, "brushed"), 0, 0, 1, 0) + linear(`${id}-bw`, woodStops(p.accent), 0, 0, 1, 0) +
    linear(`${id}-br`, [[0, "#0d0b0a"], [0.6, "#24201d"], [1, "#3a3532"]]) +
    linear(`${id}-hg`, [[0, "#fff", 0.35], [0.18, "#fff", 0.08], [0.5, p.hopper, 0.25], [0.85, shade(p.hopper, -0.4), 0.4], [1, "#fff", 0.2]], 0, 0, 1, 0) + `</defs>`;
  const body = `<path d="${equipPoly(prism.hull)}" fill="url(#${id}-bb)"/><path d="${equipPoly(prism.top)}" fill="url(#${id}-bt)"/>`;
  // front face (u across, y up negative from the floor): recess with the grounds cup, dial, power button
  const dialY = -228, ticks = Array.from({length: 21}, (_, i) => { const a = Math.PI * (0.75 + i * 0.075); return `<line x1="${n(Math.cos(a) * 44)}" y1="${n(dialY + Math.sin(a) * 44)}" x2="${n(Math.cos(a) * (i % 5 ? 48 : 52))}" y2="${n(dialY + Math.sin(a) * (i % 5 ? 48 : 52))}" stroke="${ink}" stroke-width="${i % 5 ? 1.2 : 2}" opacity="0.8"/>`; }).join("");
  const knurl = Array.from({length: 36}, (_, i) => { const a = i * Math.PI / 18; return `<line x1="${n(Math.cos(a) * 31)}" y1="${n(dialY + Math.sin(a) * 31)}" x2="${n(Math.cos(a) * 36)}" y2="${n(dialY + Math.sin(a) * 36)}" stroke="${shade(steel, -0.45)}" stroke-width="1.6"/>`; }).join("");
  const front = `<g transform="${prism.mFront}">` +
    `<rect x="-64" y="-162" width="128" height="146" rx="18" fill="url(#${id}-br)"/><rect x="-64" y="-162" width="128" height="146" rx="18" fill="none" stroke="${shade(c, 0.25)}" stroke-width="2" opacity="0.5"/>` +
    `<rect x="-11" y="-162" width="22" height="16" rx="3" fill="#060505"/>` +
    `<path d="M-40,-112 L-36,-30 Q-35,-22 -27,-22 L27,-22 Q35,-22 36,-30 L40,-112 Z" fill="url(#${id}-bs)"/><ellipse cx="0" cy="-112" rx="40" ry="5" fill="${shade(steel, -0.5)}"/>` +
    `<path d="M40,-98 C66,-98 66,-50 38,-50" fill="none" stroke="url(#${id}-bw)" stroke-width="10" stroke-linecap="round"/>` +
    `<rect x="-64" y="-22" width="128" height="8" rx="3" fill="${shade(steel, -0.3)}"/>` +
    ticks + `<circle cx="0" cy="${dialY}" r="37" fill="url(#${id}-bs)"/>${knurl}<circle cx="0" cy="${dialY}" r="29" fill="${shade(steel, 0.12)}"/>` +
    `<circle cx="0" cy="${dialY}" r="29" fill="url(#${id}-bs)" opacity="0.5"/><rect x="-3" y="${dialY - 27}" width="6" height="16" rx="3" fill="#b4532f"/>` +
    `<path d="M-24,${dialY - 14} A28,28 0 0 1 4,${dialY - 28}" fill="none" stroke="#fff" stroke-width="3" opacity="0.55"/>` +
    `<circle cx="62" cy="-278" r="8" fill="${shade(c, -0.25)}"/><circle cx="62" cy="-278" r="3" fill="#f0a24a"/>` +
    `<rect x="-${B.a - 6}" y="-6" width="${2 * B.a - 12}" height="6" rx="3" fill="${dark}" opacity="0.6"/></g>`;
  // hopper: collar, tinted glass frustum of beans, wooden lid
  const proj = ([u, v]) => [u * Math.cos(theta) - v * Math.sin(theta), (u * Math.sin(theta) + v * Math.cos(theta)) * k - B.height];
  const [hx, hy] = proj([0, -12]), yb = hy - 16, yt = yb - B.hopperTall, Rl = B.hopperLow, Rh = B.hopperHigh, fill = yb - B.hopperTall * 0.62;
  const frustum = `M${n(hx - Rl)},${n(yb)} L${n(hx - Rh)},${n(yt)} A${Rh},${n(Rh * k)} 0 0 0 ${n(hx + Rh)},${n(yt)} L${n(hx + Rl)},${n(yb)} A${Rl},${n(Rl * k)} 0 0 1 ${n(hx - Rl)},${n(yb)} Z`;
  const beanRows = Array.from({length: 7}, (_, row) => Array.from({length: 9}, (_, col) => {
    const t = (row + 0.5) / 7, y = yb - 6 - (yb - 6 - fill) * t, half = Rl + (Rh - Rl) * (yb - y) / B.hopperTall;
    const x = hx - half + (col + (row % 2) * 0.5 + 0.25) * (2 * half / 9);
    return equipBean(x, y, 10, (row * 47 + col * 71) % 180, mix(EQUIP_BEAN, "#2a1810", ((row * 3 + col * 5) % 7) / 10));
  }).join("")).join("");
  const hopper = `<defs><clipPath id="${id}-hop"><path d="${frustum}"/></clipPath></defs>` +
    `<path d="${equipCylinderSide(58, yb + 2, hy + 2, k, hx)}" fill="${shade(c, -0.1)}"/>` +
    `<path d="${frustum}" fill="${p.hopper}" opacity="0.35"/>` +
    `<g clip-path="url(#${id}-hop)">${beanRows}<ellipse cx="${n(hx)}" cy="${n(fill)}" rx="${n(Rl + (Rh - Rl) * 0.62)}" ry="${n((Rl + (Rh - Rl) * 0.62) * k)}" fill="#3a2214"/>` +
    `<rect x="${n(hx - Rh)}" y="${n(yt)}" width="${2 * Rh}" height="${n(yb - yt + 20)}" fill="${shade(p.hopper, -0.3)}" opacity="0.3"/></g>` +
    `<path d="${frustum}" fill="url(#${id}-hg)"/>` +
    `<path d="M${n(hx - Rh + 10)},${n(yt + 10)} L${n(hx - Rl + 7)},${n(yb - 8)}" stroke="#fff" stroke-width="5" opacity="0.5" stroke-linecap="round"/>` +
    `<path d="M${n(hx + Rh - 12)},${n(yt + 14)} L${n(hx + Rl - 8)},${n(yb - 10)}" stroke="#fff" stroke-width="2" opacity="0.35" stroke-linecap="round"/>` +
    `<path d="${equipCylinderSide(Rh + 4, yt - 20, yt, k, hx)}" fill="url(#${id}-bw)"/>` +
    `<ellipse cx="${n(hx)}" cy="${n(yt - 20)}" rx="${Rh + 4}" ry="${n((Rh + 4) * k)}" fill="${shade(p.accent, 0.12)}"/>` +
    `<ellipse cx="${n(hx)}" cy="${n(yt - 20)}" rx="${Rh - 10}" ry="${n((Rh - 10) * k)}" fill="none" stroke="${shade(p.accent, -0.3)}" stroke-width="1.5" opacity="0.5"/>` +
    `<path d="${equipCylinderSide(14, yt - 34, yt - 20 - 2, k, hx)}" fill="url(#${id}-bw)"/><ellipse cx="${n(hx)}" cy="${n(yt - 34)}" rx="14" ry="${n(14 * k)}" fill="${shade(p.accent, 0.25)}"/>`;
  const sideFace = theta > 0.05 ? `<g transform="${prism.mSide}"><rect x="-${B.b - 40}" y="-${B.height - 40}" width="${2 * B.b - 80}" height="6" rx="3" fill="${dark}" opacity="0.25"/></g>` : "";
  return {markup: defs + body + sideFace + front + hopper, lift: prism.bottom};
}

/**
 * Near-pure function (advances rng). Close-up of the hand grinder's crank: walnut knob, steel arm and top nut over
 * the collar (view 2).
 *
 * Examples:
 *     grinderHandDetail({colour: "#4a4c4f", accent: "#7a5235"}, "p1", seeded(1))  // '<defs>…</defs>…'
 */
function grinderHandDetail(p, id, rng) {
  const s = 2.6, kx = 500, ky = 300, G = GRINDER;
  const fig = grinderHandFigure(p, `${id}-g`, {e: 0.32, armDir: 1, fore: 1, cupAside: false});
  return softShadow(`${id}-ks`, kx - 30, ky + 140, 120, 20, 0.12) +
    `<g transform="translate(${n(kx - G.arm * s)},${n(ky + (G.armY + 14 + G.knob / 2) * s)}) scale(${s})">${fig}</g>` +
    equipBeans(rng, 650, 720, 90, 30, 5, 16);
}

/**
 * Near-pure function (advances rng). Close-up of a flat steel burr: cutting teeth spiralling out from a smooth centre
 * ring, with fresh grounds scattered around it (view 2 of the burr grinder).
 *
 * Examples:
 *     grinderBurrDetail(kinds.grinder.defaults, "p1", seeded(1))  // '<defs>…</defs>…'
 */
function grinderBurrDetail(p, id, rng) {
  const cx = 400, cy = 400, R = 270, e = 0.46, thick = 46, steel = "#c4c1bb", teeth = 36;
  const at = (r, a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r * e];
  const defs = `<defs>${linear(`${id}-side`, metalStops(steel, "brushed"), 0, 0, 1, 0)}` +
    radial(`${id}-face`, [[0, shade(steel, 0.45)], [0.6, steel], [1, shade(steel, -0.25)]], 0.35, 0.3, 0.8) + `</defs>`;
  const grooves = Array.from({length: teeth}, (_, i) => {
    const a0 = i * 2 * Math.PI / teeth, a1 = a0 + 2 * Math.PI / teeth * 0.42, twist = 0.22;
    const pts = [at(R * 0.5, a0), at(R * 0.9, a0 + twist), at(R * 0.9, a1 + twist), at(R * 0.5, a1)];
    const lit = 0.5 + 0.5 * Math.cos(a0 - 3.9);
    return `<path d="${equipPoly(pts)}" fill="${mix("#3b3936", "#7a7770", lit)}"/>` +
      `<line x1="${n(pts[2][0])}" y1="${n(pts[2][1])}" x2="${n(pts[3][0])}" y2="${n(pts[3][1])}" stroke="#fff" stroke-width="1.6" opacity="${n(0.25 + lit * 0.5)}"/>`;
  }).join("");
  const screws = [0.6, 2.7, 4.8].map(a => { const [x, y] = at(R * 0.38, a); return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="13" ry="${n(13 * e)}" fill="#3b3936"/><ellipse cx="${n(x)}" cy="${n(y - 1)}" rx="8" ry="${n(8 * e)}" fill="${shade(steel, -0.3)}"/>`; }).join("");
  const grounds = Array.from({length: 110}, () => {
    const a = rng() * Math.PI * 2, d = R * (1.05 + rng() * 0.35);
    const [x, y] = at(d, a);
    return `<circle cx="${n(x)}" cy="${n(y + thick * (Math.sin(a) > 0 ? 1 : 0.2))}" r="${n(1.5 + rng() * 2.5)}" fill="${rng() > 0.5 ? "#4a2c1c" : "#6b4329"}"/>`;
  }).join("");
  return defs + softShadow(`${id}-sh`, cx, cy + thick + 20, R * 1.02, 34, 0.3) + grounds +
    `<path d="${equipCylinderSide(R, cy, cy + thick, e, cx)}" fill="url(#${id}-side)"/>` +
    `<ellipse cx="${cx}" cy="${cy}" rx="${R}" ry="${n(R * e)}" fill="url(#${id}-face)"/>` +
    `<ellipse cx="${cx}" cy="${cy}" rx="${R * 0.94}" ry="${n(R * 0.94 * e)}" fill="none" stroke="${shade(steel, -0.3)}" stroke-width="2"/>` + grooves +
    `<ellipse cx="${cx}" cy="${cy}" rx="${R * 0.5}" ry="${n(R * 0.5 * e)}" fill="url(#${id}-face)" stroke="${shade(steel, -0.35)}" stroke-width="2"/>` + screws +
    `<ellipse cx="${cx}" cy="${cy}" rx="${R * 0.2}" ry="${n(R * 0.2 * e)}" fill="#1f1d1b"/><ellipse cx="${cx}" cy="${cy + 4}" rx="${R * 0.17}" ry="${n(R * 0.15 * e)}" fill="#0d0c0b"/>` +
    equipBeans(rng, 640, 690, 70, 24, 4, 17) + equipBeans(rng, 170, 230, 50, 20, 3, 15);
}

/**
 * Near-pure function (advances rng). The grinder in use (view 3): the hand grinder on a walnut table beside a bowl of
 * beans and a cup, or the burr grinder on a tiled café counter with its grounds cup out and a pour-over waiting.
 *
 * Examples:
 *     grinderScene(kinds.grinder.defaults, "p1", seeded(1))  // '<defs>…</defs>…'
 */
function grinderScene(p, id, rng) {
  if (p.style === "burr") {
    const room = equipRoom(`${id}-room`, rng, {wall: "#e7d5bb", wood: "#9a6a44", counterY: 500, tiles: true});
    const fig = grinderBurrFigure(p, `${id}-g`, {theta: 0.42, k: 0.3}), s = 1.02, gx = 300, floor = 690;
    const pour = equipPourOver(`${id}-po`, 625, 700, 0.95);
    return room + equipCastShadow(`${id}-cs`, gx, floor, 110, 420) + softShadow(`${id}-gs`, gx + 10, floor - 4, 130, 18, 0.35) +
      `<g transform="translate(${gx},${n(floor - fig.lift * s)}) scale(${s})">${fig.markup}</g>` +
      equipCastShadow(`${id}-cs2`, 625, 700, 70, 250) + pour.markup + equipBeans(rng, 420, 750, 150, 24, 12, 11);
  }
  const room = equipRoom(`${id}-room`, rng, {wall: "#e9d7bd", wood: "#6b4a33", counterY: 520});
  const s = 0.98, gx = 380, floor = 700;
  const fig = grinderHandFigure(p, `${id}-g`, {e: 0.2, armDir: 1, fore: 0.9, cupAside: false});
  return room + equipCastShadow(`${id}-cs`, gx, floor, 70, 470) + softShadow(`${id}-gs`, gx, floor, 80, 12, 0.4) +
    `<g transform="translate(${gx},${n(floor - GRINDER.R * 0.2 * s)}) scale(${s})">${fig}</g>` +
    equipBowl(`${id}-bw`, rng, 160, 668, 78, "#d8ccb6") +
    softShadow(`${id}-cup`, 640, 724, 56, 9, 0.3) + equipCup(`${id}-cupg`, 640, 724, 1, "#b4532f") + equipSteam(`${id}-st`, 640, 625, 130, 2) +
    equipBeans(rng, 420, 755, 180, 26, 13, 12);
}

/* ───────────────────────────── french press ───────────────────────────── */

/** French press proportions for 8 cups (smaller sizes scale by the cube root of the cup ratio). */
const PRESS = {R: 92, H: 330, dome: 24, rodUp: 112, rodDown: 18, band: [52, 80]};

/**
 * Pure function. A glass French press in a metal frame with brewed coffee, in local units (origin = floor under the
 * centre). `pressed` puts the mesh down on the grounds; otherwise it rests just above the crema.
 *
 * Args:
 *     p (Object): {colour (frame metal), handle, cups}
 *     id (string): Unique id prefix
 *     opts.e (number): Rim ellipse ratio
 *     opts.pressed (boolean): Plunger pressed down
 *     opts.fore (number): Handle foreshortening
 *
 * Returns:
 *     {markup: string, lift: number, height: number}
 *
 * Examples:
 *     pressFigure(kinds["french-press"].defaults, "p1", {e: 0.14, pressed: false, fore: 1}).height  // 466
 */
function pressFigure(p, id, {e, pressed, fore}) {
  const s = (p.cups / 8) ** (1 / 3), R = PRESS.R * s, H = PRESS.H * s, c = p.colour, look = metalLook(c, "matte");
  const level = -H * 0.8, meshY = pressed ? -26 * s : level - 14 * s, lidTop = -H - PRESS.dome * s;
  const rodTop = lidTop - (pressed ? PRESS.rodDown : PRESS.rodUp) * s, F = R + 6;
  const defs = `<defs>${linear(`${id}-fm`, metalStops(c, look), 0, 0, 1, 0)}` +
    linear(`${id}-cf`, [[0, "#6b3418"], [0.12, "#3a1c0d"], [0.55, "#1c0d06"], [0.9, "#120804"], [1, "#4a2412"]], 0, 0, 1, 0) +
    linear(`${id}-cr`, [[0, "#d6a36c"], [1, "#8a5530"]]) + radial(`${id}-cs`, [[0, "#d9ad78"], [1, "#a66d3f"]], 0.4, 0.4, 0.7) +
    linear(`${id}-fw`, woodStops(p.handle), 0, 0, 1, 0) + radial(`${id}-kb`, [[0, shade(p.handle, 0.45)], [0.5, p.handle], [1, shade(p.handle, -0.5)]], 0.35, 0.3, 0.75) +
    `<pattern id="${id}-mesh" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0,0 L5,5 M5,0 L0,5" stroke="#5f5c57" stroke-width="0.8"/></pattern></defs>`;
  const side = (r, top, bottom, fill, extra = "") => `<path d="${equipCylinderSide(r, top, bottom, e)}" fill="${fill}"${extra}/>`;
  const coffeeTop = pressed ? level : level;
  const coffee = side(R - 3, coffeeTop, -10, `url(#${id}-cf)`) +
    (pressed ? side(R - 3, meshY, -10, "#2a160b") + equipFlutes(R - 3, meshY + 3, -12, e, 40, "#6b4329", 0.35)
      : side(R - 3, coffeeTop, coffeeTop + 13 * s, `url(#${id}-cr)`)) +
    `<ellipse cx="0" cy="${n(coffeeTop)}" rx="${n(R - 3)}" ry="${n((R - 3) * e)}" fill="${pressed ? "#7a4a28" : `url(#${id}-cs)`}"/>`;
  const mesh = `<ellipse cx="0" cy="${n(meshY)}" rx="${n(R - 4)}" ry="${n((R - 4) * e)}" fill="#a9a59e"/>` +
    `<ellipse cx="0" cy="${n(meshY)}" rx="${n(R - 4)}" ry="${n((R - 4) * e)}" fill="url(#${id}-mesh)"/>` +
    `<ellipse cx="0" cy="${n(meshY)}" rx="${n(R - 4)}" ry="${n((R - 4) * e)}" fill="none" stroke="${shade(c, -0.2)}" stroke-width="${n(4 * s)}"/>` +
    `<ellipse cx="0" cy="${n(meshY)}" rx="${n(R * 0.45)}" ry="${n(R * 0.45 * e)}" fill="url(#${id}-fm)"/>`;
  const rod = `<rect x="${n(-3.5 * s)}" y="${n(rodTop)}" width="${n(7 * s)}" height="${n(meshY - rodTop)}" fill="url(#${id}-fm)"/>`;
  const glass = side(R, -H, -8, "#ffffff", ` fill-opacity="0.13"`) +
    `<path d="M${n(-R)},${n(-H)} L${n(-R)},-8 M${n(R)},${n(-H)} L${n(R)},-8" stroke="#2b1d16" stroke-width="2" opacity="0.25"/>` +
    `<rect x="${n(-R * 0.76)}" y="${n(-H + 22 * s)}" width="${n(10 * s)}" height="${n(H - 60 * s)}" rx="${n(5 * s)}" fill="#fff" opacity="0.5"/>` +
    `<rect x="${n(-R * 0.55)}" y="${n(-H + 40 * s)}" width="${n(3 * s)}" height="${n(H - 110 * s)}" rx="2" fill="#fff" opacity="0.28"/>` +
    `<rect x="${n(R * 0.8)}" y="${n(-H + 30 * s)}" width="${n(4 * s)}" height="${n(H - 80 * s)}" rx="2" fill="#fff" opacity="0.35"/>` +
    `<ellipse cx="0" cy="${n(-H)}" rx="${n(R)}" ry="${n(R * e)}" fill="none" stroke="#fff" stroke-width="2" opacity="0.6"/>`;
  const baseTop = -36 * s;
  const frame = side(F, baseTop, -4, `url(#${id}-fm)`) + side(F, baseTop, -4, "#000", ` opacity="0.12"`) +
    `<path d="M${n(-F)},${n(baseTop)} A${n(F)},${n(F * e)} 0 0 0 ${n(F)},${n(baseTop)}" fill="none" stroke="#fff" stroke-width="2" opacity="0.35"/>` +
    [-0.72, 0, 0.72].map(f => `<rect x="${n(F * f - 16 * s)}" y="${n(-4 + F * e * Math.sqrt(1 - f * f) - 6)}" width="${n(32 * s)}" height="${n(10 * s)}" rx="${n(5 * s)}" fill="${shade(c, -0.3)}"/>`).join("") +
    [-1, 1].map(d => `<rect x="${n(d < 0 ? -F : F - 8 * s)}" y="${n(-H + PRESS.band[1] * s)}" width="${n(8 * s)}" height="${n(H - PRESS.band[1] * s + baseTop)}" fill="${shade(c, d < 0 ? 0.12 : -0.3)}"/>`).join("") +
    side(F - 1, -H + PRESS.band[0] * s, -H + PRESS.band[1] * s, `url(#${id}-fm)`) +
    `<path d="M${n(-F + 1)},${n(-H + PRESS.band[0] * s)} A${n(F - 1)},${n((F - 1) * e)} 0 0 0 ${n(F - 1)},${n(-H + PRESS.band[0] * s)}" fill="none" stroke="#fff" stroke-width="1.5" opacity="0.35"/>`;
  const L = R + 4;
  const lid = `M${n(-L)},${n(-H)} C${n(-L * 0.95)},${n(-H - PRESS.dome * s * 0.75)} ${n(-L * 0.5)},${n(lidTop)} 0,${n(lidTop)} C${n(L * 0.5)},${n(lidTop)} ${n(L * 0.95)},${n(-H - PRESS.dome * s * 0.75)} ${n(L)},${n(-H)} A${n(L)},${n(L * e)} 0 0 1 ${n(-L)},${n(-H)} Z`;
  const lidLayers = side(L, -H - 2, -H + 8 * s, `url(#${id}-fm)`) + `<path d="${lid}" fill="url(#${id}-fm)"/>` +
    `<path d="M${n(-L * 0.7)},${n(-H - PRESS.dome * s * 0.5)} Q${n(-L * 0.4)},${n(lidTop + 2)} ${n(-L * 0.05)},${n(lidTop + 1)}" fill="none" stroke="#fff" stroke-width="2.5" opacity="${look === "matte" ? 0.25 : 0.55}"/>` +
    `<path d="M${n(-R - 4)},${n(-H + 2)} l${n(-14 * s)},${n(-6 * s)} l${n(2 * s)},${n(10 * s)} Z" fill="${shade(c, -0.1)}"/>` +
    `<rect x="${n(-3.5 * s)}" y="${n(rodTop)}" width="${n(7 * s)}" height="${n(lidTop - rodTop + 2)}" fill="url(#${id}-fm)"/>` +
    `<circle cx="0" cy="${n(rodTop - 13 * s)}" r="${n(16 * s)}" fill="url(#${id}-kb)"/>`;
  const handle = tubeSamples([
    {curve: [[F - 4, -H + 66 * s], [F + 66 * fore * s, -H + 56 * s], [F + 80 * fore * s, -H + 120 * s], [F + 70 * fore * s, -H * 0.5]], w: [24 * s, 28 * s]},
    {curve: [[F + 70 * fore * s, -H * 0.5], [F + 62 * fore * s, -H * 0.32], [F + 36 * fore * s, -H * 0.24], [F - 4, -H * 0.24]], w: [28 * s, 22 * s]},
  ]);
  const handleLayers = `<path d="${tubeOutline(handle)}" fill="${p.handle}"/><path d="${tubeBand(handle, -1, -0.3)}" fill="${shade(p.handle, -0.45)}" opacity="0.8"/>` +
    `<path d="${tubeBand(handle, 0.1, 0.5)}" fill="${shade(p.handle, 0.35)}" opacity="0.7"/>` +
    [-0.5, 0, 0.4].map(f => `<path d="${tubeBand(handle, f, f + 0.05, false)}" fill="${shade(p.handle, -0.5)}" opacity="0.25"/>`).join("") +
    `<rect x="${n(F - 8)}" y="${n(-H * 0.24 - 8 * s)}" width="${n(14 * s)}" height="${n(16 * s)}" rx="3" fill="${shade(c, -0.2)}"/>`;
  return {markup: defs + coffee + mesh + rod + glass + frame + handleLayers + lidLayers, lift: F * e, height: -rodTop + 29 * s};
}

/**
 * Pure function. Close-up of the plunger: the fine double mesh in its coiled spring rim, the cross plate and the rod
 * (view 2). The cross plate takes the frame metal colour.
 *
 * Examples:
 *     pressDetail(kinds["french-press"].defaults, "p1")  // '<defs>…</defs>…'
 */
function pressDetail(p, id) {
  const cx = 400, cy = 470, R = 290, e = 0.42, c = p.colour, look = metalLook(c, "matte"), steel = "#c4c1bb";
  const at = (r, a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r * e];
  const spider = equipPoly(Array.from({length: 16}, (_, i) => at(i % 4 === 0 || i % 4 === 1 ? R * 0.7 : R * 0.2, (Math.floor(i / 4) * 90 + 45 + [-7, 7, 30, 60][i % 4]) * Math.PI / 180)));
  const defs = `<defs>${linear(`${id}-rod`, metalStops(steel, "polished"), 0, 0, 1, 0)}${linear(`${id}-sp`, metalStops(c, look === "matte" ? "matte" : "polished"), 0, 0, 1, 0)}` +
    radial(`${id}-sheen`, [[0, "#ffffff", 0.55], [0.5, "#ffffff", 0.1], [1, "#000000", 0.25]], 0.3, 0.25, 0.85) +
    `<pattern id="${id}-mesh" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#9c9891"/><path d="M0,3 L6,3 M3,0 L3,6" stroke="#4a4844" stroke-width="1.4"/></pattern></defs>`;
  const specks = Array.from({length: 18}, (_, i) => { const [x, y] = at(R * (0.75 + (i % 5) * 0.04), i * 0.35 + 0.4); return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(2 + (i % 3))}" fill="#3a2214"/>`; }).join("");
  return defs + softShadow(`${id}-sh`, cx, cy + 40, R * 0.98, 40, 0.28) +
    `<ellipse cx="${cx}" cy="${cy + 10}" rx="${R}" ry="${n(R * e)}" fill="${shade(steel, -0.4)}"/>` +
    `<ellipse cx="${cx}" cy="${cy}" rx="${R}" ry="${n(R * e)}" fill="url(#${id}-mesh)"/><ellipse cx="${cx}" cy="${cy}" rx="${R}" ry="${n(R * e)}" fill="url(#${id}-sheen)"/>` +
    `<ellipse cx="${cx}" cy="${cy + 4}" rx="${R - 4}" ry="${n((R - 4) * e)}" fill="none" stroke="#4a4844" stroke-width="16" stroke-dasharray="3 4"/>` +
    `<ellipse cx="${cx}" cy="${cy}" rx="${R - 4}" ry="${n((R - 4) * e)}" fill="none" stroke="${shade(steel, 0.3)}" stroke-width="12" stroke-dasharray="3 4" opacity="0.9"/>` + specks +
    `<path d="${spider}" fill="${shade(c, -0.35)}" transform="translate(0,8)"/><path d="${spider}" fill="url(#${id}-sp)"/>` +
    `<ellipse cx="${cx}" cy="${cy}" rx="${R * 0.16}" ry="${n(R * 0.16 * e)}" fill="url(#${id}-rod)" stroke="${shade(steel, -0.4)}" stroke-width="2"/>` +
    `<polygon points="${[0, 1, 2, 3, 4, 5].map(i => `${n(cx + Math.cos(i * Math.PI / 3) * 26)},${n(cy - 6 + Math.sin(i * Math.PI / 3) * 26 * e)}`).join(" ")}" fill="${shade(steel, 0.1)}" stroke="${shade(steel, -0.4)}" stroke-width="2"/>` +
    `<rect x="${cx - 11}" y="-10" width="22" height="${cy - 6}" fill="url(#${id}-rod)"/>` +
    `<ellipse cx="${cx}" cy="${cy - 12}" rx="12" ry="5" fill="${shade(steel, -0.3)}"/>`;
}

/**
 * Near-pure function (advances rng). The French press on a walnut table by the window, two cups poured (view 3).
 *
 * Examples:
 *     pressScene(kinds["french-press"].defaults, "p1", seeded(1))  // '<defs>…</defs>…'
 */
function pressScene(p, id, rng) {
  const room = equipRoom(`${id}-room`, rng, {wall: "#e8d4b6", wood: "#7a5235", counterY: 500});
  const fig = pressFigure(p, `${id}-f`, {e: 0.2, pressed: true, fore: 0.9}), s = 1.06, x = 320, floor = 700;
  return room + equipCastShadow(`${id}-cs`, x, floor, 110, 420) + softShadow(`${id}-fs`, x, floor, 120, 14, 0.38) +
    `<g transform="translate(${x},${n(floor - fig.lift * s)}) scale(${s})">${fig.markup}</g>` +
    softShadow(`${id}-c1`, 560, 706, 55, 9, 0.3) + equipCup(`${id}-cg1`, 560, 706, 0.95, "#d8ccb6") +
    softShadow(`${id}-c2`, 680, 752, 58, 10, 0.3) + equipCup(`${id}-cg2`, 680, 752, 1.02, "#8b9a7c") +
    equipSteam(`${id}-st1`, 560, 610, 120, 2) + equipSteam(`${id}-st2`, 680, 652, 130, 2) + equipBeans(rng, 400, 760, 170, 20, 12, 11);
}

/* ───────────────────────────── scale ───────────────────────────── */

/** Brew scale proportions: square top half-size, corner radius, thickness. */
const SCALE = {half: 150, r: 30, height: 30};

/**
 * Pure function. Lit segments (a..g, standard seven-segment naming) of a display character.
 *
 * Examples:
 *     scaleSegments("8")  // "abcdefg"
 *     scaleSegments("1")  // "bc"
 */
function scaleSegments(ch) {
  return {0: "abcdef", 1: "bc", 2: "abdeg", 3: "abcdg", 4: "bcfg", 5: "acdfg", 6: "acdefg", 7: "abc", 8: "abcdefg", 9: "abcdfg", "-": "g"}[ch] ?? "";
}

/**
 * Pure function. Seven-segment LED text, top-left at (0, 0), digit height h: lit segments in `colour`, unlit ones as a
 * faint ghost. Handles digits, "-", "." and ":".
 *
 * Returns:
 *     {markup: string, width: number}
 *
 * Examples:
 *     scaleDigits("8", 20, "#f0a24a").width  // 14.6
 */
function scaleDigits(text, h, colour) {
  const w = h * 0.56, t = h * 0.12, g = t * 0.25, ghost = "#ffffff";
  const seg = {
    a: [g + t / 2, 0, w - t - 2 * g, t], d: [g + t / 2, h - t, w - t - 2 * g, t], g: [g + t / 2, h / 2 - t / 2, w - t - 2 * g, t],
    f: [0, g + t / 2, t, h / 2 - t - g], b: [w - t, g + t / 2, t, h / 2 - t - g], e: [0, h / 2 + g / 2, t, h / 2 - t - g], c: [w - t, h / 2 + g / 2, t, h / 2 - t - g],
  };
  let x = 0, markup = "";
  for (const ch of text) {
    if (ch === "." || ch === ":") {
      const dots = ch === "." ? [h - t] : [h * 0.3, h * 0.65];
      markup += dots.map(y => `<rect x="${n(x + t * 0.3)}" y="${n(y)}" width="${n(t)}" height="${n(t)}" fill="${colour}"/>`).join("");
      x += t * 2;
      continue;
    }
    const lit = scaleSegments(ch);
    markup += Object.entries(seg).map(([name, [sx, sy, sw, sh]]) => `<rect x="${n(x + sx)}" y="${n(sy)}" width="${n(sw)}" height="${n(sh)}" rx="${n(t / 2)}" fill="${lit.includes(name) ? colour : ghost}" opacity="${lit.includes(name) ? 1 : 0.05}"/>`).join("");
    x += w + h * 0.18;
  }
  return {markup: `<g transform="skewX(-7)">${markup}</g>`, width: n(x)};
}

/**
 * Pure function. The brew scale (thin square body, rubber pad, LED window with weight and timer, two touch buttons)
 * in local units (origin = floor under the centre).
 *
 * Args:
 *     p (Object): {colour, display, platform}
 *     id (string): Unique id prefix
 *     opts.theta (number): Turn in radians
 *     opts.k (number): Top-face squash
 *     opts.grams (string): Weight readout ("0.0")
 *     opts.time (string): Timer readout ("0:00")
 *
 * Returns:
 *     {markup: string, lift: number, prism: Object}
 *
 * Examples:
 *     scaleFigure(kinds.scale.defaults, "p1", {theta: 0, k: 0.5, grams: "0.0", time: "0:00"}).lift  // 75
 */
function scaleFigure(p, id, {theta, k, grams, time}) {
  const S = SCALE, c = p.colour, prism = equipPrism(S.half, S.half, S.r, S.height, theta, k);
  const glowColour = p.display;
  const weight = scaleDigits(grams, 30, glowColour), timer = scaleDigits(time, 19, glowColour);
  const defs = `<defs>${linear(`${id}-sb`, equipPrismStops(c, prism.cornerFrac), 0, 0, 1, 0)}` +
    radial(`${id}-st`, [[0, shade(c, 0.2)], [1, shade(c, -0.04)]], 0.3, 0.2, 0.9) +
    radial(`${id}-sp`, [[0, shade(p.platform, 0.16)], [1, shade(p.platform, -0.15)]], 0.3, 0.25, 0.9) +
    linear(`${id}-sg`, [[0, "#ffffff", 0.16], [0.45, "#ffffff", 0.03], [0.5, "#ffffff", 0], [1, "#ffffff", 0.04]], 0, 0, 1, 1) +
    `<filter id="${id}-glow" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter></defs>`;
  const ring = i => `<rect x="${-132 + i * 14}" y="${-134 + i * 14}" width="${264 - i * 28}" height="${194 - i * 28}" rx="${Math.max(4, 20 - i * 3)}" fill="none" stroke="#fff" stroke-width="1" opacity="0.05"/>`;
  const readout = `<g transform="translate(-66,86)">${weight.markup}</g><g transform="translate(${n(-62 + weight.width)},104) scale(0.5)">${scaleDigits("", 20, glowColour).markup}</g>` +
    `<text x="${n(-60 + weight.width)}" y="115" font-family="sans-serif" font-size="13" fill="${glowColour}">g</text><g transform="translate(${n(66 - timer.width)},97)">${timer.markup}</g>`;
  const icon = (x, kind) => `<circle cx="${x}" cy="103" r="13" fill="${shade(c, -0.12)}" stroke="${shade(c, 0.25)}" stroke-width="1.5"/>` +
    (kind === "power" ? `<path d="M${x - 4.5},98.5 A6.4,6.4 0 1 0 ${x + 4.5},98.5 M${x},95 L${x},103" fill="none" stroke="${mix(c, "#888", 0.6)}" stroke-width="1.8" stroke-linecap="round"/>`
      : `<circle cx="${x}" cy="104" r="6" fill="none" stroke="${mix(c, "#888", 0.6)}" stroke-width="1.8"/><path d="M${x},104 L${x},100.5 M${x - 2},96 L${x + 2},96" stroke="${mix(c, "#888", 0.6)}" stroke-width="1.8" stroke-linecap="round"/>`);
  const top = `<g transform="${prism.mTop}">` +
    `<rect x="-132" y="-130" width="264" height="194" rx="20" fill="#000" opacity="0.35"/>` +
    `<rect x="-134" y="-134" width="268" height="194" rx="20" fill="url(#${id}-sp)"/>${[1, 2, 3, 4, 5].map(ring).join("")}` +
    `<rect x="-80" y="76" width="160" height="54" rx="10" fill="#0f0d0c" stroke="${shade(c, -0.3)}" stroke-width="1.5"/>` +
    `<g filter="url(#${id}-glow)" opacity="0.9">${readout}</g>${readout}` +
    `<rect x="-80" y="76" width="160" height="54" rx="10" fill="url(#${id}-sg)"/>` + icon(-114, "power") + icon(114, "timer") + `</g>`;
  const markup = defs + `<path d="${equipPoly(prism.hull)}" fill="url(#${id}-sb)"/>` +
    `<path d="${equipPoly(prism.top)}" fill="url(#${id}-st)"/>` +
    `<path d="${equipPoly(prism.top)}" fill="none" stroke="#fff" stroke-width="1.5" opacity="0.18"/>` + top;
  return {markup, lift: prism.bottom, prism};
}

/**
 * Pure function. Close-up of the LED readout: amber weight and timer digits behind glass, touch buttons (view 2).
 *
 * Examples:
 *     scaleDetail(kinds.scale.defaults, "p1")  // '<defs>…</defs>…'
 */
function scaleDetail(p, id) {
  const k = 0.6, s = 3.3, fig = scaleFigure(p, `${id}-s`, {theta: 0, k, grams: "18.0", time: "0:32"});
  const focusY = 103 * k - SCALE.height;
  return softShadow(`${id}-sh`, 400, 430 - focusY * s + (fig.lift - focusY) * s * 0.98, 560, 40, 0.3) +
    `<g transform="translate(400,${n(430 - focusY * s)}) scale(${s})">${fig.markup}</g>`;
}

/**
 * Pure function. The scale in use (view 3): a pour-over on the pad, a gooseneck kettle pouring from the right, the
 * readout counting water and time, on a café counter.
 *
 * Examples:
 *     scaleScene(kinds.scale.defaults, "p1", seeded(1))  // '<defs>…</defs>…'
 */
function scaleScene(p, id, rng) {
  const room = equipRoom(`${id}-room`, rng, {wall: "#e9d6bb", wood: "#9a6a44", counterY: 470, tiles: true});
  const s = 1.25, x = 360, floor = 735, k = 0.38;
  const fig = scaleFigure(p, `${id}-s`, {theta: 0, k, grams: "312.4", time: "2:41"});
  const oy = floor - fig.lift * s, padY = oy + s * (-36 * k - SCALE.height);
  const pour = equipPourOver(`${id}-po`, x, padY + 6, 0.9);
  const kettleParams = {colour: "#2a2826", handle: "#6b4a33", finish: "matte", electric: false, thermometer: false};
  const kettle = kettleFigure(kettleParams, `${id}-k`, {dir: -1, elev: 0.14, fore: 0.95, base: false}), ks = 0.95, tilt = -26, kx = 700, ky = 400;
  const tip = kettleTipPoint(-1, 0.95), rad = tilt * Math.PI / 180;
  const tipX = kx + ks * (tip.x * Math.cos(rad) - tip.y * Math.sin(rad)), tipY = ky + ks * (tip.x * Math.sin(rad) + tip.y * Math.cos(rad));
  const [bx, by] = pour.target, stream = `M${n(tipX)},${n(tipY + 3)} C${n(tipX - 14)},${n(tipY + 30)} ${n(bx + 8)},${n(by - 50)} ${n(bx + 6)},${n(by)}`;
  return room + equipCastShadow(`${id}-cs`, x, floor, 200, 200, 0.18) + softShadow(`${id}-ss`, x, floor - 4, 210, 14, 0.35) +
    `<g transform="translate(${x},${n(oy)}) scale(${s})">${fig.markup}</g>` + pour.markup +
    `<path d="${stream}" fill="none" stroke="#fff" stroke-width="4.5" opacity="0.75" stroke-linecap="round"/>` +
    `<g transform="translate(${kx},${ky}) rotate(${tilt}) scale(${ks})">${kettle.markup}</g>` + equipSteam(`${id}-st`, bx, by - 20, 140) +
    equipBeans(rng, 690, 760, 70, 20, 7, 11);
}

/* ───────────────────────────── kinds ───────────────────────────── */

const EQUIP_KINDS = {
  kettle: {
    label: "Gooseneck kettle",
    defaults: {colour: "#2a2826", handle: "#6b4a33", finish: "matte", electric: true, thermometer: false},
    draw(p, ctx) {
      if (ctx.view === 2) return kettleDetail(p, ctx.uid);
      if (ctx.view === 3) return kettleScene(p, ctx.uid, ctx.rng);
      const front = ctx.view === 0, scale = 1.34, dir = front ? -1 : 1;
      const fig = kettleFigure(p, `${ctx.uid}-k`, front ? {dir, elev: 0.12, fore: 1} : {dir, elev: 0.3, fore: 0.78});
      const x0 = 400 - dir * (front ? 40 : 28) * scale;
      return softShadow(ctx.uid, x0, EQUIP_FLOOR, (KETTLE.half + KETTLE.baseOverhang) * scale * 1.05, 20, 0.36) +
        `<g transform="translate(${n(x0)},${n(EQUIP_FLOOR - fig.lift * scale)}) scale(${scale})">${fig.markup}</g>`;
    },
  },
  grinder: {
    label: "Grinder",
    defaults: {colour: "#4a4c4f", style: "hand", accent: "#7a5235", hopper: "#a9b7b5"},
    draw(p, ctx) {
      if (ctx.view === 3) return grinderScene(p, ctx.uid, ctx.rng);
      if (p.style === "burr") {
        if (ctx.view === 2) return grinderBurrDetail(p, ctx.uid, ctx.rng);
        const front = ctx.view === 0, s = 1.12, fig = grinderBurrFigure(p, `${ctx.uid}-g`, front ? {theta: 0, k: 0.18} : {theta: 0.5, k: 0.32});
        return softShadow(ctx.uid, 400, EQUIP_FLOOR - 4, 125 * s, 20, 0.38) + `<g transform="translate(400,${n(EQUIP_FLOOR - fig.lift * s)}) scale(${s})">${fig.markup}</g>`;
      }
      if (ctx.view === 2) return grinderHandDetail(p, ctx.uid, ctx.rng);
      const s = 1.08, front = ctx.view === 0, e = front ? 0.14 : 0.3;
      const fig = grinderHandFigure(p, `${ctx.uid}-g`, front ? {e, armDir: 1, fore: 1, cupAside: false} : {e, armDir: -1, fore: 0.62, cupAside: true});
      const x0 = front ? 345 : 315;
      const shadows = softShadow(ctx.uid, x0, EQUIP_FLOOR, 78 * s, 16, 0.4) + (front ? "" : softShadow(`${ctx.uid}-c`, x0 + 175 * s, EQUIP_FLOOR, 74 * s, 14, 0.36));
      return shadows + `<g transform="translate(${x0},${n(EQUIP_FLOOR - GRINDER.R * e * s)}) scale(${s})">${fig}</g>`;
    },
  },
  "french-press": {
    label: "French press",
    defaults: {colour: "#bdb9b2", handle: "#5c3f2c", cups: 8},
    spec: {cups: {min: 1, max: 12, step: 1}},
    draw(p, ctx) {
      if (ctx.view === 2) return pressDetail(p, ctx.uid);
      if (ctx.view === 3) return pressScene(p, ctx.uid, ctx.rng);
      const front = ctx.view === 0, s = 1.12;
      const fig = pressFigure(p, `${ctx.uid}-f`, front ? {e: 0.12, pressed: false, fore: 1} : {e: 0.3, pressed: true, fore: 0.7});
      const x0 = 400 - 34 * s;
      return softShadow(ctx.uid, x0 + 10, EQUIP_FLOOR, 130 * s, 18, 0.36) + `<g transform="translate(${n(x0)},${n(EQUIP_FLOOR - fig.lift * s)}) scale(${s})">${fig.markup}</g>`;
    },
  },
  scale: {
    label: "Brew scale",
    defaults: {colour: "#33302d", display: "#f0a24a", platform: "#1f1d1b"},
    draw(p, ctx) {
      if (ctx.view === 2) return scaleDetail(p, ctx.uid);
      if (ctx.view === 3) return scaleScene(p, ctx.uid, ctx.rng);
      const front = ctx.view === 0, s = front ? 1.75 : 1.6;
      const fig = scaleFigure(p, `${ctx.uid}-s`, front ? {theta: 0, k: 0.5, grams: "0.0", time: "0:00"} : {theta: 0.6, k: 0.46, grams: "18.0", time: "0:00"});
      const oy = EQUIP_FLOOR - fig.lift * s;
      return footShadow(ctx.uid, equipPoly(fig.prism.top.map(([x, y]) => [x + 6, y + SCALE.height + 12])), 400, oy, s, 0.5, 9) + `<g transform="translate(400,${n(oy)}) scale(${s})">${fig.markup}</g>`;
    },
  },
};

/* ───────────────────────────── shared: shadows, brand mark ───────────────────────────── */

/**
 * Pure function. A blurred footprint shadow: the path `d` (local units) placed at (x, y) and scaled by s.
 *
 * Examples:
 *     footShadow("p1", "M-10,0 L10,0 L10,5 L-10,5 Z", 400, 652, 1.5)  // '<defs><filter id="p1-fs" …/></defs><path …/>'
 */
function footShadow(id, d, x, y, s, opacity = 0.35, blur = 7) {
  return `<defs><filter id="${id}-fs" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="${blur}"/></filter></defs>` +
    `<path d="${d}" transform="translate(${n(x)},${n(y)}) scale(${n(s)})" fill="#2b1d16" opacity="${opacity}" filter="url(#${id}-fs)"/>`;
}

/** Brand palette (espresso, terracotta, cream, kraft paper, walnut). */
const EMBER = {espresso: "#2b1d16", roast: "#5a3a28", terracotta: "#b4532f", cream: "#efe6d6", linen: "#e7ddcf", kraft: "#c9a77c", walnut: "#6b4a33", light: "#f6d9a8"};

/**
 * Pure function. The Ember Hollow mark: a coffee bean whose centre crease is a rising flame, in a disc.
 * Centred at (x, y) with disc radius r. `disc` null draws the bean alone.
 *
 * Examples:
 *     emberMark(60, 60, 54, "#2b1d16", "#b4532f", "#efe6d6")  // '<g transform="translate(60,60) scale(0.54)">…</g>'
 */
function emberMark(x, y, r, disc, bean, crease) {
  const s = r / 100;
  const ring = disc ? `<circle r="100" fill="${disc}"/>` : "";
  const beanShape = `<ellipse rx="52" ry="72" transform="rotate(-28)" fill="${bean}"/>`;
  const flame = `<path d="M8,62 C-30,40 -10,8 -20,-18 C-14,-8 -6,-6 -2,-2 C-4,-30 10,-50 26,-64 C20,-40 34,-22 30,8 C28,34 22,52 8,62 Z" transform="rotate(-28)" fill="${crease}"/>`;
  return `<g transform="translate(${n(x)},${n(y)}) scale(${n(s)})">${ring}${beanShape}${flame}</g>`;
}

/* ───────────────────────────── coffee bag ───────────────────────────── */

/**
 * Coffee bag proportions in local units (origin = floor under the bag's centre, y up negative): half width, full
 * height, how much the rolled top shortens it, the roll's thickness, heat-seal band, side gusset depth, label box.
 */
const BAG = {half: 150, height: 440, rolled: 64, roll: 30, seal: 30, side: 74, labelInset: 24, labelTop: -282, labelBottom: -34};
/** Below this luminance a bag colour reads as matte black foil; above BAG_WHITE as coated white paper; else kraft. */
const BAG_FOIL = 0.06, BAG_WHITE = 0.55;
/** Filled roast dots on the label per roast level. */
const ROAST_DOTS = {Light: 1, Medium: 2, Dark: 3};
/** Average advance of a bold serif glyph, as a fraction of the font size (to fit names without measuring). */
const SERIF_CHAR = 0.68;
/** Same for the italic serif tasting notes. */
const ITALIC_CHAR = 0.5;

/**
 * Pure function. Which paper/foil a bag colour reads as.
 *
 * Examples:
 *     bagMaterial("#2b2623")  // "foil"
 *     bagMaterial("#efe9df")  // "white"
 *     bagMaterial("#b48e62")  // "kraft"
 */
function bagMaterial(colour) {
  const l = luminance(colour);
  return l < BAG_FOIL ? "foil" : l > BAG_WHITE ? "white" : "kraft";
}

/**
 * Pure function. The product name split into one or two lines and a font size so it fits `width`.
 *
 * Examples:
 *     labelNameLines("Gayo Ember", 212, 34)  // {lines: ["Gayo Ember"], size: 31.18}
 *     labelNameLines("Night Shift Espresso", 212, 34)  // {lines: ["Night Shift", "Espresso"], size: 28.34}
 */
function labelNameLines(name, width, maxSize) {
  const single = width / (name.length * SERIF_CHAR);
  const words = name.split(" ");
  if (single >= maxSize * 0.75 || words.length < 2) return {lines: [name], size: n(Math.min(maxSize, single))};
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  const best = splits.reduce((a, b) => Math.max(...b.map(s => s.length)) < Math.max(...a.map(s => s.length)) ? b : a);
  return {lines: best, size: n(Math.min(maxSize, width / (Math.max(...best.map(s => s.length)) * SERIF_CHAR)))};
}

/**
 * Pure function. Outline of the bag's front face, top edge at y = top, standing on y = 0 (slight belly, gusseted
 * bottom corners).
 *
 * Examples:
 *     bagOutline(-440).startsWith("M-150,-440")  // true
 */
function bagOutline(top) {
  const w = BAG.half;
  return `M${-w},${top} L${w},${top} C${w + 3},${n(top * 0.6)} ${w + 10},-70 ${w + 7},-16 Q${w + 5},-3 ${w - 16},-3 Q0,3 ${-(w - 16)},-3 ` +
    `Q${-(w + 5)},-3 ${-(w + 7)},-16 C${-(w + 10)},-70 ${-(w + 3)},${n(top * 0.6)} ${-w},${top} Z`;
}

/**
 * Near-pure function (advances rng). The printed pattern of a label band, in the accent colour, filling the box
 * (x, y, w, h). Clip it to the band yourself.
 *
 * Args:
 *     pattern (string): waves, dots, mountains, botanical, sunburst or stripes
 *
 * Examples:
 *     bagPattern("stripes", "#e0a458", -110, -280, 220, 90, seeded(1))  // '<g …><line …/>…</g>'
 */
function bagPattern(pattern, accent, x, y, w, h, rng) {
  if (pattern === "waves") {
    const rows = 6, amp = 5;
    return `<g fill="none" stroke="${accent}" stroke-width="3.4" stroke-linecap="round">` + Array.from({length: rows}, (_, i) => {
      const yy = y + h * (i + 0.7) / rows, phase = (i % 2) * 20;
      return `<path d="M${n(x - 40 + phase)},${n(yy)} q20,${-amp} 40,0${" t40,0".repeat(Math.ceil(w / 40) + 2)}"/>`;
    }).join("") + `</g>`;
  }
  if (pattern === "dots") {
    const step = 15, rows = Math.ceil(h / step) + 1, cols = Math.ceil(w / step) + 1;
    return `<g fill="${accent}">` + Array.from({length: rows * cols}, (_, i) => {
      const r = Math.floor(i / cols), c = i % cols, radius = 4.6 * (1 - r / rows * 0.75);
      return `<circle cx="${n(x + c * step + (r % 2) * step / 2)}" cy="${n(y + r * step + 6)}" r="${n(radius)}"/>`;
    }).join("") + `</g>`;
  }
  if (pattern === "mountains") {
    const ridge = (base, height, peaks, opacity) => {
      const pts = Array.from({length: peaks * 2 + 1}, (_, i) => [x + w * i / (peaks * 2), i % 2 ? base - height * (0.6 + rng() * 0.4) : base - height * rng() * 0.3]);
      return `<path d="M${n(x)},${n(y + h + 2)} L${pts.map(([px, py]) => `${n(px)},${n(py)}`).join(" L")} L${n(x + w)},${n(y + h + 2)} Z" fill="${accent}" opacity="${opacity}"/>`;
    };
    return `<circle cx="${n(x + w * 0.72)}" cy="${n(y + h * 0.34)}" r="${n(h * 0.2)}" fill="none" stroke="${accent}" stroke-width="3"/>` +
      ridge(y + h * 0.75, h * 0.55, 3, 0.45) + ridge(y + h * 0.95, h * 0.45, 4, 0.7) + ridge(y + h + 2, h * 0.25, 5, 1);
  }
  if (pattern === "botanical") {
    const leaf = (len, angle, lx, ly) => `<path d="M0,0 Q${n(len * 0.5)},${n(-len * 0.32)} ${n(len)},0 Q${n(len * 0.5)},${n(len * 0.32)} 0,0 Z" transform="translate(${n(lx)},${n(ly)}) rotate(${n(angle)})"/>`;
    const sprig = sx => {
      const tall = h * (0.7 + rng() * 0.35), lean = (rng() - 0.5) * 30, leaves = 4;
      const stem = `<path d="M${n(sx)},${n(y + h + 4)} Q${n(sx + lean)},${n(y + h - tall * 0.5)} ${n(sx + lean * 0.6)},${n(y + h - tall)}" fill="none" stroke="${accent}" stroke-width="2.2"/>`;
      const ls = Array.from({length: leaves}, (_, i) => {
        const t = (i + 1) / (leaves + 1), lx = sx + lean * t * 0.9, ly = y + h - tall * t, side = i % 2 ? 1 : -1;
        return leaf(16 - i * 1.6, side > 0 ? -35 : -145, lx, ly);
      }).join("");
      return stem + ls + leaf(13, -95, sx + lean * 0.6, y + h - tall);
    };
    return `<g fill="${accent}">${Array.from({length: 6}, (_, i) => sprig(x + w * (i + 0.5) / 6 + (rng() - 0.5) * 10)).join("")}</g>`;
  }
  if (pattern === "sunburst") {
    const cx = x + w / 2, cy = y + h + 6, rays = 22, R = w;
    const wedges = Array.from({length: rays}, (_, i) => {
      if (i % 2) return "";
      const a0 = Math.PI + Math.PI * i / rays, a1 = Math.PI + Math.PI * (i + 1) / rays;
      return `<path d="M${n(cx)},${n(cy)} L${n(cx + Math.cos(a0) * R)},${n(cy + Math.sin(a0) * R)} L${n(cx + Math.cos(a1) * R)},${n(cy + Math.sin(a1) * R)} Z"/>`;
    }).join("");
    return `<g fill="${accent}" opacity="0.55">${wedges}</g><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(h * 0.5)}" fill="${accent}"/>` +
      `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(h * 0.62)}" fill="none" stroke="${accent}" stroke-width="2.5"/>`;
  }
  // stripes
  return `<g stroke="${accent}" stroke-width="9">` + Array.from({length: Math.ceil((w + h) / 22) + 1}, (_, i) =>
    `<line x1="${n(x + i * 22 - h)}" y1="${n(y + h)}" x2="${n(x + i * 22)}" y2="${n(y)}"/>`).join("") + `</g>`;
}

/**
 * Near-pure function (advances rng). The printed label: pattern band, product name, origin, process, roast dots and
 * tasting notes, inside the label box of BAG.
 *
 * Args:
 *     p (Object): Bag params (label, accent, pattern)
 *     info (Object): {name, origin, process, roast, notes}
 *     id (string): Unique id prefix
 *
 * Examples:
 *     bagLabel(kinds["coffee-bag"].defaults, {name: "Yirga Lantern", origin: "Ethiopia", process: "Washed", roast: "Light", notes: "Peach"}, "p1", seeded(1))
 *     // '<defs>…</defs><rect …/>…<text …>Yirga Lantern</text>…'
 */
function bagLabel(p, info, id, rng) {
  const half = BAG.half - BAG.labelInset, top = BAG.labelTop, bottom = BAG.labelBottom, w = half * 2;
  const ink = inkOn(p.label, EMBER.espresso, "#f6efe2");
  const {lines, size} = labelNameLines(info.name, w - 30, 34);
  const lineH = size * 1.04, ruleY = bottom - 74, nameY = ruleY - 12, firstY = nameY - lineH * (lines.length - 1);
  const band = firstY - size * 0.95 - 10;
  const notesSize = n(Math.min(14, (w - 24) / (Math.max(1, info.notes.length) * ITALIC_CHAR)));
  const dots = ROAST_DOTS[info.roast] ?? 2;
  const defs = `<defs><clipPath id="${id}-band"><rect x="${-half}" y="${top}" width="${w}" height="${n(band - top)}" rx="6"/></clipPath></defs>`;
  const name = lines.map((line, i) => `<text x="0" y="${n(firstY + i * lineH)}" text-anchor="middle" font-family="serif" font-weight="bold" font-size="${size}" fill="${ink}">${esc(line)}</text>`).join("");
  const roast = [0, 1, 2].map(i => `<circle cx="${half - 44 + i * 13}" cy="${bottom - 42}" r="4.6" fill="${i < dots ? ink : "none"}" stroke="${ink}" stroke-width="1.4"/>`).join("");
  return defs + `<rect x="${-half + 2}" y="${top + 3}" width="${w}" height="${bottom - top}" rx="6" fill="#000" opacity="0.13"/>` +
    `<rect x="${-half}" y="${top}" width="${w}" height="${bottom - top}" rx="6" fill="${p.label}"/>` +
    `<g clip-path="url(#${id}-band)">${bagPattern(p.pattern, p.accent, -half, top, w, band - top, rng)}</g>` +
    `<line x1="${-half}" y1="${n(band)}" x2="${half}" y2="${n(band)}" stroke="${ink}" stroke-width="1.2" opacity="0.5"/>` + name +
    `<line x1="-36" y1="${ruleY}" x2="36" y2="${ruleY}" stroke="${ink}" stroke-width="1.4" opacity="0.7"/>` +
    `<text x="0" y="${bottom - 58}" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="12.5" letter-spacing="3" fill="${ink}">${esc(info.origin.toUpperCase())}</text>` +
    `<text x="${-half + 14}" y="${bottom - 38}" font-family="sans-serif" font-size="10" letter-spacing="1.4" fill="${ink}" opacity="0.85">${esc(info.process.toUpperCase())}</text>` +
    `<text x="${half - 54}" y="${bottom - 38}" text-anchor="end" font-family="sans-serif" font-size="10" letter-spacing="1.4" fill="${ink}" opacity="0.85">ROAST</text>` + roast +
    `<text x="0" y="${bottom - 14}" text-anchor="middle" font-family="serif" font-style="italic" font-size="${notesSize}" fill="${ink}">${esc(info.notes)}</text>` +
    `<rect x="${-half + 5}" y="${top + 5}" width="${w - 10}" height="${bottom - top - 10}" rx="4" fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.35"/>`;
}

/**
 * Pure function. The label text of a product (falls back to a house blend for scenes without a product).
 *
 * Examples:
 *     bagInfo({name: "Gayo Ember", attrs: {Origin: "Indonesia", Process: "Wet-hulled", Roast: "Dark", Notes: "Cedar"}}).roast  // "Dark"
 */
function bagInfo(product) {
  const a = product?.attrs ?? {};
  return {name: product?.name ?? "Hollow House Blend", origin: a.Origin ?? "Multi-origin", process: a.Process ?? "Washed", roast: a.Roast ?? "Medium", notes: a.Notes ?? "Cocoa · Toffee · Red apple"};
}

/**
 * Near-pure function (advances rng). A stand-up coffee pouch in local units (origin = floor under its centre). Front
 * view, or a three-quarter view with the side gusset showing on the right.
 *
 * Args:
 *     p (Object): colour, label, accent, pattern, tie
 *     info (Object): Label text, see bagInfo
 *     id (string): Unique id prefix
 *     rng (function): Seeded random
 *     angled (boolean): Three-quarter view
 *
 * Returns:
 *     string: SVG markup
 *
 * Examples:
 *     bagFigure(kinds["coffee-bag"].defaults, bagInfo(null), "p1", seeded(1), false)  // '<defs>…</defs><g …>…</g>'
 */
function bagFigure(p, info, id, rng, angled) {
  const c = p.colour, w = BAG.half, mat = bagMaterial(c), top = p.tie ? -(BAG.height - BAG.rolled) : -BAG.height;
  const outline = bagOutline(top);
  const hi = mat === "foil" ? 0.16 : mat === "white" ? 0.5 : 0.24, lo = mat === "foil" ? 0.5 : 0.3;
  const grain = mat === "kraft" ? grainFilter(`${id}-gr`, 0.9, 0.22, 7) : mat === "white" ? grainFilter(`${id}-gr`, 1.2, 0.05, 7) : grainFilter(`${id}-gr`, 1.6, 0.1, 7);
  const defs = `<defs>${grain}<clipPath id="${id}-clip"><path d="${outline}"/></clipPath>` +
    linear(`${id}-sh`, [[0, "#000", lo * 0.35], [0.1, "#fff", hi * 0.6], [0.24, "#fff", hi * 0.25], [0.55, "#000", 0], [0.86, "#000", lo * 0.45], [1, "#000", lo * 0.8]], 0, 0, 1, 0) +
    linear(`${id}-vs`, [[0, "#fff", 0.08], [0.2, "#fff", 0], [0.88, "#000", 0], [1, "#000", 0.28]]) +
    radial(`${id}-puff`, [[0, "#fff", mat === "foil" ? 0.1 : 0.22], [1, "#fff", 0]], 0.3, 0.4, 0.45) +
    linear(`${id}-roll`, [[0, shade(c, 0.12)], [0.35, shade(c, 0.3)], [0.7, shade(c, -0.1)], [1, shade(c, -0.4)]]) +
    linear(`${id}-tin`, [[0, "#8d8a84"], [0.3, "#efece6"], [0.55, "#b9b6b0"], [1, "#6d6a64"]]) +
    `<pattern id="${id}-crimp" width="3" height="10" patternUnits="userSpaceOnUse"><rect width="1.2" height="10" fill="#000" opacity="0.16"/></pattern></defs>`;
  const fleck = mat === "kraft" ? Array.from({length: 70}, () => {
    const x = (rng() * 2 - 1) * w, y = top + rng() * (-top), a = rng() * Math.PI, l = 2 + rng() * 7;
    return `<line x1="${n(x)}" y1="${n(y)}" x2="${n(x + Math.cos(a) * l)}" y2="${n(y + Math.sin(a) * l)}" stroke="${shade(c, rng() > 0.5 ? -0.3 : 0.3)}" stroke-width="0.9" opacity="0.5"/>`;
  }).join("") : "";
  const crinkle = Array.from({length: 5}, () => {
    const x = (rng() * 1.8 - 0.9) * w, sway = (rng() - 0.5) * 30, width = 8 + rng() * 16;
    const d = `M${n(x)},${top} C${n(x + sway)},${n(top * 0.66)} ${n(x - sway)},${n(top * 0.33)} ${n(x + sway * 0.4)},0`;
    return `<path d="${d}" fill="none" stroke="#fff" stroke-width="${n(width)}" opacity="${n((mat === "foil" ? 0.04 : 0.035) + rng() * 0.03)}"/>` +
      `<path d="${d}" transform="translate(${n(width * 0.6)},0)" fill="none" stroke="#000" stroke-width="1.2" opacity="${n(mat === "foil" ? 0.2 : 0.05)}"/>`;
  }).join("");
  const gusset = `<path d="M${-w + 6},-26 Q0,-12 ${w - 6},-26" fill="none" stroke="#000" stroke-width="1.6" opacity="0.2"/><path d="M${-w + 8},-23 Q0,-9 ${w - 8},-23" fill="none" stroke="#fff" stroke-width="1" opacity="0.18"/>`;
  const sealTop = p.tie ? "" : `<rect x="${-w}" y="${top}" width="${w * 2}" height="${BAG.seal}" fill="url(#${id}-crimp)"/>` +
    `<line x1="${-w}" y1="${top + BAG.seal}" x2="${w}" y2="${top + BAG.seal}" stroke="#000" stroke-width="1.2" opacity="0.2"/>` +
    `<line x1="${-w}" y1="${top + BAG.seal + 16}" x2="${w}" y2="${top + BAG.seal + 16}" stroke="#000" stroke-width="2" opacity="0.14"/>` +
    `<line x1="${-w}" y1="${top + BAG.seal + 18}" x2="${w}" y2="${top + BAG.seal + 18}" stroke="#fff" stroke-width="1.2" opacity="0.2"/>` +
    `<path d="M${-w - 1},${top + BAG.seal + 6} l8,4 l-8,4 Z M${w + 1},${top + BAG.seal + 6} l-8,4 l8,4 Z" fill="#000" opacity="0.35"/>`;
  const rollY = top - BAG.roll;
  const roll = p.tie ? `<rect x="${-w - 3}" y="${rollY}" width="${w * 2 + 6}" height="${BAG.roll + 6}" rx="${BAG.roll / 2}" fill="url(#${id}-roll)" filter="url(#${id}-gr)"/>` +
    `<path d="M${-w + 4},${rollY + 9} L${w - 4},${rollY + 9}" stroke="#fff" stroke-width="3" opacity="0.18"/>` +
    `<rect x="${-w - 26}" y="${rollY + 11}" width="${w * 2 + 52}" height="9" rx="2.5" fill="url(#${id}-tin)"/>` +
    `<path d="M${-w - 26},${rollY + 11} q-8,8 -2,26 l7,-2 q-4,-14 4,-15 Z M${w + 26},${rollY + 11} q8,8 2,26 l-7,-2 q4,-14 -4,-15 Z" fill="#9c9993"/>` +
    `<rect x="${-w - 3}" y="${top - 2}" width="${w * 2 + 6}" height="8" fill="#000" opacity="0.18"/>` : "";
  const brandInk = mat === "foil" ? "#e9dcc6" : EMBER.espresso, brandY = top + (p.tie ? 30 : BAG.seal + 40);
  const brand = emberMark(0, brandY, 15, brandInk, mat === "foil" ? "#2b2623" : c, brandInk) +
    `<text x="0" y="${brandY + 33}" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="12" letter-spacing="4.5" fill="${brandInk}" opacity="0.9">EMBER HOLLOW</text>` +
    `<text x="0" y="${brandY + 46}" text-anchor="middle" font-family="sans-serif" font-size="7.5" letter-spacing="5" fill="${brandInk}" opacity="0.75">ROASTERS</text>`;
  const vx = w - 40, vy = top + (p.tie ? 28 : BAG.seal + 34);
  const valve = `<circle cx="${vx}" cy="${vy + 1.5}" r="14" fill="#000" opacity="0.2"/><circle cx="${vx}" cy="${vy}" r="14" fill="${shade(c, mat === "foil" ? 0.12 : -0.06)}"/>` +
    `<circle cx="${vx}" cy="${vy}" r="8.5" fill="${mat === "foil" ? "#1a1715" : shade(c, -0.25)}"/>` +
    `<path d="M${vx - 11},${vy - 5} A12,12 0 0 1 ${vx + 2},${vy - 12}" fill="none" stroke="#fff" stroke-width="1.6" opacity="0.45"/>` +
    [0, 1, 2].map(i => `<circle cx="${n(vx + Math.cos(i * 2.1) * 4)}" cy="${n(vy + Math.sin(i * 2.1) * 4)}" r="1.1" fill="#000" opacity="0.6"/>`).join("");
  const front = `<path d="${outline}" fill="${c}" filter="url(#${id}-gr)"/><g clip-path="url(#${id}-clip)">${fleck}` +
    `${bagLabel(p, info, id, rng)}${crinkle}<rect x="${-w - 12}" y="${top}" width="${w * 2 + 24}" height="${-top}" fill="url(#${id}-sh)"/>` +
    `<rect x="${-w - 12}" y="${top}" width="${w * 2 + 24}" height="${-top}" fill="url(#${id}-vs)"/><rect x="${-w - 12}" y="${top}" width="${w * 2 + 24}" height="${-top}" fill="url(#${id}-puff)"/>${sealTop}${gusset}</g>` +
    `<path d="M${-w},${top} L${w},${top}" stroke="#fff" stroke-width="1.5" opacity="0.3"/>${brand}${valve}`;
  if (!angled) return defs + front + roll;
  // three-quarter: the front face squeezed and shifted left, the side gusset (with its centre fold) on the right
  const squeeze = 0.84, shift = -26, fr = w * squeeze + shift, sd = BAG.side, rise = sd * 0.22;
  const side = `M${n(fr)},${top} L${n(fr + sd * 0.5)},${n(top - rise * 0.6)} C${n(fr + sd * 0.8)},${n(top * 0.5)} ${n(fr + sd + 6)},-60 ${n(fr + sd)},${n(-rise - 10)} ` +
    `Q${n(fr + sd * 0.6)},${n(-rise * 0.3)} ${n(fr + 4)},-6 C${n(fr + 10)},-70 ${n(fr + 4)},${n(top * 0.6)} ${n(fr)},${top} Z`;
  const fold = `M${n(fr + sd * 0.25)},${n(top - rise * 0.3)} C${n(fr + sd * 0.4)},${n(top * 0.5)} ${n(fr + sd * 0.55)},-80 ${n(fr + sd * 0.5)},${n(-rise * 0.6 - 6)}`;
  const sideDefs = `<defs>${linear(`${id}-side`, [[0, shade(c, mat === "foil" ? -0.1 : -0.18)], [0.45, shade(c, mat === "foil" ? 0.04 : -0.3)], [0.55, shade(c, -0.42)], [1, shade(c, -0.5)]], 0, 0, 1, 0)}</defs>`;
  return defs + sideDefs + `<path d="${side}" fill="url(#${id}-side)" filter="url(#${id}-gr)"/><path d="${fold}" fill="none" stroke="#fff" stroke-width="1.4" opacity="0.18"/>` +
    `<g transform="matrix(${squeeze},0.035,0,1,${shift},0)">${front}${roll}</g>`;
}

/**
 * Near-pure function (advances rng). The coffee bag on the counter in the morning: a cup of it steaming beside the
 * bag, a bowl and a spill of beans (view 3).
 *
 * Examples:
 *     bagScene(kinds["coffee-bag"].defaults, bagInfo(null), "p1", seeded(1))  // '<defs>…</defs>…'
 */
function bagScene(p, info, id, rng) {
  const floor = 712, s = 1.08, bx = 330;
  return equipRoom(`${id}-room`, rng, {wall: "#ead9bf", wood: "#8a5a3a", counterY: 520}) +
    equipCastShadow(`${id}-cs`, bx, floor, 150 * s, 440 * s, 0.2) + softShadow(`${id}-bs`, bx, floor + 2, 165 * s, 16, 0.4) +
    `<g transform="translate(${bx},${floor}) scale(${s})">${bagFigure(p, info, `${id}-bag`, rng, false)}</g>` +
    softShadow(`${id}-cup`, 610, 742, 70, 10, 0.3) + equipCup(`${id}-cupg`, 610, 742, 1.15, "#d8ccb6") + equipSteam(`${id}-st`, 610, 620, 150) +
    equipBowl(`${id}-bowl`, rng, 140, 730, 70, "#b4532f") + equipBeans(rng, 470, 760, 110, 20, 14, 11);
}

/** Bag placement in studio views: scale of the front view. */
const BAG_SCALE = 1.24;

const bagKind = {
  label: "Coffee bag",
  defaults: {colour: "#b48e62", label: "#a8432f", accent: "#f1e4cc", pattern: "waves", tie: true},
  draw(p, ctx) {
    const info = bagInfo(ctx.product), id = `${ctx.uid}-bag`;
    if (ctx.view === 3) return bagScene(p, info, ctx.uid, ctx.rng);
    if (ctx.view === 2) {
      // close-up of the label: its centre at the middle of the frame
      const S = 2.3, focus = (BAG.labelTop + BAG.labelBottom) / 2;
      return `<g transform="translate(400,${n(450 - focus * S)}) scale(${S})">${bagFigure(p, info, id, ctx.rng, false)}</g>`;
    }
    const angled = ctx.view === 1, s = BAG_SCALE;
    const beans = angled ? equipBeans(ctx.rng, 205, 676, 70, 12, 9, 10) : "";
    return softShadow(ctx.uid, angled ? 420 : 400, EQUIP_FLOOR + 2, (BAG.half + (angled ? 30 : 0)) * s, 18, 0.38) +
      `<g transform="translate(400,${EQUIP_FLOOR}) scale(${s})">${bagFigure(p, info, id, ctx.rng, angled)}</g>` + beans;
  },
};

/* ───────────────────────────── mug and tasting cup ───────────────────────────── */

/**
 * Stoneware shapes in local units: rim radius R, height, the unglazed foot's height and how far it tucks in.
 * mug: tall and slightly bellied with a handle; cup: a wide handleless cupping bowl.
 */
const STONEWARE = {
  mug: {R: 112, height: 270, foot: 30, tuck: 10, belly: 0.07, handle: true},
  cup: {R: 140, height: 170, foot: 22, tuck: 16, flare: 0.62, handle: false},
};
/** Below this luminance a glaze is dark, so its iron speckles show light instead of dark. */
const GLAZE_DARK = 0.1;

/**
 * Pure function. Radius of a stoneware body at height fraction t (0 = floor, 1 = rim).
 *
 * Examples:
 *     stonewareRadius(STONEWARE.mug, 1)  // 112
 *     stonewareRadius(STONEWARE.cup, 0) < 100  // true (narrow foot)
 */
function stonewareRadius(shape, t) {
  const footT = shape.foot / shape.height;
  const r = shape.handle ? shape.R * (1 - shape.belly * (1 - Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)))) : shape.R * (shape.flare + (1 - shape.flare) * Math.pow(t, 0.65));
  return n(t < footT ? r - shape.tuck * (1 - t / footT) : r);
}

/**
 * Near-pure function (advances rng). A glazed stoneware mug or cup in local units (origin = floor under its centre).
 *
 * Args:
 *     p (Object): colour (glaze), shape ("mug" | "cup"), clay, speckle (0..1), drip (0..1)
 *     id (string): Unique id prefix
 *     rng (function): Seeded random (speckles, drips)
 *     opts.e (number): Ellipse ratio of the rim (0 = side on, 1 = from above)
 *     opts.coffee (boolean): Filled with black coffee
 *     opts.turn (number): 1 = handle fully to the right; smaller = handle turned away (foreshortened)
 *
 * Returns:
 *     {markup: string, lift: number}: lift = how far the lowest point sits below the origin
 *
 * Examples:
 *     mugFigure(kinds.mug.defaults, "p1", seeded(1), {e: 0.16, coffee: false, turn: 1}).lift  // ≈ 16
 */
function mugFigure(p, id, rng, {e, coffee, turn}) {
  const shape = STONEWARE[p.shape] ?? STONEWARE.mug, c = p.colour, H = shape.height, R = shape.R, steps = 18;
  const side = Array.from({length: steps + 1}, (_, i) => { const t = i / steps; return [stonewareRadius(shape, t), -H * t]; });
  const r0 = side[0][0];
  const left = side.slice().reverse().map(([r, y]) => `${n(-r)},${n(y)}`).join(" L");
  const right = side.map(([r, y]) => `${n(r)},${n(y)}`).join(" L");
  const body = `M${left} A${r0},${n(r0 * e)} 0 0 0 ${right} A${R},${n(R * e)} 0 0 0 ${-R},${-H} Z`;
  // the glaze stops above the foot along a wavy line that follows the front of the body, with a few drips
  const glazeY = -(shape.foot + 10), rg = stonewareRadius(shape, -glazeY / H), amp = 2 + p.drip * 7;
  const phase = rng() * 6, drips = Array.from({length: Math.round(1 + p.drip * 5)}, () => [(rng() * 1.6 - 0.8) * rg, 6 + rng() * 9, (4 + rng() * 16) * p.drip]);
  const edge = Array.from({length: 41}, (_, i) => {
    const x = rg - 2 * rg * i / 40, front = rg * e * Math.sqrt(Math.max(0, 1 - (x / rg) ** 2));
    const wave = amp * (Math.sin(x * 0.045 + phase) * 0.6 + Math.sin(x * 0.13 + phase * 2) * 0.4);
    const drop = drips.reduce((sum, [dx, w, len]) => sum + len * Math.exp(-(((x - dx) / w) ** 2)), 0);
    return [x, glazeY + front + wave + drop];
  });
  const glazeClip = `M${R + 40},${-H - 80} L${R + 40},${n(edge[0][1])} L${edge.map(([x, y]) => `${n(x)},${n(y)}`).join(" L")} L${-R - 40},${n(edge[40][1])} L${-R - 40},${-H - 80} Z`;
  const dark = luminance(c) < GLAZE_DARK, speckInk = dark ? "#d9c8a8" : "#3b2416";
  const specks = Array.from({length: Math.round(p.speckle * 90)}, () => {
    const t = rng(), y = -H * t, r = stonewareRadius(shape, t) * 0.96, x = (rng() * 2 - 1) * r;
    return `<circle cx="${n(x)}" cy="${n(y + r * e * Math.sqrt(Math.max(0, 1 - (x / r) ** 2)) * rng())}" r="${n(0.6 + rng() * 1.8)}" fill="${speckInk}" opacity="${n(0.35 + rng() * 0.5)}"/>`;
  }).join("");
  const glazeStops = [[0, shade(c, -0.28)], [0.1, shade(c, 0.05)], [0.24, shade(c, 0.3)], [0.4, c], [0.75, shade(c, -0.28)], [0.92, shade(c, -0.12)], [1, shade(c, -0.4)]];
  const defs = `<defs>${linear(`${id}-gl`, glazeStops, 0, 0, 1, 0)}${linear(`${id}-cl`, [[0, shade(p.clay, -0.15)], [0.25, shade(p.clay, 0.2)], [0.75, shade(p.clay, -0.25)], [1, shade(p.clay, -0.45)]], 0, 0, 1, 0)}` +
    linear(`${id}-in`, [[0, shade(c, -0.45)], [0.6, shade(c, -0.12)], [1, shade(c, 0.12)]]) +
    linear(`${id}-spec`, [[0, "#fff", 0], [0.15, "#fff", 0.75], [0.7, "#fff", 0.35], [1, "#fff", 0]]) +
    radial(`${id}-cof`, [[0, "#6b3b1f"], [0.7, "#2e170b"], [0.9, "#8a5a32"], [1, "#4a2a16"]], 0.5, 0.5, 0.5) +
    grainFilter(`${id}-clayg`, 1.1, 0.35, 4) +
    `<clipPath id="${id}-glz"><path d="${glazeClip}"/></clipPath><clipPath id="${id}-bd"><path d="${body}"/></clipPath></defs>`;
  const hx = R * 0.92, hw = 70 * turn;
  const handle = shape.handle ? `<path d="M${n(hx - 8)},${n(-H * 0.8)} C${n(R + hw)},${n(-H * 0.86)} ${n(R + hw * 1.1)},${n(-H * 0.3)} ${n(hx - 6)},${n(-H * 0.3)}" fill="none" stroke="${shade(c, -0.22)}" stroke-width="26" stroke-linecap="round"/>` +
    `<path d="M${n(hx - 8)},${n(-H * 0.8)} C${n(R + hw)},${n(-H * 0.86)} ${n(R + hw * 1.1)},${n(-H * 0.3)} ${n(hx - 6)},${n(-H * 0.3)}" fill="none" stroke="${shade(c, 0.05)}" stroke-width="16" stroke-linecap="round"/>` +
    `<path d="M${n(R + hw * 0.35)},${n(-H * 0.78)} C${n(R + hw * 0.85)},${n(-H * 0.76)} ${n(R + hw * 0.95)},${n(-H * 0.55)} ${n(R + hw * 0.85)},${n(-H * 0.45)}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.4"/>` : "";
  const sx = -R * 0.58;
  const glaze = `<g clip-path="url(#${id}-glz)"><path d="${body}" fill="url(#${id}-gl)"/><g clip-path="url(#${id}-bd)">${specks}` +
    `<rect x="${n(sx)}" y="${-H + 22}" width="13" height="${n(H * 0.62)}" rx="6.5" fill="url(#${id}-spec)"/>` +
    `<rect x="${n(sx - 18)}" y="${-H + 14}" width="44" height="${n(H * 0.75)}" rx="22" fill="#fff" opacity="0.08"/></g></g>` +
    `<path d="M${edge.map(([x, y]) => `${n(x)},${n(y)}`).join(" L")}" fill="none" stroke="${shade(c, -0.3)}" stroke-width="3" opacity="0.55" clip-path="url(#${id}-bd)"/>`;
  const wall = shape.handle ? 9 : 7, ri = R - wall, level = shape.handle ? 26 : 30;
  const inner = `<ellipse cy="${-H}" rx="${R}" ry="${n(R * e)}" fill="${shade(c, 0.22)}"/><ellipse cy="${-H}" rx="${ri}" ry="${n(ri * e)}" fill="url(#${id}-in)"/>`;
  const cof = coffee ? `<defs><clipPath id="${id}-ic"><ellipse cy="${-H}" rx="${ri}" ry="${n(ri * e)}"/></clipPath></defs><g clip-path="url(#${id}-ic)">` +
    `<ellipse cy="${n(-H + level * Math.sqrt(1 - e * e))}" rx="${ri - 2}" ry="${n((ri - 2) * e)}" fill="url(#${id}-cof)"/>` +
    `<ellipse cx="${n(-ri * 0.35)}" cy="${n(-H + level * Math.sqrt(1 - e * e) - ri * e * 0.35)}" rx="${n(ri * 0.25)}" ry="${n(ri * e * 0.12)}" fill="#fff" opacity="0.25"/></g>` : "";
  const rimShine = `<path d="M${-R + 6},${n(-H + R * e * 0.4)} A${R},${n(R * e)} 0 0 0 ${n(-R * 0.3)},${n(-H + R * e * 0.97)}" fill="none" stroke="#fff" stroke-width="2.5" opacity="0.6"/>`;
  const markup = defs + `<path d="${body}" fill="url(#${id}-cl)" filter="url(#${id}-clayg)"/>` + glaze + handle + inner + cof + rimShine;
  return {markup, lift: n(r0 * e)};
}

/**
 * Near-pure function (advances rng). Studio arrangement for views 0 and 1: one mug, or the cupping pair side by side.
 *
 * Examples:
 *     mugStudio(kinds.mug.defaults, "p1", seeded(1), false)  // '<defs>…</defs>…'
 */
function mugStudio(p, id, rng, angled) {
  const pair = p.shape === "cup", e = angled ? 0.4 : 0.15, s = pair ? 1.4 : 1.65;
  const figs = pair ? [[118, -52, 0.86], [-92, 0, 1]] : [[angled ? -20 : -36, 0, 1]];
  return figs.map(([dx, dy, k], i) => {
    const fig = mugFigure(p, `${id}-m${i}`, rng, {e, coffee: angled, turn: angled ? 0.55 : 1});
    const S = s * k, x = 400 + dx * s, y = EQUIP_FLOOR + dy * s;
    const R = (STONEWARE[p.shape] ?? STONEWARE.mug).R;
    return softShadow(`${id}-sh${i}`, x + 8, y, R * S * 0.95, 16 + e * 30, 0.36) + `<g transform="translate(${n(x)},${n(y - fig.lift * S)}) scale(${n(S)})">${fig.markup}</g>`;
  }).join("") + (angled ? equipBeans(rng, pair ? 640 : 610, 690, 60, 12, 6, 10) : "");
}

/**
 * Near-pure function (advances rng). Close-up where the glaze breaks above the raw clay foot: drips, speckles, the
 * sandy clay (view 2).
 *
 * Examples:
 *     mugDetail(kinds.mug.defaults, "p1", seeded(1))  // '<defs>…</defs>…'
 */
function mugDetail(p, id, rng) {
  const shape = STONEWARE[p.shape] ?? STONEWARE.mug, S = 3.1, fig = mugFigure(p, `${id}-m`, rng, {e: 0.15, coffee: false, turn: 1});
  const fx = -shape.R * 0.25, fy = -(shape.foot + 30);
  return softShadow(`${id}-sh`, 400 - fx * S, 430 - fy * S + 10, shape.R * S, 40, 0.4) + `<g transform="translate(${n(400 - fx * S)},${n(430 - fy * S)}) scale(${S})">${fig.markup}</g>`;
}

/**
 * Near-pure function (advances rng). The mug (or cups) on a café table in morning light, steaming, beans and a
 * pour-over behind (view 3).
 *
 * Examples:
 *     mugScene(kinds.mug.defaults, "p1", seeded(1))  // '<defs>…</defs>…'
 */
function mugScene(p, id, rng) {
  const pair = p.shape === "cup", floor = 720, s = pair ? 1.15 : 1.3;
  const room = equipRoom(`${id}-room`, rng, {wall: "#ead6b8", wood: "#7a4e30", counterY: 500});
  const pour = equipPourOver(`${id}-po`, 680, 590, 0.75, "#ece4d6");
  const figs = pair ? [[215, -30, 0.9], [475, 0, 1]] : [[370, 0, 1]];
  const cups = figs.map(([x, dy, k], i) => {
    const fig = mugFigure(p, `${id}-m${i}`, rng, {e: 0.3, coffee: true, turn: 0.8});
    const S = s * k, sh = (STONEWARE[p.shape] ?? STONEWARE.mug);
    return equipCastShadow(`${id}-cs${i}`, x, floor + dy, sh.R * S, sh.height * S, 0.18) + softShadow(`${id}-ss${i}`, x, floor + dy, sh.R * S, 14, 0.4) +
      `<g transform="translate(${x},${n(floor + dy - fig.lift * S)}) scale(${n(S)})">${fig.markup}</g>` + equipSteam(`${id}-st${i}`, x, floor + dy - sh.height * S - 10, 150);
  }).join("");
  return room + equipCastShadow(`${id}-pcs`, 680, 590, 64, 210, 0.14) + pour.markup + cups + equipBeans(rng, 150, 760, 90, 20, 12, 11);
}

const mugKind = {
  label: "Mug / cup",
  defaults: {colour: "#b4532f", shape: "mug", clay: "#a2795a", speckle: 0.5, drip: 0.5},
  spec: {speckle: {min: 0, max: 1, step: 0.05}, drip: {min: 0, max: 1, step: 0.05}},
  draw(p, ctx) {
    if (ctx.view === 3) return mugScene(p, ctx.uid, ctx.rng);
    if (ctx.view === 2) return mugDetail(p, ctx.uid, ctx.rng);
    return mugStudio(p, ctx.uid, ctx.rng, ctx.view === 1);
  },
};

/* ───────────────────────────── pour-over dripper ───────────────────────────── */

/**
 * Dripper proportions in local units (origin = floor under its centre, y up negative): base disc radius and
 * thickness, neck radius and top, cone rim radius and height, lip width, cone depth inside.
 */
const DRIPPER = {base: 104, baseH: 14, neck: 46, neckTop: 40, rim: 150, top: 250, lip: 12, depth: 200};
/** Glass server under the dripper when `carafe` is set: its outline (local units, 158 tall). */
const CARAFE_PATH = "M-70,-10 C-80,-60 -64,-118 -40,-138 L-36,-158 L36,-158 L40,-138 C64,-118 80,-60 70,-10 Q68,0 58,0 L-58,0 Q-68,0 -70,-10 Z";

/**
 * Pure function. Points of one inner spiral rib projected for rim ellipse ratio e, from the rim down to the hole.
 *
 * Examples:
 *     dripperRib(0, 0.5, 4)[0]  // [138, -250]  (starts on the rim)
 */
function dripperRib(theta0, e, steps = 14) {
  const D = DRIPPER, inner = D.rim - D.lip, down = Math.sqrt(1 - e * e), twist = 1.1;
  return Array.from({length: steps + 1}, (_, i) => {
    const s = i / steps, r = inner * (1 - s) + 30 * s, a = theta0 + s * twist;
    return [n(r * Math.cos(a)), n(-D.top + r * Math.sin(a) * e + s * D.depth * down)];
  });
}

/**
 * Pure function. A glass server with a little brewed coffee in it, in local units (origin = floor centre, 158 tall).
 *
 * Examples:
 *     carafeGlass("p1")  // '<defs>…</defs><g clip-path="url(#p1-cc)">…</g>…'
 */
function carafeGlass(id) {
  return `<defs><clipPath id="${id}-cc"><path d="${CARAFE_PATH}"/></clipPath>${linear(`${id}-cf`, [[0, "#5a2e17"], [0.35, "#2a150b"], [1, "#160b06"]], 0, 0, 1, 0)}</defs>` +
    `<g clip-path="url(#${id}-cc)"><rect x="-90" y="-62" width="180" height="70" fill="url(#${id}-cf)"/><ellipse cx="0" cy="-62" rx="76" ry="7" fill="#7a4a2a"/></g>` +
    `<path d="${CARAFE_PATH}" fill="#fff" fill-opacity="0.16" stroke="#fff" stroke-opacity="0.75" stroke-width="2.5"/>` +
    `<path d="M-58,-30 C-64,-70 -52,-112 -34,-130" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity="0.6"/>`;
}

/**
 * Pure function. A ceramic cone dripper in local units (origin = floor under its base).
 *
 * Args:
 *     p (Object): colour, ribs, holes
 *     id (string): Unique id prefix
 *     opts.e (number): Rim ellipse ratio (how far we look in)
 *     opts.filter (boolean): A paper filter sits in the cone
 *
 * Returns:
 *     {markup: string, lift: number}
 *
 * Examples:
 *     dripperFigure(kinds.dripper.defaults, "p1", {e: 0.2, filter: true}).lift  // 20.8
 */
function dripperFigure(p, id, {e, filter}) {
  const D = DRIPPER, c = p.colour, Rt = D.rim, ri = Rt - D.lip, T = -D.top;
  const glaze = [[0, shade(c, -0.3)], [0.1, shade(c, 0.02)], [0.24, shade(c, 0.3)], [0.42, c], [0.76, shade(c, -0.26)], [0.92, shade(c, -0.12)], [1, shade(c, -0.4)]];
  const defs = `<defs>${linear(`${id}-g`, glaze, 0, 0, 1, 0)}${linear(`${id}-in`, [[0, shade(c, -0.38)], [0.55, shade(c, -0.1)], [1, shade(c, 0.12)]], 0, 0, 1, 0.4)}` +
    linear(`${id}-pp`, [[0, "#d9d0c0"], [0.25, "#fbf7ef"], [0.7, "#efe7d8"], [1, "#cfc5b3"]], 0, 0, 1, 0) +
    `<clipPath id="${id}-ic"><ellipse cy="${T}" rx="${ri}" ry="${n(ri * e)}"/></clipPath></defs>`;
  const base = `<path d="${equipCylinderSide(D.base, -D.baseH, 0, e)}" fill="url(#${id}-g)"/><ellipse cy="${-D.baseH}" rx="${D.base}" ry="${n(D.base * e)}" fill="${shade(c, 0.15)}"/>`;
  const neck = `<path d="${equipCylinderSide(D.neck, -D.neckTop, -D.baseH, e)}" fill="url(#${id}-g)"/>`;
  const cone = `M${-Rt},${T} L${-D.neck - 2},${-D.neckTop} A${D.neck + 2},${n((D.neck + 2) * e)} 0 0 0 ${D.neck + 2},${-D.neckTop} L${Rt},${T} A${Rt},${n(Rt * e)} 0 0 0 ${-Rt},${T} Z`;
  const shine = `<path d="M${-Rt * 0.72},${T + 22} L${-D.neck * 0.9},${-D.neckTop - 14} L${-D.neck * 0.7},${-D.neckTop - 14} L${-Rt * 0.6},${T + 22} Z" fill="#fff" opacity="0.45"/>`;
  const hy = T + 60, handle = `<path d="M${Rt - 26},${hy} C${Rt + 46},${hy - 6} ${Rt + 40},${hy + 92} ${Rt - 72},${hy + 104}" fill="none" stroke="${shade(c, -0.25)}" stroke-width="24" stroke-linecap="round"/>` +
    `<path d="M${Rt - 26},${hy} C${Rt + 46},${hy - 6} ${Rt + 40},${hy + 92} ${Rt - 72},${hy + 104}" fill="none" stroke="${shade(c, -0.04)}" stroke-width="19" stroke-linecap="round"/>` +
    `<path d="M${Rt + 2},${hy + 2} C${Rt + 30},${hy + 8} ${Rt + 26},${hy + 50} ${Rt + 8},${hy + 70}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.35"/>`;
  const ribs = Array.from({length: p.ribs}, (_, i) => {
    const pts = dripperRib(Math.PI * 2 * i / p.ribs, e), d = `M${pts.map(q => q.join(",")).join(" L")}`;
    return `<path d="${d}" fill="none" stroke="${shade(c, 0.2)}" stroke-width="3.2" stroke-linecap="round" opacity="0.8"/><path d="${d}" transform="translate(2,1.5)" fill="none" stroke="${shade(c, -0.35)}" stroke-width="1.6" opacity="0.6"/>`;
  }).join("");
  const interior = `<ellipse cy="${T}" rx="${Rt}" ry="${n(Rt * e)}" fill="${shade(c, 0.22)}"/><ellipse cy="${T}" rx="${ri}" ry="${n(ri * e)}" fill="url(#${id}-in)"/>` +
    `<g clip-path="url(#${id}-ic)">${ribs}</g>`;
  const top = T - 26, pr = Rt + 4;
  const paper = filter ? `<defs>${linear(`${id}-pi`, [[0, "#a89c86"], [0.45, "#d8cfbf"], [1, "#f3ece0"]], 0, 0, 1, 0)}<clipPath id="${id}-pc"><ellipse cy="${top}" rx="${pr - 3}" ry="${n((pr - 3) * e)}"/></clipPath></defs>` +
    `<ellipse cy="${top}" rx="${pr}" ry="${n(pr * e)}" fill="#f3ece0"/><ellipse cy="${top}" rx="${pr - 3}" ry="${n((pr - 3) * e)}" fill="url(#${id}-pi)"/>` +
    `<g clip-path="url(#${id}-pc)" fill="none" stroke="#8a7d68" stroke-width="1.5" opacity="0.6"><path d="M${n(-pr * 0.7)},${n(top - pr * e * 0.7)} L0,${n(top + pr * e * 1.6)} L${n(pr * 0.7)},${n(top - pr * e * 0.7)}"/></g>` +
    `<ellipse cx="0" cy="${n(top + pr * e * 0.45)}" rx="${n(pr * 0.3)}" ry="${n(pr * e * 0.3)}" fill="#5c4a36" opacity="0.35"/>` +
    `<path d="M${-pr},${top} A${pr},${n(pr * e)} 0 0 0 ${pr},${top} L${ri},${T} A${ri},${n(ri * e)} 0 0 1 ${-ri},${T} Z" fill="url(#${id}-pp)"/>` +
    `<path d="M${n(-pr * 0.5)},${n(top + pr * e * 0.86)} L${n(-ri * 0.5)},${n(T + ri * e * 0.86)}" stroke="#cdbfa6" stroke-width="7"/>` +
    `<path d="M${n(-pr * 0.5)},${n(top + pr * e * 0.86)} L${n(-ri * 0.5)},${n(T + ri * e * 0.86)}" stroke="#fff" stroke-width="7" stroke-dasharray="1.5 2.5" opacity="0.7"/>` : "";
  const lipFront = `<path d="M${-Rt},${T} A${Rt},${n(Rt * e)} 0 0 0 ${Rt},${T}" fill="none" stroke="${shade(c, 0.18)}" stroke-width="${filter ? 5 : 1.5}" opacity="0.9"/>`;
  const markup = defs + base + neck + handle + `<path d="${cone}" fill="url(#${id}-g)"/>` + shine + interior + paper + (filter ? lipFront : "");
  return {markup, lift: n(D.base * e)};
}

/**
 * Pure function. Straight-down close-up into the cone: the spiral ribs sweeping to the hole(s) (view 2).
 *
 * Examples:
 *     dripperTopDown(kinds.dripper.defaults, "p1")  // '<defs>…</defs>…'
 */
function dripperTopDown(p, id) {
  const c = p.colour, cx = 400, cy = 410, R = 330, inner = R - 28, hole = 34;
  const defs = `<defs>${radial(`${id}-in`, [[0, shade(c, -0.55)], [0.25, shade(c, -0.3)], [1, shade(c, 0.05)]], 0.5, 0.5, 0.5)}` +
    radial(`${id}-lip`, [[0.9, shade(c, 0.1)], [0.95, shade(c, 0.3)], [1, shade(c, -0.1)]], 0.5, 0.5, 0.5) +
    linear(`${id}-sh`, [[0, "#000", 0.35], [0.5, "#000", 0], [1, "#fff", 0.12]], 0, 0, 1, 1) + `</defs>`;
  const ribs = Array.from({length: p.ribs}, (_, i) => {
    const pts = Array.from({length: 21}, (_, k) => {
      const s = k / 20, r = inner * (1 - s) + (hole + 18) * s, a = Math.PI * 2 * i / p.ribs + s * 1.25;
      return `${n(cx + r * Math.cos(a))},${n(cy + r * Math.sin(a))}`;
    }).join(" L");
    return `<path d="M${pts}" fill="none" stroke="${shade(c, 0.25)}" stroke-width="7" stroke-linecap="round"/><path d="M${pts}" transform="translate(3,3)" fill="none" stroke="${shade(c, -0.45)}" stroke-width="3" opacity="0.6"/>`;
  }).join("");
  const holes = p.holes === 3
    ? [0, 1, 2].map(i => { const a = -Math.PI / 2 + i * Math.PI * 2 / 3; return `<circle cx="${n(cx + Math.cos(a) * 26)}" cy="${n(cy + Math.sin(a) * 26)}" r="12" fill="#1b0f08" stroke="${shade(c, 0.2)}" stroke-width="2"/>`; }).join("")
    : `<circle cx="${cx}" cy="${cy}" r="${hole}" fill="#1b0f08"/><circle cx="${cx}" cy="${cy}" r="${hole}" fill="none" stroke="${shade(c, 0.25)}" stroke-width="3"/><ellipse cx="${cx + 8}" cy="${cy + 10}" rx="16" ry="10" fill="#4a2a16" opacity="0.7"/>`;
  return softShadow(`${id}-s`, cx + 24, cy + 30, R + 10, R * 0.9, 0.3) +
    `<rect x="${cx + R - 40}" y="${cy - 40}" width="${800 - cx - R + 60}" height="80" rx="38" fill="${shade(c, -0.12)}"/>` + defs +
    `<circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#${id}-lip)"/><circle cx="${cx}" cy="${cy}" r="${inner}" fill="url(#${id}-in)"/>${ribs}` +
    `<circle cx="${cx}" cy="${cy}" r="${inner}" fill="url(#${id}-sh)"/>${holes}`;
}

/**
 * Near-pure function (advances rng). A pour-over in progress: the dripper on a glass server, a gooseneck kettle
 * pouring, steam, on a café counter (view 3).
 *
 * Examples:
 *     dripperScene(kinds.dripper.defaults, "p1", seeded(1))  // '<defs>…</defs>…'
 */
function dripperScene(p, id, rng) {
  const floor = 720, s = 1.2, tilt = -24, kx = 610, ky = 520, ks = 0.95;
  const room = equipRoom(`${id}-room`, rng, {wall: "#e9d6bb", wood: "#9a6a44", counterY: 500, tiles: true});
  const pour = equipPourOver(`${id}-po`, 300, floor, s, p.colour);
  const kettle = kettleFigure({colour: "#2a2826", handle: "#6b4a33", finish: "matte", electric: false, thermometer: false}, `${id}-k`, {dir: -1, elev: 0.14, fore: 0.95, base: false});
  const tip = kettleTipPoint(-1, 0.95), rad = tilt * Math.PI / 180;
  const tipX = kx + ks * (tip.x * Math.cos(rad) - tip.y * Math.sin(rad)), tipY = ky + ks * (tip.x * Math.sin(rad) + tip.y * Math.cos(rad));
  const [bx, by] = pour.target, stream = `M${n(tipX)},${n(tipY + 3)} C${n(tipX - 16)},${n(tipY + 30)} ${n(bx + 8)},${n(by - 60)} ${n(bx + 6)},${n(by)}`;
  return room + equipCastShadow(`${id}-cs`, 300, floor, 90, 300) + softShadow(`${id}-ss`, 300, floor, 90, 12, 0.4) + pour.markup +
    `<path d="${stream}" fill="none" stroke="#fff" stroke-width="4.5" opacity="0.75" stroke-linecap="round"/>` +
    `<g transform="translate(${kx},${ky}) rotate(${tilt}) scale(${ks})">${kettle.markup}</g>` + equipSteam(`${id}-st`, bx, by - 20, 150) +
    softShadow(`${id}-cup`, 590, 760, 60, 10, 0.3) + equipCup(`${id}-cupg`, 590, 760, 0.9, "#d8ccb6") + equipBeans(rng, 120, 760, 80, 18, 10, 11);
}

/** Studio scale of the dripper alone, and on its glass server. */
const DRIPPER_SCALE = {alone: 1.55, onCarafe: 1.05};

const dripperKind = {
  label: "Pour-over dripper",
  defaults: {colour: "#ece4d6", ribs: 10, holes: 1, carafe: false},
  spec: {ribs: {min: 6, max: 16, step: 1}, holes: {min: 1, max: 3, step: 2}},
  draw(p, ctx) {
    if (ctx.view === 3) return dripperScene(p, ctx.uid, ctx.rng);
    if (ctx.view === 2) return dripperTopDown(p, ctx.uid);
    const angled = ctx.view === 1, e = angled ? 0.5 : 0.26;
    const fig = dripperFigure(p, `${ctx.uid}-d`, {e, filter: !angled});
    const x = 400 - (angled ? 0 : 20);
    if (!p.carafe) {
      const s = DRIPPER_SCALE.alone;
      return softShadow(ctx.uid, x + 10, EQUIP_FLOOR, DRIPPER.base * s * 1.15, 16 + e * 30, 0.38) + `<g transform="translate(${x},${n(EQUIP_FLOOR - fig.lift * s)}) scale(${s})">${fig.markup}</g>`;
    }
    const s = DRIPPER_SCALE.onCarafe, cs = 1.5, glassTop = EQUIP_FLOOR - 158 * cs;
    return softShadow(ctx.uid, x + 10, EQUIP_FLOOR, 80 * cs, 16, 0.38) + `<g transform="translate(${x},${EQUIP_FLOOR}) scale(${cs})">${carafeGlass(`${ctx.uid}-cg`)}</g>` +
      `<g transform="translate(${x},${n(glassTop + 6 - fig.lift * s)}) scale(${s})">${fig.markup}</g>`;
  },
};

/* ───────────────────────────── canister ───────────────────────────── */

/** Canister proportions in local units (origin = floor under its centre): radius, body height, lid height. */
const CANISTER = {R: 112, height: 300, lid: 46, lidOver: 3, valve: 18, dial: 36};
/** Lid materials: colour of each lid finish (or null = the body colour). */
const CANISTER_LIDS = {wood: "#7a5235", steel: "#c4c1bb", same: null};
/** Month initials around the date dial. */
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

/**
 * Near-pure function (advances rng). The lid's top face in its own flat units (u right, v towards the camera,
 * origin = lid centre): wood grain or brushing, the one-way valve and the month date dial. Squash with scale(1, e).
 *
 * Examples:
 *     canisterLidTop({colour: "#2a2826", lid: "wood", valve: true}, "p1", seeded(1))  // '<defs>…</defs><circle …/>…'
 */
function canisterLidTop(p, id, rng) {
  const C = CANISTER, R = C.R + C.lidOver, lc = CANISTER_LIDS[p.lid] ?? shade(p.colour, 0.06);
  const defs = `<defs>${radial(`${id}-lt`, [[0, shade(lc, 0.22)], [0.7, lc], [1, shade(lc, -0.2)]], 0.35, 0.3, 0.8)}<clipPath id="${id}-ltc"><circle r="${R}"/></clipPath></defs>`;
  const texture = p.lid === "wood" ? `<g clip-path="url(#${id}-ltc)">${woodGrainLines(rng, -R, -R, R * 2, R * 2, lc, 16, false)}</g>`
    : p.lid === "steel" ? `<g clip-path="url(#${id}-ltc)" stroke="#fff" opacity="0.25">${Array.from({length: 14}, (_, i) => `<circle r="${n(R * (i + 1) / 15)}" fill="none" stroke-width="${n(0.5 + rng())}"/>`).join("")}</g>` : "";
  const dx = -46, ink = inkOn(lc, "#2b1d16", "#f2e9da");
  const months = MONTHS.map((m, i) => {
    const a = -Math.PI / 2 + i * Math.PI * 2 / 12;
    return `<text x="${n(dx + Math.cos(a) * 27)}" y="${n(Math.sin(a) * 27 + 2.8)}" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="8" fill="${ink}" opacity="0.85">${m}</text>`;
  }).join("");
  const dial = `<circle cx="${dx}" cy="0" r="${C.dial}" fill="${shade(lc, -0.12)}"/><circle cx="${dx}" cy="0" r="${C.dial - 2}" fill="${shade(lc, 0.08)}"/>${months}` +
    `<circle cx="${dx}" cy="0" r="13" fill="#2b2623"/><path d="M${dx},-11 L${dx + 3.5},-3 L${dx - 3.5},-3 Z" fill="${EMBER.terracotta}"/><circle cx="${dx - 3}" cy="-3" r="5" fill="#fff" opacity="0.12"/>`;
  const vx = 50;
  const valve = p.valve ? `<circle cx="${vx}" cy="1.5" r="${C.valve}" fill="#000" opacity="0.25"/><circle cx="${vx}" cy="0" r="${C.valve}" fill="#3a3734"/><circle cx="${vx}" cy="0" r="${C.valve - 5}" fill="#252220"/>` +
    [0, 1, 2, 3, 4, 5].map(i => `<circle cx="${n(vx + Math.cos(i * 1.05) * 7)}" cy="${n(Math.sin(i * 1.05) * 7)}" r="1.4" fill="#000"/>`).join("") +
    `<path d="M${vx - 14},-6 A15,15 0 0 1 ${vx - 2},-15" fill="none" stroke="#fff" stroke-width="2" opacity="0.3"/>` : "";
  return defs + `<circle r="${R}" fill="url(#${id}-lt)"/>${texture}<circle r="${R - 4}" fill="none" stroke="#fff" stroke-width="1.5" opacity="0.2"/>${dial}${valve}`;
}

/**
 * Near-pure function (advances rng). The canister in local units (origin = floor under its centre). Closed, or open
 * with beans heaped inside (lid drawn separately by the caller).
 *
 * Args:
 *     p (Object): colour, lid ("wood" | "steel" | "same"), valve
 *     id (string): Unique id prefix
 *     rng (function): Seeded random
 *     opts.e (number): Ellipse ratio of the top
 *     opts.open (boolean): Lid off, beans showing
 *
 * Returns:
 *     {markup: string, lift: number}
 *
 * Examples:
 *     canisterFigure(kinds.canister.defaults, "p1", seeded(1), {e: 0.14, open: false}).lift  // 15.68
 */
function canisterFigure(p, id, rng, {e, open}) {
  const C = CANISTER, c = p.colour, R = C.R, H = C.height, lc = CANISTER_LIDS[p.lid] ?? shade(c, 0.06), Rl = R + C.lidOver, lidTop = -H - C.lid;
  const lidStops = p.lid === "wood" ? woodStops(lc) : metalStops(lc, p.lid === "steel" ? "brushed" : "matte");
  const defs = `<defs>${linear(`${id}-b`, metalStops(c, "matte"), 0, 0, 1, 0)}${linear(`${id}-l`, lidStops, 0, 0, 1, 0)}` +
    linear(`${id}-v`, [[0, "#fff", 0.12], [0.3, "#fff", 0], [1, "#000", 0.12]]) + `<clipPath id="${id}-lc"><path d="${equipCylinderSide(Rl, lidTop, -H + 2, e)}"/></clipPath></defs>`;
  const body = `<path d="${equipCylinderSide(R, -H, 0, e)}" fill="url(#${id}-b)"/><path d="${equipCylinderSide(R, -H, 0, e)}" fill="url(#${id}-v)"/>` +
    `<path d="M${-R},-12 A${R},${n(R * e)} 0 0 0 ${R},-12" fill="none" stroke="#000" stroke-width="1.5" opacity="0.18"/>`;
  const deboss = (dy, colour, opacity) => `<g transform="translate(0,${dy})" opacity="${opacity}">${emberMark(0, -H * 0.5, 24, null, "none", colour)}` +
    `<circle cx="0" cy="${-H * 0.5}" r="30" fill="none" stroke="${colour}" stroke-width="2"/>` +
    `<text x="0" y="${n(-H * 0.5 + 52)}" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="10" letter-spacing="4" fill="${colour}">EMBER HOLLOW</text></g>`;
  const mark = deboss(1.2, shade(c, 0.22), 0.5) + deboss(0, shade(c, -0.3), 0.55);
  if (open) {
    const ri = R - 5, beans = equipBeans(rng, 0, -H - 4, ri * 0.85, ri * e * 0.7, 26, 12) + equipBeans(rng, -6, -H - 12, ri * 0.55, ri * e * 0.4, 10, 12);
    const top = `<ellipse cy="${-H}" rx="${R}" ry="${n(R * e)}" fill="${shade(c, 0.15)}"/><ellipse cy="${-H}" rx="${ri}" ry="${n(ri * e)}" fill="#1f130c"/>` +
      `<defs><clipPath id="${id}-bc"><path d="M${-ri},${-H - 60} L${ri},${-H - 60} L${ri},${-H} A${ri},${n(ri * e)} 0 0 1 ${-ri},${-H} Z"/></clipPath></defs><g clip-path="url(#${id}-bc)">${beans}</g>`;
    return {markup: defs + body + mark + top, lift: n(R * e)};
  }
  const lid = `<path d="${equipCylinderSide(Rl, lidTop, -H + 2, e)}" fill="url(#${id}-l)"/>` +
    (p.lid === "wood" ? `<g clip-path="url(#${id}-lc)">${woodGrainLines(rng, -Rl, lidTop - 20, Rl * 2, C.lid + 40, lc, 12, true)}</g>` : "") +
    `<path d="M${-Rl},${-H + 2} A${Rl},${n(Rl * e)} 0 0 0 ${Rl},${-H + 2}" fill="none" stroke="#000" stroke-width="3" opacity="0.35"/>`;
  const top = `<g transform="translate(0,${lidTop}) scale(1,${e})">${canisterLidTop(p, `${id}-t`, rng)}</g>`;
  return {markup: defs + body + mark + lid + top, lift: n(R * e)};
}

/** Studio scale of the canister. */
const CANISTER_SCALE = 1.58;

/**
 * Near-pure function (advances rng). The canister on the kitchen counter beside a coffee bag and a scoop of beans
 * (view 3).
 *
 * Examples:
 *     canisterScene(kinds.canister.defaults, "p1", seeded(1))  // '<defs>…</defs>…'
 */
function canisterScene(p, id, rng) {
  const floor = 720, s = 1.2, x = 470;
  const fig = canisterFigure(p, `${id}-c`, rng, {e: 0.22, open: false});
  const bagParams = {colour: "#b48e62", label: "#3f5a4a", accent: "#e6c88f", pattern: "waves", tie: false};
  return equipRoom(`${id}-room`, rng, {wall: "#e6d3b6", wood: "#8a5a3a", counterY: 480}) +
    equipCastShadow(`${id}-bcs`, 215, floor - 30, 120, 330, 0.16) + softShadow(`${id}-bss`, 215, floor - 30, 130, 12, 0.35) +
    `<g transform="translate(215,${floor - 30}) scale(0.82)">${bagFigure(bagParams, bagInfo(null), `${id}-bag`, rng, false)}</g>` +
    equipCastShadow(`${id}-cs`, x, floor, CANISTER.R * s, CANISTER.height * s, 0.2) + softShadow(`${id}-ss`, x, floor, CANISTER.R * s * 1.05, 16, 0.4) +
    `<g transform="translate(${x},${n(floor - fig.lift * s)}) scale(${s})">${fig.markup}</g>` +
    equipBowl(`${id}-bowl`, rng, 660, 750, 62, "#d8ccb6") + equipBeans(rng, 330, 765, 90, 14, 9, 11);
}

const canisterKind = {
  label: "Canister",
  defaults: {colour: "#2a2826", lid: "wood", valve: true},
  draw(p, ctx) {
    const s = CANISTER_SCALE;
    if (ctx.view === 3) return canisterScene(p, ctx.uid, ctx.rng);
    if (ctx.view === 2) {
      // close-up of the lid: valve and date dial
      const S = 2.7, e = 0.62, fig = canisterFigure(p, `${ctx.uid}-c`, ctx.rng, {e, open: false}), fy = -CANISTER.height - CANISTER.lid;
      return `<g transform="translate(400,${n(360 - fy * S)}) scale(${S})">${fig.markup}</g>`;
    }
    if (ctx.view === 0) {
      const fig = canisterFigure(p, `${ctx.uid}-c`, ctx.rng, {e: 0.16, open: false});
      return softShadow(ctx.uid, 408, EQUIP_FLOOR, CANISTER.R * s * 1.05, 18, 0.4) + `<g transform="translate(400,${n(EQUIP_FLOOR - fig.lift * s)}) scale(${s})">${fig.markup}</g>`;
    }
    // open: the lid set down in front-left, the canister behind it full of beans
    const e = 0.32, fig = canisterFigure(p, `${ctx.uid}-c`, ctx.rng, {e, open: true}), x = 455, ls = s * 0.92, lx = 230, ly = EQUIP_FLOOR + 10;
    const C = CANISTER, Rl = C.R + C.lidOver, lc = CANISTER_LIDS[p.lid] ?? shade(p.colour, 0.06), lidId = `${ctx.uid}-lid`;
    const lidStops = p.lid === "wood" ? woodStops(lc) : metalStops(lc, p.lid === "steel" ? "brushed" : "matte");
    const lid = `<defs>${linear(lidId, lidStops, 0, 0, 1, 0)}</defs><path d="${equipCylinderSide(Rl, -C.lid, 0, e)}" fill="url(#${lidId})"/>` +
      `<g transform="translate(0,${-C.lid}) scale(1,${e})">${canisterLidTop(p, `${lidId}-t`, ctx.rng)}</g>`;
    return softShadow(ctx.uid, x + 8, EQUIP_FLOOR - 20, C.R * s * 1.05, 24, 0.4) + `<g transform="translate(${x},${n(EQUIP_FLOOR - 20 - fig.lift * s)}) scale(${s})">${fig.markup}</g>` +
      softShadow(`${ctx.uid}-l`, lx + 6, ly, Rl * ls, 22, 0.4) + `<g transform="translate(${lx},${n(ly - Rl * e * ls)}) scale(${n(ls)})">${lid}</g>` +
      equipBeans(ctx.rng, 620, 700, 60, 12, 7, 11);
  },
};

/* ───────────────────────────── gift box ───────────────────────────── */

/**
 * Gift box proportions in local units (origin = floor under its centre): base half width/depth/height, lid overhang,
 * lid height, how far the lid comes down over the base, ribbon half width.
 */
const GIFT = {a: 165, b: 118, height: 150, over: 6, lid: 62, overlap: 46, ribbon: 17};
/** Label text on the two little coffee bags inside the opened box. */
const GIFT_BAGS = [
  [{colour: "#2b2623", label: "#c4572e", accent: "#2b2623", pattern: "sunburst", tie: false}, {name: "Night Shift", origin: "Multi-origin", process: "Natural", roast: "Dark", notes: "Molasses · Walnut"}],
  [{colour: "#b48e62", label: "#3f5a4a", accent: "#e6c88f", pattern: "waves", tie: false}, {name: "Hollow House", origin: "Multi-origin", process: "Washed", roast: "Medium", notes: "Hazelnut · Caramel"}],
];

/**
 * Pure function. Satin ribbon gradient stops (soft sheen across the band).
 *
 * Examples:
 *     ribbonStops("#b4532f").length  // 5
 */
function ribbonStops(c) {
  return [[0, shade(c, -0.25)], [0.3, shade(c, 0.18)], [0.5, shade(c, 0.32)], [0.7, c], [1, shade(c, -0.3)]];
}

/**
 * Pure function. One face-aligned box drawn from an equipPrism: silhouette in the side gradient, lit top, the
 * front-right vertical edge highlight.
 *
 * Examples:
 *     giftPrism("p1", equipPrism(10, 5, 1, 4, 0.4, 0.4), "#a98257")  // '<defs>…</defs><path …/>…'
 */
function giftPrism(id, prism, c) {
  return `<defs>${linear(`${id}-s`, equipPrismStops(c, prism.cornerFrac), 0, 0, 1, 0)}${radial(`${id}-t`, [[0, shade(c, 0.2)], [1, shade(c, 0.02)]], 0.3, 0.2, 0.9)}</defs>` +
    `<path d="${equipPoly(prism.hull)}" fill="url(#${id}-s)" filter="url(#${id.split("-").slice(0, -1).join("-")}-gr)"/><path d="${equipPoly(prism.top)}" fill="url(#${id}-t)"/>`;
}

/**
 * Pure function. The bow and its tails at the centre of the lid, upright (screen space, origin = knot).
 *
 * Examples:
 *     giftBow("p1", "#b4532f")  // '<defs>…</defs><path …/>…'
 */
function giftBow(id, c) {
  const loop = side => `<path d="M0,0 C${side * 34},-58 ${side * 112},-50 ${side * 100},-8 C${side * 90},22 ${side * 34},14 0,0 Z" fill="url(#${id}-r)"/>` +
    `<path d="M${side * 8},-4 C${side * 40},-36 ${side * 84},-34 ${side * 82},-10" fill="none" stroke="${shade(c, -0.35)}" stroke-width="4" opacity="0.5"/>`;
  const tail = side => `<path d="M0,4 C${side * 20},30 ${side * 36},52 ${side * 64},78 L${side * 54},92 L${side * 74},88 C${side * 50},56 ${side * 30},28 ${side * 10},2 Z" fill="${shade(c, -0.12)}"/>`;
  return `<defs>${linear(`${id}-r`, ribbonStops(c), 0, 0, 1, 1)}</defs>${tail(-1)}${tail(1)}${loop(-1)}${loop(1)}` +
    `<rect x="-15" y="-14" width="30" height="26" rx="9" fill="${shade(c, -0.05)}"/><rect x="-11" y="-11" width="10" height="18" rx="5" fill="#fff" opacity="0.2"/>`;
}

/**
 * Pure function. The paper gift tag hanging on its string from the knot to (x, y), with the Ember mark and "for you".
 *
 * Examples:
 *     giftTag(0, 0, 60, 80)  // '<path d="M0,0 …"/>…<text …>for you</text>…'
 */
function giftTag(kx, ky, x, y) {
  const paper = "#efe3cb";
  return `<path d="M${kx},${ky} C${n((kx + x) / 2 + 20)},${n(ky + 10)} ${n(x + 10)},${n(y - 30)} ${x},${y}" fill="none" stroke="#f3ead8" stroke-width="2"/>` +
    `<g transform="translate(${x},${y}) rotate(-12)"><path d="M-30,10 L-18,-2 L18,-2 L30,10 L30,96 L-30,96 Z" fill="#000" opacity="0.18" transform="translate(4,4)"/>` +
    `<path d="M-30,10 L-18,-2 L18,-2 L30,10 L30,96 L-30,96 Z" fill="${paper}"/><circle cy="10" r="5" fill="#fff" stroke="#c8b897" stroke-width="2"/>` +
    emberMark(0, 44, 15, null, EMBER.terracotta, paper) +
    `<text y="80" text-anchor="middle" font-family="serif" font-style="italic" font-size="14" fill="${EMBER.espresso}">for you</text></g>`;
}

/**
 * Near-pure function (advances rng). The gift box in local units (origin = floor under its centre). Closed with the
 * ribbon and bow, or open with tissue and two small coffee bags inside (its lid leant behind it).
 *
 * Args:
 *     p (Object): colour (box), ribbon, tag
 *     id (string): Unique id prefix
 *     rng (function): Seeded random
 *     opts.theta (number): Turn (radians)
 *     opts.k (number): Top squash (how far we look down)
 *     opts.open (boolean)
 *
 * Returns:
 *     {markup: string, lift: number, bow: [number, number], base: Object}: bow = knot position (local), base = the
 *     base's equipPrism (for footprint shadows)
 *
 * Examples:
 *     giftFigure(kinds["gift-box"].defaults, "p1", seeded(1), {theta: 0.42, k: 0.36, open: false}).bow  // [0, -208]
 */
function giftFigure(p, id, rng, {theta, k, open}) {
  const G = GIFT, c = p.colour, base = equipPrism(G.a, G.b, 3, G.height, theta, k);
  const lid = equipPrism(G.a + G.over, G.b + G.over, 3, G.lid, theta, k), lidY = -(G.height - G.overlap);
  const defs = `<defs>${grainFilter(`${id}-gr`, 0.9, 0.18, 9)}${linear(`${id}-rb`, ribbonStops(p.ribbon), 0, 0, 1, 0)}</defs>`;
  const band = (m, y0, y1) => `<rect x="${-G.ribbon}" y="${y0}" width="${G.ribbon * 2}" height="${y1 - y0}" fill="url(#${id}-rb)" transform="${m}"/>`;
  const stamp = (m, a) => `<g transform="${m}" opacity="0.7">${emberMark(-a + 46, -G.lid / 2, 14, null, "none", EMBER.espresso)}` +
    `<text x="${-a + 70}" y="${-G.lid / 2 + 5}" font-family="sans-serif" font-weight="bold" font-size="11" letter-spacing="3.5" fill="${EMBER.espresso}">EMBER HOLLOW</text></g>`;
  if (!open) {
    const lidMarkup = giftPrism(`${id}-l`, lid, c) + band(lid.mFront, -G.lid, 0) + band(lid.mSide, -G.lid, 0) + stamp(lid.mFront, G.a + G.over) +
      `<g transform="${lid.mTop}"><rect x="${-G.ribbon}" y="${-G.b - G.over}" width="${G.ribbon * 2}" height="${(G.b + G.over) * 2}" fill="url(#${id}-rb)"/>` +
      `<rect x="${-G.a - G.over}" y="${-G.ribbon}" width="${(G.a + G.over) * 2}" height="${G.ribbon * 2}" fill="url(#${id}-rb)"/></g>` +
      `<path d="${equipPoly(lid.hull)}" fill="none" stroke="#000" stroke-width="1" opacity="0.15"/>`;
    const knot = [0, lidY - G.lid];
    const markup = defs + giftPrism(`${id}-b`, base, c) + band(base.mFront, -G.height, 0) + band(base.mSide, -G.height, 0) +
      `<path d="${equipPoly(lid.hull.map(([x, y]) => [x, y + lidY + 6]))}" fill="#000" opacity="0.2"/>` +
      `<g transform="translate(0,${lidY})">${lidMarkup}</g>` + `<g transform="translate(${knot[0]},${knot[1]})">${giftBow(`${id}-bow`, p.ribbon)}</g>` +
      (p.tag ? giftTag(knot[0] + 6, knot[1] + 6, 92, lidY - 40) : "");
    return {markup, lift: base.bottom, bow: knot, base};
  }
  // open: lid leant against the back, tissue and two bags rising out of the base
  const lidBack = `<g transform="translate(-14,${-G.height - 150}) rotate(-5)"><rect x="${-G.a - 10}" y="-70" width="${(G.a + 10) * 2}" height="${(G.b + 10) * 2 + 20}" rx="4" fill="${shade(c, -0.25)}"/>` +
    `<rect x="${-G.a - 6}" y="-76" width="${(G.a + 6) * 2}" height="${(G.b + 6) * 2 + 20}" rx="4" fill="${shade(c, 0.08)}" filter="url(#${id}-gr)"/>` +
    emberMark(0, 40, 36, null, shade(c, -0.25), shade(c, 0.08)) + `</g>`;
  const tissue = (n0, y0, spread) => Array.from({length: n0}, (_, i) => {
    const x = -spread + spread * 2 * (i + 0.5) / n0 + (rng() - 0.5) * 20, h = 30 + rng() * 40, w = 50 + rng() * 40;
    return `<path d="M${n(x - w)},${y0} L${n(x - w * 0.4)},${n(y0 - h)} L${n(x)},${n(y0 - h * 0.6)} L${n(x + w * 0.5)},${n(y0 - h * 1.1)} L${n(x + w)},${y0} Z" fill="${mix("#fbf6ee", "#e8dcc8", rng())}" stroke="#d8ccb6" stroke-width="1"/>`;
  }).join("");
  const rimY = -G.height + base.top.reduce((m, [, y]) => Math.max(m, y), -Infinity) + G.height;
  const bags = GIFT_BAGS.map(([bp, info], i) => `<g transform="translate(${i ? 62 : -70},${-G.height + 10 + i * 8}) scale(0.44)">${bagFigure(bp, info, `${id}-bag${i}`, rng, false)}</g>`).join("");
  const faces = `<path d="${equipPoly(base.hull)} ${equipPoly(base.top)}" fill-rule="evenodd" fill="url(#${id}-b-s)" filter="url(#${id}-gr)"/>`;
  const markup = defs + lidBack + giftPrism(`${id}-b`, base, c) + `<path d="${equipPoly(base.top)}" fill="${shade(c, -0.45)}"/>` +
    tissue(5, -G.height - 4, G.a * 0.9) + bags + tissue(4, rimY - 8, G.a * 0.8) + faces +
    `<path d="${equipPoly(base.top)}" fill="none" stroke="${shade(c, 0.25)}" stroke-width="2"/>`;
  return {markup, lift: base.bottom, bow: [0, 0], base};
}

/**
 * Pure function. Soft shadow of the box's footprint, the figure placed at (x, y) with scale s.
 *
 * Examples:
 *     giftFootShadow("p1", giftFigure(kinds["gift-box"].defaults, "p1", seeded(1), {theta: 0.4, k: 0.36, open: false}), 400, 600, 1)
 *     // '<defs><filter id="p1-fs" …/></defs><path …/>'
 */
function giftFootShadow(id, fig, x, y, s) {
  return footShadow(id, equipPoly(fig.base.top.map(([px, py]) => [px + 8, py + GIFT.height + 8])), x, y, s, 0.45, 9);
}

/** Studio scale of the gift box. */
const GIFT_SCALE = 1.5;

/**
 * Near-pure function (advances rng). The wrapped box on a table by the window with a sprig of greenery, a mug and
 * scattered beans (view 3).
 *
 * Examples:
 *     giftScene(kinds["gift-box"].defaults, "p1", seeded(1))  // '<defs>…</defs>…'
 */
function giftScene(p, id, rng) {
  const floor = 720, s = 1.05, x = 380, fig = giftFigure(p, `${id}-g`, rng, {theta: 0.5, k: 0.4, open: false});
  const leaf = (lx, ly, a, len) => `<path d="M0,0 Q${n(len * 0.5)},${n(-len * 0.3)} ${len},0 Q${n(len * 0.5)},${n(len * 0.3)} 0,0 Z" transform="translate(${n(lx)},${n(ly)}) rotate(${n(a)})" fill="#6f8452"/>`;
  const sprig = `<path d="M560,760 Q640,730 760,700" fill="none" stroke="#5a4a32" stroke-width="3"/>` +
    Array.from({length: 9}, (_, i) => leaf(580 + i * 20, 752 - i * 6.5, i % 2 ? -60 : 30, 26 - i)).join("");
  return equipRoom(`${id}-room`, rng, {wall: "#e8d4b8", wood: "#7a4e30", counterY: 470}) +
    equipCastShadow(`${id}-cs`, x, floor - fig.lift * s * 0.5, 190, 260, 0.2) + giftFootShadow(`${id}-ss`, fig, x, floor - fig.lift * s, s) +
    `<g transform="translate(${x},${n(floor - fig.lift * s)}) scale(${s})">${fig.markup}</g>` +
    softShadow(`${id}-cup`, 680, 640, 50, 9, 0.3) + equipCup(`${id}-cupg`, 680, 640, 0.85, "#b4532f") + equipSteam(`${id}-st`, 680, 550, 110) +
    sprig + equipBeans(rng, 130, 765, 80, 16, 9, 11);
}

const giftKind = {
  label: "Gift box",
  defaults: {colour: "#a98257", ribbon: "#b4532f", tag: true},
  draw(p, ctx) {
    if (ctx.view === 3) return giftScene(p, ctx.uid, ctx.rng);
    const s = GIFT_SCALE;
    if (ctx.view === 2) {
      // the bow and tag up close
      const S = 2.6, fig = giftFigure(p, `${ctx.uid}-g`, ctx.rng, {theta: 0.42, k: 0.36, open: false});
      return `<g transform="translate(${n(400 - 40 * S)},${n(360 - fig.bow[1] * S)}) scale(${S})">${fig.markup}</g>`;
    }
    const open = ctx.view === 1, fig = giftFigure(p, `${ctx.uid}-g`, ctx.rng, {theta: open ? -0.3 : 0.42, k: 0.36, open});
    const y = EQUIP_FLOOR + 20 - fig.lift * s;
    return giftFootShadow(ctx.uid, fig, 400, y, s) + `<g transform="translate(400,${n(y)}) scale(${s})">${fig.markup}</g>`;
  },
};

/* ───────────────────────────── exports ───────────────────────────── */

export const kinds = {
  "coffee-bag": bagKind,
  mug: mugKind,
  dripper: dripperKind,
  canister: canisterKind,
  "gift-box": giftKind,
  ...EQUIP_KINDS,
};

/**
 * Pure function. The warm linen studio behind views 0–2: a plaster wall, window glow from the top-left, a soft floor.
 *
 * Examples:
 *     backdrop({uid: "p1"})  // '<defs>…</defs><rect width="800" height="800" …/>…'
 */
export function backdrop(ctx) {
  const id = ctx.uid;
  return studio(id, EMBER.linen) + `<defs>${radial(`${id}-win`, [[0, EMBER.light, 0.45], [1, EMBER.light, 0]], 0.2, 0.15, 0.7)}` +
    linear(`${id}-floor`, [[0, "#000", 0], [1, "#3a2a1c", 0.12]]) + `</defs>` +
    `<rect width="800" height="800" fill="url(#${id}-win)"/><rect y="560" width="800" height="240" fill="url(#${id}-floor)"/>`;
}

/** Hero layout (viewBox 1600 x 600): counter top line, counter front edge, and where the products stand. */
const HERO_LAYOUT = {counter: 400, edge: 548, floor: 500};

/**
 * Near-pure function (advances ctx.rng). The store banner: a morning counter in the roastery, calm plaster on the
 * left (the app sets the title there), and on the right two bags, a pour-over brewing and a steaming mug. No text.
 *
 * Examples:
 *     hero({uid: "hero-ember", rng: seeded(1)})  // '<defs>…</defs><rect width="1600" height="600" …/>…'
 */
export function hero(ctx) {
  const id = ctx.uid, rng = ctx.rng, L = HERO_LAYOUT, wood = "#8a5a3a";
  const defs = `<defs>${linear(`${id}-wall`, [[0, "#f1e4cf"], [0.7, "#e6d3b6"], [1, "#d9c3a3"]])}` +
    radial(`${id}-sun`, [[0, EMBER.light, 0.85], [0.6, EMBER.light, 0.3], [1, EMBER.light, 0]], 0.5, 0.5, 0.5) +
    linear(`${id}-top`, [[0, shade(wood, -0.3)], [0.3, shade(wood, -0.02)], [1, shade(wood, 0.1)]]) +
    linear(`${id}-front`, [[0, shade(wood, -0.35)], [1, shade(wood, -0.55)]]) +
    `<filter id="${id}-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter></defs>`;
  const pane = (x, y) => `<path d="M${x},${y} l170,30 l-26,150 l-170,-30 Z"/>`;
  const windowLight = `<g fill="url(#${id}-sun)" opacity="0.75" filter="url(#${id}-soft)">${pane(980, 20)}${pane(1170, 54)}${pane(955, 196)}${pane(1145, 230)}</g>`;
  const room = `<rect width="1600" height="${L.counter}" fill="url(#${id}-wall)"/>${windowLight}` +
    `<rect y="${L.counter}" width="1600" height="${L.edge - L.counter}" fill="url(#${id}-top)"/>` +
    Array.from({length: 12}, (_, i) => { const y = L.counter + (L.edge - L.counter) * ((i + rng() * 0.5) / 12) ** 1.4; return `<path d="M0,${n(y)} C500,${n(y + 4)} 1100,${n(y - 4)} 1600,${n(y + 2)}" fill="none" stroke="${shade(wood, -0.45)}" stroke-width="1.2" opacity="${n(0.15 + rng() * 0.2)}"/>`; }).join("") +
    `<rect y="${L.counter}" width="1600" height="10" fill="#000" opacity="0.18"/><rect y="${L.edge}" width="1600" height="${600 - L.edge}" fill="url(#${id}-front)"/>` +
    `<rect y="${L.edge}" width="1600" height="3" fill="#fff" opacity="0.15"/>`;
  const bag = (x, s, p, info, k) => equipCastShadow(`${id}-bcs${k}`, x, L.floor, BAG.half * s, BAG.height * s, 0.18) + softShadow(`${id}-bs${k}`, x, L.floor + 2, BAG.half * s * 1.1, 10, 0.4) +
    `<g transform="translate(${x},${L.floor}) scale(${s})">${bagFigure(p, info, `${id}-bag${k}`, rng, false)}</g>`;
  const bagA = bag(800, 0.7, {colour: "#efe9df", label: "#e9b44c", accent: "#6f8452", pattern: "botanical", tie: true}, {name: "Yirga Lantern", origin: "Ethiopia", process: "Washed", roast: "Light", notes: "Bergamot · Jasmine · Peach"}, 0);
  const bagB = bag(1395, 0.6, {colour: "#2b2623", label: "#c4572e", accent: "#2b2623", pattern: "sunburst", tie: false}, {name: "Night Shift Espresso", origin: "Multi-origin", process: "Natural", roast: "Dark", notes: "Molasses · Walnut"}, 1);
  const pour = equipPourOver(`${id}-po`, 1030, L.floor, 1.02, EMBER.terracotta);
  const mug = mugFigure({colour: "#d8ccb6", shape: "mug", clay: "#a2795a", speckle: 0.6, drip: 0.5}, `${id}-mug`, rng, {e: 0.3, coffee: true, turn: 0.8}), ms = 0.72;
  return defs + room + bagB + equipCastShadow(`${id}-pcs`, 1030, L.floor, 70, 270, 0.16) + pour.markup + equipSteam(`${id}-pst`, 1030, pour.target[1] - 10, 120) + bagA +
    softShadow(`${id}-ms`, 1215, L.floor + 34, STONEWARE.mug.R * ms, 10, 0.4) + `<g transform="translate(1215,${n(L.floor + 34 - mug.lift * ms)}) scale(${ms})">${mug.markup}</g>` +
    equipSteam(`${id}-mst`, 1215, L.floor + 34 - STONEWARE.mug.height * ms - 10, 130) +
    equipBeans(rng, 930, 545, 130, 14, 16, 10) + equipBeans(rng, 1310, 560, 70, 10, 7, 10);
}

/**
 * Pure function. The logo mark: the ember bean (a coffee bean whose crease is a flame) on an espresso disc.
 *
 * Examples:
 *     logo({uid: "logo-ember"})  // '<g transform="translate(60,60) scale(0.56)">…</g>'
 */
export function logo(ctx) {
  return emberMark(60, 60, 56, EMBER.espresso, EMBER.terracotta, EMBER.cream);
}
