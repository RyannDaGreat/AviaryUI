// Assembly sweep without a browser (physics 2.3.3): a moving assembly stops or slides at the terrain and at other swept assemblies instead of passing through;
// a real sky island drifting into a mountain stops with no overlap; the cost of the sweep per step is measured.
// Run: node tests/assembly_sweep.mjs
import assert from "node:assert/strict";
import {Assembly, gridFromBlocks} from "../src/game/assembly/assembly.js";
import {overlapCount, shellCells, terrainHits, TOUCH} from "../src/game/assembly/sweep.js";
import {buildIsland} from "../src/game/skyisland/island.js";
import {ID} from "../src/game/blocks.js";

const DT = 0.05;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/**
 * A world for the sweep: a height field `heightAt(x, z)` (stone up to and including that y), every column loaded; `column(cx, cz)` reports the column's top.
 * Also a manager stand-in holding the assemblies.
 */
function scene(heightAt) {
  const tops = new Map();
  const world = {
    getBlock: (x, y, z) => y <= heightAt(x, z) ? ID.stone : 0,
    column: (cx, cz) => {
      const key = `${cx},${cz}`;
      if (!tops.has(key)) {
        let top = -Infinity;
        for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) top = Math.max(top, heightAt(cx * 16 + x, cz * 16 + z));
        tops.set(key, {ready: true, top});
      }
      return tops.get(key);
    },
  };
  const manager = {world, list: []};
  const add = asm => { asm.manager = manager; manager.list.push(asm); return asm; };
  return {world, manager, add};
}
/** A box of plank cells w x h x d as an assembly at pos. */
function crate(pos, [w, h, d], kind = "contraption") {
  const cells = [];
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) cells.push([x, y, z, ID.oak_planks]);
  return new Assembly({grid: gridFromBlocks(cells, [0, 0, 0]), pos, kind});
}

test("shell: a 3 x 3 x 3 cube has 26 shell cells (the middle is enclosed)", () => {
  assert.equal(shellCells(crate([0, 0, 0], [3, 3, 3]).grid).length / 4, 26);
});

test("a crate moving down onto flat ground stops on it, no overlap", () => {
  const {world, add} = scene(() => 49);
  const asm = add(crate([10, 60, 10], [3, 2, 3]));
  asm.setMotion({vel: [0, -4, 0]});
  for (let i = 0; i < 100; i++) asm.step(DT);
  assert.equal(overlapCount(asm, world, [], Infinity), 0);
  assert.ok(asm.pos[1] >= 50 - TOUCH && asm.pos[1] < 50.25, `rests at y ${asm.pos[1]}`);
  assert.equal(asm.vel[1], 0, "the blocked axis stops");
});

test("a crate moving down and sideways into a slope slides along it (the free axis keeps moving)", () => {
  const {world, add} = scene((x) => x >= 20 ? 70 : 49); // a cliff wall east of x = 20
  const asm = add(crate([14, 52, 10], [3, 2, 3]));
  asm.setMotion({vel: [3, 0, 2]});
  for (let i = 0; i < 60; i++) asm.step(DT);
  assert.equal(overlapCount(asm, world, [], Infinity), 0);
  assert.ok(asm.pos[0] <= 17 + TOUCH && asm.pos[0] > 16.5, `stopped at the wall, x ${asm.pos[0]}`);
  assert.ok(asm.pos[2] > 15, `slid along it, z ${asm.pos[2]}`);
});

test("two swept assemblies do not pass through each other", () => {
  const {world, manager, add} = scene(() => 0);
  const a = add(crate([0, 60, 0], [3, 3, 3])), b = add(crate([10, 60, 0], [3, 3, 3]));
  a.setMotion({vel: [5, 0, 0]});
  for (let i = 0; i < 60; i++) { a.step(DT); b.step(DT); }
  assert.equal(overlapCount(a, world, manager.list, Infinity), 0);
  assert.ok(a.pos[0] <= 7 + TOUCH && a.pos[0] > 6.5, `a stopped at b, x ${a.pos[0]}`);
});

test("an assembly built into the ground may move out (not stuck forever), not deeper", () => {
  const {world, add} = scene(() => 49);
  const asm = add(crate([10, 49, 10], [3, 2, 3])); // bottom row inside the ground
  asm.setMotion({vel: [0, -2, 0]});
  asm.step(DT);
  assert.equal(asm.pos[1], 49, "deeper is refused");
  asm.setMotion({vel: [0, 2, 0]});
  for (let i = 0; i < 20; i++) asm.step(DT);
  assert.ok(asm.pos[1] > 50, `rose out, y ${asm.pos[1]}`);
});

/** A big sky island site (layout.js shape) with one chain. */
const SITE = {key: "t", seed: 12345, big: true, radius: 30, pos: [0, 120, 0], chains: [{angle: 0, climb: true, attach: [31, 0.8, 0], anchor: {x: 120, y: 60, z: 0}}]};

test("a real big island drifting into a mountain stops at it with no overlap; the cost of the sweep is measured", () => {
  const built = buildIsland(SITE);
  // a mountain whose slope rises to the east: at x = 60 it is at y 60, rising 1 per block, so the island's underside meets it around x 40..60
  const {world, add} = scene(x => Math.min(200, 60 + Math.max(0, x - 60)));
  const asm = add(new Assembly({grid: built.grid, pos: [0, 120, 0], kind: "skyisland"}));
  const shell = asm.shellCells().length / 4;
  asm.setMotion({vel: [4, 0, 0]});
  let free = 0, freeTime = 0, near = 0, nearTime = 0;
  for (let i = 0; i < 1500; i++) {
    const t0 = performance.now();
    asm.step(DT);
    const ms = performance.now() - t0;
    if (asm.pos[0] < 20) { free++; freeTime += ms; } else { near++; nearTime += ms; }
    if (asm.vel[0] === 0) break;
  }
  assert.equal(asm.vel[0], 0, "it was stopped");
  assert.equal(terrainHits(asm, world, Infinity), 0, "no overlap at the end");
  console.log(`   island: ${built.grid.count} blocks, ${shell} shell cells; stopped at x ${asm.pos[0].toFixed(2)}`);
  console.log(`   step cost: far from the ground ${(freeTime / free).toFixed(3)} ms (${free} steps), near it ${(nearTime / near).toFixed(3)} ms (${near} steps)`);
  // contact: a few more steps pushing into it stay out and stay cheap enough
  asm.setMotion({vel: [4, 0, 0]});
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) asm.step(DT);
  const contact = (performance.now() - t0) / 20;
  console.log(`   step cost while pushing into the slope: ${contact.toFixed(3)} ms`);
  assert.equal(terrainHits(asm, world, Infinity), 0);
});

console.log(`${passed} assembly sweep tests passed`);
