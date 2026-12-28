/**
 * Greatbough generator: one tree, wider than a town, in a green mist. A bark wall with rooms inside (six per level), a lift shaft
 * in the middle, a spiral stair outside, four boughs with houses and rope bridges, a crown, and the sap circuit running along the
 * inner wall. Numbers come from layouts.js; the shapes of the stair and the circuit from boughShapes.js.
 */
import {makeColumn} from "../kit.js";
import {makeNoise, fbm2, smoothstep} from "../../noise.js";
import {B, scatter, placeNotes} from "./common.js";
import {AGES} from "../catalog.js";
import {BOUGH, BOUGH_RAMP, BOUGH_ARRIVAL} from "../layouts.js";
import {rampSteps, doorAngle, sapPlan, litState, SAP_START, WHEEL_ANGLES, WHEEL_LEVELS} from "./boughShapes.js";

const NOTES = AGES.find(a => a.id === "bough").notes;
const {outer: OUTER, inner: INNER, shaft: SHAFT, ground: GROUND, top: TOP, floors: FLOORS} = BOUGH;
/** The forest floor stays level this far from the trunk, then rolls: hill height (blocks) and the distance the hills reach full height. */
const FLAT_RADIUS = 34, HILL_FULL = 70, HILL_HEIGHT = 5, HILL_SCALE = 40;
/** Forest: grid of the tree cells, share of cells with a tree, and the tree's trunk height range. */
const TREE_GRID = 8, TREE_SHARE = 0.55, TREE_MIN = 9, TREE_RANGE = 8, TREE_FROM = 30;
/** Boughs: angles (radians), the radius where they leave the trunk and where the houses stand, and the deck's half width. */
const BOUGH_ANGLES = [0.5, 2.07, 3.64, 5.21], BOUGH_FROM = 12, HOUSE_AT = 38, DECK_HALF = 2;
/** The six rooms per level: partition angles start at this offset, every this many radians. */
const ROOM_STEP = Math.PI / 3, ROOM_OFFSET = Math.PI / 6;
/** Radii of partition walls (inside the sap ring), and where furniture stands. */
const PART_FROM = 6.5, PART_TO = 8.4, FURNITURE_R = 7.6;
/** Crown: canopy centre height and radius of the main dome and the lobes. */
const CROWN = {y: 104, r: 19, lobes: 7, lobeR: 11, lobeAt: 20};

const polar = (r, a) => [Math.round(BOUGH.x + r * Math.cos(a)), Math.round(BOUGH.z + r * Math.sin(a))];

/** Command. Fills the whole column: forest floor, trees and the bright mist is the renderer's. */
function drawForest(c, ground, seed) {
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
    const h = ground(x, z);
    c.set(x, 0, z, B("bedrock"));
    c.layers(x, z, 1, h, [[B(scatter(seed, x, 1, z) < 0.07 ? "mossstone" : "grass"), 1], [B("dirt"), 3], [B("stone"), 99]]);
  }
  const gx0 = Math.floor((c.x0 - 6) / TREE_GRID), gx1 = Math.floor((c.x1 + 6) / TREE_GRID), gz0 = Math.floor((c.z0 - 6) / TREE_GRID), gz1 = Math.floor((c.z1 + 6) / TREE_GRID);
  for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
    if (scatter(seed, gx, 7, gz) > TREE_SHARE) continue;
    const tx = gx * TREE_GRID + Math.floor(scatter(seed, gx, 8, gz) * TREE_GRID), tz = gz * TREE_GRID + Math.floor(scatter(seed, gx, 9, gz) * TREE_GRID);
    if (Math.hypot(tx, tz) < TREE_FROM) continue;
    const base = ground(tx, tz) + 1, h = TREE_MIN + Math.floor(scatter(seed, gx, 10, gz) * TREE_RANGE), r = 3.5 + scatter(seed, gx, 11, gz) * 1.5;
    c.box(tx, base, tz, tx, base + h, tz, B(scatter(seed, gx, 12, gz) < 0.3 ? "bog_log" : "oak_log"));
    c.ball(tx, base + h, tz, r, B("oak_leaves"), id => id === 0);
    c.ball(tx + 2, base + h - 2, tz + 1, r - 1.2, B("oak_leaves"), id => id === 0);
  }
}

