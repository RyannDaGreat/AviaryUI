/*
  The procedural wallpaper art (wallpapers.js lists and serves them). Three families:
    - Floe 95/98 tiles: small pixel maps drawn with the icon engine (icons/pixel.js), tiled at 1:1.
    - Floe 95/98 pictures: painted scenes reduced to a period palette with ordered dithering.
    - Floe XB landscapes: smooth painted scenes (gradients, soft curves, light grain), 2000s glossy-photo style.
  Every painter is a Command on a 2D canvas context of size w x h and draws relative to that size, so a picture is
  painted crisp at whatever resolution it shows. Randomness comes from a seeded generator: same picture every time.
*/
import {PixelGrid} from "./icons/pixel.js";
import {PENGUIN, crystal} from "./icons/parts.js";

const BAYER_4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

/**
 * Near-pure function (returns a stateful generator). A seeded random number generator (mulberry32) giving [0, 1).
 *
 * Examples:
 *   seeded(1)() === seeded(1)() // true
 */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Command. Reduces the canvas to `levels` values per channel with 4x4 ordered dithering: 6 levels is the 216-colour
 * cube of the 256-colour era, 3 levels the hard look of 16-colour pictures.
 */
export function dither(ctx, w, h, levels) {
  const image = ctx.getImageData(0, 0, w, h), data = image.data, step = 255 / (levels - 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const threshold = (BAYER_4[y % 4][x % 4] + 0.5) / 16, at = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) {
      const v = data[at + c] / step, base = Math.floor(v);
      data[at + c] = Math.min(255, Math.round((base + (v - base > threshold ? 1 : 0)) * step));
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** Command. Adds fine monochrome grain of strength `amount` (0-255), the photo feel of the XB pictures. */
export function grain(ctx, w, h, amount, seed = 7) {
  const image = ctx.getImageData(0, 0, w, h), data = image.data, random = seeded(seed);
  for (let i = 0; i < data.length; i += 4) {
    const n = (random() - 0.5) * amount;
    data[i] += n; data[i + 1] += n; data[i + 2] += n;
  }
  ctx.putImageData(image, 0, 0);
}

/** Pure function. A vertical canvas gradient from stops [[offset, colour]...]. */
function vertical(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  return g;
}

/** Command. A smooth closed hill outline: the curve through points (x, y) across the width, filled down to `bottom`. */
function hill(ctx, points, bottom, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], bottom);
  ctx.lineTo(...points[0]);
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i], mx = (x0 + x1) / 2;
    ctx.bezierCurveTo(mx, y0, mx, y1, x1, y1);
  }
  ctx.lineTo(points[points.length - 1][0], bottom);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/**
 * Command. Draws with `draw(layerCtx)` on a transparent layer of the same size, then composites it once through a
 * blur. Blurring per draw call is far too slow on software canvases (seconds per picture); one pass is cheap.
 */
function softLayer(ctx, w, h, blur, draw) {
  const layer = document.createElement("canvas");
  layer.width = w; layer.height = h;
  draw(layer.getContext("2d"));
  ctx.save();
  ctx.filter = `blur(${blur}px)`;
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}

/** Command. A scattering of stars in the top `part` of the picture. */
function stars(ctx, w, h, count, part, seed) {
  const random = seeded(seed);
  for (let i = 0; i < count; i++) {
    const x = random() * w, y = random() * h * part, r = random() < 0.08 ? 1.2 : 0.6;
    ctx.fillStyle = `rgba(255,255,255,${0.35 + random() * 0.65})`;
    ctx.fillRect(Math.round(x), Math.round(y), r > 1 ? 2 : 1, r > 1 ? 2 : 1);
  }
}

/**
 * Command. A soft cumulus cloud of `size` (its width) with its flat base at y: many puffs, bigger in the middle,
 * first a blue-grey shaded layer, then the sunlit white tops a little higher, softened by a light blur.
 */
