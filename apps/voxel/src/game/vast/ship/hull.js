/**
 * The outside of the starship Hesper: the solid forms (secondary hull, neck, saucer, bridge, Lantern, pylons, nacelles) before any room
 * is cut into them, and the paint on the finished hull (trim lines, running lights, the crest, glowing intakes and drive strips).
 */
import {ID} from "../../blocks.js";
import {d8} from "../kit.js";
import {octSlab, octTube, cellIndex, inModel} from "./shapes.js";
import {SAUCER, BRIDGE, LANTERN, HULL, NECK, NACELLE, PYLON, AIR, U, V0, V1, NH} from "./layout.js";

/** Running lights: one lit cell every RUNNING_STEP cells round a ring. */
const RUNNING_STEP = 6;
/** The crest on the saucer's back: its middle (cells behind the bow edge), the octagon radius, the arm length and the lit middle's radius. */
const CREST = {back: 48, r: 4, arm: 6, lit: 1.5};
/** The dark ring painted on the saucer's back (octagon radii). */
const BACK_RING = [50, 51];
/** Nacelle paint: the glowing drive strip on the inner side (rows round the middle, v range) and the dark ridge on top. */
const DRIVE_STRIP = {rows: 1, v0: 24, v1: 110};

/**
 * Pure function. Radius of the secondary hull at v (0 outside it): it narrows by one per cell over the bow taper.
 *
 * @example hullRadius(HULL.v0) // 8
 * @example hullRadius(0) // 13
 * @example hullRadius(HULL.v1 + 1) // 0
 */
export const hullRadius = v => v < HULL.v0 || v > HULL.v1 ? 0 : Math.min(HULL.r, HULL.r - HULL.taper + (v - HULL.v0));

/**
 * Pure function. Whether a (u, h) of the secondary hull's full section is inside its shell (a cell rooms may use). The shell is the ring past r - 1: one cell thick on the axes, and no inside cell touches the sky (d8 grows by at most one per step).
 *
 * @example inTube(0, 13) // true
 * @example inTube(12, 13) // false (the shell)
 */
export const inTube = (u, h) => d8(u, h - HULL.ch) <= HULL.r - 1;

/**
 * Pure function. The neck's v range [front, back] at row h (it sweeps forward one cell every two rows going up), or null off its rows.
 *
 * @example neckRange(NECK.h0) // [-24, -6]
 * @example neckRange(NECK.h1) // [-33, -15]
 */
export const neckRange = h => {
  if (h < NECK.h0 || h > NECK.h1) return null;
  const s = Math.floor((h - NECK.h0) / 2);
  return [NECK.front - s, NECK.back - s];
};

/**
 * Pure function. The pylon's middle row at |u| (a straight slope from the hull to the nacelle).
 *
 * @example pylonRow(PYLON.u0) // 17
 * @example pylonRow(PYLON.u1) // 47
 */
export const pylonRow = au => PYLON.h0 + Math.round((au - PYLON.u0) * (PYLON.h1 - PYLON.h0) / (PYLON.u1 - PYLON.u0));

/**
 * Pure function. Radius of a nacelle at v: full along its length, one less per cell over the last cells of its tail, 0 off it.
 *
 * @example nacelleRadius(50) // 5
 * @example nacelleRadius(NACELLE.v1) // 1
 */
export const nacelleRadius = v => v < NACELLE.v0 || v > NACELLE.v1 ? 0 : Math.min(NACELLE.r, NACELLE.v1 - v + 1);

/**
 * Command. Lays down every solid form of the ship.
 *
 * @param {object} g - grid (shapes.js)
 */
export function buildSolids(g) {
  const plate = ID.hull_plate, cv = SAUCER.cv;
  octTube(g, 0, HULL.ch, hullRadius, HULL.v0, HULL.v1, plate);
  for (let h = NECK.h0; h <= NECK.h1; h++) { const [a, b] = neckRange(h); g.fill(-NECK.half, h, a, NECK.half, h, b, plate); }
  for (const [h, r] of SAUCER.plates) octSlab(g, 0, cv, r, h, h, plate);
  for (const d of SAUCER.decks) octSlab(g, 0, cv, d.R, d.f, d.f + AIR + 1, plate);
  octSlab(g, 0, cv, BRIDGE.R, BRIDGE.f, BRIDGE.roof, plate);
  octSlab(g, 0, cv, BRIDGE.cap, BRIDGE.roof + 1, BRIDGE.roof + 1, plate);
  for (const [h, r] of LANTERN.under) octSlab(g, 0, cv, r, h, h, plate);
  octSlab(g, 0, cv, LANTERN.R, LANTERN.f, LANTERN.ceil, plate);
  for (const side of [-1, 1]) {
    for (let au = PYLON.u0; au <= PYLON.u1; au++) { const hc = pylonRow(au); g.fill(side * au, hc - 1, PYLON.v0, side * au, hc + 1, PYLON.v1, plate); }
    octTube(g, side * NACELLE.u, NACELLE.ch, nacelleRadius, NACELLE.v0, NACELLE.v1, plate);
  }
}

