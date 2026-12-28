// The big structures of the tall world, checked without a browser (seed "penguin"): Undermere at full scale and the test facility's Old Annex.
// - placement: the nearest city to the origin, its box inside its grid cell, the gatehouse on dry land; the annex's deep rows for a demo request
// - reachability: walking (feet and head in air, solid under, one block up at most, three down at most) from the gatehouse to the balcony, from
//   the rim under the balcony to the Moot Hall, the Heart's stair, every well, every hall's door and every story place of Undermere 2 (Harbor,
//   memorial, Fen, Lamp Court, Pell's tower); up Pell's tower to the Skyglass; the balcony is NOT walkable to the rim (the rock fall bars it:
//   the winch is the way); the Old Annex's chambers have floors and air, its Deep Lift room leads into chamber 10, and its Places row arrives on a floor
// - no floating blocks: every block of the city's own palette is joined to the rock through other blocks
// - no liquid in the city over the lake's surface, under the cavern roof (but the Fen plots' channels and ponds); no cave water against the roof, the shell closes it
// - generation cost per deep slab inside the city against one outside
// Run: node tests/vast.mjs     (exit code 1 on a failure)
import {LiteWorld} from "./lite_world.mjs";
import {blocks, ID} from "../src/game/blocks.js";
import {CS} from "../src/game/constants.js";
import {d8} from "../src/game/vast/kit.js";
import {FLOOR, CELL, CAVERN, FOUNDATION, HEART_DOWN, pointAt} from "../src/game/vast/undermere/plan.js";
import {towerRows} from "../src/game/vast/undermere/tower.js";
import {layoutFor, wallAt, roofAt} from "../src/game/vast/undermere/draw.js";
import {PLACES} from "../src/game/vast/undermere/places.js";
import {rotateOffset} from "../src/game/structures/kit.js";
import {TIER_Y, DEEP_TIER} from "../src/game/testlab/constants.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {PLACES as ANNEX_PLACES, annexSpot} from "../src/game/vast/annex/places.js";

const SEED = "penguin";
/** The city must be this near the origin in the sample world (blocks): the demos and Places go there. */
const NEAR_ORIGIN = 3000;
/** Walking: the most a step may climb and drop (blocks). */
const STEP_UP = 1, STEP_DOWN = 3;
let failures = 0;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failures++; };

const world = new LiteWorld(SEED);
const site = world.terrain.vast.nearest("undermere", 0, 0);
check(!!site && Math.hypot(site.x, site.z) < NEAR_ORIGIN, `Undermere near the origin: ${site && `${site.x}, ${site.z}`}`);
const ix = Math.floor(site.x / CELL), iz = Math.floor(site.z / CELL);
check(site.box[0] >= ix * CELL && site.box[2] < (ix + 1) * CELL && site.box[1] >= iz * CELL && site.box[3] < (iz + 1) * CELL, "the city's box lies inside its grid cell");
check(site.dry, `the gatehouse stands on dry land (ground y ${site.surface})`);

const solid = id => id > 0 && blocks[id].solid && !blocks[id].liquid;
const open = id => id === 0 || (id > 0 && !blocks[id].solid && !blocks[id].liquid);
const walkable = (wd, x, y, z) => open(wd.getBlock(x, y, z)) && open(wd.getBlock(x, y + 1, z)) && solid(wd.getBlock(x, y - 1, z));
/**
 * Query. Breadth-first walk from a feet cell over walkable cells inside a box; returns the set of reached "x,y,z" keys.
 * @param {number[]} start - feet cell @param {number[]} box - [x0, y0, z0, x1, y1, z1] @param {object} [wd] - the world to walk in
 */