function cloud(ctx, x, y, size, random) {
  const puffs = Array.from({length: 18}, () => {
    const t = random() * 2 - 1, r = size * (0.08 + 0.12 * (1 - t * t)) * (0.7 + random() * 0.6);
    return [x + t * size * 0.5, y - r * (0.3 + random() * 0.5), r];
  });
  ctx.save();
  for (const [layer, dy, color] of [[0, 0, "rgba(196,214,236,0.9)"], [1, -0.18, "rgba(255,255,255,0.95)"]]) {
    for (const [px, py, r] of puffs) {
      const cy = py + dy * r, g = ctx.createRadialGradient(px - r * 0.3, cy - r * 0.4, r * 0.1, px, cy, r);
      g.addColorStop(0, layer ? "#ffffff" : color); g.addColorStop(0.75, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, cy, r * (layer ? 0.88 : 1), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

/** Command. A soft blue shadow just above a hill's edge, so the hill in front stands out from the one behind. */
function hillShade(ctx, points, blur) {
  ctx.save();
  ctx.filter = `blur(${blur}px)`;
  ctx.strokeStyle = "rgba(120,155,200,0.45)"; ctx.lineWidth = blur * 1.6;
  ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1] - blur * 0.5);
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i], mx = (x0 + x1) / 2;
    ctx.bezierCurveTo(mx, y0 - blur * 0.5, mx, y1 - blur * 0.5, x1, y1 - blur * 0.5);
  }
  ctx.stroke();
  ctx.restore();
}

