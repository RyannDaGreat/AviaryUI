// The submarine without a browser (assembly/submarine.js): the hull design (sealed, glass, a helm, room to sit), the air tank, diving and surfacing, driving, the sea bed, the pilot at the seat,
// climbing out, saving, packing up, placing it on the water (and not in shallows), and what a step costs.
// Run: node tests/submarine.mjs
import assert from "node:assert/strict";
import {ID} from "../src/game/blocks.js";
import {PLAYER} from "../src/game/player.js";
import {ITEM, items, recipes} from "../src/game/items.js";
import {
  submarineBlocks, buildSubmarine, restoreSubmarine, placeSubmarine, stepAir, airWarning, depthTarget, limitRise, waterSurfaceAt,
  SUBMARINE_ITEM, SUBMARINE_KIND, SEAT, HELM_CELL, HULL_TOP, FREEBOARD, AIR_SECONDS, AIR_REFILL,
} from "../src/game/assembly/submarine.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const DT = 1 / 20, SEA_BED = 40, WATER_TOP = 70, SURFACE = WATER_TOP + 0.9;

/** A sea: stone up to SEA_BED, water cells up to WATER_TOP, air above; a dry shelf (stone to y = WATER_TOP + 3) for x > SHORE. */
const SHORE = 60;
function scene({shallow = false} = {}) {
  const placed = new Map(), things = {drops: [], said: [], sounds: [], bubbles: 0}, key = (x, y, z) => `${x},${y},${z}`;
  const bed = shallow ? WATER_TOP - 2 : SEA_BED;
  const getBlock = (x, y, z) => placed.get(key(x, y, z)) ?? (x > SHORE ? (y <= WATER_TOP + 3 ? ID.stone : 0) : y <= bed ? ID.stone : y <= WATER_TOP ? ID.water_8 : 0);
  const world = {getBlock, column: () => ({ready: true, top: 200}), terrain: {}};
  const player = {yaw: 0, mode: "survival", locked: null, dead: false, breath: 3, eye: [0, WATER_TOP + 3, 0], dir: [0, -1, 0], body: {x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0}, teleported: [],
    teleport(x, y, z) { this.teleported.push([x, y, z]); Object.assign(this.body, {x, y, z}); }};
  const taken = [];
  const g = {world, player, inventory: {takeOne: i => taken.push(i), selected: 0}, particles: {add() { things.bubbles++; }}, sound: n => things.sounds.push(n), say: t => things.said.push(t), drop: (...a) => things.drops.push(a)};
  const manager = {world, g, list: [], helm: null, add(asm) { asm.manager = manager; manager.list.push(asm); return asm; }, remove(asm) { asm.dead = true; manager.list.splice(manager.list.indexOf(asm), 1); }};
  return {world, manager, g, player, things, taken, placed};
}
const run = (asm, seconds) => { for (let t = 0; t < seconds; t += DT) asm.step(DT); };
const afloat = (s, at = [0, 0]) => { const asm = s.manager.add(buildSubmarine({pos: [at[0], SURFACE + FREEBOARD - HULL_TOP, at[1]]})); return asm; };
const takeHelm = (s, asm) => { s.manager.helm = asm; };

test("air tank: drains under the surface with a crew, refills at the surface, holds when nobody is aboard, stays between empty and full", () => {
  assert.equal(stepAir(300, "under", 10), 290);
  assert.equal(stepAir(100, "surface", 10), 100 + AIR_REFILL * 10);
  assert.equal(stepAir(100, "idle", 10), 100);
  assert.equal(stepAir(2, "under", 10), 0);
  assert.equal(stepAir(299, "surface", 10), AIR_SECONDS);
  assert.equal(AIR_SECONDS / AIR_REFILL, 60, "a minute at the surface is a full tank");
});

test("air warnings: half, a quarter, a tenth and empty, each once, never when refilling", () => {
  assert.equal(airWarning(151, 149), "Air tank half empty");
  assert.equal(airWarning(100, 99), null);
  assert.match(airWarning(76, 74), /quarter/);
  assert.match(airWarning(31, 29), /nearly gone/);
  assert.match(airWarning(1, 0), /Out of air/);
  assert.equal(airWarning(149, 151), null);
  assert.match(airWarning(160, 20), /nearly gone|quarter/, "a big drop reports the lowest threshold it fell through");
});

