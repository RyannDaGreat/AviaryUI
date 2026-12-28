// The launch ramp on the summit of the giant mountain (landmarks/summit.js, gliderrack.js): the plan as data, and the real summit generated
// from the seed: a deck that steps down by half blocks, headroom, trestle posts on rock, a Glider Rack with three Hang Gliders.
// Run: node tests/launchramp.mjs
import assert from "node:assert/strict";
import {blocks} from "../src/game/blocks.js";
import {createTerrain} from "../src/game/terrain.js";
import {nearestSites} from "../src/game/landmarks/sites.js";
import {MOUNTAIN_SUMMIT_Y} from "../src/game/landmarks/params.js";
import {FACE_STEP} from "../src/game/landmarks/common.js";
import {steepestFace, rampStep, launchPlan, RAMP} from "../src/game/landmarks/summit.js";
import {CS, colIndex} from "../src/game/constants.js";
import {lootFor, TABLES} from "../src/game/loot.js";
import {ITEM, items} from "../src/game/items.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("the ramp plan: steepest side, half block steps, rails, posts, rack and sign", () => {
  assert.equal(steepestFace((x, z) => -x, 0, 0), 1);
  assert.equal(steepestFace((x, z) => -x, 0, 0, [1]), 0);
  assert.throws(() => steepestFace(() => 0, 0, 0, [0, 1, 2, 3]));
  assert.deepEqual([0, 2, 3, 5, 6, 9, 12].map(rampStep), [{drop: 0, slab: false}, {drop: 0, slab: false}, {drop: 0, slab: true}, {drop: 0, slab: true}, {drop: 1, slab: false}, {drop: 1, slab: true}, {drop: 2, slab: false}]);
  const width = 2 * RAMP.halfWidth + 1;
  assert.equal(launchPlan(100, 200, 50, 1, () => 0).deck.length, RAMP.minCells * width, "over a cliff the deck is the shortest");
  assert.equal(launchPlan(100, 200, 50, 1, () => 50).deck.length, RAMP.maxCells * width, "over level rock the deck is the longest");
  const slope = launchPlan(100, 200, 90, 1, (x, z) => 90 - 0.4 * (x - 100)), cellsOf = plan => plan.deck.length / width, last = cellsOf(slope) - 1;
  assert.ok(cellsOf(slope) > RAMP.minCells && cellsOf(slope) < RAMP.maxCells, `a slope gives a deck between: ${cellsOf(slope)} cells`);
  const lastRow = 90 - rampStep(last).drop, lastRock = 90 - 0.4 * (100 + RAMP.start + last - 100);
  assert.ok(lastRow - lastRock >= RAMP.clearance && lastRow - (90 - 0.4 * (RAMP.start + last - 1)) < RAMP.clearance + 1, "it stops at the first cell with the clearance under it");
  for (let face = 0; face < 4; face++) {
    const plan = launchPlan(100, 200, 50, face, () => 0), [ux, uz] = FACE_STEP[face];
    const [rx, , rz] = plan.rack, [sx, , sz] = plan.sign;
    assert.ok(rx >= plan.rect[0] && rx <= plan.rect[2] && sx >= plan.rect[0] && sx <= plan.rect[2] && rz >= plan.rect[1] && sz <= plan.rect[3]);
    assert.notDeepEqual([rx, rz], [sx, sz]);
    assert.ok(plan.deck.every(c => !(c[0] === rx && c[2] === rz)), "the rack is not on the deck");
    assert.equal((rx - 100) * ux + (rz - 200) * uz, (sx - 100) * ux + (sz - 200) * uz, "rack and sign are side by side");
    assert.deepEqual(FACE_STEP[plan.signFace], [-ux || 0, -uz || 0], "the sign faces the dais");
    assert.equal(Math.min(...plan.deck.map(c => c[1])), 50 - rampStep(RAMP.minCells - 1).drop, "the ramp ends where the last cell is");
  }
});

