// Checks of the starship Hesper (src/game/vast/ship). Usage: node apps/voxel/tests/vast_ship.mjs   (no browser; exit code 1 on the first failure)
// Covers: the pure helpers (doctests), the model (one connected piece, ladders with walls, a full beam pad, every room furnished and named),
// reachability (from the beam room every room, every crew spot and every walker's round can be walked to: feet and head in air, floor
// under, steps up of one, drops of at most three, ladders climb), the site of the sample world (near the origin, the demo's numbers, the
// station on dry land, the box in its cell), generation (the world's columns hold the model and the station, the same every time), the
// crew and the Places rows.
import assert from "node:assert/strict";
import {blocks, ID} from "../src/game/blocks.js";
import {SEA} from "../src/game/constants.js";
import {createTerrain} from "../src/game/terrain.js";
import {d8} from "../src/game/vast/kit.js";
import {hullRadius, inTube, neckRange, pylonRow, nacelleRadius} from "../src/game/vast/ship/hull.js";
import {doorSides, doorCells, onLightLattice} from "../src/game/vast/ship/decks.js";
import {roomFrame, nearDoor} from "../src/game/vast/ship/rooms.js";
import {cellIndex, inModel} from "../src/game/vast/ship/shapes.js";
import {buildShip, roomOfCell} from "../src/game/vast/ship/model.js";
import {along, crewOf, ROUNDS} from "../src/game/vast/ship/crew.js";
import {stationTop, stationRect, stationSpots} from "../src/game/vast/ship/station.js";
import {toWorld, placeSpot, beamPads} from "../src/game/vast/ship/site.js";
import {SHIP, KEEL_Y} from "../src/game/vast/ship/kind.js";
import {SAMPLE_SHIP, DEMOS} from "../src/game/vast/ship/demos.js";
import {PLACES} from "../src/game/vast/ship/places.js";
import {U, V0, V1, NH, HULL, NECK, PYLON, NACELLE} from "../src/game/vast/ship/layout.js";

/** The sample world, and the farthest its nearest Hesper may be from the origin (DEMO RULE: the owner finds it from a demo, but a world should have one close). */
const SEED = "penguin", NEAR_ORIGIN = 4000;
/** Walking rules of the reachability search: the highest step up and the deepest drop (deeper falls hurt). */
const STEP_UP = 1, MAX_DROP = 3;
let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks++; };

// ---------- doctests of the pure helpers
assert.equal(hullRadius(HULL.v0), 8); assert.equal(hullRadius(0), 13); assert.equal(hullRadius(HULL.v1 + 1), 0);
assert.equal(inTube(0, 13), true); assert.equal(inTube(13, 13), false);
assert.deepEqual(neckRange(NECK.h0), [-24, -6]); assert.deepEqual(neckRange(NECK.h1), [-33, -15]); assert.equal(neckRange(NECK.h0 - 1), null);
assert.equal(pylonRow(PYLON.u0), 17); assert.equal(pylonRow(PYLON.u1), 47);
assert.equal(nacelleRadius(50), 5); assert.equal(nacelleRadius(NACELLE.v1), 1); assert.equal(nacelleRadius(NACELLE.v0 - 1), 0);
assert.deepEqual(doorSides(30, 2), [3, 0, 1, 2]); assert.deepEqual(doorSides(0, -12), [2, 1, 0, 3]);
assert.deepEqual(doorCells([0, 0, 6, 6], 0), [[3, -1], [4, -1]]); assert.deepEqual(doorCells([0, 0, 6, 6], 1), [[7, 3], [7, 4]]);
assert.equal(onLightLattice(3), true); assert.equal(onLightLattice(5), false); assert.equal(onLightLattice(7), true);
{
  const fr = roomFrame({box: [0, 0, 6, 6], door: {facing: 0, cells: [[3, -1], [4, -1]]}});
  assert.deepEqual(fr.cell(0, 0), [6, 0]); assert.equal(fr.face("in"), 2); assert.equal(fr.face("out"), 0); assert.equal(fr.doorA, 2); assert.equal(fr.W, 7);
}
assert.equal(nearDoor(3, 0, 3), true); assert.equal(nearDoor(0, 3, 3), false);
assert.deepEqual(along([[0, 0, 0], [10, 0, 0]], 0.25), [5, 0, 0, -Math.PI / 2]);
assert.deepEqual(along([[0, 0, 0], [10, 0, 0]], 0.75).slice(0, 3), [5, 0, 0]);
assert.equal(stationTop({y: 60}), 70); assert.deepEqual(stationRect({x: 100, z: 200}), [93, 193, 107, 210]); assert.deepEqual(stationSpots({x: 100, y: 60, z: 200}).pad, [100, 61, 200]);
assert.equal(cellIndex(-U, 0, V0), 0); assert.equal(inModel(U + 1, 0, 0), false);
assert.deepEqual(toWorld({x: 100, z: 200, keel: 300}, [1, 2, 3]), [101, 302, 203]);
assert.equal(d8(10, 0), 10);
checks += 30;

