// Formation tests (node): the piece ladder, stacks and columns, the generator on a small grid, and generated worlds (every stack held by rock, lengths vary).
// Run: node tests/formations.mjs
import assert from "node:assert/strict";
import {formationPieces, columnPieces, maxRoot, pieceList, pieceKey} from "../src/game/formations/shapes.js";
import {growSpike, growCluster, columnContext} from "../src/game/formations/gen.js";
import {icicleReach} from "../src/game/formations/frost.js";
import {blocks, ID} from "../src/game/blocks.js";
import {createTerrain} from "../src/game/terrain.js";
import {CS, LEGACY_H as H, colIndex} from "../src/game/constants.js";
import {Sim} from "../src/game/sim.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const fmt = pieces => pieces.map(([r, t]) => `${r}-${t}`).join(",");

test("pieces: stacks narrow to a point and every piece exists as a block", () => {
  assert.equal(fmt(formationPieces(4, 12)), "12-10,10-8,8-4,4-0");
  assert.equal(fmt(formationPieces(2, 4)), "4-2,2-0");
  assert.equal(fmt(formationPieces(1, 4)), "4-0");
  assert.equal(maxRoot(1), 4); assert.equal(maxRoot(6), 16);
  for (const len of [1, 2, 3, 5, 9]) for (const root of [4, 8, 12, 16]) {
    const pieces = formationPieces(len, Math.min(root, maxRoot(len)));
    assert.equal(pieces.length, len);
    assert.equal(pieces.at(-1)[1], 0, "a stack ends in a point");
    pieces.forEach(([r, t], i) => { assert.ok(ID[pieceKey("stalac", r, t)] > 0, `no block ${r}-${t}`); if (i) assert.equal(pieces[i - 1][1], r, "pieces join at one width"); });
  }
  assert.equal(pieceList().length, 22);
});

test("columns: ceiling and floor pieces meet at one width", () => {
  for (const gap of [2, 3, 4, 5, 8]) {
    const cells = columnPieces(gap, 8);
    assert.equal(cells.length, gap);
    const widths = cells.map(p => p.rise ? [p.tip, p.root] : [p.root, p.tip]); // [top, bottom] of each cell
    assert.equal(widths[0][0], 16); assert.equal(widths.at(-1)[1], 16);
    widths.forEach((w, i) => { if (i) assert.equal(widths[i - 1][1], w[0]); });
  }
});

/** A grid world for the generator: stone above y = 20 and below y = 3, air between. */
function grid() {
  const out = new Uint16Array(CS * H * CS);
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) for (let y = 0; y < H; y++) out[colIndex(x, y, z)] = y >= 20 || y < 3 ? ID.stone : 0;
  return {out, ctx: columnContext(out, colIndex, CS, H)};
}
/** Command. A seeded float source. */
const seeded = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

test("generator: a spike hangs from rock, stops at the floor, and a refused cell grows nothing", () => {
  const {out, ctx} = grid();
  assert.equal(growSpike(ctx, 5, 19, 5, {material: "stone", down: true, length: 4}), 4);
  assert.equal(blocks[out[colIndex(5, 19, 5)]].chain, "stalac"); assert.equal(out[colIndex(5, 15, 5)], 0);
  assert.equal(growSpike(ctx, 5, 10, 5, {material: "stone", down: true, length: 4}), 0, "nothing to hang from");
  assert.equal(growSpike(ctx, 9, 4, 9, {material: "ice", down: false, length: 20}) <= 9, true, "length capped");
  assert.equal(growSpike(ctx, 5, 19, 5, {material: "stone", down: true, length: 4}), 0, "the cell is taken");
});

