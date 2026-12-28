// Joined blocks (shapes/joined.js, shapes/fixtures.js): the shape of a pipe or cactus for every pattern of joined neighbours, the Greatbough sap circuit as one
// connected run of pipes, every cactus of many seeds attached to its trunk, and the fixture blocks in the real registry (same ids, no new tile layer, boxes inside
// the cell, parts resolved to layers).
// Run: node tests/shapes_joined.mjs     Exit code 1 on any failure.
import assert from "node:assert/strict";
import {joinedBoxes, supportSide, orient, joinsGroup, JOIN_DIRS, JOIN_STYLES} from "../src/game/shapes/joined.js";
import {turnY} from "../src/game/shapes/fixtures.js";
import {blocks, ID, TILES} from "../src/game/blocks.js";
import {shapeBoxes} from "../src/game/shapes/runtime.js";
import {sapPlan, cellsBetween, connectRun} from "../src/game/ages/gen/boughShapes.js";
import {buildTree} from "../src/game/nature/trees.js";

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("ok  ", name); };
const arms = (...dirs) => [0, 1, 2, 3, 4, 5].map(d => dirs.includes(d));
const PX = 0, NX = 1, PY = 2, NY = 3, PZ = 4, NZ = 5;
const parts = boxes => boxes.map(b => b[6]).join("");

// ---------- one pipe, every pattern of neighbours (by the number of arms and their directions) ----------
ok("no arm: a bare coupling", () => assert.deepEqual(joinedBoxes("pipe", arms()), [[4, 4, 4, 12, 12, 12, "f"]]));
ok("one arm: coupling and an arm out to the cell edge", () => assert.deepEqual(joinedBoxes("pipe", arms(PX)), [[4, 4, 4, 12, 12, 12, "f"], [8, 5, 5, 16, 11, 11, "p"]]));
ok("one arm each of the six directions reaches its edge", () => {
  for (let d = 0; d < 6; d++) {
    const edge = joinedBoxes("pipe", arms(d)).at(-1), axis = d >> 1, positive = (d & 1) === 0;
    assert.equal(positive ? edge[axis + 3] : edge[axis], positive ? 16 : 0, `direction ${d}`);
  }
});
ok("straight run along each axis: one bar through the cell and a collar", () => {
  for (const [a, b] of [[PX, NX], [PY, NY], [PZ, NZ]]) {
    const boxes = joinedBoxes("pipe", arms(a, b)), axis = a >> 1;
    assert.equal(boxes.length, 2); assert.equal(parts(boxes), "pf");
    assert.equal(boxes[0][axis], 0); assert.equal(boxes[0][axis + 3], 16);
  }
});
ok("elbows (all twelve pairs of perpendicular arms): coupling and two arms", () => {
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) if ((a >> 1) !== (b >> 1)) assert.equal(joinedBoxes("pipe", arms(a, b)).length, 3, `${a},${b}`);
});
ok("tee and cross: coupling and one arm per joined side", () => {
  assert.equal(joinedBoxes("pipe", arms(PX, NX, PZ)).length, 4);
  assert.equal(joinedBoxes("pipe", arms(PX, NX, PZ, NZ)).length, 5);
  assert.equal(joinedBoxes("pipe", arms(0, 1, 2, 3, 4, 5)).length, 7);
});
ok("a strap goes to the support on a pipe with at most two arms, never into an arm", () => {
  assert.deepEqual(joinedBoxes("pipe", arms(), {support: NX}).at(-1), [0, 6, 6, 5, 10, 10, "f"]);
  assert.deepEqual(joinedBoxes("pipe", arms(PX, NX), {support: NY}).at(-1), [6, 0, 6, 10, 5, 10, "f"]);
  assert.equal(joinedBoxes("pipe", arms(PX, NX, PZ), {support: NY}).length, 4, "three arms: no strap");
  assert.equal(joinedBoxes("pipe", arms(PX), {support: PX}).length, 2, "support is the arm: no strap");
});
ok("every box of every style and pattern lies inside the cell and has volume", () => {
  for (let mask = 0; mask < 64; mask++) for (const style of Object.keys(JOIN_STYLES)) for (let support = -1; support < 6; support++) {
    const a = [0, 1, 2, 3, 4, 5].map(i => (mask >> i & 1) === 1);
    for (const b of joinedBoxes(style, a, {state: mask & 1, support})) {
      for (let i = 0; i < 3; i++) { assert.ok(b[i] >= 0 && b[i + 3] <= 16, `${style} ${mask} ${support}: ${b}`); assert.ok(b[i + 3] > b[i], `${style} ${mask} ${support}: empty ${b}`); }
      assert.ok("pfgm".includes(b[6]), `part ${b[6]}`);
    }
  }
});
ok("two joined pipes meet: the arm of one ends where the next starts", () => {
  const left = joinedBoxes("pipe", arms(PX)).at(-1), right = joinedBoxes("pipe", arms(NX)).at(-1);
  assert.equal(left[3], 16); assert.equal(right[0], 0);
  assert.deepEqual(left.slice(1, 3), right.slice(1, 3)); assert.deepEqual(left.slice(4, 6), right.slice(4, 6));
});
ok("supportSide: pipes clip to a wall first, lamps stand on the floor first, panels lie on the ceiling first, cacti root in the ground", () => {
  const solid = [false, true, true, true, false, false], none = arms();
  assert.equal(supportSide("pipe", none, solid), NX); assert.equal(supportSide("lamp", none, solid), NY); assert.equal(supportSide("panel", none, solid), PY);
  assert.equal(supportSide("lever", none, arms()), NY, "nothing to lie on: floor");
  assert.equal(supportSide("pipe", none, arms()), -1);
  assert.equal(supportSide("cactus", none, solid), NY, "a cactus next to a wall still roots in the ground");
  assert.equal(supportSide("cactus", none, [false, true, false, false, false, false]), -1, "no ground below: no root");
});
ok("orient: the floor of a model turns to each side", () => {
  const foot = [[3, 0, 3, 13, 2, 13, "f"]];
  assert.deepEqual(orient(foot, NY), foot); assert.deepEqual(orient(foot, PY), [[3, 14, 3, 13, 16, 13, "f"]]);
  assert.deepEqual(orient(foot, NX), [[0, 3, 3, 2, 13, 13, "f"]]); assert.deepEqual(orient(foot, PX), [[14, 3, 3, 16, 13, 13, "f"]]);
  assert.deepEqual(orient(foot, NZ), [[3, 3, 0, 13, 13, 2, "f"]]); assert.deepEqual(orient(foot, PZ), [[3, 3, 14, 13, 13, 16, "f"]]);
});
ok("turnY: four quarter turns are the identity", () => { const b = [1, 2, 3, 5, 9, 7, "x"]; assert.deepEqual(turnY(b, 4), b); assert.deepEqual(turnY(turnY(b, 1), 3), b); });
ok("joinsGroup by group", () => {
  const sap = {joined: {group: "sap", links: ["sap", "lamp"]}}, lamp = {joined: {group: "lamp", links: ["sap"]}}, brine = {joined: {group: "brine", links: ["brine"]}};
  assert.ok(joinsGroup(sap, sap) && joinsGroup(sap, lamp) && joinsGroup(lamp, sap)); assert.ok(!joinsGroup(sap, brine) && !joinsGroup(sap, null) && !joinsGroup(sap, {}));
});

