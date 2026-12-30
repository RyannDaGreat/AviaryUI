/**
 * The bare first-person arm, as a voxel model in the game's pixel-art style: a sleeve with a cuff, a wrist, and a closed fist with a
 * thumb, finger rows and a knuckle ridge. Each voxel is one small cube with its own colour (a little noise, so it reads as pixels, not
 * a flat slab); only faces that are open to the air exist, and each face takes the item shade (itemmesh.js FACE_SHADE), so the top is
 * light and the underside dark like every other held model.
 *
 * Grid: x to the right (the thumb side is x = 0), y up, z from the fist (z = 0) back to the shoulder end. One cell is `voxel` blocks.
 * The arm is 4 cells thick, its sleeve 6.
 */
import * as THREE from "three";
import {FACE_SHADE} from "./itemmesh.js";

/** The sleeve of a player with no chest piece: the penguin's navy tunic (a lighter navy than its flipper, which would read as black in the hand). Not approved by owner. */
const TUNIC = "#2f3a58";

/**
 * Pure function. The sleeve of a player who wears no chest piece: a navy tunic sleeve, its cuff in the player's own colour (the penguin's scarf and cap).
 *
 * @param {string} playerColor - "#rrggbb"
 * @returns {{c1: string, c2: string}}
 *
 * @example defaultSleeve("#d04040") // {c1: "#2f3a58", c2: "#d04040"}
 */
export const defaultSleeve = playerColor => ({c1: TUNIC, c2: playerColor});

/** The colour of a bare hand (linear rgb, before the face shade). */
export const SKIN = [0.78, 0.5, 0.36];
/** Cells across the sleeve and across the arm inside it. */
export const SLEEVE_CELLS = 6, ARM_CELLS = 4;
/** Cells (from the fist backward): fingers, back of the hand, wrist, cuff. The sleeve fills the rest of the arm. */
const FINGER_DEPTH = 2, HAND_DEPTH = 3, WRIST_DEPTH = 2, CUFF_DEPTH = 1;
/** The whole arm is this many cells long (fist to shoulder end). */
export const ARM_LENGTH_CELLS = 14;
/** A voxel's colour is scaled by 1 plus or minus this much, by a fixed hash of its place (pixel-art grain). */
const GRAIN = 0.08;
/** Shade of every other finger (the gaps between fingers), of the knuckle row (lit from above), of the wrist (in the sleeve's shadow). */
const FINGER_GAP = 0.62, KNUCKLE_LIGHT = 1.15, WRIST_SHADOW = 0.82, FINGERTIP_SHADE = 0.88;
/** A fold in the sleeve every this many cells is darker by this much; the sleeve also darkens toward the shoulder end by this much overall. */
const FOLD_EVERY = 4, FOLD_SHADE = 0.9, SLEEVE_FADE = 0.2;

/**
 * Pure function. A fixed pseudo-random number 0..1 from a cell's place (no state, the same every call).
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {number} 0..1
 *
 * @example hash3(1, 2, 3) === hash3(1, 2, 3) // true
 * @example hash3(0, 0, 0) // 0
 * @example hash3(5, 7, 9) < 1 // true
 */
export function hash3(x, y, z) {
  const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return h - Math.floor(h);
}

/**
 * Pure function. An sRGB hex colour as linear rgb (what the materials use).
 *
 * @param {string} hex - "#rrggbb"
 * @returns {number[]} [r, g, b], 0..1 linear
 *
 * @example linearOf("#ffffff") // [1, 1, 1]
 */
