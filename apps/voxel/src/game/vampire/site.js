/**
 * The vampire castle's blocks (owner msg 152). A fixed site of the universe atlas: a crag lifts the land, a walled castle stands on its level top
 * (curtain wall, four corner towers, a gatehouse, a great hall with a throne, a bell tower, a graveyard in the courtyard), a crypt lies under the
 * great hall (coffins, a cell block, the Lord's vault with the hoard), and a road runs south from the gate between two rows of pikes, with more
 * pikes scattered over the crag's foot. Every pike carries a ragged figure or a skull.
 *
 * The castle is dark on purpose: vampires fear light (creatures.js), so it holds no torch and no lamp. The windows are red glass. A visitor
 * brings their own light, and that is the cheat of the story.
 *
 * Local frame: see place.js. Offsets named dx, dz are castle-relative, y values are written as L + n (L: the plateau level). Parts draw in list order
 * (the crag first, the crypt before the hall, whose stair cuts down into it, the pikes last, on the ground the crag made). The great hall has a gabled slate roof.
 * Pure module (no three.js): the world workers import it through structures/kinds.js.
 */
import {ID, blocks} from "../blocks.js";
import {hash3, rand01} from "../noise.js";
import {stairId, ladderId, median} from "../structures/kit.js";
import {cellKind} from "../structures/tower.js";
import {coneCell} from "../structures/castle.js";
import {SEA} from "../constants.js";
import {CASTLE, WALL, CORNER, KEEP, TOWER, CRYPT, STAIR} from "./place.js";
import {cragHeight, gableAt, onRoad, pikeSpots} from "./plan.js";

/** The block table that throws on a key nobody registered (a typo writes `undefined` into a column otherwise). */
const B = new Proxy(ID, {get: (ids, key) => { if (ids[key] === undefined) throw new Error(`vampire/site: no block "${String(key)}"`); return ids[key]; }});

/** Blocks above the new ground that are cleared to air (trees, bushes, old hill tops), and blocks filled under a raised crag below the natural ground (a cave mouth under it is closed). */
const CLEAR_ABOVE = 16, FILL_PAD = 4;
/** Hash salts: the crag's roughness, its top blocks, the bricks, the pikes' cloth. */
const SALT = {rough: 9201, top: 9202, brick: 9203, cloth: 9204};
/** Pole height of a pike (blocks), with its body on top of it. */
const POLE = 3;
/** Share of bricks that are mossy or broken (the castle is old). */
const BRICK_MOSS = 0.1, BRICK_RUBBLE = 0.07;
/** Corner tower and bell tower doorway: the door sits this far from the centre. */
const DOOR_OFFSET = [3, 4];

/** Pure function. A 0..1 hash of a world cell and a salt. @example hashUnit(1, 2, 3, 4) >= 0 // true */
const hashUnit = (seed, x, z, salt) => rand01(hash3(seed, x, z, salt));

/**
 * Query. The level of the plateau: the median natural ground over a grid of points round the middle, plus the crag's rise. The same for every
 * column (the plan is made once per request), so every column draws the same castle.
 *
 * @param {object} gen - terrain generator (gen.surfaceY)
 * @param {{x: number, z: number}} at - the middle
 * @returns {number}
 */
export function castleLevel(gen, at) {
  const ys = [];
  for (let dz = -30; dz <= 30; dz += 15) for (let dx = -30; dx <= 30; dx += 15) ys.push(gen.surfaceY(at.x + dx, at.z + dz));
  return median(ys) + CASTLE.rise;
}

/** Command. Visits each cell of a column inside a rectangle: fn(x, z, dx, dz) with the offsets from (cx, cz). */
function eachCell(b, r, cx, cz, fn) {
  for (let z = Math.max(b.z0, r[1]); z <= Math.min(b.z1, r[3]); z++) for (let x = Math.max(b.x0, r[0]); x <= Math.min(b.x1, r[2]); x++) fn(x, z, x - cx, z - cz);
}

/**
 * Command. Records a creature spawn at a world point when its cell lies in the column. (b.spawn tests the fractional point itself against the column's last
 * cell, so a spawn at x.5 on a column's last row or column belongs to no column; this tests the cell.)
 */
function spawnIn(b, kind, x, y, z) {
  if (b.inside(Math.floor(x), Math.floor(z))) b.ctx.spawns.push({kind, x, y, z});
}

