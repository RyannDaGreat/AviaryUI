// Checks of Downhold, the silo city (src/game/vast/silo/), without a browser:
//  - the pure helpers (shaft rings, stair steps, floors, the hatch tube, sign text, notes);
//  - a site near the origin of seed "penguin", its box inside its cell, dry land over the shaft, the foundation over the Underworld;
//  - in the generated world (surface columns and deep slabs, read into one box): no liquid inside the shaft, no floating block (every block
//    of the shaft reaches the wall or the foundation through blocks), a walk (feet and head free, floor under, steps of one row) from the
//    hatch apron through the house, the tube and the stair to every floor down to the Root, floor signs at every landing;
//  - every resident stands on a floor with room to stand, every band has people, the plans are the same when painted twice;
//  - the same column in any slab bounds; generation time per surface column and deep slab inside the shaft against outside it.
// Run: node tests/vast_silo.mjs     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {blocks, ID} from "../src/game/blocks.js";
import {CS, DEEP_SLAB, SEA} from "../src/game/constants.js";
import {multiblockInfo} from "../src/game/multiblock/define.js";
import {d8} from "../src/game/vast/kit.js";
import {zoneOf, stepOf, treadRow, stairRail, floorAt, floorTop, stairPoint, turn, turnFacing, onLanding,
  PITCH, FLOORS, HALF, SIDE, OUTER_R, CAP_ROWS, FOUNDATION, Z_VOID, Z_STAIR, Z_RAIL, Z_STREET, Z_BAND, Z_BRIDGE, Z_FACE, Z_WALL, Z_OUT} from "../src/game/vast/silo/shape.js";
import {SILO, tubeIndex, tubeBlock, hatchOf} from "../src/game/vast/silo/kind.js";
import {bandOf, groupStart, groupPlan, BANDS, AX0} from "../src/game/vast/silo/plan.js";
import {residentsOf, nameOf, nearestHome, bandsStaffed, NOTES} from "../src/game/vast/silo/people.js";
import {signLines, noteText, floorOfY} from "../src/game/vast/silo/runtime.js";
import {PLACES} from "../src/game/vast/silo/places.js";

const SEED = "penguin";
/** A site must exist within this distance of the origin (blocks). */
const NEAR_ORIGIN = 4000;
/** The Underworld's roof (deep/layers.js) with its 14-block wobble: the foundation must stay over it. */
const UNDERWORLD_ROOF = -864 + 14;
/** Generation time that fails the check (ms per deep slab beyond the same slab outside the shaft, with every floor plan already painted). */
const EXTRA_MS_FAIL = 6;

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- pure helpers (the doctests) ---------- */
check("zoneOf", eq([[0, 0], [5, 0], [9, 0], [0, 9], [0, 10], [12, 0], [20, 3], [27, 0], [29, 0], [25, 25]].map(([x, z]) => zoneOf(x, z)), [Z_VOID, Z_STAIR, Z_BRIDGE, Z_VOID, Z_RAIL, Z_STREET, Z_BAND, Z_FACE, Z_WALL, Z_OUT]));
check("stepOf / treadRow", eq([stepOf(5, 0), stepOf(0, 5), stepOf(-5, 0), stepOf(5, -1)], [0, 1, 2, 4]) && eq([0, 1, 4].map(treadRow), [0, 4, 1]));
check("stairRail / onLanding", stairRail(4, 0) && !stairRail(6, 0) && !stairRail(7, 0) && stairRail(0, 7) && onLanding(9, 1) && !onLanding(-9, 0));
check("floorAt / floorTop", eq(floorAt(30, 30), [0, 0]) && eq(floorAt(30, 34), [0, 4]) && eq(floorAt(30, 29), [1, 4]) && eq(floorAt(30, 35), [-1, 0]) && floorTop(30, 2) === 20);
check("stairPoint", stairPoint(30, 0, 0, 1).y === 31 && stairPoint(30, 0, 2 * Math.PI, 1).y === 26 && Math.round(stairPoint(30, 0, Math.PI / 2, 1).dz) === 6);
check("turn / turnFacing", eq(turn(0, 20, 3), [20, 3]) && eq(turn(1, 20, 3), [-3, 20]) && eq(turn(2, 20, 3), [-20, -3]) && turnFacing(1, 1) === 2 && turnFacing(3, 2) === 1);
check("tubeIndex / tubeBlock", tubeIndex(0, -2) === 0 && tubeIndex(-1, -2) === 15 && tubeIndex(0, 0) === -1
  && tubeBlock(0, 0, 40, 30, 50, {concrete: 1}) === 1 && tubeBlock(1, -2, 31, 30, 50, {iron_grating: 2}) === 2 && tubeBlock(1, -2, 32, 30, 50, {}) === 0 && tubeBlock(0, -3, 31, 30, 50, {}) === 0);