// ---------- the model
const t0 = performance.now(), model = buildShip(), buildMs = performance.now() - t0, {cells} = model;
const get = (u, h, v) => inModel(u, h, v) ? cells[cellIndex(u, h, v)] : 0;
const key = id => blocks[id].key;
const isLadder = id => id > 0 && key(id).startsWith("ladder");
const isDoor = id => id > 0 && key(id).startsWith("door");
const passable = id => id === 0 || isLadder(id) || isDoor(id) || !blocks[id].solid;
const floorTop = id => id > 0 && blocks[id].solid && blocks[id].shape !== "fence" && !isDoor(id);
const stands = (u, h, v) => passable(get(u, h, v)) && passable(get(u, h + 1, v)) && (floorTop(get(u, h - 1, v)) || isLadder(get(u, h, v)));
console.log(`model: ${buildMs.toFixed(0)} ms, ${model.rooms.length} rooms, ${model.windows} windows`);
ok(model.rooms.every(r => r.name && r.key && r.at && r.box && r.hRange), "every room has a name, a key, a box and a cell to stand in");
for (const type of ["bridge", "lantern", "engineering", "hangar", "shuttle", "beam", "mess", "lab", "sick", "lounge", "survey", "workshop", "stores", "ready", "briefing", "captain", "cabin", "bunks", "core", "lockers", "office"])
  ok(model.rooms.some(r => r.type === type), `the ship has a ${type}`);
ok(model.beam.pads.length === 9 && model.beam.pads.every(([u, h, v]) => get(u, h, v) === ID.ship_beam_pad), "the beam room has a full three by three pad");
{
  const used = new Set(model.rooms.map(r => r.key));
  ok(used.size === model.rooms.length, "room keys are unique");
  ok(roomOfCell(model.rooms, ...model.rooms.find(r => r.type === "bridge").at)?.type === "bridge", "roomOfCell finds the bridge from its standing cell");
}

// one connected piece: every filled cell reaches every other through faces (no stray blocks)
{
  const seen = new Uint8Array(cells.length), queue = new Int32Array(cells.length), NU = 2 * U + 1, NV = V1 - V0 + 1, plane = NU * NV;
  let filled = 0;
  for (let i = 0; i < cells.length; i++) if (cells[i]) filled++;
  const start = cells.findIndex(c => c !== 0);
  let head = 0, tail = 0, reached = 0;
  const push = i => { if (!seen[i] && cells[i]) { seen[i] = 1; queue[tail++] = i; reached++; } };
  push(start);
  while (head < tail) {
    const i = queue[head++], u = i % NU, r = Math.floor(i / NU), v = r % NV, h = Math.floor(r / NV);
    if (u > 0) push(i - 1); if (u < NU - 1) push(i + 1); if (v > 0) push(i - NU); if (v < NV - 1) push(i + NU); if (h > 0) push(i - plane); if (h < NH - 1) push(i + plane);
  }
  if (reached !== filled) {
    const stray = [];
    for (let i = 0; i < cells.length && stray.length < 5; i++) if (cells[i] && !seen[i]) { const u = i % NU, r = Math.floor(i / NU); stray.push(`${key(cells[i])}@${u - U},${Math.floor(r / NV)},${(r % NV) + V0}`); }
    assert.fail(`the ship is not one piece: ${filled - reached} of ${filled} blocks are apart, e.g. ${stray.join(" ")}`);
  }
  console.log(`one piece: ${filled} blocks`); checks++;
}