test("generator: clusters never float and never leave the column", () => {
  const {out, ctx} = grid();
  const rnd = seeded(7);
  for (let i = 0; i < 200; i++) growCluster(ctx, 1 + Math.floor(rnd() * 14), 19, 1 + Math.floor(rnd() * 14), {material: i % 2 ? "ice" : "stone", down: true, length: 1 + Math.floor(rnd() * 8), rnd, wet: i % 3 === 0});
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) for (let y = 3; y < 20; y++) {
    const d = blocks[out[colIndex(x, y, z)]];
    if (!d.formation) continue;
    const root = d.shape === "taper_down" ? blocks[out[colIndex(x, y + 1, z)]] : blocks[out[colIndex(x, y - 1, z)]];
    assert.ok(root.chain === d.chain || (root.solid && root.opaque), `${d.key} at ${x},${y},${z} holds on to ${root.key}`);
  }
});

test("frost: icicle reach follows the snow and the host", () => {
  assert.equal(icicleReach(false, 1), 3); assert.equal(icicleReach(true, 1), 7); assert.equal(icicleReach(true, 0.2), 1); assert.equal(icicleReach(false, 0), 1);
});

test("worlds: every generated stack is held by rock, and lengths from 1 to 6 or more appear", () => {
  const terrain = createTerrain("penguin"), lens = new Set();
  let orphans = 0, pieces = 0;
  for (let cz = -3; cz < 3; cz++) for (let cx = -3; cx < 3; cx++) {
    const col = terrain.generateColumn(cx, cz), b = col.blocks ?? col, at = (x, y, z) => b[(y * CS + z) * CS + x];
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) for (let y = 2; y < H - 2; y++) {
      const d = blocks[at(x, y, z)];
      if (!d.formation) continue;
      pieces++;
      const dir = d.shape === "taper_down" ? 1 : -1, root = blocks[at(x, y + dir, z)];
      if (root.chain === d.chain) continue;
      if (!(root.solid && root.opaque)) orphans++;
      let n = 1; while (blocks[at(x, y - dir * n, z)]?.chain === d.chain) n++;
      lens.add(n);
    }
  }
  assert.ok(pieces > 100, `only ${pieces} pieces`);
  assert.equal(orphans, 0);
  assert.ok(lens.size >= 5 && Math.max(...lens) >= 6, `lengths ${[...lens].sort((a, b) => a - b)}`);
});

test("glow is special: stone formations neither shine, sparkle nor emit light (ice ones keep their glint)", () => {
  const stone = blocks.filter(b => b?.formation === "stone"), ice = blocks.filter(b => b?.formation === "ice");
  assert.ok(stone.length > 20);
  assert.deepEqual(stone.filter(b => b.shiny || b.light).map(b => b.name), []);
  assert.ok(ice.length > 20 && ice.every(b => b.shiny));
});

test("sim: when a piece of a stack breaks, every piece below it (or above a stalagmite piece) falls in the same tick; the part still on the rock stays", () => {
  for (const [kind, up] of [["stalac", false], ["stalag", true]]) {
    const cells = new Map(), at = y => `5,${y},5`, dropped = [];
    const world = {getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? (y >= 30 || y < 10 ? ID.stone : 0), setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); cells.set(`${x},${y},${z}`, id); return old; }};
    const sim = new Sim(world, {onBreak: (x, y, z, id) => dropped.push(y), sound() {}, quench() {}, landed() {}});
    const pieces = formationPieces(6, 12), cell = i => up ? 10 + i : 29 - i; // piece 0 is the root, on the rock
    pieces.forEach(([r, t], i) => world.setBlock(5, cell(i), 5, ID[pieceKey(kind, r, t)]));
    sim.set(5, cell(2), 5, 0); // the player breaks the third piece
    sim.update(0.05); // one tick
    assert.ok(world.getBlock(5, cell(0), 5) > 0 && world.getBlock(5, cell(1), 5) > 0, `${kind}: the root pieces stay`);
    for (let i = 3; i < 6; i++) assert.equal(world.getBlock(5, cell(i), 5), 0, `${kind}: piece ${i} fell in the first tick`);
    assert.equal(dropped.length, 3);
  }
});

console.log(`${passed} formation tests passed`);