check("bands", bandOf(0).id === "hatch" && bandOf(139).id === "root" && groupStart(129) === 128 && groupStart(139) === 136 && bandsStaffed() && nearestHome(30) === 21);
check("signLines / nameOf / floorOfY", eq(signLines(57), ["FLOOR 57", "MIDROW", "HOMES", ""]) && nameOf(0) === "Ama Ashdown" && floorOfY({t0: 30}, 26.5) === 1);
check("sign lines fit the sign font (12 characters a line)", BANDS.every(b => b.sign.every(l => l.length <= 12)));

/* ---------- the site ---------- */
const gen = createTerrain(SEED);
const site = gen.vast.nearest("silo", 0, 0);
check("a site near the origin", !!site && Math.hypot(site.x, site.z) < NEAR_ORIGIN, site ? `at ${site.x}, ${site.z} (${Math.hypot(site.x, site.z).toFixed(0)} blocks), floor 0 at y ${site.t0}, box ${site.box}` : "");
if (!site) process.exit(1);
const ix = Math.floor(site.x / SILO.cell), iz = Math.floor(site.z / SILO.cell), [bx0, bz0, bx1, bz1, yLo, yHi] = site.box;
check("box inside its cell", bx0 >= ix * SILO.cell && bx1 < (ix + 1) * SILO.cell && bz0 >= iz * SILO.cell && bz1 < (iz + 1) * SILO.cell);
const hatch = hatchOf(site), hp = gen.profile(hatch.apron[0], hatch.apron[2]);
check("the hatch on dry land", hp.h >= SEA && !(hp.canF > 0) && !hp.lm && site.yHouse >= site.t0 + PITCH + CAP_ROWS, `house floor at y ${site.yHouse}`);
check("the foundation over the Underworld", yLo > UNDERWORLD_ROOF, `foundation at y ${yLo}`);

/* ---------- the generated world in one box ---------- */
const W = bx1 - bx0 + 1, D = bz1 - bz0 + 1, H = yHi - yLo + 1, cells = new Uint16Array(W * D * H);
const at = (x, y, z) => ((y - yLo) * D + (z - bz0)) * W + (x - bx0);
const inBox = (x, y, z) => x >= bx0 && x <= bx1 && z >= bz0 && z <= bz1 && y >= yLo && y <= yHi;
const get = (x, y, z) => (inBox(x, y, z) ? cells[at(x, y, z)] : 0);
let t0 = performance.now();
for (let cz = Math.floor(bz0 / CS); cz <= Math.floor(bz1 / CS); cz++) for (let cx = Math.floor(bx0 / CS); cx <= Math.floor(bx1 / CS); cx++) {
  const surf = gen.generateColumn(cx, cz).blocks, colH = surf.length / (CS * CS);
  const copy = (src, y0, y1) => {
    for (let y = Math.max(y0, yLo); y < Math.min(y1, yHi + 1); y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = cx * CS + x, wz = cz * CS + z;
      if (inBox(wx, y, wz)) cells[at(wx, y, wz)] = src[((y - y0) * CS + z) * CS + x];
    }
  };
  copy(surf, 0, colH);
  for (let y0 = Math.floor(yLo / DEEP_SLAB) * DEEP_SLAB; y0 < 0; y0 += DEEP_SLAB) copy(gen.generateDeep(cx, cz, y0, y0 + DEEP_SLAB).blocks, y0, y0 + DEEP_SLAB);
}
console.log(`     generated the box (${W} x ${H} x ${D}) in ${(performance.now() - t0).toFixed(0)} ms`);
const def = id => blocks[id];
const isDoor = id => multiblockInfo(id)?.kind?.startsWith("door") ?? false;
const capTop = site.t0 + PITCH + CAP_ROWS - 1, bottom = floorTop(site.t0, FLOORS - 1);
const inShaft = (x, z) => d8(x - site.x, z - site.z) < OUTER_R;

// no liquid inside the shaft
let wet = 0, wetAt = "";
for (let y = bottom - FOUNDATION; y <= capTop; y++) for (let z = bz0; z <= bz1; z++) for (let x = bx0; x <= bx1; x++)
  if (inShaft(x, z) && def(get(x, y, z)).liquid) { wet++; wetAt ||= `${x},${y},${z}`; }
check("no liquid inside the shaft", wet === 0, wet ? `${wet} cells, first at ${wetAt}` : "");

