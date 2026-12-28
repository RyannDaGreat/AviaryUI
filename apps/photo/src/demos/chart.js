// Demo: "Blend mode chart" — colour bars, ramps and soft discs on separate layers, each starting in a different blend mode.
// Pick a layer and change its blend mode or opacity in the Layers panel to see what every mode does to what lies beneath.
import {canvasSurface, layer, textLayer} from "./art.js";

const W = 1200, H = 800;
const BARS = ["#e63946", "#f4a261", "#e9c46a", "#2a9d8f", "#4cc9f0", "#4361ee", "#9b5de5", "#f15bb5"];
const BARS_HEIGHT = 470;
const RAMP_Y = 330, RAMP_HEIGHT = 140;  // the ramp lies across the lower part of the bars

/** Command (async: loads fonts). Build the blend mode chart document. */
export async function buildChart() {
  const bars = canvasSurface(W, H, ctx => {
    ctx.fillStyle = "#1c1c24"; ctx.fillRect(0, 0, W, H);
    BARS.forEach((color, i) => { ctx.fillStyle = color; ctx.fillRect(i * W / BARS.length, 0, W / BARS.length, BARS_HEIGHT); });
  });
  const greys = canvasSurface(W, H, ctx => {
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, "#000"); g.addColorStop(1, "#fff");
    ctx.fillStyle = g; ctx.fillRect(0, RAMP_Y, W, RAMP_HEIGHT);
  });
  const rainbow = canvasSurface(W, H, ctx => {
    const g = ctx.createLinearGradient(0, 0, W, 0);
    ["#ff004c", "#ffb300", "#d4ff00", "#00ff95", "#00b7ff", "#7a00ff", "#ff004c"].forEach((color, i, all) => g.addColorStop(i / (all.length - 1), color));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, BARS_HEIGHT);
  });
  const discs = canvasSurface(W, H, ctx => {
    [[300, 230, 190, "#ffffff"], [700, 300, 230, "#ffd27a"], [1000, 180, 160, "#7ad7ff"]].forEach(([x, y, r, color]) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color); g.addColorStop(1, color + "00");
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    });
  });
  const caption = await textLayer("Caption", {content: "Pick a layer, then change its blend mode.", font: "Inter", weight: 700, size: 40, color: "#ffffff", x: 48, y: 668});
  const hint = await textLayer("Hint", {content: "Rainbow: Hue    Discs: Color dodge    Greys: Multiply", font: "JetBrains Mono", size: 24, color: "#a9a9b8", x: 48, y: 730});
  const layers = [layer("Colour bars", bars), layer("Rainbow (Hue)", rainbow, {blend: "hue", opacity: 0.9}), layer("Discs (Color dodge)", discs, {blend: "colorDodge"}),
    layer("Grey ramp (Multiply)", greys, {blend: "multiply"}), hint, caption];
  return {name: "Blend mode chart", width: W, height: H, layers, activeId: layers[1].id, selection: null, channels: []};
}
