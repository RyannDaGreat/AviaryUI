/**
 * Tile art of the military blocks: sandbags (three region colours), ammo and armoury crates, footlocker, gun rack, razor wire, helipad,
 * evidence locker. 16 x 16, hand drawn from the block colour, so a region palette is a colour change. `militaryTileRecipes()` plugs into
 * textures/recipes.js. Palette: olive, dark steel, brass for latches, one red or amber stencil accent.
 */
import {N, noise, shade, tones} from "../textures/core.js";

const FIVE = [-0.65, -0.3, 0, 0.3, 0.55];
const STEEL = [120, 124, 134], BRASS = [214, 170, 78], STENCIL = [236, 222, 176], RED = [196, 62, 50], AMBER = [236, 170, 52];
/** Rows and columns of the sandbag courses: each bag is 8 wide and 4 tall, every other course shifted by half a bag. */
const BAG_W = 8, BAG_H = 4;

/** Command. Sandbags: staggered stitched bags, lit on top, dark at the seams. */
function sandbags(t, c, r) {
  const sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => {
    const row = Math.floor(y / BAG_H), bx = (x + (row % 2) * (BAG_W / 2)) % BAG_W, by = y % BAG_H;
    if (by === BAG_H - 1 || bx === BAG_W - 1) return sh[0];
    const lit = by === 0 ? 4 : bx === 0 ? 3 : 2;
    return sh[Math.max(1, Math.min(4, lit + (g[y * N + x] > 0.82 ? -1 : g[y * N + x] < 0.12 ? 1 : 0)))];
  });
  for (let row = 0; row < N / BAG_H; row++) for (let k = 0; k < 2; k++) t.set(((k * BAG_W) + (row % 2) * (BAG_W / 2) + 3) % N, row * BAG_H + 1, sh[1]);
}

/** Command. Steel box side: plain plate, a frame, rivets, a stencil bar. `stencil` colours the stencilled label. */
function box(t, c, r, {stencil = STENCIL, strap = false, latch = true} = {}) {
  const sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => {
    const edge = Math.min(x, y, N - 1 - x, N - 1 - y);
    if (edge < 2) return sh[edge === 0 ? (x === 0 || y === 0 ? 4 : 1) : 2];
    return sh[g[y * N + x] > 0.8 ? 1 : 2];
  });
  for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) t.set(x, y, sh[4]);
  if (strap) for (const x of [4, 11]) t.rect(x, 2, 1, 12, sh[1]);
  t.rect(4, 6, 8, 1, stencil); t.rect(4, 8, 5, 1, stencil);
  if (latch) { t.rect(7, 10, 2, 3, BRASS); t.set(7, 10, shade(BRASS, 0.4)); }
}

/** Command. Top of a crate: a lid with a seam. */
function boxTop(t, c, r) {
  box(t, c, r, {latch: false, strap: true});
  t.rect(4, 6, 8, 1, shade(c, -0.4)); t.rect(4, 8, 5, 1, shade(c, -0.4));
}

/** Command. The armoury crate: dark steel with hazard stripes down the front and a big lock. */
function armouryCrate(t, c, r) {
  box(t, c, r, {stencil: RED, latch: false});
  for (let y = 2; y < N - 2; y++) for (const x of [3, 4]) if (((x + y) >> 1) % 2 === 0) t.set(x, y, AMBER);
  t.rect(7, 9, 4, 4, STEEL); t.rect(8, 7, 2, 2, shade(STEEL, 0.4)); t.rect(8, 10, 2, 2, [40, 40, 46]);
}

/** Command. Footlocker: lid line, handle, two straps. */
function footlocker(t, c, r) {
  const sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => sh[g[y * N + x] > 0.8 ? 1 : 2]);
  t.rect(0, 0, N, 1, sh[4]); t.rect(0, 5, N, 1, sh[0]); t.rect(0, 6, N, 1, sh[4]);
  for (const x of [2, 13]) t.rect(x, 1, 1, N - 1, shade(c, -0.7));
  t.rect(6, 8, 4, 1, STEEL); t.rect(6, 9, 1, 2, STEEL); t.rect(9, 9, 1, 2, STEEL);
  t.rect(7, 12, 2, 2, BRASS);
}

