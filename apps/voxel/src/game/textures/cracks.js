/** Break-stage overlays drawn over a block while it is being mined. */
import {Pixmap, TILE_BYTES, hashString, makeRng} from "./core.js";

export const CRACK_STAGES = 10;

const CRACK_MAIN_ARMS = 7;
const CRACK_ARM_LENGTH = 14;
const CRACK_BRANCH_LENGTH = 5;
const CRACK_BRANCH_AT = [4, 8]; // path steps where a main arm sprouts a branch
const CRACK_FIRST_REACH = 4; // how far (steps) the first stage's crack already runs
const CRACK_REACH_STEP = 1.25; // steps of growth per stage
const CRACK_ALPHA_FIRST = 150;
const CRACK_ALPHA_STEP = 9;
const CRACK_THICK_FROM_STAGE = 6; // from here on, crack lines get a half-strength second pixel
const CRACK_INK = [28, 26, 38]; // a soft blue-black, never pure black

/**
 * Near-pure function (advances r). A crack path: a gently wandering line of pixel steps from (x, y) at angle ang.
 *
 * @returns {{x: number, y: number, order: number}[]} pixels with their distance along the crack (order)
 */
function crackPath(r, x, y, ang, length, first = 0) {
  const path = [];
  for (let s = 0; s < length; s++) {
    path.push({x: Math.round(x), y: Math.round(y), order: first + s});
    ang += (r() - 0.5) * 0.55; x += Math.cos(ang); y += Math.sin(ang);
  }
  return path;
}

/**
 * Command (allocates). Ten break-stage overlays: dark crack lines on a clear background, growing from the centre outward
 * and branching. Each stage contains all of the previous one. Lines wrap at the tile edge.
 *
 * @returns {Uint8Array} 10 * 16 * 16 * 4 RGBA bytes, stage 0 faint .. stage 9 heavy
 */
export function paintCracks() {
  const r = makeRng(hashString("cracks")), data = new Uint8Array(CRACK_STAGES * TILE_BYTES), arms = [];
  for (let a = 0; a < CRACK_MAIN_ARMS; a++) {
    const ang = a * 2 * Math.PI / CRACK_MAIN_ARMS + (r() - 0.5) * 0.5, born = a < 2 ? 0 : a - 1;
    const path = crackPath(r, 7.5, 7.5, ang, CRACK_ARM_LENGTH);
    arms.push({born, path});
    for (const at of CRACK_BRANCH_AT) {
      const from = path[at], side = r() < 0.5 ? -1 : 1;
      arms.push({born: born + 1, path: crackPath(r, from.x, from.y, ang + side * 0.9, CRACK_BRANCH_LENGTH, at)});
    }
  }
  for (let stage = 0; stage < CRACK_STAGES; stage++) {
    const t = new Pixmap(new Uint8ClampedArray(data.buffer, stage * TILE_BYTES, TILE_BYTES), true), reach = CRACK_FIRST_REACH + stage * CRACK_REACH_STEP;
    const alpha = CRACK_ALPHA_FIRST + stage * CRACK_ALPHA_STEP;
    for (const arm of arms) {
      if (arm.born > stage) continue;
      for (const p of arm.path) {
        if (p.order > reach) continue;
        t.set(p.x, p.y, CRACK_INK, alpha);
        if (stage >= CRACK_THICK_FROM_STAGE && p.order < reach - 2 && (p.order + p.x) % 2 === 0) t.set(p.x + 1, p.y, CRACK_INK, alpha * 0.55);
      }
    }
  }
  return data;
}