/** Command. The root hall floor, the bark wall (log and bogwood mixed), floors, the roof, the shaft and its doorways. */
function drawTrunk(c, seed) {
  c.disc(0, 0, INNER, GROUND + 1, TOP - 1, 0); // the hollow: the canopy was drawn first and fills the upper levels
  for (let z = Math.max(c.z0, -OUTER - 1); z <= Math.min(c.z1, OUTER + 1); z++) for (let x = Math.max(c.x0, -OUTER - 1); x <= Math.min(c.x1, OUTER + 1); x++) {
    const d = Math.hypot(x, z);
    if (d > OUTER + 0.5) continue;
    if (d >= INNER) {
      for (let y = GROUND; y <= TOP; y++) c.set(x, y, z, B(scatter(seed, x >> 1, y >> 2, z >> 1) < 0.28 ? "bog_log" : "oak_log"));
    }
  }
  for (const F of FLOORS) c.disc(0, 0, INNER, F - 1, F - 1, B("oak_planks"));
  c.disc(0, 0, INNER, TOP, TOP, B("oak_planks"));
  // the shaft wall and the cage space
  c.ring(0, 0, SHAFT + 0.2, SHAFT + 1.4, GROUND, TOP - 1, B("oak_planks"));
  c.disc(0, 0, SHAFT + 0.1, GROUND + 1, TOP - 1, 0);
  c.disc(0, 0, SHAFT + 0.1, GROUND, GROUND, B("iron_plate"));
  for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) c.box(x, GROUND + 1, z, x, TOP - 1, z, B("fence"));
  for (const F of FLOORS) {
    c.box(-1, F, SHAFT, 1, F + 2, SHAFT + 2, 0); // the doorway of the shaft, facing south
    c.box(-2, F, SHAFT + 2, -2, F, SHAFT + 2, B("lever_off")); c.box(2, F, SHAFT + 2, 2, F, SHAFT + 2, B("lever_off")); // down and up levers
  }
  for (const F of FLOORS.slice(1)) c.box(-1, F - 1, SHAFT, 1, F - 1, SHAFT + 1, B("oak_planks"));
}

/** Command. The six rooms of each level: partitions, furniture, a lantern, and a window through the bark. */
function drawRooms(c, seed) {
  FLOORS.slice(0, -1).forEach((F, level) => {
    for (let k = 0; k < 6; k++) {
      const pa = ROOM_OFFSET + k * ROOM_STEP, ca = k * ROOM_STEP;
      for (let r = PART_FROM; r <= PART_TO; r += 0.5) { const [x, z] = polar(r, pa); c.box(x, F, z, x, F + 3, z, B("oak_planks")); }
      const [fx, fz] = polar(FURNITURE_R, ca), pick = (k + level) % 4;
      if (pick === 0) { c.set(fx, F, fz, B("cot")); const [bx, bz] = polar(FURNITURE_R + 1, ca + 0.18); c.box(bx, F, bz, bx, F + 1, bz, B("bookshelf")); }
      else if (pick === 1) { c.set(fx, F, fz, B("workbench")); const [bx, bz] = polar(FURNITURE_R + 1, ca - 0.18); c.set(bx, F, bz, B("barrel")); }
      else if (pick === 2) { c.set(fx, F, fz, B("bookshelf")); c.set(fx, F + 1, fz, B("bookshelf")); const [bx, bz] = polar(FURNITURE_R, ca + 0.25); c.set(bx, F, bz, B("cot")); }
      else { c.set(fx, F, fz, B("crate")); const [bx, bz] = polar(FURNITURE_R, ca - 0.25); c.set(bx, F, bz, B("workbench")); }
      const [lx, lz] = polar(PART_FROM - 0.8, ca); c.box(lx, F, lz, lx, F + 1, lz, B("fence")); c.set(lx, F + 2, lz, B("lantern"));
      for (let r = INNER; r <= OUTER + 1; r += 0.5) for (const da of [-0.04, 0.04]) { const [x, z] = polar(r, ca + da); c.box(x, F + 2, z, x, F + 3, z, r > OUTER - 1 ? B("window_lit") : 0); }
    }
  });
}