test("depth keys: Space up, Shift down, none holds the depth, both cancel, an undriven submarine floats up", () => {
  assert.equal(depthTarget({rise: false, dive: false}, true), 0);
  assert.ok(depthTarget({rise: true, dive: false}, true) > 0 && depthTarget({rise: false, dive: true}, true) < 0);
  assert.equal(depthTarget({rise: true, dive: true}, true), 0);
  assert.ok(depthTarget({rise: false, dive: true}, false) > 0);
});

test("rise limit: no faster than reaches the ceiling, and a hull above it settles back down", () => {
  assert.equal(limitRise(2, 10, 20, 0.1), 2);
  assert.ok(Math.abs(limitRise(2, 19.9, 20, 0.1) - 1) < 1e-9);
  assert.ok(limitRise(2, 21, 20, 0.1) < 0);
  assert.equal(limitRise(-2, 19.9, 20, 0.1), -2, "going down is never cut");
});

test("water surface: found from a point in the water by following the column up; null in air", () => {
  const idAt = (x, y, z) => y <= 9 ? ID.water_8 : 0;
  assert.ok(Math.abs(waterSurfaceAt(idAt, 0.5, 3.5, 0.5) - 9.9) < 1e-9);
  assert.equal(waterSurfaceAt(idAt, 0.5, 12.5, 0.5), null);
  assert.equal(waterSurfaceAt(() => 0, 0.5, 3.5, 0.5), null);
});

test("the design: a helm, glass ports on both sides, a bow viewport and a canopy, room to sit with the eye in the cabin, and the hull is sealed", () => {
  const list = submarineBlocks(), map = new Map(list.map(b => [`${b[0]},${b[1]},${b[2]}`, b[3]])), at = (x, y, z) => map.get(`${x},${y},${z}`);
  assert.equal(at(...HELM_CELL), ID.ship_helm);
  const glass = list.filter(b => b[3] === ID.glass);
  assert.ok(glass.some(b => b[0] <= -2) && glass.some(b => b[0] >= 2), "ports on both sides");
  assert.ok(glass.some(b => b[2] <= -4 && Math.abs(b[0]) <= 1), "a bow viewport");
  assert.ok(glass.some(b => b[1] >= 3 && Math.abs(b[0]) <= 1), "a canopy");
  const sx = Math.floor(SEAT[0]), sz = Math.floor(SEAT[2]), feet = SEAT[1];
  for (let y = feet; y <= feet + 2; y++) assert.equal(at(sx, y, sz), undefined, `room at height ${y}`);
  assert.ok(at(sx, feet - 1, sz) !== undefined, "a floor under the seat");
  // sealed: from the seat, flood through empty cells; it must never leave the hull's box
  const xs = list.map(b => b[0]), ys = list.map(b => b[1]), zs = list.map(b => b[2]), lo = [Math.min(...xs), Math.min(...ys), Math.min(...zs)], hi = [Math.max(...xs), Math.max(...ys), Math.max(...zs)];
  const seen = new Set(), stack = [[sx, feet, sz]];
  while (stack.length) {
    const [x, y, z] = stack.pop(), k = `${x},${y},${z}`;
    if (seen.has(k) || map.has(k)) continue;
    assert.ok(x >= lo[0] && x <= hi[0] && y >= lo[1] && y <= hi[1] && z >= lo[2] && z <= hi[2], `the cabin leaks at ${k}`);
    seen.add(k);
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) stack.push([x + dx, y + dy, z + dz]);
  }
  assert.ok(seen.size >= 20, `a cabin of ${seen.size} cells`);
  assert.ok(Math.max(...ys) + 1 > HULL_TOP - 1 && list.length < 800, `${list.length} blocks`);
});

