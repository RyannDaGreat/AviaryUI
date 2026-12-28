/**
 * Hushbell generator: a snow valley at blue dusk between steep mountains, with a frozen stream down its middle and snowy pines on its
 * sides. Four bell towers stand on rises, each with a shutter beside its door that sets its bell's note. The valley head is closed by a
 * wall of pale brick with a doorway full of ice; beside the doorway a panel carries a map of the valley with each tower's wanted shutter
 * carved at its place, and a listening horn stands in front. Behind the ice lies the bell hall with the vault. mech/hushbell.js tunes
 * the bells and cracks the ice.
 */
import {makeColumn} from "../kit.js";
import {makeNoise, fbm2, smoothstep} from "../../noise.js";
import {B, scatter, placeNotes} from "./common.js";
import {AGES} from "../catalog.js";
import {HUSH, HUSH_TOWERS, HUSH_WALL, HUSH_GATE, HUSH_HALL, HUSH_PANEL, HUSH_ARRIVAL} from "../placeLayouts.js";
import {towerBase, towerFace, shutterCell, bellCell, plaqueCell, plaqueBlock, iceCells} from "./hushShapes.js";

const NOTES = AGES.find(a => a.id === "hushbell").notes;
const F = HUSH.floor;
/** Mountain slope: rise per block past the valley's edge and its growth; mountain noise scale; south end slope. */
const SLOPE = 1.1, SLOPE_GROWTH = 0.025, MOUNT_SCALE = 34, SOUTH_SLOPE = 1.2;
/** A rise under each tower: flat top radius and outer radius. */
const RISE_TOP = 3.5, RISE_OUT = 8;
/** The frozen stream: its swing (blocks), the length of a swing, half width, and where it runs (z). */
const STREAM_SWING = 5, STREAM_WAVE = 18, STREAM_HALF = 1.2, STREAM_Z = [-54, 46];
/** Pines: the band on the slopes where they grow (|x|), their share of cells, trunk height. */
const PINE_IN = 27, PINE_OUT = 46, PINE_CHANCE = 0.012, PINE_H = 6;
/** Blocks of rise per block of run above which the slope shows bare rock. */
const STEEP = 2;

/** Query. Ground top at a cell: the flat valley floor, the rises, the mountains each side, the cliff north and the slope south. */
function groundTop(n, x, z) {
  const ax = Math.abs(x) - HUSH.half, wild = 0.8 + 0.4 * fbm2(n.n2, x / MOUNT_SCALE, z / MOUNT_SCALE, 3);
  let h = ax > 0 ? (ax * SLOPE + ax * ax * SLOPE_GROWTH) * wild : 0;
  if (z < HUSH.cliffZ) h += (HUSH.cliffZ - z) * HUSH.cliffRise;
  if (z > HUSH.southZ) h += (z - HUSH.southZ) * SOUTH_SLOPE;
  const rise = Math.max(...HUSH_TOWERS.map(([tx, tz]) => 1 - smoothstep(RISE_TOP, RISE_OUT, Math.hypot(x - tx, z - tz))));
  return Math.min(HUSH.peak, F + Math.round(h + rise * (towerBase() - F)));
}

/** Pure function. Whether a cell lies on the frozen stream. @example onStream(0, 0) // true */
const onStream = (x, z) => z > STREAM_Z[0] && z < STREAM_Z[1] && Math.abs(x - STREAM_SWING * Math.sin(z / STREAM_WAVE)) < STREAM_HALF;

/** Command. Valley, mountains, stream and pines of one column. */
function drawGround(c, n, seed) {
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    const h = groundTop(n, x, z), steep = Math.abs(groundTop(n, x + 1, z) - h) > STEEP || Math.abs(groundTop(n, x, z + 1) - h) > STEEP;
    const top = steep ? "frostrock" : h === F && onStream(x, z) ? "ice" : "snow";
    c.set(x, 0, z, B("bedrock"));
    c.layers(x, z, 1, h, [[B(top), 1], [B(steep ? "frostrock" : "packedsnow"), 2], [B("stone"), 99]]);
    const ax = Math.abs(x);
    if (!steep && ax > PINE_IN && ax < PINE_OUT && scatter(seed, x, 9, z) < PINE_CHANCE) drawPine(c, x, h + 1, z);
  }
}

/** Command. A snowy pine: a trunk and narrowing rings of blue-green needles with snow on top. */
function drawPine(c, x, y, z) {
  c.box(x, y, z, x, y + PINE_H - 1, z, B("pine_log"));
  for (let k = 0; k < 4; k++) c.disc(x, z, 2.4 - k * 0.6, y + 2 + k, y + 2 + k, B("pine_leaves_blue"));
  c.set(x, y + PINE_H, z, B("snow_layer_3"));
}

