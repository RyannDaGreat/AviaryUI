/**
 * The set pieces of Act II (draw.js hands them the same column kit as the big pieces of draw_big.js): the jungle outpost's stilt hut, lookout and stockade, and the later missions' rig
 * platforms, derricks, silo, hangars and redoubt. Each takes (c, p, I, K): the column kit, the piece {x, z, gy, mission}, the block ids (draw.js `ids`) and the helpers {pad, hash01, bagOf}.
 * Like every piece they face west and are at most 2 * pieces.js REACH + 1 wide along x.
 */

import {centreZ} from "./route.js";

/** Stilt hut: half side, how far its stilts reach under it, the floor's height over the ground, the wall height over the floor. */
const HUT = {half: 3, stilt: 4, floor: 3, wall: 3};
/** Lookout: half side of the platform, height of the platform over the ground, rail height. */
const LOOKOUT = {half: 2, up: 10};
/** Rig platform: half length along x, half width along z, how far its pillars go down (blocks under the deck: the bay is at most 16 deep under a deck 7 over the sea), the spacing of lamps on the rail. */
const PLATFORM = {halfX: 11, halfZ: 10, down: 34, lamp: 6};
/** Platform gangway: half width along x, and how far (blocks) from the road's middle it starts: on the causeway's deck, which is 5 each side (gen.js CAUSEWAY_HALF), so the two always meet. */
const GANGWAY = {half: 2, from: 3};
/** Derrick: half side of the legs, height of the top platform, spacing of the cross braces. */
const DERRICK = {half: 2, top: 24, brace: 6};

/** Silo: radius of the outer wall, thickness of the wall, its height over the ground, depth of the pit, radius of the pit under the catwalk, half side of the missile. */
const SILO = {radius: 11, wall: 3, up: 14, pit: 10, shaft: 5.5, missile: 1, nose: 22};
/** Gantry: half side of the legs, height of the top deck, spacing of the cross braces, how far the service arm reaches west. */
const GANTRY = {half: 3, top: 28, brace: 7, arm: 12};
/** Bunker: half length along x, half width along z, wall height over the ground (the roof is the top layer). */
const BUNKER = {halfX: 7, halfZ: 4, up: 4};

/** Hangar: half length along x, half depth along z, wall height; the open front faces the runway (south, -z). Control tower: half side of the shaft, shaft height, half side of the cab, cab height. */
const HANGAR = {halfX: 13, halfZ: 9, up: 9};
const TOWER = {half: 2, up: 17, cab: 4, cabUp: 3};

/** Brazier: the post's height over the ground. */
const BRAZIER = {up: 3};

/** Stockade: half length along z, wall height over the ground, how far it goes into the ground. */
const STOCKADE = {half: 6, up: 4, sunk: 3};

/**
 * Command. A lattice tower: four plate legs at +-half from (x, z), a ring of cross braces every `brace` blocks, and at `top` a grating deck with a rail and a lamp on one corner.
 * @param {number} gy - the ground's height under the tower
 */
function lattice(c, I, x, z, gy, half, top, brace) {
  for (const [sx, sz] of [[-half, -half], [half, -half], [-half, half], [half, half]]) c.box(x + sx, gy + 1, z + sz, x + sx, top, z + sz, I.plate);
  for (let y = gy + brace; y < top; y += brace) {
    c.box(x - half, y, z - half, x + half, y, z - half, I.plate); c.box(x - half, y, z + half, x + half, y, z + half, I.plate); c.box(x - half, y, z - half, x - half, y, z + half, I.plate); c.box(x + half, y, z - half, x + half, y, z + half, I.plate);
  }
  c.box(x - half - 1, top, z - half - 1, x + half + 1, top, z + half + 1, I.grating);
  for (let k = -half - 1; k <= half + 1; k++) for (const [ax, az] of [[x + k, z - half - 1], [x + k, z + half + 1], [x - half - 1, z + k], [x + half + 1, z + k]]) c.set(ax, top + 1, az, I.grating);
  c.set(x + half + 1, top + 2, z + half + 1, I.lantern);
}