function walk(start, box, wd = world) {
  const seen = new Set(), queue = [start], key = (x, y, z) => `${x},${y},${z}`;
  seen.add(key(...start));
  while (queue.length) {
    const [x, y, z] = queue.pop();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < box[0] || nx > box[3] || nz < box[2] || nz > box[5]) continue;
      for (let dy = STEP_UP; dy >= -STEP_DOWN; dy--) {
        const ny = y + dy;
        if (ny < box[1] || ny > box[4] || !walkable(wd, nx, ny, nz)) continue;
        if (dy > 0 && !open(wd.getBlock(x, y + 2, z))) continue; // room for the head on the way up
        const k = key(nx, ny, nz);
        if (!seen.has(k)) { seen.add(k); queue.push([nx, ny, nz]); }
        break;
      }
    }
  }
  return seen;
}
/** Query. The feet cell of a Places row (rounded down). */
const spotOf = id => { const s = PLACES.find(p => p.id === id).locate(world.terrain, {x: 0, z: 0}); return [Math.floor(s.x), Math.floor(s.y), Math.floor(s.z)]; };
/** Query. Whether a reached set holds a feet cell within `r` blocks (horizontally, same y within 2) of a point. */
const reaches = (seen, [x, y, z], r = 2) => { for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) for (let dy = -2; dy <= 2; dy++) if (seen.has(`${x + dx},${y + dy},${z + dz}`)) return true; return false; };

let t0 = performance.now();
// the long stair: from the gatehouse floor down to the balcony
const L = layoutFor(site), bal = L.balcony, gate = spotOf("ages:undermere"), balcony = spotOf("undermere:balcony");
const stairBox = [Math.min(gate[0], balcony[0]) - 12, bal.y - 2, Math.min(gate[2], balcony[2]) - 12, Math.max(gate[0], balcony[0]) + 12, site.surface + 4, Math.max(gate[2], balcony[2]) + 12];
const fromGate = walk(gate, stairBox);
check(reaches(fromGate, balcony), `the long stair leads from the gatehouse (${gate}) down to the balcony (${balcony})`);
console.log(`     stair walk: ${fromGate.size} cells, ${((performance.now() - t0) / 1000).toFixed(1)} s`);

