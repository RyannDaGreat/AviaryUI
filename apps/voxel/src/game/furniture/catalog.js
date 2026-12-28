/**
 * The furniture catalogue: every piece as data plus a model. A model is a list of boxes in 16ths of a block, [x0, y0, z0, x1, y1, z1, tiles],
 * where `tiles` is a tile spec (see blocks.js faceTileNames: a name for all faces, or {all, top, bottom, side, "-z": ...}). Pieces are drawn facing
 * north (front at z = 0, back at z = 16); blockdefs.js turns them for the other facings. A model is either a list or a function of the facing
 * (floor arrows paint their own facing into the tile).
 *
 * Piece fields: key, name, boxes, and optional
 *   rot       false for pieces that look the same from every side (default true: four blocks, one per facing)
 *   floor / wall / ceiling   the piece stands on the floor, hangs on a wall, or hangs from the ceiling (it drops when that goes)
 *   solid     false to walk through (rugs, pictures, tags); default true
 *   seat      a person can sit on it (height in 16ths)           bed   it is a bed (sleeping skips the night)
 *   light     light level it gives                                container + loot   storage with a loot table
 *   alpha     "blend" when part of the model is glass
 *   recipe    [[ingredient, count], ...] for the bench; the item is also sold by the stores in shops.js (price in brass coins)
 */

const B = (x0, y0, z0, x1, y1, z1, m) => [x0, y0, z0, x1, y1, z1, m];
const fw = k => `fw_${k}`, fp = k => `fp_${k}`, fm = k => `fm_${k}`;
/** Fabric block: soft fabric on the sides, a tufted top. */
const cloth = c => ({all: `fab_${c}`, top: `fabtop_${c}`});
/** A body tile with a different front (the -z face). */
const faced = (frontTile, body) => ({all: body, "-z": frontTile});
/** Four legs of thickness t and height h inside the rectangle (x0, z0)-(x1, z1). */
const legs4 = (x0, z0, x1, z1, t, h, m, y0 = 0) => [B(x0, y0, z0, x0 + t, h, z0 + t, m), B(x1 - t, y0, z0, x1, h, z0 + t, m), B(x0, y0, z1 - t, x0 + t, h, z1, m), B(x1 - t, y0, z1 - t, x1, h, z1, m)];

/** @type {Array<object>} */
export const CATALOG = [];
const piece = (key, name, boxes, o = {}) => { CATALOG.push({key, name, boxes, rot: true, solid: true, ...o}); };

/** Wooden recipe: n planks plus extras. */
const wooden = (n, ...extra) => [["#plank", n], ...extra];
/** Cloth recipe: n fluff of a colour (fabric colour cream is white fluff). */
const fluffOf = c => c === "cream" ? "fluff_white" : `fluff_${c}`;

const COLOURS = {blue: "Blue", gray: "Gray", green: "Green", red: "Red", cream: "Cream", yellow: "Mustard", teal: "Teal", pink: "Pink", purple: "Purple", orange: "Orange"};
const WOOD_NAMES = {oak: "Oak", birch: "Birch", walnut: "Walnut", pine: "Pine", ash: "Ash", dark: "Dark"};

/* ================================================================================================================ seating */

/** Chair model: four legs, a seat, two back posts and a back (slats or a solid panel). */
const chairBoxes = (frame, seat, back = "slats", cushion = null) => [
  ...legs4(3, 3, 13, 13, 2, 8, frame), B(3, 8, 3, 13, 10, 13, seat),
  ...(cushion ? [B(4, 10, 4, 12, 11, 12, cloth(cushion))] : []),
  B(3, 10, 11, 5, 16, 13, frame), B(11, 10, 11, 13, 16, 13, frame),
  ...(back === "slats" ? [B(5, 11, 11.5, 11, 13, 12.5, frame), B(5, 14, 11.5, 11, 16, 12.5, frame)] : [B(5, 10, 11, 11, 15, 13, seat)]),
];
for (const [k, fr, seat, nm] of [["oak", "oak", "oak", "Oak Chair"], ["pine", "pine", "pine", "Pine Chair"], ["white", "white", "white", "White Chair"], ["black", "black", "black", "Black Chair"]])
  piece(`chair_${k}`, nm, chairBoxes(k === "oak" || k === "pine" ? fw(fr) : fp(fr), k === "oak" || k === "pine" ? fw(seat) : fp(seat), k === "black" ? "solid" : "slats"), {seat: 10, recipe: wooden(2, ["stick", 2])});
for (const c of ["red", "blue", "green"]) piece(`chair_cushion_${c}`, `${COLOURS[c]} Cushion Chair`, chairBoxes(fw("birch"), fw("birch"), "slats", c), {seat: 11, recipe: wooden(2, ["stick", 2], [fluffOf(c), 1])});
piece("chair_dining_rattan", "Rattan Chair", [...legs4(3, 3, 13, 13, 2, 8, fw("walnut")), B(3, 8, 3, 13, 10, 13, "fab_weave"), B(3, 10, 11, 13, 16, 13, "fab_weave")], {seat: 10, recipe: wooden(2, ["fiber", 6])});

piece("stool_oak", "Oak Stool", [...legs4(4, 4, 12, 12, 2, 9, fw("oak")), B(3, 9, 3, 13, 11, 13, fw("oak"))], {seat: 11, recipe: wooden(2, ["stick", 1])});
piece("stool_white", "White Stool", [...legs4(4, 4, 12, 12, 2, 9, fp("white")), B(3, 9, 3, 13, 11, 13, fp("white"))], {seat: 11, recipe: wooden(2, ["stick", 1])});
for (const [k, mt, top] of [["steel", fm("steel"), fw("oak")], ["black", fm("black"), fp("black")]])
  piece(`stool_bar_${k}`, `${k === "steel" ? "Steel" : "Black"} Bar Stool`, [B(4, 0, 4, 12, 1, 12, mt), B(7, 1, 7, 9, 12, 9, mt), B(5, 5, 5, 11, 6, 11, mt), B(3, 12, 3, 13, 14, 13, top)], {seat: 14, recipe: [["iron_ingot", 1], ["#plank", 1]]});
piece("stool_step", "Step Stool", [B(2, 0, 2, 14, 5, 14, fw("birch")), B(2, 5, 2, 14, 8, 8, fw("birch"))], {recipe: wooden(3)});
for (const c of ["black", "red", "blue", "teal"]) piece(`chair_office_${c}`, `${COLOURS[c] ?? "Black"} Office Chair`, [
  B(2, 0, 7, 14, 1, 9, fm("black")), B(7, 0, 2, 9, 1, 14, fm("black")), B(7, 1, 7, 9, 6, 9, fm("steel")), B(3, 6, 3, 13, 8, 13, cloth(c === "black" ? "gray" : c)), B(3, 8, 11, 13, 16, 13, cloth(c === "black" ? "gray" : c)),
  B(2, 8, 4, 3, 10, 11, fm("black")), B(13, 8, 4, 14, 10, 11, fm("black")),
], {seat: 8, recipe: [["iron_ingot", 2], [fluffOf(c === "black" ? "gray" : c), 3]]});
piece("chair_rocking", "Rocking Chair", [
  B(2, 0, 1, 4, 1, 15, fw("walnut")), B(12, 0, 1, 14, 1, 15, fw("walnut")), B(3, 1, 3, 5, 8, 5, fw("walnut")), B(11, 1, 3, 13, 8, 5, fw("walnut")), B(3, 1, 11, 5, 8, 13, fw("walnut")), B(11, 1, 11, 13, 8, 13, fw("walnut")),
  B(3, 8, 3, 13, 10, 13, fw("walnut")), B(3, 10, 12, 13, 16, 14, fw("walnut")), B(5, 10, 3, 6, 13, 11, fw("walnut")), B(10, 10, 3, 11, 13, 11, fw("walnut")),
], {seat: 10, recipe: wooden(4, ["stick", 3])});

