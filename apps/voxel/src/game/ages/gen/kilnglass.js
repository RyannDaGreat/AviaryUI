/**
 * Kilnglass generator: white dunes under a hard morning sun, cut north to south by a deep gorge with banded walls. West of the gorge a
 * furnace temple of red brick carries a lens on its roof (a crank inside turns it; its bright spot burns the sand where it falls), and a
 * brick beehive kiln with three fire grates stands beside it. A brick channel runs from the kiln to the gorge's rim and stops. On the far
 * mesa a glass cooling house holds the vault. Ridges of green glass on the dunes show where the spot burned before. mech/kilnglass.js
 * fires the kiln and pours the glass bridge.
 */
import {makeColumn} from "../kit.js";
import {makeNoise, fbm2, smoothstep} from "../../noise.js";
import {B, scatter, placeNotes} from "./common.js";
import {AGES} from "../catalog.js";
import {KILN, KILN_TEMPLE, KILN_RING, KILN_FURNACE, KILN_BRIDGE, KILN_VAULT, KILN_ARRIVAL} from "../placeLayouts.js";
import {spotCell, pointerCells} from "./kilnShapes.js";

const NOTES = AGES.find(a => a.id === "kilnglass").notes;
const T = KILN.top, GORGE = KILN.gorge;
/** Dune noise scales (long across x, short along z: ridges run north to south), gorge edge wobble, the mesa's east edge. */
const DUNE_X = 46, DUNE_Z = 22, EDGE_WOBBLE = 1.5, MESA_EAST = 84, BRIDGE_CLEAR = 4;
/** Share of the gorge floor with dry brush. */
const BRUSH = 0.04;
/** Flat yards (x, z, radius) round the temple and kiln, the arrival, the far mesa's house; and the width of their soft edge. */
const YARDS = [[4, -2, 24], [KILN_ARRIVAL.spawn[0], KILN_ARRIVAL.spawn[2], 8], [16, -10, 9]], YARD_EDGE = 10;
/** Rock bands of the gorge walls, bottom up, repeating every BAND blocks. */
const BANDS = ["mesa_brown", "mesa_cream", "mesa_orange", "mesa_cream"], BAND = 3;
/** Old melt ridges on the dunes: start x, z, direction, length. */
const RIDGES = [[-40, -30, [1, 1], 9], [-52, 18, [1, 0], 7], [-30, 34, [0, 1], 8], [70, 30, [1, -1], 6], [-62, -8, [0, 1], 10]];

/** Pure function. Rock band block at a height. @example bandAt(0) // "mesa_brown" */
const bandAt = y => BANDS[Math.floor(y / BAND) % BANDS.length];

/** Query. Ground top at a cell: dunes, flattened in the yards; the gorge floor inside the gorge; the flat mesa east of it. */
function groundTop(n, x, z) {
  const edge = Math.abs(z - KILN_BRIDGE.z) <= BRIDGE_CLEAR ? 0 : EDGE_WOBBLE * n.n2(z / 9, 3); // straight edges where the bridge lands
  if (x >= GORGE.x0 + edge && x <= GORGE.x1 + edge) return GORGE.floor;
  if (x > GORGE.x1 && x < MESA_EAST) return T;
  const near = Math.min(...YARDS.map(([yx, yz, r]) => Math.hypot(x - yx, z - yz) - r));
  const keep = smoothstep(0, YARD_EDGE, near), ridge = 1 - Math.abs(n.n2(x / DUNE_X, z / DUNE_Z));
  return T + Math.round(KILN.dunes * keep * (ridge * 0.8 + 0.2 * fbm2(n.n2, x / 30 + 5, z / 30, 2)));
}

/** Command. Dunes, gorge and mesa ground of one column. */
function drawGround(c, n, seed) {
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    const h = groundTop(n, x, z), inGorge = h === GORGE.floor;
    c.set(x, 0, z, B("bedrock"));
    for (let y = 1; y <= h; y++) c.set(x, y, z, B(h - y < (inGorge ? 1 : 3) ? (inGorge && scatter(seed, x, y, z) < 0.3 ? "redsand" : "sand") : bandAt(y)));
    if (inGorge && scatter(seed, x, 5, z) < BRUSH) c.set(x, h + 1, z, B("dry_brush"));
  }
}

/** Command. A line of old green glass on the dunes, sitting in the sand's top. */
function drawRidge(c, n, [x, z, [dx, dz], len]) {
  for (let k = 0; k < len; k++) { const px = x + dx * k, pz = z + dz * k; c.set(px, groundTop(n, px, pz), pz, B("glass_green")); }
}