// ---------- cactus ----------
ok("cactus: a trunk is one bar, an arm that turns up is an elbow, and the bottom is rooted", () => {
  assert.deepEqual(joinedBoxes("cactus", arms(PY, NY)), [[3, 0, 3, 13, 16, 13, "p"]]);
  assert.equal(joinedBoxes("cactus", arms(NX, PY)).length, 3);
  assert.deepEqual(joinedBoxes("cactus", arms(PY), {support: NY}).at(-1), [3, 0, 3, 13, 3, 13, "p"]);
});

/** Pure function. A seeded random function (mulberry32). */
const seeded = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
ok("every cactus of 3 seeds (900 cacti) is one piece: every spikepost is attached to the trunk, and each arm meets the one it joins", () => {
  let posts = 0, withArms = 0;
  for (const seed of [1, 2, 3]) {
    const rnd = seeded(seed);
    for (let k = 0; k < 300; k++) {
      const cells = buildTree("cactus", rnd).filter(c => c[3] === ID.spikepost), key = ([x, y, z]) => `${x},${y},${z}`, set = new Map(cells.map(c => [key(c), c]));
      if (!cells.length) continue;
      const at = (x, y, z) => set.has(`${x},${y},${z}`) ? ID.spikepost : 0;
      // flood fill from the root cell (0, 0, 0)
      const seen = new Set([key([0, 0, 0])]), todo = [[0, 0, 0]];
      assert.ok(set.has(key([0, 0, 0])), "the cactus has a root cell");
      while (todo.length) { const [x, y, z] = todo.pop(); for (const [dx, dy, dz] of JOIN_DIRS) if (set.has(key([x + dx, y + dy, z + dz])) && !seen.has(key([x + dx, y + dy, z + dz]))) { seen.add(key([x + dx, y + dy, z + dz])); todo.push([x + dx, y + dy, z + dz]); } }
      assert.equal(seen.size, set.size, `seed ${seed} cactus ${k}: ${set.size - seen.size} cells are not attached to the trunk`);
      // each cell's boxes: an arm toward a neighbour reaches the cell edge, and the neighbour has the matching arm
      for (const [x, y, z] of cells) {
        const here = shapeBoxes(blocks[ID.spikepost], (dx, dy, dz) => at(x + dx, y + dy, z + dz)).visual;
        posts++;
        JOIN_DIRS.forEach(([dx, dy, dz], d) => {
          if (!set.has(key([x + dx, y + dy, z + dz]))) return;
          withArms++;
          const axis = d >> 1, reaches = here.some(b => ((d & 1) === 0 ? b[axis + 3] === 16 : b[axis] === 0));
          assert.ok(reaches, `cell ${x},${y},${z} has no arm toward direction ${d}`);
        });
      }
    }
  }
  console.log(`      ${posts} spikepost cells, ${withArms} joined sides, all attached`);
});

