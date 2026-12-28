/**
 * Voxel models of the arsenal weapons: each is a list of coloured boxes on the 16-unit grid of an item icon (x from the back to the muzzle,
 * y from the top down, z across the gun, centred), built into one mesh for the hand and the avatars (arsenal/gunsmith.js `buildBoxes`). The item icon is the same boxes seen
 * from the side, so the icon and the model always match.
 */
import {hex, darken} from "../textures/color.js";

/** Grid units per side of an item (one icon pixel). */
export const GRID = 16;
/** Empty pixels kept round an icon for the outline icons.js draws. */
const ICON_MARGIN = 1;
/** Icon shading of a box by how far back it sits (z): the back is drawn darker, so overlapping parts read apart. */
const ICON_BACK_SHADE = 0.25;

const WOOD = "#7a5230", WOOD_DARK = "#5a3a20", STEEL = "#8a8e98", STEEL_DARK = "#4a4e58", INK = "#2a2e36", BRASS = "#c8a040", GLOW = "#9ff5ff";

/** Boxes [x0, y0, z0, x1, y1, z1, colour] of each weapon and of the grenade. */
export const MODELS = {
  rivet_bow: [
    [0, 8, -1, 3, 12, 1, WOOD_DARK], [1, 8, -1, 11, 10, 1, WOOD], [5, 10, -1, 7, 13, 1, WOOD_DARK], [6, 7, -1, 14, 8, 1, STEEL],
    [2, 6, -2, 4, 8, 2, STEEL], [13, 7, -6, 14, 9, 6, STEEL_DARK], [12, 7, -7.5, 13, 9, -5.5, STEEL_DARK], [12, 7, 5.5, 13, 9, 7.5, STEEL_DARK],
    [9, 7, -5.5, 10, 7.6, 5.5, "#e8e0c8"], [5, 6, -0.5, 15.5, 7, 0.5, "#c4c8cc"], [5, 5, -0.4, 7, 6, 0.4, "#c84a3a"],
  ],
  seeker_tube: [
    [2, 6, -2, 15, 10, 2, "#5a6a7a"], [14, 5.5, -2.5, 16, 10.5, 2.5, "#ff8a3a"], [0, 5.5, -2.5, 2, 10.5, 2.5, "#3a4048"],
    [6, 4, -1, 9, 6, 1, INK], [8.6, 4.5, -0.6, 9.1, 5.5, 0.6, GLOW], [5, 10, -1, 7, 13, 1, INK], [10, 10, -1, 12, 12, 1, INK], [12, 5, -0.5, 13, 6, 0.5, "#ff4a3a"],
  ],
  skip_mortar: [
    [4, 5, -3, 14, 11, 3, "#4a5a3a"], [13, 4.5, -3.5, 15, 11.5, 3.5, "#e8c93e"], [1, 6, -2, 4, 10, 2, "#2a2e26"],
    [5, 11, -1, 7, 14, 1, "#2a2e26"], [9, 11, -1, 11, 13, 1, "#2a2e26"], [6, 3, -0.5, 8, 5, 0.5, STEEL],
  ],
  glint_beam: [
    [3, 5, -1.5, 11, 9, 1.5, "#e8ecf0"], [11, 5.5, -1.2, 14, 8.5, 1.2, "#3a8aa0"], [14, 6, -0.8, 15, 8, 0.8, GLOW],
    [7, 4, -2, 9, 5, 2, "#3a8aa0"], [4, 9, -1.2, 7, 14, 1.2, "#3a3e48"], [3, 6, -1.6, 4.5, 8, 1.6, GLOW],
  ],
  volt_lance: [
    [2, 6, -1.5, 12, 9, 1.5, "#2a3a5a"], [5, 5, -2, 5.8, 10, 2, "#c88a3a"], [7, 5, -2, 7.8, 10, 2, "#c88a3a"], [9, 5, -2, 9.8, 10, 2, "#c88a3a"],
    [11, 5, -2, 11.8, 10, 2, "#c88a3a"], [12, 6.8, -0.7, 16, 8.2, 0.7, "#9aa4b4"], [0, 7, -1, 3, 11, 1, "#1e2a40"], [4, 9, -1, 6, 13, 1, "#1e2a40"],
    [3, 7.2, -1.6, 12, 7.8, 1.6, GLOW],
  ],
  asteroid_laser: [
    [2, 6, -1.5, 12, 9, 1.5, "#4a4260"], [11, 6.4, -1, 15, 8.6, 1, "#6a5f82"], [15, 6.8, -0.6, 16, 8.2, 0.6, "#ff9a4a"], [0, 7, -1, 3, 11, 1, "#3a3450"],
    [4, 9, -1, 6, 13, 1, "#3a3450"], [5, 5, -2, 6, 10, 2, "#ff9a4a"], [8, 5, -2, 9, 10, 2, "#ff9a4a"], [3, 7.2, -1.6, 12, 7.8, 1.6, "#ffc47a"],
  ],
  heave_gauntlet: [
    [0, 5, -3, 9, 11, 3, "#6a6e78"], [9, 4, -3.5, 12, 12, 3.5, BRASS], [12, 5, -3, 15, 11, -1.2, STEEL_DARK], [12, 5, -0.9, 15.5, 11, 0.9, STEEL_DARK],
    [12, 5, 1.2, 15, 11, 3, STEEL_DARK], [10, 3, -1, 11, 4, 1, "#7ad8ff"], [2, 4, -2, 7, 5, 2, STEEL],
  ],
  burst_grenade: [
    [5, 5, -3, 11, 12, 3, "#4a5a3a"], [5, 8, -3.2, 11, 9, 3.2, "#e8c93e"], [7, 3, -1, 9, 5, 1, STEEL], [9, 3, -0.5, 10, 9, 0.5, STEEL], [6, 2, -1, 7, 3, 1, "#c4c8cc"],
  ],
  // a dark casing dripping green jelly, with the pin on top
  sticky_grenade: [
    [5, 5, -3, 11, 12, 3, "#3a4a4a"], [4.5, 6, -3.4, 11.5, 9, 3.4, "#7ad8a0"], [5.5, 9, -3.4, 7, 13, 3.4, "#7ad8a0"], [9, 9, -3.4, 10.5, 11, 3.4, "#7ad8a0"],
    [7, 3, -1, 9, 5, 1, STEEL], [9, 3, -0.5, 10, 8, 0.5, STEEL], [6, 2, -1, 7, 3, 1, "#c4c8cc"],
  ],
  // a round rubber ball with a white band and a short fuse cap
  bouncy_grenade: [
    [6, 4, -2, 10, 5, 2, "#e8704a"], [5, 5, -3, 11, 11, 3, "#e8704a"], [6, 11, -2, 10, 12, 2, "#e8704a"], [5, 7.5, -3.2, 11, 8.5, 3.2, "#f4efe0"],
    [7, 2, -1, 9, 4, 1, "#3a4048"], [9, 2, -0.5, 10, 5, 0.5, STEEL],
  ],
};