// the city: from the rim under the balcony to every goal, and never up to the balcony
t0 = performance.now();
const r = CAVERN + CS, cityBox = [site.x - r, FLOOR - 12, site.z - r, site.x + r, FLOOR + 60, site.z + r];
const rim = spotOf("undermere:rim"), fromRim = walk(rim, cityBox);
console.log(`     city walk: ${fromRim.size} cells, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
check(reaches(fromRim, spotOf("undermere:spindle")), "the Moot Hall round the Spindle is walkable from the rim (avenues, quay, causeway)");
for (const [id, what] of [["undermere:heart", "the stair to the Heart"], ["undermere:stacks", "the Stacks' porch"], ["undermere:harbor", "the Harbor's pier"], ["undermere:fallen", "the memorial of the Fall"],
  ["undermere:fen", "the Fen Terraces"], ["undermere:court", "the Lamp Court's door"], ["undermere:tower", "the foot of Pell's tower"]]) check(reaches(fromRim, spotOf(id)), `${what} is walkable from the rim`);
const foot = spotOf("undermere:tower"), sky = spotOf("undermere:skyglass"), T = L.tower, {floor: skyFloor} = towerRows(site, T);
const fromFoot = walk(foot, [T.x - 12, T.L - 2, T.z - 12, T.x + 12, skyFloor + 3, T.z + 12]);
check(reaches(fromFoot, sky), `Pell's tower climbs from its foot to the Skyglass (${skyFloor - T.L} blocks)`);
for (const w of L.wells) check(reaches(fromRim, [w.x + 1, w.L + 1, w.z + 1], 1), `the well of district ${w.sector} is walkable from the rim`);
for (const h of L.halls) { const [dx, dz] = rotateOffset(0, -3, h.rot); check(reaches(fromRim, [h.x + dx, h.L + 1, h.z + dz], 3), `the door of the ${h.type} hall is walkable from the rim`); }
check(!reaches(fromRim, balcony, 1), "the balcony is barred from the rim on foot (the winch is the way)");

// no floating blocks of the city's own palette, and no liquid over the lake
t0 = performance.now();
const OWN = new Set(["deep_brick", "polished", "slate_tile", "slate_tile_slab", "pillar", "wall_deep_brick", "oak_log", "oak_planks", "chain", "brass_plate", "glass", "iron_plate",
  "bookshelf", "tome_shelf", "crate", "cot", "lantern", "window_lit", "moonlamp", "journal_stand", "fence", "barrel", "fluff_white", "forge", "magmarock", "rope", "rubble",
  "chalk", "cobble", "pebbles", "cage_bars", "hay_bale_x", "dry_brush", "mud", "iron_grating", "brass_pipe", "oak_planks_slab", "coat_rack", "candle_holder", "toy_bear",
  ...["white", "gray", "black", "red", "orange", "yellow", "green", "teal", "blue", "purple"].map(c => `plaster_${c}`)]
  .map(k => ID[k]).concat(blocks.filter(b => /^(um_|link_book_|track_|ladder_|table_|chair_|desk_|counter_|carpet_)/.test(b.key)).map(b => b.id)));
const gx0 = site.x - r, gz0 = site.z - r, gy0 = FLOOR - HEART_DOWN - FOUNDATION - 2, gy1 = FLOOR + 140, NX = 2 * r + 1, NY = gy1 - gy0 + 1, NZ = 2 * r + 1;
const ids = new Uint16Array(NX * NY * NZ), at = (x, y, z) => ((y - gy0) * NZ + (z - gz0)) * NX + (x - gx0);
for (let y = gy0; y <= gy1; y++) for (let z = gz0; z < gz0 + NZ; z++) for (let x = gx0; x < gx0 + NX; x++) ids[at(x, y, z)] = world.getBlock(x, y, z);
const joined = new Uint8Array(ids.length), stack = [];
const isMass = i => ids[i] !== 0 && !blocks[ids[i]].liquid;
for (let z = gz0; z < gz0 + NZ; z++) for (let x = gx0; x < gx0 + NX; x++) for (const y of [gy0, gy1]) { const i = at(x, y, z); if (isMass(i)) { joined[i] = 1; stack.push(i); } }
for (let y = gy0; y <= gy1; y++) for (let k = 0; k < NX; k++) for (const [x, z] of [[gx0 + k, gz0], [gx0 + k, gz0 + NZ - 1], [gx0, gz0 + k], [gx0 + NX - 1, gz0 + k]]) { const i = at(x, y, z); if (isMass(i) && !joined[i]) { joined[i] = 1; stack.push(i); } }
const strideY = NX * NZ;
while (stack.length) {
  const i = stack.pop(), x = i % NX, z = Math.floor(i / NX) % NZ, y = Math.floor(i / strideY);
  for (const [ok, j] of [[x > 0, i - 1], [x < NX - 1, i + 1], [z > 0, i - NX], [z < NZ - 1, i + NX], [y > 0, i - strideY], [y < NY - 1, i + strideY]]) if (ok && !joined[j] && isMass(j)) { joined[j] = 1; stack.push(j); }
}
const floating = [], plots = L.houses.filter(h => h.plot), inPlot = (x, z) => plots.some(h => x >= h.rect[0] && x <= h.rect[2] && z >= h.rect[1] && z <= h.rect[3]);
let liquids = 0;
for (let i = 0; i < ids.length; i++) {
  const y = Math.floor(i / strideY) + gy0, x = i % NX + gx0, z = Math.floor(i / NX) % NZ + gz0;
  if (OWN.has(ids[i]) && !joined[i] && d8(x - site.x, z - site.z) <= wallAt(site, x, z) && y <= roofAt(site, x, z)) floating.push(i); // inside the cavern: chalk, mud or glass of a cave of the deep layers outside it is nature, not the city
  if (y >= FLOOR && ids[i] && blocks[ids[i]].liquid) { if (d8(x - site.x, z - site.z) < wallAt(site, x, z) - 1 && y <= roofAt(site, x, z) && !inPlot(x, z)) liquids++; } // under the roof only: the caves of the deep layers over the city may hold water
}
const show = i => { const x = i % NX + gx0, z = Math.floor(i / NX) % NZ + gz0, y = Math.floor(i / strideY) + gy0; return `${blocks[ids[i]].key}@${x},${y},${z}`; };
check(floating.length === 0, `no floating blocks of the city (${floating.length}${floating.length ? ": " + floating.slice(0, 6).map(show).join(" ") : ""})`);
check(liquids === 0, `no liquid in the city over the lake's surface (${liquids})`);
console.log(`     connectivity: ${(ids.length / 1e6).toFixed(1)} M cells, ${((performance.now() - t0) / 1000).toFixed(1)} s`);

// generation cost: deep slabs in the city against slabs elsewhere at the same depth
const time = (cx, cz, y0) => { const a = performance.now(); world.terrain.generateDeep(cx, cz, y0, y0 + 64); return performance.now() - a; };
let inCity = 0, outside = 0, n = 0;
for (let k = 0; k < 24; k++) {
  const [x, z] = pointAt(site.x, site.z, k * 0.26, 20 + k * 7);
  inCity += time(Math.floor(x / CS), Math.floor(z / CS), -448 + 64 * (k % 3));
  outside += time(Math.floor(x / CS) + 900, Math.floor(z / CS), -448 + 64 * (k % 3));
  n++;
}
console.log(`     cost per deep slab: ${(inCity / n).toFixed(2)} ms in the city, ${(outside / n).toFixed(2)} ms elsewhere (${n} each)`);

// the Old Annex of the test facility demo (a structure request, drawn in the deep slabs)
const LAB = {kind: "testlab", x: 300, z: 200}, labWorld = new LiteWorld(SEED, [LAB]);
const lab = forcedPlan(labWorld.terrain, LAB).lab;
for (const ch of lab.chambers.filter(c => c.tier >= DEEP_TIER)) {
  const [x, y, z] = ch.start.map(Math.floor);
  check(open(labWorld.getBlock(x, y, z)) && open(labWorld.getBlock(x, y + 1, z)) && solid(labWorld.getBlock(x, y - 1, z)), `Old Annex chamber ${ch.n}: its start cell has air and a floor (${x}, ${y}, ${z})`);
}
const deep = lab.lifts.find(l => l.name === "deep");
let shaftOpen = true;
for (let y = deep.yBotFloor; y < deep.yTopFloor; y++) if (!open(labWorld.getBlock(deep.x, y, deep.z))) { shaftOpen = false; console.log("     shaft blocked at", y, blocks[labWorld.getBlock(deep.x, y, deep.z)].key); break; }
check(shaftOpen, `the Deep Lift's shaft is open from tier ${DEEP_TIER + 1} (y ${TIER_Y[DEEP_TIER]}) up to tier 3 (y ${TIER_Y[2]})`);
const end = lab.end;
check(labWorld.getBlock(...end.chest) === ID.vault_chest, "the end room's vault chest stands on the last tier");
// the Deep Lift room: its standing spot (the demo's start) reaches chamber 10's start on foot
const room = lab.rooms.find(q => q.kind === "lift" && q.tier === DEEP_TIER), spot = annexSpot(lab), feet = [spot.x, spot.y, spot.z].map(Math.floor);
const labWalk = walk(feet, [room.x0 - 20, room.y0 - 2, room.z0, room.x1, room.y1, room.z1], labWorld);
const ten = lab.chambers.find(c => c.n === 10);
check(reaches(labWalk, ten.start.map(Math.floor), 1), `the Deep Lift room (${feet}) leads on foot into chamber 10 (${ten.start.map(Math.floor)})`);
// the Places row: the nearest natural facility's Deep Lift room has a floor and air
const natural = ANNEX_PLACES[0].locate(world.terrain, {x: 0, z: 0}), nf = [natural.x, natural.y, natural.z].map(Math.floor);
check(open(world.getBlock(...nf)) && open(world.getBlock(nf[0], nf[1] + 1, nf[2])) && solid(world.getBlock(nf[0], nf[1] - 1, nf[2])), `Places "the Old Annex" arrives on a floor with room to stand (${nf})`);

console.log(failures ? `${failures} checks failed` : "vast: all checks passed");
process.exit(failures ? 1 : 0);