/** Command. Gun rack front: a dark back with three slots and the shapes of guns hanging in them. */
function gunRack(t, c, r) {
  const sh = tones(c, FIVE);
  t.each((x, y) => y < 1 || y > 14 || x < 1 || x > 14 ? sh[1] : shade(c, -0.8));
  for (const y of [3, 8, 13]) t.rect(1, y, 14, 1, sh[3]);
  for (const [y, len] of [[2, 11], [7, 9], [12, 12]]) {
    t.rect(2, y, len, 1, [46, 48, 56]); t.rect(2, y + 1, 3, 1, [96, 70, 44]);
  }
}

/** Coil loops of the razor wire: loop centres (x), the row of the coil's middle, and its half height and half width in px. */
const COIL_X = [2.5, 6.5, 10.5, 14.5], COIL_Y = 11.5, COIL_RY = 3.2, COIL_RX = 3.4, COIL_INNER = 0.5;

/** Command. Razor wire: a coil of overlapping loops low in the tile, a barb at the top of each loop. Cutout tile (the cross quad is a block tall, the wire 8/16). */
function razorWire(t) {
  t.each(() => [0, 0, 0, 0]);
  const dark = shade(STEEL, -0.3), light = shade(STEEL, 0.3);
  for (const cx of COIL_X) {
    t.ellipse(cx, COIL_Y, COIL_RX, COIL_RY, (nd, dx, dy) => (nd > COIL_INNER ? (dy < 0 ? light : dark) : null));
    t.set(Math.round(cx), Math.floor(COIL_Y - COIL_RY) - 1, [200, 204, 212]);
  }
  for (const x of [0, 1, 14, 15]) t.set(x, 15, STEEL);
}

/** Command. Helipad surface: grey concrete with a yellow ring-less H and edge dashes. */
function helipad(t, c, r) {
  const sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => sh[g[y * N + x] > 0.85 ? 1 : g[y * N + x] < 0.1 ? 3 : 2]);
  t.rect(3, 3, 2, 10, AMBER); t.rect(11, 3, 2, 10, AMBER); t.rect(3, 7, 10, 2, AMBER);
  for (const x of [0, 8]) t.rect(x, 0, 4, 1, STENCIL);
}

/** Command. Side of a helipad plate: the same grey concrete, unpainted, with a darker lower edge (the H is only on the top). */
function helipadSide(t, c, r) {
  const sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => (y === N - 1 ? sh[1] : sh[g[y * N + x] > 0.85 ? 1 : g[y * N + x] < 0.1 ? 3 : 2]));
}

/** Command. Evidence locker: a pale cabinet with number tags and a red seal. */
function evidenceLocker(t, c, r) {
  box(t, c, r, {stencil: shade(c, -0.2), latch: false});
  t.rect(3, 3, 10, 3, shade(c, 0.5)); t.rect(3, 3, 10, 1, shade(c, 0.8)); t.rect(5, 4, 2, 1, [40, 40, 46]); t.rect(8, 4, 3, 1, [40, 40, 46]);
  t.rect(7, 9, 2, 3, RED); t.rect(6, 10, 4, 1, RED);
}

/** Names of military tiles with see-through pixels. */
export const MILITARY_CUTOUT = new Set(["razor_wire_tile"]);

/**
 * Query. Tile name to painter for the military tiles.
 *
 * @returns {Record<string, Function>} name to painter (tile, colour, rng, name)
 */
export function militaryTileRecipes() {
  return {
    sandbag_tan: sandbags, sandbag_olive: sandbags, sandbag_snow: sandbags,
    ammo_crate_side: (t, c, r) => box(t, c, r, {strap: true}), ammo_crate_top: boxTop,
    armoury_crate_side: armouryCrate, armoury_crate_top: boxTop,
    footlocker_side: footlocker, gun_rack_front: gunRack,
    ...vehicleTileRecipes(),
    razor_wire_tile: razorWire, helipad_pad: helipad, helipad_side: helipadSide, evidence_side: evidenceLocker,
  };
}

/** Command. Vehicle hull plate: panels with seams and rivets in the block colour. */
function hullPlate(t, c, r) {
  const sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => sh[g[y * N + x] > 0.82 ? 1 : g[y * N + x] < 0.12 ? 3 : 2]);
  for (const k of [0, 8]) { t.rect(0, k, N, 1, sh[0]); t.rect(k, 0, 1, N, sh[0]); t.rect(0, k + 1, N, 1, sh[4]); t.rect(k + 1, 0, 1, N, sh[4]); }
  for (const [x, y] of [[2, 2], [5, 2], [2, 5], [10, 10], [13, 10], [10, 13], [2, 10], [13, 2]]) t.set(x, y, sh[4]);
}

