/**
 * The gates of the funfair themes: seven styles of entrance in the south fence, each two towers and a sign over the walk, all inside x -8..8 and z HALF-2..HALF+2 (the gate's part
 * of the plan). The walk is open between the towers (GATE.half either side of the middle).
 */
import {ID} from "../blocks.js";
import {GATE, HALF} from "./layout.js";
import {plasterOf} from "./rides.js";

const slab = key => ID[`plaster_${key}_slab`];

/** Command. The classic: two striped towers with a slab roof and a lamp each, a yellow sign board and a string of lights over the walk. */
function towers(f, {colours: {main, trim, accent}, lamp}) {
  const top = GATE.height, z = HALF;
  for (const side of [-1, 1]) {
    const xa = Math.min(side * GATE.half - 1, side * GATE.half + 1), xb = Math.max(side * GATE.half - 1, side * GATE.half + 1);
    for (let y = 1; y <= top; y++) f.fill(xa, y, z - 1, xb, y, z + 1, y & 2 ? plasterOf(main) : plasterOf(trim));
    f.fill(xa, top + 1, z - 1, xb, top + 1, z + 1, slab(main));
    f.set(side * GATE.half, top + 2, z, ID[lamp]);
  }
  f.fill(-GATE.half + 1, top - 2, z, GATE.half - 1, top, z, plasterOf(accent));
  f.fill(-GATE.half + 1, top - 3, z, GATE.half - 1, top - 3, z, ID[lamp]);
  for (let x = -GATE.half + 2; x <= GATE.half - 2; x += 2) f.set(x, top - 1, z, plasterOf(main));
}


/** Command. Haunted: two black pillars with spikes and a skull stack at the foot, an iron bar arch between them with hanging bars, cobwebs and pumpkin lanterns. */
function crypt(f, {colours: {main, accent}, lamp}) {
  const z = HALF, bars = ID.cage_bars;
  for (const side of [-1, 1]) {
    const x = side * GATE.half;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let y = 1; y <= 10; y++) f.set(x + dx, y, z + dz, y % 4 === 0 ? plasterOf(main) : ID.plaster_black);
    f.fill(x - 1, 11, z - 1, x + 1, 11, z + 1, slab("black"));
    f.fill(x, 12, z, x, 14, z, ID.fence); f.set(x, 15, z, ID[lamp]);
    f.set(x - side * 2, 1, z + 1, ID.bone_block); f.set(x - side * 2, 2, z + 1, ID.bone_block); f.set(x - side * 2, 1, z - 1, ID.pumpkin);
    f.set(x + side * 2, 1, z + 1, ID.pumpkin); f.set(x + side * 2, 2, z + 1, ID.fairy_warm);
  }
  f.fill(-GATE.half + 1, 9, z, GATE.half - 1, 10, z, ID.plaster_black);
  f.fill(-GATE.half + 1, 11, z, GATE.half - 1, 11, z, plasterOf(accent));
  for (let x = -GATE.half + 1; x <= GATE.half - 1; x += 2) f.fill(x, 7, z, x, 8, z, bars);
  for (const x of [-GATE.half + 1, GATE.half - 1]) f.set(x, 6, z, ID.web);
  for (let x = -GATE.half + 2; x <= GATE.half - 2; x += 2) f.set(x, 12, z, ID.fence);
}

/** Command. Water park: two white pillars with a wave pattern in blue, a curved white arch between them with a teal band and a glass blue sign, blue lights. */
function arch(f, {colours: {main, trim, accent}, lamp}) {
  const z = HALF;
  for (const side of [-1, 1]) {
    const x = side * GATE.half;
    for (let y = 1; y <= 8; y++) f.fill(x - 1, y, z - 1, x + 1, y, z + 1, (y >> 1) & 1 ? plasterOf(accent) : plasterOf(trim));
    f.fill(x - 1, 9, z - 1, x + 1, 9, z + 1, plasterOf(main));
    f.set(x, 10, z, ID[lamp]);
  }
  for (let u = -GATE.half + 1; u <= GATE.half - 1; u++) {
    const y = 9 + Math.round(3 * (1 - (u / GATE.half) ** 2));
    f.set(u, y, z, plasterOf(trim)); f.set(u, y + 1, z, plasterOf(main)); f.set(u, y - 1, z, u & 1 ? ID.glass_blue : plasterOf(accent));
  }
  f.fill(-2, 10, z, 2, 11, z, ID.glass_blue);
  for (let u = -GATE.half + 1; u <= GATE.half - 1; u += 2) f.set(u, 8, z, ID[lamp]);
}