/** Command. A bell tower: pale brick, a door and shutter on the valley side, an open belfry with its bell, a blue roof, a lamp. */
function drawTower(c, i) {
  const [x, z] = HUSH_TOWERS[i], b = towerBase(), f = towerFace(i), wallX = x + f * 2;
  c.disc(x, z, RISE_TOP, b, b, B("snow_brick"));
  c.shell(x - 2, b, z - 2, x + 2, b + 9, z + 2, B("snow_brick"), 0); // from the floor row: a shell that starts above it fills the room with a block floor one row too high (things set at floor+1 end up inside it)
  c.box(wallX, b + 1, z, wallX, b + 2, z, 0);
  for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) c.box(x + dx, b + 7, z + dz, x + dx, b + 8, z + dz, 0); // belfry openings
  c.box(x - 2, b + 6, z - 2, x + 2, b + 6, z + 2, B("snow_brick")); c.box(x - 1, b + 6, z - 1, x + 1, b + 6, z + 1, B("slate_tile"));
  for (let k = 0; k < 3; k++) c.box(x - 3 + k, b + 10 + k, z - 3 + k, x + 3 - k, b + 10 + k, z + 3 - k, B("shingle_blue"));
  c.set(x, b + 9, z, B("chain")); c.set(...bellCell(i), B("hush_bell"));
  c.set(wallX, b + 3, z - 1, B("moonlamp"));
  c.set(...shutterCell(i), B("hush_shutter_0"));
}

/** Command. The gate wall across the valley head: pale brick, the ice doorway, the map panel with its carvings, the horn on a plinth. */
function drawWall(c) {
  const w = HUSH_WALL, g = HUSH_GATE, p = HUSH_PANEL;
  c.box(w.x0, F - 4, w.z0, w.x1, w.y1, w.z1, B("snow_brick"));
  for (let x = w.x0; x <= w.x1; x += 2) c.set(x, w.y1 + 1, w.z1, B("snow_brick")); // crenels
  c.box(g.x0 - 1, g.y0, w.z1, g.x1 + 1, g.y1 + 1, w.z1, B("slate_tile")); // the doorway's frame
  for (const [x, y, z] of iceCells()) c.set(x, y, z, B("ice"));
  c.box(p.x0, p.y0, p.z, p.x1, p.y1, p.z, B("slate_tile"));
  HUSH_TOWERS.forEach((_, i) => c.set(...plaqueCell(i), B(plaqueBlock(i))));
  c.set(g.horn[0], g.horn[1] - 1, g.horn[2], B("snow_brick")); c.set(...g.horn, B("hush_horn"));
  for (const x of [g.x0 - 2, g.x1 + 2]) c.set(x, g.y1 + 2, w.z1 + 1, B("moonlamp"));
}

/** Command. The bell hall behind the ice: a shell of brick, a row of hanging bells, the vault things. */
function drawHall(c) {
  const h = HUSH_HALL, y1 = h.floor + h.height;
  c.box(h.x0 - 1, h.floor - 1, h.z0 - 1, h.x1 + 1, y1 + 1, HUSH_WALL.z0, B("snow_brick"));
  c.box(h.x0, h.floor + 1, h.z0, h.x1, y1, h.z1, 0);
  c.box(h.x0, h.floor, h.z0, h.x1, h.floor, h.z1, B("slate_tile"));
  for (const x of [-6, -2, 2, 6]) { c.set(x, y1, -70, B("chain")); c.set(x, y1 - 1, -70, B("hush_bell")); }
  for (const [x, z] of [[h.x0, -74], [h.x1, -74], [h.x0, -69], [h.x1, -69]]) c.set(x, h.floor + 3, z, B("moonlamp"));
  c.set(...h.chest, B("vault_chest")); c.set(...h.shrine, B("shrine_dark")); c.set(...h.book, B("link_book_ropeway"));
}

/** Command. The arrival: the home book and two lamp posts. */
function drawArrival(c) {
  c.set(...HUSH_ARRIVAL.lectern, B("link_book_home"));
  for (const x of [-5, 5]) { c.box(x, F + 1, 52, x, F + 2, 52, B("snow_brick")); c.set(x, F + 3, 52, B("moonlamp")); }
}

/**
 * Query. The Hushbell generator.
 *
 * @param {number} seed - base seed
 * @returns {{column: Function, surfaceY: Function}}
 */
export function hushGenerator(seed) {
  const n = makeNoise(seed, "hush"), reach = 90;
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz);
      drawGround(c, n, seed);
      if (c.hits(-reach, -reach, reach, reach)) {
        HUSH_TOWERS.forEach((_, i) => drawTower(c, i));
        drawHall(c); drawWall(c); drawArrival(c); // the wall after the hall: its ice doorway cuts the hall's front
        placeNotes(c, NOTES);
      }
      return c.finish();
    },
    surfaceY: (x, z) => groundTop(n, x, z),
  };
}