// ---------- the registry ----------
const FIXTURE_KEYS = ["sap_dim", "sap_lit", "sap_wheel_a", "sap_wheel_b", "brine_dim", "brine_lit", "brass_pipe", "brass_pipe_hot", "steam_lamp_on", "steam_lamp_off", "lever_on", "lever_off", "release_wheel", "salt_valve_shut", "salt_valve_open", "lim_fluoro", "spikepost"];
ok("fixtures keep their key and ageUse and gain a shape", () => {
  for (const key of FIXTURE_KEYS) { const d = blocks[ID[key]]; assert.equal(d.key, key); assert.equal(d.dyn, "joined", key); assert.equal(d.opaque, false, key); assert.ok(d.joined.parts.p.length === 6, key); }
  assert.equal(blocks[ID.sap_wheel_a].ageUse, "sapwheel"); assert.equal(blocks[ID.lever_on].ageUse, "lever"); assert.equal(blocks[ID.steam_lamp_on].light, 12); assert.equal(blocks[ID.spikepost].damage, 1);
});
ok("lit and dim sap channels are the same shape on different tiles", () => {
  const row = (dx, dy, dz) => (dy === 0 && dz === 0 && dx !== 0 ? ID.sap_dim : 0), lit = shapeBoxes(blocks[ID.sap_lit], row).visual, dim = shapeBoxes(blocks[ID.sap_dim], row).visual;
  assert.equal(lit.length, dim.length); assert.notDeepEqual(lit[0][6], dim[0][6], "the bar is drawn with the lit tile"); assert.deepEqual(lit[1][6], dim[1][6], "the collar is the same");
});
ok("no fixture uses a tile that is not in the tile list", () => {
  for (const key of FIXTURE_KEYS) for (const layers of Object.values(blocks[ID[key]].joined.parts)) for (const l of layers) assert.ok(l >= 0 && l < TILES.length, `${key} ${l}`);
});
ok("a pipe is thin: you can walk past it (no collision box wider than 8 of 16 on a straight run)", () => {
  const col = shapeBoxes(blocks[ID.sap_dim], (dx, dy, dz) => (dy === 0 && dz === 0 && dx !== 0 ? ID.sap_dim : 0)).collide;
  for (const b of col) assert.ok(b[5] - b[2] <= 8 && b[4] - b[1] <= 8, String(b));
});

// ---------- the Greatbough sap circuit ----------
ok("cellsBetween walks face to face, sideways before up", () => {
  assert.deepEqual(cellsBetween([0, 5, 0], [0, 5, 3]), [[0, 5, 1], [0, 5, 2]]);
  assert.deepEqual(cellsBetween([0, 5, 0], [0, 7, 0]), [[0, 6, 0]]);
  assert.deepEqual(cellsBetween([0, 5, 0], [0, 5, 1]), []);
  const hop = cellsBetween([-8, 51, 4], [-9, 49, 3]);
  assert.deepEqual(hop.map(c => c[1]), [51, 51, 50], "comes down at the far column, after the sideways steps");
});
ok("connectRun makes a run of face-adjacent cells", () => {
  const run = connectRun([[0, 5, 0], [1, 5, 1]], null, null);
  assert.equal(run.length, 3);
});
ok("the sap circuit is one connected network of pipes, wheels and lamps", () => {
  const plan = sapPlan(), key = c => c.join(","), cells = new Map();
  for (const seg of Object.values(plan.segments)) for (const c of seg) cells.set(key(c), c);
  for (const w of plan.wheels) cells.set(key(w), w);
  for (const l of Object.values(plan.lamps)) cells.set(key(l), l);
  const start = cells.values().next().value, seen = new Set([key(start)]), todo = [start];
  while (todo.length) { const [x, y, z] = todo.pop(); for (const [dx, dy, dz] of JOIN_DIRS) { const nb = [x + dx, y + dy, z + dz], k = key(nb); if (cells.has(k) && !seen.has(k)) { seen.add(k); todo.push(nb); } } }
  assert.equal(seen.size, cells.size, `${cells.size - seen.size} of ${cells.size} cells are cut off from the rest`);
});
ok("no sap cell is in two segments, and no cell of one is a wheel or a lamp", () => {
  const plan = sapPlan(), seen = new Map();
  for (const [id, seg] of Object.entries(plan.segments)) for (const c of seg) { const k = c.join(","); assert.ok(!seen.has(k), `${k} in ${seen.get(k)} and ${id}`); seen.set(k, id); }
  for (const c of [...plan.wheels, ...Object.values(plan.lamps)]) assert.ok(!seen.has(c.join(",")), `${c} is a part and a pipe`);
});

console.log(`${n} passed`);