/** Sofa pieces. Arms: "both", "none", "left", "right" (left and right as the person sitting sees them). A side without an arm runs flat to the block edge so pieces join. */
const sofaBoxes = (c, arms) => {
  const body = cloth(c), left = arms === "both" || arms === "left", right = arms === "both" || arms === "right";
  const lx = left ? 2 : 0, rx = right ? 14 : 16;
  const out = [B(1, 0, 1, 3, 2, 3, fw("dark")), B(13, 0, 1, 15, 2, 3, fw("dark")), B(1, 0, 13, 3, 2, 15, fw("dark")), B(13, 0, 13, 15, 2, 15, fw("dark")),
    B(0, 2, 0, 16, 7, 16, body), B(0, 7, 12, 16, 16, 16, body), B(lx, 7, 1, rx, 10, 12, body), B(left ? 1 : 0, 10, 10, right ? 15 : 16, 15, 12, body)];
  if (left) out.push(B(0, 7, 0, 2, 12, 12, body));
  if (right) out.push(B(14, 7, 0, 16, 12, 12, body));
  return out;
};
for (const c of ["blue", "gray", "green", "red", "cream", "yellow"]) {
  const n = COLOURS[c];
  piece(`sofa_${c}`, `${n} Sofa`, sofaBoxes(c, "both"), {seat: 10, recipe: wooden(3, [fluffOf(c), 5])});
  piece(`sofa_${c}_mid`, `${n} Sofa Middle`, sofaBoxes(c, "none"), {seat: 10, recipe: wooden(2, [fluffOf(c), 4])});
  piece(`sofa_${c}_end_l`, `${n} Sofa Left End`, sofaBoxes(c, "left"), {seat: 10, recipe: wooden(2, [fluffOf(c), 4])});
  piece(`sofa_${c}_end_r`, `${n} Sofa Right End`, sofaBoxes(c, "right"), {seat: 10, recipe: wooden(2, [fluffOf(c), 4])});
}
for (const c of ["blue", "red", "green", "gray", "cream", "yellow", "teal"]) piece(`armchair_${c}`, `${COLOURS[c]} Armchair`, [
  B(2, 0, 2, 4, 3, 4, fw("walnut")), B(12, 0, 2, 14, 3, 4, fw("walnut")), B(2, 0, 12, 4, 3, 14, fw("walnut")), B(12, 0, 12, 14, 3, 14, fw("walnut")),
  B(1, 3, 1, 15, 7, 15, cloth(c)), B(3, 7, 2, 13, 10, 12, cloth(c)), B(1, 7, 12, 15, 16, 15, cloth(c)), B(1, 7, 1, 3, 12, 12, cloth(c)), B(13, 7, 1, 15, 12, 12, cloth(c)),
], {seat: 10, recipe: wooden(2, [fluffOf(c), 5])});
for (const c of ["blue", "red", "gray", "orange"]) piece(`ottoman_${c}`, `${COLOURS[c]} Footstool`, [B(1, 0, 1, 15, 2, 15, fw("dark")), B(1, 2, 1, 15, 8, 15, cloth(c))], {seat: 8, recipe: wooden(1, [fluffOf(c), 3])});
for (const c of ["red", "blue", "green", "yellow"]) piece(`beanbag_${c}`, `${COLOURS[c]} Bean Bag`, [B(2, 0, 2, 14, 5, 14, cloth(c)), B(3, 5, 3, 13, 8, 13, cloth(c)), B(4, 8, 4, 12, 9, 12, cloth(c))], {rot: false, seat: 7, recipe: [[fluffOf(c), 6]]});
piece("bench_oak", "Oak Bench", [B(1, 7, 4, 15, 9, 12, fw("oak")), B(2, 0, 5, 4, 7, 11, fw("oak")), B(12, 0, 5, 14, 7, 11, fw("oak"))], {seat: 9, recipe: wooden(3)});
piece("bench_cushion", "Cushioned Bench", [B(1, 7, 4, 15, 9, 12, fw("walnut")), B(2, 0, 5, 4, 7, 11, fw("walnut")), B(12, 0, 5, 14, 7, 11, fw("walnut")), B(2, 9, 5, 14, 11, 11, cloth("teal"))], {seat: 11, recipe: wooden(3, ["fluff_teal", 2])});

/* ================================================================================================================== beds */

/** Bed head or foot piece. The head is at the back (+z); two pieces in a row make one bed. `width` single (rails) or double (open sides). */
const bedBoxes = (c, end, double, frame = "oak") => {
  const w = double ? [0, 16] : [1, 15], f = fw(frame), blanket = cloth(c), sheet = cloth("cream");
  const out = [B(w[0], 2, 0, w[1], 5, 16, f), B(w[0] + 1, 5, 0, w[1] - 1, 7, 16, sheet)];
  if (!double) out.push(B(1, 0, 1, 3, 2, 3, f), B(13, 0, 1, 15, 2, 3, f), B(1, 0, 13, 3, 2, 15, f), B(13, 0, 13, 15, 2, 15, f));
  else out.push(B(0, 0, 1, 2, 2, 3, f), B(14, 0, 1, 16, 2, 3, f), B(0, 0, 13, 2, 2, 15, f), B(14, 0, 13, 16, 2, 15, f));
  if (end === "head") out.push(B(w[0] + 1, 7, 0, w[1] - 1, 8, 10, blanket), B(w[0] + 2, 7, 10, w[1] - 2, 9, 14, cloth("white")), B(w[0], 2, 14, w[1], 14, 16, f));
  else out.push(B(w[0] + 1, 7, 0, w[1] - 1, 8, 16, blanket), B(w[0], 2, 0, w[1], 8, 2, f));
  return out;
};
for (const c of ["blue", "red", "green", "yellow", "pink", "teal"]) for (const end of ["head", "foot"])
  piece(`bed_single_${c}_${end}`, `${COLOURS[c]} Single Bed ${end === "head" ? "Head" : "Foot"}`, bedBoxes(c, end, false), {bed: true, recipe: wooden(3, [fluffOf(c), 2], ["fluff_white", 2])});
for (const c of ["blue", "red", "gray", "green"]) for (const end of ["head", "foot"])
  piece(`bed_double_${c}_${end}`, `${COLOURS[c]} Double Bed ${end === "head" ? "Head" : "Foot"}`, bedBoxes(c, end, true, "walnut"), {bed: true, recipe: wooden(4, [fluffOf(c), 3], ["fluff_white", 3])});