export const ACT2_DRAW = {
  /** A stilt hut: four palm log stilts, a bog plank floor, bamboo walls on three sides and a door west, a hay roof with an overhang. Soldiers stand on the floor. */
  hut(c, p, I) {
    const {x, z, gy} = p, h = HUT.half, floor = gy + HUT.floor, roof = floor + HUT.wall + 1;
    for (const [sx, sz] of [[-h, -h], [h, -h], [-h, h], [h, h]]) c.box(x + sx, gy - HUT.stilt, z + sz, x + sx, floor, z + sz, I.palmLog);
    c.box(x - h, floor, z - h, x + h, floor, z + h, I.bogPlanks);
    c.box(x - h, floor + 1, z - h, x + h, floor + HUT.wall, z + h, I.bamboo); c.box(x - h + 1, floor + 1, z - h + 1, x + h - 1, floor + HUT.wall, z + h - 1, 0);
    c.box(x - h, floor + 1, z - 1, x - h, floor + 2, z + 1, 0); // the door, west
    c.box(x - h, floor + 2, z - h + 2, x - h, floor + 2, z - h + 2, 0); c.set(x - h, floor + 2, z + h - 2, 0); // two windows
    c.box(x - h - 1, roof, z - h - 1, x + h + 1, roof, z + h + 1, I.hay);
    c.box(x - 1, roof + 1, z - 1, x + 1, roof + 1, z + 1, I.hay);
    c.set(x + h - 1, floor + 1, z, I.supply);
    c.box(x - h - 2, floor, z - 1, x - h - 1, floor, z + 1, I.bogPlanks); // a step down to the west
  },
  /** A lookout: a plank platform on four tall palm log stilts with a rope rail of bamboo and a ladder of planks up the back. A sniper stands on top. */
  lookout(c, p, I) {
    const {x, z, gy} = p, h = LOOKOUT.half, top = gy + LOOKOUT.up;
    for (const [sx, sz] of [[-h, -h], [h, -h], [-h, h], [h, h]]) c.box(x + sx, gy - 3, z + sz, x + sx, top + 1, z + sz, I.palmLog);
    c.box(x - h, top, z - h, x + h, top, z + h, I.bogPlanks);
    for (let k = -h; k <= h; k++) for (const [ax, az] of [[x + k, z - h], [x + k, z + h], [x - h, z + k], [x + h, z + k]]) c.set(ax, top + 1, az, I.bamboo);
    c.box(x + h + 1, gy + 1, z, x + h + 1, top, z, I.bogPlanks); // the way up: a wall of planks to climb along the back
    for (let y = gy + 2; y <= top; y += 2) c.set(x + h + 1, y, z, I.palmLog);
  },
  /** A stockade: a wall of upright bamboo with a firing slit, with a gap for the road's edge, and a heap of crates behind it. */
  stockade(c, p, I, K) {
    const {x, z, gy} = p;
    K.pad(c, I, p, x - 1, z - STOCKADE.half - 1, x + 4, z + STOCKADE.half + 1);
    for (let dz = -STOCKADE.half; dz <= STOCKADE.half; dz++) {
      c.box(x, gy - STOCKADE.sunk, z + dz, x, gy + STOCKADE.up, z + dz, I.bamboo);
      if (Math.abs(dz) % 3 === 1) c.set(x, gy + 2, z + dz, 0); // slits
    }
    c.box(x + 1, gy - STOCKADE.sunk, z - STOCKADE.half, x + 1, gy + 2, z - STOCKADE.half, I.palmLog); c.box(x + 1, gy - STOCKADE.sunk, z + STOCKADE.half, x + 1, gy + 2, z + STOCKADE.half, I.palmLog);
    c.set(x + 3, gy + 1, z, I.ammo); c.set(x + 3, gy + 1, z + 1, I.supply);
  },
  /** A rig platform beside the causeway: a plate deck with a grating strip, a rail with lamps on the three outer sides, pillars down to the sea floor, and a gangway across the gap to the causeway (the road's middle at the platform's x). Soldiers stand on the deck. */
  platform(c, p, I) {
    const {x, z, gy} = p, side = Math.sign(z - centreZ(x)) || 1, {halfX, halfZ} = PLATFORM, far = z + side * halfZ;
    c.box(x - halfX, gy - 1, z - halfZ, x + halfX, gy, z + halfZ, I.plate);
    c.box(x - halfX + 2, gy, z - halfZ + 2, x + halfX - 2, gy, z + halfZ - 2, I.grating);
    for (let dx = -halfX; dx <= halfX; dx++) { c.set(x + dx, gy + 1, far, I.grating); if ((dx + halfX) % PLATFORM.lamp === 0) c.set(x + dx, gy + 2, far, I.lantern); }
    for (const dx of [-halfX, halfX]) for (let dz = -halfZ; dz <= halfZ; dz++) c.set(x + dx, gy + 1, z + dz, I.grating);
    for (const px of [-halfX, 0, halfX]) for (const pz of [-halfZ, halfZ]) c.box(x + px, gy - PLATFORM.down, z + pz, x + px, gy - 2, z + pz, I.plate);
    const mid = Math.round(centreZ(x)), z0 = mid + side * GANGWAY.from, z1 = z - side * halfZ, [lo, hi] = z0 < z1 ? [z0, z1] : [z1, z0];
    c.box(x - GANGWAY.half, gy - 1, lo, x + GANGWAY.half, gy, hi, I.plate);
    for (const sx of [-GANGWAY.half, GANGWAY.half]) c.box(x + sx, gy + 1, lo, x + sx, gy + 1, hi, I.grating); // a rail each side
  },
  /** A derrick: four plate legs round a brass pipe, cross braces every few blocks, and a grating platform at the top with a rail and a lamp. A sniper stands on top. */
  derrick(c, p, I) {
    const {x, z, gy} = p, top = gy + DERRICK.top;
    lattice(c, I, x, z, gy, DERRICK.half, top, DERRICK.brace);
    c.box(x, gy + 1, z, x, top + 3, z, I.brass);
  },
  /** A tank group: three by three barrels two high and a pipe run, cover on a platform. */
  rigtank(c, p, I) {
    const {x, z, gy} = p;
    for (const dx of [-3, 0, 3]) for (const dz of [-3, 0, 3]) if (dx || dz) c.box(x + dx, gy + 1, z + dz, x + dx + 1, gy + 2, z + dz + 1, I.barrel);
    c.box(x - 3, gy + 3, z - 3, x + 4, gy + 3, z - 3, I.brass); c.box(x - 3, gy + 3, z + 3, x + 4, gy + 3, z + 3, I.brass);
  },
  /** A gantry: a tall lattice tower with a service arm of plate reaching west from the top deck. A sniper stands on the deck. */
  gantry(c, p, I, K) {
    const {x, z, gy} = p, top = gy + GANTRY.top;
    K.pad(c, I, p, x - GANTRY.half - 1, z - GANTRY.half - 1, x + GANTRY.half + 1, z + GANTRY.half + 1);
    lattice(c, I, x, z, gy, GANTRY.half, top, GANTRY.brace);
    c.box(x - GANTRY.half - GANTRY.arm, top - 3, z - 1, x - GANTRY.half - 1, top - 3, z + 1, I.plate);
    c.box(x - GANTRY.half - GANTRY.arm, top - 4, z, x - GANTRY.half - GANTRY.arm, top - 1, z, I.plate);
  },
  /**
   * A missile silo: a round plate wall with a walkway on top, a door on the west side that opens onto an inner grating catwalk round a pit, and the missile standing in the pit with its
   * nose over the wall. Guards stand on the rim and on the catwalk.
   */
  silo(c, p, I, K) {
    const {x, z, gy} = p, {radius: R, wall, up, pit, shaft, missile, nose} = SILO;
    K.pad(c, I, p, x - R - 2, z - R - 2, x + R + 2, z + R + 2);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const r = Math.hypot(dx, dz);
      if (r > R + 0.5) continue;
      if (r > R - wall) c.box(x + dx, gy - 1, z + dz, x + dx, gy + up, z + dz, I.plate); // the wall
      else if (r < shaft) { c.box(x + dx, gy - pit, z + dz, x + dx, gy, z + dz, 0); c.set(x + dx, gy - pit - 1, z + dz, I.plate); } // the pit
      else c.set(x + dx, gy, z + dz, I.grating); // the catwalk
    }
    c.box(x - R, gy + 1, z - 1, x - R + wall, gy + 3, z + 1, 0); // the door
    c.box(x - missile, gy - pit, z - missile, x + missile, gy + nose - 3, z + missile, I.plate);
    c.box(x, gy + nose - 2, z, x, gy + nose, z, I.brass);
  },
  /** A bunker: a slate shell with a door and firing slits on the west side, stairs up the south side to a roof deck with a rail and a lamp. Guards stand inside and on the roof. */
  bunker(c, p, I, K) {
    const {x, z, gy} = p, {halfX, halfZ, up} = BUNKER;
    K.pad(c, I, p, x - halfX - 4, z - halfZ - 1, x + halfX + 1, z + halfZ + 4);
    c.box(x - halfX, gy + 1, z - halfZ, x + halfX, gy + up, z + halfZ, I.slate);
    c.box(x - halfX + 1, gy + 1, z - halfZ + 1, x + halfX - 1, gy + up - 1, z + halfZ - 1, 0);
    c.box(x - halfX, gy + 1, z - 1, x - halfX, gy + 2, z + 1, 0); // the door
    for (const sz of [-halfZ + 1, halfZ - 1]) c.set(x - halfX, gy + up - 1, z + sz, 0); // the slits
    for (let k = 1; k <= up - 1; k++) c.box(x - 1, gy + 1, z + halfZ + k, x + 1, gy + up - k, z + halfZ + k, I.slate); // the stairs, three steps
    for (let dx = -halfX; dx <= halfX; dx++) for (const sz of [-halfZ, halfZ]) c.set(x + dx, gy + up + 1, z + sz, I.grating);
    for (let dz = -halfZ; dz <= halfZ; dz++) for (const sx of [-halfX, halfX]) c.set(x + sx, gy + up + 1, z + dz, I.grating);
    c.set(x + halfX, gy + up + 2, z - halfZ, I.lantern);
  },
  /** A hangar: three plate walls and a slate roof round a hall, the whole south side open on the runway but for three pillars, crates stacked along the back wall. Guards stand inside and on the roof. */
  hangar(c, p, I, K) {
    const {x, z, gy} = p, {halfX, halfZ, up} = HANGAR;
    K.pad(c, I, p, x - halfX - 1, z - halfZ - 3, x + halfX + 1, z + halfZ + 1);
    c.box(x - halfX, gy + 1, z - halfZ, x + halfX, gy + up, z + halfZ, I.plate);
    c.box(x - halfX + 1, gy + 1, z - halfZ, x + halfX - 1, gy + up - 1, z + halfZ - 1, 0);
    c.box(x - halfX, gy + up, z - halfZ, x + halfX, gy + up, z + halfZ, I.slate);
    for (const px of [-halfX, 0, halfX]) c.box(x + px, gy + 1, z - halfZ, x + px, gy + up - 1, z - halfZ, I.plate);
    for (let dx = -halfX + 2; dx <= halfX - 2; dx += 2) { c.box(x + dx, gy + 1, z + halfZ - 2, x + dx, gy + 2, z + halfZ - 2, I.ammo); if (dx % 4 === 0) c.set(x + dx, gy + 3, z + halfZ - 2, I.supply); }
    for (let dx = -halfX; dx <= halfX; dx += 6) c.set(x + dx, gy + up + 1, z - halfZ, I.lantern);
  },
  /** A control tower: a square plate shaft with slit windows, a plate floor, a glass cab all round and a slate roof with a rail. Marksmen stand on the roof. */
  controltower(c, p, I, K) {
    const {x, z, gy} = p, {half, up, cab, cabUp} = TOWER, floor = gy + up, roof = floor + cabUp + 1;
    K.pad(c, I, p, x - cab - 2, z - cab - 2, x + cab + 2, z + cab + 2);
    c.box(x - half, gy + 1, z - half, x + half, floor - 1, z + half, I.plate);
    for (let y = gy + 4; y < floor - 1; y += 4) for (const [ax, az] of [[x - half, z], [x + half, z], [x, z - half], [x, z + half]]) c.set(ax, y, az, I.glass);
    c.box(x - cab, floor, z - cab, x + cab, floor, z + cab, I.plate);
    c.box(x - cab, floor + 1, z - cab, x + cab, roof - 1, z + cab, I.glass); c.box(x - cab + 1, floor + 1, z - cab + 1, x + cab - 1, roof - 1, z + cab - 1, 0);
    c.box(x - cab - 1, roof, z - cab - 1, x + cab + 1, roof, z + cab + 1, I.slate);
    for (let k = -cab - 1; k <= cab + 1; k++) for (const [ax, az] of [[x + k, z - cab - 1], [x + k, z + cab + 1], [x - cab - 1, z + k], [x + cab + 1, z + k]]) c.set(ax, roof + 1, az, I.grating);
    c.set(x, roof + 1, z, I.lantern);
  },
  /** A brazier: a plate bowl on a plate post with a ring of lanterns on its rim: the light of the night raid. */
  brazier(c, p, I) {
    const {x, z, gy} = p, top = gy + BRAZIER.up;
    c.box(x - 1, gy + 1, z - 1, x + 1, gy + 1, z + 1, I.plate);
    c.box(x, gy + 2, z, x, top - 1, z, I.plate);
    c.box(x - 1, top, z - 1, x + 1, top, z + 1, I.plate);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) c.set(x + dx, top + 1, z + dz, I.lantern);
  },
};