// no floating blocks: flood from the wall and the foundation through blocks (6 neighbours), inside the shaft from the foundation to the cap
{
  const seen = new Uint8Array(cells.length), queue = [];
  const solidCell = (x, y, z) => inShaft(x, z) && y >= bottom - FOUNDATION && y <= capTop && get(x, y, z) !== 0;
  for (let y = bottom - FOUNDATION; y <= capTop; y++) for (let z = bz0; z <= bz1; z++) for (let x = bx0; x <= bx1; x++) {
    if (!solidCell(x, y, z)) continue;
    if (y < bottom || zoneOf(x - site.x, z - site.z) === Z_WALL) { seen[at(x, y, z)] = 1; queue.push(x, y, z); }
  }
  for (let i = 0; i < queue.length; i += 3) {
    const x = queue[i], y = queue[i + 1], z = queue[i + 2];
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      if (solidCell(nx, ny, nz) && !seen[at(nx, ny, nz)]) { seen[at(nx, ny, nz)] = 1; queue.push(nx, ny, nz); }
    }
  }
  let floating = 0, first = "";
  for (let y = bottom - FOUNDATION; y <= capTop; y++) for (let z = bz0; z <= bz1; z++) for (let x = bx0; x <= bx1; x++)
    if (solidCell(x, y, z) && !seen[at(x, y, z)]) { floating++; first ||= `${def(get(x, y, z)).key} at ${x - site.x},${y},${z - site.z} (floor ${floorAt(site.t0, y)[0]})`; }
  check("no floating blocks in the shaft", floating === 0, floating ? `${floating} blocks, first: ${first}` : "");
}

// the walk: from the hatch apron down to every floor
const open = id => id === 0 || isDoor(id) || !def(id).solid;
const standable = (x, y, z) => { const b = get(x, y - 1, z); return b !== 0 && def(b).solid && !def(b).liquid && open(get(x, y, z)) && open(get(x, y + 1, z)) && !def(get(x, y, z)).liquid; };
{
  t0 = performance.now();
  const seen = new Uint8Array(cells.length), [sx, sy, sz] = hatch.apron, queue = [sx, sy, sz];
  seen[at(sx, sy, sz)] = 1;
  for (let i = 0; i < queue.length; i += 3) {
    const x = queue[i], y = queue[i + 1], z = queue[i + 2];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dy of [0, 1, -1]) {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      if (!inBox(nx, ny, nz) || seen[at(nx, ny, nz)] || !standable(nx, ny, nz)) continue;
      if (dy === 1 && !open(get(x, y + 2, z))) continue; // room over the head to step up
      if (dy === -1 && !open(get(nx, ny + 2, nz))) continue; // room to step down into
      seen[at(nx, ny, nz)] = 1; queue.push(nx, ny, nz);
    }
  }
  const missed = [];
  for (let n = 0; n < FLOORS; n++) { const y = floorTop(site.t0, n) + 1; if (!bandOf(n).open || n === FLOORS - 1) if (!seen[at(site.x + 12, y, site.z)]) missed.push(n); }
  check("walk from the hatch to every landing, down to the Root", missed.length === 0, `${queue.length / 3} cells reached in ${(performance.now() - t0).toFixed(0)} ms${missed.length ? `; floors not reached: ${missed.slice(0, 12).join(", ")}${missed.length > 12 ? " ..." : ""}` : ""}`);

  // every resident stands somewhere it can stand, and its spots are reachable
  const people = residentsOf(site);
  let bad = 0, unreached = 0, firstBad = "";
  for (const r of people) {
    const spots = r.path ? [0, 0.1, 0.2, 0.33, 0.4, 0.5, 0.7].map(t => r.path(t).map(Math.floor)) : Object.values(r.spots);
    for (const [x, y, z] of spots) {
      if (!standable(Math.floor(x), y, Math.floor(z))) { bad++; firstBad ||= `${r.name} (${r.job}) at ${Math.floor(x) - site.x},${y},${Math.floor(z) - site.z} floor ${floorOfY(site, y)}: under ${def(get(Math.floor(x), y - 1, Math.floor(z))).key}, at ${def(get(Math.floor(x), y, Math.floor(z))).key}`; }
      else if (!seen[at(Math.floor(x), y, Math.floor(z))]) unreached++;
    }
  }
  check("every resident has room to stand at its spots", bad === 0, `${people.length} residents (${people.filter(r => r.path).length} porters)${bad ? `; ${bad} bad spots, first: ${firstBad}` : ""}`);
  check("every resident's spot can be walked to", unreached === 0, unreached ? `${unreached} spots not reached` : "");
  const bands = new Set(people.filter(r => !r.path).map(r => bandOf(floorOfY(site, r.spots.work[1] - 1)).id));
  check("people work in every band", BANDS.every(b => bands.has(b.id)), [...BANDS.filter(b => !bands.has(b.id)).map(b => b.id)].join(", "));

  // the Places spots stand on a floor
  const placeBad = PLACES.map(p => [p.id, p.locate(gen, {x: 0, z: 0})]).filter(([, s]) => !s || !standable(Math.floor(s.x), s.y, Math.floor(s.z)) || !seen[at(Math.floor(s.x), s.y, Math.floor(s.z))]);
  check("every Places spot stands on a floor that can be walked to", placeBad.length === 0, placeBad.map(([id]) => id).join(", "));
}