/** Pure function. Writers bound to the castle's middle: set, box and multiblock at castle-relative offsets. */
function writer(b, kit) {
  const {cx, cz} = kit;
  return {
    set: (dx, y, dz, id) => b.set(cx + dx, y, cz + dz, id),
    box: (dx0, y0, dz0, dx1, y1, dz1, id, only) => b.fill(cx + dx0, y0, cz + dz0, cx + dx1, y1, cz + dz1, id, only),
    mb: (key, dx, y, dz, facing, opts) => b.mb(key, cx + dx, y, cz + dz, facing, opts),
    spawn: (kind, dx, y, dz) => spawnIn(b, kind, cx + dx + 0.5, y, cz + dz + 0.5),
  };
}

/** Query. Plans the castle at a request {x, z}: the rectangle and the parts in drawing order. */
export function forcedVampireCastle(gen, req) {
  const cx = req.x, cz = req.z, L = castleLevel(gen, req), seed = gen.seed;
  const brick = (x, y, z) => { const r = hashUnit(seed, x * 31 + y, z, SALT.brick); return B[r < BRICK_MOSS ? "mossy_brick" : r < BRICK_MOSS + BRICK_RUBBLE ? "rubble_brick" : "basalt_brick"]; };
  const kit = {cx, cz, L, seed, brick};
  const reach = CASTLE.reach, rect = [cx - reach, cz - reach, cx + reach, cz + reach];
  const sub = (x0, z0, x1, z1) => [cx + x0, cz + z0, cx + x1, cz + z1];
  const parts = [
    cragPart(kit, sub),
    wallPart(kit, sub),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => cornerTower(kit, sub, sx, sz)),
    gatePart(kit, sub),
    cryptPart(kit, sub),
    keepPart(kit, sub),
    courtyardPart(kit, sub),
    bellTower(kit, sub),
    roadPart(kit, sub),
    ...pikeParts(kit),
  ];
  return {kind: "vampire_castle", rect, parts};
}

/** Command. The crag: raises (or cuts) the ground to the plateau and a smooth slope, in stone with a little gravel and grass, and clears what stood there. */
function cragPart(kit, sub) {
  const {cx, cz, L, seed} = kit, [px, pz] = CASTLE.plateau, far = CASTLE.blend, r = sub(-px - far, -pz - far, px + far, pz + far);
  return {rect: r, draw: b => eachCell(b, r, cx, cz, (x, z, dx, dz) => {
    const g = b.groundAt(x, z), t = cragHeight(dx, dz, g, L, hashUnit(seed, x, z, SALT.rough));
    if (t === null) return;
    const rough = hashUnit(seed, x >> 2, z >> 2, SALT.top), onPlateau = Math.abs(dx) <= px && Math.abs(dz) <= pz;
    const top = onPlateau ? B.stone : t - g > 3 && rough < 0.55 ? B.stone : rough < 0.15 ? B.gravel : rough < 0.25 ? B.mossstone : B.grass;
    if (t > g) b.fill(x, g - FILL_PAD, z, x, t - 1, z, B.stone);
    else if (t < g) b.fill(x, t + 1, z, x, g, z, 0);
    b.set(x, t, z, top);
    b.fill(x, Math.max(g, t) + 1, z, x, Math.max(g, t) + CLEAR_ABOVE, z, 0, id => id !== 0);
    b.setGround(x, z, t);
  })};
}

/** Command. The curtain wall: a ring of dark brick, the wall walk on top with merlons outside and a low rail inside. */
function wallPart(kit, sub) {
  const {cx, cz, L, brick} = kit, [hx, hz] = WALL.half, r = sub(-hx, -hz, hx, hz), walkY = L + WALL.height;
  return {rect: r, draw: b => eachCell(b, r, cx, cz, (x, z, dx, dz) => {
    const ax = Math.abs(dx), az = Math.abs(dz), ring = Math.min(hx - ax, hz - az); // 0 on the outer face, thick - 1 on the inner face
    if (ring >= WALL.thick) return;
    for (let y = L; y < walkY; y++) b.set(x, y, z, brick(x, y, z));
    if (ring > 0) b.set(x, walkY, z, B.polished); // the wall walk
    else if ((ax + az) % 2 === 0) b.set(x, walkY, z, brick(x, walkY, z)); // merlons: every other cell of the outer row
    if (ring === 0 && (ax + az) % 2 === 0) b.set(x, walkY + 1, z, brick(x, walkY + 1, z));
    if (ring === WALL.thick - 1) b.set(x, walkY + 1, z, B.stone_wall); // the rail on the inner edge
  })};
}