piece("bunk_low", "Bunk Bed Lower", [
  B(0, 0, 0, 2, 16, 2, fw("pine")), B(14, 0, 0, 16, 16, 2, fw("pine")), B(0, 0, 14, 2, 16, 16, fw("pine")), B(14, 0, 14, 16, 16, 16, fw("pine")),
  B(2, 2, 1, 14, 5, 15, fw("pine")), B(2, 5, 2, 14, 7, 15, cloth("cream")), B(2, 7, 2, 14, 8, 14, cloth("red")), B(2, 7, 12, 14, 9, 15, cloth("white")), B(2, 13, 1, 14, 16, 15, fw("pine")),
], {bed: true, recipe: wooden(5, ["fluff_red", 2], ["fluff_white", 2])});
piece("bunk_up", "Bunk Bed Upper", [
  B(0, 0, 0, 2, 12, 2, fw("pine")), B(14, 0, 0, 16, 12, 2, fw("pine")), B(0, 0, 14, 2, 12, 16, fw("pine")), B(14, 0, 14, 16, 12, 16, fw("pine")),
  B(2, 0, 1, 14, 2, 15, fw("pine")), B(2, 2, 2, 14, 4, 15, cloth("cream")), B(2, 4, 2, 14, 5, 14, cloth("blue")), B(2, 4, 12, 14, 6, 15, cloth("white")),
  B(0, 6, 0, 16, 8, 1, fw("pine")), B(0, 6, 15, 16, 8, 16, fw("pine")), B(0, 8, 0, 1, 12, 1, fw("pine")), B(14, 6, 1, 16, 8, 15, fw("pine")),
], {bed: true, recipe: wooden(5, ["fluff_blue", 2], ["fluff_white", 2])});
piece("crib", "Crib", [B(1, 0, 1, 3, 14, 3, fw("birch")), B(13, 0, 1, 15, 14, 3, fw("birch")), B(1, 0, 13, 3, 14, 15, fw("birch")), B(13, 0, 13, 15, 14, 15, fw("birch")),
  B(3, 4, 3, 13, 6, 13, fw("birch")), B(3, 6, 3, 13, 8, 13, cloth("yellow")), B(3, 12, 1, 13, 14, 2, fw("birch")), B(3, 12, 14, 13, 14, 15, fw("birch")), B(1, 12, 3, 2, 14, 13, fw("birch")), B(14, 12, 3, 15, 14, 13, fw("birch")),
  ...[4, 7, 10].flatMap(x => [B(x, 6, 1, x + 1, 12, 2, fw("birch")), B(x, 6, 14, x + 1, 12, 15, fw("birch"))]), ...[4, 7, 10].flatMap(z => [B(1, 6, z, 2, 12, z + 1, fw("birch")), B(14, 6, z, 15, 12, z + 1, fw("birch"))]),
], {bed: true, recipe: wooden(4, ["fluff_yellow", 1])});
piece("daybed", "Day Bed", [...legs4(1, 1, 15, 15, 2, 4, fw("walnut")), B(0, 4, 0, 16, 7, 16, fw("walnut")), B(1, 7, 1, 15, 9, 15, cloth("gray")), B(0, 7, 14, 16, 14, 16, fw("walnut")), B(2, 9, 10, 14, 12, 14, cloth("teal"))], {bed: true, recipe: wooden(4, ["fluff_gray", 3], ["fluff_teal", 1])});

/* ================================================================================================================ tables */

const topSlab = (m, y0 = 12, y1 = 14, inset = 0) => B(inset, y0, inset, 16 - inset, y1, 16 - inset, m);
for (const k of ["oak", "birch", "walnut", "white", "black"]) {
  const wd = k === "white" || k === "black" ? fp(k) : fw(k), nm = k[0].toUpperCase() + k.slice(1);
  piece(`table_dining_${k}`, `${nm} Dining Table`, [topSlab(wd), ...legs4(1, 1, 15, 15, 2, 12, wd)], {recipe: wooden(6, ["stick", 2])});
}
piece("table_round_oak", "Round Oak Table", [B(0, 12, 3, 16, 14, 13, fw("oak")), B(3, 12, 0, 13, 14, 16, fw("oak")), B(1, 12, 1, 15, 14, 15, fw("oak")), B(6, 1, 6, 10, 12, 10, fw("oak")), B(3, 0, 3, 13, 1, 13, fw("oak"))], {rot: false, recipe: wooden(6)});
piece("table_round_white", "Round White Table", [B(0, 12, 3, 16, 14, 13, fp("white")), B(3, 12, 0, 13, 14, 16, fp("white")), B(1, 12, 1, 15, 14, 15, fp("white")), B(6, 1, 6, 10, 12, 10, fm("steel")), B(3, 0, 3, 13, 1, 13, fm("steel"))], {rot: false, recipe: [["#plank", 4], ["iron_ingot", 1]]});
for (const k of ["oak", "white", "walnut"]) piece(`table_coffee_${k}`, `${k[0].toUpperCase()}${k.slice(1)} Coffee Table`, [B(1, 8, 1, 15, 10, 15, k === "white" ? fp(k) : fw(k)), ...legs4(2, 2, 14, 14, 2, 8, k === "white" ? fp(k) : fw(k))], {recipe: wooden(4)});
piece("table_coffee_glass", "Glass Coffee Table", [B(1, 8, 1, 15, 9, 15, "st_pane"), ...legs4(2, 2, 14, 14, 1, 8, fm("black"))], {alpha: "blend", recipe: [["glass", 2], ["iron_ingot", 1]]});
for (const k of ["oak", "white", "black", "birch"]) piece(`table_side_${k}`, `${k[0].toUpperCase()}${k.slice(1)} Side Table`, [B(2, 9, 2, 14, 11, 14, k === "white" || k === "black" ? fp(k) : fw(k)), ...legs4(3, 3, 13, 13, 2, 9, k === "white" || k === "black" ? fp(k) : fw(k))], {recipe: wooden(3)});
piece("table_side_round", "Round Side Table", [B(3, 9, 5, 13, 11, 11, fm("brass")), B(5, 9, 3, 11, 11, 13, fm("brass")), B(4, 9, 4, 12, 11, 12, fm("brass")), B(7, 1, 7, 9, 9, 9, fm("brass")), B(4, 0, 4, 12, 1, 12, fm("brass"))], {rot: false, recipe: [["copper_ingot", 2]]});
piece("table_console", "Console Table", [B(0, 10, 3, 16, 12, 13, fw("walnut")), ...legs4(1, 3, 15, 13, 2, 10, fw("walnut"))], {recipe: wooden(3)});
for (const k of ["oak", "white"]) {
  const m = k === "white" ? fp(k) : fw(k);
  piece(`desk_${k}`, `${k[0].toUpperCase()}${k.slice(1)} Desk`, [B(0, 12, 1, 16, 14, 15, m), B(0, 0, 2, 2, 12, 14, m), B(14, 0, 2, 16, 12, 14, m), B(2, 7, 12, 14, 11, 13, m)], {recipe: wooden(5)});
  piece(`desk_pc_${k}`, `${k[0].toUpperCase()}${k.slice(1)} Computer Desk`, [B(0, 12, 1, 16, 14, 15, m), B(0, 0, 2, 2, 12, 14, m), B(14, 0, 2, 16, 12, 14, m), B(2, 7, 12, 14, 11, 13, m),
    B(3, 14, 9, 13, 16, 10, {all: fm("black"), "-z": "ap_monitor"}), B(7, 14, 9, 9, 14, 10, fm("black")), B(5, 14, 3, 11, 15, 8, fm("black"))], {recipe: wooden(5, ["iron_ingot", 2], ["lens", 1])});
}
piece("desk_drawers", "Desk With Drawers", [B(0, 12, 1, 16, 14, 15, fw("birch")), B(0, 0, 1, 6, 12, 15, faced("fr_drawers_birch", fw("birch"))), B(14, 0, 2, 16, 12, 14, fw("birch")), B(6, 7, 12, 14, 11, 13, fw("birch"))], {recipe: wooden(6)});
/** Four legs of two steps (a thin foot under a thicker top) at the corners of (x0, z0)-(x1, z1): the turned leg of a nightstand or a dresser. */
const steppedLegs = (x0, z0, x1, z1, h, m) => [[x0, z0], [x1 - 2, z0], [x0, z1 - 2], [x1 - 2, z1 - 2]].flatMap(([x, z]) => [B(x + 0.5, 0, z + 0.5, x + 1.5, h / 2, z + 1.5, m), B(x, h / 2, z, x + 2, h, z + 2, m)]);
for (const k of ["oak", "white"]) {
  const m = k === "white" ? fp(k) : fw(k);
  piece(`nightstand_${k}`, `${k[0].toUpperCase()}${k.slice(1)} Nightstand`, [...steppedLegs(2, 2, 14, 14, 3, m), B(2, 3, 2, 14, 14, 14, faced(`fr_drawers_${k}`, m)), B(1, 14, 1, 15, 16, 15, m)], {container: "household", recipe: wooden(3)});
}
piece("kitchen_island", "Kitchen Island", [B(0, 0, 0, 16, 14, 16, faced("fr_doors_teal", fp("teal"))), B(0, 14, 0, 16, 16, 16, fw("oak"))], {container: "pantry", recipe: wooden(6, ["#plank", 2])});

