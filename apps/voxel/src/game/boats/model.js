/**
 * The rowboat model, built from voxels: a grid of 0.1 block cubes (a flat floor, planked sides with a pointed stepped bow and a square stern, a keel, two thwarts,
 * oarlocks and a painted stripe), covered by disjoint boxes (voxels.js) that wear painted wood skins (skins/), plus two oars on the oarlocks. The boxes never overlap,
 * so no two faces of the model share a plane over the same area (no z-fighting); the inner and outer face of a side are one voxel apart.
 * The boat group is turned by the boat's heading; the hull inside it bobs and rolls with the water; each oar is a pivot that sweeps and lifts.
 * The model is its own object (not a vignette prop) so a boat is the same thing whether found, built or rowed.
 *
 * Frame of the model: forward is -z (the bow), +x is the right-hand side, y is up from the water surface at the boat's middle.
 * Grid: cell (column, layer, row): the column counts from the middle to the right, the row from the bow, the layer from the floor (layer 0 is the floor, layer -1 the keel).
 */
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {levelMaterial} from "../shaders/mob.js";
import {skinGeometry, registerSkins} from "../skins/index.js";
import {HULL, OAR_REST_SWEEP, OAR_REST_LIFT} from "./rowing.js";
import {SEAT_Z, SEAT_LOCAL, SEAT_EYE} from "./seat.js";
import {greedyBoxes} from "./voxels.js";

export {SEAT_EYE};

/** Side of one voxel (blocks), and the height of the underside of the floor layer under the water surface (the hull floats a little in the water). */
export const VOXEL = 0.1, FLOOR_DRAFT = 0.08;
/** Hull size in voxels (HULL, rowing.js, in blocks): columns across (odd, so one column is the middle) and rows along. */
export const COLUMNS = Math.round(HULL.width / VOXEL), ROWS = Math.round(HULL.length / VOXEL);
/** Layers of the sides above the floor layer: the gunwale's top layer amidships, one higher over the bow, two higher at the stem; the layer of the painted stripe; the oarlock sits on the gunwale. */
const SIDE_TOP = 4, BOW_SHEER_ROWS = 6, STEM_TOP = 6, STRIPE_LAYER = 3, LOCK_LAYER = SIDE_TOP + 1;
/** The thwarts: their layer, and the first row and number of rows of the rowing thwart (its middle is SEAT_Z) and of the one forward of it. */
const THWART_LAYER = 3, ROW_THWART = {first: 14, rows: 3}, BOW_THWART = {first: 5, rows: 3};
/** The row of the oarlocks (the oar pivots at its middle), and the rows the keel runs over (it stops short of the bow and the stern). */
const LOCK_ROW = 14, KEEL_ROWS = [2, ROWS - 2];

/** Colour of what a voxel is made of (the skin spec below paints the wood), by label. */
const HEX = {plank: "#7a5230", stripe: "#3f6e8c", deck: "#9a7244", thwart: "#a47846", keel: "#4e3220", lock: "#5c5c64", oar: "#c8b080", blade: "#e0cfa0"};
/** Oar: total length, length inside the boat (the handle), blade size (length, width, thickness), shaft thickness. */
const OAR_LENGTH = 2.0, OAR_INSIDE = 0.55, BLADE = [0.5, 0.2, 0.04], SHAFT = 0.05;

// Skins (skins/index.js): wood with a plank seam under every board, floorboards along the hull, pale end-grain on the thwarts, dark metal for the oarlocks.
const SEAM = {band: "bottom", rows: 1, c: -0.05};
registerSkins({
  rowboat: {
    coat: "wood", amount: 1.5, rules: false,
    parts: {
      plank: {marks: [SEAM]}, stripe: {marks: [SEAM], amount: 0.8}, deck: {marks: [{stripes: -0.05, period: 3, width: 1, axis: "x"}]},
      thwart: {marks: [{stripes: -0.04, period: 4, width: 1, axis: "x"}]}, keel: {amount: 1}, lock: {coat: "metal"}, oar: {amount: 1}, blade: {marks: [{stripes: -0.05, period: 3, width: 1, axis: "x"}]},
    },
  },
});

