/**
 * Blocks and tiles of the Utility Halls: bare grey concrete (wall, floor, oil-stained floor, painted lines, grooved ramp), numbered pillars,
 * rust, a sodium lamp, dusty cars, and the parts of the electrical station (insulators, coils, an arc). Grating, plates, bricks, pipes, rails,
 * ladders, signs and the fluorescent tubes are the game's own blocks.
 */
import {darken, lighten, mix} from "../../../textures/color.js";

const CONC = [132, 134, 138], CONC_DARK = [92, 94, 98], FLOOR = [118, 120, 121], OIL = [62, 64, 66], LINE = [224, 224, 214];
const ORANGE = [222, 112, 28], HAZARD_DARK = [34, 34, 36], RUST = [124, 62, 34], PLATE = [30, 34, 40];
const SODIUM = [255, 158, 52], PORCELAIN = [226, 224, 214], COPPER = [178, 98, 58], ARC = [150, 200, 255];
const CAR_COLOURS = [[122, 54, 48], [62, 78, 106], [80, 94, 86], [152, 148, 134]];
const N = 16;

/** Digit shapes: a 3 x 5 pixel font, one string of 15 characters per digit (rows top to bottom). */
const DIGITS = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"];
/** Pixels each digit pixel is drawn as, and where the digit starts on the plate. */
const DIGIT_SCALE = 2, DIGIT_X = 5, DIGIT_Y = 3;

/** Command. Registers the Utility Halls' blocks. */
export function utilityBlocks(def, own) {
  const conc = {...own, hardness: 3, sound: "stone"}, metal = {...own, hardness: 3, sound: "metal"};
  def("lvl_conc", "Grey Concrete", "lvl_conc", {...conc, color: "#84868a"});
  def("lvl_conc_dark", "Dark Concrete", "lvl_conc_dark", {...conc, color: "#5c5e62"});
  def("lvl_floor", "Concrete Floor", "lvl_floor", {...conc, color: "#767879"});
  def("lvl_oil", "Oil-Stained Floor", "lvl_oil", {...conc, color: "#3e4042"});
  def("lvl_line_x", "Painted Line", {top: "lvl_line_x", side: "lvl_floor"}, {...conc, color: "#767879"});
  def("lvl_line_z", "Painted Line", {top: "lvl_line_z", side: "lvl_floor"}, {...conc, color: "#767879"});
  def("lvl_ramp", "Ramp Concrete", {top: "lvl_ramp", side: "lvl_conc"}, {...conc, color: "#7a7c7e"});
  def("lvl_ramp_slab", "Ramp Concrete Slab", {top: "lvl_ramp", side: "lvl_conc"}, {...conc, shape: "box", opaque: false, boxes: [[0, 0, 0, 16, 8, 16]], color: "#7a7c7e"});
  def("lvl_pillar_stripe", "Hazard Stripes", "lvl_stripe", {...conc, color: "#8a6a30"});
  for (let d = 0; d < DIGITS.length; d++) def(`lvl_pillar_${d}`, "Numbered Pillar", `lvl_pillar_${d}`, {...conc, color: "#848688"});
  def("lvl_rust", "Rusted Steel", "lvl_rust", {...metal, color: "#7c3e22"});
  def("lvl_pipe_rust", "Rusted Pipe", "lvl_pipe_rust", {...metal, color: "#7a5a46"});
  def("lvl_sodium", "Sodium Lamp", "lvl_sodium", {...metal, hardness: 0.6, sound: "glass", color: "#ff9e34", light: 13});
  def("lvl_insulator", "Porcelain Insulator", "lvl_insulator", {...conc, sound: "glass", color: "#e2e0d6"});
  def("lvl_coil", "Copper Coil", "lvl_coil", {...metal, color: "#b2623a"});
  def("lvl_arc", "Arc", "lvl_arc", {...metal, hardness: 0.6, sound: "glass", color: "#96c8ff", light: 12});
  CAR_COLOURS.forEach((c, i) => def(`lvl_car_${i}`, "Abandoned Car", `lvl_car_${i}`, {...metal, color: `#${c.map(v => v.toString(16).padStart(2, "0")).join("")}`}));
  def("lvl_car_glass", "Dusty Car Window", "lvl_car_glass", {...own, hardness: 0.6, sound: "glass", color: "#1c2024"});
}