/* ================================================================================================================ storage */

/** Dresser boxes: bracket feet, a drawer carcass with the front tile, a top with an overhang and a thin trim under it. */
const dresserBoxes = (m, front) => [...[[0.5, 1.5], [12.5, 1.5], [0.5, 11.5], [12.5, 11.5]].map(([x, z]) => B(x, 0, z, x + 3, 2, z + 3, m)), B(0, 2, 1, 16, 14, 15, faced(front, m)), B(0.5, 13, 0.5, 15.5, 14, 15.5, m), B(0, 14, 0, 16, 16, 16, m)];
for (const k of ["oak", "white", "pine", "black"]) {
  const m = k === "white" || k === "black" ? fp(k) : fw(k), nm = k[0].toUpperCase() + k.slice(1);
  piece(`wardrobe_${k}`, `${nm} Wardrobe`, [B(0, 0, 0, 16, 16, 16, faced(`fr_wardrobe_${k}`, m))], {container: "household", recipe: wooden(8, ["iron_ingot", 1])});
  piece(`dresser_${k}`, `${nm} Dresser`, dresserBoxes(m, `fr_drawers_${k}`), {container: "household", recipe: wooden(6)});
}
piece("dresser_birch", "Birch Dresser", dresserBoxes(fw("birch"), "fr_drawers_birch"), {container: "household", recipe: wooden(6)});
for (const k of ["oak", "white", "black", "birch"]) piece(`bookcase_${k}`, `${k[0].toUpperCase()}${k.slice(1)} Bookcase`, [B(0, 0, 2, 16, 16, 16, faced(`fr_bookcase_${k}`, k === "white" || k === "black" ? fp(k) : fw(k)))], {recipe: wooden(6, ["fiber", 2])});
for (const k of ["white", "oak", "black", "birch"]) piece(`shelf_cubes_${k}`, `${k[0].toUpperCase()}${k.slice(1)} Cube Shelf`, [B(0, 0, 2, 16, 16, 16, faced(`fr_cubes_${k}`, k === "white" || k === "black" ? fp(k) : fw(k)))], {recipe: wooden(6)});
for (const k of ["white", "oak"]) piece(`cabinet_glass_${k}`, `${k[0].toUpperCase()}${k.slice(1)} Glass Cabinet`, [B(0, 0, 2, 16, 16, 16, faced(`fr_glass_${k}`, k === "white" ? fp(k) : fw(k)))], {container: "household", recipe: wooden(6, ["glass", 1])});
piece("shelf_wall_oak", "Wall Shelf", [B(1, 8, 9, 15, 10, 16, fw("oak")), B(2, 10, 12, 6, 14, 15, "fab_cream"), B(7, 10, 11, 10, 15, 14, "fp_teal"), B(11, 10, 12, 14, 13, 15, "fp_coral")], {wall: true, recipe: wooden(2)});
piece("shelf_wall_white", "White Wall Shelf", [B(1, 8, 9, 15, 10, 16, fp("white")), B(3, 10, 11, 7, 12, 14, "fp_yellow"), B(8, 10, 12, 13, 15, 15, "lf_ficus")], {wall: true, recipe: wooden(2)});
piece("shoe_rack", "Shoe Rack", [B(0, 0, 3, 16, 2, 13, fw("pine")), B(0, 5, 3, 16, 7, 13, fw("pine")), B(0, 10, 3, 16, 12, 13, fw("pine")), B(0, 0, 3, 2, 12, 13, fw("pine")), B(14, 0, 3, 16, 12, 13, fw("pine")),
  B(3, 2, 5, 7, 4, 11, fp("red")), B(9, 2, 5, 13, 4, 11, fp("blue")), B(3, 7, 5, 7, 9, 11, fp("gray")), B(9, 7, 5, 13, 9, 11, fp("green"))], {recipe: wooden(3)});
piece("toy_chest", "Toy Chest", [B(1, 0, 3, 15, 8, 13, {all: fp("blue"), top: fw("pine")}), B(1, 8, 3, 15, 10, 13, "fw_banded"), B(7, 5, 2, 9, 7, 3, fm("brass"))], {container: "household", recipe: wooden(4, ["fluff_blue", 1])});
piece("trunk", "Old Trunk", [B(1, 0, 3, 15, 8, 13, "fw_banded"), B(1, 8, 4, 15, 11, 12, "fw_banded"), B(7, 5, 2, 9, 8, 3, fm("brass"))], {container: "household", recipe: wooden(4, ["iron_ingot", 1])});
piece("filing_cabinet", "Filing Cabinet", [B(2, 0, 2, 14, 16, 14, faced("fr_drawers_black", fm("steel")))], {container: "household", recipe: [["iron_ingot", 3]]});
piece("coat_rack", "Coat Rack", [B(7, 0, 7, 9, 16, 9, fw("walnut")), B(5, 0, 5, 11, 1, 11, fw("walnut")), B(4, 12, 7, 7, 13, 9, fw("walnut")), B(9, 12, 7, 12, 13, 9, fw("walnut")), B(9, 7, 7, 11, 12, 9, cloth("red"))], {rot: false, recipe: wooden(2, ["stick", 3])});
piece("umbrella_stand", "Umbrella Stand", [B(5, 0, 5, 11, 8, 11, fm("black")), B(6, 8, 6, 7, 14, 7, fp("blue")), B(9, 8, 8, 10, 12, 9, fp("yellow"))], {rot: false, recipe: [["iron_ingot", 1]]});

/* ================================================================================================================ lighting */

for (const [k, mt, shadeTile, nm] of [["white", "white", "lamp_white", "White"], ["black", "black", "lamp_warm", "Black"], ["brass", "brass", "lamp_warm", "Brass"], ["teal", "steel", "lamp_teal", "Teal"]])
  piece(`lamp_floor_${k}`, `${nm} Floor Lamp`, [B(5, 0, 5, 11, 1, 11, fm(mt === "white" ? "steel" : mt)), B(7, 1, 7, 9, 10, 9, fm(mt === "white" ? "steel" : mt)), B(3, 9, 3, 13, 16, 13, {all: shadeTile, top: "lamp_glow"})],
    {rot: false, floor: true, light: 13, recipe: [["iron_ingot", 1], ["lumen", 1], ["#fluff", 1]]});
for (const [k, base, shadeTile, nm] of [["blue", "fc_tile_blue", "lamp_white", "Blue"], ["white", "fc_white", "lamp_warm", "White"], ["green", "fc_tile_green", "lamp_warm", "Green"], ["coral", "fp_coral", "lamp_coral", "Coral"]])
  piece(`lamp_table_${k}`, `${nm} Table Lamp`, [B(5, 0, 5, 11, 6, 11, base), B(7, 6, 7, 9, 8, 9, base), B(4, 7, 4, 12, 13, 12, {all: shadeTile, top: "lamp_glow"})], {rot: false, floor: true, light: 11, recipe: [["clay", 1], ["lumen", 1]]});
