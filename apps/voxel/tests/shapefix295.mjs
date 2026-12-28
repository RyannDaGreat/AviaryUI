// shapefix295 guard: a block that the shape waves turned from a cube into a joined block or a box model must still make sense where a structure uses it.
// (a) a mass of converted light blocks (lamps, lanterns that were a cube of light) must be drawn as one lit mass, not as a glob of lamp models;
// (b) leg columns (thin converted posts) that hold up a seat or top without touching it or each other.
// Checks run through the real shape system (shapeBoxes on the real registry) on structures built from a fixed seed. A failure names the structure and the block.
// Run: node tests/shapefix295.mjs     Exit code 1 on any failure.
import assert from "node:assert/strict";
import {blocks, ID} from "../src/game/blocks.js";
import {shapeBoxes} from "../src/game/shapes/runtime.js";
import {CohWorld} from "./coherence/world.mjs";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {CS, flatHeight} from "../src/game/constants.js";
import {TRAITS, masses, legColumns, fillOf} from "./shapefix/detect.mjs";

/** Structures built on a fixed seed: name and the request that makes it (a Places or demo request). */
const SEED = "penguin";
const STRUCTURES = [
  {name: "giants hall", req: {kind: "giantland", x: 3000, z: 3000}},
  {name: "funfair space", req: {kind: "funfair", x: 260, z: 340, theme: "space"}},
  {name: "castle", req: {kind: "castle", x: 0, z: 440}},
  {name: "library", req: {kind: "library", x: 120, z: -300}},
];
/** Allowed findings: "structure|block|pattern" to the written reason. Empty on purpose: add a row only with a reason a reader can check. */
const ALLOW = {};
/** A cell counts as drawn solid when its boxes cover this share of the cell. */
const MASS_DRAWN = 0.9;

let n = 0, failed = 0;
const ok = (name, fn) => { try { fn(); n++; console.log("ok  ", name); } catch (e) { failed++; console.log("FAIL", name, "\n    ", e.message); } };

/** Query. Share of its cell that the real shape of the block at (x, y, z) covers, with its real neighbours. */
const drawnFill = (world, x, y, z) => fillOf(shapeBoxes(blocks[world.getBlock(x, y, z)], (dx, dy, dz) => world.getBlock(x + dx, y + dy, z + dz)).visual).fill;

/** A tiny world from a cell map. */
const tiny = cells => ({getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0});
const cube = (key, x0, y0, z0, x1, y1, z1) => { const m = new Map(); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) m.set(`${x},${y},${z}`, ID[key]); return m; };

ok("a 3 x 3 x 3 mass of ember lamps is drawn solid in every cell; a pair or a lone lamp stays a lamp", () => {
  const w = tiny(cube("emberlamp", 0, 0, 0, 2, 2, 2));
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) assert.ok(drawnFill(w, x, y, z) > MASS_DRAWN, `cell ${x},${y},${z}`);
  assert.ok(drawnFill(tiny(cube("emberlamp", 0, 0, 0, 1, 0, 0)), 0, 0, 0) < 0.3, "a pair stays two lamps");
  assert.ok(drawnFill(tiny(cube("emberlamp", 0, 0, 0, 0, 0, 0)), 0, 0, 0) < 0.3, "a lone lamp stays a lamp");
});
ok("a row of three moon lamps is a bar of light, its ends and a pair of lamps are not", () => {
  const w = tiny(cube("moonlamp", 0, 0, 0, 2, 0, 0));
  assert.ok(drawnFill(w, 1, 0, 0) > MASS_DRAWN && drawnFill(w, 0, 0, 0) < 0.3);
});
ok("pillars side by side are one wall: each grows toward its neighbour", () => {
  const w = tiny(cube("pillar", 0, 0, 0, 1, 2, 1)), boxes = shapeBoxes(blocks[ID.pillar], (dx, dy, dz) => w.getBlock(0 + dx, 1 + dy, 0 + dz)).visual;
  assert.ok(boxes.some(b => b[3] === 16), "a box reaches the +x face");
  assert.ok(boxes.some(b => b[5] === 16), "a box reaches the +z face");
  assert.ok(!boxes.some(b => b[0] === 0), "nothing reaches the -x face (no neighbour there)");
});
ok("a lone pillar under a seat is still a post (no sideways growth)", () => {
  const boxes = shapeBoxes(blocks[ID.pillar], () => 0).visual;
  assert.ok(boxes.every(b => b[0] >= 1 && b[3] <= 15 && b[2] >= 1 && b[5] <= 15));
});

for (const s of STRUCTURES) ok(`structure ${s.name}: no glob of lamps, no loose legs`, () => {
  const world = new CohWorld(SEED, [s.req]), plan = forcedPlan(world.terrain, s.req);
  assert.ok(plan, `${s.name}: no plan`);
  const r = plan.rect, placed = [];
  for (let cz = r[1] >> 4; cz <= r[3] >> 4; cz++) for (let cx = r[0] >> 4; cx <= r[2] >> 4; cx++) {
    const surf = world.surface(cx, cz), h = flatHeight(surf);
    for (let i = 0; i < CS * CS * h; i++) { const id = surf[i]; if (id && TRAITS.has(id)) placed.push({x: cx * CS + (i % CS), y: Math.floor(i / (CS * CS)), z: cz * CS + (Math.floor(i / CS) % CS), id}); }
  }
  const bad = [];
  for (const m of masses(placed).filter(m => m.pattern === "glob")) {
    const cells = placed.filter(c => TRAITS.get(c.id).key === m.key && c.x >= m.at[0] && c.x < m.at[0] + m.box[0] && c.y >= m.at[1] && c.y < m.at[1] + m.box[1] && c.z >= m.at[2] && c.z < m.at[2] + m.box[2]);
    const lamps = cells.filter(c => drawnFill(world, c.x, c.y, c.z) <= MASS_DRAWN).length;
    if (lamps > cells.length / 2) bad.push(`${s.name}|${m.key}|glob: ${lamps} of ${m.cells} cells are lamp models in a mass at ${m.at}`);
  }
  for (const l of legColumns(placed, (x, y, z) => world.getBlock(x, y, z))) bad.push(`${s.name}|${l.key}|legs: ${l.legs} separate leg columns under one top at ${l.at}`);
  const unexplained = bad.filter(b => !ALLOW[b.split(": ")[0]]);
  assert.equal(unexplained.length, 0, unexplained.join("\n     "));
});
console.log(failed ? `${failed} FAILED, ${n} passed` : `${n} tests passed`);
process.exit(failed ? 1 : 0);