/** Command. One round corner tower: hollow, a plank floor level with the wall walk and a ladder to it, a door to the courtyard, slits, doorways to the wall walk, a slate cone roof. */
function cornerTower(kit, sub, sx, sz) {
  const {cx, cz, L, brick} = kit, R = CORNER.radius, tx = cx + sx * CORNER.at[0], tz = cz + sz * CORNER.at[1];
  const r = [tx - R - 2, tz - R - 2, tx + R + 2, tz + R + 2], walkY = L + WALL.height, top = L + CORNER.height, coneBase = top + 1;
  const ladder = [sx * (R - 1), 0], ladderFacing = sx > 0 ? 3 : 1; // on the side of the wall that faces away from the courtyard's middle
  const [hx, hz] = WALL.half;
  const walkCell = (wx, wz) => (Math.abs(wz) >= hz - WALL.thick + 1 && Math.abs(wz) < hz && Math.abs(wx) <= hx - 1) || (Math.abs(wx) >= hx - WALL.thick + 1 && Math.abs(wx) < hx && Math.abs(wz) <= hz - 1); // the two inner rows of the wall ring
  return {rect: r, draw: b => {
    eachCell(b, r, tx, tz, (x, z, dx, dz) => {
      const kind = cellKind(dx, dz, R, true);
      for (let k = 0; k < CORNER.cone; k++) {
        const c = coneCell(dx, dz, R + 1, k);
        if (c) b.set(x, coneBase + k, z, c === 1 ? stairId("slate_tile", Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 3 : 1) : (dz > 0 ? 0 : 2)) : B.slate_tile);
      }
      if (kind === 0) return;
      if (kind === 1) { for (let y = L; y <= top; y++) b.set(x, y, z, brick(x, y, z)); return; }
      b.fill(x, L + 1, z, x, top, z, 0);
      b.set(x, L, z, B.flagstone);
      const hole = dx === ladder[0] && dz === ladder[1];
      if (!hole) b.set(x, walkY, z, B.parquet_dark);
      else b.fill(x, L + 1, z, x, walkY, z, ladderId(ladderFacing));
    });
    // doorways from the wall walk: the ring cells in the two inner wall rows, at walking height
    eachCell(b, r, tx, tz, (x, z, dx, dz) => {
      if (cellKind(dx, dz, R, true) !== 1 || !walkCell(x - cx, z - cz)) return;
      b.fill(x, walkY + 1, z, x, walkY + 2, z, 0);
      b.set(x, walkY, z, B.polished);
    });
    // a door from the courtyard (diagonal: the wall corner is thick), slits, a flag
    b.mb("door_iron", tx - DOOR_OFFSET[0] * sx, L + 1, tz - DOOR_OFFSET[1] * sz, sz > 0 ? 0 : 2);
    for (const [ddx, ddz] of [[R, 0], [-R, 0], [0, R], [0, -R]]) for (const y of [L + 4, L + 14]) b.set(tx + ddx, y, tz + ddz, B.glass_red);
    b.fill(tx, coneBase + CORNER.cone, tz, tx, coneBase + CORNER.cone + 2, tz, B.fence);
    b.set(tx, coneBase + CORNER.cone + 3, tz, B.fluff_black); b.set(tx + sx, coneBase + CORNER.cone + 3, tz, B.fluff_black);
  }};
}

/** Command. The gatehouse in the south wall: a solid block with a passage, a raised portcullis, banners, battlements. */
function gatePart(kit, sub) {
  const {cx, cz, L, brick} = kit, hz = WALL.half[1], z0 = hz - 6, z1 = hz + 3, hx = 6, passH = 4, top = L + 13, r = sub(-hx - 1, z0 - 1, hx + 1, z1 + 2);
  return {rect: r, draw: b => {
    const w = writer(b, kit);
    eachCell(b, r, cx, cz, (x, z, dx, dz) => {
      if (Math.abs(dx) > hx || dz < z0 || dz > z1) return;
      for (let y = L; y <= top; y++) b.set(x, y, z, brick(x, y, z));
      const edge = Math.abs(dx) === hx || dz === z0 || dz === z1;
      if (edge && (dx + dz) % 2 === 0) b.set(x, top + 1, z, brick(x, top + 1, z));
    });
    w.box(-WALL.gate, L + 1, z0, WALL.gate, L + passH, z1, 0);
    w.box(-WALL.gate, L, z0, WALL.gate, L, z1, B.flagstone);
    w.mb("portcullis_wide", -WALL.gate, L + 1, z0 + 3, 0, {corner: true, open: 1}); // raised: the castle is open to whoever dares
    for (const [dx, colour] of [[-3, "red"], [3, "red"], [-5, "black"], [5, "black"]]) w.box(dx, L + 4, z1 + 1, dx, L + 10, z1 + 1, B[`fluff_${colour}`]);
  }};
}

