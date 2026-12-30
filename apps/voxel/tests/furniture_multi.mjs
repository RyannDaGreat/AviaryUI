// Long and tall furniture (furniture/multi.js): footprint rules, one placement fills the whole footprint in each of the four facings, breaking one
// part removes every part, saves round trip (block ids hold part, facing and kind), sleeping and sitting flags, and the old head and foot beds still exist.
// Runs the real MultiBlocks (multiblock/manager.js) on a stub game with a map for a world, as tests/revolving_door.mjs does.
// Run (from apps/voxel): node tests/furniture_multi.mjs      Add -v to print the box budget of every kind.
import assert from "node:assert/strict";
import {blocks, ID} from "../src/game/blocks.js";
import {items, ITEM} from "../src/game/items.js";
import "../src/game/summon/register.js";
import {FURNITURE_KINDS} from "../src/game/furniture/multi.js";
import {MultiBlocks} from "../src/game/multiblock/manager.js";
import {KINDS, multiblockInfo, partsOf} from "../src/game/multiblock/define.js";
import {makeFrame} from "../src/game/structures/kit.js";
import {furnishHouse, furnishUpperRoom, furnishLiving} from "../src/game/furniture/interiors.js";
import {STEP} from "../src/game/multiblock/geometry.js";
import {seatPin, facingOfKey} from "../src/game/furniture/sit.js";

const VERBOSE = process.argv.includes("-v");
const FLOOR = 40, ORIGIN = [100, FLOOR, 100];
/** Player yaw looking toward a facing (0 n, 1 e, 2 s, 3 w): facingOfYaw(yaw) = round(-yaw / (PI / 2)). */
const yawOf = facing => -facing * Math.PI / 2;
const key = (x, y, z) => `${x},${y},${z}`;

/** Command. A MultiBlocks over a stub game: a map world with a stone floor, a player at (x, z) looking toward `facing`. `broken` collects spilled crates. */
function stub(facing, at) {
  const cells = new Map(), handlers = {}, spilled = [], chipped = [];
  const world = {minY: 0, painting: 0, getBlock: (x, y, z) => (y < FLOOR ? ID.stone : cells.get(key(x, y, z)) ?? 0), on: (name, fn) => { handlers[name] = fn; }, columns: new Map()};
  const player = {yaw: yawOf(facing), mode: "creative", eye: [at[0] + 0.5, FLOOR + 1.6, at[1] + 0.5], dir: [STEP[facing][0], 0, STEP[facing][1]], body: {x: 0, y: -100, z: 0, w: 0.6, h: 1.8}};
  const g = {
    world, player, mobs: {list: []}, net: {isClient: false}, renderer: {scene: {add() {}}, blendMeshes: new Set()}, spilled, chipped,
    sim: {set: (x, y, z, id) => { const old = world.getBlock(x, y, z); if (id) cells.set(key(x, y, z), id); else cells.delete(key(x, y, z)); handlers.block?.(x, y, z, old, id); }},
    sound() {}, hand: {swingNow() {}}, particles: {chips: () => chipped.push(1)}, spillCrate: (x, y, z) => spilled.push([x, y, z]), inventory: {takeOne() {}, selected: 0},
  };
  const mb = new MultiBlocks(g);
  return {g, mb, cells, world};
}

/** Command. The player at `at` ([x, z], standing on the floor) looks toward `facing` at the floor block in front of them; places the kind there. Returns the placed cells. */
function placeAt(kindKey, facing, at) {
  const s = stub(facing, at), target = [at[0] + STEP[facing][0], FLOOR - 1, at[1] + STEP[facing][1]];
  const t = {id: ID.stone, x: target[0], y: target[1], z: target[2], nx: 0, ny: 1, nz: 0, t: 1.2};
  assert.ok(s.mb.place(KINDS.get(kindKey), t), `${kindKey}: placement refused on open floor, facing ${facing}`);
  return {...s, cellsOfKind: [...s.cells.entries()].map(([k, id]) => ({at: k.split(",").map(Number), id}))};
}

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

/* 1. every kind: footprint, parts, a box in every part, registered item and recipe */
for (const spec of FURNITURE_KINDS) {
  const kind = KINDS.get(spec.key), [w, h, d] = kind.size;
  ok(kind.parts.length === w * h * d, `${spec.key}: ${kind.parts.length} parts for a ${w}x${h}x${d} footprint`);
  for (const p of kind.parts) for (let f = 0; f < 4; f++) {
    const def = blocks[kind.ids[0][f][kind.parts.indexOf(p)]];
    ok(def.boxes.length > 0, `${spec.key}: part ${p.i},${p.j},${p.m} has no box (a hole in the piece)`);
    ok(def.noItem && def.item === spec.key, `${spec.key}: a part must drop the one item`);
  }
  ok(ITEM[spec.key] !== undefined && items[ITEM[spec.key]].block === kind.itemId, `${spec.key}: item missing or points at the wrong block`);
  if (VERBOSE) console.log(`${spec.key.padEnd(24)} ${w}x${h}x${d}  boxes per part: ${kind.parts.map((_, i) => blocks[kind.ids[0][0][i]].boxes.length).join(", ")}`);
}