// reachability from the beam room
const reach = new Set();
{
  const [su, sh, sv] = model.beam.land, k = (u, h, v) => `${u},${h},${v}`, queue = [[su, sh, sv]];
  ok(stands(su, sh, sv), "the beam landing is a standing cell");
  reach.add(k(su, sh, sv));
  const visit = (u, h, v) => { const kk = k(u, h, v); if (!reach.has(kk) && stands(u, h, v)) { reach.add(kk); queue.push([u, h, v]); } };
  while (queue.length) {
    const [u, h, v] = queue.pop();
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nu = u + du, nv = v + dv;
      visit(nu, h, nv);
      if (passable(get(u, h + 2, v))) for (let up = 1; up <= STEP_UP; up++) visit(nu, h + up, nv);
      if (passable(get(nu, h, nv)) && passable(get(nu, h + 1, nv))) for (let d = 1; d <= MAX_DROP && passable(get(nu, h - d + 1, nv)); d++) visit(nu, h - d, nv);
    }
    if (isLadder(get(u, h, v))) { visit(u, h + 1, v); visit(u, h - 1, v); }
    if (isLadder(get(u, h - 1, v))) visit(u, h - 1, v);
  }
  console.log(`reachable standing cells from the beam room: ${reach.size}`);
  const missed = model.rooms.filter(r => !reach.has(k(...r.at)));
  ok(!missed.length, `every room is reachable from the beam room (missed: ${missed.length} rooms, e.g. ${missed.filter((r, i, a) => a.findIndex(q => q.deck === r.deck) === i).map(r => `${r.key}@${r.at}`).join(" ")})`);
}

// ---------- the site of the sample world
const gen = createTerrain(SEED), site = gen.vast.nearest("ship", 0, 0);
ok(site, "a Hesper within the search rings of the origin");
console.log(`site: origin ${site.x}, ${site.z}, keel ${site.keel}, station ${site.station.x}, ${site.station.y}, ${site.station.z}; ${Math.round(Math.hypot(site.x, site.z))} blocks from the origin`);
ok(Math.hypot(site.x, site.z) < NEAR_ORIGIN, `the Hesper is within ${NEAR_ORIGIN} blocks of the origin`);
ok(site.x === SAMPLE_SHIP.x && site.z === SAMPLE_SHIP.z && site.keel === SAMPLE_SHIP.keel, "the demo's ship (demos.js SAMPLE_SHIP) is the real one");
{
  const [x0, z0, x1, z1, yLo, yHi] = site.box, ix = Math.floor(site.x / SHIP.cell), iz = Math.floor(site.z / SHIP.cell);
  ok(x0 >= ix * SHIP.cell && x1 < (ix + 1) * SHIP.cell && z0 >= iz * SHIP.cell && z1 < (iz + 1) * SHIP.cell, "the box lies inside its cell");
  ok(yLo <= site.station.base && yHi >= KEEL_Y + NH - 1, "the box spans the station foundation to the ship's top");
  const p = gen.profile(site.station.x, site.station.z);
  ok(p.h >= SEA + 3 && p.canF === 0 && !p.lm && !p.isl, "the station stands on dry land (no sea, canyon, landmark or island)");
}