/** Command. The great hall (the keep): walls, a checker floor and red carpet, pillars, long tables, a throne on a dais, red windows, banners, unlit chandeliers, a gabled slate roof, the stair down. */
function keepPart(kit, sub) {
  const {cx, cz, L, brick} = kit, hx = KEEP.x, [z0, z1] = KEEP.z, t = KEEP.thick, ceil = L + KEEP.ceiling, r = sub(-hx - 2, z0 - 2, hx + 2, z1 + 4);
  const inside = (dx, dz) => Math.abs(dx) <= hx - t && dz >= z0 + t && dz <= z1 - t;
  /** Command. One column of the gabled roof (ridge along z): a solid wedge on the ceiling, brick in the two gable ends, slate on the slope. */
  const roofCell = (b, x, z, dx, dz) => {
    const {rise, stair} = gableAt(Math.abs(dx), hx), top = ceil + 1 + rise, gableEnd = dz === z0 || dz === z1;
    if (gableEnd) for (let y = ceil + 1; y < top; y++) b.set(x, y, z, brick(x, y, z));
    else if (rise > 0) b.fill(x, ceil + 1, z, x, top - 1, z, B.stone);
    b.set(x, top, z, stair ? stairId("slate_tile", dx > 0 ? 3 : 1) : B.slate_tile);
  };
  return {rect: r, draw: b => {
    const w = writer(b, kit);
    eachCell(b, r, cx, cz, (x, z, dx, dz) => {
      if (Math.abs(dx) > hx || dz < z0 || dz > z1) return;
      roofCell(b, x, z, dx, dz);
      if (!inside(dx, dz)) {
        for (let y = L; y <= ceil; y++) b.set(x, y, z, brick(x, y, z));
        return;
      }
      b.fill(x, L + 1, z, x, ceil - 1, z, 0);
      const carpet = Math.abs(dx) <= 1, checker = (dx + dz) % 2 === 0;
      b.set(x, L, z, carpet ? B.fluff_red : checker ? B.marble_dark : B.flagstone);
      b.set(x, ceil, z, B.slate_tile);
    });
    const hall = {x0: -hx + t, x1: hx - t, z0: z0 + t, z1: z1 - t};
    // entrance: a castle door, two wide and three high, in the south wall (like the showpiece castle's)
    w.box(-1, L + 1, z1 - 1, 0, L + 3, z1, 0);
    w.mb("door_castle", -1, L + 1, z1, 2, {corner: true});
    // dais, throne, rose window, banners
    w.box(-5, L + 1, hall.z0, 5, L + 1, hall.z0 + 2, B.keep_tile);
    w.box(-5, L + 1, hall.z0 + 3, 5, L + 1, hall.z0 + 3, B.keep_tile_slab);
    w.set(0, L + 2, hall.z0 + 1, stairId("keep_tile", 0)); w.box(-1, L + 2, hall.z0, 1, L + 3, hall.z0, B.keep_trim); w.box(0, L + 4, hall.z0, 0, L + 5, hall.z0, B.keep_trim);
    for (const [dx, dy] of [[0, 8], [-1, 8], [1, 8], [0, 7], [0, 9], [-2, 8], [2, 8], [0, 6], [0, 10]]) w.set(dx, L + dy, z0, dx === 0 && dy === 8 ? B.glass_blue : B.glass_red);
    for (const dx of [-9, -6, 6, 9]) w.box(dx, L + 4, hall.z0, dx, L + 9, hall.z0, B[`fluff_${Math.abs(dx) > 7 ? "black" : "red"}`]);
    // pillars down both sides, long tables between them
    for (const sx of [-1, 1]) for (let dz = z0 + 6; dz <= z1 - 6; dz += 4) w.box(sx * 9, L + 1, dz, sx * 9, ceil - 1, dz, B.pillar);
    for (const sx of [-1, 1]) for (let dz = z0 + 7; dz <= z1 - 5; dz++) { w.set(sx * 5, L + 1, dz, B.polished_slab_top); w.set(sx * 7, L + 1, dz, B.polished_slab); }
    // red windows in the long walls and over the door, an unlit chandelier: a chain and an iron ring
    for (const dz of [-23, -18, -13, -8]) for (const sx of [-1, 1]) w.box(sx * (hx - 1), L + 4, dz, sx * hx, L + 8, dz + 1, B.glass_red);
    for (const dx of [-12, -6, 6, 12]) w.box(dx, L + 4, z1 - 1, dx, L + 8, z1, B.glass_red);
    for (const [dx, dz] of [[0, -19], [0, -12], [-12, -15], [12, -15]]) { w.box(dx, ceil - 3, dz, dx, ceil - 1, dz, B.chain); w.box(dx - 1, ceil - 4, dz, dx + 1, ceil - 4, dz, B.cage_bars); w.box(dx, ceil - 4, dz - 1, dx, ceil - 4, dz + 1, B.cage_bars); }
    // the stair down to the crypt, from the hall's north-west corner: its steps and the headroom over them (crypt.js numbers)
    for (let k = 0; k <= STAIR.steps; k++) {
      const z = STAIR.z0 + k, stepY = L - k, headTop = k <= 3 ? L : stepY + 3;
      for (let x = STAIR.x[0]; x <= STAIR.x[1]; x++) { w.box(x, stepY + 1, z, x, headTop, z, 0); w.set(x, stepY, z, stairId("deep_brick", 0)); }
    }
    // a few bones near the foot of the throne, and the Lord's guards
    for (const [dx, dz] of [[-4, hall.z0 + 5], [3, hall.z0 + 6]]) w.set(dx, L + 1, dz, B.dg_bones);
    for (const [kind, dx, dz] of [["vampire", -3, hall.z0 + 5], ["vampire", 3, hall.z0 + 5], ["vampire_thrall", -6, -12], ["vampire_thrall", 6, -12], ["vampire_thrall", 0, -8]]) w.spawn(kind, dx, L + 1, dz);
  }};
}