test("an item and a recipe exist, registered after the toboggan so no saved id moves", () => {
  assert.ok(ITEM[SUBMARINE_ITEM] !== undefined && items[ITEM[SUBMARINE_ITEM]].kind === "gadget");
  assert.ok(ITEM[SUBMARINE_ITEM] > ITEM.toboggan && ITEM[SUBMARINE_ITEM] > ITEM.hang_glider);
  const r = recipes.filter(x => x.out === SUBMARINE_ITEM);
  assert.equal(r.length, 1); assert.equal(r[0].station, "bench");
  assert.ok(!/\b(seamless|robust|leverage|elevate)\b/i.test(items[ITEM[SUBMARINE_ITEM]].desc));
});

test("afloat: an empty submarine rests at its trim, the hull top FREEBOARD over the water, and stays there", () => {
  const s = scene(), asm = afloat(s);
  run(asm, 10);
  assert.ok(Math.abs(asm.pos[1] + HULL_TOP - (SURFACE + FREEBOARD)) < 0.05, `top at ${asm.pos[1] + HULL_TOP}, water at ${SURFACE}`);
  assert.ok(asm.controller.surfaced(asm));
  assert.equal(asm.controller.air, AIR_SECONDS);
});

test("dive and surface: Shift sinks it, letting go holds the depth, Space brings it up to the trim and no further; the air drains under and refills at the surface", () => {
  const s = scene(), asm = afloat(s);
  takeHelm(s, asm); run(asm, 0.2);
  assert.ok(asm.controller.pinned, "the pilot sat down");
  asm.controller.keys.dive = true; run(asm, 4);
  assert.ok(asm.pos[1] < SURFACE + FREEBOARD - HULL_TOP - 5, `dived to ${asm.pos[1]}`);
  assert.ok(!asm.controller.surfaced(asm));
  asm.controller.keys.dive = false; run(asm, 3);
  const held = asm.pos[1]; run(asm, 5);
  assert.ok(Math.abs(asm.pos[1] - held) < 0.3, `it holds its depth: ${held} -> ${asm.pos[1]}`);
  assert.ok(asm.controller.air < AIR_SECONDS - 5, `air ${asm.controller.air}`);
  asm.controller.keys.rise = true; run(asm, 12);
  assert.ok(Math.abs(asm.pos[1] + HULL_TOP - (SURFACE + FREEBOARD)) < 0.1, `it comes up to the trim and stops: top at ${asm.pos[1] + HULL_TOP}`);
  run(asm, 5);
  assert.equal(asm.controller.air, AIR_SECONDS, "the tank is full again at the surface");
});

test("nobody at the helm: a submarine at depth floats up to the surface by itself, and does not use air", () => {
  const s = scene(), asm = afloat(s);
  asm.pos[1] -= 12; asm.updateTransform();
  const air = asm.controller.air; run(asm, 12);
  assert.ok(asm.controller.surfaced(asm), `top at ${asm.pos[1] + HULL_TOP}`);
  assert.equal(asm.controller.air, AIR_SECONDS); assert.equal(air, AIR_SECONDS);
});

test("driving: W goes where the bow points, A turns it left and the pilot's view with it, S backs slower, nobody driving it coasts to a stop", () => {
  const s = scene(), asm = afloat(s);
  takeHelm(s, asm); run(asm, 0.2);
  asm.controller.keys.forward = 1; run(asm, 5);
  assert.ok(asm.pos[2] < -10 && Math.abs(asm.pos[0]) < 0.5, `north: ${asm.pos}`);
  const yaw0 = s.player.yaw; asm.controller.keys.turn = 1; run(asm, 3);
  assert.ok(asm.controller.yaw > 0.5, `turned ${asm.controller.yaw}`);
  assert.ok(Math.abs((s.player.yaw - yaw0) - asm.controller.yaw) < 0.2, "the view turns with the hull");
  asm.controller.keys = {forward: -1, turn: 0, rise: false, dive: false}; run(asm, 6);
  assert.ok(Math.abs(asm.controller.speed) <= 2.5 + 1e-6, "backing is slower");
  s.manager.helm = null; run(asm, 12);
  assert.ok(Math.abs(asm.controller.speed) < 0.05, "it coasted to a stop");
});