/** Command. The furnace temple: brick walls with amber windows, a west door, the lens and its pointer on the roof, the crank, a burn scar. */
function drawTemple(c) {
  const t = KILN_TEMPLE, y0 = t.floor + 1, y1 = t.floor + t.height;
  c.shell(t.x0, t.floor, t.z0, t.x1, y1, t.z1, B("red_brick"), 0); // from the floor row, or the carve leaves a block floor one row too high
  c.box(t.x0, t.floor, t.z0, t.x1, t.floor, t.z1, B("mesa_cream"));
  for (const [x, z] of [[t.x0, t.z0], [t.x1, t.z0], [t.x0, t.z1], [t.x1, t.z1]]) c.box(x, y0, z, x, y1 + 1, z, B("chalk_brick"));
  c.box(t.x0, y1, t.z0, t.x1, y1, t.z1, B("red_brick"));
  c.box(t.x0, y0, -1, t.x0, y0 + 2, 1, 0);
  for (const k of [-4, 4]) { c.box(k, y0 + 2, t.z0, k, y0 + 3, t.z0, B("glass_amber")); c.box(k, y0 + 2, t.z1, k, y0 + 3, t.z1, B("glass_amber")); c.box(t.x1, y0 + 2, k, t.x1, y0 + 3, k, B("glass_amber")); }
  c.set(t.lens[0], t.lens[1] - 1, t.lens[2], B("gold_plate")); c.set(...t.lens, B("glass_amber"));
  for (const p of pointerCells(KILN_RING.start)) c.set(...p, B("gold_plate"));
  for (let k = 1; k <= 5; k++) c.set(k, t.floor, -k, B("glass_green")); // the burn scar: the spot once lay toward the kiln
  c.set(...t.crank, B("age_crank"));
  for (const [x, z] of [[-5, 5], [5, 5], [-5, -5], [5, -5]]) c.set(x, y0 + 3, z, B("emberlamp"));
}

/** Command. The kiln: a beehive of brick (open at the top), its door west, the fire grates and the pour lever in its wall, the channel east. */
function drawKiln(c) {
  const k = KILN_FURNACE, y0 = T + 1;
  c.disc(k.x, k.z, k.r, T, T, B("red_brick"));
  for (let i = 0; i < k.height; i++) { const r = k.r * Math.sqrt(1 - (i / k.height) ** 2) + 0.4; c.ring(k.x, k.z, Math.max(0.8, r - 1.1), r, y0 + i, y0 + i, B("red_brick")); }
  c.box(k.x - k.r, y0, k.z, k.x - k.r + 1, y0 + 1, k.z, 0);
  for (const g of k.grates) c.set(...g, B("kiln_grate_cold"));
  c.set(...k.lever, B("lever_off"));
  const ch = k.channel, b = KILN_BRIDGE;
  c.box(ch.x0, T - 1, ch.z, b.x0 - 1, T - 1, ch.z, B("red_brick"));
  c.box(ch.x0, T, ch.z - 1, b.x0 - 1, T + 1, ch.z - 1, B("red_brick")); c.box(ch.x0, T, ch.z + 1, b.x0 - 1, T + 1, ch.z + 1, B("red_brick"));
  c.box(ch.x0, T, ch.z, b.x0 - 1, T + 1, ch.z, 0);
  c.box(b.x1 + 1, T - 3, b.z - 2, b.x1 + 2, T, b.z + 2, B("red_brick")); // the far abutment
}

/** Command. The cooling house on the far mesa: a dome of glass on a pale floor, its door west, the vault things. */
function drawVault(c) {
  const v = KILN_VAULT, y0 = T + 1;
  c.disc(v.x, v.z, v.r, T, T, B("chalk_brick"));
  for (let i = 0; i <= v.r; i++) { const r = Math.sqrt(v.r * v.r - i * i); c.ring(v.x, v.z, Math.max(0, r - 1), r, y0 + i, y0 + i, B("glass")); }
  c.box(v.x - v.r, y0, v.z - 1, v.x - v.r + 1, y0 + 1, v.z + 1, 0);
  c.set(...v.chest, B("vault_chest")); c.set(...v.shrine, B("shrine_dark")); c.set(...v.book, B("link_book_saltcellar"));
  c.set(v.x, y0 + v.r - 1, v.z, B("emberlamp"));
}

/** Command. The arrival: the home book and an awning on two posts. */
function drawArrival(c) {
  const a = KILN_ARRIVAL;
  c.set(...a.lectern, B("link_book_home"));
  for (const z of [-3, 3]) c.box(a.spawn[0] - 2, T + 1, z + a.spawn[2], a.spawn[0] - 2, T + 3, z + a.spawn[2], B("oak_log"));
  c.box(a.spawn[0] - 3, T + 4, a.spawn[2] - 4, a.spawn[0] - 1, T + 4, a.spawn[2] + 4, B("plaster_orange"));
}

/**
 * Query. The Kilnglass generator.
 *
 * @param {number} seed - base seed
 * @returns {{column: Function, surfaceY: Function}}
 */
export function kilnGenerator(seed) {
  const n = makeNoise(seed, "kiln"), reach = 80;
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz);
      drawGround(c, n, seed);
      if (c.hits(-reach, -reach, reach, reach)) {
        for (const r of RIDGES) drawRidge(c, n, r);
        drawTemple(c); drawKiln(c); drawVault(c); drawArrival(c);
        c.set(...spotCell(KILN_RING.start), B("kiln_spot"));
        placeNotes(c, NOTES);
      }
      return c.finish();
    },
    surfaceY: (x, z) => groundTop(n, x, z),
  };
}