/** Command. The courtyard: paving, the path from the gate to the hall door, a dry fountain, a graveyard of headstones, bones, webs on the walls. */
function courtyardPart(kit, sub) {
  const {cx, cz, L, seed} = kit, [hx, hz] = WALL.half, ix = hx - WALL.thick, iz = hz - WALL.thick, r = sub(-ix, -iz, ix, iz), fountain = [0, 12];
  const inKeep = (dx, dz) => Math.abs(dx) <= KEEP.x + 1 && dz <= KEEP.z[1] + 1;
  return {rect: r, draw: b => {
    const w = writer(b, kit);
    eachCell(b, r, cx, cz, (x, z, dx, dz) => {
      if (inKeep(dx, dz)) return;
      const f = hashUnit(seed, x, z, SALT.top), pathCell = Math.abs(dx) <= 1;
      b.set(x, L, z, pathCell ? B.flagstone : f < 0.12 ? B.rubble_brick : f < 0.22 ? B.mossstone : B.pavers);
      const d = Math.hypot(dx - fountain[0], dz - fountain[1]);
      if (d <= 4.4 && d > 3.4) b.fill(x, L, z, x, L + 1, z, B.stone_brick);
      else if (d <= 3.4) { b.set(x, L, z, B.stone_brick); if (d < 1) b.fill(x, L + 1, z, x, L + 3, z, B.pillar); }
    });
    // graveyard: east side, rows of headstones on mounds of dirt
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const gx = 12 + i * 4, gz = 3 + j * 5;
      if (Math.abs(gx - fountain[0]) < 6 && Math.abs(gz - fountain[1]) < 6) continue;
      w.box(gx, L, gz + 1, gx, L, gz + 3, B.dirt);
      w.box(gx, L + 1, gz, gx, L + 2, gz, B.pillar); w.set(gx, L + 3, gz, B.stone_brick_slab);
      if (hashUnit(seed, gx, gz, SALT.cloth) < 0.4) w.set(gx + 1, L + 1, gz, B.dg_bones);
    }
    // bones and webs along the inner wall
    for (const [dx, dz] of [[-28, 20], [-26, 4], [27, -2], [-29, -8], [28, 22]]) w.set(dx, L + 1, dz, B.dg_bones);
  }};
}