/** Command. Concrete: a base colour with fine grain, a few pores and darker streaks. */
function concrete(t, r, base, streaks) {
  t.each(() => { const n = (r() - 0.5) * 12; return [base[0] + n, base[1] + n, base[2] + n * 0.9]; });
  for (let i = 0; i < 9; i++) t.set(Math.floor(r() * N), Math.floor(r() * N), darken(base, 0.22));
  for (let i = 0; i < streaks; i++) { const x = Math.floor(r() * N); for (let y = 0; y < Math.floor(4 + r() * 10); y++) t.set(x, y, darken(base, 0.1)); }
}

/** Command. A wall concrete tile: form-tie holes at the corners of a poured panel, a seam along the bottom. */
function wall(t, r, base) {
  concrete(t, r, base, 4);
  for (const [x, y] of [[3, 4], [11, 4], [3, 12], [11, 12]]) t.set(x, y, darken(base, 0.4));
  for (let x = 0; x < N; x++) t.set(x, 15, darken(base, 0.25));
}

/** Command. A floor tile with a painted line along x (`along` x) or along z, two pixels wide through the middle. */
function lined(t, r, along) {
  concrete(t, r, FLOOR, 0);
  for (let i = 0; i < N; i++) for (let w = 7; w <= 8; w++) t.set(along === "x" ? i : w, along === "x" ? w : i, r() < 0.9 ? LINE : mix(LINE, FLOOR, 0.5));
}

/** Command. An oil-stained floor: dark ellipses over the floor grain, a bright rim on one. */
function oil(t, r) {
  concrete(t, r, FLOOR, 0);
  t.ellipse(7, 8, 7, 5.5, nd => mix(OIL, FLOOR, nd * nd * 0.8));
  t.ellipse(12, 3, 3.5, 2.5, nd => mix(OIL, FLOOR, nd * 0.7));
}

/** Command. A ramp tile: grooves across the run every three pixels so the surface reads as a ramp. */
function ramp(t, r) {
  concrete(t, r, [122, 124, 126], 0);
  for (let x = 0; x < N; x += 3) for (let y = 0; y < N; y++) t.set(x, y, darken([122, 124, 126], 0.3));
}

/** Command. Orange and black diagonal hazard stripes over the concrete. */
function stripes(t, r) {
  t.each((x, y) => ((x + y) % 8 < 4 ? ORANGE : HAZARD_DARK).map(v => v + (r() - 0.5) * 10));
}

/** Command. A pillar's number plate: concrete, a dark plate with an orange rim, a white digit. */
function numbered(t, r, digit) {
  wall(t, r, CONC);
  t.rect(1, 1, N - 2, N - 2, ORANGE);
  t.rect(2, 2, N - 4, N - 4, PLATE);
  DIGITS[digit].split("").forEach((bit, i) => {
    if (bit !== "1") return;
    t.rect(DIGIT_X + (i % 3) * DIGIT_SCALE, DIGIT_Y + Math.floor(i / 3) * DIGIT_SCALE, DIGIT_SCALE, DIGIT_SCALE, LINE);
  });
}

/** Command. Rusted steel: dark red-brown plate with orange blooms and a seam of rivets. */
function rust(t, r) {
  t.each(() => { const n = (r() - 0.5) * 22; return [RUST[0] + n, RUST[1] + n * 0.7, RUST[2] + n * 0.5]; });
  for (let i = 0; i < 28; i++) t.set(Math.floor(r() * N), Math.floor(r() * N), lighten(RUST, 0.25));
  for (let i = 0; i < 16; i++) t.set(Math.floor(r() * N), Math.floor(r() * N), darken(RUST, 0.45));
  for (let x = 1; x < N; x += 5) { t.set(x, 1, darken(RUST, 0.55)); t.set(x, 14, darken(RUST, 0.55)); }
}