test("the pilot: pinned to the seat in the moving hull, breath kept full, set on top of the hull when letting go", () => {
  const s = scene(), asm = afloat(s);
  takeHelm(s, asm); asm.controller.keys.forward = 1; asm.controller.keys.turn = 1; run(asm, 3); asm.controller.keys.dive = true; run(asm, 3);
  const seat = asm.toWorld(SEAT);
  assert.deepEqual([s.player.locked.x, s.player.locked.y, s.player.locked.z].map(v => +v.toFixed(6)), seat.map(v => +v.toFixed(6)));
  assert.equal(s.player.breath, PLAYER.maxBreath);
  s.manager.helm = null; run(asm, DT);
  assert.equal(s.player.locked, null); assert.equal(asm.controller.pinned, false);
  const [x, y, z] = s.player.teleported.at(-1), top = asm.toWorld([SEAT[0], HULL_TOP, SEAT[2]]);
  assert.ok(Math.hypot(x - top[0], z - top[2]) < 0.6 && y > top[1], `climbed out at ${[x, y, z]}, hull top at ${top}`);
});

test("the air runs out: the breath is kept full while there is air, not after; warnings are said; an empty tank blows the ballast and the submarine floats up and refills", () => {
  const s = scene(), asm = afloat(s);
  takeHelm(s, asm); run(asm, 0.2);
  asm.controller.keys.dive = true; run(asm, 3); asm.controller.keys.dive = false;
  asm.controller.air = 40;
  s.player.breath = 1; run(asm, 10);
  assert.equal(s.player.breath, PLAYER.maxBreath, "breath full while there is air");
  for (let t = 0; t < 60 && asm.controller.air > 0; t += DT) asm.step(DT);
  assert.equal(asm.controller.air, 0);
  const deep = asm.pos[1];
  s.player.breath = 5; asm.step(DT);
  assert.equal(s.player.breath, 5, "an empty tank no longer fills the lungs");
  assert.ok(s.things.said.some(m => /Out of air/.test(m)) && s.things.said.some(m => /nearly gone/.test(m)), s.things.said.join(" | "));
  run(asm, 3);
  assert.ok(asm.pos[1] > deep + 2, "with no air the ballast blows and it rises by itself");
  run(asm, 30);
  assert.ok(asm.controller.surfaced(asm) && asm.controller.air > 0, "at the surface the air comes back");
});

test("the sea bed stops a dive; a rock stops the way", () => {
  const s = scene(), asm = afloat(s);
  takeHelm(s, asm); run(asm, 0.2);
  asm.controller.keys.dive = true; run(asm, 30);
  assert.ok(asm.pos[1] - 1 >= SEA_BED + 1 - 0.1 && asm.pos[1] - 1 < SEA_BED + 1.5, `rests on the bed: hull bottom at ${asm.pos[1] - 1}`);
  assert.ok(Math.abs(asm.controller.vy) < 0.1);
  asm.controller.keys.dive = false; asm.controller.keys.rise = true; run(asm, 3); asm.controller.keys.rise = false; // off the bed, then a wall
  for (let y = SEA_BED + 1; y <= WATER_TOP; y++) for (let x = -10; x <= 10; x++) s.placed.set(`${x},${y},${asm.pos[2] - 12}`, ID.stone);
  asm.controller.keys.forward = 1; run(asm, 10);
  assert.ok(asm.pos[2] > asm.prevPos[2] - 12 && asm.pos[2] > -13 - 4.6, `stopped by the wall: z ${asm.pos[2]}`);
  assert.ok(Math.abs(asm.controller.speed) < 0.5, "the way is lost");
});

