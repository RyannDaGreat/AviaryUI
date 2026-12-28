/** Hazard: diagonal warning stripes (the material colour and color2) with worn, scuffed paint. */
import {makeCanvas} from "../patterns.js";

const PAINT_ROUGHNESS = 0.45;   // satin enamel
const WEAR_ROUGHNESS = 0.75;    // scuffed spots are matt
const WEAR_SPOTS = 900;         // scuffs per texture: enough to read as worn from a few metres, few enough to keep the stripes crisp
const SCUFF = {minLength: 0.004, extraLength: 0.02, thickness: 0.002, color: "rgba(120, 118, 112, 0.55)", height: "#888"};  // sizes as fractions of the texture; bare grey metal, slightly sunk

/**
 * Pure function. A hash of an integer to [0, 1), for stable scuff positions.
 *
 * Examples:
 *   >>> // hash1(42) -> 0.86... (the same every time)
 */
function hash1(n) {
  const s = Math.sin(n * 91.3458) * 47453.5453;
  return s - Math.floor(s);
}

export default {
  name: "hazard",
  label: "Hazard stripes",
  params: {scale: 1, color2: "#151515", stripes: 4, wear: 0.25, bump: 1},
  /**
   * Near-pure function (allocates canvases). `stripes` pairs of 45° stripes that tile with no visible join, plus scuffs.
   *
   * Args:
   *   size (number): canvas side in px
   *   base (string): first stripe colour (warning yellow)
   *   params ({color2, stripes, wear}): second stripe colour, stripe pairs per texture, how many scuffs (0..1)
   *
   * Returns:
   *   {color, roughness, height: HTMLCanvasElement}
   *
   * Examples:
   *   >>> // paint({size: 1024, base: "#f2b705", params: {color2: "#151515", stripes: 4, wear: 0.25}}) -> 4 yellow and 4 black diagonal bands
   */
  paint({size, base, params}) {
    const color = makeCanvas(size), roughness = makeCanvas(size), height = makeCanvas(size);
    const [c, r, h] = [color, roughness, height].map(canvas => canvas.getContext("2d"));
    const period = size / params.stripes;
    c.fillStyle = base; c.fillRect(0, 0, size, size);
    c.fillStyle = params.color2;
    for (let i = -params.stripes; i <= params.stripes; i++) {  // a band from (x, 0) to (x - size, size): 45°, and an integer count per side tiles
      const x = i * period;
      c.beginPath(); c.moveTo(x, 0); c.lineTo(x + period / 2, 0); c.lineTo(x + period / 2 + size, size); c.lineTo(x + size, size); c.closePath(); c.fill();
    }
    const paint = PAINT_ROUGHNESS * 255, wear = WEAR_ROUGHNESS * 255;
    r.fillStyle = `rgb(${paint}, ${paint}, ${paint})`; r.fillRect(0, 0, size, size);
    h.fillStyle = "#fff"; h.fillRect(0, 0, size, size);
    for (let i = 0; i < WEAR_SPOTS * params.wear; i++) {
      const x = hash1(i) * size, y = hash1(i + 0.5) * size, w = (SCUFF.minLength + SCUFF.extraLength * hash1(i + 0.25)) * size, t = SCUFF.thickness * size;
      c.fillStyle = SCUFF.color; c.fillRect(x, y, w, t);
      r.fillStyle = `rgb(${wear}, ${wear}, ${wear})`; r.fillRect(x, y, w, t);
      h.fillStyle = SCUFF.height; h.fillRect(x, y, w, t);
    }
    return {color, roughness, height};
  },
};
