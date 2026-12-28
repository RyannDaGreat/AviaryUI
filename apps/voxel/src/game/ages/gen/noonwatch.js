/**
 * Noonwatch generator: a white island floating in a gold sky over a sea of cloud. A round marble dial with three needles and
 * a ring of hour marks, a crank at its south edge, an arch and causeway to the arrival islet, causeways to an observatory and a
 * garden, and a vault under the dial (opened by the shadows) with the Age Lantern, a chest and the onward book.
 */
import {makeColumn} from "../kit.js";
import {makeNoise, smoothstep} from "../../noise.js";
import {B, placeNotes} from "./common.js";
import {AGES} from "../catalog.js";
import {NOON, NOON_ISLETS, NOON_ARRIVAL} from "../layouts.js";
import {shadowCells, notchCells, litNotches, floorBlock} from "./noonShapes.js";

const NOTES = AGES.find(a => a.id === "noonwatch").notes;
/** The islands' undersides: how many blocks deep the inverted cone goes, and the share of the radius left at its tip. */
const DEPTH = 22, TIP_SHARE = 0.18;
/** The cloud sea: height of its floor, the most it rises, and the noise scale. */
const CLOUD_Y = 6, CLOUD_RISE = 5, CLOUD_SCALE = 22, CLOUD_CUT = -0.15;
/** Vault under the dial: floor y (block), interior radius and height. */
const VAULT = {floor: NOON.vault.lamp[1] - 1, r: 8, height: 6};
/** The vault stair: radians of turn per step, and the inner and outer radius of its steps (the iris is NOON.door wide, so the steps stop short of its edge). */
const STAIR_ANGLE = 0.4, STAIR_IN = 1.5, STAIR_OUT = NOON.door - 0.1;
const BODY = "chalk";

/** Command. A floating island: an inverted cone of chalk with a marble cap (`top` is the top block's y). */
function floatingIsle(c, x, z, r, top, cap = "marble") {
  for (let y = top - DEPTH; y <= top; y++) {
    const k = TIP_SHARE + (1 - TIP_SHARE) * ((y - (top - DEPTH)) / DEPTH);
    c.disc(x, z, r * k, y, y, B(y >= top - 1 ? cap : BODY));
  }
}

/** Command. A walkway between two points with a surface that rises or falls in half blocks (slabs), supported by chalk below. */
function causeway(c, [x0, z0], [x1, z1], s0, s1, half = 1) {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len * 2);
  for (let i = 0; i <= n; i++) {
    const k = i / n, cx = x0 + (x1 - x0) * k, cz = z0 + (z1 - z0) * k, s = Math.round((s0 + (s1 - s0) * k) * 2) / 2;
    const nx = -(z1 - z0) / len, nz = (x1 - x0) / len;
    for (let w = -half; w <= half; w += 0.5) {
      const x = Math.round(cx + nx * w), z = Math.round(cz + nz * w);
      c.box(x, s - 6, z, x, Math.floor(s) - 1, z, B(BODY));
      if (Number.isInteger(s)) c.set(x, s - 1, z, B("marble")); else c.set(x, Math.floor(s), z, B("polished_slab"));
      if (Math.abs(w) === half && i % 3 === 0) c.set(x, Math.ceil(s), z, B("stone_wall"));
    }
  }
}

/** Command. The cloud sea far below: patches of snow blocks that billow upward. */
function drawClouds(c, n) {
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    const v = n.n2(x / CLOUD_SCALE, z / CLOUD_SCALE);
    if (v < CLOUD_CUT) continue;
    const h = Math.round(CLOUD_RISE * smoothstep(CLOUD_CUT, 0.6, v));
    c.box(x, CLOUD_Y, z, x, CLOUD_Y + h, z, B(h > 3 ? "snow" : "packedsnow"));
  }
}

/**
 * Command. The stair from the iris down to the vault floor: solid wedges round an open core, one block lower per STAIR_ANGLE of turn (steps are whole
 * blocks wide in both directions, so a walker can follow them with ordinary jumps), top step just under the dial floor.
 */