/** Command. The bell tower in the courtyard: tall and round, a door, a ladder through four floors, a study, a bedroom, a belfry with open arches and a slate cone. */
function bellTower(kit, sub) {
  const {cx, cz, L, brick} = kit, R = TOWER.radius, tx = cx + TOWER.at[0], tz = cz + TOWER.at[1], r = [tx - R - 2, tz - R - 2, tx + R + 2, tz + R + 2];
  const top = L + TOWER.height, coneBase = top + 1, ladder = [R - 1, 0], floors = Array.from({length: TOWER.floors}, (_, k) => L + TOWER.floor * (k + 1));
  return {rect: r, draw: b => {
    eachCell(b, r, tx, tz, (x, z, dx, dz) => {
      const kind = cellKind(dx, dz, R, true);
      for (let k = 0; k < CORNER.cone; k++) {
        const c = coneCell(dx, dz, R + 1, k);
        if (c) b.set(x, coneBase + k, z, c === 1 ? stairId("slate_tile", Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 3 : 1) : (dz > 0 ? 0 : 2)) : B.slate_tile);
      }
      if (kind === 0) return;
      if (kind === 1) { for (let y = L; y <= top; y++) b.set(x, y, z, brick(x, y, z)); return; }
      b.fill(x, L + 1, z, x, top, z, 0);
      b.set(x, L, z, B.flagstone);
      const hole = dx === ladder[0] && dz === ladder[1];
      for (const y of floors) if (!hole) b.set(x, y, z, B.parquet_dark);
      if (hole) b.fill(x, L + 1, z, x, floors[floors.length - 1], z, ladderId(3));
    });
    const at = (dx, y, dz) => [tx + dx, y, tz + dz];
    b.mb("door_iron", tx + R, L + 1, tz, 1);
    for (const y of [L + 4, L + 12, L + 20]) for (const [dx, dz] of [[-R, 0], [0, R], [0, -R]]) b.set(...at(dx, y, dz), B.glass_red);
    for (const [dx, dz] of [[R, 0], [-R, 0], [0, R], [0, -R]]) b.fill(tx + dx, floors[2] + 3, tz + dz, tx + dx, floors[2] + 5, tz + dz, 0); // the belfry's open arches
    b.set(...at(0, floors[2] + 6, 0), B.parquet_dark); b.fill(tx, floors[2] + 5, tz, tx, floors[2] + 4, tz, B.chain); b.set(...at(0, floors[2] + 3, 0), B.iron_plate); // the bell: a beam, a chain and an iron plate
    for (let k = 0; k < 3; k++) b.set(...at(-3, L + 1, -2 + k), B.tome_shelf); // the study's shelves
    b.set(...at(-3, L + 1, 2), B.crate);
    b.set(...at(-2, floors[0] + 1, 2), B.cot); b.set(...at(-3, floors[0] + 1, -1), B.tome_shelf);
    b.fill(tx, coneBase + CORNER.cone, tz, tx, coneBase + CORNER.cone + 2, tz, B.fence);
    b.set(tx, coneBase + CORNER.cone + 3, tz, B.fluff_red);
    spawnIn(b, "vampire", tx - 2 + 0.5, L + 1, tz + 1 + 0.5);
    for (const [dx, dz] of [[-2, 0], [2, 1], [0, -2]]) spawnIn(b, "gloombat", tx + dx + 0.5, floors[2] + 3, tz + dz + 0.5);
  }};
}

/**
 * Command. The crypt under the great hall: a brick shell cut into the crag, a nave of coffins in niches along its south wall with pillars and a carpet,
 * a west ossuary (bars, bones, a chest) and the Lord's vault in the east (a sarcophagus, the hoard, the Lord), joined to the nave by an arch and an iron door.
 * The hall's stair (keepPart, drawn after this part) cuts down into the shell and lands at the nave's north-west corner.
 */
