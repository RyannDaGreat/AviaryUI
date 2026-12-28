/**
 * Drawing of the Front's set pieces into a column (gen.js calls `drawPiece` for every piece near the column; every shape is clipped to the column by the column kit, so the
 * same code runs for each column and the piece comes out whole). A piece faces west (-x). Anchor (x, z) on the ground at height gy; "up" means y over gy.
 */
import {hash3, rand01} from "../noise.js";
import {HALF, SEA_Y} from "./age.js";
import {centreZ} from "./route.js";
import {BIG_DRAW} from "./draw_big.js";
import {ACT2_DRAW} from "./draw_act2.js";
import {ACT3_DRAW} from "./draw_act3.js";
import {ACT4_DRAW} from "./draw_act4.js";
import {ZONE_DRAW} from "./draw_zones.js";

/** Block ids used by the drawings, resolved once (B throws on an unknown key). */
let cache = null;
const ids = B => cache ??= {
  bagTan: B("sandbag_tan"), bagOlive: B("sandbag_olive"), brick: B("stone_brick"), redBrick: B("red_brick"), plaster: B("plaster_gray"), rubble: B("rubble"), dirt: B("dirt"), sand: B("sand"),
  stone: B("stone"), planks: B("oak_planks"), log: B("oak_log"), plate: B("iron_plate"), hull: B("hull_olive"), tread: B("tread"), wire: B("razor_wire"), basalt: B("basalt"), mossy: B("mossy_brick"),
  ammo: B("ammo_crate"), foot: B("footlocker"), supply: B("supply_crate"), armoury: B("armoury_crate"), locker: B("officer_locker"), barrel: B("barrel"), lantern: B("lantern"),
  grating: B("iron_grating"), slate: B("slate_tile"),
  tent: B("fluff_green"), campfire: B("campfire"), bench: B("bench_oak"), fridge: B("fridge_black"),
  palmLog: B("palm_log"), palmLeaf: B("palm_leaves"), bamboo: B("bamboo"), hay: B("hay_bale"), bogPlanks: B("bog_planks"), moss: B("lushmoss"), mud: B("mud"), brass: B("brass_pipe"), glass: B("glass"), keg: B("blast_keg"),
};

/** Storey height (blocks) of a ruined house, and the share of its wall blocks above the first storey that have been knocked out. */
const STOREY = 4, WALL_LOSS = 0.3;
/** How many blocks of sea wall are knocked out of each breach, the wall's height and thickness. */
const BREACH = 7, WALL_UP = 5;

/** Pure function. A 0..1 hash of a cell and a salt (stable: the same for every column that draws it). @example hash01(1, 2, 3, 4) >= 0 // true */
const hash01 = (seed, x, y, z) => rand01(hash3(seed, x, y, z));

/** The surface block of a levelled pad by mission index (the ground's own surface there): the beach is sand, the jungle moss, the rig plate. Any other mission: dirt. */
const PAD_TOP = {0: I => I.sand, 6: I => I.moss, 7: I => I.plate, 8: I => I.slate, 9: I => I.plaster, 10: I => I.slate, 11: I => I.sand, 14: I => I.sand, 16: I => I.slate, 18: I => I.plaster, 19: I => I.slate};

/** Command. Levels a pad (x0..x1, z0..z1) to gy: soil below, the surface block on top, air above. */
function pad(c, I, p, x0, z0, x1, z1) {
  const top = PAD_TOP[p.mission]?.(I) ?? I.dirt;
  c.box(x0, p.gy - 4, z0, x1, p.gy - 1, z1, top); c.box(x0, p.gy, z0, x1, p.gy, z1, top); c.box(x0, p.gy + 1, z0, x1, p.gy + 14, z1, 0);
}

/** Pure function. The sandbag block of a mission (tan sand on the beach, olive after). @example bagOf({bagTan: 1, bagOlive: 2}, {mission: 0}) // 1 */
const bagOf = (I, p) => (p.mission === 0 ? I.bagTan : I.bagOlive);

