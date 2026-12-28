/**
 * Ropeway generator: a red canyon in the late afternoon, its walls banded rust, sandstone and buff, a dry river bed on its floor and a
 * stone arch across it to the south. A wire runs from the station on the west wall over the canyon to three ledges on the east wall,
 * low, middle and high, each with a painted house. The station holds the spring drum that drives the winch, three counterweight hooks
 * and the lever that sends the car. mech/ropeway.js runs the car.
 */
import {makeColumn} from "../kit.js";
import {makeNoise, fbm2} from "../../noise.js";
import {B, scatter, placeNotes} from "./common.js";
import {AGES} from "../catalog.js";
import {ROPE, ROPE_STOPS, ROPE_LEDGES, ROPE_STATION, ROPE_LEDGE_THINGS, ROPE_THIRD, ROPE_VAULT, ROPE_ARRIVAL} from "../placeLayouts.js";
import {weightCell, weightLever, chainCells, drumCells} from "./ropeShapes.js";

const NOTES = AGES.find(a => a.id === "ropeway").notes;
const F = ROPE.floor;
/** The walls: how far they wander outward (blocks) and over what length; rise per block past the wall foot (steep, with some terraces). */
const WANDER = 3, WANDER_SCALE = 22, WALL_RISE = 6, TERRACE = 4;
/** Rock bands up the walls: thickness in blocks of each band in turn. */
const BANDS = [["rustrock", 4], ["sandstone", 2], ["rustrock", 3], ["adobe", 2], ["rustrock", 5], ["sandstone", 1]];
const BAND_TOTAL = BANDS.reduce((s, [, n]) => s + n, 0);
/** The dry river bed: its swing (blocks), the length of a swing, half width. Plants: shares of floor and rim cells. */
const BED_SWING = 6, BED_WAVE = 26, BED_HALF = 2.5, BRUSH_CHANCE = 0.04, CACTUS_CHANCE = 0.008;
/** The arch: its half thickness (z), band thickness (y), and how far its ends drop below its crown. */
const ARCH_HALF = 1, ARCH_BAND = 3, ARCH_SAG = 14;
/** Ledges: air above the floor, and the depth of the stone slab under it. */
const LEDGE_AIR = 6, LEDGE_SLAB = 3;
/** Houses: wall height; dwellings set into the walls with no way in ([wall side -1 west / 1 east, z, floor y, paint]). */
const HOUSE_H = 4;
const DWELLINGS = [[-1, -30, 56, "plaster_white"], [-1, 22, 44, "plaster_yellow"], [1, 16, 54, "plaster_white"], [-1, -18, 64, "plaster_orange"], [1, 30, 62, "plaster_white"]];

/** Query. Ground top at a cell: the canyon floor, then walls rising steeply in terraces to the rim. */
function groundTop(n, x, z) {
  const foot = ROPE.half + WANDER * (0.5 + 0.5 * fbm2(n.n2, z / WANDER_SCALE, x < 0 ? 0 : 7, 2)), d = Math.abs(x) - foot;
  if (d <= 0) return F;
  const rise = d * WALL_RISE;
  return Math.min(ROPE.rim, F + Math.ceil(rise / TERRACE) * TERRACE);
}

/**
 * Pure function. The floor's top block y of the ledge covering a cell, or undefined off the ledges.
 *
 * @example ledgeFloor(-23, 6) // 50
 * @example ledgeFloor(0, 0) // undefined
 */
function ledgeFloor(x, z) {
  return ROPE_LEDGES.find(l => x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1)?.floor;
}

/** Pure function. The rock band at height y. @example bandAt(36) // "rustrock" */
function bandAt(y) {
  let k = ((y % BAND_TOTAL) + BAND_TOTAL) % BAND_TOTAL;
  for (const [key, n] of BANDS) { if (k < n) return key; k -= n; }
  return BANDS[0][0];
}

/** Command. Floor, walls, river bed and plants of one column. */
function drawGround(c, n, seed) {
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    const h = groundTop(n, x, z);
    c.set(x, 0, z, B("bedrock"));
    for (let y = 1; y <= h; y++) c.set(x, y, z, B(y > F ? bandAt(y) : y >= F - 2 ? "sand" : "sandstone"));
    const bed = Math.abs(x - BED_SWING * Math.sin(z / BED_WAVE)) < BED_HALF;
    if (h === F && bed) c.set(x, F, z, B("gravel"));
    else if (h === F || h === ROPE.rim) c.set(x, h, z, B("sand"));
    if (bed || (h !== F && h !== ROPE.rim)) continue;
    const r = scatter(seed, x, h, z);
    if (r < CACTUS_CHANCE) c.box(x, h + 1, z, x, h + 2, z, B("plant_cactus"));
    else if (r < BRUSH_CHANCE) c.set(x, h + 1, z, B("dry_brush"));
  }
}

/** Command. The stone arch across the canyon. */
function drawArch(c) {
  const a = ROPE.arch, span = ROPE.half + WANDER + 2;
  for (let x = -span; x <= span; x++) {
    const y = Math.round(a.top - ARCH_SAG * (x / span) ** 2);
    c.box(x, y - ARCH_BAND + 1, a.z - ARCH_HALF, x, y, a.z + ARCH_HALF, B("sandstone"));
  }
}

