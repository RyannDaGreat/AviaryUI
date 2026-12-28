/**
 * The showpiece castle (about 70 x 70 with its moat): a curtain wall with a wall walk and merlons, four round corner towers with
 * cone roofs, a gatehouse with a half-raised portcullis and a plank drawbridge, a four-floor keep with a great hall, a courtyard
 * fountain, stables, a barracks and an armory, banners, torches and lanterns. Everything is laid out relative to the centre
 * (0, 0) with +z the gate side, and hangs on one ground level L, so every column draws the same castle.
 *
 * Offsets named dx, dz are castle-relative; y values are written as L + n.
 */
import {ID} from "../blocks.js";
import {hash3, rand01} from "../noise.js";
import {makeFrame, levelTerrain, stairId, ladderId, torchId, facingToward, footing} from "./kit.js";
import {drawHouse} from "./buildings.js";
import {cellKind} from "./tower.js";

/** Largest of |dx|, |dz|: outer face of the curtain wall, the wall thickness, outer edge of the moat. */
const WALL_OUTER = 27, WALL_THICK = 4, MOAT_OUTER = 33;
const WALL_INNER = WALL_OUTER - WALL_THICK + 1;     // innermost wall ring
const WALL_HEIGHT = 8;                              // wall blocks above the ground; the wall walk stands on top
/** Flat ground reaches this far, then blends back into the land over BLEND blocks. */
const FLAT_HALF = 37, BLEND = 6;
const CLEAR_ABOVE = 40;
const MOAT_DEPTH = 3;                               // moat blocks under the ground: two of water, one of gravel
/** Corner towers: centre offset, radius, wall height above the ground, cone levels. */
const TOWER_AT = 26, TOWER_R = 5, TOWER_TOP = 20, CONE_LEVELS = 6;
/** Rooms in a tower are one wall height apart (so the second floor is level with the wall walk). */
const TOWER_FLOOR = WALL_HEIGHT;
/** Keep: half width, north and south wall rows (dz), floor spacing, wall height. */
const KEEP = {hx: 9, z0: -18, z1: 0, floor: 6, top: 24};
/** Gatehouse: half width and dz range. */
const GATE = {hx: 6, z0: 21, z1: 30, passage: 1, passageHeight: 4};
const SALT = 7500;
const BANNER_COLOURS = ["red", "blue", "yellow", "green", "purple", "orange"];
const ROOFS = ["shingle_blue", "shingle_red", "shingle_green", "shingle_red"];

/**
 * Pure function. Cone roof cell at level k above the base: 0 nothing, 1 a stair, 2 a full block.
 *
 * @param {number} dx - offset from the tower centre
 * @param {number} dz
 * @param {number} baseR - radius of level 0
 * @param {number} k - level
 * @returns {number} 0, 1 or 2
 *
 * @example coneCell(0, 0, 6, 0) // 2
 * @example coneCell(6, 0, 6, 0) // 1
 * @example coneCell(6, 0, 6, 3) // 0
 */
export const coneCell = (dx, dz, baseR, k) => cellKind(dx, dz, baseR - k, true) === 0 ? 0 : cellKind(dx, dz, baseR - k, true) === 1 ? 1 : 2;

/**
 * Query. Plans the castle.
 *
 * @param {object} gen
 * @param {number} cx - centre x
 * @param {number} cz - centre z
 * @param {number} L - ground level over the whole castle
 * @returns {{rect: number[], parts: object[], kind: string}}
 */
export function planCastle(gen, cx, cz, L) {
  const full = FLAT_HALF + BLEND;
  const rect = [cx - full, cz - full, cx + full, cz + full];
  const h = (x, y, z, s) => rand01(hash3(gen.seed + SALT + s, x, y, z));
  const brick = (x, y, z) => { const r = h(x, y, z, 1); return ID[r < 0.12 ? "mossy_brick" : r < 0.2 ? "rubble_brick" : "stone_brick"]; };
  const sub = (x0, z0, x1, z1) => [cx + x0, cz + z0, cx + x1, cz + z1];
  const kit = {cx, cz, L, h, brick, sub};
  const parts = [
    {rect, draw: b => levelTerrain(b, (x, z, g) => {
      const m = Math.max(Math.abs(x - cx), Math.abs(z - cz));
      if (m <= FLAT_HALF) return L;
      if (m >= full) return null;
      const t = (m - FLAT_HALF) / BLEND;
      return Math.round(L + (g - L) * t * t * (3 - 2 * t));
    }, CLEAR_ABOVE)},
    wallPart(kit),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => towerPart(kit, sx, sz, ROOFS[i])),
    gatePart(kit),
    keepPart(kit),
    courtyardPart(kit),
    stablesPart(kit),
    ...[[6, 2, 1], [-8, 1, 2]].map(([dz, variant, roof]) => barracksPart(kit, dz, variant, roof)),
  ];
  return {kind: "castle", rect, parts};
}