/**
 * Pure function. How many cells wide the hull is at a row: a point at the stem, widening by one cell each side every second row to the full width.
 *
 * @param {number} row - from the bow, 0..ROWS-1
 * @returns {number} cells across (odd)
 *
 * @example rowWidth(0) // 1: the stem
 * @example rowWidth(3) // 5
 * @example rowWidth(12) // 11: the full width
 */
export const rowWidth = row => Math.min(COLUMNS, 2 * Math.ceil(row / 2) + 1);

/**
 * Pure function. Whether a footprint cell exists: the column counts from the middle (negative to the left), the row from the bow.
 * @example inFootprint(0, 0) // true
 * @example inFootprint(1, 0) // false: the stem is one cell wide
 * @example inFootprint(5, 12) // true
 */
export const inFootprint = (column, row) => row >= 0 && row < ROWS && Math.abs(column) <= (rowWidth(row) - 1) / 2;

/**
 * Pure function. The top layer of the side at a row: SIDE_TOP, one higher over the bow (the sheer rises), STEM_TOP at the stem.
 * @example sideTop(10) // 4
 * @example sideTop(2) // 5
 * @example sideTop(0) // 6
 */
export const sideTop = row => row === 0 ? STEM_TOP : row < BOW_SHEER_ROWS ? SIDE_TOP + 1 : SIDE_TOP;

/**
 * Pure function. Every voxel of the rowboat: the floor, the sides (the footprint cells that have an empty neighbour), the painted stripe, the keel, the thwarts and the oarlocks.
 *
 * @returns {Array<{at: number[], label: string}>} `at` is [column, layer, row]
 *
 * @example rowboatCells().filter(c => c.label === "lock").length // 2: one oarlock each side
 * @example rowboatCells().some(c => c.at[0] === 0 && c.at[1] === 0 && c.at[2] === 12) // true: the floor under the middle
 */
export function rowboatCells() {
  const cells = [], columns = Array.from({length: COLUMNS}, (_, i) => i - (COLUMNS - 1) / 2);
  const wall = (c, r) => inFootprint(c, r) && !(inFootprint(c - 1, r) && inFootprint(c + 1, r) && inFootprint(c, r - 1) && inFootprint(c, r + 1));
  for (let row = 0; row < ROWS; row++) for (const c of columns) {
    if (!inFootprint(c, row)) continue;
    cells.push({at: [c, 0, row], label: "deck"});
    if (wall(c, row)) for (let layer = 1; layer <= sideTop(row); layer++) cells.push({at: [c, layer, row], label: layer === STRIPE_LAYER ? "stripe" : "plank"});
    for (const {first, rows} of [ROW_THWART, BOW_THWART]) if (!wall(c, row) && row >= first && row < first + rows) cells.push({at: [c, THWART_LAYER, row], label: "thwart"});
  }
  for (let row = KEEL_ROWS[0]; row < KEEL_ROWS[1]; row++) cells.push({at: [0, -1, row], label: "keel"});
  for (const c of [-(COLUMNS - 1) / 2, (COLUMNS - 1) / 2]) cells.push({at: [c, LOCK_LAYER, LOCK_ROW], label: "lock"});
  return cells;
}

/**
 * Pure function. Where a box of cells is in the model frame: its centre and size in blocks. The column 0 is centred on x 0, the rows start at the bow end of the hull,
 * layer 0 reaches FLOOR_DRAFT under the water surface.
 *
 * @param {{lo: number[], hi: number[]}} box - [column, layer, row], `hi` one past the last cell (greedyBoxes)
 * @returns {{centre: number[], size: number[]}}
 *
 * @example boxPlace({lo: [0, 0, 0], hi: [1, 1, 1]}) // {centre: [0, -0.03, -1.25], size: [0.1, 0.1, 0.1]}: the stem's floor cell
 */
export function boxPlace({lo, hi}) {
  const edge = (cell, axis) => axis === 0 ? (cell - 0.5) * VOXEL : axis === 1 ? -FLOOR_DRAFT + cell * VOXEL : -HULL.length / 2 + cell * VOXEL;
  const a = lo.map((v, k) => edge(v, k)), b = hi.map((v, k) => edge(v, k));
  return {centre: a.map((v, k) => +((v + b[k]) / 2).toFixed(4)), size: a.map((v, k) => +(b[k] - v).toFixed(4))};
}

/** The merged hull geometry, built once and shared by every boat (userData.shared: `disposeRowboat` leaves it). */
let hullGeometry = null;