/** Command. A ledge: air cut into the wall above a stone slab with a plank deck; and a post where the wire meets it. */
function drawLedge(c, k) {
  const l = ROPE_LEDGES[k], [sx, sy, sz] = ROPE_STOPS[k], lip = sx < 0 ? l.x1 : l.x0, z = Math.floor(sz) - 2;
  c.box(l.x0, l.floor + 1, l.z0, l.x1, l.floor + LEDGE_AIR, l.z1, 0);
  c.box(l.x0, l.floor - LEDGE_SLAB, l.z0, l.x1, l.floor, l.z1, B("sandstone_brick"));
  c.box(l.x0, l.floor, l.z0, l.x1, l.floor, l.z1, B("oak_planks"));
  c.box(lip, sy, z, lip, sy + 3, z, B("oak_log"));
  c.set(lip, sy + 4, z, B("fence"));
}

/** Command. A painted house with a terracotta roof, a door on the canyon side and a window. */
function drawHouse(c, h, y0, doorZ) {
  c.shell(h.x0, y0 - 1, h.z0, h.x1, y0 + HOUSE_H - 1, h.z1, B(h.wall), 0); // from the floor row: a shell that starts above it fills the room with a block floor one row too high (things set at floor+1 end up inside it)
  c.box(h.x0, y0 - 1, h.z0, h.x1, y0 - 1, h.z1, B("oak_planks")); // the ledge's own floor
  c.box(h.x0 - 1, y0 + HOUSE_H, h.z0 - 1, h.x1, y0 + HOUSE_H, h.z1 + 1, B("tile_terracotta"));
  c.box(h.x0, y0, doorZ, h.x0, y0 + 1, doorZ, 0);
  c.set(h.x0, y0 + 1, doorZ - 2, B("glass"));
  c.set(h.x0 + 1, y0 + HOUSE_H - 1, h.z0 + 1, B("lantern_hanging"));
}

/** Command. A dwelling set into a wall: a painted box with a lit window and a roof lip, no way in. */
function drawDwelling(c, [side, z, y, paint]) {
  const x0 = side * (ROPE.half - 1), x1 = side * (ROPE.half + 2);
  c.box(Math.min(x0, x1), y, z - 2, Math.max(x0, x1), y + HOUSE_H - 1, z + 2, B(paint));
  c.box(Math.min(x0, x1), y + HOUSE_H, z - 3, Math.max(x0, x1), y + HOUSE_H, z + 3, B("tile_terracotta"));
  c.set(x0, y + 1, z, B("glass")); c.set(x0 + side, y + 1, z, B("lantern"));
}

/** Command. The station: drum, sluice, counterweights on their frame, winch lamps, the send lever, the home book. */
function drawStation(c) {
  const s = ROPE_STATION, w = s.weights;
  for (const [x, y, z] of drumCells()) { c.set(x, y, z, 0); c.set(x + 1, y, z, B("glass")); }
  c.set(...s.sluice, B("lever_off"));
  c.box(w.x, w.hung + 3, w.zs[0] - 1, w.x, w.hung + 3, w.zs[2] + 1, B("oak_log_z"));
  w.zs.forEach((_, k) => {
    for (const p of chainCells(k)) c.set(...p, B("chain"));
    if (k < 2) c.set(...weightCell(k, false), B("iron_plate")); // the third weight is up on the weighhouse ledge
    c.set(...weightLever(k), B("lever_off"));
  });
  for (const [x, y, z] of s.lamps) { c.set(x, y - 1, z, B("fence")); c.set(x, y, z, B("steam_lamp_off")); }
  c.set(...s.send, B("lever_off"));
  c.set(...ROPE_ARRIVAL.lectern, B("link_book_home"));
}

/** Command. The three ledges' houses, levers and lamps, the weighhouse's weight and the vault. */
function drawLedgeThings(c) {
  ROPE_LEDGE_THINGS.forEach((t, k) => {
    if (!t) return;
    const y0 = ROPE_LEDGES[k].floor + 1;
    drawHouse(c, t.house, y0, Math.round((t.house.z0 + t.house.z1) / 2));
    c.set(...t.lever, B("lever_off"));
    c.set(t.lamp[0], t.lamp[1] - 1, t.lamp[2], B("fence")); c.set(...t.lamp, B("steam_lamp_off"));
  });
  const [wx, wy, wz] = ROPE_THIRD.weight;
  c.set(wx, wy - 1, wz, B("iron_grating")); c.set(wx, wy, wz, B("iron_plate")); c.set(...ROPE_THIRD.lever, B("lever_off"));
  c.set(...ROPE_VAULT.chest, B("vault_chest")); c.set(...ROPE_VAULT.shrine, B("shrine_dark")); c.set(...ROPE_VAULT.book, B("link_book_home"));
}

/**
 * Query. The Ropeway generator.
 *
 * @param {number} seed - base seed
 * @returns {{column: Function, surfaceY: Function}}
 */
export function ropeGenerator(seed) {
  const n = makeNoise(seed, "rope"), reach = 60;
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz);
      drawGround(c, n, seed);
      if (c.hits(-reach, -reach, reach, reach)) {
        drawArch(c);
        ROPE_LEDGES.forEach((_, k) => drawLedge(c, k));
        DWELLINGS.forEach(d => drawDwelling(c, d));
        drawStation(c); drawLedgeThings(c);
        placeNotes(c, NOTES);
      }
      return c.finish();
    },
    surfaceY: (x, z) => ledgeFloor(x, z) ?? groundTop(n, x, z),
  };
}