export function linearOf(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

/**
 * Pure function. The cells of the arm: {x, y, z, rgb} with rgb linear, before the face shade. With a sleeve the arm inside it is hidden
 * except the wrist and the hand; without one the bare arm runs the whole length.
 *
 * @param {{c1: string, c2: string|null}|null} sleeve - sleeve colour and cuff colour (the sleeve colour again when null); null for a bare arm
 * @returns {{x: number, y: number, z: number, rgb: number[]}[]}
 *
 * @example armCells(null).length // 4 * 4 * 24 minus the curled fingers, plus the thumb
 * @example armCells({c1: "#2f3a58", c2: "#d04040"}).some(c => c.z === 7 && c.x === 0) // true (the cuff is wider than the arm)
 */
export function armCells(sleeve) {
  const cells = [], skin = SKIN, put = (x, y, z, rgb, tone = 1) => {
    const grain = 1 + (hash3(x, y, z) * 2 - 1) * GRAIN, k = tone * grain;
    cells.push({x, y, z, rgb: rgb.map(v => v * k)});
  };
  const inner = [...Array(ARM_CELLS).keys()].map(i => i + 1); // the arm's cells across, centred in the sleeve
  const wristFrom = FINGER_DEPTH + HAND_DEPTH, cuffFrom = wristFrom + WRIST_DEPTH, sleeveFrom = cuffFrom + CUFF_DEPTH;
  for (let z = 0; z < ARM_LENGTH_CELLS; z++) {
    if (z < FINGER_DEPTH + HAND_DEPTH) { // the fist: the fingers curl down in front of the knuckle ridge
      const fingers = z < FINGER_DEPTH, top = fingers ? 3 : 4;
      for (const x of inner) for (let y = 1; y <= top; y++) {
        const gap = fingers && y === top && x % 2 === 0 ? FINGER_GAP : 1, knuckle = z === FINGER_DEPTH && y === top ? KNUCKLE_LIGHT : 1, tip = z === 0 ? FINGERTIP_SHADE : 1;
        put(x, y, z, skin, gap * knuckle * tip);
      }
      if (z <= FINGER_DEPTH + 1) for (const y of [2, 3]) put(0, y, z, skin, y === 3 ? KNUCKLE_LIGHT : 1); // the thumb along the near side of the fist
    } else if (!sleeve || z < cuffFrom) { // the wrist, or the whole bare arm
      for (const x of inner) for (const y of inner) put(x, y, z, skin, sleeve ? WRIST_SHADOW : 1);
    } else {
      const cuff = z < sleeveFrom, rgb = linearOf(cuff ? sleeve.c2 ?? sleeve.c1 : sleeve.c1);
      const fade = 1 - SLEEVE_FADE * (z - sleeveFrom) / (ARM_LENGTH_CELLS - sleeveFrom), fold = (z - sleeveFrom) % FOLD_EVERY === FOLD_EVERY - 1 ? FOLD_SHADE : 1;
      for (let x = 0; x < SLEEVE_CELLS; x++) for (let y = 0; y < SLEEVE_CELLS; y++) put(x, y, z, rgb, cuff ? 1 : fade * fold);
    }
  }
  return cells;
}

/** The six neighbours of a cell in face order +x -x +y -y +z -z (FACE_SHADE order), each with the four corners of its face (unit cube, counter-clockwise seen from outside). */
const FACES = [
  {n: [1, 0, 0], q: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]},
  {n: [-1, 0, 0], q: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]},
  {n: [0, 1, 0], q: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]},
  {n: [0, -1, 0], q: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]},
  {n: [0, 0, 1], q: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]},
  {n: [0, 0, -1], q: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]},
];

/**
 * Pure function. Builds the arm's geometry (vertex colours, open faces only) with the shoulder end at the origin and the fist reaching
 * forward along -z; the arm is centred on x and y.
 *
 * @param {{x: number, y: number, z: number, rgb: number[]}[]} cells - from armCells
 * @param {number} voxel - blocks per cell
 * @returns {THREE.BufferGeometry} position, color and index
 *
 * @example const g = armGeometry(armCells(null), 0.03); g.getAttribute("position").count % 4 // 0 (whole quads)
 */
export function armGeometry(cells, voxel) {
  const at = new Set(cells.map(c => `${c.x},${c.y},${c.z}`)), pos = [], col = [], idx = [];
  const centre = SLEEVE_CELLS / 2, last = ARM_LENGTH_CELLS;
  for (const c of cells) FACES.forEach(({n, q}, f) => {
    if (at.has(`${c.x + n[0]},${c.y + n[1]},${c.z + n[2]}`)) return;
    const base = pos.length / 3;
    for (const [a, b, d] of q) {
      pos.push((c.x + a - centre) * voxel, (c.y + b - centre) * voxel, -(last - (c.z + d)) * voxel);
      col.push(c.rgb[0] * FACE_SHADE[f], c.rgb[1] * FACE_SHADE[f], c.rgb[2] * FACE_SHADE[f]);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