/** Command. Medieval: two round-ish stone towers with battlements and red banners, a wall with a gap over the walk, and a portcullis of iron bars. */
function castle(f, {colours: {accent}}) {
  const z = HALF, brick = ID.stone_brick;
  for (const side of [-1, 1]) {
    const x = side * GATE.half;
    for (let y = 1; y <= 12; y++) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) f.set(x + dx, y, z + dz, y === 6 || y === 11 ? ID.keep_brick : brick);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if ((dx + dz) & 1) f.set(x + dx, 13, z + dz, brick); else f.set(x + dx, 13, z + dz, 0);
    f.fill(x, 1, z + 2, x, 2, z + 2, 0);
    f.set(x, 8, z + 2, ID.cage_bars); // arrow slit toward the road
    f.fill(x, 13, z, x, 17, z, ID.fence); f.fill(x + side, 16, z, x + side, 17, z, plasterOf(accent)); f.fill(x + 2 * side, 16, z, x + 2 * side, 17, z, plasterOf(accent));
  }
  f.fill(-GATE.half + 1, 9, z, GATE.half - 1, 11, z, brick);
  for (let x = -GATE.half + 1; x <= GATE.half - 1; x += 2) f.set(x, 12, z, brick);
  for (let x = -GATE.half + 1; x <= GATE.half - 1; x++) f.fill(x, 7, z, x, 8, z, x & 1 ? ID.cage_bars : 0); // the portcullis, raised
}

/** Command. Space: two white rockets with red noses and fins flanking the walk, a blue sign arch and moon lamps. */
function rocket(f, {colours: {trim, accent}, lamp}) {
  const z = HALF;
  for (const side of [-1, 1]) {
    const x = side * GATE.half;
    for (let y = 2; y <= 8; y++) f.fill(x - 1, y, z - 1, x + 1, y, z + 1, y === 5 ? plasterOf(trim) : ID.plaster_white);
    f.fill(x - 1, 9, z - 1, x + 1, 9, z + 1, plasterOf(accent)); f.fill(x, 10, z, x, 12, z, plasterOf(accent)); f.set(x, 13, z, ID[lamp]);
    f.set(x - 2 * side, 1, z, plasterOf(accent)); f.set(x + 2 * side, 1, z, plasterOf(accent)); f.set(x - 2 * side, 2, z, plasterOf(accent)); f.set(x + 2 * side, 2, z, plasterOf(accent));
    f.set(x, 6, z + 2, ID.glass_blue); f.set(x, 4, z + 2, ID.glass_blue);
    f.fill(x - 1, 1, z - 1, x + 1, 1, z + 1, ID.iron_plate);
  }
  f.fill(-GATE.half + 1, 9, z, GATE.half - 1, 10, z, plasterOf(trim));
  for (let x = -GATE.half + 1; x <= GATE.half - 1; x++) f.set(x, 8, z, x & 1 ? ID[lamp] : ID.plaster_black);
}

/** Command. Harvest fair: a red barn front, two posts with white X braces, a gabled top with a hay loft door, hay bales either side. */
function barn(f, {colours: {main, trim, accent}}) {
  const z = HALF;
  for (const side of [-1, 1]) {
    const x = side * GATE.half;
    for (let y = 1; y <= 8; y++) f.fill(x - 1, y, z, x + 1, y, z, plasterOf(accent));
    f.fill(x - 1, 1, z + 1, x + 1, 1, z + 1, ID.hay_bale); f.fill(x - 1, 2, z + 1, x, 2, z + 1, ID.hay_bale);
    for (let k = 0; k < 3; k++) { f.set(x - 1 + k, 2 + k, z + 1, plasterOf(trim)); f.set(x + 1 - k, 2 + k, z + 1, plasterOf(trim)); } // the X
  }
  for (let u = -GATE.half; u <= GATE.half; u++) f.set(u, 8, z, plasterOf(accent));
  for (let row = 0; row <= 3; row++) f.fill(-GATE.half + 1 + row, 9 + row, z, GATE.half - 1 - row, 9 + row, z, row === 3 ? ID.thatch : plasterOf(main));
  f.fill(-1, 10, z, 1, 11, z, ID.oak_planks); f.fill(0, 10, z, 0, 11, z, 0);
  f.set(0, 12, z, ID.lantern_paper_warm);
}

/** Command. Carnival: two striped tent poles with yellow pennants, a scalloped red and white valance across, and strings of bulbs. */
function bigtop(f, {colours: {main, trim, accent}, lamp}) {
  const z = HALF;
  for (const side of [-1, 1]) {
    const x = side * GATE.half;
    for (let y = 1; y <= 11; y++) f.fill(x - 1, y, z - 1, x + 1, y, z + 1, y & 2 ? plasterOf(main) : plasterOf(trim));
    f.fill(x, 12, z, x, 15, z, ID.fence); f.fill(x + side, 14, z, x + 2 * side, 15, z, plasterOf(accent));
  }
  for (let u = -GATE.half + 2; u <= GATE.half - 2; u++) {
    f.set(u, 10, z, u & 1 ? plasterOf(main) : plasterOf(trim));
    f.set(u, 9, z, u & 1 ? slab(main) : slab(trim));
    f.set(u, 8, z, ID[lamp]);
  }
}

/** The gate styles by name (layout.js THEMES `gate`). */
const STYLES = {towers, crypt, arch, castle, rocket, barn, bigtop};

/**
 * Command. Draws a theme's gate into a park frame (x east, z south, y up from the ground top, see themepark/plan.js frameOf).
 *
 * @param {object} f - park frame @param {object} look - the theme
 */
export function drawGate(f, look) {
  const style = STYLES[look.gate];
  if (!style) throw new Error(`funfair: no gate style "${look.gate}"`);
  style(f, look);
}