const DRAW = {
  /** Sandbag nest: a U of bags open to the east, an ammo crate behind it. */
  nest(c, p, I) {
    const {x, z, gy} = p, bag = bagOf(I, p);
    pad(c, I, p, x - 3, z - 4, x + 3, z + 4);
    c.box(x - 2, gy + 1, z - 3, x - 2, gy + 2, z + 3, bag);
    c.box(x - 1, gy + 1, z - 3, x + 1, gy + 1, z - 3, bag); c.box(x - 1, gy + 1, z + 3, x + 1, gy + 1, z + 3, bag);
    c.set(x + 1, gy + 1, z, I.ammo);
  },
  /** Pillbox: a stone box with a firing slit facing west and a door on its east side. */
  pillbox(c, p, I) { drawPillbox(c, p, I); },
  /** Trench: a cut 3 wide and 2 deep along z, with a parapet of bags on both lips (broken by gaps). */
  trench(c, p, I) {
    const {x, z, gy} = p, bag = bagOf(I, p);
    c.box(x - 1, gy - 1, z - 9, x + 1, gy + 8, z + 9, 0);
    for (let dz = -9; dz <= 9; dz++) if (hash01(p.x, x, dz, z) > 0.2) { c.set(x - 2, gy + 1, z + dz, bag); c.set(x + 2, gy + 1, z + dz, bag); }
  },
  /** Drone port: a plate pad with a mast and a lamp on top (the drones hover over it). */
  droneport(c, p, I) {
    const {x, z, gy} = p;
    pad(c, I, p, x - 3, z - 3, x + 3, z + 3);
    c.box(x - 3, gy, z - 3, x + 3, gy, z + 3, I.plate); c.box(x - 1, gy, z - 1, x + 1, gy, z + 1, I.grating);
    c.box(x + 3, gy + 1, z + 3, x + 3, gy + 5, z + 3, I.plate); c.set(x + 3, gy + 6, z + 3, I.lantern);
    c.set(x - 3, gy + 1, z - 3, I.ammo);
  },
  /** Tank pad: a levelled bay with a bag wall on three sides and the open end to the west, where the tank faces. */
  tankpad(c, p, I) {
    const {x, z, gy} = p, bag = bagOf(I, p);
    pad(c, I, p, x - 6, z - 5, x + 5, z + 5);
    c.box(x - 6, gy, z - 5, x + 5, gy, z + 5, I.plate);
    c.box(x + 5, gy + 1, z - 5, x + 5, gy + 3, z + 5, bag); c.box(x - 5, gy + 1, z - 5, x + 4, gy + 2, z - 5, bag); c.box(x - 5, gy + 1, z + 5, x + 4, gy + 2, z + 5, bag);
    c.set(x + 4, gy + 1, z - 4, I.ammo); c.set(x + 4, gy + 1, z + 4, I.supply); c.set(x + 3, gy + 1, z + 4, I.barrel);
  },
  /** Tank trap: three crossed iron beams. */
  hedgehog(c, p, I) {
    const {x, z, gy} = p;
    for (const dz of [-6, 0, 6]) {
      const zz = z + dz;
      c.box(x - 1, gy + 1, zz, x + 1, gy + 1, zz, I.plate); c.box(x, gy + 1, zz - 1, x, gy + 1, zz + 1, I.plate); c.box(x, gy + 1, zz, x, gy + 2, zz, I.plate);
    }
  },
  /** A belt of razor wire across the road. */
  wire(c, p, I) {
    const {x, z, gy} = p;
    for (let dz = -8; dz <= 8; dz++) { c.set(x, gy + 1, z + dz, I.wire); c.set(x + 1, gy + 1, z + dz, I.wire); }
    for (const dz of [-8, 0, 8]) c.box(x, gy + 1, z + dz, x, gy + 2, z + dz, I.log);
  },
  /** Supply crates in a row behind a low sandbag wall. */
  crates(c, p, I) {
    const {x, z, gy} = p, bag = bagOf(I, p);
    pad(c, I, p, x - 2, z - 3, x + 2, z + 3);
    c.box(x - 2, gy + 1, z - 2, x - 2, gy + 1, z + 2, bag);
    const row = [I.ammo, I.foot, I.supply, hash01(p.x, x, 5, z) < 0.3 ? I.armoury : I.ammo, I.foot];
    row.forEach((id, i) => c.set(x, gy + 1, z - 2 + i, id));
  },
  /** A burned-out tank hull with its barrel pointing west. */
  wreck(c, p, I) {
    const {x, z, gy} = p;
    pad(c, I, p, x - 5, z - 3, x + 3, z + 3);
    c.box(x - 2, gy + 1, z - 1, x + 2, gy + 2, z + 1, I.hull); c.box(x - 2, gy + 1, z - 2, x + 2, gy + 1, z - 2, I.tread); c.box(x - 2, gy + 1, z + 2, x + 2, gy + 1, z + 2, I.tread);
    c.box(x - 1, gy + 3, z - 1, x + 1, gy + 3, z + 1, I.hull); c.box(x - 5, gy + 3, z, x - 2, gy + 3, z, I.plate);
    for (let i = 0; i < 6; i++) c.set(x - 2 + Math.floor(hash01(p.x, x, i, z) * 5), gy + 1 + Math.floor(hash01(p.x, x, i + 9, z) * 3), z - 1 + Math.floor(hash01(p.x, x, i + 4, z) * 3), I.basalt);
  },
  /** A two-storey ruined house: ragged brick walls, a door and windows on the west face, a floor with a hole, rubble inside. */
  ruin(c, p, I) {
    const {x, z, gy} = p, wall = hash01(p.x, x, 1, z) < 0.5 ? I.redBrick : I.plaster, top = gy + 2 * STOREY;
    pad(c, I, p, x - 5, z - 5, x + 5, z + 5);
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
      const edge = Math.abs(dx) === 4 || Math.abs(dz) === 4;
      if (!edge) { if (hash01(p.x, x + dx, 7, z + dz) < 0.12) c.set(x + dx, gy + 1, z + dz, I.rubble); continue; }
      for (let y = gy + 1; y <= top; y++) {
        const door = dx === -4 && Math.abs(dz) <= 1 && y <= gy + 3, window = (y % STOREY === (gy + 2) % STOREY || y % STOREY === (gy + 3) % STOREY) && (Math.abs(dx + dz) % 3 === 1);
        const lost = y > gy + 3 && hash01(p.x, x + dx + y * 31, y, z + dz) < WALL_LOSS + (y - gy) * 0.02;
        if (!door && !window && !lost) c.set(x + dx, y, z + dz, wall);
      }
    }
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) if (hash01(p.x, x + dx, 8, z + dz) > 0.15) c.set(x + dx, gy + STOREY + 1, z + dz, I.planks); // the first floor, with holes
    c.set(x + 3, gy + 1, z + 3, I.supply);
  },
  /** The landing craft behind the start: an open hull in the surf, ramp down on the east side. */
  landing(c, p, I) {
    const {x, z} = p, y = SEA_Y;
    c.box(x - 12, y - 4, z - 7, x + 4, y - 1, z + 7, I.hull);
    c.box(x - 12, y, z - 7, x + 3, y + 3, z - 7, I.hull); c.box(x - 12, y, z + 7, x + 3, y + 3, z + 7, I.hull); c.box(x - 12, y, z - 7, x - 12, y + 3, z + 7, I.hull);
    c.box(x - 11, y, z - 6, x + 3, y + 3, z + 6, 0); c.box(x - 11, y - 1, z - 6, x + 3, y - 1, z + 6, I.grating);
    c.box(x + 4, y - 2, z - 3, x + 8, y - 2, z + 3, I.plate);
    for (let i = 0; i < 9; i++) c.set(x - 10 + Math.floor(hash01(p.x, i, 3, z) * 12), y, z - 5 + Math.floor(hash01(p.x, i, 5, z) * 11), I.supply);
  },
  /** The sea wall: a long wall across the whole road with three breaches, crenellated, a walkway on top. */
  seawall(c, p, I) {
    const {x, z, gy} = p, cz = centreZ(x), bag = bagOf(I, p);
    const breaches = [[-34, -28], [6, 14], [36, 43]].map(([a, b]) => [cz + a, cz + b]);
    for (let zz = cz - HALF - 2; zz <= cz + HALF + 2; zz++) {
      if (breaches.some(([a, b]) => zz >= a && zz <= b)) { c.box(x - 1, gy - 3, zz, x + 1, gy, zz, I.brick); continue; }
      c.box(x - 1, gy - 6, zz, x + 1, gy + WALL_UP, zz, I.brick);
      if ((zz & 1) === 0) c.set(x - 1, gy + WALL_UP + 1, zz, bag);
    }
    for (const [a] of breaches) for (let k = -3; k <= BREACH; k += BREACH + 3) c.set(x - 2, gy + 1, a + k, bag); // a bag at each side of a breach
  },
};