test("the real summit: a deck leaves the dais on one side, steps down by half blocks, has headroom, trestles on rock, three gliders in the rack", () => {
  const gen = createTerrain("penguin"), site = nearestSites(gen.seed, 0, 0, "mountain")[0].site, columns = new Map();
  const blockAt = (x, y, z) => {
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS), key = `${cx},${cz}`;
    if (!columns.has(key)) columns.set(key, gen.generateColumn(cx, cz, []));
    const k = blocks[columns.get(key).blocks[colIndex(x - cx * CS, y, z - cz * CS)]]?.key ?? "air";
    return k.startsWith("snow_layer") ? "air" : k; // the summit snow settles on everything after the plan is drawn; a thin layer is walked over
  };
  const Y = MOUNTAIN_SUMMIT_Y, faces = [0, 1, 2, 3].filter(f => blockAt(site.x + FACE_STEP[f][0] * (RAMP.start + 1), Y, site.z + FACE_STEP[f][1] * (RAMP.start + 1)) === "oak_planks");
  assert.equal(faces.length, 1, `faces with a deck: ${faces}`);
  const face = faces[0], plan = launchPlan(site.x, site.z, Y, face, (x, z) => gen.surfaceY(Math.round(x), Math.round(z))), [ux, uz] = FACE_STEP[face], cells = plan.deck.length / (2 * RAMP.halfWidth + 1);
  const surface = i => { // height of the walking surface at cell i on the middle line (a slab is half a block)
    const x = site.x + (RAMP.start + i) * ux, z = site.z + (RAMP.start + i) * uz;
    for (let y = Y + 2; y > Y - cells; y--) { const k = blockAt(x, y, z); if (k !== "air") return k.endsWith("slab") ? y + 0.5 : y + 1; }
    throw new Error(`no deck at cell ${i}`);
  };
  let prev = Y + 1;
  assert.ok(cells >= RAMP.minCells && cells <= RAMP.maxCells);
  for (let i = 0; i < cells; i++) {
    const h = surface(i);
    assert.ok(prev - h >= 0 && prev - h <= 0.5, `cell ${i} drops ${prev - h}`);
    prev = h;
    for (let up = 1; up <= RAMP.headroom - 1; up++) assert.equal(blockAt(site.x + (RAMP.start + i) * ux, Math.floor(h) + up, site.z + (RAMP.start + i) * uz), "air", `headroom over cell ${i}`);
  }
  const endX = site.x + (RAMP.start + cells - 1) * ux, endZ = site.z + (RAMP.start + cells - 1) * uz;
  assert.ok(cells === RAMP.maxCells || prev - 1 - gen.surfaceY(endX, endZ) >= RAMP.clearance - 1, `the end of the ramp is over a drop: deck ${prev}, rock ${gen.surfaceY(endX, endZ)}`);
  for (const [x, top, z] of plan.posts) { // every trestle post is wood down to rock
    let y = top;
    while (blockAt(x, y, z) === "pine_log") y--;
    assert.ok(top - y < 400, "no endless trestle");
    assert.ok(y === top ? true : blockAt(x, y, z) !== "air", `post at ${x},${z} ends in air`);
  }
  for (const [x, z, low, high] of plan.flyway) for (let y = low; y <= high; y++) assert.equal(blockAt(x, y, z), "air", `the flyway at ${x},${y},${z}`);
  assert.equal(plan.flyway.length, RAMP.flyway * (2 * RAMP.flywayHalf + 1));
  const [rx, ry, rz] = plan.rack;
  assert.equal(blockAt(rx, ry, rz), "glider_rack");
  assert.equal(blockAt(rx, ry - 1, rz), "polished", "the rack stands on summit stone");
  const slots = lootFor(gen.seed, rx, ry, rz, "glider_rack").filter(Boolean);
  assert.deepEqual(slots.map(s => items[s.id].key), ["hang_glider", "hang_glider", "hang_glider"]);
  assert.ok(TABLES.glider_rack && ITEM.hang_glider > 0);
  assert.equal(blockAt(plan.rails[0][0], plan.rails[0][1], plan.rails[0][2]), "fence");
  console.log(`    ramp faces ${["north", "east", "south", "west"][face]}, ${cells} cells long, summit ${site.name} at ${site.x}, ${site.z}`);
});

console.log(`${passed} tests passed`);