piece("lamp_desk", "Desk Lamp", [B(2, 0, 5, 8, 1, 11, fm("black")), B(4, 1, 7, 5, 9, 8, fm("black")), B(3, 8, 5, 11, 11, 10, {all: fm("black"), bottom: "lamp_glow"})], {floor: true, light: 12, recipe: [["iron_ingot", 1], ["lumen", 1]]});
piece("lamp_pendant_white", "White Pendant Lamp", [B(7, 10, 7, 9, 16, 9, fm("black")), B(4, 3, 4, 12, 10, 12, {all: "lamp_white", bottom: "lamp_glow"}), B(5, 10, 5, 11, 11, 11, "lamp_white")], {rot: false, ceiling: true, light: 14, solid: false, recipe: [["iron_ingot", 1], ["lumen", 1], ["#fluff", 1]]});
piece("lamp_pendant_brass", "Brass Pendant Lamp", [B(7, 10, 7, 9, 16, 9, fm("brass")), B(3, 5, 3, 13, 9, 13, {all: fm("brass"), bottom: "lamp_glow"}), B(5, 9, 5, 11, 11, 11, fm("brass"))], {rot: false, ceiling: true, light: 14, solid: false, recipe: [["copper_ingot", 2], ["lumen", 1]]});
piece("lamp_paper_ball", "Paper Lantern", [B(7, 13, 7, 9, 16, 9, fm("black")), B(3, 2, 3, 13, 13, 13, "lamp_paper"), B(5, 1, 5, 11, 2, 11, "lamp_paper"), B(5, 13, 5, 11, 14, 11, "lamp_paper")], {rot: false, ceiling: true, light: 14, solid: false, recipe: [["fiber", 3], ["lumen", 1]]});
piece("lamp_sconce", "Wall Lamp", [B(6, 5, 13, 10, 11, 16, fm("black")), B(4, 6, 8, 12, 12, 13, {all: "lamp_warm", top: "lamp_glow"})], {wall: true, light: 12, solid: false, recipe: [["iron_ingot", 1], ["lumen", 1]]});
piece("candle_holder", "Candle Holder", [B(4, 0, 4, 12, 1, 12, fm("brass")), B(7, 1, 7, 9, 3, 9, fm("brass")), B(6, 3, 6, 10, 9, 10, "fab_cream"), B(7, 9, 7, 9, 11, 9, "lamp_glow")], {rot: false, floor: true, light: 9, solid: false, recipe: [["fiber", 1], ["copper_ingot", 1]]});
piece("fireplace", "Fireplace", [B(0, 0, 3, 3, 16, 16, "stone_brick"), B(13, 0, 3, 16, 16, 16, "stone_brick"), B(3, 11, 3, 13, 16, 16, "stone_brick"), B(3, 0, 14, 13, 11, 16, "slate_tile"), B(3, 0, 3, 13, 1, 14, "slate_tile"), B(5, 1, 6, 11, 5, 11, "lamp_glow"), B(4, 1, 5, 12, 3, 7, fw("dark"))],
  {light: 14, recipe: [["stone_brick", 8], ["coal", 2]]});

/* ============================================================================================================ soft goods */

for (const [name] of [["rug_red"], ["rug_blue"], ["rug_green"], ["rug_stripe"], ["rug_check"], ["rug_persian"], ["rug_gray"], ["rug_cream"], ["rug_kids"], ["rug_dots"]])
  piece(name, `${name.slice(4)[0].toUpperCase()}${name.slice(5)} Rug`, [B(0, 0, 0, 16, 1, 16, name)], {rot: false, floor: true, solid: false, recipe: [["#fluff", 3]], hardness: 0.2});
for (const c of ["white", "red", "blue", "green", "yellow", "gray"]) piece(`curtain_${c}`, `${COLOURS[c] ?? "White"} Curtain`, [B(0, 0, 13, 16, 16, 15, {all: `cur_${c}`}), B(0, 15, 12, 16, 16, 16, fm("brass"))], {wall: true, solid: false, recipe: [[fluffOf(c === "white" ? "white" : c), 3], ["stick", 1]], hardness: 0.2});
for (const c of ["red", "blue", "yellow", "teal"]) piece(`cushion_${c}`, `${COLOURS[c]} Cushion`, [B(4, 0, 4, 12, 3, 12, cloth(c))], {rot: false, floor: true, solid: false, recipe: [[fluffOf(c), 2]], hardness: 0.2});
for (const c of ["teal", "white"]) piece(`towel_rail_${c}`, `${c === "teal" ? "Teal" : "White"} Towel Rail`, [B(2, 11, 14, 14, 12, 16, fm("steel")), B(3, 3, 13, 13, 12, 14, cloth(c)), B(3, 3, 12, 13, 4, 14, cloth(c))], {wall: true, solid: false, recipe: [["iron_ingot", 1], [fluffOf(c), 2]], hardness: 0.2});

/* ============================================================================================================ plants */

const pottedBush = (key, name, potTile, leaf, trunk = true, tall = 15) => piece(key, name, [B(5, 0, 5, 11, 5, 11, {side: potTile, top: "lf_soil", bottom: potTile}), ...(trunk ? [B(7, 5, 7, 9, 9, 9, fw("dark"))] : []), B(3, trunk ? 8 : 5, 3, 13, tall, 13, leaf)], {rot: false, floor: true, solid: false, recipe: [["clay", 1], ["seedling", 1]], hardness: 0.1});
pottedBush("plant_ficus", "Potted Ficus", "pot_terra", "lf_ficus");
pottedBush("plant_ficus_white", "Ficus In White Pot", "pot_white", "lf_ficus");
pottedBush("plant_bush", "Leafy Bush", "pot_teal", "lf_jade");
pottedBush("plant_airy", "Airy Plant", "pot_black", "lf_airy");
pottedBush("plant_autumn", "Autumn Plant", "pot_terra", "lf_autumn");
piece("plant_cactus", "Potted Cactus", [B(4, 0, 4, 12, 4, 12, {side: "pot_terra", top: "lf_soil"}), B(6, 4, 6, 10, 12, 10, "lf_cactus"), B(3, 7, 7, 6, 9, 9, "lf_cactus"), B(3, 7, 7, 5, 11, 9, "lf_cactus"), B(10, 6, 7, 13, 8, 9, "lf_cactus"), B(11, 6, 7, 13, 10, 9, "lf_cactus")], {rot: false, floor: true, solid: false, recipe: [["clay", 1], ["fiber", 2]], hardness: 0.1});
const crossed = (spr, w = 14, h = 16, y0 = 4) => [B((16 - w) / 2, y0, 7.5, (16 + w) / 2, h, 8.5, spr), B(7.5, y0, (16 - w) / 2, 8.5, h, (16 + w) / 2, spr)];
for (const [k, nm, spr, potTile, h] of [["fern", "Potted Fern", "lf_s_fern", "pot_terra", 14], ["palm", "Potted Palm", "lf_s_palm", "pot_white", 16], ["monstera", "Monstera", "lf_s_monstera", "pot_teal", 16], ["bamboo", "Bamboo Pot", "lf_s_bamboo", "pot_black", 16],
  ["succulent", "Succulent", "lf_s_succulent", "pot_terra", 11], ["orchid", "Orchid", "lf_s_orchid", "pot_white", 14], ["snake", "Snake Plant", "lf_s_snake", "pot_black", 16]])
  piece(`plant_${k}`, nm, [B(4, 0, 4, 12, 4, 12, {side: potTile, top: "lf_soil", bottom: potTile}), ...crossed(spr, 14, h, 4)], {rot: false, floor: true, solid: false, recipe: [["clay", 1], ["seedling", 1]], hardness: 0.1});