// ---------- generation: the world holds the model and the station, the same every time
{
  const col = new Map(), gen2 = createTerrain(SEED);
  const columnOf = (g, cx, cz) => { const kk = `${g === gen ? 1 : 2}:${cx},${cz}`; if (!col.has(kk)) col.set(kk, g.generateColumn(cx, cz).blocks); return col.get(kk); };
  const block = (g, x, y, z) => { const b = columnOf(g, Math.floor(x / 16), Math.floor(z / 16)), h = b.length / 256; return y < h ? b[(y * 16 + (z & 15)) * 16 + (x & 15)] : 0; };
  const pads = beamPads(site);
  ok(pads.ship.cells.every(([x, y, z]) => block(gen, x, y, z) === ID.ship_beam_pad), "the generated world has the ship's beam pad");
  ok(pads.station.cells.every(([x, y, z]) => block(gen, x, y, z) === ID.ship_beam_pad), "the generated world has the station's beam pad");
  let same = 0, total = 0;
  const odd = [];
  for (let n = 0; n < 4000; n++) {
    const u = ((n * 37) % (2 * U + 1)) - U, v = V0 + ((n * 53) % (V1 - V0 + 1)), h = (n * 11) % NH, w = block(gen, site.x + u, site.keel + h, site.z + v);
    total++; if (w === get(u, h, v)) same++; else if (odd.length < 6) odd.push(`${u},${h},${v}: world ${w ? key(w) : "air"}, model ${get(u, h, v) ? key(get(u, h, v)) : "air"}`);
  }
  ok(same === total, `the world's cells under the ship match the model (${same}/${total}; ${odd.join("; ")})`);
  const cx = Math.floor(site.station.x / 16), cz = Math.floor(site.station.z / 16), a = columnOf(gen, cx, cz), b = columnOf(gen2, cx, cz);
  ok(a.length === b.length && a.every((id, i) => id === b[i]), "a column under the ship is generated the same by a fresh terrain");
  const times = [];
  for (let i = 0; i < 5; i++) { const t = performance.now(); gen2.generateColumn(cx, cz + 4); times.push(performance.now() - t); }
  console.log(`a column under the saucer: ${a.length / 256} tall (${(a.length * 2 / 1024).toFixed(0)} KiB), ${times.sort((p, q) => p - q)[2].toFixed(1)} ms median`);
}

// ---------- the crew
{
  const crew = crewOf(site, model.rooms), local = ([x, y, z]) => [x - site.x, y - site.keel, z - site.z];
  ok(new Set(crew.map(r => r.name)).size === crew.length, "crew names are unique");
  for (const r of crew) {
    ok(r.lines.any?.length && Object.values(r.lines).every(list => list.every(s => typeof s === "string" && s.length)), `${r.name} has lines`);
    if (r.path) continue;
    for (const [name, spot] of Object.entries(r.spots)) {
      const [u, h, v] = local(spot);
      ok(stands(u, h, v), `${r.name}'s ${name} spot is a standing cell (${u}, ${h}, ${v})`);
      ok(reach.has(`${u},${h},${v}`), `${r.name}'s ${name} spot is reachable`);
    }
  }
  for (const [round, pts] of Object.entries(ROUNDS)) for (const [u, h, v] of pts) ok(stands(u, h, v) && reach.has(`${u},${h},${v}`), `the ${round} round's corner ${u}, ${h}, ${v} is a reachable standing cell`);
  console.log(`crew: ${crew.length} (${crew.filter(r => r.path).length} walkers)`);
}

// ---------- Places rows and the demo
for (const row of PLACES) {
  const spot = row.locate(gen, {x: 0, z: 0});
  ok(spot && spot.exact, `Places row ${row.id} finds a spot`);
  if (row.id !== "ship:station") { const [u, h, v] = [Math.floor(spot.x) - site.x, spot.y - site.keel, Math.floor(spot.z) - site.z]; ok(reach.has(`${u},${h},${v}`), `Places row ${row.id} arrives on a reachable cell`); }
}
ok(DEMOS.length === 1 && DEMOS[0].spec.player.y === placeSpot(site, "bridge").y, "the Hesper demo starts on the bridge");
console.log(`vast_ship: ${checks} checks passed`);