/** Pure function. Visits each cell of a column inside a rectangle: fn(x, z, dx, dz). Command-style helper for draw loops. */
function eachCell(b, r, cx, cz, fn) {
  for (let z = Math.max(b.z0, r[1]); z <= Math.min(b.z1, r[3]); z++) for (let x = Math.max(b.x0, r[0]); x <= Math.min(b.x1, r[2]); x++) fn(x, z, x - cx, z - cz);
}

/** Command-style helpers bound to a castle: write at castle-relative offsets. */
function writer(b, kit) {
  const {cx, cz} = kit;
  return {
    set: (dx, y, dz, id) => b.set(cx + dx, y, cz + dz, id),
    mb: (key, dx, y, dz, facing, opts) => b.mb(key, cx + dx, y, cz + dz, facing, opts),
    box: (dx0, y0, dz0, dx1, y1, dz1, id, only) => b.fill(cx + dx0, y0, cz + dz0, cx + dx1, y1, cz + dz1, id, only),
  };
}

/** Command. Moat, curtain wall, wall walk, merlons, rail, torches and lanterns. */
function wallPart(kit) {
  const {cx, cz, L, brick, sub} = kit, r = sub(-MOAT_OUTER, -MOAT_OUTER, MOAT_OUTER, MOAT_OUTER);
  return {rect: r, draw: b => eachCell(b, r, cx, cz, (x, z, dx, dz) => {
    const m = Math.max(Math.abs(dx), Math.abs(dz));
    if (m > WALL_OUTER) {
      b.fill(x, L - MOAT_DEPTH + 1, z, x, L - 1, z, ID.water_8); b.set(x, L, z, 0); b.set(x, L - MOAT_DEPTH, z, ID.gravel);
      return;
    }
    if (m < WALL_INNER) return;
    const walk = m > WALL_INNER && m < WALL_OUTER;
    for (let y = L; y <= L + WALL_HEIGHT; y++) b.set(x, y, z, y === L + WALL_HEIGHT && walk ? ID.polished : brick(x, y, z));
    const top = L + WALL_HEIGHT + 1, onX = Math.abs(dx) > Math.abs(dz);
    if (m === WALL_OUTER) {
      if ((dx + dz) % 2 === 0) b.set(x, top, z, brick(x, top, z));
      if ((dx + dz) % 8 === 0) b.set(x, top + 1, z, ID.lantern);
    }
    if (m === WALL_INNER) b.set(x, top, z, ID.stone_wall);
    if (m === WALL_INNER && (dx + dz) % 6 === 3 && Math.min(Math.abs(dx), Math.abs(dz)) < WALL_INNER - 1) {
      const facing = onX ? (dx > 0 ? 3 : 1) : (dz > 0 ? 0 : 2);
      b.set(x + (onX ? (dx > 0 ? -1 : 1) : 0), L + 4, z + (onX ? 0 : (dz > 0 ? -1 : 1)), torchId(facing));
    }
  })};
}

