// Demo: "Glass Orb Studio" — a composite built from separate parts: a bokeh backdrop, a shader-lit orb, its reflection on a
// floor (layer mask fades it), two orbit rings that pass behind and in front of the orb, a light leak, a hue shift clipped to
// the orb only, a global curve, type, and a saved selection of the orb.
import {adjustNode, groupNode, newId} from "../engine/doc.js";
import {ADJUSTMENTS} from "../engine/adjustments.js";
import {surfaceAlphaMask} from "../engine/selection.js";
import {canvasSurface, layer, maskSurface, shaderSurface, smoothstep, textLayer} from "./art.js";

const W = 1600, H = 1000;
const ORB = {x: 800, y: 440, r: 270};
const FLOOR_Y = 720;
const RING = {rx: 440, ry: 96, tilt: -0.17, width: 6};

const BACKDROP = `
vec4 paint(vec2 p) {
  vec2 uv = p / uSize;
  vec3 c = mix(hexc(8, 38, 54), hexc(46, 20, 84), clamp(uv.x * 0.6 + uv.y * 0.6, 0.0, 1.0));
  float floorMask = smoothstep(0.70, 0.74, uv.y);
  c = mix(c, hexc(18, 16, 34) + hexc(34, 22, 56) * (1.0 - uv.y), floorMask * 0.9);
  for (int i = 0; i < 26; i++) {
    float fi = float(i);
    vec2 h = hash22(vec2(fi, 3.1)), pos = vec2(h.x * 1.1 - 0.05, h.y * 0.7);
    float r = 0.018 + 0.05 * hash21(vec2(fi, 9.0));
    float d = length((uv - pos) * vec2(uSize.x / uSize.y, 1.0));
    float a = smoothstep(r, r * 0.85, d) * (0.25 + 0.35 * hash21(vec2(fi, 5.0)));
    c += mix(hexc(80, 220, 220), hexc(255, 120, 190), hash21(vec2(fi, 7.0))) * a * 0.35 * (1.0 - floorMask);
  }
  return vec4(c, 1.0);
}`;

const ORB_SHADER = `
uniform vec2 uCenter; uniform float uR;
vec4 paint(vec2 p) {
  vec2 q = (p - uCenter) / uR;
  float r2 = dot(q, q);
  if (r2 > 1.05) return vec4(0.0);
  float z = sqrt(max(0.0, 1.0 - r2));
  vec3 n = vec3(q.x, q.y, z), l = normalize(vec3(-0.5, -0.6, 0.65));
  float diff = max(dot(n, l), 0.0);
  vec3 pp = n * 2.2;
  float w = fbm(pp.xy * 1.5 + fbm(pp.yz * 2.0 + 3.0) * 2.0);
  vec3 base = mix(hexc(24, 166, 190), hexc(255, 120, 150), smoothstep(0.35, 0.75, w));
  base = mix(base, hexc(255, 225, 160), smoothstep(0.7, 0.95, w) * 0.8);
  vec3 col = base * (0.25 + 0.9 * diff) + vec3(0.6, 0.8, 1.0) * pow(1.0 - z, 3.0) * 0.7;
  vec3 h = normalize(l + vec3(0.0, 0.0, 1.0));
  col += vec3(1.0) * pow(max(dot(n, h), 0.0), 90.0) * 0.9;
  col += hexc(255, 140, 90) * pow(max(dot(n, normalize(vec3(0.7, 0.6, 0.1))), 0.0), 6.0) * 0.35;
  return vec4(col, smoothstep(1.0, 0.992, sqrt(r2)));
}`;

/** Command. An orbit ring's half: the back (above the orb's centre line) or the front, glowing. */
function ringSurface(front) {
  return canvasSurface(W, H, ctx => {
    ctx.translate(ORB.x, ORB.y + 10); ctx.rotate(RING.tilt);
    const g = ctx.createLinearGradient(-RING.rx, 0, RING.rx, 0);
    g.addColorStop(0, "#52f0ff"); g.addColorStop(0.5, "#ffffff"); g.addColorStop(1, "#ff6fb5");
    ctx.strokeStyle = g; ctx.lineWidth = RING.width; ctx.shadowColor = "#7fe9ff"; ctx.shadowBlur = 26;
    ctx.beginPath(); ctx.ellipse(0, 0, RING.rx, RING.ry, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); ctx.stroke();
  });
}

/** Command (async: loads fonts). Build the glass orb document. */
export async function buildGlass() {
  const orb = shaderSurface(W, H, ORB_SHADER, {uCenter: [ORB.x, ORB.y], uR: ORB.r});
  const reflection = canvasSurface(W, H, ctx => { ctx.translate(0, 2 * FLOOR_Y); ctx.scale(1, -1); ctx.drawImage(orb.canvas, 0, 0); });
  const reflectionMask = maskSurface(W, H, (x, y) => 1 - smoothstep(FLOOR_Y, FLOOR_Y + 250, y));
  const leak = canvasSurface(W, H, ctx => {
    const g = ctx.createRadialGradient(0, 300, 0, 0, 300, 700);
    g.addColorStop(0, "rgba(255,150,70,0.9)"); g.addColorStop(0.5, "rgba(255,90,120,0.35)"); g.addColorStop(1, "rgba(255,90,120,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  });
  const vignette = canvasSurface(W, H, ctx => {
    const g = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.35, W / 2, H * 0.45, H * 0.95);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,12,0.75)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  });
  const title = await textLayer("Title", {content: "Glass Orb\nStudio", font: "Playfair Display", weight: 700, italic: true, size: 128, color: "#ffffff", lineHeight: 1.02, x: 96, y: 700}, {opacity: 0.92});
  const caption = await textLayer("Caption", {content: "ONE ORB · TWO RINGS · MASKS AND CLIPPING", font: "Space Grotesk", weight: 700, size: 26, color: "#9ff3ff", tracking: 260, x: 100, y: 660});
  const orbNode = layer("Orb", orb);
  const hueShift = adjustNode("Hue shift (orb only)", "hueSaturation", {hue: 38, saturation: 8, lightness: 0}, {clip: true});
  const curve = ADJUSTMENTS.curves.defaults();
  curve.rgb = [[0, 6], [70, 56], [190, 206], [255, 250]];
  const layers = [
    layer("Backdrop", shaderSurface(W, H, BACKDROP)),
    layer("Reflection", reflection, {opacity: 0.42, mask: reflectionMask, maskOutside: 0}),
    layer("Ring (behind)", ringSurface(false), {blend: "screen"}),
    orbNode,
    hueShift,
    layer("Ring (front)", ringSurface(true), {blend: "screen"}),
    layer("Light leak", leak, {blend: "screen", opacity: 0.55}),
    adjustNode("Contrast curve", "curves", {...ADJUSTMENTS.curves.defaults(), rgb: curve.rgb}),
    groupNode("Type", [caption, title]),
    layer("Vignette", vignette, {blend: "multiply"}),
  ];
  const channels = [{id: newId(), name: "Orb", mask: surfaceAlphaMask(orb, W, H)}];
  return {name: "Glass Orb Studio", width: W, height: H, layers, activeId: orbNode.id, selection: null, channels};
}
