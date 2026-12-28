// Demo: "Lake at Dusk" — a photo-style lake scene painted by a shader (sky, three mountain ridges, pines, a mirror-like lake)
// with deliberate flaws baked into the photo layer: dust spots, a hair, a scratch and a stray boat. Heal, clone and the patch
// of the Retouch layer are meant for them. A hidden copy keeps the clean version for comparing.
import {adjustNode} from "../engine/doc.js";
import {ADJUSTMENTS} from "../engine/adjustments.js";
import {canvasSurface, layer, shaderSurface} from "./art.js";

const W = 1600, H = 1067;
const WATERLINE = 0.56;  // fraction of the height where the lake begins

const LAKE = `
float ridge(float x, float base, float amp, float freq, float seed) { return base - amp * pow(fbm(vec2(x * freq + seed, seed)), 1.4) * 2.0; }
vec3 mountain(vec3 under, vec2 uv, float base, float amp, float freq, float seed, vec3 lit, vec3 shade, float haze) {
  float h = ridge(uv.x, base, amp, freq, seed);
  float below = smoothstep(h, h + 0.0015, uv.y);
  float e = 0.004, slope = (ridge(uv.x + e, base, amp, freq, seed) - h) / e;
  vec3 rock = mix(shade, lit, clamp(0.55 - slope * 0.09, 0.0, 1.0));
  rock += vec3(0.55, 0.5, 0.55) * smoothstep(0.03, 0.0, uv.y - h) * smoothstep(0.1, 0.0, h - 0.34 + 0.2 * (1.0 - fbm(uv * 30.0))) ;
  rock = mix(rock, hexc(236, 206, 190), haze);
  return mix(under, rock, below);
}
vec3 sky(vec2 uv) {
  float y = uv.y / ${WATERLINE.toFixed(2)};
  vec3 c = mix(hexc(84, 128, 188), hexc(168, 196, 224), smoothstep(0.0, 0.7, y));
  c = mix(c, hexc(250, 208, 170), smoothstep(0.55, 1.05, y));
  float d = length((uv - vec2(0.72, 0.5)) * vec2(1.6, 1.0));
  c += hexc(255, 186, 110) * (0.5 * exp(-d * 5.0) + 0.85 * exp(-d * 24.0));
  float cl = smoothstep(0.5, 0.86, fbm(vec2(uv.x * 4.0, uv.y * 15.0) + 3.0)) * (1.0 - smoothstep(0.2, 0.55, uv.y));
  c = mix(c, mix(hexc(255, 228, 210), hexc(206, 196, 226), uv.y * 1.6), cl * 0.75);
  return c;
}
float pines(vec2 uv) {
  vec2 q = vec2(uv.x * 1.5, uv.y);
  float cover = 0.0;
  for (int i = 0; i < 9; i++) {
    float fi = float(i), cx = 1.14 + fi * 0.026 + (hash21(vec2(fi, 1.0)) - 0.5) * 0.02;
    float h = 0.12 + hash21(vec2(fi, 2.0)) * 0.15, t = (${WATERLINE.toFixed(2)} - q.y) / h;
    if (t < 0.0 || t > 1.0) continue;
    float tiers = 7.0, w = 0.036 * (1.0 - t) * (0.6 + 0.4 * fract(t * tiers));
    cover = max(cover, step(abs(q.x - cx), w));
  }
  return cover;
}
vec3 scene(vec2 uv) {
  vec3 c = sky(uv);
  c = mountain(c, uv, 0.50, 0.15, 2.0, 3.0, hexc(170, 170, 206), hexc(116, 118, 168), 0.62);
  c = mountain(c, uv, 0.545, 0.10, 3.2, 9.0, hexc(110, 112, 150), hexc(66, 72, 112), 0.38);
  c = mountain(c, uv, 0.56, 0.06, 5.0, 17.0, hexc(52, 68, 84), hexc(24, 36, 50), 0.12);
  float p = pines(uv);
  c = mix(c, mix(hexc(10, 22, 22), hexc(44, 52, 42), hash21(floor(uv * 400.0)) * 0.5), p);
  return c;
}
vec4 paint(vec2 p) {
  vec2 uv = p / uSize;
  vec3 c;
  if (uv.y < ${WATERLINE.toFixed(2)}) c = scene(uv);
  else {
    float depth = uv.y - ${WATERLINE.toFixed(2)};
    vec2 m = vec2(uv.x + (fbm(vec2(uv.x * 30.0, uv.y * 260.0)) - 0.5) * 0.012 * (0.3 + depth * 4.0), 2.0 * ${WATERLINE.toFixed(2)} - uv.y);
    c = scene(m) * vec3(0.74, 0.82, 0.9);
    c = mix(c, hexc(20, 40, 66), smoothstep(0.0, 0.42, depth) * 0.6);
    float glint = exp(-pow((uv.x - 0.72) * 5.0, 2.0)) * smoothstep(0.3, 0.8, fbm(vec2(uv.x * 80.0, uv.y * 500.0)));
    c += hexc(255, 200, 140) * glint * 0.7 * (1.0 - depth * 1.6);
  }
  float bank = 0.93 + 0.035 * fbm(vec2(uv.x * 9.0, 2.0)) - 0.02 * smoothstep(0.55, 1.0, uv.x);
  if (uv.y > bank) c = mix(hexc(18, 30, 24), hexc(60, 74, 48), fbm(vec2(uv.x * 180.0, uv.y * 40.0))) * 0.8;
  c = (c - 0.5) * 1.06 + 0.5;
  c *= 1.0 - 0.38 * pow(length((uv - 0.5) * vec2(1.0, 1.1)), 2.4);
  c += (hash21(p) - 0.5) * 0.035;
  return vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

/** Query. The flaws: dust spots {x, y, r} (fractions of the width, height; r in pixels), where the boat and the hair sit. */
const DUST = [[0.18, 0.12, 14], [0.33, 0.07, 22], [0.47, 0.19, 10], [0.61, 0.1, 17], [0.84, 0.15, 12], [0.09, 0.31, 9], [0.52, 0.33, 19], [0.75, 0.27, 13], [0.28, 0.72, 15], [0.66, 0.8, 11], [0.9, 0.74, 18], [0.42, 0.86, 9]];
const BOAT = {x: 0.36, y: 0.68, length: 90};

/** Command. Draw the flaws onto the photo. */
function drawFlaws(ctx) {
  for (const [fx, fy, r] of DUST) {
    const x = fx * W, y = fy * H;
    const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
    g.addColorStop(0, "rgba(28,28,34,0.10)"); g.addColorStop(0.8, "rgba(28,28,34,0.30)"); g.addColorStop(1, "rgba(28,28,34,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = "rgba(24,22,26,0.55)"; ctx.lineWidth = 2.2; ctx.lineCap = "round";  // a hair
  ctx.beginPath(); ctx.moveTo(0.14 * W, 0.04 * H); ctx.bezierCurveTo(0.2 * W, 0.2 * H, 0.1 * W, 0.26 * H, 0.17 * W, 0.4 * H); ctx.stroke();
  ctx.strokeStyle = "rgba(255,250,240,0.6)"; ctx.lineWidth = 1.4;  // a film scratch
  ctx.beginPath(); ctx.moveTo(0.78 * W, 0); ctx.lineTo(0.8 * W, 0.34 * H); ctx.stroke();
  const bx = BOAT.x * W, by = BOAT.y * H;  // a stray boat on the water
  ctx.fillStyle = "#1b1d24"; ctx.beginPath(); ctx.ellipse(bx, by, BOAT.length / 2, 8, 0, 0, Math.PI); ctx.fill();
  ctx.fillRect(bx - 1.5, by - 34, 3, 34); ctx.fillStyle = "#e9dfd0"; ctx.beginPath(); ctx.moveTo(bx + 3, by - 32); ctx.lineTo(bx + 30, by - 6); ctx.lineTo(bx + 3, by - 6); ctx.fill();
  ctx.fillStyle = "rgba(27,29,36,0.35)"; ctx.beginPath(); ctx.ellipse(bx, by + 14, BOAT.length / 2.2, 5, 0, 0, Math.PI * 2); ctx.fill();
}

/** Pure function. A Curves adjustment's parameters for a gentle S curve. */
function sCurve() {
  const params = ADJUSTMENTS.curves.defaults();
  params.rgb = [[0, 0], [64, 54], [192, 204], [255, 255]];
  return params;
}

/** Command. Build the lake document. */
export async function buildLake() {
  const clean = shaderSurface(W, H, LAKE);
  const photo = clean.clone();
  const flawed = canvasSurface(W, H, drawFlaws);
  photo.ctx.drawImage(flawed.canvas, 0, 0);
  photo.touch();
  const layers = [
    layer("Clean copy (hidden)", clean, {visible: false, locked: true}),
    layer("Photo (dust, hair, scratch, boat)", photo),
    layer("Retouch", canvasSurface(W, H, () => {})),
    adjustNode("S curve", "curves", sCurve()),
    adjustNode("Slight colour", "hueSaturation", {hue: 0, saturation: 10, lightness: 0}),
  ];
  return {name: "Lake at Dusk", width: W, height: H, layers, activeId: layers[2].id, selection: null, channels: []};
}