/** Command. An emperor penguin silhouette standing at (x, y) (feet), height s, facing left or right. */
function emperor(ctx, x, y, s, facing = 1, color = "#14101c") {
  ctx.save();
  ctx.translate(x, y); ctx.scale(facing * s / 100, s / 100);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.bezierCurveTo(-24, -20, -22, -55, -12, -75);
  ctx.bezierCurveTo(-8, -88, -6, -96, 2, -98);
  ctx.bezierCurveTo(10, -100, 14, -94, 22, -90);  // beak
  ctx.bezierCurveTo(14, -88, 10, -86, 9, -80);
  ctx.bezierCurveTo(16, -60, 20, -30, 14, -8);
  ctx.bezierCurveTo(12, -2, 8, 0, 0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath(); ctx.ellipse(-2, 1, 16, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ---- Floe 95/98 tiles (pixel maps) -----------------------------------------------------------------------------

/** Pixel-map builders of the Floe tiles: {size: [w, h], draw(g)}. */
export const FLOE_TILES = {
  "floe-bricks": {size: [16, 16], draw(g) {
    g.rect(0, 0, 16, 16, "U");
    for (const y of [0, 8]) g.hline(0, 15, y + 7, "l");
    for (const [x, y] of [[0, 0], [8, 8]]) g.vline(x + 7, y, y + 6, "l");
    for (const y of [0, 8]) g.hline(0, 15, y, "a");
    g.pixels("u", [[2, 3], [11, 5], [5, 12], [13, 10], [9, 2]]);
  }},
  "floe-waves": {size: [16, 8], draw(g) {
    g.rect(0, 0, 16, 8, "b");
    for (let x = 0; x < 16; x++) {
      const y = Math.round(3 + 2 * Math.sin((x / 16) * Math.PI * 2));
      g.px(x, y, "c").px(x, y + 1, "i").px(x, y + 2, "B");
    }
  }},
  "floe-cracks": {size: [32, 32], draw(g) {
    g.rect(0, 0, 32, 32, "c");
    g.line(0, 6, 9, 9, "i").line(9, 9, 14, 4, "i").line(14, 4, 21, 7, "i").line(21, 7, 31, 5, "i");
    g.line(9, 9, 11, 19, "i").line(11, 19, 6, 26, "i").line(6, 26, 0, 27, "i").line(11, 19, 22, 22, "i");
    g.line(22, 22, 31, 18, "i").line(22, 22, 25, 31, "i").line(21, 7, 25, 14, "i").line(25, 14, 22, 22, "i");
    g.line(1, 7, 9, 10, "e").line(10, 10, 12, 19, "e").line(12, 20, 22, 23, "e").line(26, 14, 23, 22, "e");
    g.pixels("w", [[3, 2], [17, 13], [28, 27], [5, 15], [15, 28], [4, 3], [18, 13]]).pixels("b", [[10, 9], [11, 19], [22, 22], [21, 7]]);
  }},
  "floe-snowflakes": {size: [32, 32], draw(g) {
    g.rect(0, 0, 32, 32, "i");
    crystal(g, 8, 8, 5, "w");
    crystal(g, 24, 22, 4, "e");
    g.pixels("c", [[24, 6], [5, 24], [16, 15], [30, 30], [13, 28]]).pixels("w", [[28, 12], [18, 3], [2, 17]]);
  }},
  "floe-scales": {size: [16, 16], draw(g) {
    // scallops top to bottom, each lower row overlapping the one above; rows alternate teal and blue (checkered)
    for (const [cx, cy, c] of [[8, -8, "i"], [0, 0, "t"], [16, 0, "t"], [8, 8, "i"], [0, 16, "t"], [16, 16, "t"], [8, 24, "i"]]) {
      g.disc(cx, cy, 8.5, "T").disc(cx, cy, 7.5, c).disc(cx - 2, cy - 2, 3, c === "t" ? "T" : "c").disc(cx - 1, cy - 1, 3, c);
    }
  }},
  "floe-penguins": {size: [32, 32], draw(g) {
    g.rect(0, 0, 32, 32, "c");
    g.stamp(PENGUIN, 2, 1);
    g.stamp(PENGUIN, 18, 17);
    g.pixels("w", [[22, 4], [27, 9], [8, 22], [4, 28], [29, 2]]);
  }},
};

/** Pure function. The pixel map of a Floe tile. Example: floeTileMap("floe-waves").length // 8 */
export function floeTileMap(id) {
  const tile = FLOE_TILES[id];
  const grid = new PixelGrid(...tile.size);
  tile.draw(grid);
  return grid.toRows();
}

// ---- Floe 95/98 pictures ----------------------------------------------------------------------------------------

/** Command. "Ice Shelf": a dusky sky over a white ice shelf, dark water, a few penguins on the edge (256-colour dither). */
export function paintIceShelf(ctx, w, h) {
  const horizon = h * 0.6;
  ctx.fillStyle = vertical(ctx, 0, horizon, [[0, "#0e1a44"], [0.45, "#34508f"], [0.8, "#8c86b8"], [1, "#e0aab8"]]);
  ctx.fillRect(0, 0, w, horizon);
  stars(ctx, w, h, Math.round(w * h / 9000), 0.3, 11);
  const moon = ctx.createRadialGradient(w * 0.78, h * 0.17, 0, w * 0.78, h * 0.17, h * 0.09);
  moon.addColorStop(0, "#fffbe8"); moon.addColorStop(0.45, "#fff3c8"); moon.addColorStop(0.5, "rgba(255,240,200,0.35)"); moon.addColorStop(1, "rgba(255,240,200,0)");
  ctx.fillStyle = moon; ctx.fillRect(0, 0, w, horizon);
  ctx.fillStyle = vertical(ctx, horizon, h, [[0, "#3c4f86"], [0.3, "#1c2a5c"], [1, "#0a1232"]]);
  ctx.fillRect(0, horizon, w, h - horizon);
  // the ice shelf: flat top, a lit cliff face, a long reflection
  const top = h * 0.5, right = w * 0.72;
  ctx.fillStyle = vertical(ctx, top, horizon, [[0, "#f4f8ff"], [1, "#c6d4f0"]]);
  ctx.beginPath(); ctx.moveTo(0, top + h * 0.01); ctx.lineTo(right * 0.55, top - h * 0.01); ctx.lineTo(right, top + h * 0.004);
  ctx.lineTo(right + w * 0.015, horizon); ctx.lineTo(0, horizon); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.moveTo(0, top + h * 0.01); ctx.lineTo(right * 0.55, top - h * 0.01); ctx.lineTo(right, top + h * 0.004);
  ctx.lineTo(right, top + h * 0.014); ctx.lineTo(0, top + h * 0.02); ctx.fill();
  const random = seeded(5);
  for (let i = 0; i < 60; i++) {
    const x = random() * right, y0 = top + h * 0.03 + random() * h * 0.02;
    ctx.fillStyle = `rgba(110,140,200,${0.15 + random() * 0.3})`;
    ctx.fillRect(x, y0, 1 + random() * 3, horizon - y0);
  }
  ctx.fillStyle = vertical(ctx, horizon, horizon + h * 0.12, [[0, "rgba(220,230,255,0.45)"], [1, "rgba(220,230,255,0)"]]);
  ctx.fillRect(0, horizon, right, h * 0.12);
  for (let i = 0; i < 18; i++) {  // moon glitter on the water
    const y = horizon + h * 0.03 + i * h * 0.018, half = w * (0.012 + random() * 0.03);
    ctx.fillStyle = `rgba(255,246,210,${0.5 - i * 0.022})`;
    ctx.fillRect(w * 0.78 - half + (random() - 0.5) * w * 0.02, y, half * 2, Math.max(1, h * 0.004));
  }
  for (const [fx, s, facing] of [[0.12, 1, 1], [0.15, 0.85, -1], [0.44, 0.95, 1], [0.47, 0.8, 1], [0.62, 1.05, -1]]) {
    const x = fx * w, y = top + h * 0.012 - (x / right) * h * 0.005;
    emperor(ctx, x, y, h * 0.06 * s, facing, "#0c0f22");
  }
  dither(ctx, w, h, 6);
}

/** Command. "Aurora": green-violet curtains over snowy hills on a starry night (256-colour dither). */
export function paintAurora(ctx, w, h) {
  ctx.fillStyle = vertical(ctx, 0, h, [[0, "#02040f"], [0.55, "#0a1d3a"], [1, "#123056"]]);
  ctx.fillRect(0, 0, w, h);
  stars(ctx, w, h, Math.round(w * h / 4000), 0.75, 3);
  auroraCurtains(ctx, w, h, 4);
  hill(ctx, [[0, h * 0.78], [w * 0.3, h * 0.7], [w * 0.62, h * 0.8], [w, h * 0.72]], h, vertical(ctx, h * 0.7, h, [[0, "#9fb8d8"], [1, "#2b4670"]]));
  hill(ctx, [[0, h * 0.88], [w * 0.4, h * 0.84], [w * 0.75, h * 0.9], [w, h * 0.86]], h, vertical(ctx, h * 0.84, h, [[0, "#d8e6f6"], [1, "#4f6f98"]]));
  dither(ctx, w, h, 6);
}

/** Command. The aurora: luminous vertical streaks along a few wavering ribbons, green below fading to violet above. */
function auroraCurtains(ctx, w, h, seed) {
  const random = seeded(seed);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let band = 0; band < 3; band++) {
    const base = h * (0.42 + band * 0.08), amp = h * (0.06 + random() * 0.05), phase = random() * 6, freq = 1.5 + random() * 1.5;
    const height = h * (0.22 + random() * 0.12), step = Math.max(1, Math.round(w / 420));
    for (let x = 0; x < w; x += step) {
      const t = x / w, y = base + Math.sin(t * Math.PI * freq + phase) * amp + Math.sin(t * 17 + phase) * amp * 0.15;
      const strength = (0.35 + 0.65 * Math.abs(Math.sin(t * 9 + phase * 2))) * (0.55 - band * 0.12);
      const g = ctx.createLinearGradient(0, y, 0, y - height);
      g.addColorStop(0, `rgba(90,255,170,${strength})`);
      g.addColorStop(0.35, `rgba(60,220,160,${strength * 0.6})`);
      g.addColorStop(0.75, `rgba(150,90,255,${strength * 0.35})`);
      g.addColorStop(1, "rgba(120,60,220,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x, y - height, step, height + 2);
    }
  }
  ctx.restore();
}

/** Command. "Iceberg": an iceberg in a blue sea, its bulk glowing under water (16-colour-style hard dither). */
export function paintIceberg(ctx, w, h) {
  const sea = h * 0.48;
  ctx.fillStyle = vertical(ctx, 0, sea, [[0, "#2a6fd0"], [1, "#bfe2ff"]]);
  ctx.fillRect(0, 0, w, sea);
  ctx.fillStyle = vertical(ctx, sea, h, [[0, "#1f6fb8"], [1, "#062a5c"]]);
  ctx.fillRect(0, sea, w, h - sea);
  const cx = w * 0.5;
  ctx.fillStyle = vertical(ctx, sea, h, [[0, "rgba(150,230,255,0.75)"], [1, "rgba(80,170,230,0.2)"]]);  // under water
  ctx.beginPath(); ctx.moveTo(cx - w * 0.22, sea); ctx.lineTo(cx + w * 0.26, sea); ctx.lineTo(cx + w * 0.34, sea + h * 0.22);
  ctx.lineTo(cx + w * 0.1, h * 0.98); ctx.lineTo(cx - w * 0.2, h * 0.9); ctx.lineTo(cx - w * 0.32, sea + h * 0.18); ctx.fill();
  ctx.fillStyle = "#ffffff";  // above water, lit from the left
  ctx.beginPath(); ctx.moveTo(cx - w * 0.2, sea); ctx.lineTo(cx - w * 0.12, h * 0.3); ctx.lineTo(cx - w * 0.02, h * 0.22);
  ctx.lineTo(cx + w * 0.06, h * 0.26); ctx.lineTo(cx + w * 0.14, h * 0.18); ctx.lineTo(cx + w * 0.24, sea); ctx.fill();
  ctx.fillStyle = "#9ccbf0";
  ctx.beginPath(); ctx.moveTo(cx + w * 0.06, h * 0.26); ctx.lineTo(cx + w * 0.14, h * 0.18); ctx.lineTo(cx + w * 0.24, sea);
  ctx.lineTo(cx + w * 0.04, sea); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  for (let i = 0; i < 14; i++) ctx.fillRect(w * (0.05 + i * 0.07), sea + h * (0.02 + (i % 3) * 0.04), w * 0.03, Math.max(1, h * 0.004));
  dither(ctx, w, h, 3);
}

// ---- Floe XB landscapes -----------------------------------------------------------------------------------------

/** Command. "Glacier Bay": rolling snow hills under a bright blue sky with soft clouds and a distant sea. */
export function paintGlacierBay(ctx, w, h) {
  ctx.fillStyle = vertical(ctx, 0, h * 0.62, [[0, "#0a4fc4"], [0.5, "#3d8ef0"], [1, "#bfe0ff"]]);
  ctx.fillRect(0, 0, w, h);
  const random = seeded(21);
  softLayer(ctx, w, h, Math.max(1, w * 0.003), layer => {
    for (const [fx, fy, size] of [[0.16, 0.22, 0.26], [0.52, 0.13, 0.18], [0.8, 0.27, 0.3], [0.38, 0.4, 0.12], [1.0, 0.1, 0.16]]) {
      cloud(layer, w * fx, h * fy, w * size, random);
    }
  });
  const sea = h * 0.55;
  ctx.fillStyle = vertical(ctx, sea, h * 0.66, [[0, "#1d5fa8"], [1, "#4a9ad8"]]);
  ctx.fillRect(0, sea, w, h * 0.12);
  hill(ctx, [[w * 0.62, sea + 1], [w * 0.7, sea - h * 0.02], [w * 0.78, sea - h * 0.035], [w * 0.9, sea - h * 0.015], [w, sea - h * 0.03]], sea + 1,
    vertical(ctx, sea - h * 0.04, sea, [[0, "#ffffff"], [1, "#9cc0e4"]]));  // a distant ice shelf on the far shore
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  for (let i = 0; i < 50; i++) ctx.fillRect(random() * w, sea + h * 0.01 + random() * h * 0.08, w * (0.004 + random() * 0.012), 1);
  const hills = [
    [[0, h * 0.6], [w * 0.18, h * 0.55], [w * 0.38, h * 0.585], [w * 0.55, h * 0.6], [w * 0.8, h * 0.56], [w, h * 0.585]],
    [[0, h * 0.74], [w * 0.28, h * 0.645], [w * 0.62, h * 0.72], [w, h * 0.665]],
    [[0, h * 0.89], [w * 0.35, h * 0.8], [w * 0.7, h * 0.865], [w, h * 0.8]],
  ];
  const fills = [[[0, "#eef6ff"], [1, "#b4cde8"]], [[0, "#ffffff"], [0.5, "#dceaf8"], [1, "#a9c4e2"]], [[0, "#ffffff"], [1, "#c8dcf0"]]];
  hills.forEach((points, i) => {
    if (i > 0) hillShade(ctx, points, h * 0.012);
    hill(ctx, points, h, vertical(ctx, Math.min(...points.map(p => p[1])), h, fills[i]));
  });
  const sun = ctx.createRadialGradient(w * 0.85, -h * 0.05, 0, w * 0.85, -h * 0.05, h * 0.6);
  sun.addColorStop(0, "rgba(255,255,240,0.45)"); sun.addColorStop(1, "rgba(255,255,240,0)");
  ctx.fillStyle = sun; ctx.fillRect(0, 0, w, h);
  grain(ctx, w, h, 6);
}

/** Command. "Aurora Night": an aurora over a still lake between snowy hills, mirrored in the water. */
export function paintAuroraNight(ctx, w, h) {
  ctx.fillStyle = vertical(ctx, 0, h, [[0, "#020611"], [0.5, "#08223f"], [0.66, "#0e3556"], [1, "#03101f"]]);
  ctx.fillRect(0, 0, w, h);
  stars(ctx, w, h, Math.round(w * h / 2500), 0.6, 9);
  softLayer(ctx, w, h, Math.max(1, w / 400), layer => auroraCurtains(layer, w, h * 0.9, 12));
  const lake = h * 0.68;
  ctx.save();  // reflection: the sky above the lake, flipped and dimmed
  ctx.beginPath(); ctx.rect(0, lake, w, h - lake); ctx.clip();
  ctx.translate(0, lake * 2); ctx.scale(1, -1); ctx.globalAlpha = 0.35;
  ctx.drawImage(ctx.canvas, 0, 0, w, lake, 0, 0, w, lake);
  ctx.restore();
  hill(ctx, [[0, h * 0.62], [w * 0.2, h * 0.5], [w * 0.36, h * 0.6], [w * 0.55, h * 0.66], [w, h * 0.56]], lake + 1,
    vertical(ctx, h * 0.5, lake, [[0, "#c9dcf2"], [1, "#2c4b72"]]));
  hill(ctx, [[0, h * 0.9], [w * 0.3, h * 0.84], [w * 0.7, h * 0.92], [w, h * 0.86]], h, vertical(ctx, h * 0.84, h, [[0, "#9db8d8"], [1, "#203a5e"]]));
  grain(ctx, w, h, 5);
}

/** Command. "Emperor Dawn": a sunrise over the ice with emperor penguins in silhouette and long shadows. */
export function paintEmperorDawn(ctx, w, h) {
  const horizon = h * 0.64;
  ctx.fillStyle = vertical(ctx, 0, horizon, [[0, "#1d1640"], [0.35, "#5b2d6e"], [0.65, "#d0567a"], [0.88, "#ff9a50"], [1, "#ffd889"]]);
  ctx.fillRect(0, 0, w, horizon);
  const sun = ctx.createRadialGradient(w * 0.62, horizon, 0, w * 0.62, horizon, h * 0.5);
  sun.addColorStop(0, "rgba(255,250,220,1)"); sun.addColorStop(0.08, "rgba(255,236,170,0.95)"); sun.addColorStop(0.1, "rgba(255,200,120,0.6)");
  sun.addColorStop(1, "rgba(255,140,90,0)");
  ctx.fillStyle = sun; ctx.fillRect(0, 0, w, horizon);
  const random = seeded(33);
  softLayer(ctx, w, h, Math.max(1, w / 300), layer => {
    for (let i = 0; i < 6; i++) {  // thin glowing cloud streaks
      layer.fillStyle = `rgba(255,${150 + i * 12},${140 + i * 8},${0.35 + random() * 0.25})`;
      layer.beginPath(); layer.ellipse(w * random(), h * (0.18 + i * 0.06), w * (0.12 + random() * 0.2), h * 0.008, 0, 0, Math.PI * 2); layer.fill();
    }
  });
  ctx.fillStyle = vertical(ctx, horizon, h, [[0, "#f6c9b8"], [0.25, "#d9b6d6"], [1, "#6d6fa8"]]);
  ctx.fillRect(0, horizon, w, h - horizon);
  ctx.save();  // the sun's glow on the ice, widening toward the viewer
  ctx.filter = `blur(${Math.max(2, w / 120)}px)`;
  ctx.fillStyle = vertical(ctx, horizon, h, [[0, "rgba(255,240,200,0.8)"], [1, "rgba(255,225,200,0.1)"]]);
  ctx.beginPath(); ctx.moveTo(w * 0.6, horizon); ctx.lineTo(w * 0.64, horizon); ctx.lineTo(w * 0.82, h); ctx.lineTo(w * 0.44, h); ctx.fill();
  ctx.restore();
  for (const [fx, fy, s, facing] of [[0.2, 0.86, 1.0, 1], [0.26, 0.84, 0.82, -1], [0.33, 0.9, 1.15, 1], [0.78, 0.82, 0.7, -1], [0.84, 0.84, 0.86, -1], [0.88, 0.8, 0.55, 1]]) {
    const x = w * fx, y = h * fy, size = h * 0.2 * s;
    ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = "#3a2c5a";  // long shadow away from the sun
    ctx.beginPath(); ctx.moveTo(x - size * 0.12, y); ctx.lineTo(x + size * 0.12, y);
    ctx.lineTo(x + (x - w * 0.62) * 0.9 + size * 0.1, y + size * 0.45); ctx.lineTo(x + (x - w * 0.62) * 0.9 - size * 0.25, y + size * 0.45); ctx.fill();
    ctx.restore();
    emperor(ctx, x, y, size, facing, "#1a1024");
  }
  grain(ctx, w, h, 6);
}

/** Command. "Blue Ice": abstract glossy curves in deep blues and cyan, with soft light spots. */
export function paintBlueIce(ctx, w, h) {
  const bg = ctx.createRadialGradient(w * 0.3, h * 0.25, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.7);
  bg.addColorStop(0, "#3fa8ff"); bg.addColorStop(0.45, "#0b4fb5"); bg.addColorStop(1, "#021a4f");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  const ribbons = [[0.55, 0.18, "rgba(120,220,255,0.35)", "rgba(20,90,200,0.05)"], [0.68, 0.12, "rgba(255,255,255,0.28)", "rgba(80,180,255,0.05)"],
    [0.8, 0.2, "rgba(40,140,255,0.45)", "rgba(0,40,140,0.1)"], [0.42, 0.1, "rgba(160,240,255,0.25)", "rgba(40,120,220,0.05)"]];
  ribbons.forEach(([fy, thick, c0, c1], i) => {
    const y = h * fy, t = h * thick;
    ctx.beginPath();
    ctx.moveTo(-w * 0.1, y + h * 0.15 * (i % 2 ? 1 : -1));
    ctx.bezierCurveTo(w * 0.3, y - h * 0.35, w * 0.6, y + h * 0.3, w * 1.1, y - h * 0.2);
    ctx.lineTo(w * 1.1, y - h * 0.2 + t);
    ctx.bezierCurveTo(w * 0.6, y + h * 0.3 + t * 1.4, w * 0.3, y - h * 0.35 + t * 0.6, -w * 0.1, y + h * 0.15 * (i % 2 ? 1 : -1) + t);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, y - h * 0.3, 0, y + t + h * 0.3);
    g.addColorStop(0, c0); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = Math.max(1, h / 500);
    ctx.beginPath(); ctx.moveTo(-w * 0.1, y + h * 0.15 * (i % 2 ? 1 : -1));
    ctx.bezierCurveTo(w * 0.3, y - h * 0.35, w * 0.6, y + h * 0.3, w * 1.1, y - h * 0.2); ctx.stroke();
  });
  const random = seeded(44);
  for (let i = 0; i < 26; i++) {
    const x = random() * w, y = random() * h, r = h * (0.01 + random() * 0.05);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(200,240,255,${0.15 + random() * 0.25})`); g.addColorStop(1, "rgba(200,240,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  grain(ctx, w, h, 4);
}

/** Command. "Pebble Beach": smooth wet pebbles on dark sand at the edge of shallow water, seen from above. */
export function paintPebbleBeach(ctx, w, h) {
  ctx.fillStyle = vertical(ctx, 0, h, [[0, "#8a7b66"], [1, "#4f4436"]]);
  ctx.fillRect(0, 0, w, h);
  const random = seeded(77), tints = [[150, 150, 158], [176, 164, 148], [120, 128, 140], [196, 190, 182], [104, 98, 94], [160, 176, 186]];
  const unit = Math.min(w, h) / 24, stones = [], tries = Math.round(w * h / (unit * unit) * 6);
  for (let i = 0; i < tries; i++) {  // pack stones: a stone may only touch its neighbours a little
    const r = unit * (0.45 + random() ** 2 * 1.1), x = random() * w, y = random() * h;
    if (stones.every(([sx, sy, sr]) => Math.hypot(sx - x, sy - y) > (sr + r) * 0.92)) stones.push([x, y, r, random(), random()]);
  }
  stones.sort((a, b) => a[1] - b[1]);
  for (const [x, y, r, t, spin] of stones) {
    const [cr, cg, cb] = tints[Math.floor(t * tints.length)], rx = r * 1.12, ry = r * (0.78 + t * 0.14), angle = spin * Math.PI;
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.fillStyle = "rgba(20,14,8,0.4)"; ctx.beginPath(); ctx.ellipse(r * 0.12, r * 0.16, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(-rx * 0.35, -ry * 0.4, r * 0.05, 0, 0, Math.max(rx, ry) * 1.1);
    g.addColorStop(0, `rgb(${cr + 60},${cg + 60},${cb + 60})`); g.addColorStop(0.5, `rgb(${cr},${cg},${cb})`); g.addColorStop(1, `rgb(${cr * 0.55},${cg * 0.55},${cb * 0.55})`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.beginPath(); ctx.ellipse(-rx * 0.4, -ry * 0.45, rx * 0.22, ry * 0.12, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  const water = ctx.createLinearGradient(0, 0, w * 0.25, h * 0.6);  // shallow water over the top-left corner, foam edge
  water.addColorStop(0, "rgba(40,150,190,0.75)"); water.addColorStop(0.6, "rgba(90,200,220,0.35)"); water.addColorStop(1, "rgba(120,220,230,0)");
  ctx.fillStyle = water;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 0.75, 0);
  ctx.bezierCurveTo(w * 0.6, h * 0.12, w * 0.35, h * 0.18, w * 0.25, h * 0.38);
  ctx.bezierCurveTo(w * 0.18, h * 0.5, w * 0.08, h * 0.52, 0, h * 0.6); ctx.fill();
  ctx.save();  // foam: a blurred wide band and two thin lacy lines along the water's edge
  ctx.lineCap = "round";
  for (const [width, alpha, blur, offset] of [[h / 60, 0.45, h / 120, 0], [h / 400, 0.8, 0, 0], [h / 500, 0.5, 0, h / 70]]) {
    ctx.filter = blur ? `blur(${blur}px)` : "none";
    ctx.strokeStyle = `rgba(255,255,255,${alpha})`; ctx.lineWidth = Math.max(1, width);
    ctx.beginPath(); ctx.moveTo(w * 0.75 - offset, 0); ctx.bezierCurveTo(w * 0.6 - offset, h * 0.12, w * 0.35 - offset, h * 0.18 - offset, w * 0.25 - offset, h * 0.38 - offset);
    ctx.bezierCurveTo(w * 0.18 - offset, h * 0.5 - offset, w * 0.08 - offset, h * 0.52 - offset, 0, h * 0.6 - offset); ctx.stroke();
  }
  ctx.restore();
  grain(ctx, w, h, 7);
}
