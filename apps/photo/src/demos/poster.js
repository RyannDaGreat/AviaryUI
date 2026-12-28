// Demo: "Night Market" — a layered poster. Procedural sky and hills, a moon, glowing lanterns, a masked fog layer, type
// on text layers, a colour grade (adjustment layer), a vignette (multiply) and film grain (overlay).
import {adjustNode, groupNode} from "../engine/doc.js";
import {ADJUSTMENTS} from "../engine/adjustments.js";
import {canvasSurface, layer, maskSurface, shaderSurface, smoothstep, textLayer} from "./art.js";

const W = 1280, H = 1760;
const MOON = {x: 880, y: 440, r: 140};
const GROUND_Y = 1330;
const LANTERN_ROW_Y = 1075;
const LANTERN_COLORS = ["#ff9a3c", "#ff5d73", "#ffd166", "#ff7a2f", "#f9c74f"];

const SKY = `
vec4 paint(vec2 p) {
  vec2 uv = p / uSize; float y = uv.y;
  vec3 c = mix(hexc(14, 10, 44), hexc(88, 36, 128), smoothstep(0.0, 0.35, y));
  c = mix(c, hexc(228, 84, 122), smoothstep(0.30, 0.58, y));
  c = mix(c, hexc(255, 176, 92), smoothstep(0.52, 0.70, y));
  float cl = smoothstep(0.52, 0.82, fbm(vec2(uv.x * 3.0, uv.y * 9.0) + vec2(0.0, 3.0))) * smoothstep(0.15, 0.5, y) * (1.0 - smoothstep(0.55, 0.72, y));
  c = mix(c, c * 1.35 + hexc(60, 10, 20), cl * 0.45);
  vec2 g = floor(p / 9.0), f = fract(p / 9.0) - 0.5;
  float star = step(0.985, hash21(g)) * smoothstep(0.3, 0.0, length(f)) * (1.0 - smoothstep(0.1, 0.45, y));
  c += vec3(1.0, 0.95, 0.85) * star * (0.5 + 0.5 * hash21(g + 7.0));
  return vec4(c, 1.0);
}`;

const HILLS = `
uniform vec3 uColor; uniform vec3 uHaze; uniform float uBase; uniform float uAmp; uniform float uFreq; uniform float uSeed; uniform float uHazeAmt;
vec4 paint(vec2 p) {
  vec2 uv = p / uSize;
  float ridge = uBase + (fbm(vec2(uv.x * uFreq + uSeed, uSeed)) - 0.5) * uAmp;
  float a = smoothstep(ridge, ridge + 0.0015, uv.y);
  float depth = clamp((uv.y - ridge) / 0.12, 0.0, 1.0);
  return vec4(mix(uColor, uHaze, uHazeAmt * (1.0 - depth)), a);
}`;

const GRAIN = `
vec4 paint(vec2 p) { float n = hash21(p) * 0.5 + hash21(p * 1.7 + 3.0) * 0.5; return vec4(vec3(n), 1.0); }`;

/** Pure function. x positions of the poles of the lantern strings and the sag of each string between them. */
function lanternPoles() {
  return Array.from({length: 6}, (_, i) => ({x: -40 + i * 270, y: LANTERN_ROW_Y - 90 + (i % 2) * 36, sag: 70 + (i % 3) * 18}));
}

/** Command. Lantern positions along the strings: [{x, y, r, color}]. */
function lanterns() {
  const poles = lanternPoles(), out = [];
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i], b = poles[i + 1];
    for (let k = 1; k < 4; k++) {
      const t = k / 4, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t + Math.sin(t * Math.PI) * a.sag;
      out.push({x, y: y + 24, r: 17 + ((i * 3 + k) % 3) * 4, color: LANTERN_COLORS[(i * 3 + k) % LANTERN_COLORS.length]});
    }
  }
  return out;
}