/**
 * Pure function. The sight line of a model, in the format of sights.js `sightLine`: the top of the highest box, and the back and front ends.
 * @example modelSight([[1, 6, -1, 12, 9, 1, "#000"], [0, 8, -1, 3, 12, 1, "#000"]]) // {top: 6, rear: 0, front: 12}
 */
export function modelSight(boxes) {
  return {top: Math.min(...boxes.map(b => b[1])), rear: Math.min(...boxes.map(b => b[0])), front: Math.max(...boxes.map(b => b[3]))};
}

/** Where each weapon's shot leaves (grid x, y); the grenade has none. */
const MUZZLES = {rivet_bow: [15.5, 6.5], seeker_tube: [16, 8], skip_mortar: [15, 8], glint_beam: [15, 7], volt_lance: [16, 7.5], asteroid_laser: [16, 7.5], heave_gauntlet: [15.5, 8]};

/**
 * The moving parts of the weapons (box indices into MODELS, `extra` boxes added first), and their reload rigs (arsenal/rig.js): the bow's
 * string is cranked back and a bolt laid on; a rocket or a mortar shell slides into the back of its tube; the beam and the lance swap a
 * power cell; the lance's glow strip brightens while it charges (`glow`). `hold` turns the weapon while it reloads (see gunsmith.js RIGGING).
 */