/* 2. placing once fills the footprint in all four facings: the foot cell is the clicked cell, the rest runs away from the player */
const SHAPES = {bed_blue: [1, 2], bed_big_red: [2, 2], bed_bunk: [1, 2], bed_day: [2, 1], sofa_long_blue: [3, 1], loveseat_red: [2, 1], bathtub: [1, 2], table_long_oak: [2, 1]};
for (const [kindKey, [cols, rows]] of Object.entries(SHAPES)) for (let pf = 0; pf < 4; pf++) {
  const placed = placeAt(kindKey, pf, [ORIGIN[0], ORIGIN[2]]), kind = KINDS.get(kindKey);
  ok(placed.cellsOfKind.length === kind.parts.length, `${kindKey} facing ${pf}: ${placed.cellsOfKind.length} cells placed for ${kind.parts.length} parts`);
  const infos = placed.cellsOfKind.map(c => multiblockInfo(c.id));
  ok(infos.every(i => i.kind === kindKey && i.facing === (pf + 2) % 4), `${kindKey} facing ${pf}: the front must look at the player`);
  const xs = new Set(placed.cellsOfKind.map(c => c.at[0])), zs = new Set(placed.cellsOfKind.map(c => c.at[2]));
  const lengthAxis = STEP[pf][0] !== 0 ? [xs, zs] : [zs, xs]; // along the way the player looks, across it
  ok(lengthAxis[0].size === rows && lengthAxis[1].size === cols, `${kindKey} facing ${pf}: spans ${lengthAxis[0].size} along and ${lengthAxis[1].size} across, wanted ${rows} and ${cols}`);
  const foot = placed.cellsOfKind.find(c => multiblockInfo(c.id).part.join() === "0,0,0");
  ok(foot.at[0] === ORIGIN[0] + STEP[pf][0] && foot.at[2] === ORIGIN[2] + STEP[pf][1] || cols > 1, `${kindKey} facing ${pf}: part 0 must be in the clicked cell`);
  const farthest = Math.max(...placed.cellsOfKind.map(c => (c.at[0] - ORIGIN[0]) * STEP[pf][0] + (c.at[2] - ORIGIN[2]) * STEP[pf][1]));
  ok(farthest === rows, `${kindKey} facing ${pf}: the far end is ${farthest} cells from the player, wanted ${rows}`);
}

/* 3. breaking any one part removes every part (beds, a tall wardrobe) and a broken wardrobe half spills its contents */
for (const kindKey of ["bed_blue", "bed_big_blue", "bed_bunk", "bed_day", "sofa_long_blue", "wardrobe_tall_oak", "fridge_tall"].map(k => (KINDS.has(k) ? k : "bed_big_red"))) for (let pf = 0; pf < 4; pf++) {
  const kind = KINDS.get(kindKey);
  for (let which = 0; which < kind.parts.length; which++) {
    const s = stub(pf, [ORIGIN[0], ORIGIN[2]]), target = [ORIGIN[0] + STEP[pf][0], FLOOR - 1, ORIGIN[2] + STEP[pf][1]];
    s.mb.place(kind, {id: ID.stone, x: target[0], y: target[1], z: target[2], nx: 0, ny: 1, nz: 0, t: 1.2});
    const cellsBefore = [...s.cells.keys()];
    ok(cellsBefore.length === kind.parts.length, `${kindKey}: placed ${cellsBefore.length} of ${kind.parts.length}`);
    const [x, y, z] = cellsBefore[which].split(",").map(Number);
    s.g.sim.set(x, y, z, 0);
    ok(s.cells.size === 0, `${kindKey} facing ${pf}: breaking part ${which} left ${s.cells.size} parts standing`);
    if (kind.parts.length > 1 && blocks[kind.ids[0][0][0]].container) ok(s.g.spilled.length === kind.parts.length - 1, `${kindKey}: the other halves must spill their contents (${s.g.spilled.length})`);
    ok(s.g.chipped.length === kind.parts.length - 1, `${kindKey}: a broken piece throws chips from the other parts (${s.g.chipped.length})`);
  }
}

/* 3b. a painter's own clear (a house repainted clears its old furniture, world.painting > 0) removes the other parts too, silently: no chips, no spilled crates (nobody broke anything) */
for (const kindKey of ["bed_big_red", "bed_bunk", "wardrobe_tall_oak", "fridge_tall"].filter(k => KINDS.has(k))) {
  const kind = KINDS.get(kindKey), s = stub(0, [ORIGIN[0], ORIGIN[2]]);
  s.mb.place(kind, {id: ID.stone, x: ORIGIN[0], y: FLOOR - 1, z: ORIGIN[2] - 1, nx: 0, ny: 1, nz: 0, t: 1.2});
  const [x, y, z] = [...s.cells.keys()][0].split(",").map(Number);
  s.world.painting = 1;
  s.g.sim.set(x, y, z, 0);
  s.world.painting = 0;
  ok(s.cells.size === 0 && s.g.chipped.length === 0 && s.g.spilled.length === 0, `${kindKey}: a painter's clear removes every part with no chips and no spilled crates (${s.cells.size} left, ${s.g.chipped.length} chips, ${s.g.spilled.length} spilled)`);
}