/** Command. One round corner tower: hollow rooms, floors, a ladder, slits and windows, a door to the courtyard, doorways to the wall walk, a cone roof. */
function towerPart(kit, sx, sz, roof) {
  const {cx, cz, L, brick} = kit, tx = cx + sx * TOWER_AT, tz = cz + sz * TOWER_AT;
  const r = [tx - TOWER_R - 2, tz - TOWER_R - 2, tx + TOWER_R + 2, tz + TOWER_R + 2];
  const ladder = [sx * (TOWER_R - 1), 0], ladderFacing = sx > 0 ? 3 : 1;
  const coneTop = L + TOWER_TOP + 1;
  return {rect: r, draw: b => {
    eachCell(b, r, tx, tz, (x, z, dx, dz) => {
      const kind = cellKind(dx, dz, TOWER_R, true);
      for (let k = 0; k < CONE_LEVELS; k++) {
        const c = coneCell(dx, dz, TOWER_R + 1, k);
        if (c) b.set(x, coneTop + k, z, c === 1 ? stairId(roof, facingToward(dx, dz, 0, 0)) : ID[roof]);
      }
      if (kind === 0) return;
      footing(b, x, L, z, ID.stone_brick);
      if (kind === 1) { for (let y = L; y <= L + TOWER_TOP; y++) b.set(x, y, z, brick(x, y, z)); return; }
      b.fill(x, L + 1, z, x, L + TOWER_TOP, z, 0);
      const hole = dx === ladder[0] && dz === ladder[1];
      for (let k = 0; k <= 2; k++) if (!(hole && k > 0)) b.set(x, L + TOWER_FLOOR * k, z, ID.oak_planks);
      if (hole) b.fill(x, L + 1, z, x, L + 2 * TOWER_FLOOR, z, ladderId(ladderFacing));
    });
    const w = writer(b, {cx: tx, cz: tz});
    for (const y of [L + 3, L + 11, L + 19]) for (const [dx, dz] of [[TOWER_R, 0], [-TOWER_R, 0], [0, TOWER_R], [0, -TOWER_R]]) {
      if (y === L + 3 && (dx === -sx * TOWER_R || dz === -sz * TOWER_R)) continue;
      w.set(dx, y, dz, y === L + 11 ? ID.glass : 0);
    }
    for (const y of [L + 4, L + 12, L + 18]) { w.set(0, y, 1 - TOWER_R, torchId(2)); w.set(0, y, TOWER_R - 1, torchId(0)); }
    w.set(-3 * sx, L + 1, 2 * sz, ID.crate); w.set(-3 * sx, L + 1, 3 * sz, ID.barrel);
    w.set(-3 * sx, L + TOWER_FLOOR * 2 + 1, 2 * sz, ID.crate);
    // entrance door from the courtyard, through the inner wall ring
    const doorFacing = sz > 0 ? 0 : 2;
    w.mb("door_iron", -4 * sx, L + 1, -2 * sz, doorFacing);
    // doorways from the wall walk, along both walls that meet the tower
    for (let k = 3; k <= 6; k++) for (const y of [L + WALL_HEIGHT + 1, L + WALL_HEIGHT + 2]) {
      for (const dz of [0, -sz]) w.set(-sx * k, y, dz, 0);
      for (const dx of [0, -sx]) w.set(dx, y, -sz * k, 0);
    }
    w.set(0, coneTop + CONE_LEVELS, 0, ID.fence);
    w.box(0, coneTop + CONE_LEVELS + 1, 0, 0, coneTop + CONE_LEVELS + 2, 0, ID.fence);
    w.set(0, coneTop + CONE_LEVELS + 3, 0, ID.fluff_red); w.set(1, coneTop + CONE_LEVELS + 3, 0, ID.fluff_red);
  }};
}