const RIGGING = {
  rivet_bow: {parts: {string: [8], bolt: [9, 10]}, rig: {hold: {pos: [0, 0.02, 0.02], rot: [-35, 0, 40]}, kind: "bow", snap: 3}, carry: [[0, -0.5, -0.5, 10.5, 0.5, 0.5, "#c4c8cc"], [0, -1.5, -0.4, 2, -0.5, 0.4, "#c84a3a"]]},
  seeker_tube: {rig: {hold: {pos: [0.06, 0.2, 0.02], rot: [50, -50, 0]}, kind: "tube", in: 0.5, axis: 8, length: 7}, carry: [[0, -1.2, -1.2, 6, 1.2, 1.2, "#5a6a7a"], [6, -0.8, -0.8, 7.5, 0.8, 0.8, "#ff4a3a"]]},
  skip_mortar: {rig: {hold: {pos: [0.06, 0.2, 0.02], rot: [50, -50, 0]}, kind: "tube", in: 0.5, axis: 8, length: 5}, carry: [[0, -1.8, -1.8, 4, 1.8, 1.8, "#4a5a3a"], [4, -1, -1, 5, 1, 1, "#e8c93e"]]},
  glint_beam: {parts: {cell: [5], glow: [2]}, rig: {hold: {pos: [0, 0.2, -0.08], rot: [50, -10, -50]}, kind: "cell", out: 0.15, in: 0.65}},
  volt_lance: {extra: [[5, 9, -1.1, 7, 10.2, 1.1, GLOW]], parts: {glow: [8], cell: [9]}, rig: {hold: {pos: [0, 0.2, -0.08], rot: [50, 0, -50]}, kind: "cell", out: 0.15, in: 0.65}},
  asteroid_laser: {extra: [[5, 9, -1.1, 7, 10.2, 1.1, GLOW]], parts: {glow: [7], cell: [8]}, rig: {hold: {pos: [0, 0.2, -0.08], rot: [50, 0, -50]}, kind: "cell", out: 0.15, in: 0.65}},
};

/** The weapons as gun models (arsenal/gunsmith.js format): boxes, muzzle, no case port, the sight on the top of the highest box, rigging. */
export const ARSENAL_GUNS = Object.fromEntries(Object.entries(MODELS).map(([k, base]) => {
  const r = RIGGING[k], boxes = [...base, ...(r?.extra ?? [])];
  return [k, {boxes, muzzle: MUZZLES[k] ?? null, port: null, sight: modelSight(base).top, parts: r?.parts ?? {}, pivots: {}, rig: r?.rig ?? null, after: null, carry: r?.carry ?? null}];
}));

/**
 * Command. Paints a model's side view into a 16 x 16 icon pixmap: back boxes first and darker, front boxes over them.
 *
 * @param {object} p - icons.js pixmap (`set(x, y, rgb)`)
 * @param {string} key - MODELS key
 */
export function paintModel(p, key) {
  const boxes = [...MODELS[key]].sort((a, b) => (a[2] + a[5]) - (b[2] + b[5]));
  const zs = boxes.map(b => (b[2] + b[5]) / 2), zMin = Math.min(...zs), zMax = Math.max(...zs);
  for (const [x0, y0, z0, x1, y1, z1, color] of boxes) {
    const back = zMax > zMin ? (zMax - (z0 + z1) / 2) / (zMax - zMin) : 0, c = darken(hex(color), back * ICON_BACK_SHADE);
    const px = v => ICON_MARGIN + v * (GRID - 2 * ICON_MARGIN) / GRID;  // squeezed inside the margin, so icons.js has room for the outline
    for (let y = Math.floor(px(y0)); y < Math.ceil(px(y1)); y++) for (let x = Math.floor(px(x0)); x < Math.ceil(px(x1)); x++) p.set(x, y, c);
  }
}
