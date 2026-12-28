/** Tiles: square glazed tiles in rows with recessed grout (color2), each tile a touch lighter or darker, like a pool or a bathroom. */
import {makeCanvas} from "../patterns.js";

const GROUT_ROUGHNESS = 0.9;    // cement grout is chalky
const EDGE_SOFTNESS = 0.06;     // the rounded tile edge, as a fraction of a tile: enough to catch a highlight

/**
 * Pure function. A hash of two integers to [0, 1), so every tile gets its own stable shade.
 *
 * Examples:
 *   >>> // tileHash(3, 5) -> 0.61... (the same every time)
 */
function tileHash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export default {
  name: "tiles",
  label: "Tiles",
  params: {scale: 1, color2: "#d8dcd8", count: 8, grout: 0.06, jitter: 0.06, glaze: 0.08, bump: 3},  // glaze 0.08: glazed ceramic is close to a mirror; ~0.7 for stone pavers
  /**
   * Near-pure function (allocates canvases). count x count tiles with grout lines; the texture repeats it `scale` times.
   *
   * Args:
   *   size (number): canvas side in px
   *   base (string): tile colour, "#rrggbb"
   *   params ({color2, count, grout, jitter, glaze}): grout colour, tiles per side, grout width as a fraction of a tile,
   *     largest brightness change of one tile (0..1), tile roughness (each tile varies up to twice that)
   *
   * Returns:
   *   {color, roughness, height: HTMLCanvasElement}
   *
   * Examples:
   *   >>> // paint({size: 1024, base: "#7fd3e0", params: {color2: "#e0e0e0", count: 8, grout: 0.06, jitter: 0.06}}) -> 64 aqua tiles, 128 px each
   */
  paint({size, base, params}) {
    const color = makeCanvas(size), roughness = makeCanvas(size), height = makeCanvas(size);
    const [c, r, h] = [color, roughness, height].map(canvas => canvas.getContext("2d"));
    const cell = size / params.count, gap = params.grout * cell, inner = cell - gap;
    c.fillStyle = params.color2; c.fillRect(0, 0, size, size);
    r.fillStyle = `rgb(${GROUT_ROUGHNESS * 255}, ${GROUT_ROUGHNESS * 255}, ${GROUT_ROUGHNESS * 255})`; r.fillRect(0, 0, size, size);
    h.fillStyle = "#000"; h.fillRect(0, 0, size, size);
    h.filter = `blur(${EDGE_SOFTNESS * cell}px)`;
    for (let y = 0; y < params.count; y++) {
      for (let x = 0; x < params.count; x++) {
        const left = x * cell + gap / 2, top = y * cell + gap / 2, shade = (tileHash(x, y) * 2 - 1) * params.jitter;
        c.fillStyle = base; c.fillRect(left, top, inner, inner);
        c.fillStyle = shade > 0 ? `rgba(255, 255, 255, ${shade})` : `rgba(0, 0, 0, ${-shade})`; c.fillRect(left, top, inner, inner);
        const glaze = Math.min(1, params.glaze * (1 + tileHash(y, x))) * 255;
        r.fillStyle = `rgb(${glaze}, ${glaze}, ${glaze})`; r.fillRect(left, top, inner, inner);
        h.fillStyle = "#fff"; h.fillRect(left, top, inner, inner);
      }
    }
    return {color, roughness, height};
  },
};