/** Query (paints new surfaces). The moon as two layers, glow (screen blend) and disc: () -> [glowLayer, discLayer]. */
function moonLayers() {
  const glow = canvasSurface(W, H, ctx => {
    const g = ctx.createRadialGradient(MOON.x, MOON.y, MOON.r * 0.6, MOON.x, MOON.y, MOON.r * 3.4);
    g.addColorStop(0, "rgba(255,226,180,0.7)"); g.addColorStop(0.35, "rgba(255,170,130,0.28)"); g.addColorStop(1, "rgba(255,150,120,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  });
  const disc = canvasSurface(W, H, ctx => {
    const g = ctx.createRadialGradient(MOON.x - 40, MOON.y - 40, 10, MOON.x, MOON.y, MOON.r);
    g.addColorStop(0, "#fff8e6"); g.addColorStop(1, "#f2cf98");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(MOON.x, MOON.y, MOON.r, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = "source-atop";
    for (const [dx, dy, r, a] of [[-50, -30, 34, 0.16], [40, 20, 46, 0.12], [-10, 62, 24, 0.14], [58, -52, 18, 0.12], [-66, 40, 16, 0.1]]) {
      ctx.fillStyle = `rgba(170,110,60,${a})`; ctx.beginPath(); ctx.arc(MOON.x + dx, MOON.y + dy, r, 0, Math.PI * 2); ctx.fill();
    }
  });
  return [layer("Moon glow", glow, {blend: "screen"}), layer("Moon", disc)];
}

/** Query (paints a new surface). The row of market stalls as one W x H layer surface. */
function stallsSurface() {
  return canvasSurface(W, H, ctx => {
    const stalls = 7, width = W / stalls;
    for (let i = 0; i < stalls; i++) {
      const x = i * width, top = GROUND_Y - 150 - ((i * 37) % 60), base = GROUND_Y + 10;
      ctx.fillStyle = i % 2 ? "#2d1440" : "#3b1c52";
      ctx.beginPath(); ctx.moveTo(x - 8, top + 46); ctx.lineTo(x + width / 2, top); ctx.lineTo(x + width + 8, top + 46); ctx.closePath(); ctx.fill();  // awning
      ctx.fillStyle = "#1a0b29"; ctx.fillRect(x + 12, top + 46, width - 24, base - top - 46);  // booth
      const lit = ctx.createLinearGradient(0, top + 60, 0, top + 120);
      lit.addColorStop(0, "#ffcf7a"); lit.addColorStop(1, "#ff8a3c");
      ctx.fillStyle = lit; ctx.fillRect(x + 30, top + 62, width - 60, 52);  // lit counter
      ctx.fillStyle = "#1a0b29";
      for (let k = 1; k < 4; k++) ctx.fillRect(x + 30 + k * (width - 60) / 4 - 2, top + 62, 4, 52);  // shelf posts
    }
  });
}

/** Query (paints new surfaces). The lantern strings and the glow of each lantern: () -> {strings, glow} (W x H each). */
function lanternSurfaces() {
  const items = lanterns(), poles = lanternPoles();
  const strings = canvasSurface(W, H, ctx => {
    ctx.strokeStyle = "#140a22"; ctx.lineWidth = 3; ctx.lineCap = "round";
    for (let i = 0; i < poles.length - 1; i++) {
      const a = poles[i], b = poles[i + 1];
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + a.sag * 2, b.x, b.y); ctx.stroke();
    }
    for (const pole of poles) { ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(pole.x, pole.y); ctx.lineTo(pole.x, GROUND_Y); ctx.stroke(); }
    for (const l of items) {
      const g = ctx.createRadialGradient(l.x, l.y - l.r * 0.3, l.r * 0.1, l.x, l.y, l.r);
      g.addColorStop(0, "#fff4cf"); g.addColorStop(0.4, l.color); g.addColorStop(1, "#7a2a22");
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(l.x, l.y, l.r * 0.85, l.r, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#140a22"; ctx.fillRect(l.x - 5, l.y - l.r - 4, 10, 5);
    }
  });
  const glow = canvasSurface(W, H, ctx => {
    for (const l of items) {
      const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r * 4.5);
      g.addColorStop(0, l.color + "aa"); g.addColorStop(1, l.color + "00");
      ctx.fillStyle = g; ctx.fillRect(l.x - l.r * 5, l.y - l.r * 5, l.r * 10, l.r * 10);
    }
  });
  return {strings, glow};
}

/** Command (async: loads fonts). Build the poster document. */
export async function buildPoster() {
  const hills = (name, uniforms) => layer(name, shaderSurface(W, H, HILLS, uniforms));
  const {strings, glow} = lanternSurfaces();
  const fog = canvasSurface(W, H, ctx => { ctx.fillStyle = "#c9b3ff"; ctx.fillRect(0, 0, W, H); });
  const fogMask = maskSurface(W, H, (x, y) => smoothstep(1180, 1340, y) * (1 - smoothstep(1340, 1560, y)) * (0.75 + 0.25 * Math.sin(x / 90)));
  const vignette = canvasSurface(W, H, ctx => {
    const g = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.3, W / 2, H * 0.48, H * 0.78);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(8,0,20,0.85)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  });
  const ground = canvasSurface(W, H, ctx => {
    const g = ctx.createLinearGradient(0, GROUND_Y, 0, H);
    g.addColorStop(0, "#1d0e2e"); g.addColorStop(1, "#0c0518");
    ctx.fillStyle = g; ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  });
  const title = await textLayer("Title", {content: "NIGHT\nMARKET", font: "Bebas Neue", size: 320, color: "#ffe9c4", align: "center", lineHeight: 0.92, tracking: 20, x: 0, y: 250, width: W});
  const subtitle = await textLayer("Subtitle", {content: "LANTERN ROW  ·  EVERY EVENING", font: "Space Grotesk", weight: 700, size: 44, color: "#ffb35c", align: "center", tracking: 280, x: 0, y: 1500, width: W});
  const detail = await textLayer("Details", {content: "Food  ·  Music  ·  Paper kites  ·  Hot tea", font: "Inter", size: 34, color: "#e9d9ff", align: "center", tracking: 60, x: 0, y: 1590, width: W});
  const hand = await textLayer("Doors", {content: "doors open at seven", font: "Caveat", weight: 700, size: 84, color: "#ff8fb0", align: "center", x: 0, y: 1380, width: W}, {opacity: 0.95});
  const rule = canvasSurface(W, H, ctx => { ctx.fillStyle = "#ffb35c"; ctx.fillRect(W / 2 - 90, 1568, 180, 4); });
  const grade = adjustNode("Warm grade", "colorBalance", {...ADJUSTMENTS.colorBalance.defaults(), shCR: -12, shYB: 14, miCR: 6, hiCR: 16, hiYB: -14});
  const layers = [
    layer("Sky", shaderSurface(W, H, SKY)),
    ...moonLayers(),
    hills("Far hills", {uColor: [0.23, 0.13, 0.34], uHaze: [0.85, 0.42, 0.55], uBase: 0.66, uAmp: 0.16, uFreq: 2.2, uSeed: 4, uHazeAmt: 0.6}),
    hills("Mid hills", {uColor: [0.16, 0.09, 0.27], uHaze: [0.55, 0.25, 0.5], uBase: 0.71, uAmp: 0.12, uFreq: 3.0, uSeed: 11, uHazeAmt: 0.45}),
    hills("Near hills", {uColor: [0.1, 0.05, 0.19], uHaze: [0.3, 0.14, 0.4], uBase: 0.755, uAmp: 0.08, uFreq: 4.2, uSeed: 23, uHazeAmt: 0.3}),
    groupNode("Market", [layer("Ground", ground), layer("Stalls", stallsSurface()), layer("Strings and lanterns", strings), layer("Lantern glow", glow, {blend: "screen"})]),
    layer("Fog", fog, {opacity: 0.6, mask: fogMask, maskOutside: 0}),
    groupNode("Type", [layer("Rule", rule), hand, detail, subtitle, title]),
    grade,
    layer("Vignette", vignette, {blend: "multiply"}),
    layer("Film grain", shaderSurface(W, H, GRAIN), {blend: "overlay", opacity: 0.22}),
  ];
  return {name: "Night Market", width: W, height: H, layers, activeId: title.id, selection: null, channels: []};
}
