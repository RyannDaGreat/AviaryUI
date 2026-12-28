/**
 * The big set pieces of the Front (draw.js hands them the same column kit): the bridge deck, a stone tower, a wall segment, the Citadel's keep, a ruined church and the armoury.
 * A piece is at most 2 * pieces.js REACH + 1 wide along x; a long thing (the bridge, a wall across the road) is several pieces side by side. They face west like every piece.
 *
 * Each takes (c, p, I, K): the column kit, the piece {x, z, gy, mission}, the block ids (draw.js `ids`) and the helpers {pad, hash01, bagOf} of draw.js.
 */
import {centreZ} from "./route.js";
import {LAND_Y} from "./age.js";

/** Bridge: half length of a deck segment (along x), half width of the deck, the rail spacing, the pillar spacing, how far a pillar goes down (blocks under the deck). */
const SEG = {half: 12, wid: 5, lamp: 8, pillar: 8, down: LAND_Y};
/** Tower: half side, wall height over the ground, the platform's height (the posts stand on it). Walls and floor are brick, planks and plate. */
const TOWER = {half: 2, wall: 8};
/** Wall segment: half length along z, thickness half (x), height over the ground, how deep it goes into the ground (so a rough floor shows no gap under it). */
const WALL = {half: 12, thick: 1, up: 6, sunk: 5};
/** Keep: half side, floors of 6 blocks, storeys, the roof's height over the ground. */
const KEEP = {half: 6, storey: 6, storeys: 3};
/** Church: nave half length along x, half width along z, wall height, the tower's half side and height. */
const CHURCH = {nave: [-4, 8], wid: 4, wall: 8, tower: 2, towerUp: 16};
/** Share of the church walls above the first storey that the shelling has knocked out. */
const CHURCH_LOSS = 0.25;

/** Command. A hollow brick box: walls from y0 to y1 over x0..x1, z0..z1, air inside. */
function shell(c, I, x0, z0, x1, z1, y0, y1, wall) {
  c.box(x0, y0, z0, x1, y1, z1, wall); c.box(x0 + 1, y0, z0 + 1, x1 - 1, y1, z1 - 1, 0);
}