/** The helpers the big pieces (draw_big.js) share with these. */
const HELPERS = {pad, hash01, bagOf};

/**
 * Command. Draws one jungle palm: a palm log trunk with a ring of leaves at the top (clipped to the column, so every column that reaches the tree draws its part).
 * @param {object} c - column kit @param {{x: number, z: number, h: number}} t - trunk cell and height @param {number} gy - the ground height at the trunk @param {(key: string) => number} B
 */
export function drawTree(c, t, gy, B) {
  const I = ids(B), top = gy + t.h;
  c.box(t.x, gy + 1, t.z, t.x, top, t.z, I.palmLog);
  c.box(t.x - 2, top, t.z, t.x + 2, top, t.z, I.palmLeaf); c.box(t.x, top, t.z - 2, t.x, top, t.z + 2, I.palmLeaf);
  c.box(t.x - 1, top + 1, t.z - 1, t.x + 1, top + 1, t.z + 1, I.palmLeaf); c.box(t.x - 1, top - 1, t.z - 1, t.x + 1, top - 1, t.z + 1, I.palmLeaf);
}

/**
 * Command. A pillbox: shell, hollow, slit and door.
 * @param {object} c - column kit @param {object} p - the piece @param {object} I - block ids
 */
function drawPillbox(c, p, I) {
  const {x, z, gy} = p, bag = bagOf(I, p);
  pad(c, I, p, x - 5, z - 4, x + 4, z + 4);
  c.box(x - 3, gy + 1, z - 2, x + 3, gy + 4, z + 2, I.brick);
  c.box(x - 2, gy + 1, z - 1, x + 2, gy + 3, z + 1, 0);
  c.box(x - 3, gy + 2, z - 1, x - 3, gy + 3, z + 1, 0); // the slit, facing west
  c.box(x + 3, gy + 1, z, x + 3, gy + 2, z, 0); // the door, facing east
  c.box(x - 4, gy + 1, z - 2, x - 4, gy + 1, z + 2, bag);
}

/**
 * Command. Draws one piece into the column.
 * @param {object} c - column kit (ages/kit.js makeColumn) @param {object} p - {kind, x, z, gy, mission} @param {(key: string) => number} B - block id by key
 */
export function drawPiece(c, p, B) {
  const draw = DRAW[p.kind] ?? BIG_DRAW[p.kind] ?? ACT2_DRAW[p.kind] ?? ACT3_DRAW[p.kind] ?? ACT4_DRAW[p.kind] ?? ZONE_DRAW[p.kind], I = ids(B);
  if (!draw) throw new Error(`front: no drawing for piece kind "${p.kind}"`);
  draw(c, p, I, HELPERS);
  for (const [dx, dz, dy, who] of p.posts) { // a post is always room to stand in: air at the feet and head, a floor under an upper post (not under a hovering drone)
    c.set(p.x + dx, p.gy + dy, p.z + dz, 0); c.set(p.x + dx, p.gy + dy + 1, p.z + dz, 0);
    if (dy > 1 && who !== "drone") c.setAir(p.x + dx, p.gy + dy - 1, p.z + dz, I.planks);
  }
}