/**
 * Command. Sets a cell only where it is bare hull (paint never fills air or covers glass, a ladder or a console).
 */
const paint = (g, u, h, v, id) => { const old = g.get(u, h, v); if (old === ID.hull_plate || old === ID.hull_dark || old === ID.hull_panel) g.set(u, h, v, id); };

/**
 * Command. Paints the finished hull: saucer rim band and trims, running lights, the crest, the secondary hull's spine and bow light,
 * the neck's leading edge, the nacelles' intakes, drive strips and ridges, the pylons' edges.
 *
 * @param {object} g - grid
 */
export function paintHull(g) {
  const cv = SAUCER.cv, rim = SAUCER.decks[1], top = SAUCER.decks[2];
  for (let sv = -rim.R; sv <= rim.R; sv++) for (let su = -rim.R; su <= rim.R; su++) {
    const r = d8(su, sv), v = sv + cv, lit = (su + sv) % RUNNING_STEP === 0;
    if (r > rim.R - 1 && r <= rim.R) {
      for (let h = rim.f + 1; h <= rim.f + AIR; h++) paint(g, su, h, v, ID.hull_panel);
      paint(g, su, rim.f, v, lit ? ID.hull_lit : ID.hull_dark); paint(g, su, rim.f + AIR + 1, v, ID.hull_dark);
    }
    if (r > top.R - 1 && r <= top.R) for (let h = top.f; h <= top.f + AIR + 1; h++) paint(g, su, h, v, ID.tile_white); // the upper deck's wall is light like the tops
    if (r > BACK_RING[0] - 1 && r <= BACK_RING[1]) paint(g, su, top.f + AIR + 2, v, ID.hull_dark);
    const [h58, r58] = SAUCER.plates[3], [h41, r41] = SAUCER.plates[1];
    if (r > r58 - 1 && r <= r58 && lit) paint(g, su, h58, v, ID.hull_lit);
    if (r > r41 - 1 && r <= r41 && lit) paint(g, su, h41, v, ID.hull_lit);
    const cz = sv + CREST.back; // the crest: an octagon with four arms, its middle lit
    if (d8(su, cz) <= CREST.r || (Math.abs(su) <= 1 && Math.abs(cz) <= CREST.arm) || (Math.abs(cz) <= 1 && Math.abs(su) <= CREST.arm))
      paint(g, su, top.f + AIR + 2, v, d8(su, cz) <= CREST.lit ? ID.hull_lit : ID.hull_dark);
  }
  for (let v = HULL.v0 + HULL.taper; v <= HULL.v1; v++) { paint(g, 0, HULL.ch + HULL.r, v, ID.hull_dark); paint(g, 0, HULL.ch - HULL.r, v, ID.hull_dark); }
  for (let h = HULL.ch - 4; h <= HULL.ch + 4; h++) for (let u = -4; u <= 4; u++) if (d8(u, h - HULL.ch) <= 4) paint(g, u, h, HULL.v0, ID.hull_lit);
  for (let h = NECK.h0; h <= NECK.h1; h++) { const [a] = neckRange(h); for (let u = -NECK.half; u <= NECK.half; u++) paint(g, u, h, a, ID.hull_dark); }
  for (const side of [-1, 1]) {
    const nu = side * NACELLE.u;
    for (let h = NACELLE.ch - NACELLE.r; h <= NACELLE.ch + NACELLE.r; h++) for (let u = nu - NACELLE.r; u <= nu + NACELLE.r; u++) {
      const r = d8(u - nu, h - NACELLE.ch);
      if (r <= NACELLE.r) paint(g, u, h, NACELLE.v0, r <= NACELLE.intake ? ID.core_glow : ID.hull_dark);
    }
    for (let v = DRIVE_STRIP.v0; v <= DRIVE_STRIP.v1; v++) {
      for (let dh = -DRIVE_STRIP.rows; dh <= DRIVE_STRIP.rows; dh++) paint(g, nu - side * NACELLE.r, NACELLE.ch + dh, v, ID.hull_lit);
      paint(g, nu, NACELLE.ch + NACELLE.r, v, ID.hull_dark);
    }
    for (let au = PYLON.u0; au <= PYLON.u1; au++) { const hc = pylonRow(au); for (let h = hc - 1; h <= hc + 1; h++) paint(g, side * au, h, PYLON.v0, ID.hull_dark); }
  }
}

/**
 * Command. Makes the ship two-tone: every bare slate plate with the sky right above it turns light (tile_white), so the tops of the
 * saucer steps, the secondary hull, the nacelles and the pylons are light over a dark belly.
 *
 * @param {object} g - grid @param {Uint8Array} sky - shapes.js outsideAir of the grid
 * @returns {number} cells made light
 */
export function lightTops(g, sky) {
  const up = [];
  for (let h = 0; h < NH - 1; h++) for (let v = V0; v <= V1; v++) for (let u = -U; u <= U; u++)
    if (g.get(u, h, v) === ID.hull_plate && inModel(u, h + 1, v) && sky[cellIndex(u, h + 1, v)] === 1) up.push([u, h, v]);
  for (const [u, h, v] of up) g.set(u, h, v, ID.tile_white);
  return up.length;
}