/** Command. The spiral stair around the trunk, its supports, the doors it meets, and the foot of the stair. */
function drawStair(c, ground) {
  const {r0, r1} = BOUGH_RAMP, steps = rampSteps();
  steps.forEach((s, i) => {
    for (let r = r0; r <= r1; r += 0.5) {
      const [x, z] = polar(r, s.angle);
      const y = s.slab ? Math.floor(s.top) : s.top - 1;
      c.set(x, y, z, s.slab ? B("oak_planks_slab") : B("oak_planks"));
      if (r >= r1 - 0.5 && i % 9 === 0) c.box(x, ground(x, z), z, x, y - 1, z, B("bog_log"));
      if (r <= r0 + 0.5 && i % 4 === 0) c.set(x, y + 1, z, B("fence"));
    }
  });
  for (const F of FLOORS) {
    const a = F === FLOORS[0] ? BOUGH_RAMP.start - 0.35 : doorAngle(F);
    if (a === null) continue;
    for (let r = INNER - 0.5; r <= OUTER + 1.5; r += 0.5) for (const da of [-0.1, -0.05, 0, 0.05, 0.1]) { const [x, z] = polar(r, a + da); c.box(x, F, z, x, F + 2, z, 0); }
  }
}

/** Command. The sap circuit along the inner wall: dim channels, wheels, lamps, and the source. Drawn in its starting state. */
function drawSap(c) {
  const plan = sapPlan(), lit = litState(SAP_START);
  for (const [id, cells] of Object.entries(plan.segments)) for (const [x, y, z] of cells) c.set(x, y, z, B(lit.segments.has(id) ? "sap_lit" : "sap_dim"));
  plan.wheels.forEach(([x, y, z], i) => c.set(x, y, z, B(SAP_START[i] === 0 ? "sap_wheel_a" : "sap_wheel_b")));
  for (const [id, [x, y, z]] of Object.entries(plan.lamps)) c.set(x, y, z, B(lit.lamps.has(id) ? "steam_lamp_on" : "steam_lamp_off"));
}

/** Command. The canopy: a dome and lobes of leaves over the trunk. Drawn BEFORE the trunk, which carves its hollow out of it (the dome reaches down to y=85). */
function drawCanopy(c) {
  c.ball(0, CROWN.y, 0, CROWN.r, B("oak_leaves"), id => id === 0);
  for (let i = 0; i < CROWN.lobes; i++) { const [x, z] = polar(CROWN.lobeAt, (i / CROWN.lobes) * Math.PI * 2); c.ball(x, CROWN.y - 3 + (i % 2) * 3, z, CROWN.lobeR, B(i % 3 === 0 ? "cloud_leaves" : "oak_leaves"), id => id === 0); }
}

/** Command. The crown: the roof room with its gate, the Age Lantern, a chest, and the onward book. */
function drawCrown(c) {
  const top = FLOORS[FLOORS.length - 1];
  c.box(-1, top, SHAFT, 1, top + 2, SHAFT, B("iron_gate")); // opened when the crown lamp lights
  c.set(0, top, -6, B("shrine_dark")); c.set(-5, top, -3, B("vault_chest")); c.set(5, top, -3, B("link_book_moor"));
  for (const [x, z] of [[-6, 5], [6, 5], [-8, -2], [8, -2]]) { c.box(x, top, z, x, top + 1, z, B("fence")); c.set(x, top + 2, z, B("lantern")); }
}