/* 4. save round trip: the block ids alone say kind, facing and part, so a chunk array that is stored and read back restores the bed */
{
  const placed = placeAt("bed_big_green", 2, [ORIGIN[0], ORIGIN[2]]);
  const saved = JSON.parse(JSON.stringify(placed.cellsOfKind));
  for (const c of saved) {
    const i = multiblockInfo(c.id), now = blocks[c.id];
    ok(i.kind === "bed_big_green" && i.facing === 0 && now.station === "cot", `save round trip: block ${c.id} lost its meaning`);
  }
  const parts = new Set(saved.map(c => multiblockInfo(c.id).part.join()));
  ok(parts.size === 4, "save round trip: a double bed must come back as four different parts");
}

/* 5. flags: every bed part sleeps, every sofa and bench part sits and faces where the piece faces */
for (const spec of FURNITURE_KINDS) {
  const kind = KINDS.get(spec.key);
  for (let f = 0; f < 4; f++) for (let slot = 0; slot < kind.parts.length; slot++) {
    const def = blocks[kind.ids[0][f][slot]];
    if (spec.key.startsWith("bed_")) ok(def.station === "cot", `${spec.key}: part without the cot flag`);
    if (/^(sofa_long|loveseat|bench_park)/.test(spec.key)) {
      ok(def.seat > 0, `${spec.key}: part without a seat`);
      ok(Math.round(-seatPin(def, {x: 0, y: 0, z: 0}).yaw / (Math.PI / 2)) % 4 === f, `${spec.key}: seat yaw does not look out of the front at facing ${f}`);
    }
  }
}
ok(facingOfKey("chair_oak@2") === 2, "old furniture keys keep their facing suffix");

/* 6. the old head and foot beds, the old bunk and daybed still exist with their ids (old saves load) */
for (const old of ["bed_single_blue_head", "bed_single_blue_foot", "bed_double_red_head", "bed_double_red_foot", "bunk_low", "bunk_up", "daybed", "bathtub_head", "bathtub_foot", "sofa_blue", "wardrobe_oak"]) ok(ID[old] !== undefined, `old block ${old} is gone`);

/* 7. the generators: a house bed is one two-block bed (foot in front, head at the back wall), in all four turns of the frame; the living room has one love seat */
{
  const build = rot => {
    const cells = new Map(), b = {
      set: (x, y, z, id) => cells.set(key(x, y, z), id), get: (x, y, z) => cells.get(key(x, y, z)) ?? 0, inside: () => true, hits: () => true, spawn() {}, prop() {},
      fill: (x0, y0, z0, x1, y1, z1, id, only) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) if (!only || only(b.get(x, y, z))) cells.set(key(x, y, z), id); },
      mb: (kindKey, x, y, z, facing, o = {}) => { for (const [px, py, pz, id] of partsOf(KINDS.get(kindKey), x, y, z, facing, o.variant ?? 0, o.open ?? 0)) cells.set(key(px, py, pz), id); },
    };
    return {f: makeFrame(b, 100, 100, rot), cells};
  };
  const L = 40, hw = 2, d = 6, back = d - 2;
  for (let rot = 0; rot < 4; rot++) {
    for (const [name, draw, bedRow] of [["house", f => furnishHouse(f, {L, hw, d, variant: 0}), L + 1], ["upper room", f => furnishUpperRoom(f, L, hw, d), L + 1]]) {
      const {f, cells} = build(rot);
      draw(f);
      const beds = [...cells.values()].map(multiblockInfo).filter(i => i?.kind.startsWith("bed_"));
      ok(beds.length === 2, `${name} rot ${rot}: a bed has ${beds.length} parts, wanted 2`);
      const foot = beds.find(i => i.part.join() === "0,0,0"), head = beds.find(i => i.part.join() === "0,0,1");
      ok(foot && head, `${name} rot ${rot}: bed parts are ${beds.map(i => i.part.join())}`);
      ok(foot.facing === f.face(0), `${name} rot ${rot}: the bed front looks at the door`);
      let seen = false;
      for (let u = -(hw - 1); u <= hw - 1; u++) if (multiblockInfo(f.get(u, bedRow, back - 1))?.part.join() === "0,0,0" && multiblockInfo(f.get(u, bedRow, back))?.part.join() === "0,0,1") seen = true;
      ok(seen, `${name} rot ${rot}: foot at v ${back - 1}, head at v ${back} (the back wall)`);
    }
    const {f, cells} = build(rot);
    furnishLiving(f, L, 3, d);
    const seats = [...cells.values()].map(multiblockInfo).filter(i => i?.kind.startsWith("loveseat_"));
    ok(seats.length === 2, `living room rot ${rot}: a love seat has ${seats.length} parts, wanted 2`);
  }
}

console.log(`furniture_multi: ${checks} checks passed, ${FURNITURE_KINDS.length} kinds`);