/** Command. Tank track: dark links with lighter pins. */
function tread(t, c, r) {
  const sh = tones(c, FIVE);
  t.each((x, y) => (y % 4 === 3 ? sh[0] : x < 2 || x > 13 ? sh[1] : sh[2]));
  for (let y = 0; y < N; y += 4) { t.set(4, y + 1, sh[4]); t.set(11, y + 1, sh[4]); t.rect(6, y, 4, 1, sh[3]); }
  void r;
}

/** Command. Tyre wall (the two faces that look out of the vehicle's side): a rubber ring, a steel rim with four wheel nuts, a hub cap. */
function tire(t, c, r) {
  const sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => sh[g[y * N + x] > 0.7 ? 1 : 2]);
  t.rect(1, 1, 14, 14, sh[3]); t.rect(2, 2, 12, 12, sh[2]); // raised sidewall bead
  t.rect(4, 4, 8, 8, shade(STEEL, -0.35)); t.rect(5, 5, 6, 6, STEEL); t.rect(6, 6, 4, 4, shade(STEEL, 0.4)); t.rect(7, 7, 2, 2, shade(STEEL, -0.5));
  for (const [x, y] of [[5, 5], [10, 5], [5, 10], [10, 10]]) t.set(x, y, shade(STEEL, -0.6));
}

/** Command. Tyre tread (the rolling faces): two rows of staggered rubber lugs split by a centre groove, a smooth shoulder at each edge. */
function tireTread(t, c, r) {
  const sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => {
    if (x === 0 || x === N - 1) return sh[1];
    if (x === HALF_N - 1 || x === HALF_N) return sh[0]; // centre groove
    const shift = x < HALF_N ? 0 : LUG_PITCH / 2, gap = (y + shift) % LUG_PITCH === 0;
    return gap ? sh[0] : sh[(y + shift) % LUG_PITCH === 1 ? 3 : g[y * N + x] > 0.8 ? 1 : 2];
  });
}

/** Half the tile width, and the rows from one tread lug to the next (one dark gap row, a lit leading row, then rubber). */
const HALF_N = N / 2, LUG_PITCH = 4;

/** Command. Driver console top: a small dash with a dial and a red lamp. */
function consoleTop(t, c, r) {
  const sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => sh[g[y * N + x] > 0.85 ? 1 : 2]);
  t.rect(2, 2, 12, 12, shade(c, -0.7)); t.rect(3, 3, 5, 5, STENCIL); t.rect(4, 4, 3, 3, [40, 44, 52]); t.rect(10, 4, 3, 3, RED); t.rect(4, 10, 8, 2, AMBER);
}

/** Command. Vehicle seat: an upholstered cushion with a piped edge and three tuck rolls. */
function seat(t, c, r) {
  // upholstered cushion: a dark seam and a piped edge all round, three tuck rolls inside (lit left column, sewn right column);
  // a quilted grid read as a chocolate bar
  const ROLL = 4, ROLL_START = 2, sh = tones(c, FIVE), g = noise(r, 8);
  t.each((x, y) => {
    if (x === 0 || y === 0 || x === N - 1 || y === N - 1) return sh[0];
    if (x === 1 || y === 1) return sh[3];
    if (x === N - 2 || y === N - 2) return sh[1];
    const k = (x - ROLL_START) % ROLL;
    return k === 0 ? sh[3] : k === ROLL - 1 ? sh[1] : sh[g[y * N + x] > 0.8 ? 1 : 2];
  });
}

/** Query. Tile name to painter for the vehicle tiles. */
export function vehicleTileRecipes() {
  return {hull_plate_olive: hullPlate, hull_plate_tan: hullPlate, hull_plate_snow: hullPlate, police_white_plate: hullPlate, police_blue_plate: hullPlate,
    tread_tile: tread, tire_tile: tire, tire_tread: tireTread, console_top: consoleTop, console_side: hullPlate, seat_tile: seat, siren_red_tile: siren([255, 230, 220]), siren_blue_tile: siren([220, 235, 255])};
}

/** Command. Siren lens: a flat bright square with a lighter centre and a dark rim. */
const siren = base => (t, c) => {
  t.fill(shade(c, -0.4)); t.rect(1, 1, 14, 14, c); t.rect(4, 4, 8, 8, shade(c, 0.5)); t.rect(6, 6, 4, 4, base);
};