test("out of the water it falls and stops on the ground; it does not drive on land", () => {
  const s = scene(), asm = s.manager.add(buildSubmarine({pos: [SHORE + 10, WATER_TOP + 12, 0]}));
  takeHelm(s, asm); asm.controller.keys.forward = 1; run(asm, 6);
  assert.ok(asm.pos[1] - 1 >= WATER_TOP + 3 && asm.pos[1] - 1 < WATER_TOP + 4.5, `landed on the shelf: ${asm.pos[1] - 1}`);
  const z = asm.pos[2]; run(asm, 3);
  assert.ok(Math.abs(asm.pos[2] - z) < 0.5, "no drive on land");
});

test("saving: the design is rebuilt and the state (heading, depth speed, air) comes back; edits are kept", () => {
  const s = scene(), asm = afloat(s, [5, 5]);
  asm.controller.air = 123; asm.controller.yaw = 1.2; asm.setBlock(0, 3, 0, ID.glass);
  run(asm, 1);
  const json = JSON.parse(JSON.stringify(asm.toJSON()));
  assert.equal(json.kind, SUBMARINE_KIND); assert.ok(json.regen && !json.grid, "only the edits are saved, not the whole hull");
  const t = scene(), back = restoreSubmarine(json, t.manager);
  assert.ok(Math.abs(back.controller.air - asm.controller.air) < 1e-9 && Math.abs(back.controller.yaw - asm.controller.yaw) < 1e-9);
  assert.equal(back.grid.get(0, 3, 0), ID.glass);
  assert.ok(back.pos.every((v, i) => Math.abs(v - asm.pos[i]) < 1e-9));
});

test("packing up: sneak and right click gives the item back when it is still, and sets the pilot outside; not while it is moving", () => {
  const s = scene(), asm = afloat(s);
  takeHelm(s, asm); asm.controller.keys.forward = 1; run(asm, 4);
  assert.equal(asm.controller.sneakUse(s.manager, asm), true);
  assert.ok(s.things.said.some(m => /stop first/.test(m)) && s.manager.list.length === 1, "refused while moving");
  asm.controller.keys.forward = 0; s.manager.helm = asm; run(asm, 15);
  asm.controller.sneakUse(s.manager, asm);
  assert.equal(s.manager.list.length, 0); assert.equal(s.manager.helm, null); assert.equal(s.player.locked, null);
  assert.equal(s.things.drops.length, 1); assert.equal(s.things.drops[0][0], SUBMARINE_ITEM);
});

test("placing it: on deep water it floats at the trim and uses the item; in shallows it says why and nothing is used", () => {
  const deep = scene();
  assert.ok(placeSubmarine(deep.manager));
  assert.equal(deep.manager.list.length, 1); assert.equal(deep.taken.length, 1);
  const asm = deep.manager.list[0]; run(asm, 1);
  assert.ok(Math.abs(asm.pos[1] + HULL_TOP - (SURFACE + FREEBOARD)) < 0.05);
  const shallow = scene({shallow: true});
  assert.ok(placeSubmarine(shallow.manager));
  assert.equal(shallow.manager.list.length, 0); assert.equal(shallow.taken.length, 0);
  assert.ok(shallow.things.said.some(m => /No room/.test(m)));
  const dry = scene(); dry.player.eye = [SHORE + 10, WATER_TOP + 8, 0];
  assert.equal(placeSubmarine(dry.manager), false, "no water in sight: the click is not used");
});

test("any part of the hull takes the helm", () => {
  const s = scene(), asm = afloat(s);
  assert.equal(asm.controller.helmAnywhere, true);
});

test("cost: one step of the submarine, driving and diving, over many frames", () => {
  const s = scene(), asm = afloat(s);
  takeHelm(s, asm); asm.controller.keys.forward = 1; asm.controller.keys.turn = 1;
  const N = 600, begin = process.hrtime.bigint();
  for (let i = 0; i < N; i++) { asm.controller.keys.dive = (i >> 6) % 2 === 0; asm.controller.keys.rise = !asm.controller.keys.dive; asm.step(DT); }
  const millis = Number(process.hrtime.bigint() - begin) / 1e6 / N;
  console.log(`cost: ${millis.toFixed(3)} ms per submarine step (stub world, driving, turning, diving and rising)`);
  assert.ok(millis < 5, `${millis} ms per step`);
});

console.log(`${passed} tests passed`);
