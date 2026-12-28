// PNG / SVG export. Both render the same primitives as the on-screen canvas.

import { buildScene } from './engine/scene.js';
import { drawPrims, toSVG, THEMES } from './engine/draw.js';
import { makeView } from './engine/plot.js';

function scalePrims(prims, s) {
  if (s === 1) return prims;
  return prims.map((p) => {
    switch (p.k) {
      case 'lines': return { ...p, w: p.w * s };
      case 'poly': return { ...p, w: p.w * s, dash: (p.dash || []).map((d) => d * s) };
      case 'dots': return { ...p, r: p.r * s };
      case 'text': return { ...p, font: (p.font || '12px').replace(/(\d+(?:\.\d+)?)px/, (m, n) => `${n * s}px`) };
      default: return p;
    }
  });
}

function sceneAt(engine, items, view, size, settings, theme, s) {
  const v = makeView(view.cx, view.cy, view.sx * s, view.sy * s, Math.round(size.w * s), Math.round(size.h * s));
  const scene = buildScene(engine, items, v, settings, theme, 1);
  return { v, prims: scalePrims(scene.prims, s) };
}

export function renderPNGCanvas(engine, items, view, size, settings, themeName, { scale = 2, transparent = false } = {}) {
  const theme = THEMES[themeName] || THEMES.light;
  const { v, prims } = sceneAt(engine, items, view, size, settings, theme, scale);
  const canvas = document.createElement('canvas');
  canvas.width = v.w; canvas.height = v.h;
  const ctx = canvas.getContext('2d');
  if (!transparent) { ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, v.w, v.h); }
  drawPrims(ctx, prims, theme, { ...v, s: scale });
  return canvas;
}

export function renderSVGString(engine, items, view, size, settings, themeName, { background = true } = {}) {
  const theme = THEMES[themeName] || THEMES.light;
  const S = 2;
  const { v, prims } = sceneAt(engine, items, view, size, settings, theme, S);
  let svg = toSVG(prims, { ...v, s: S }, theme, { background });
  // present at the on-screen size while keeping the 2x coordinate system
  svg = svg.replace(/width="\d+" height="\d+" viewBox/, `width="${size.w}" height="${size.h}" viewBox`);
  return svg;
}