function drawVaultStair(c) {
  const steps = NOON.floor - (VAULT.floor + 1), reach = Math.ceil(STAIR_OUT);
  for (let z = -reach; z <= reach; z++) for (let x = -reach; x <= reach; x++) {
    const d = Math.hypot(x, z);
    if (d < STAIR_IN || d > STAIR_OUT) continue;
    const k = Math.round(((Math.atan2(z, x) + 2 * Math.PI) % (2 * Math.PI)) / STAIR_ANGLE);
    if (k < steps) c.box(x, VAULT.floor + 1, z, x, NOON.floor - 1 - k, z, B("marble"));
  }
}

/** Command. The dial: marble floor with its inlay, the three needles, the shadows at the start step, the crank, the vault below and the stair into it. */
function drawDial(c) {
  floatingIsle(c, NOON.x, NOON.z, NOON.plaza, NOON.floor);
  const shadow = new Set(), lit = litNotches(14), notches = notchCells().map((cell, i) => ({cell, lit: lit[i]}));
  for (const g of NOON.gnomons) for (const [x, z] of shadowCells(g, NOON.startStep)) shadow.add(`${x},${z}`);
  for (let z = Math.max(c.z0, -NOON.plaza); z <= Math.min(c.z1, NOON.plaza); z++) for (let x = Math.max(c.x0, -NOON.plaza); x <= Math.min(c.x1, NOON.plaza); x++) {
    const key = floorBlock(x, z, shadow, notches);
    if (key) c.set(x, NOON.floor, z, B(key));
  }
  for (const g of NOON.gnomons) {
    c.box(g.x, NOON.floor + 1, g.z, g.x, NOON.floor + g.h - 1, g.z, B("marble"));
    c.set(g.x, NOON.floor + g.h, g.z, B("gold_plate"));
    c.disc(g.x, g.z, 1.6, NOON.floor + 1, NOON.floor + 1, B("polished"));
    c.set(g.x, NOON.floor + 1, g.z, B("marble"));
  }
  const [cx, cy, cz] = NOON.crank; c.set(cx, cy, cz, B("age_crank"));
  // the vault: a round room under the dial, a floor, a stair down from the iris along the shaft wall
  c.disc(0, 0, VAULT.r, VAULT.floor, VAULT.floor, B("polished"));
  c.disc(0, 0, VAULT.r - 1, VAULT.floor + 1, VAULT.floor + VAULT.height, 0);
  c.ring(0, 0, VAULT.r - 0.6, VAULT.r, VAULT.floor + 1, VAULT.floor + VAULT.height, B("marble"));
  c.disc(0, 0, NOON.door, VAULT.floor + VAULT.height + 1, NOON.floor - 1, 0);
  c.ring(0, 0, NOON.door, NOON.door + 1, VAULT.floor + VAULT.height + 1, NOON.floor - 1, B("polished"));
  drawVaultStair(c);
  const v = NOON.vault;
  c.set(v.lamp[0] + 3, v.lamp[1], v.lamp[2] - 3, B("shrine_dark")); c.set(v.chest[0], v.chest[1], v.chest[2], B("vault_chest")); c.set(v.book[0], v.book[1], v.book[2], B("link_book_hushbell"));
  for (const [x, z] of [[-6, -2], [6, -2], [-3, 6], [3, 6]]) { c.box(x, v.lamp[1], z, x, v.lamp[1] + 1, z, B("marble")); c.set(x, v.lamp[1] + 2, z, B("emberlamp")); }
}