for (const k of ["red", "yellow", "white", "purple", "pink"]) piece(`plant_blooms_${k}`, `${k[0].toUpperCase()}${k.slice(1)} Flower Pot`, [B(4, 0, 4, 12, 4, 12, {side: "pot_terra", top: "lf_soil", bottom: "pot_terra"}), ...crossed(`lf_bloom_${k}`, 14, 14, 4)], {rot: false, floor: true, solid: false, recipe: [["clay", 1], [`flower_${k === "red" ? "emberlily" : k === "yellow" ? "sunpoppy" : k === "white" ? "frostbloom" : k === "purple" ? "bluebell" : "pinkwhorl"}`, 2]], hardness: 0.1});
piece("planter_box", "Planter Box", [B(0, 0, 3, 16, 7, 13, {all: fw("oak"), top: "lf_soil"}), B(1, 7, 4, 15, 13, 12, "lf_jade")], {floor: true, solid: false, recipe: wooden(3, ["seedling", 2]), hardness: 0.2});
piece("hanging_plant", "Hanging Plant", [B(7, 12, 7, 9, 16, 9, fm("black")), B(4, 7, 4, 12, 12, 12, {side: "pot_white", top: "lf_soil", bottom: "pot_white"}), B(2, 2, 2, 14, 9, 14, "lf_airy")], {rot: false, ceiling: true, solid: false, recipe: [["clay", 1], ["rope", 1], ["seedling", 1]], hardness: 0.1});

/* ======================================================================================================== wall decor */

{
  const wide = (tile, frame) => [B(1, 2, 14, 15, 14, 16, {all: frame, "-z": tile})], tall = (tile, frame) => [B(3, 1, 14, 13, 15, 16, {all: frame, "-z": tile})], square = (tile, frame) => [B(2, 2, 14, 14, 14, 16, {all: frame, "-z": tile})];
  for (const [kind, shape, frame, nm] of [["hills", wide, "fw_oak", "Hills Picture"], ["sea", wide, "fp_white", "Sea Picture"], ["abstract", wide, "fp_black", "Abstract Picture"], ["stripes", wide, "fw_walnut", "Stripes Picture"],
    ["portrait", tall, "fw_oak", "Portrait"], ["flowers", tall, "fp_white", "Flowers Picture"], ["square", square, "fp_black", "Circle Picture"]])
    piece(`picture_${kind}`, nm, shape(`art_${kind}`, frame), {wall: true, solid: false, recipe: wooden(1, ["fiber", 1]), hardness: 0.2});
  for (const kind of ["sun", "mountain", "lines"]) piece(`poster_${kind}`, `${kind[0].toUpperCase()}${kind.slice(1)} Poster`, [B(2, 1, 15, 14, 15, 16, {all: "fp_cream", "-z": `art_poster_${kind}`})], {wall: true, solid: false, recipe: [["fiber", 2], ["dye_red", 1]], hardness: 0.2});
}
piece("clock_dark", "Wall Clock", [B(3, 3, 14, 13, 13, 16, {all: fp("black"), "-z": "art_clock_dark"})], {wall: true, solid: false, recipe: [["iron_ingot", 1], ["glass", 1]], hardness: 0.2});
piece("clock_light", "Wooden Wall Clock", [B(3, 3, 14, 13, 13, 16, {all: fw("oak"), "-z": "art_clock_light"})], {wall: true, solid: false, recipe: wooden(1, ["glass", 1]), hardness: 0.2});
for (const [k, nm] of [["", "Wall Mirror"], ["_black", "Black Mirror"], ["_white", "White Mirror"]]) piece(`mirror${k}`, nm, [B(2, 1, 14, 14, 15, 16, {all: k === "_white" ? fp("white") : k === "_black" ? fp("black") : fw("walnut"), "-z": `art_mirror${k}`})], {wall: true, solid: false, shiny: true, recipe: [["glass", 1], ["#plank", 1]], hardness: 0.2});
piece("mirror_standing", "Standing Mirror", [B(3, 0, 9, 5, 1, 14, fw("walnut")), B(11, 0, 9, 13, 1, 14, fw("walnut")), B(2, 1, 11, 14, 16, 13, {all: fw("walnut"), "-z": "art_mirror"})], {shiny: true, recipe: [["glass", 1], ["#plank", 2]]});

/* ============================================================================================================= kitchen */

for (const [k, tile, body, nm] of [["white", "fr_doors_white", fp("white"), "White"], ["oak", "fr_doors_oak", fw("oak"), "Oak"], ["black", "fr_doors_black", fp("black"), "Black"], ["green", "fr_doors_green", fp("green"), "Green"], ["teal", "fr_doors_teal", fp("teal"), "Teal"], ["coral", "fr_doors_coral", fp("coral"), "Coral"]]) {
  piece(`counter_${k}`, `${nm} Counter`, [B(0, 0, 1, 16, 14, 16, faced(tile, body)), B(0, 14, 0, 16, 16, 16, {all: k === "black" ? "fs_granite" : "fs_marble"})], {container: "pantry", recipe: wooden(4, ["stone", 2])});
}
for (const k of ["white", "oak", "birch"]) piece(`counter_drawers_${k}`, `${k[0].toUpperCase()}${k.slice(1)} Drawer Counter`, [B(0, 0, 1, 16, 14, 16, faced(`fr_drawers_${k}`, k === "white" ? fp(k) : fw(k))), B(0, 14, 0, 16, 16, 16, "fs_marble")], {container: "pantry", recipe: wooden(4, ["stone", 2])});
for (const k of ["white", "oak"]) piece(`sink_kitchen_${k}`, `${k[0].toUpperCase()}${k.slice(1)} Kitchen Sink`, [B(0, 0, 1, 16, 14, 16, faced(`fr_doors_${k}`, k === "white" ? fp(k) : fw(k))), B(0, 14, 0, 16, 16, 16, {all: "fs_marble", top: "ap_sink_top"})], {recipe: wooden(4, ["iron_ingot", 2], ["stone", 2])});
piece("stove", "Stove", [B(0, 0, 1, 16, 14, 16, faced("ap_oven", fm("steel"))), B(0, 14, 0, 16, 16, 16, {all: fm("black"), top: "ap_hob"})], {recipe: [["iron_ingot", 4], ["stone", 2], ["coal", 1]]});
piece("stove_lit", "Stove, Cooking", [B(0, 0, 1, 16, 14, 16, faced("ap_oven", fm("steel"))), B(0, 14, 0, 16, 16, 16, {all: fm("black"), top: "ap_hob_lit"})], {light: 9, item: "stove", noItem: true});
piece("fridge", "Fridge", [B(1, 0, 1, 15, 16, 15, faced("ap_fridge", fm("white")))], {container: "pantry", recipe: [["iron_ingot", 5], ["#plank", 1]]});
piece("fridge_black", "Black Fridge", [B(1, 0, 1, 15, 16, 15, faced("ap_fridge_black", fm("black")))], {container: "pantry", recipe: [["iron_ingot", 5], ["dye_black", 1]]});
for (const k of ["white", "oak", "black", "birch"]) piece(`cabinet_wall_${k}`, `${k[0].toUpperCase()}${k.slice(1)} Wall Cabinet`, [B(0, 6, 8, 16, 16, 16, faced(`fr_wall_${k}`, k === "white" || k === "black" ? fp(k) : fw(k)))], {wall: true, container: "pantry", recipe: wooden(4)});
piece("range_hood", "Range Hood", [B(1, 9, 4, 15, 12, 16, fm("steel")), B(5, 12, 10, 11, 16, 16, fm("steel"))], {wall: true, recipe: [["iron_ingot", 2]]});
piece("microwave", "Microwave", [B(2, 0, 3, 14, 8, 13, {all: fm("black"), "-z": "ap_oven"})], {floor: true, recipe: [["iron_ingot", 2], ["lens", 1]]});
piece("trash_bin", "Bin", [B(4, 0, 4, 12, 10, 12, fm("steel")), B(3, 10, 3, 13, 11, 13, fm("black"))], {rot: false, floor: true, recipe: [["iron_ingot", 1]]});
piece("coffee_machine", "Coffee Machine", [B(3, 0, 3, 13, 3, 13, fm("black")), B(3, 3, 9, 13, 13, 13, fm("black")), B(3, 11, 3, 13, 13, 9, fm("black")), B(6, 3, 5, 10, 8, 8, fm("steel")), B(7, 3, 6, 9, 5, 8, "fc_white")], {floor: true, light: 3, recipe: [["iron_ingot", 3], ["copper_ingot", 1]]});

