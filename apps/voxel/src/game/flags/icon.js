/**
 * Item icons of the flags: the design shrunk onto a pole, on the 16 x 16 icon grid (icons.js draws the outline round it).
 */
import {FLAG_DESIGNS, FLAG_INDEX, rgbOf} from "./designs.js";

/** Icon layout: pole column, first cloth column, widest cloth (px), cloth top row, pole and cap colours. */
const POLE_X = 2, CLOTH_X = 3, CLOTH_MAX_W = 12, CLOTH_MAX_H = 9, CLOTH_Y = 2, ICON_ROWS = 16;
const POLE_RGB = [152, 160, 172], CAP_RGB = [201, 162, 74];

/**
 * Pure function. The cloth size on the icon (px) for a design: as wide as fits, the height from the proportions.
 *
 * @example iconCloth({w: 30, h: 20}) // [12, 8]
 * @example iconCloth({w: 44, h: 32}) // [12, 9] (Norway: taller than 8 px, capped at 9)
 */
export const iconCloth = design => [CLOTH_MAX_W, Math.min(CLOTH_MAX_H, Math.round(CLOTH_MAX_W * design.h / design.w))];

/**
 * Command. Paints a flag item's icon into a 16 x 16 pixmap: a steel pole with a brass cap, the cloth sampled from the design.
 *
 * @param {{set: Function}} p - Pixmap (textures/core.js)
 * @param {string} key - design key
 */
export function flagIcon(p, key) {
  const design = FLAG_DESIGNS[FLAG_INDEX[key]];
  if (!design) throw new Error(`flags: no flag design "${key}"`);
  const [cw, ch] = iconCloth(design);
  for (let y = 1; y < ICON_ROWS; y++) p.set(POLE_X, y, POLE_RGB);
  p.set(POLE_X, 0, CAP_RGB);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const sx = Math.floor((i + 0.5) / cw * design.w), sy = Math.floor((j + 0.5) / ch * design.h);
    p.set(CLOTH_X + i, CLOTH_Y + j, rgbOf(design.paint(sx, sy, design.w, design.h)));
  }
}