// a floor sign on every landing with a street
{
  const missing = [];
  for (let n = 0; n < FLOORS; n++) if (!bandOf(n).open || n === FLOORS - 1) if (get(site.x + AX0 - 1, floorTop(site.t0, n) + 3, site.z) !== ID.sign_wall_w) missing.push(n);
  check("a floor sign at every landing", missing.length === 0, missing.join(", "));
}

// notes: placed, with text
{
  let notes = 0;
  for (let i = 0; i < cells.length; i++) if (cells[i] === ID.silo_note) notes++;
  check("notes to find", notes > 10 && NOTES.every(t => t.length > 10), `${notes} notes; "${noteText(site, site.x + 20, floorTop(site.t0, 139) + 2, site.z)}"`);
}

// plans: the same when painted again for a fresh copy of the site
{
  const fresh = {...site, memo: new Map()};
  const same = [0, 24, 33, 128, 136].every(a => eq(Array.from(groupPlan(fresh, a).a), Array.from(groupPlan(site, a).a)) && eq(groupPlan(fresh, a, false).marks, groupPlan(site, a).marks));
  check("plans are a pure function of the site", same);
}

/* ---------- slab independence and generation time ---------- */
{
  const cx = Math.floor(site.x / CS), cz = Math.floor(site.z / CS), whole = gen.generateDeep(cx, cz, -128, 0).blocks;
  let differ = 0;
  for (const [a, b] of [[-128, -64], [-64, 0], [-96, -32], [-80, -48]]) {
    const got = gen.generateDeep(cx, cz, a, b).blocks;
    for (let i = 0; i < got.length; i++) if (got[i] !== whole[(a + 128) * CS * CS + i]) differ++;
  }
  check("a shaft column is the same in any slab bounds", differ === 0, differ ? `${differ} cells differ` : "");
  const time = f => { const s = performance.now(); f(); return performance.now() - s; };
  const fresh = createTerrain(SEED), far = [cx + 12, cz + 12];
  fresh.vast.nearest("silo", 0, 0);
  fresh.generateColumn(far[0] - 1, far[1]); fresh.generateColumn(cx - 3, cz); fresh.generateDeep(far[0] - 1, far[1], -64, 0); // warm the terrain's own caches (regions, structure plans) on both sides
  const first = [], inside = [], outside = [], colIn = [], colOut = [];
  for (let y0 = -64; y0 >= bottom - FOUNDATION - DEEP_SLAB; y0 -= DEEP_SLAB) first.push(time(() => fresh.generateDeep(cx, cz, y0, y0 + DEEP_SLAB)));
  for (let y0 = -64; y0 >= bottom - FOUNDATION - DEEP_SLAB; y0 -= DEEP_SLAB) {
    inside.push(time(() => fresh.generateDeep(cx + 1, cz, y0, y0 + DEEP_SLAB)));
    outside.push(time(() => fresh.generateDeep(far[0], far[1], y0, y0 + DEEP_SLAB)));
  }
  for (let i = 0; i < 3; i++) { colIn.push(time(() => fresh.generateColumn(cx + i - 1, cz + 1))); colOut.push(time(() => fresh.generateColumn(far[0] + i, far[1]))); }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const extra = mean(inside) - mean(outside);
  check("generation time per deep slab inside the shaft", extra < EXTRA_MS_FAIL,
    `${mean(inside).toFixed(1)} ms inside vs ${mean(outside).toFixed(1)} ms outside (extra ${extra.toFixed(1)} ms; first slabs, painting the floor plans: ${mean(first).toFixed(1)} ms); surface column ${mean(colIn).toFixed(1)} ms inside vs ${mean(colOut).toFixed(1)} ms outside`);
}

process.exit(failed ? 1 : 0);
