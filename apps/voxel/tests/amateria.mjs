// Amateria (worlds/amateria/), checked without a browser:
//  1. the puzzles: the Weighbridge has one answer; the Chime phrase and the Tumble target are valid and solvable for many seeds; the route is spread over all branches
//  2. the ride: for every one of the 27 dial settings the track is continuous, smooth enough, inside the sea's range, and ends at the Far Light (the true one) or at a dead end
//  3. the world generates; the notes, glyph pedestals, machine blocks, door seals, rails and stilts are where the layout says; no rail is buried in rock
//  4. a player can walk from the landing to every machine, the tower door and the Far Light's door, and (with the door open) up the stair to the cupola and onto the cradle
//  5. registries: Age row, biome, profile, places, demos, book block and item, ids appended
// Run: node tests/amateria.mjs     (exit code 1 on a failure)
import {blocks, ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {BIOMES} from "../src/game/biomes.js";
import {allows} from "../src/game/universe/profiles.js";
import {DEMOS} from "../src/game/demos.js";
import {placeKinds} from "../src/game/places.js";
import {ageById, AGES} from "../src/game/ages/catalog.js";
import {createTerrain} from "../src/game/terrain.js";
import {seedToInt} from "../src/game/noise.js";
import {CS, colIndex} from "../src/game/constants.js";
import {AMATERIA_AGE, NOTES, ARRIVAL, TOWER, FAR_LIGHT, DECK_Y, SEA_Y, AM_BIOME, ISLETS, DIAL_AT} from "../src/game/worlds/amateria/age.js";
import {weighSolutions, beamTilt, chimePhrase, chimeRun, tumbleTarget, tumbleSolutions, tumbleRun, chooseRoute, puzzleSeeds, CHIME_PITCHES, HOOP_COUNT, FLIPPERS} from "../src/game/worlds/amateria/puzzles.js";
import {buildRide, rideSpeeds, railCells, stiltSpots, cumulative, STEP, RIDE} from "../src/game/worlds/amateria/track.js";
import {amateriaGenerator, WALKS, inWalk} from "../src/game/worlds/amateria/gen.js";
import {layout, MACHINES, beamCells, orbBoardPath, binLx} from "../src/game/worlds/amateria/machines.js";
import {doorCells, stairSteps, hasRail, HOLE_FROM, RAIL_FROM, RAIL_IN, RAIL_OUT} from "../src/game/worlds/amateria/tower.js";
import {AMATERIA_PLACES, SPOTS} from "../src/game/worlds/amateria/places.js";
import {rampVariants, rampKey, rampFaces, rampBoxes, MAX_STEP} from "../src/game/worlds/amateria/ramp.js";
import {amateriaModels} from "../src/game/worlds/amateria/shapes.js";
import {registerAmateriaSfx} from "../src/game/worlds/amateria/sounds.js";
import {plankAt} from "../src/game/worlds/amateria/gen.js";
import {computeLight, RW, RSY} from "../src/game/light.js";
import {meshColumn, regionIndex} from "../src/game/mesher.js";
import {LEGACY_H} from "../src/game/constants.js";
import {readFileSync} from "node:fs";

let failed = 0;
const ok = (cond, label, detail = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${label}${cond ? "" : ` ${detail}`}`); if (!cond) failed++; };
const SEEDS = 400, SAMPLE = "penguin", seed = seedToInt(SAMPLE);

/* ---- 1. puzzles ---- */
const solutions = weighSolutions();
ok(solutions.length === 1 && solutions[0].hook === 2 && solutions[0].slots.join() === "2,2,1", "the Weighbridge has exactly one answer: notch 2, bronze, bronze, wood", JSON.stringify(solutions));
ok(beamTilt(1, [0, 0, 0]) === -1 && beamTilt(3, [3, 3, 3]) === 1, "an empty pan tips to the orb, a full pan on the long arm tips to the pan");
let badPhrase = 0, badTarget = 0;
const routeSeen = [new Set(), new Set(), new Set()];
for (let s = 1; s <= SEEDS; s++) {
  const ph = chimePhrase(s), steps = ph.slice(1).map((v, i) => Math.sign(v - ph[i]));
  if (ph.length !== HOOP_COUNT || new Set(ph).size < 2 || steps.every(v => v >= 0) || steps.every(v => v <= 0) || !chimeRun(ph, ph).ok || chimeRun(ph, ph.map(v => (v + 1) % 3)).ok) badPhrase++;
  const target = tumbleTarget(s);
  if (new Set(target).size < 2 || tumbleSolutions(target).length === 0 || target.some(b => b < 0 || b > 3)) badTarget++;
  chooseRoute(s).forEach((r, k) => routeSeen[k].add(r));
}
ok(badPhrase === 0, `${SEEDS} seeds: every Chime phrase is valid (5 notes, 2+ pitches, not a scale) and only its own tuning passes`, `${badPhrase} bad`);
ok(badTarget === 0, `${SEEDS} seeds: every Tumble target is reachable and uses 2+ bins`, `${badTarget} bad`);
ok(routeSeen.every(set => set.size === 3), "the true branch at each fork takes all of left, straight and right across seeds");
const path1 = orbBoardPath("tumble", [[0, 0], [1, 1], [2, 1]], 2);
ok(path1.length === 8 && path1.every(p => p.every(Number.isFinite)), "the Tumble orb's path has a point for every flipper and the bin");

/* ---- 2. the ride ---- */
const ROUTES = Array.from({length: 27}, (_, i) => [i % 3, Math.floor(i / 3) % 3, Math.floor(i / 9)]);
const MAX_TURN_DEG = 65, TURN_SPAN = 4; // the sharpest turn in a 4 block stretch (degrees); the helix entry and the fork exits reach about 61
const farLightEnd = [FAR_LIGHT.x + 3, FAR_LIGHT.z];
let rideBad = [];
for (const route of ROUTES) {
  const ride = buildRide(route), {path} = ride;
  const gaps = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1], p[2] - path[i][2]));
  const turns = path.slice(TURN_SPAN, -TURN_SPAN).map((p, i) => { const a = path[i], b = path[i + TURN_SPAN], c = path[i + 2 * TURN_SPAN], u = [b[0] - a[0], b[2] - a[2]], v = [c[0] - b[0], c[2] - b[2]]; return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) * 180 / Math.PI; });
  const last = path[path.length - 1], speeds = rideSpeeds(path, {v0: 3}), ys = path.map(p => p[1]);
  const problems = [];
  if (Math.max(...gaps) > STEP * 2.5) problems.push(`gap ${Math.max(...gaps).toFixed(2)}`);
  if (Math.max(...turns) > MAX_TURN_DEG) problems.push(`turn ${Math.max(...turns).toFixed(0)} deg`);
  if (Math.hypot(last[0] - farLightEnd[0] - 0.5, last[2] - farLightEnd[1] - 0.5) > 1) problems.push(`ends at ${last.map(v => v.toFixed(1))}`);
  if (Math.min(...ys) < SEA_Y + 2) problems.push(`dips to ${Math.min(...ys).toFixed(1)}`);
  if (Math.min(...speeds) < RIDE.vmin - 1e-6 || Math.max(...speeds) > RIDE.vmax + 1e-6) problems.push("speed out of range");
  if (ride.forks.length !== 3 || ride.stubs.length !== 6) problems.push("forks/stubs");
  ride.forks.forEach((f, k) => { const b = f.branches[route[k]]; if (Math.hypot(b[b.length - 1][0] - path[f.index + b.length - 1][0], b[b.length - 1][2] - path[f.index + b.length - 1][2]) > 0.01) problems.push(`branch ${k} is not part of the path`); });
  if (problems.length) rideBad.push(`${route}: ${problems.join(", ")}`);
}
ok(rideBad.length === 0, "27 dial settings: the track is continuous, not too sharp, above the sea, ends at the Far Light, forks and dead ends are right", rideBad.slice(0, 3).join(" | "));
const ride111 = buildRide([1, 1, 1]), lengthOf = p => cumulative(p).at(-1);
ok(lengthOf(ride111.path) > 900 && lengthOf(ride111.path) < 1400, `the ride is a long one (${lengthOf(ride111.path).toFixed(0)} blocks, ${(lengthOf(ride111.path) / 20).toFixed(0)} s at a mean 20 blocks/s)`);

/* ---- 3. the world ---- */
const terrain = createTerrain(`age:amateria:${SAMPLE}`);
const gen = terrain.amateria, cols = new Map();
const col = (cx, cz) => { const k = `${cx},${cz}`; if (!cols.has(k)) cols.set(k, gen.column(cx, cz)); return cols.get(k); };
const at = (x, y, z) => { if (y < 0 || y >= 128) return 0; return col(Math.floor(x / CS), Math.floor(z / CS)).blocks[colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)]; };
const key = (x, y, z) => blocks[at(x, y, z)]?.key ?? "air";
ok(terrain.age === AMATERIA_AGE && ageById("amateria") === AMATERIA_AGE, "the terrain and the catalog hand out the Age row");
const again = createTerrain(`age:amateria:${SAMPLE}`).amateria.column(0, 0).blocks;
ok(again.every((b, i) => b === col(0, 0).blocks[i]), "a column generates the same twice (deterministic)");
ok(terrain.surfaceY(0, 0) === DECK_Y && terrain.surfaceY(0, 50) === DECK_Y && terrain.surfaceY(300, 300) >= SEA_Y, "surfaceY: the plaza, the pier and the open sea");
NOTES.forEach(n => ok(key(...n.at) === "journal_stand", `note "${n.title}" has its stand at ${n.at}`, key(...n.at)));
const W = layout("weighbridge", seed), C = layout("chime", seed), T = layout("tumble", seed);
ok(key(...W.note) === "journal_stand" && key(...C.note) === "journal_stand" && key(...T.note) === "journal_stand", "each machine's layout note is where its stand is");
ok(NOTES.some(n => n.at.join() === W.note.join()) && NOTES.some(n => n.at.join() === C.note.join()) && NOTES.some(n => n.at.join() === T.note.join()), "each machine's layout note has its text in NOTES");
ok(W.slots.every(p => key(...p) === "amt_slot_0") && key(...W.hook) === "amt_hook_1", "Weighbridge: three empty slots and the hook at notch 1");
ok(W.display.every(d => key(...d.pos) === d.key), "Weighbridge: the four weights of the orb stand in front");
ok(beamCells(-1, 1).every(e => key(...W.at(e.lx, e.y, e.lz)) === e.key), "Weighbridge: the beam is drawn in its starting tilt");
ok(C.rail.every(p => key(...p).startsWith("amt_rail_")) && C.hoops.every(h => h.every(p => key(...p) === "amt_hoop")) && C.pegs.every(p => key(...p) === "amt_peg_1") && key(...C.drum) === "amt_drum" && key(...C.lever) === "amt_lever", "Chime Run: rail, five hoops, five pegs, drum and lever");
ok(T.flippers.every(p => key(...p) === "amt_flip_l") && key(...T.lever) === "amt_lever", "Tumble Board: six flippers and the lever");
const lit = T.display.filter(d => d.lit);
ok(lit.length === 3 && lit.every(d => key(...d.pos) === "amt_glyph_s") && T.display.filter(d => !d.lit).every(d => key(...d.pos) === "amt_glyph_off"), "Tumble Board: three lit marks, one for each orb");
ok(MACHINES.every(m => key(...layout(m, seed).glyph) === "amt_glyph_off"), "each machine's glyph pedestal starts dark");
const doors = doorCells();
ok(doors.length === 9 && doors.every(d => key(d.x, d.y, d.z) === "amt_seal") && [0, 1, 2].every(k => doors.filter(d => d.k === k).length === 3), "the tower door is three sealed columns, three blocks high, one for each machine");
ok(DIAL_AT.length === 3 && DIAL_AT.every(([dx, dz]) => key(TOWER.x + dx, TOWER.cupolaFloor + 1, TOWER.z + dz) === "amt_dial_s" && at(TOWER.x + dx, TOWER.cupolaFloor, TOWER.z + dz) > 0), "the cupola has three dials set to straight, each on the floor");
ok(key(2, TOWER.cupolaFloor + 1, -1) === "amt_ride_lamp_off" && key(0, TOWER.cupolaFloor, 0) === "amt_cradle", "the cupola has the blue lamp (dark until the machines are done) and the cradle");
ok(key(FAR_LIGHT.x, DECK_Y + 1, FAR_LIGHT.z + 3) === "amt_seal" && key(FAR_LIGHT.x - 2, DECK_Y + 1, FAR_LIGHT.z - 2) === "vault_chest" && key(...ARRIVAL.lectern) === "link_book_home", "the Far Light door is sealed, its vault is in, and the landing has the book home");
let buried = 0, floating = 0, railCount = 0;
for (const r of railCells(gen.ride.path)) { railCount++; if (!key(r.x, r.y, r.z).startsWith("amt_rail_")) floating++; if (gen.groundTop(r.x, r.z) >= r.y && !(Math.hypot(r.x - FAR_LIGHT.x, r.z - FAR_LIGHT.z) < 8)) buried++; }
ok(floating === 0, `all ${railCount} rail cells of the true route are in the world`, `${floating} missing`);
ok(buried === 0, "no rail of the true route is buried in rock", `${buried} buried`);
const stubCells = gen.ride.stubs.flatMap(s => railCells(s));
ok(stubCells.every(r => key(r.x, r.y, r.z).startsWith("amt_rail_")), `all ${stubCells.length} rail cells of the six dead ends are in the world`);
const spots = stiltSpots(gen.ride.path).filter(s => Math.hypot(s.x, s.z) >= 12 && !inWalk(s.x, s.z) && s.y - Math.max(gen.groundTop(s.x, s.z), 12) > 3);
ok(spots.length > 50 && spots.every(s => { const k = key(s.x, s.y - 1, s.z); return k === "redwood_log" || k.startsWith("amt_rail_"); }), `${spots.length} stilts hold up the rail, each right under its rail cell`);

/* ---- 4. walking ---- */
/** Height of the standing surface(s) in a cell column: [{h, y}] for each place a 1.8 tall player fits. Bottom slabs are half a block. */
function surfaces(x, z, sealsOpen = false) {
  const out = [];
  for (let y = 1; y < 126; y++) {
    const b = blocks[at(x, y, z)];
    if (!b || b.id === 0 || !(b.solid || (b.key === "amt_seal" && sealsOpen))) continue;
    const h = b.key.endsWith("_slab") && b.variant === "bottom" ? y + 0.5 : y + 1;
    const c1 = blocks[at(x, y + 1, z)], c2 = blocks[at(x, y + 2, z)], free = c => !c || c.id === 0 || !c.solid || (c.key === "amt_seal" && sealsOpen);
    if (b.key.endsWith("_slab") && b.variant === "bottom" ? free(c1) && free(c2) : free(c1) && free(c2)) out.push({h, y});
  }
  return out;
}
/** Query. The cells reachable by walking from a start (x, z, surface) with steps up to STEP_UP and drops of any size, over a box; returns a Set of "x,z,h". */
const STEP_UP = 0.6;
function reach(start, box, sealsOpen = false) {
  const seen = new Set([start.join()]), queue = [start], cache = new Map();
  const surf = (x, z) => { const k = `${x},${z}`; if (!cache.has(k)) cache.set(k, surfaces(x, z, sealsOpen)); return cache.get(k); };
  while (queue.length) {
    const [x, z, h] = queue.pop();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < box[0] || nx > box[2] || nz < box[1] || nz > box[3]) continue;
      for (const s of surf(nx, nz)) {
        if (s.h > h + STEP_UP || s.h < h - 3) continue; // a drop of more than 3 blocks is not a walk
        const k = [nx, nz, s.h].join();
        if (!seen.has(k)) { seen.add(k); queue.push([nx, nz, s.h]); }
      }
    }
  }
  return seen;
}
const landing = [0, 80, DECK_Y + 1];
const outside = reach(landing, [-170, -120, 120, 100]);
const can = (x, z, h) => outside.has([x, z, h].join());
const stand = (name, lx, lz) => { const [x, , z] = layout(name, seed).at(lx, DECK_Y + 1, lz); return [x, z]; };
ok(can(0, 14, DECK_Y + 1), "from the landing the pier leads to the tower's plaza");
MACHINES.forEach(m => { const [x, z] = stand(m, 0, -4); ok(can(x, z, DECK_Y + 1), `from the landing you can walk to the ${m} machine`); });
ok(can(FAR_LIGHT.x, FAR_LIGHT.z + 5, DECK_Y + 1) && !can(FAR_LIGHT.x, FAR_LIGHT.z + 1, DECK_Y + 1), "from the landing you can walk to the Far Light's door, and the sealed door keeps you out");
ok(!can(0, 6, DECK_Y + 1) , "the sealed tower door keeps you out until the seals go");
// open the tower door: the seals are passable in `surfaces` (they are removed in play), then climb
const inside = reach([0, 14, DECK_Y + 1], [-12, -12, 12, 18], true);
const top = [...inside].map(s => s.split(",").map(Number)).filter(([x, z, h]) => h === TOWER.cupolaFloor + 1 && Math.hypot(x, z) < 3);
ok(top.length > 0, "with the door open, the stair can be walked from the tower floor up to the cradle in the cupola (steps of half a block, no jumps)");
const stairCells = [...inside].map(s => s.split(",").map(Number)).filter(([x, z, h]) => h > DECK_Y + 2 && h < TOWER.cupolaFloor + 1);
ok(stairCells.length > 100, `the stair has ${stairCells.length} walkable steps`);
{
  // the stair's rails: a fence on every edge step, none in the lane (the foot of the stair and the top stay open)
  let railed = 0, lane = 0, wrong = 0;
  for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) for (const st of stairSteps(x, z)) {
    const fence = at(x, st.y + 1, z) === ID.fence, r = Math.hypot(x - TOWER.x, z - TOWER.z);
    if (hasRail(x, z, st.j)) { railed++; if (!fence) { wrong++; console.log("norail", x, z, st.j); } } else if (fence) { wrong++; console.log("strayrail", x, z, st.j); }
    if (r >= RAIL_IN && r <= RAIL_OUT && st.j >= RAIL_FROM) { lane++; if (at(x, st.y + 1, z) || at(x, st.y + 2, z)) { wrong++; console.log("lane blocked", x, z, st.j, st.y, blocks[at(x, st.y + 1, z)].key, blocks[at(x, st.y + 2, z)].key); } }
  }
  ok(railed > 100 && lane > 100 && wrong === 0, `the stair has ${railed} rail fences and a free lane of ${lane} steps (${wrong} wrong)`);
}

/* ---- 4b. the sloped rails (ramp.js): R173 / R172 ---- */
const variants = rampVariants();
ok(variants.length === 112 && new Set(variants.map(v => rampKey(v.axis, v.a, v.b))).size === 112 && variants.every(v => ID[rampKey(v.axis, v.a, v.b)] !== undefined), "112 ramp blocks (two axes, a low end of 3..10 eighths, a step of up to 3 either way) are registered once each");
{
  let cellsSeen = 0, missing = 0, steepest = 0, seamTotal = 0, seamOff = 0;
  for (const route of ROUTES) {
    const ride = buildRide(route);
    for (const p of [ride.path, ...ride.stubs]) {
      const cells = railCells(p);
      cells.forEach((c, i) => {
        cellsSeen++; steepest = Math.max(steepest, Math.abs(c.b - c.a));
        if (ID[rampKey(c.axis, c.a, c.b)] === undefined) missing++;
        const n = cells[i + 1], along = n && n.axis === c.axis ? (c.axis === "x" ? [n.x - c.x, n.z - c.z] : [n.z - c.z, n.x - c.x]) : null;
        if (along && Math.abs(along[0]) === 1 && along[1] === 0) { // the next cell on the path continues along the axis: the end of one is at the height of the start of the other
          seamTotal++;
          if (along[0] === 1 ? c.y * 8 + c.b !== n.y * 8 + n.a : c.y * 8 + c.a !== n.y * 8 + n.b) seamOff++;
        }
      });
    }
  }
  ok(missing === 0 && steepest <= MAX_STEP, `every one of ${cellsSeen} rail cells of every route has its block (steepest ${steepest} eighths in a block)`, `${missing} missing`);
  ok(seamTotal > 10000 && seamOff / seamTotal < 0.02, `${seamTotal} seams between rail blocks that run on in the same direction: ${seamOff} do not meet at the same height`, `${seamOff}`);
}
{
  const bad = variants.filter(({axis, a, b}) => {
    const faces = rampFaces({axis, a, b, post: true, endLo: false, endHi: false}), boxes = rampBoxes(axis, a, b);
    const finite = faces.every(f => [f.d, f.u0, f.u1, f.v0, f.v1].every(Number.isFinite) && (!f.ys || (f.ys.length === 4 && f.ys.every(Number.isFinite))));
    const inside = boxes.every(([x0, y0, z0, x1, y1, z1]) => x0 >= 0 && z0 >= 0 && x1 <= 16 && z1 <= 16 && y0 >= 0 && y1 <= 16 && x1 > x0 && z1 > z0 && y1 > y0);
    return !(faces.length >= 12 && finite && inside);
  });
  ok(bad.length === 0, "every ramp has finite faces (8 plus ends plus a post) and collision boxes inside its cell", bad.slice(0, 3).map(v => rampKey(v.axis, v.a, v.b)).join(" "));
  ok(rampFaces({axis: "x", a: 3, b: 3, post: false, endLo: true, endHi: true}).length === 8 && rampFaces({axis: "x", a: 3, b: 3, post: false, endLo: false, endHi: false}).length === 14, "a ramp with both ends hidden draws 8 faces, with both ends open 14");
}
{
  // a real mesh: a row of ramps climbing 1/8 a block each, on a stone floor; the mesh has the rail's tiles, finite points, and every point inside the climb's box
  const GROUND = 39, ROW = 6, Z = 5, X0 = 1, climb = i => 3 + i;
  const region = new Uint16Array(RSY * LEGACY_H);
  for (let y = 0; y <= GROUND; y++) for (let z = -CS; z < RW - CS; z++) for (let x = -CS; x < RW - CS; x++) region[regionIndex(x, y, z)] = ID.stone;
  for (let i = 0; i < ROW; i++) region[regionIndex(X0 + i, GROUND + 1, Z)] = ID[rampKey("x", climb(i), climb(i) + 1)];
  const top = GROUND + 3, {sky, blk} = computeLight(region, LEGACY_H, null, top);
  const sections = meshColumn(region, sky, blk, {y0: 0, syLo: 0, syHi: Math.floor(top / CS) + 1, floorY: 0});
  let quads = 0, finite = true, hi = -Infinity, lo = Infinity;
  for (const sec of sections) for (const m of Object.values(sec ?? {})) {
    if (!m?.pos) continue;
    for (let q = 0; q < m.pos.length; q += 3) {
      if (!Number.isFinite(m.pos[q]) || !Number.isFinite(m.pos[q + 1]) || !Number.isFinite(m.pos[q + 2])) finite = false;
      if (m.pos[q] >= X0 && m.pos[q] <= X0 + ROW && m.pos[q + 2] >= Z && m.pos[q + 2] <= Z + 1 && m.pos[q + 1] > GROUND + 0.9) { hi = Math.max(hi, m.pos[q + 1]); lo = Math.min(lo, m.pos[q + 1]); }
    }
    for (const idx of [m.idx ?? m.indices]) if (idx) quads += idx.length / 6;
  }
  // the highest point is the last cell's high bed (3 + 6 + 1 = 10 eighths) plus the lip (2 eighths) over the cell floor at GROUND + 1; the lowest top is the first cell's bed
  ok(finite && quads > ROW * 8 && Math.abs(hi - (GROUND + 1 + (climb(ROW - 1) + 1 + 2) / 8)) < 1e-6 && lo >= GROUND + 1, `a row of ${ROW} ramps meshes (${quads} quads), every point finite, the track climbs to ${(hi - GROUND - 1).toFixed(3)} blocks`);
}

/* ---- 4c. the reshaped blocks and the new sounds (R173, R174) ---- */
{
  const models = amateriaModels(() => 1), badModels = Object.entries(models).filter(([, boxes]) => !boxes.every(b => b.length === 7 && b.slice(0, 6).every(v => Number.isInteger(v) && v >= 0 && v <= 16) && b[3] > b[0] && b[4] > b[1] && b[5] > b[2] && b[6].length === 6));
  ok(badModels.length === 0 && Object.keys(models).length >= 27, `${Object.keys(models).length} box models: whole sixteenths, inside the cell, six tile layers each`, badModels.map(m => m[0]).join(" "));
  const cubes = Object.keys(models).filter(k => ID[k] !== undefined && blocks[ID[k]].shape === "cube");
  ok(cubes.length === 0 && ["amt_seal", "amt_cradle", "amt_ride_lamp", "amt_hoop", "amt_flip_l", "amt_pan", "amt_orb_weight", "amt_dial_s", "amt_lever", "amt_lever_down", "amt_gong", "amt_chimes"].every(k => blocks[ID[k]].boxes.length > 1), "the cube test: no block with a model is still a cube; the machine blocks are made of several boxes", cubes.join(" "));
  ok(blocks[ID.amt_seal].collide.length === 1 && blocks[ID.amt_seal].collide[0].join() === "0,0,0,16,16,16", "a sealed door still stops a player (full-cell collision)");
  ok(["amt_ride_lamp", "amt_ride_lamp_off", "amt_gong", "amt_chimes", "amt_lever_down"].every(k => ID[k] !== undefined) && blocks[ID.amt_ride_lamp_off].light === 0 && blocks[ID.amt_ride_lamp].light > 0, "the dark lamp gives no light, the lit lamp does");
  ok(["seal", "glyph", "cradle", "hoop", "weight", "gong", "chimes"].every(u => blocks.some(b => b.ageUse === u)), "the touch uses (seal, glyph, cradle, hoop, weight, gong, chimes) each have a block");
  const table = {}, run = new Function("table", "return (name, fn, wet) => { table[name] = {fn, wet}; };");
  registerAmateriaSfx(run(table), {tone() {}, noise() {}, grains() {}, modal() {}});
  const calls = [...readFileSync(new URL("../src/game/worlds/amateria/runtime.js", import.meta.url), "utf8").matchAll(/"(am_[a-z_]+)"/g)].map(m => m[1]);
  ok(calls.length > 12 && [...new Set(calls)].every(n => table[n]), `the runtime plays ${new Set(calls).size} Amateria sounds and each one is registered`, [...new Set(calls)].filter(n => !table[n]).join(" "));
  const voice = {rand: () => 0.5, r: (a, b) => (a + b) / 2, pitch: 1};
  let voiced = 0;
  const count = {tone: 0, noise: 0, grains: 0, modal: 0}, tbl2 = {};
  registerAmateriaSfx((n, fn) => { tbl2[n] = fn; }, Object.fromEntries(Object.keys(count).map(k => [k, () => { count[k]++; }])));
  for (const fn of Object.values(tbl2)) { fn(voice); voiced++; }
  ok(voiced === Object.keys(table).length && Object.values(count).reduce((a, b) => a + b) > 40, `all ${voiced} new sounds run with the voices (${Object.values(count).reduce((a, b) => a + b)} voices in all)`);
  const planks = new Set(); for (let x = 0; x < 40; x++) for (let z = 0; z < 40; z++) planks.add(plankAt(x, z));
  ok(planks.size === 3 && plankAt(5, 5) === plankAt(5, 5), "the deck has oak, darker and paler boards, the same ones every time");
  ok(key(-3, DECK_Y + 1, 12) === "amt_gong", "the gong stands on the plaza opposite the plaque");
  let chimes = 0; for (let x = -3; x <= 3; x++) for (let z = 20; z <= 78; z++) if (key(x, DECK_Y + 2, z) === "amt_chimes") chimes++;
  ok(chimes >= 3, `${chimes} chime stands on the pier's fence`);
}

/* ---- 5. registries ---- */
ok(AGES.every(a => a.id !== "amateria") && ageById("amateria").amateria === true, "Amateria is outside the AGES array (no book id shifts) and flagged");
ok(ID.link_book_amateria !== undefined && ITEM.book_amateria !== undefined, "the linking book has a block and an item");
ok(BIOMES[AM_BIOME]?.key === "age_amateria", "the biome row has its id");
ok(allows("amateria", "music:age") && allows("amateria", "creature:gull") && !allows("amateria", "weather:system"), "the profile plays the Age theme, has gulls and no weather system");
AMATERIA_PLACES.forEach(p => ok(allows("amateria", `place:${p.id}`) && placeKinds().some(k => k.id === p.id), `Places row ${p.id} is listed and the profile allows it`));
ok(DEMOS.some(d => d.id === "amateria") && DEMOS.some(d => d.id === "amateria_cupola"), "the demos are listed");
const spotsOk = Object.entries(SPOTS).every(([name, s]) => { const surf = surfaces(Math.floor(s.x), Math.floor(s.z)); return surf.some(v => Math.abs(v.h - s.y) < 0.01); });
ok(spotsOk, "every Places spot stands on a surface at its stated height");
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