function cryptPart(kit, sub) {
  const {cx, cz, L} = kit, F = L - CRYPT.depth, top = F + CRYPT.height, [n0, n1] = CRYPT.nave, [w0, w1] = CRYPT.wing, r = sub(-18, w0 - 3, 18, n1 + 3);
  return {rect: r, draw: b => {
    const w = writer(b, kit);
    w.box(-16, F, w0 - 1, 16, top + 1, n1 + 1, B.deep_brick); // the shell: every wall, the floor and the ceiling are brick
    w.box(-15, F + 1, n0, 15, top, n1, 0); // the nave
    w.box(2, F + 1, w0, 14, top, w1, 0); // the vault
    w.box(-11, F + 1, w0, -3, top, w1, 0); // the ossuary
    for (const dx of [-8, 8]) w.box(dx - 1, F + 1, w1 + 1, dx + 1, F + 3, w1 + 1, 0); // arches through the wall between nave and wings (the east one gets a door)
    w.box(-15, F, n0, 15, F, n1, B.basalt_brick);
    for (let x = -15; x <= 15; x++) for (let z = n0; z <= n1; z++) if ((x + z) % 2 === 0) w.set(x, F, z, B.marble_dark);
    w.box(-15, F, -11, 15, F, -11, B.fluff_black); // a carpet down the nave
    w.box(-11, F, w0, 14, F, w1, B.basalt_brick);
    // the stair's own landing: the stair block over a solid step, bricked below (keepPart wrote the steps)
    for (const dx of [-12, -8, -4, 0, 4, 8, 12]) { w.box(dx - 1, F + 1, n1 + 1, dx + 1, F + 3, n1 + 1, 0); w.set(dx, F + 1, n1, B.coffin); }
    for (const dx of [-10, -5, 5, 10]) w.box(dx, F + 1, -11, dx, top, -11, B.pillar);
    for (const dx of [-14, 14]) { w.set(dx, top, n0, B.web); w.set(dx, top, n1, B.web); }
    for (const [dx, dz] of [[-6, -9], [6, -13], [-2, -13], [3, -9], [13, -8]]) w.set(dx, F + 1, dz, B.dg_bones);
    // the ossuary: bars in two rows with gaps, bone pillars, a chest in the far cell
    for (let x = -11; x <= -3; x++) if (x !== -8 && x !== -6) w.box(x, F + 1, w1 - 2, x, F + 3, w1 - 2, B.cage_bars);
    for (const dx of [-11, -3]) w.box(dx, F + 1, w0, dx, top, w0, B.bone_block);
    w.set(-5, F + 1, w0, B.dg_chest_gilded); w.set(-9, F + 1, w0, B.coffin); w.set(-4, F + 1, w1 - 1, B.dg_bones); w.set(-10, F + 1, w1 - 1, B.cot);
    // the vault: the door, the sarcophagus, the hoard, gold in piles
    w.mb("door_iron", 8, F + 1, n0 - 1, 0);
    for (const dx of [7, 9]) w.box(dx, F + 1, n0 - 1, dx, F + 3, n0 - 1, B.deep_brick); // the arch is as wide as the door: the Lord stays in until a visitor opens it
    w.set(8, F + 3, n0 - 1, B.deep_brick);
    w.box(7, F + 1, w0 + 2, 9, F + 1, w0 + 3, B.keep_tile); w.set(8, F + 2, w0 + 2, B.coffin); w.set(8, F + 2, w0 + 3, B.coffin);
    for (const [dx, id] of [[3, B.dg_chest_relic], [5, B.vault_chest], [11, B.vault_chest], [13, B.dg_chest_relic]]) w.set(dx, F + 1, w0, id);
    for (const [dx, dz, h] of [[13, w0 + 2, 2], [3, w0 + 2, 1], [13, w0 + 4, 1], [3, w0 + 5, 2], [12, w1, 1]]) w.box(dx, F + 1, dz, dx, F + h, dz, B.keep_trim);
    for (const [dx, dz] of [[2, w0], [14, w0]]) w.box(dx, F + 1, dz, dx, top, dz, B.pillar);
    // creatures: the Lord in his vault, vampires at their coffins, thralls in the cells, bats under the roof
    w.spawn("vampire_lord", 8, F + 1, w0 + 5);
    for (const dx of [-8, 0, 8]) w.spawn("vampire", dx, F + 1, n1 - 2);
    for (const dx of [-9, -5]) w.spawn("vampire_thrall", dx, F + 1, w1 - 3);
    for (const dx of [-4, 4]) w.spawn("gloombat", dx, top - 1, -11);
  }};
}

