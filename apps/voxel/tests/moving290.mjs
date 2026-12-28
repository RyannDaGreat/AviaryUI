// Moving structures (owner msg 290), no browser: blasts and shots reach the blocks of assemblies; the own-frame attribute of an assembly mesh.
// Run: node tests/moving290.mjs
import assert from "node:assert/strict";
import {Assembly, gridFromBlocks} from "../src/game/assembly/assembly.js";
import {blastBreaks, blastAssemblies, rayShot} from "../src/game/assembly/damage.js";
import {ownPositions} from "../src/game/assembly/meshing.js";
import {ID} from "../src/game/blocks.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** A plank wall 6 wide, 4 high, 1 deep with its corner at `pos`. */
const wall = pos => {
  const cells = [];
  for (let x = 0; x < 6; x++) for (let y = 0; y < 4; y++) cells.push([x, y, 0, ID.oak_planks]);
  return new Assembly({grid: gridFromBlocks(cells, [0, 0, 0]), pos, kind: "contraption"});
};
const gameWith = asms => ({world: {raycast: () => null}, assemblies: {list: asms}, dropped: 0, dropBlock() { this.dropped++; }, containers: new Map(), drops: {spawn() {}}});

test("blastBreaks: soft and near goes, hard stays, a low roll on the rim spares", () => {
  assert.equal(blastBreaks(1.5, 1, 4, 0.5), true);
  assert.equal(blastBreaks(6, 1, 4, 0.5), false);
  assert.equal(blastBreaks(1.5, 3.9, 4, 0.1), false);
  assert.equal(blastBreaks(1.5, 5, 4, 0.9), false);
});

test("a blast breaks blocks of an assembly near it, not far from it", () => {
  const asm = wall([100, 70, 100]);
  const before = asm.grid.count;
  assert.equal(before, 24);
  assert.equal(blastAssemblies(gameWith([asm]), 500, 70, 500, 3, 0), 0);
  assert.equal(asm.grid.count, before);
  const broken = blastAssemblies(gameWith([asm]), 103, 72, 100.5, 2, 0);
  assert.ok(broken > 4, `broken ${broken}`);
  assert.equal(asm.grid.count, before - broken);
});

test("a blast finds blocks of a moved and turned assembly (local frame)", () => {
  const asm = wall([0, 0, 0]);
  asm.setPose([200, 50, 200], [0, Math.SQRT1_2, 0, Math.SQRT1_2]); // a quarter turn: the wall now runs along z
  const centre = asm.toWorld([3, 2, 0.5]);
  assert.ok(blastAssemblies(gameWith([asm]), ...centre, 2, 0) > 4);
});

test("rayShot hits an assembly wall before the world, with a world-space normal", () => {
  const asm = wall([10, 60, 10]);
  const game = gameWith([asm]);
  game.world.raycast = () => ({t: 50, id: ID.stone, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0});
  const hit = rayShot(game, [13, 62, 20], [0, 0, -1], 40);
  assert.ok(hit && hit.asm === asm, "hit the wall");
  assert.ok(Math.abs(hit.t - 9) < 1e-6, `t ${hit?.t}`);
  assert.deepEqual([hit.nx, hit.ny, hit.nz].map(Math.round), [0, 0, 1]);
  assert.equal(rayShot(game, [13, 62, 20], [0, 0, 1], 40).id, ID.stone, "pointing away: the world is nearer");
});

test("ownPositions: column offset added, w is 0", () => {
  assert.deepEqual([...ownPositions(new Float32Array([1, 2, 3, 4, 5, 6]), [16, -1, 32])], [17, 1, 35, 0, 20, 4, 38, 0]);
});

console.log(`${passed} passed`);