/** Command. A rusted pipe seen from the side: horizontal bands, flange rings top and bottom, rust spots. */
function pipe(t, r) {
  t.each((x, y) => { const n = (r() - 0.5) * 10, shade = 1 - Math.abs(y - 7.5) / 20; return [(104 + n) * shade, (96 + n) * shade, (88 + n) * shade]; });
  for (const y of [0, 1, 14, 15]) for (let x = 0; x < N; x++) t.set(x, y, darken([112, 104, 96], 0.35));
  for (let i = 0; i < 14; i++) t.set(Math.floor(r() * N), 2 + Math.floor(r() * 12), RUST);
}

/** Command. A caged sodium lamp: dark cage bars over an orange glow. */
function sodium(t, r) {
  t.each((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5) / 11; return mix(SODIUM, [255, 214, 130], Math.max(0, 1 - d)).map(v => v + (r() - 0.5) * 6); });
  for (let i = 0; i < N; i += 5) for (let k = 0; k < N; k++) { t.set(i, k, [48, 40, 34]); t.set(k, i, [48, 40, 34]); }
}

/** Command. A porcelain insulator: ribs every four pixels. */
function insulator(t, r) {
  t.each((x, y) => { const n = (r() - 0.5) * 6, rib = y % 4 === 3 ? 0.78 : 1; return PORCELAIN.map(v => (v + n) * rib); });
}

/** Command. A copper coil: wire windings with dark gaps between them. */
function coil(t, r) {
  t.each((x, y) => { const n = (r() - 0.5) * 12, gap = y % 3 === 2; return gap ? darken(COPPER, 0.5) : [COPPER[0] + n, COPPER[1] + n, COPPER[2] + n]; });
}

/** Command. A glowing arc: a white core fading to pale blue with crackling dark pixels. */
function arc(t, r) {
  t.each((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5) / 10; return mix([255, 255, 255], ARC, Math.min(1, d)).map(v => v - r() * 30); });
}

/** Command. A car's body: dusty paint, door seams and a lighter band along the top. */
function car(t, r, c) {
  t.each(() => { const n = (r() - 0.5) * 12; return [c[0] + n, c[1] + n, c[2] + n]; });
  for (let x = 0; x < N; x++) { t.set(x, 0, lighten(c, 0.2)); t.set(x, 15, darken(c, 0.4)); }
  for (const x of [5, 10]) for (let y = 3; y < N; y++) t.set(x, y, darken(c, 0.35));
  for (let i = 0; i < 20; i++) t.set(Math.floor(r() * N), Math.floor(r() * N), mix(c, [150, 150, 146], 0.4));
}

/** Command. A dusty dark car window. */
function carGlass(t, r) {
  t.each(() => { const n = (r() - 0.5) * 8; return [24 + n, 28 + n, 32 + n]; });
  for (let i = 0; i < 12; i++) t.set(Math.floor(r() * N), Math.floor(r() * 5), [60, 66, 70]);
}

/** Query. The Utility Halls' tile painters, by tile name: (tile, colour, rng) -> paints. */
export function utilityTiles() {
  return {
    lvl_conc: (t, c, r) => wall(t, r, CONC),
    lvl_conc_dark: (t, c, r) => wall(t, r, CONC_DARK),
    lvl_floor: (t, c, r) => concrete(t, r, FLOOR, 0),
    lvl_oil: (t, c, r) => oil(t, r),
    lvl_line_x: (t, c, r) => lined(t, r, "x"),
    lvl_line_z: (t, c, r) => lined(t, r, "z"),
    lvl_ramp: (t, c, r) => ramp(t, r),
    lvl_stripe: (t, c, r) => stripes(t, r),
    ...Object.fromEntries(DIGITS.map((_, d) => [`lvl_pillar_${d}`, (t, c, r) => numbered(t, r, d)])),
    lvl_rust: (t, c, r) => rust(t, r),
    lvl_pipe_rust: (t, c, r) => pipe(t, r),
    lvl_sodium: (t, c, r) => sodium(t, r),
    lvl_insulator: (t, c, r) => insulator(t, r),
    lvl_coil: (t, c, r) => coil(t, r),
    lvl_arc: (t, c, r) => arc(t, r),
    ...Object.fromEntries(CAR_COLOURS.map((col, i) => [`lvl_car_${i}`, (t, c, r) => car(t, r, col)])),
    lvl_car_glass: (t, c, r) => carGlass(t, r),
  };
}