/** Command. Gatehouse on the +z side: passage, half-raised portcullis, upper hall, roof, banners, drawbridge, approach path. */
function gatePart(kit) {
  const {cx, cz, L, brick, sub} = kit, r = sub(-GATE.hx - 1, GATE.z0 - 1, GATE.hx + 1, MOAT_OUTER + 9);
  return {rect: r, draw: b => {
    const w = writer(b, kit);
    for (let dz = GATE.z0; dz <= GATE.z1; dz++) for (let dx = -GATE.hx; dx <= GATE.hx; dx++) {
      const x = cx + dx, z = cz + dz;
      if (!b.inside(x, z)) continue;
      footing(b, x, L, z, ID.stone_brick);
      for (let y = L; y <= L + 12; y++) b.set(x, y, z, brick(x, y, z));
      const edge = Math.abs(dx) === GATE.hx || dz === GATE.z0 || dz === GATE.z1;
      if (edge && (dx + dz) % 2 === 0) b.set(x, L + 13, z, brick(x, L + 13, z));
    }
    w.box(-GATE.passage, L + 1, GATE.z0, GATE.passage, L + GATE.passageHeight, GATE.z1, 0);
    w.box(-GATE.passage - 1, L, GATE.z0 - 2, GATE.passage + 1, L, GATE.z0 - 1, ID.gravel);
    w.box(-GATE.passage, L, GATE.z0, GATE.passage, L, GATE.z1, ID.polished);
    w.mb("portcullis_wide", -GATE.passage, L + 1, 23, 0, {corner: true, open: 1}); // raised: the castle is open until someone drops it
    for (const z of [25, 28]) { w.set(-GATE.passage, L + 3, z, torchId(1)); w.set(GATE.passage, L + 3, z, torchId(3)); }
    // upper hall level with the wall walk, doorways to the wall walk on both sides
    w.box(-4, L + WALL_HEIGHT, 22, 4, L + WALL_HEIGHT, 29, ID.oak_planks);
    w.box(-4, L + WALL_HEIGHT + 1, 22, 4, L + WALL_HEIGHT + 3, 29, 0);
    for (const dz of [25, 26]) for (const sx of [-1, 1]) w.box(sx * 5, L + WALL_HEIGHT + 1, dz, sx * 6, L + WALL_HEIGHT + 2, dz, 0);
    for (const dx of [-3, 0, 3]) w.set(dx, L + WALL_HEIGHT + 2, GATE.z1, ID.glass);
    w.set(-3, L + WALL_HEIGHT + 1, 28, ID.crate); w.set(3, L + WALL_HEIGHT + 1, 28, ID.barrel); w.set(0, L + WALL_HEIGHT + 3, 23, ID.lantern);
    w.set(-3, L + WALL_HEIGHT + 3, 29, torchId(0)); w.set(3, L + WALL_HEIGHT + 3, 29, torchId(0));
    // banners on the outer face, lanterns on the corners
    for (const [dx, colour] of [[-3, "red"], [3, "red"], [-5, "blue"], [5, "blue"]]) w.box(dx, L + 4, GATE.z1 + 1, dx, L + 9, GATE.z1 + 1, ID[`fluff_${colour}`]);
    for (const sx of [-1, 1]) w.set(sx * GATE.hx, L + 14, GATE.z1, ID.lantern);
    // drawbridge over the moat and the path to it
    w.box(-2, L, GATE.z1 + 1, 2, L, MOAT_OUTER, ID.oak_planks);
    w.box(-2, L + 1, GATE.z1 + 1, -2, L + 1, MOAT_OUTER, ID.fence); w.box(2, L + 1, GATE.z1 + 1, 2, L + 1, MOAT_OUTER, ID.fence);
    w.box(-1, L, MOAT_OUTER + 1, 1, L, MOAT_OUTER + 8, ID.gravel);
    for (const sx of [-1, 1]) for (const dz of [MOAT_OUTER + 2, MOAT_OUTER + 7]) { w.box(sx * 3, L + 1, dz, sx * 3, L + 3, dz, ID.fence); w.set(sx * 3, L + 4, dz, ID.lantern); }
  }};
}