export const BIG_DRAW = {
  /** A 24 block piece of the bridge: a plate deck following the road, a lamp on a rail post every 8, pillars to the river bed. p.gy is the deck's height. */
  bridge(c, p, I) {
    const {x, gy} = p;
    for (let dx = -SEG.half; dx < SEG.half; dx++) {
      const xx = x + dx, zc = Math.round(centreZ(xx));
      c.box(xx, gy - 1, zc - SEG.wid, xx, gy, zc + SEG.wid, I.plate);
      c.box(xx, gy + 1, zc - SEG.wid, xx, gy + 1, zc - SEG.wid, I.plate); c.box(xx, gy + 1, zc + SEG.wid, xx, gy + 1, zc + SEG.wid, I.plate);
      if (((dx + SEG.half) % SEG.lamp) === 0) { c.set(xx, gy + 2, zc - SEG.wid, I.lantern); c.set(xx, gy + 2, zc + SEG.wid, I.lantern); }
      if (((dx + SEG.half) % SEG.pillar) === 4) for (const side of [-1, 1]) c.box(xx, gy - SEG.down, zc + side * (SEG.wid - 1), xx, gy - 2, zc + side * (SEG.wid - 1), I.brick);
    }
  },
  /** Stone tower: a 5 by 5 brick shaft, a door and slits on the west face, a plank platform on top ringed by a crenellated parapet. The posts stand on the platform. */
  tower(c, p, I, K) {
    const {x, z, gy} = p, h = TOWER.half, top = gy + TOWER.wall;
    K.pad(c, I, p, x - h - 1, z - h - 1, x + h + 1, z + h + 1);
    shell(c, I, x - h, z - h, x + h, z + h, gy + 1, top - 1, I.brick);
    c.box(x - h + 1, top, z - h + 1, x + h - 1, top, z + h - 1, I.planks); c.box(x - h, top, z - h, x + h, top, z + h, I.planks);
    for (let k = -h; k <= h; k++) for (const [ax, az] of [[x + k, z - h], [x + k, z + h], [x - h, z + k], [x + h, z + k]]) if ((k & 1) === 0) c.set(ax, top + 1, az, I.brick);
    c.box(x - h, gy + 1, z, x - h, gy + 2, z, 0); // the door, west
    for (const dz of [-1, 1]) c.set(x - h, gy + 5, z + dz, 0); // slits
    c.set(x, gy + 1, z, I.ammo);
  },
  /** A wall segment 24 long across the road: brick, a bag parapet and a firing step, soldiers walk its top. */
  wall(c, p, I, K) {
    const {x, z, gy} = p, bag = K.bagOf(I, p);
    for (let dz = -WALL.half; dz < WALL.half; dz++) {
      c.box(x - WALL.thick, gy - WALL.sunk, z + dz, x + WALL.thick, gy + WALL.up, z + dz, I.brick);
      if ((dz & 1) === 0) c.set(x - WALL.thick, gy + WALL.up + 1, z + dz, bag);
    }
    c.box(x + WALL.thick + 1, gy + 1, z - WALL.half, x + WALL.thick + 1, gy + 3, z + WALL.half - 1, I.planks); // the walkway's stair side: planks leaning on the back
  },
  /** The Citadel's keep: four storeys of brick with plank floors, a door on the west face, slits, a crenellated roof, a lamp on each corner of the roof. */
  keep(c, p, I, K) {
    const {x, z, gy} = p, h = KEEP.half, top = gy + KEEP.storey * KEEP.storeys;
    K.pad(c, I, p, x - h - 2, z - h - 2, x + h + 2, z + h + 2);
    shell(c, I, x - h, z - h, x + h, z + h, gy + 1, top - 1, I.brick);
    for (let s = 1; s < KEEP.storeys; s++) c.box(x - h + 1, gy + s * KEEP.storey, z - h + 1, x + h - 1, gy + s * KEEP.storey, z + h - 1, I.planks);
    c.box(x - h, top, z - h, x + h, top, z + h, I.planks);
    for (let k = -h; k <= h; k++) for (const [ax, az] of [[x + k, z - h], [x + k, z + h], [x - h, z + k], [x + h, z + k]]) if ((k & 1) === 0) c.set(ax, top + 1, az, I.brick);
    c.box(x - h, gy + 1, z - 1, x - h, gy + 3, z + 1, 0); // the door
    for (let s = 0; s < KEEP.storeys; s++) for (const dz of [-3, 3]) c.set(x - h, gy + 3 + s * KEEP.storey, z + dz, 0);
    for (const [ax, az] of [[x - h, z - h], [x + h, z - h], [x - h, z + h], [x + h, z + h]]) c.set(ax, top + 2, az, I.lantern);
    c.set(x + h - 1, gy + 1, z, I.locker); c.set(x + h - 1, gy + 1, z - 2, I.armoury); c.set(x + h - 1, gy + 1, z + 2, I.armoury);
  },
  /** A ruined church: a nave of brick walls with the shelling's holes, a door west, an altar of crates, and a bell tower at the west end with a floor on top. */
  church(c, p, I, K) {
    const {x, z, gy} = p, [a, b] = CHURCH.nave, w = CHURCH.wid, t = CHURCH.tower, hole = (xx, y, zz) => K.hash01(p.x, xx + y * 31, y, zz) < CHURCH_LOSS + (y - gy) * 0.02;
    K.pad(c, I, p, x + a - 6, z - w - 1, x + b + 1, z + w + 1);
    for (let xx = x + a; xx <= x + b; xx++) for (let zz = z - w; zz <= z + w; zz++) {
      const edge = xx === x + a || xx === x + b || Math.abs(zz - z) === w;
      if (!edge) continue;
      for (let y = gy + 1; y <= gy + CHURCH.wall; y++) if (!(y > gy + 3 && hole(xx, y, zz)) && !(xx === x + a && Math.abs(zz - z) <= 1 && y <= gy + 4)) c.set(xx, y, zz, I.brick);
    }
    const tx = x + a - 2;
    shell(c, I, tx - t, z - t, tx + t, z + t, gy + 1, gy + CHURCH.towerUp - 1, I.brick);
    c.box(tx - t, gy + CHURCH.towerUp, z - t, tx + t, gy + CHURCH.towerUp, z + t, I.planks);
    c.box(tx - t, gy + 1, z, tx - t, gy + 3, z, 0); c.box(tx + t, gy + 1, z, tx + t, gy + 3, z, 0);
    c.box(x + b - 2, gy + 1, z - 1, x + b - 2, gy + 1, z + 1, I.supply); c.set(x + b - 2, gy + 2, z, I.lantern);
    for (let i = 0; i < 6; i++) c.set(x + a + 2 + Math.floor(K.hash01(p.x, i, 3, z) * (b - a - 3)), gy + 1, z - w + 2 + Math.floor(K.hash01(p.x, i, 4, z) * (2 * w - 3)), I.rubble);
  },
  /** The armoury: a low olive bunker with a roof, a wide door on the west face, and rows of armoury crates, a locker and a lamp inside. */
  armoury(c, p, I, K) {
    const {x, z, gy} = p;
    K.pad(c, I, p, x - 7, z - 6, x + 7, z + 6);
    shell(c, I, x - 5, z - 4, x + 5, z + 4, gy + 1, gy + 4, I.hull);
    c.box(x - 5, gy + 5, z - 4, x + 5, gy + 5, z + 4, I.plate);
    c.box(x - 5, gy + 1, z - 1, x - 5, gy + 3, z + 1, 0);
    for (const dz of [-3, 3]) for (let dx = -3; dx <= 3; dx += 2) c.set(x + dx, gy + 1, z + dz, I.armoury);
    c.set(x + 4, gy + 1, z, I.locker); c.set(x, gy + 4, z, I.lantern);
    c.box(x - 7, gy + 1, z - 3, x - 7, gy + 1, z + 3, K.bagOf(I, p));
  },
};