/** Command. Arrival islet, the arch and causeway to the dial, the lectern home. */
function drawArrival(c) {
  const a = NOON_ISLETS.arrival;
  floatingIsle(c, a.x, a.z, a.r, a.top, "marble");
  const [lx, ly, lz] = NOON_ARRIVAL.lectern; c.set(lx, ly, lz, B("link_book_home"));
  causeway(c, [0, a.z - a.r + 1], [0, NOON.plaza - 2], a.top + 1, NOON.floor + 1, 2);
  for (const sx of [-1, 1]) c.box(sx * 4, NOON.floor + 1, 45, sx * 4, NOON.floor + 9, 45, B("marble"));
  for (let t = 0; t <= 1; t += 0.04) { const ang = Math.PI * t; c.box(Math.round(Math.cos(ang) * 4), NOON.floor + 9 + Math.round(Math.sin(ang) * 3.4), 45, Math.round(Math.cos(ang) * 4), NOON.floor + 9 + Math.round(Math.sin(ang) * 3.4), 45, B("polished")); }
  c.set(0, NOON.floor + 12, 45, B("gold_plate"));
  for (const x of [-3, 3]) { c.box(x, NOON.floor + 1, a.z - 2, x, NOON.floor + 2, a.z - 2, B("marble")); c.set(x, NOON.floor + 3, a.z - 2, B("emberlamp")); }
}

/** Command. The observatory: a ring of columns, a cupola of glass, a telescope tube, and the ledger stand. */
function drawObservatory(c) {
  const o = NOON_ISLETS.observatory;
  floatingIsle(c, o.x, o.z, o.r, o.top);
  causeway(c, [-NOON.plaza + 2, -6], [o.x + o.r - 3, o.z + 3], NOON.floor + 1, o.top + 1, 2);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, x = Math.round(o.x + Math.cos(a) * 8), z = Math.round(o.z + Math.sin(a) * 8); c.box(x, o.top + 1, z, x, o.top + 7, z, B("marble")); c.set(x, o.top + 8, z, B("polished")); }
  c.ring(o.x, o.z, 7.4, 8.6, o.top + 8, o.top + 8, B("polished"));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; for (let e = 0; e <= 1; e += 0.08) { const x = Math.round(o.x + Math.cos(a) * 8 * Math.cos(e * 1.3)), y = Math.round(o.top + 8 + 8 * Math.sin(e * 1.3)), z = Math.round(o.z + Math.sin(a) * 8 * Math.cos(e * 1.3)); c.set(x, y, z, B("glass_amber")); } }
  c.line([o.x - 3, o.top + 2, o.z + 3], [o.x + 4, o.top + 9, o.z - 3], B("brass_plate")); // the telescope, pointed at the sun's path
  c.disc(o.x, o.z, 2.2, o.top + 1, o.top + 1, B("gold_plate"));
}

/** Command. The garden: a lower islet with trees, flowers and a bench for the journal. */
function drawGarden(c) {
  const g = NOON_ISLETS.garden;
  floatingIsle(c, g.x, g.z, g.r, g.top, "grass");
  causeway(c, [NOON.plaza - 2, -8], [g.x - g.r + 3, g.z + 2], NOON.floor + 1, g.top + 1, 2);
  for (const [dx, dz, h] of [[-4, -3, 6], [4, 2, 7], [0, 6, 5]]) { c.box(g.x + dx, g.top + 1, g.z + dz, g.x + dx, g.top + h, g.z + dz, B("oak_log")); c.ball(g.x + dx, g.top + h + 1, g.z + dz, 3.2, B("blossom_leaves"), id => id === 0); }
  for (const [dx, dz] of [[-2, 1], [1, -2], [3, 4], [-3, 4], [5, -2]]) c.set(g.x + dx, g.top + 1, g.z + dz, B(["flower_sunpoppy", "flower_bluebell", "flower_pinkwhorl"][(dx + dz + 9) % 3]));
  c.set(g.x - 1, g.top + 1, g.z, B("oak_planks_stair_n"));
}

/**
 * Query. The Noonwatch generator.
 *
 * @param {number} seed - base seed
 * @returns {{column: Function, surfaceY: Function}}
 */
export function noonGenerator(seed) {
  const n = makeNoise(seed, "noon");
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz);
      drawClouds(c, n);
      drawDial(c);
      drawArrival(c); drawObservatory(c); drawGarden(c);
      placeNotes(c, NOTES);
      return c.finish();
    },
    surfaceY: (x, z) => Math.hypot(x, z) <= NOON.plaza ? NOON.floor : CLOUD_Y,
  };
}
