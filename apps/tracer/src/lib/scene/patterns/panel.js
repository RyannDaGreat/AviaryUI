/**
 * Panel: sci-fi metal plating. count x count plates per texture with dark recessed seams (color2), bolts in the
 * corners, a vent grille on some plates, slight per-plate tone changes and, with `wet` > 0, glossy puddle patches.
 */
import {makeCanvas} from "../patterns.js";

const SEAM = 0.018;          // seam width as a fraction of a plate
const BOLT = 0.022;          // bolt radius as a fraction of a plate
const BOLT_INSET = 0.06;     // bolt centre distance from the plate corner
const VENT = {slots: 7, width: 0.5, slot: 0.025, gap: 0.035, top: 0.3};  // one grille: slot count; width, slot height, gap and top edge as fractions of the plate
const PLATE_TONE = 0.12;     // largest brightness change between plates
const PLATE_HEIGHT = "#c0c0c0"; // plates stand above the seams (black); bolts stand above the plates (white)
const BOLT_SHINE = "rgba(255, 255, 255, 0.18)";
const NOISE_WAVES = [[1, 2, 0.5], [3, 1, 0.3], [2, 5, 0.2], [7, 4, 0.12], [5, 9, 0.08]];  // integer [fx, fy] frequencies keep the noise tileable; third value = weight
const SEAM_ROUGHNESS = 0.8;  // grime in the seams is matt
const PUDDLE_GLOSS = 0.92;   // a puddle takes away this share of the plate roughness: standing water is close to a mirror
const PUDDLE_EDGE = 6;       // noise slope gain at a puddle's rim: higher = crisper puddle edges

/**
 * Pure function. A hash of two integers to [0, 1), for stable per-plate choices.
 *
 * Examples:
 *   >>> // plateHash(2, 3) -> 0.18... (the same every time)
 */
function plateHash(x, y) {
  const s = Math.sin(x * 269.5 + y * 183.3) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Pure function. Smooth tileable noise in [0, 1] at texture coordinates (u, v) in [0, 1), a sum of integer-frequency waves.
 *
 * Examples:
 *   >>> // tileNoise(0.3, 0.7) === tileNoise(1.3, 0.7) -> true
 */
function tileNoise(u, v) {
  let sum = 0, total = 0;
  for (const [fx, fy, weight] of NOISE_WAVES) {
    sum += weight * Math.sin(2 * Math.PI * (fx * u + fy * v) + fx * 1.7) * Math.cos(2 * Math.PI * (fy * u - fx * v) + fy * 0.9);
    total += weight;
  }
  return 0.5 + 0.5 * sum / total;
}

export default {
  name: "panel",
  label: "Metal panels",
  params: {scale: 1, color2: "#0c0d0f", count: 2, vents: 0.35, rough: 0.35, wet: 0, bump: 3},
  /**
   * Near-pure function (allocates canvases). Metal plating; see the file comment.
   *
   * Args:
   *   size (number): canvas side in px
   *   base (string): plate colour
   *   params ({color2, count, vents, rough, wet}): seam colour, plates per side, share of plates with a vent (0..1),
   *     plate roughness, share of the floor under standing water (0 = dry, 1 = flooded)
   *
   * Returns:
   *   {color, roughness, height: HTMLCanvasElement}
   *
   * Examples:
   *   >>> // paint({size: 1024, base: "#3a3f46", params: {color2: "#0c0d0f", count: 2, vents: 0.35, rough: 0.35, wet: 0.8}}) -> 4 plates, one vented, glossy patches
   */
  paint({size, base, params}) {
    const color = makeCanvas(size), roughness = makeCanvas(size), height = makeCanvas(size);
    const [c, r, h] = [color, roughness, height].map(canvas => canvas.getContext("2d"));
    const plate = size / params.count, seam = SEAM * plate, grey = value => `rgb(${value * 255}, ${value * 255}, ${value * 255})`;
    for (const ctx of [c, r, h]) { ctx.fillStyle = ctx === c ? params.color2 : ctx === r ? grey(SEAM_ROUGHNESS) : "#000"; ctx.fillRect(0, 0, size, size); }
    for (let y = 0; y < params.count; y++) {
      for (let x = 0; x < params.count; x++) {
        const left = x * plate + seam / 2, top = y * plate + seam / 2, inner = plate - seam, shade = (plateHash(x, y) - 0.5) * PLATE_TONE;
        c.fillStyle = base; c.fillRect(left, top, inner, inner);
        c.fillStyle = shade > 0 ? `rgba(255, 255, 255, ${shade})` : `rgba(0, 0, 0, ${-shade})`; c.fillRect(left, top, inner, inner);
        r.fillStyle = grey(params.rough); r.fillRect(left, top, inner, inner);
        h.fillStyle = PLATE_HEIGHT; h.fillRect(left, top, inner, inner);
        for (const [bx, by] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const cx = left + (bx ? inner - BOLT_INSET * plate : BOLT_INSET * plate), cy = top + (by ? inner - BOLT_INSET * plate : BOLT_INSET * plate);
          for (const [ctx, fill] of [[c, BOLT_SHINE], [h, "#fff"]]) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(cx, cy, BOLT * plate, 0, 2 * Math.PI); ctx.fill(); }
        }
        if (plateHash(y + 11, x + 5) < params.vents) {  // a grille of horizontal slots in the middle of the plate
          const ventW = inner * VENT.width, slot = inner * VENT.slot, gap = inner * VENT.gap, vx = left + (inner - ventW) / 2, vy = top + inner * VENT.top;
          for (let i = 0; i < VENT.slots; i++) {
            for (const [ctx, fill] of [[c, params.color2], [r, grey(SEAM_ROUGHNESS)], [h, "#000"]]) { ctx.fillStyle = fill; ctx.fillRect(vx, vy + i * (slot + gap), ventW, slot); }
          }
        }
      }
    }
    if (params.wet > 0) {  // puddles: where the noise is above the dry share the roughness falls towards a mirror
      const data = r.getImageData(0, 0, size, size), pixels = data.data;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = (y * size + x) * 4, puddle = Math.min(1, Math.max(0, (tileNoise(x / size, y / size) - (1 - params.wet)) * PUDDLE_EDGE));
          const value = pixels[i] * (1 - puddle * PUDDLE_GLOSS);
          pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
        }
      }
      r.putImageData(data, 0, 0);
    }
    return {color, roughness, height};
  },
};