/* ============================================================================================================ bathroom */

piece("bathtub_head", "Bathtub Head", [B(0, 0, 0, 16, 2, 16, "ap_basin"), B(0, 2, 0, 2, 9, 16, "ap_tubside"), B(14, 2, 0, 16, 9, 16, "ap_tubside"), B(2, 2, 13, 14, 12, 16, "ap_tubside"), B(7, 9, 12, 9, 13, 14, fm("steel")), B(7, 12, 9, 9, 14, 13, fm("steel"))], {recipe: [["clay", 6], ["iron_ingot", 1]]});
piece("bathtub_foot", "Bathtub Foot", [B(0, 0, 0, 16, 2, 16, "ap_basin"), B(0, 2, 0, 2, 9, 16, "ap_tubside"), B(14, 2, 0, 16, 9, 16, "ap_tubside"), B(2, 2, 0, 14, 9, 2, "ap_tubside")], {recipe: [["clay", 4]]});
piece("sink_bath", "Washbasin", [B(6, 0, 6, 10, 9, 10, "fc_white"), B(2, 9, 3, 14, 13, 13, {all: "fc_white", top: "ap_basin"}), B(7, 13, 9, 9, 16, 11, fm("steel")), B(7, 15, 7, 9, 16, 11, fm("steel"))], {recipe: [["clay", 3], ["iron_ingot", 1]]});
piece("toilet", "Toilet", [B(5, 0, 5, 11, 4, 12, "fc_white"), B(4, 4, 3, 12, 8, 12, "fc_white"), B(3, 8, 1.5, 13, 9.5, 11, {all: "fc_white", top: "ap_basin"}), B(3.5, 9.5, 2, 12.5, 10, 10, "fc_white"), B(3, 8, 11, 13, 14, 14.5, "fc_white"), B(2.5, 14, 10.5, 13.5, 15.5, 15, "fc_white"), B(7, 15.5, 12, 9, 16, 13, fm("steel"))], {seat: 9, recipe: [["clay", 4], ["iron_ingot", 1]]});
piece("shower_cabin", "Shower", [B(0, 0, 0, 16, 2, 16, "ap_basin"), B(0, 2, 0, 16, 16, 1, "st_pane"), B(0, 2, 15, 16, 16, 16, "fc_tile_blue"), B(0, 2, 1, 1, 16, 15, "st_pane"), B(15, 2, 1, 16, 16, 15, "st_pane"), B(7, 9, 12, 9, 16, 14, fm("steel")), B(5, 14, 10, 11, 16, 12, fm("steel"))], {alpha: "blend", recipe: [["glass", 3], ["iron_ingot", 2], ["clay", 2]]});
piece("washing_machine", "Washing Machine", [B(1, 0, 1, 15, 16, 15, faced("ap_washer", "fc_white"))], {recipe: [["iron_ingot", 4], ["glass", 1]]});
piece("laundry_basket", "Laundry Basket", [B(3, 0, 3, 13, 12, 13, "fab_weave"), B(4, 12, 4, 12, 13, 12, "fab_blue")], {rot: false, floor: true, recipe: [["fiber", 6]]});

/* ================================================================================================================ media */

piece("tv_unit_oak", "Oak TV Unit", [B(0, 0, 2, 16, 6, 16, faced("fr_doors_oak", fw("oak"))), B(6, 6, 8, 10, 7, 12, fm("black")), B(1, 6, 8, 15, 15, 10, {all: fm("black"), "-z": "ap_tv_off"})], {container: "household", recipe: wooden(4, ["iron_ingot", 2], ["lens", 1])});
piece("tv_unit_white", "White TV Unit", [B(0, 0, 2, 16, 6, 16, faced("fr_doors_white", fp("white"))), B(6, 6, 8, 10, 7, 12, fm("black")), B(1, 6, 8, 15, 15, 10, {all: fm("black"), "-z": "ap_tv_off"})], {container: "household", recipe: wooden(4, ["iron_ingot", 2], ["lens", 1])});
piece("tv_unit_on", "TV Unit, On", [B(0, 0, 2, 16, 6, 16, faced("fr_doors_oak", fw("oak"))), B(6, 6, 8, 10, 7, 12, fm("black")), B(1, 6, 8, 15, 15, 10, {all: fm("black"), "-z": "ap_tv_on"})], {light: 6, item: "tv_unit_oak", noItem: true});
piece("tv_wall", "Wall TV", [B(1, 6, 14, 15, 15, 16, {all: fm("black"), "-z": "ap_tv_off"})], {wall: true, solid: false, recipe: [["iron_ingot", 3], ["lens", 1]], hardness: 0.3});
piece("speaker_box", "Speaker", [B(3, 0, 4, 13, 15, 12, faced("ap_speaker", fw("walnut")))], {floor: true, recipe: wooden(2, ["copper_ingot", 1])});
piece("fish_tank", "Fish Tank", [B(1, 0, 3, 15, 2, 13, fw("dark")), B(1, 2, 3, 15, 12, 13, "st_tank"), B(1, 12, 3, 15, 13, 13, fw("dark"))], {alpha: "blend", light: 4, recipe: [["glass", 4], ["#plank", 2]]});

/* ================================================================================================================ store */

for (let n = 1; n <= 9; n++) piece(`aisle_sign_${n}`, `Aisle Sign ${n}`, [B(1, 2, 7, 15, 16, 9, `st_sign_${n}`)], {ceiling: true, solid: false, rot: true, recipe: [["iron_ingot", 1], ["fiber", 2]], hardness: 0.3});
for (let n = 1; n <= 9; n++) piece(`bin_tag_${n}`, `Bin Number ${n}`, [B(3, 2, 14, 13, 14, 16, {all: fm("steel"), "-z": `st_bin_${n}`})], {wall: true, solid: false, recipe: [["iron_ingot", 1]], hardness: 0.3});
for (const text of ["9", "29", "49", "99"]) piece(`price_tag_${text}`, `Price Tag ${text}`, [B(6, 0, 7, 10, 4, 8, fm("black")), B(1, 4, 7, 15, 13, 8, {all: fm("black"), "-z": `st_price_${text}`})], {floor: true, solid: false, recipe: [["fiber", 1]], hardness: 0.2});
piece("floor_arrow", "Floor Arrow", f => [B(0, 0, 0, 16, 1, 16, {top: `st_arrow_${f}`, all: "fp_cream"})], {floor: true, solid: false, recipe: [["dye_orange", 1], ["chalk", 1]], hardness: 0.2});
piece("shopping_trolley", "Shopping Trolley", [B(2, 2, 2, 14, 3, 14, fm("steel")), B(2, 3, 2, 14, 11, 14, "st_wire"), B(2, 11, 13, 14, 12, 15, fm("steel")), B(2, 0, 2, 4, 2, 4, fm("black")), B(12, 0, 2, 14, 2, 4, fm("black")), B(2, 0, 12, 4, 2, 14, fm("black")), B(12, 0, 12, 14, 2, 14, fm("black")), B(2, 3, 14, 14, 13, 15, "st_wire")], {floor: true, recipe: [["iron_ingot", 3]]});
piece("shopping_basket", "Shopping Basket", [B(3, 0, 5, 13, 5, 11, "st_wire"), B(3, 5, 5, 13, 6, 6, fp("coral")), B(3, 5, 10, 13, 6, 11, fp("coral")), B(3, 0, 5, 13, 1, 11, fp("coral")), B(4, 6, 7, 12, 8, 9, fp("coral"))], {rot: false, floor: true, solid: false, recipe: [["iron_ingot", 1], ["dye_orange", 1]]});
piece("checkout_belt", "Checkout Belt", [B(0, 0, 2, 16, 10, 14, faced(fp("coral"), fp("teal"))), B(0, 10, 3, 16, 12, 13, {all: fm("steel"), top: "ap_belt"})], {recipe: [["iron_ingot", 3], ["#plank", 2]]});
piece("checkout_till", "Checkout Till", [B(0, 0, 2, 16, 10, 14, faced(fp("coral"), fp("teal"))), B(0, 10, 2, 16, 11, 14, fm("steel")), B(3, 11, 4, 13, 13, 12, {all: fm("steel"), top: "ap_till"}), B(5, 13, 8, 11, 16, 10, {all: fm("black"), "-z": "ap_monitor"})], {recipe: [["iron_ingot", 4], ["lens", 1]]});
for (const [k, tile, nm] of [["mugs", "fr_goods_mugs", "Mug Shelf"], ["towels", "fr_goods_towels", "Towel Shelf"], ["plants", "fr_goods_plants", "Plant Shelf"], ["candles", "fr_goods_candles", "Candle Shelf"], ["pans", "fr_goods_pans", "Pan Shelf"], ["toys", "fr_goods_toys", "Toy Shelf"]])
  piece(`goods_${k}`, nm, [B(0, 0, 2, 16, 16, 16, faced(tile, fw("oak")))], {recipe: wooden(5, ["fiber", 2])});