/** Command. The road from the gate south over the crag: pavers following the ground, steps where the ground rises. */
function roadPart(kit, sub) {
  const {cx, cz, seed} = kit, hz = WALL.half[1], r = sub(-3, hz + 4, 3, 176);
  return {rect: r, draw: b => eachCell(b, r, cx, cz, (x, z, dx, dz) => {
    if (!onRoad(dx, dz)) return;
    const g = b.groundAt(x, z), y = g;
    if (y < SEA) return; // the road does not go under water
    const f = hashUnit(seed, x, z, SALT.top);
    b.set(x, y, z, f < 0.15 ? B.rubble_brick : f < 0.3 ? B.mossstone : B.pavers);
  })};
}

/** Blocks of a pike chunk (a pike part covers this many blocks square; the coherence checker judges overlaps by part rectangles, so small parts overlap less). */
const PIKE_CHUNK = 24;
/** Width of a column: a pike's sideways pieces (arms, bones) are written only inside its own column, so a pike on a column's edge has none on that side. */
const COLUMN = 16;

/** Pure function. Whether a coordinate is on the edge cell of a 16 wide column. @example onColumnEdge(32) // true @example onColumnEdge(37) // false */
const onColumnEdge = c => (c & (COLUMN - 1)) === 0 || (c & (COLUMN - 1)) === COLUMN - 1;

/**
 * Query. The pikes: a pole of fence, a ragged figure (cloth body, spread arms) or a bare skull on top, a banner on some. Each stands on the ground the crag made, dry
 * land only, and never in a solid block (a pike that would stand in a wall of a natural structure is left out). One part per chunk, so the part rectangles are small.
 * (The plan does not look for natural structures: that planned every natural kind over the whole 350 block square in every worker, 6 s and 40 MB each.)
 */
function pikeParts(kit) {
  const {cx, cz, seed} = kit, CLOTH = ["fluff_gray", "fluff_black", "fluff_white", "fluff_gray", "fluff_red"], chunks = new Map();
  for (const p of pikeSpots(seed)) {
    const key = `${Math.floor((cx + p.dx) / PIKE_CHUNK)},${Math.floor((cz + p.dz) / PIKE_CHUNK)}`;
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push(p);
  }
  const parts = [];
  for (const [key, spots] of chunks) {
    const [ix, iz] = key.split(",").map(Number), rect = [ix * PIKE_CHUNK, iz * PIKE_CHUNK, ix * PIKE_CHUNK + PIKE_CHUNK - 1, iz * PIKE_CHUNK + PIKE_CHUNK - 1];
    parts.push({rect, draw: b => {
      for (const p of spots) {
        const x = cx + p.dx, z = cz + p.dz;
        if (!b.inside(x, z)) continue;
        const g = b.groundAt(x, z);
        if (g < SEA) continue; // under water
        if (![g + 1, g + POLE + 2].every(y => !blocks[b.get(x, y, z)]?.solid)) continue; // something stands there already
        const cloth = B[CLOTH[hash3(seed, x, z, SALT.cloth) % CLOTH.length]], y0 = g + 1, head = y0 + POLE + 3;
        const [ax, az] = p.turn ? [1, 0] : [0, 1], arms = !onColumnEdge(p.turn ? x : z);
        if (p.kind === "figure") {
          b.fill(x, y0, z, x, y0 + POLE - 1, z, B.fence);
          b.fill(x, y0 + POLE, z, x, y0 + POLE + 1, z, cloth);
          if (arms) { b.set(x + ax, y0 + POLE + 1, z + az, cloth); b.set(x - ax, y0 + POLE + 1, z - az, cloth); }
          b.set(x, head - 1, z, B.bone_block);
          b.set(x, head, z, B.fence);
        } else if (p.kind === "skull") {
          b.fill(x, y0, z, x, y0 + POLE + 1, z, B.fence);
          b.set(x, y0 + POLE + 2, z, B.bone_block);
          b.set(x, y0 + POLE + 3, z, B.fence);
        } else {
          b.fill(x, y0, z, x, y0 + POLE + 3, z, B.fence);
          if (arms) b.fill(x + ax, y0 + POLE + 1, z + az, x + ax, y0 + POLE + 2, z + az, B.fluff_black);
        }
        if (hash3(seed, x, z, SALT.cloth + 1) % 3 === 0 && !onColumnEdge(x) && !onColumnEdge(z)) b.set(x + 1, b.groundAt(x + 1, z + 1) + 1, z + 1, B.dg_bones); // bones at the foot, on their own ground
      }
    }});
  }
  return parts;
}