/** Command. The keep: walls, floors, ladder, great hall with throne dais, tables, shelves, banners, windows, upper rooms, roof deck and corner turrets. */
function keepPart(kit) {
  const {cx, cz, L, brick, sub} = kit, {hx, z0, z1} = KEEP, r = sub(-hx - 2, z0 - 2, hx + 2, z1 + 3);
  const zc = (z0 + z1) / 2, ladderAt = [-(hx - 2), zc];
  const interior = (dx, dz) => Math.abs(dx) <= hx - 2 && dz >= z0 + 2 && dz <= z1 - 2;
  return {rect: r, draw: b => {
    const w = writer(b, kit), top = L + KEEP.top;
    eachCell(b, r, cx, cz, (x, z, dx, dz) => {
      if (Math.abs(dx) > hx || dz < z0 || dz > z1) return;
      footing(b, x, L, z, ID.stone_brick);
      if (!interior(dx, dz)) {
        for (let y = L; y <= top; y++) b.set(x, y, z, brick(x, y, z));
        const corner = Math.abs(dx) >= hx - 2 && (dz <= z0 + 2 || dz >= z1 - 2);
        if (corner) { for (let y = top + 1; y <= top + 4; y++) b.set(x, y, z, brick(x, y, z)); if ((dx + dz) % 2 === 0) b.set(x, top + 5, z, brick(x, top + 5, z)); }
        else if ((dx + dz) % 2 === 0) b.set(x, top + 1, z, brick(x, top + 1, z));
        return;
      }
      b.fill(x, L + 1, z, x, top - 1, z, 0);
      const hole = dx === ladderAt[0] && dz === ladderAt[1];
      const checker = (dx + dz) % 2 === 0;
      const carpet = Math.abs(dx) <= 1 && dz <= -1;
      b.set(x, L, z, carpet ? ID.fluff_red : checker ? ID.marble_dark : ID.flagstone); // the castle palette: flagstone, black marble, dark parquet (doors/palettes.js)
      const ring = Math.max(Math.abs(dx), Math.abs(dz - zc)) >= KEEP.floor;
      if (ring && !hole) b.set(x, L + KEEP.floor, z, ID.parquet_dark);
      if (!hole) for (const k of [2, 3]) b.set(x, L + KEEP.floor * k, z, ID.parquet_dark);
      b.set(x, top, z, hole ? 0 : ID.polished);
    });
    w.box(ladderAt[0], L + 1, ladderAt[1], ladderAt[0], top, ladderAt[1], ladderId(1));
    // entrance: a double castle door, three high, in the two cells left of the middle line
    w.box(-1, L + 1, z1 - 1, 0, L + 3, z1, 0);
    w.mb("door_castle", -1, L + 1, z1, 2, {corner: true});
    w.box(-1, L, z1 + 1, 1, L, z1 + 2, ID.polished);
    // windows in all four walls on hall, third and fourth floor
    for (const wy of [L + 7, L + 14, L + 20]) {
      for (const dx of [-5, -2, 2, 5]) { w.box(dx, wy, z1 - 1, dx, wy + 1, z1, ID.glass); w.box(dx, wy, z0, dx, wy + 1, z0 + 1, ID.glass); }
      for (const dz of [-14, -9, -4]) for (const sx of [-1, 1]) w.box(sx * hx, wy, dz, sx * (hx - 1), wy + 1, dz, ID.glass);
    }
    // great hall: dais, throne, banners, tables, shelves, torches
    w.box(-4, L + 1, z0 + 2, 4, L + 1, z0 + 4, ID.stone_brick);
    w.box(-4, L + 1, z0 + 5, 4, L + 1, z0 + 5, ID.stone_brick_slab);
    w.set(0, L + 2, z0 + 3, stairId("oak_planks", 0)); w.set(-1, L + 2, z0 + 3, ID.fluff_red); w.set(1, L + 2, z0 + 3, ID.fluff_red);
    for (const [i, dx] of [-6, -3, 3, 6].entries()) w.box(dx, L + 4, z0 + 2, dx, L + 9, z0 + 2, ID[`fluff_${BANNER_COLOURS[i % BANNER_COLOURS.length]}`]);
    for (const sx of [-1, 1]) {
      for (let dz = z0 + 6; dz <= z1 - 4; dz++) {
        w.set(sx * 4, L + 1, dz, ID.oak_planks_slab_top); w.set(sx * 6, L + 1, dz, ID.oak_planks_slab);
        if (dz % 3 === 0) w.set(sx * 4, L + 2, dz, ID.lantern);
      }
      for (let dz = z0 + 3; dz <= z1 - 3; dz++) if (dz !== zc) { w.box(sx * (hx - 2), L + 1, dz, sx * (hx - 2), L + 2, dz, ID.bookshelf); }
      for (const dz of [-13, -5]) w.set(sx * (hx - 2), L + 4, dz, torchId(sx > 0 ? 3 : 1));
      w.box(sx * (KEEP.floor), L + KEEP.floor + 1, z0 + 2, sx * KEEP.floor, L + KEEP.floor + 1, z1 - 2, ID.fence);
    }
    // third floor: library and bedrooms; fourth floor: armory; roof deck
    for (let dx = -hx + 2; dx <= hx - 2; dx++) if (Math.abs(dx) > 1) w.box(dx, L + KEEP.floor * 2 + 1, z0 + 2, dx, L + KEEP.floor * 2 + 2, z0 + 2, ID.bookshelf);
    for (const [dx, dz] of [[-6, -4], [6, -4], [-6, -14], [6, -14]]) w.set(dx, L + KEEP.floor * 2 + 1, dz, ID.cot);
    w.set(0, L + KEEP.floor * 2 + 1, -6, ID.workbench); w.set(0, L + KEEP.floor * 2 + 2, -6, ID.lantern);
    for (const [dx, dz, id] of [[-6, -14, ID.workbench], [-5, -14, ID.forge], [-6, -4, ID.crate], [-5, -4, ID.crate], [6, -14, ID.barrel], [6, -4, ID.kiln], [0, -9, ID.workbench]]) w.set(dx, L + KEEP.floor * 3 + 1, dz, id);
    for (const k of [2, 3]) for (const [dx, dz, f] of [[-hx + 2, -12, 1], [hx - 2, -12, 3], [-hx + 2, -5, 1], [hx - 2, -5, 3], [0, z0 + 2, 2]]) w.set(dx, L + KEEP.floor * k + 3, dz, torchId(f));
    w.box(0, top + 1, -9, 0, top + 6, -9, ID.fence); w.box(1, top + 6, -9, 3, top + 6, -9, ID.fluff_red);
    for (const [dx, dz] of [[-hx + 2, z0 + 2], [hx - 2, z0 + 2], [-hx + 2, z1 - 2], [hx - 2, z1 - 2]]) w.set(dx, top + 1, dz, ID.torch);
  }};
}