/**
 * Command (builds and caches on first use; paints into the skin atlas). The hull as one geometry: the skinned boxes, merged.
 * @returns {THREE.BufferGeometry} shared, never dispose
 */
function sharedHull() {
  if (hullGeometry) return hullGeometry;
  const parts = greedyBoxes(rowboatCells()).map(box => {
    const {centre, size} = boxPlace(box);
    return skinGeometry(null, {kind: "rowboat", part: box.label, size, hex: HEX[box.label]}).clone().translate(...centre);
  });
  hullGeometry = mergeGeometries(parts);
  hullGeometry.userData.shared = true;
  for (const g of parts) g.dispose();
  return hullGeometry;
}

/** Command. A skinned box mesh on a parent at an offset. */
function box(parent, size, label, offset, material) {
  const mesh = new THREE.Mesh(skinGeometry(null, {kind: "rowboat", part: label, size, hex: HEX[label]}), material);
  mesh.position.set(...offset);
  parent.add(mesh);
  return mesh;
}

/**
 * Command. Builds one rowboat.
 *
 * @returns {{group: THREE.Group, hull: THREE.Group, oars: {left: THREE.Group, right: THREE.Group}, seat: THREE.Object3D, lit: THREE.ShaderMaterial}}
 *   group: placed at the water surface under the boat's middle, turned by the heading; hull: bobs and rolls inside it; oars: pivots, rotation.y sweeps
 *   (positive swings the blade toward the stern), rotation.z lifts the blade; seat: the rider's seat surface (a child of the hull)
 */
export function buildRowboat() {
  const lit = levelMaterial(), group = new THREE.Group(), hull = new THREE.Group();
  group.add(hull);
  hull.add(new THREE.Mesh(sharedHull(), lit));
  const seat = new THREE.Object3D();
  seat.position.set(...SEAT_LOCAL);
  hull.add(seat);
  const lockY = boxPlace({lo: [0, LOCK_LAYER, 0], hi: [1, LOCK_LAYER + 1, 1]}).centre[1], lockZ = boxPlace({lo: [0, 0, LOCK_ROW], hi: [1, 1, LOCK_ROW + 1]}).centre[2];
  const lockX = (COLUMNS - 1) / 2 * VOXEL, oars = {};
  for (const [name, side] of [["left", -1], ["right", 1]]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * lockX, lockY, lockZ);
    box(pivot, [OAR_LENGTH, SHAFT, SHAFT], "oar", [side * (OAR_LENGTH / 2 - OAR_INSIDE), 0, 0], lit);
    box(pivot, [BLADE[0], BLADE[2], BLADE[1]], "blade", [side * (OAR_LENGTH - OAR_INSIDE - BLADE[0] / 2), 0, 0], lit);
    hull.add(pivot);
    oars[name] = pivot;
  }
  return {group, hull, oars, seat, lit};
}

/**
 * Command. Frees what one boat owns: its material and any geometry that is not shared (the skinned geometries are shared by every boat and stay).
 * @param {{group: THREE.Group, lit: THREE.ShaderMaterial}} part - from buildRowboat
 */
export function disposeRowboat(part) {
  part.group.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
  part.lit.dispose();
}

/**
 * Pure function. Where the seat surface is, relative to the middle of the hull, for a heading.
 *
 * @param {number} yaw - heading in radians (0 faces -z, positive turns left)
 * @returns {number[]} [dx, dy, dz] in blocks
 *
 * @example seatOffset(0) // [0, 0.32, 0.25]: the seat is 0.25 toward the stern (+z when the bow faces -z)
 * @example seatOffset(Math.PI / 2) // [0.25, 0.32, ~0]: the bow faces -x, so the stern is toward +x
 */
export const seatOffset = yaw => [Math.sin(yaw) * SEAT_Z, SEAT_LOCAL[1], Math.cos(yaw) * SEAT_Z];

/**
 * Command. Puts both oars of a model at rest (shipped, angled aft, blades up). Mutates the oar pivots.
 *
 * @param {{left: THREE.Group, right: THREE.Group}} oars - from buildRowboat
 */
export function restOars(oars) {
  for (const [name, side] of [["left", -1], ["right", 1]]) {
    oars[name].rotation.y = -side * OAR_REST_SWEEP;
    oars[name].rotation.z = side * OAR_REST_LIFT;
  }
}