/** Command. Four boughs from the trunk with a deck, a house at each end, and rope bridges of plank between the houses. */
function drawBoughs(c) {
  const deckY = FLOORS[2] - 2; // deck cells at the L2 landing minus two: the top surface is the L2 walking height
  BOUGH_ANGLES.forEach((a, i) => {
    for (let r = BOUGH_FROM; r <= HOUSE_AT; r += 0.5) for (let w = -DECK_HALF; w <= DECK_HALF; w += 0.5) {
      const x = Math.round(BOUGH.x + r * Math.cos(a) - w * Math.sin(a)), z = Math.round(BOUGH.z + r * Math.sin(a) + w * Math.cos(a));
      c.box(x, deckY - 1, z, x, deckY + 1, z, B(scatter(i, x, 0, z) < 0.3 ? "bog_log" : "oak_log"));
      if (Math.abs(w) >= DECK_HALF - 0.5 && r > BOUGH_FROM + 1) c.set(x, deckY + 2, z, B("rope_rail"));
    }
    for (let r = BOUGH_FROM - 1; r <= BOUGH_FROM + 3; r += 0.5) for (const da of [-0.08, 0, 0.08]) { const [x, z] = polar(r, a + da); c.box(x, FLOORS[2], z, x, FLOORS[2] + 2, z, 0); }
    const [hx, hz] = polar(HOUSE_AT + 4, a);
    c.disc(hx, hz, 6, deckY, deckY + 1, B("oak_planks"));
    c.box(hx - 3, deckY + 2, hz - 3, hx + 3, deckY + 6, hz + 3, B(i % 2 ? "plaster_white" : "plaster_yellow"));
    c.box(hx - 2, deckY + 2, hz - 2, hx + 2, deckY + 5, hz + 2, 0);
    c.box(hx - 4, deckY + 7, hz - 4, hx + 4, deckY + 7, hz + 4, B("shingle_green"));
    c.box(hx - 3, deckY + 8, hz - 3, hx + 3, deckY + 8, hz + 3, B("shingle_green"));
    c.box(hx - 2, deckY + 9, hz - 2, hx + 2, deckY + 9, hz + 2, B("shingle_green"));
    // the door faces the trunk, windows on the other walls, a bed and a lantern inside
    const [dx, dz] = polar(HOUSE_AT + 4 - 3, a);
    c.box(dx, deckY + 2, dz, dx, deckY + 3, dz, 0);
    const [wx, wz] = polar(HOUSE_AT + 4 + 3, a); c.set(wx, deckY + 4, wz, B("window_lit"));
    c.set(hx, deckY + 2, hz + 1, B("cot")); c.set(hx - 1, deckY + 2, hz - 1, B("bookshelf")); c.set(hx + 1, deckY + 5, hz, B("lantern"));
  });
  // plank bridges on the ring between neighbouring houses, with rope rails and posts
  const R = HOUSE_AT + 4, rn = 0.004;
  BOUGH_ANGLES.forEach((a, i) => {
    const b = BOUGH_ANGLES[(i + 1) % BOUGH_ANGLES.length], end = b > a ? b : b + Math.PI * 2, from = a + 6 / R, to = end - 6 / R;
    for (let t = from; t <= to; t += rn) {
      for (const w of [-1, 0, 1]) { const [x, z] = polar(R + w, t); c.set(x, deckY + 1, z, B("bridge_plank")); }
      for (const w of [-2, 2]) { const [x, z] = polar(R + w, t); c.set(x, deckY + 2, z, B("rope_rail")); }
    }
  });
}

/** Command. Roots: tubes flaring out of the base of the trunk into the ground. */
function drawRoots(c) {
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.3, from = polar(OUTER - 2, a), to = polar(OUTER + 9 + (i % 3) * 3, a + 0.12);
    c.tube([from[0], GROUND + 5, from[1]], [to[0], GROUND - 1, to[1]], 2.4 - (i % 3) * 0.4, B("oak_log"));
  }
}

/** Command. The arrival: the lectern with the way home, a note stand and lanterns on the forest floor. */
function drawArrival(c) {
  const [lx, ly, lz] = BOUGH_ARRIVAL.lectern; c.set(lx, ly, lz, B("link_book_home"));
  for (const [x, z] of [[17, 22], [19, 17], [24, 23], [25, 17]]) { c.box(x, GROUND + 1, z, x, GROUND + 2, z, B("fence")); c.set(x, GROUND + 3, z, B("lantern")); }
}

/**
 * Query. The Greatbough generator.
 *
 * @param {number} seed - base seed
 * @returns {{column: Function, surfaceY: Function}}
 */
export function boughGenerator(seed) {
  const n = makeNoise(seed, "bough");
  const ground = (x, z) => {
    const d = Math.hypot(x, z), k = smoothstep(FLAT_RADIUS, HILL_FULL, d);
    return GROUND + Math.round(k * HILL_HEIGHT * (0.5 + 0.5 * fbm2(n.n2, x / HILL_SCALE, z / HILL_SCALE, 2)));
  };
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz);
      drawForest(c, ground, seed);
      const near = (r) => c.hits(-r, -r, r, r);
      if (near(CROWN.lobeAt + CROWN.lobeR + 1)) drawCanopy(c);
      if (near(OUTER + 2)) { drawTrunk(c, seed); drawRooms(c, seed); drawRoots(c); }
      if (near(BOUGH_RAMP.r1 + 4)) drawStair(c, ground);
      if (near(HOUSE_AT + 12)) drawBoughs(c);
      if (near(CROWN.lobeAt + CROWN.lobeR + 1)) drawCrown(c);
      if (near(OUTER + 2)) drawSap(c); // last of the trunk's parts: stair doors and roots must not cut the circuit
      if (c.hits(14, 14, 30, 28)) drawArrival(c);
      placeNotes(c, NOTES);
      return c.finish();
    },
    surfaceY: (x, z) => ground(x, z),
  };
}

export {WHEEL_ANGLES, WHEEL_LEVELS};