/** Command. Courtyard paving, central path, fountain, lamp posts. */
function courtyardPart(kit) {
  const {cx, cz, L, sub} = kit, r = sub(-WALL_INNER, -WALL_INNER, WALL_INNER, WALL_INNER), fountain = [0, 11];
  return {rect: r, draw: b => {
    const w = writer(b, kit);
    w.box(-1, L, 3, 1, L, GATE.z0 - 1, ID.gravel);
    for (const sx of [-1, 1]) for (const dz of [6, 16]) { w.box(sx * 3, L + 1, dz, sx * 3, L + 3, dz, ID.fence); w.set(sx * 3, L + 4, dz, ID.lantern); }
    eachCell(b, r, cx, cz, (x, z, dx, dz) => {
      const d = Math.hypot(dx - fountain[0], dz - fountain[1]);
      if (d <= 6.3 && d > 4.3) b.set(x, L, z, ID.rubble_brick);
      if (d > 4.3) return;
      if (d > 3.3) b.fill(x, L, z, x, L + 2, z, ID.stone_brick);
      else { b.set(x, L, z, ID.stone_brick); b.set(x, L + 1, z, ID.water_8); }
    });
    w.box(fountain[0], L + 1, fountain[1], fountain[0], L + 3, fountain[1], ID.pillar); w.set(fountain[0], L + 4, fountain[1], ID.water_8);
    for (const [dx, dz] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) w.set(fountain[0] + dx, L + 3, fountain[1] + dz, ID.lantern);
  }};
}

/** Command. Stables against the east wall: thatch roof on posts, stall fences, hay and barrels. */
function stablesPart(kit) {
  const {L, sub} = kit, r = sub(13, 0, WALL_INNER - 1, 16);
  return {rect: r, draw: b => {
    const w = writer(b, kit);
    for (let dx = 16; dx <= 23; dx++) for (let dz = 1; dz <= 15; dz++) w.set(dx, L, dz, kit.h(dx, 0, dz, 2) < 0.6 ? ID.thatch : ID.dirt);
    w.box(14, L + 5, 0, 23, L + 5, 16, ID.thatch_slab);
    for (const dz of [0, 4, 8, 12, 16]) w.box(15, L + 1, dz, 15, L + 4, dz, ID.oak_log);
    for (const dz of [4, 8, 12]) { w.box(16, L + 1, dz, 22, L + 1, dz, ID.fence); w.set(16, L + 2, dz, ID.lantern); }
    for (const dz of [2, 6, 10, 14]) { w.set(23, L + 1, dz, ID.thatch); w.set(22, L + 1, dz - 1, ID.barrel); }
    w.box(14, L + 4, 0, 14, L + 4, 16, ID.oak_planks_slab_top);
  }};
}

/** Command. A stone barracks or armory against the west wall, door facing the courtyard. */
function barracksPart(kit, dz, variant, roof) {
  const {L, sub, cx, cz} = kit, rect = sub(-24, dz - 6, -14, dz + 6);
  return {rect, draw: b => {
    const f = makeFrame(b, cx - 15, cz + dz, 1);
    drawHouse(f, {L, hw: 3, d: 7, H: 4, wall: "chalk_brick", beam: "oak_log", floor: "oak_planks", door: "door_iron", roof: ["shingle_blue", "shingle_red"][roof - 1], variant, flowers: false, chimney: true});
    for (const k of [0, 1]) f.set(k ? -3 : 3, L + 1, -1, ID.barrel);
  }};
}