const palletBoxes = n => [B(0, 0, 0, 16, 1, 16, "st_pallet"), B(0, 1, 0, 16, 3, 16, "st_pallet"), ...[0, 1, 2].slice(0, n).map(i => B(1 + i, 3 + i * 4, 1 + i, 15 - i, 7 + i * 4, 15 - i, {top: "st_box_top", "-z": "st_box_art", "+z": "st_box_art", side: "st_box_side"}))];
piece("pallet_flat", "Pallet", [B(0, 0, 0, 16, 1, 16, "st_pallet"), B(0, 1, 2, 16, 3, 5, "st_pallet"), B(0, 1, 11, 16, 3, 14, "st_pallet")], {rot: false, recipe: wooden(3)});
piece("pallet_loaded", "Pallet Of Boxes", palletBoxes(3), {rot: false, recipe: wooden(3, ["#plank", 3])});
piece("flatpack_long", "Long Flat-Pack Box", [B(0, 0, 3, 16, 5, 13, {top: "st_box_top", "-z": "st_box_side", "+z": "st_box_side", side: "st_box_art"})], {recipe: wooden(1, ["fiber", 3])});
piece("flatpack_tall", "Tall Flat-Pack Box", [B(3, 0, 2, 13, 16, 14, {top: "st_box_top", "-z": "st_box_art", "+z": "st_box_side", side: "st_box_side"})], {recipe: wooden(1, ["fiber", 4])});
piece("flatpack_stack", "Stack Of Flat-Pack Boxes", [B(0, 0, 2, 16, 5, 14, {top: "st_box_top", "-z": "st_box_art", side: "st_box_side"}), B(1, 5, 3, 15, 10, 13, {top: "st_box_top", "-z": "st_box_side", side: "st_box_art"}), B(2, 10, 4, 14, 15, 12, {top: "st_box_top", "-z": "st_box_art", side: "st_box_side"})], {recipe: wooden(2, ["fiber", 6])});
piece("flatpack_parcel", "Flat-Pack Parcel", [B(1, 0, 1, 15, 14, 15, {top: "st_box_top", "-z": "st_box_art", "+z": "st_box_side", side: "st_box_side"})], {container: "flatpack", recipe: wooden(2, ["fiber", 6])});
const rackBay = (load, tilesOf) => [B(0, 0, 0, 2, 16, 2, "st_rack"), B(14, 0, 0, 16, 16, 2, "st_rack"), B(0, 0, 14, 2, 16, 16, "st_rack"), B(14, 0, 14, 16, 16, 16, "st_rack"),
  B(0, 0, 0, 16, 2, 2, "st_rack"), B(0, 0, 14, 16, 2, 16, "st_rack"), B(2, 1, 2, 14, 2, 14, fw("pine")), ...(load ? [load] : []), ...(tilesOf ?? [])];
piece("rack_bay", "Storage Rack", rackBay(null), {recipe: [["iron_ingot", 3], ["#plank", 1]]});
piece("rack_bay_boxes", "Rack With Boxes", rackBay(B(1, 2, 3, 15, 14, 13, {top: "st_box_top", "-z": "st_box_art", "+z": "st_box_side", side: "st_box_side"})), {recipe: [["iron_ingot", 3], ["#plank", 1], ["fiber", 3]]});
piece("rack_bay_long", "Rack With Long Boxes", rackBay(B(0, 2, 3, 16, 7, 13, {top: "st_box_top", "-z": "st_box_side", "+z": "st_box_side", side: "st_box_art"}), [B(1, 8, 4, 15, 13, 12, {top: "st_box_top", "-z": "st_box_art", side: "st_box_side"})]), {recipe: [["iron_ingot", 3], ["#plank", 1], ["fiber", 3]]});
piece("rack_bay_stock", "Rack With Stock", rackBay(B(1, 2, 4, 8, 14, 12, {top: "st_box_top", "-z": "st_box_art", side: "st_box_side"}), [B(9, 2, 4, 15, 9, 12, {top: "st_box_top", "-z": "st_box_side", side: "st_box_art"})]), {recipe: [["iron_ingot", 3], ["#plank", 1], ["fiber", 3]]});

/* ============================================================================================================== kids */

piece("kids_table", "Kids Table", [B(1, 6, 1, 15, 8, 15, fp("yellow")), ...legs4(2, 2, 14, 14, 2, 6, fp("red"))], {recipe: wooden(3, ["dye_yellow", 1])});
piece("kids_chair", "Kids Chair", [...legs4(4, 4, 12, 12, 2, 5, fp("blue")), B(4, 5, 4, 12, 6, 12, fp("blue")), B(4, 6, 10, 12, 10, 12, fp("blue"))], {seat: 6, recipe: wooden(2, ["dye_blue", 1])});
piece("toy_blocks", "Toy Blocks", [B(2, 0, 3, 7, 5, 8, fp("red")), B(8, 0, 4, 13, 5, 9, fp("blue")), B(4, 0, 9, 9, 5, 14, fp("yellow")), B(4, 5, 10, 8, 9, 13, fp("green"))], {rot: false, floor: true, solid: false, recipe: [["#plank", 1], ["dye_red", 1]], hardness: 0.1});
piece("toy_bear", "Teddy Bear", [B(4, 0, 5, 12, 6, 11, cloth("orange")), B(5, 6, 6, 11, 11, 10, cloth("orange")), B(4, 10, 7, 6, 12, 9, cloth("orange")), B(10, 10, 7, 12, 12, 9, cloth("orange")), B(7, 7, 5, 9, 9, 6, cloth("cream"))], {rot: true, floor: true, solid: false, recipe: [["fluff_orange", 3]], hardness: 0.1});

/* ============================================================================================================== helpers */

/** Pure function. Piece by key. @example pieceOf("chair_oak").name // "Oak Chair" */
export const pieceOf = key => { const p = CATALOG.find(q => q.key === key); if (!p) throw new Error(`furniture: unknown piece ${key}`); return p; };
