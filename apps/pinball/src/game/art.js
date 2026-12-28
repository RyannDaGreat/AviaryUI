/*
  Painted playfield backgrounds, one per theme pattern. Each painter draws in table units onto a 2-D context that already has
  the scale applied. They only use the theme's colours, a seeded random generator and canvas calls, so a table always looks the same.
  theme: {pattern, bg: [top, bottom], accent, accent2, wall, dmd}
*/
import {mulberry32, TAU} from "./geom.js";

export const PATTERNS = ["plain", "space", "lighthouse", "deepsea", "carnival", "meadow", "neon", "ice"];

const NEBULA_ALPHA = 0.22;
const STAR_COUNT = 260;
const BUBBLE_COUNT = 70;

/**
 * Pure function. Mixes two #rrggbb colours.
 * @example mix("#000000", "#ffffff", 0.5) // "#808080"
 * @example mix("#ff0000", "#0000ff", 0.25) // "#bf0040"
 */
export function mix(a, b, t) {
  const pa = parseHex(a), pb = parseHex(b);
  return `#${pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Pure function. #rgb or #rrggbb to [r, g, b].
 * @example parseHex("#ff8000") // [255, 128, 0]
 * @example parseHex("#f80") // [255, 136, 0]
 */
export function parseHex(color) {
  const hex = color.replace("#", "");
  const full = hex.length === 3 ? [...hex].map(c => c + c).join("") : hex;
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
}

/**
 * Pure function. Colour with alpha, as an rgba() string.
 * @example rgba("#ff0000", 0.5) // "rgba(255,0,0,0.5)"
 */
export const rgba = (color, alpha) => `rgba(${parseHex(color).join(",")},${alpha})`;

/** Command. Paints the whole background of a table into ctx (table units). */
export function paintBackground(ctx, theme, w, h) {
  const rng = mulberry32(hash(theme.pattern + theme.bg.join()));
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, theme.bg[0]);
  gradient.addColorStop(1, theme.bg[1]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  (PAINTERS[theme.pattern] ?? PAINTERS.plain)(ctx, theme, w, h, rng);
}

/** Pure function. Small string hash for a seed. @example hash("a") === hash("a") // true */
function hash(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Command. A soft round glow. */
function glow(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

const PAINTERS = {
  plain(ctx, theme, w, h, rng) {
    for (let i = 0; i < 90; i++) { ctx.fillStyle = rgba(theme.accent, 0.05 + rng() * 0.05); ctx.fillRect(rng() * w, rng() * h, 2, 2); }
  },

  space(ctx, theme, w, h, rng) {
    ctx.globalCompositeOperation = "lighter";
    for (const [x, y, r, c] of [[0.2, 0.25, 260, theme.accent], [0.8, 0.45, 300, theme.accent2], [0.4, 0.8, 240, theme.accent]]) glow(ctx, x * w, y * h, r, c, NEBULA_ALPHA);
    ctx.globalCompositeOperation = "source-over";
    for (let i = 0; i < STAR_COUNT; i++) {
      const r = rng() < 0.08 ? 1.8 : rng() * 1.1 + 0.3;
      ctx.fillStyle = `rgba(255,255,255,${0.35 + rng() * 0.65})`;
      ctx.beginPath(); ctx.arc(rng() * w, rng() * h, r, 0, TAU); ctx.fill();
    }
    const [px, py, pr] = [120, 760, 120];
    const planet = ctx.createRadialGradient(px - 40, py - 40, 10, px, py, pr);
    planet.addColorStop(0, mix(theme.accent2, "#ffffff", 0.25)); planet.addColorStop(1, mix(theme.accent2, "#000000", 0.75));
    ctx.fillStyle = planet; ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba(theme.accent, 0.5); ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(px, py, pr * 1.7, pr * 0.34, -0.35, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba(theme.accent, 0.14); ctx.lineWidth = 1;
    for (let r = 160; r < 520; r += 70) { ctx.beginPath(); ctx.arc(w / 2, 330, r, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); }
    ctx.lineWidth = 9; ctx.strokeStyle = rgba(theme.accent, 0.12);
    ctx.beginPath(); ctx.arc(w / 2, 330, 150, 0, TAU); ctx.stroke();
  },

  lighthouse(ctx, theme, w, h, rng) {
    ctx.fillStyle = "#e9eefc"; ctx.beginPath(); ctx.arc(110, 130, 46, 0, TAU); ctx.fill();
    ctx.fillStyle = theme.bg[0]; ctx.beginPath(); ctx.arc(128, 120, 42, 0, TAU); ctx.fill();
    for (let i = 0; i < 80; i++) { ctx.fillStyle = `rgba(255,255,255,${0.2 + rng() * 0.6})`; ctx.fillRect(rng() * w, rng() * 380, 1.5, 1.5); }
    ctx.globalCompositeOperation = "lighter";
    const beam = ctx.createLinearGradient(400, 240, 0, 330);
    beam.addColorStop(0, rgba(theme.accent, 0.4)); beam.addColorStop(1, rgba(theme.accent, 0));
    ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(400, 236); ctx.lineTo(0, 130); ctx.lineTo(0, 400); ctx.fill();
    glow(ctx, 400, 236, 70, theme.accent, 0.6);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#101626"; ctx.beginPath(); ctx.moveTo(374, 560); ctx.lineTo(386, 260); ctx.lineTo(414, 260); ctx.lineTo(426, 560); ctx.fill();
    ctx.fillStyle = theme.accent2; for (let y = 300; y < 520; y += 70) ctx.fillRect(378 + (y - 300) * 0.04, y, 44 - (y - 300) * 0.08, 22);
    for (let band = 0; band < 7; band++) {
      const y0 = 560 + band * 70;
      ctx.fillStyle = rgba(mix(theme.bg[1], theme.accent, 0.1 + band * 0.04), 0.7);
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) ctx.lineTo(x, y0 + Math.sin(x * 0.035 + band * 1.7) * 10);
      ctx.lineTo(w, h); ctx.fill();
    }
    ctx.fillStyle = "rgba(210,225,255,0.07)"; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(rng() * w, 500 + rng() * 400, 160, 22, 0, 0, TAU); ctx.fill(); }
  },

  deepsea(ctx, theme, w, h, rng) {
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 6; i++) {
      const x = 40 + i * 90 + rng() * 40;
      const ray = ctx.createLinearGradient(x, 0, x + 80, h * 0.8);
      ray.addColorStop(0, rgba(theme.accent, 0.2)); ray.addColorStop(1, rgba(theme.accent, 0));
      ctx.fillStyle = ray; ctx.beginPath(); ctx.moveTo(x - 20, 0); ctx.lineTo(x + 30, 0); ctx.lineTo(x + 190, h * 0.8); ctx.lineTo(x + 40, h * 0.8); ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
    for (let i = 0; i < BUBBLE_COUNT; i++) {
      const r = 2 + rng() * rng() * 14;
      ctx.strokeStyle = rgba("#ffffff", 0.12 + rng() * 0.3); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(rng() * w, rng() * h, r, 0, TAU); ctx.stroke();
    }
    ctx.lineCap = "round";
    for (let i = 0; i < 9; i++) {
      const x = (i % 2 ? w - 40 - rng() * 40 : 20 + rng() * 40), base = h + 10, top = h - 180 - rng() * 220;
      ctx.strokeStyle = rgba(mix(theme.accent, "#0a5a3a", 0.6), 0.55); ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(x, base);
      for (let y = base; y > top; y -= 14) ctx.lineTo(x + Math.sin(y * 0.03 + i) * 14, y);
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const [x, y, s] = [rng() * w, 200 + rng() * 600, 0.6 + rng() * 0.8];
      ctx.fillStyle = rgba(theme.accent2, 0.3); ctx.beginPath(); ctx.ellipse(x, y, 22 * s, 9 * s, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 20 * s, y); ctx.lineTo(x - 34 * s, y - 9 * s); ctx.lineTo(x - 34 * s, y + 9 * s); ctx.fill();
    }
  },

  carnival(ctx, theme, w, h) {
    const wedges = 18, cx = w / 2, cy = -60;
    for (let i = 0; i < wedges; i++) {
      ctx.fillStyle = i % 2 ? rgba(theme.accent2, 0.5) : rgba("#fff3d6", 0.22);
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 1400, (i / wedges) * Math.PI, ((i + 1) / wedges) * Math.PI); ctx.fill();
    }
    ctx.fillStyle = rgba(theme.bg[1], 0.5); ctx.fillRect(0, h - 300, w, 300);
    const size = 36;
    for (let y = h - 300; y < h; y += size) for (let x = 0; x < w; x += size) if (((x + y) / size) % 2 === 0) { ctx.fillStyle = "rgba(255,255,255,0.06)"; ctx.fillRect(x, y, size, size); }
    for (let i = 0; i < 12; i++) {
      const x = 20 + i * 42;
      ctx.fillStyle = i % 2 ? theme.accent : theme.accent2;
      ctx.beginPath(); ctx.moveTo(x - 18, 60 + Math.sin(i) * 3); ctx.lineTo(x + 18, 60 + Math.sin(i) * 3); ctx.lineTo(x, 100); ctx.fill();
    }
  },

  meadow(ctx, theme, w, h, rng) {
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    for (const [x, y, s] of [[110, 120, 1], [380, 200, 1.3], [230, 330, 0.8]]) for (const [dx, dy, r] of [[0, 0, 28], [30, 8, 22], [-30, 10, 20], [10, -14, 22]]) { ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, r * s, 0, TAU); ctx.fill(); }
    ctx.fillStyle = "#ffe27a"; ctx.beginPath(); ctx.arc(420, 90, 44, 0, TAU); ctx.fill();
    glow(ctx, 420, 90, 140, "#ffe27a", 0.5);
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = mix(theme.bg[1], "#ffffff", 0.05 + layer * 0.1);
      ctx.globalAlpha = 0.65;
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 10) ctx.lineTo(x, 520 + layer * 140 + Math.sin(x * 0.012 + layer * 2) * 40);
      ctx.lineTo(w, h); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 70; i++) { ctx.fillStyle = [theme.accent, theme.accent2, "#fff"][i % 3]; ctx.beginPath(); ctx.arc(rng() * w, 560 + rng() * 480, 3 + rng() * 3, 0, TAU); ctx.fill(); }
  },

  neon(ctx, theme, w, h, rng) {
    ctx.strokeStyle = rgba(theme.accent, 0.3); ctx.lineWidth = 1.2;
    const horizon = 330;
    for (let i = -14; i <= 14; i++) { ctx.beginPath(); ctx.moveTo(w / 2 + i * 14, horizon); ctx.lineTo(w / 2 + i * 120, h); ctx.stroke(); }
    for (let i = 0; i < 22; i++) { const y = horizon + Math.pow(i / 21, 2.2) * (h - horizon); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = rgba(theme.accent2, 0.5); ctx.lineWidth = 2.5;
    for (let i = 0; i < 9; i++) {
      let x = rng() * w, y = rng() * 280;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) { if (rng() < 0.5) x += (rng() - 0.5) * 120; else y += 30 + rng() * 60; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.fillStyle = rgba(theme.accent2, 0.3); ctx.beginPath(); ctx.arc(w / 2, horizon, 120, Math.PI, 0); ctx.fill();
    ctx.fillStyle = theme.bg[0]; for (let i = 0; i < 6; i++) ctx.fillRect(w / 2 - 130, horizon - 90 + i * 14, 260, 3 + i);
  },

  ice(ctx, theme, w, h, rng) {
    for (let i = 0; i < 26; i++) {
      const [x, y] = [rng() * w, rng() * h], size = 30 + rng() * 120;
      ctx.fillStyle = rgba("#ffffff", 0.05 + rng() * 0.08);
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 1; k < 6; k++) ctx.lineTo(x + (rng() - 0.5) * size * 2, y + (rng() - 0.5) * size * 2);
      ctx.fill();
    }
    ctx.strokeStyle = rgba("#ffffff", 0.18); ctx.lineWidth = 1.4;
    for (let i = 0; i < 14; i++) { ctx.beginPath(); const x = rng() * w, y = rng() * h; ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 220, y + (rng() - 0.5) * 220); ctx.stroke(); }
    ctx.globalCompositeOperation = "lighter";
    glow(ctx, w / 2, 90, 320, theme.accent, 0.3);
    ctx.globalCompositeOperation = "source-over";
  },
};
