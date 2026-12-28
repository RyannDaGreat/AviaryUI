// The elevator: pure rules, the shaft a generated tower gets (built with the same blocks a player uses), and whole trips on a fake world: call, board,
// ride, arrive, doors, a body in a doorway, a blocked shaft, a save in the middle of a trip. No browser.
// Run: node tests/elevator_unit.mjs
import assert from "node:assert/strict";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {MAX_SPEED, DWELL_SECONDS} from "../src/game/elevator/constants.js";
import {
  motionProfile, nextStop, pressStop, halfOf, floorList, floorLabel, typedFloor, collectCab, cabShape, railFor, landingsOf, doorCells, doorsOpen, cabOnRail, pathBlocked, kindOf,
} from "../src/game/elevator/logic.js";
import {drawShaft} from "../src/game/elevator/shaft.js";
import {Elevators} from "../src/game/elevator/runtime.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

const L = 10, STEP = 5, COUNT = 4, VBACK = 6, VFRONT = VBACK - 2, TOP = L + STEP * COUNT, DT = 1 / 60;
const LANDINGS = Array.from({length: COUNT + 1}, (_, k) => L + STEP * k);
const UPPER = 0.9, LOWER = 0.1; // fraction of a console face aimed at
/** Blocks of the parked cab a tower gets: six floor plates, a lower and an upper panel on each of the west, east and back walls (the east back corner holds the button panel instead of a lower panel; the back upper panel is a mirror), one ceiling light. */
const CAB_BLOCKS = 6 + 4 + 4 + 2 + 1;

/** A fake world: a Map of cells (0 = air), -1 beyond `unloaded`; every write is counted. */
function makeWorld() {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`, w = {
    cells, reads: 0, writes: 0, unloaded: () => false,
    getBlock(x, y, z) { w.reads++; return w.unloaded(x, y, z) ? -1 : cells.get(key(x, y, z)) ?? 0; },
    setBlock(x, y, z, id) { w.writes++; cells.set(key(x, y, z), id); },
  };
  return w;
}

/** A fake structure frame over a world: local u, v are world x, z. */
function makeFrame(world, spawns) {
  const f = {
    hitsLocal: () => true, face: () => 0,
    set: (u, y, v, id) => world.cells.set(`${u},${y},${v}`, id),
    fill: (u0, y0, v0, u1, y1, v1, id) => { for (let u = u0; u <= u1; u++) for (let y = y0; y <= y1; y++) for (let v = v0; v <= v1; v++) f.set(u, y, v, id); },
    spawn: (kind, u, y, v, extra) => spawns.push({kind, u, y, v, ...extra}),
  };
  return f;
}

/** A tower shaft in a fake world: rails, doors, a parked car at the lowest landing, as the city generator draws it. */
function makeTower() {
  const world = makeWorld(), spawns = [], f = makeFrame(world, spawns);
  drawShaft(f, {cu: 0, vBack: VBACK, L, step: STEP, count: COUNT, pier: ID.stone_wall});
  return {world, spawns};
}

/** A fake game: world, a player, no creatures, and an assembly manager that lifts cells out and puts them back like the real one (assembly/manager.js). */
function makeGame(world) {
  const g = {world, said: [], sounds: [], player: {body: {x: 50, y: 0, z: 50, w: 0.6, h: 1.8}}, mobs: {list: []}, say: m => g.said.push(m), panels: [], emit: (type, data) => g.panels.push({type, ...data}), sound: (n, ...rest) => g.sounds.push(n), containers: new Map()};
  g.assemblies = {
    list: [],
    liftCells(cells, origin, opts) {
      for (const c of cells) world.setBlock(c.x, c.y, c.z, 0);
      const asm = {
        ...opts, pos: [...origin], dead: false, state: {}, controller: null, local: cells.map(c => [c.x - origin[0], c.y - origin[1], c.z - origin[2], c.id]),
        setPose(p) { this.pos = [...p]; },
        disassemble(w) { for (const [dx, dy, dz, id] of this.local) w.setBlock(Math.round(this.pos[0]) + dx, Math.round(this.pos[1]) + dy, Math.round(this.pos[2]) + dz, id); this.dead = true; g.assemblies.list.splice(g.assemblies.list.indexOf(this), 1); return {skipped: 0}; },
      };
      g.assemblies.list.push(asm);
      return asm;
    },
  };
  return g;
}

/** Runs the game for `seconds` (or until `until()`): the elevators, then the assemblies' controllers, like game.js. Returns the frames run. */
function run(g, lifts, seconds, until = () => false, onFrame = () => {}) {
  let frames = 0;
  for (let t = 0; t < seconds && !until(); t += DT, frames++) {
    lifts.update(DT);
    for (const asm of [...g.assemblies.list]) asm.controller?.update(DT, asm);
    onFrame();
  }
  return frames;
}

const plateY = world => { for (let y = L - 1; y <= TOP + 3; y++) if (kindOf(world.getBlock(0, y, VBACK)) === "car") return y; return null; };
const doorsAt = (world, y) => [1, 2].map(r => [-1, 0, 1].map(u => kindOf(world.getBlock(u, y + r, VFRONT)))).flat();
const callAt = (lifts, y) => lifts.use({x: 2, y: y + 1, z: VFRONT - 1, id: ID.elevator_call, fy: UPPER}, null, false);
const setup = () => { const {world, spawns} = makeTower(), g = makeGame(world), lifts = new Elevators(g); return {world, spawns, g, lifts}; };

test("the elevator blocks and items exist at the end of the registry, and are made at a bench", () => {
  for (const key of ["elevator_rail", "elevator_car", "elevator_console", "elevator_door"]) assert.ok(ITEM[key] > 0 && items[ITEM[key]], key);
  assert.ok(ID.elevator_door_open > ID.elevator_rail && ID.elevator_door_open_top > ID.elevator_door_open);
  assert.equal(blocks[ID.elevator_door_open].drop ?? blocks[ID.elevator_door_open].item, "elevator_door", "an open door gives back the door");
  assert.equal(blocks[ID.elevator_rail].solid, true);
  assert.equal(blocks[ID.elevator_door_open].solid, false, "an open door can be walked through");
});

test("motion profile: starts and ends at rest, covers the distance, never beats the top speed", () => {
  for (const distance of [1, 5, 25, 120]) {
    const p = motionProfile(distance);
    assert.equal(p.along(0), 0);
    assert.ok(Math.abs(p.along(p.duration) - distance) < 1e-9);
    let last = 0, fastest = 0;
    for (let t = 0; t <= p.duration; t += 0.01) { const d = p.along(t); assert.ok(d >= last - 1e-9, "never goes back"); fastest = Math.max(fastest, (d - last) / 0.01); last = d; }
    assert.ok(fastest <= MAX_SPEED + 0.2, `${distance}: ${fastest}`);
    assert.ok(Math.abs(p.along(p.duration / 2) - distance / 2) < 1e-6, "symmetric");
  }
  assert.equal(motionProfile(5).duration.toFixed(2), "1.91");
  assert.ok(motionProfile(120).duration < 120 / 5, "a long trip cruises");
});

test("stops: nearest ahead first, then the other way; arrow presses go one floor further each time", () => {
  assert.deepEqual(nextStop([20, 5, 30], 10, 1), {next: 20, dir: 1, rest: [5, 30]});
  assert.deepEqual(nextStop([5], 10, 1), {next: 5, dir: -1, rest: []});
  assert.equal(nextStop([], 10, 1), null);
  assert.equal(pressStop(LANDINGS, [], 10, 1), 15);
  assert.equal(pressStop(LANDINGS, [15], 10, 1), 20);
  assert.equal(pressStop(LANDINGS, [], 10, -1), null, "already at the bottom");
  assert.equal(pressStop(LANDINGS, [], 30, 1), null, "already at the top");
  assert.equal(pressStop(LANDINGS, [], 20, -1), 15);
  assert.equal(halfOf(UPPER), 1);
  assert.equal(halfOf(LOWER), -1);
});

test("a generated tower shaft is found from its blocks: cab, rails, one landing per floor, doors open only where the car is", () => {
  const {world, spawns} = setup(), get = world.getBlock;
  const cab = collectCab(get, 0, L, VBACK), shape = cabShape(cab);
  assert.equal(cab.length, CAB_BLOCKS, "six plates, ten wall panels and the button panel, a ceiling light");
  assert.deepEqual([shape.minY, shape.rows, shape.cols.length], [L, 3, 6]);
  const shaft = railFor(get, shape);
  assert.deepEqual([shaft.bottom, shaft.top], [L, TOP + 3]);
  assert.deepEqual(landingsOf(get, shape.cols, shaft), LANDINGS);
  assert.ok(doorsOpen(doorCells(get, shape.cols, L, shape.rows)), "doors open at the parked car");
  for (const y of LANDINGS.slice(1)) assert.ok(!doorsOpen(doorCells(get, shape.cols, y, shape.rows)) && doorCells(get, shape.cols, y, shape.rows).length === 6, `doors shut at ${y}`);
  assert.equal(spawns.length, 0, "the shaft is blocks only: no signs, no creatures");
  assert.deepEqual(cabOnRail(get, shaft).length, CAB_BLOCKS);
  assert.equal(pathBlocked(get, cab, L, TOP), null, "the shaft is clear");
});

test("call: the car comes, arrives exactly on the floor, doors open there with a ding, shut everywhere else", () => {
  const {world, g, lifts} = setup(), target = LANDINGS[3];
  assert.ok(callAt(lifts, target));
  assert.equal(g.said.at(-1), "The car is coming");
  let last = null, fastest = 0, jumps = 0;
  const frames = run(g, lifts, 30, () => lifts.sessions.size === 0, () => {
    const asm = g.assemblies.list[0];
    if (asm) { if (last !== null) { fastest = Math.max(fastest, Math.abs(asm.pos[1] - last) / DT); if (Math.abs(asm.pos[1] - last) > MAX_SPEED * DT * 1.2) jumps++; } last = asm.pos[1]; }
  });
  assert.equal(lifts.sessions.size, 0, "the trip ended");
  assert.equal(plateY(world), target);
  assert.ok(doorsOpen(doorCells(world.getBlock, [[0, 6], [1, 6], [-1, 6], [0, 5], [1, 5], [-1, 5]], target, 2)), "doors open at the target");
  for (const y of LANDINGS.filter(y => y !== target)) assert.ok(doorsAt(world, y).every(k => k === "door"), `shut at ${y}`);
  assert.ok(g.sounds.includes("elevator_ding_up"), "a two note ding going up");
  assert.ok(g.sounds.includes("elevator_door_open") && g.sounds.includes("elevator_start") && g.sounds.includes("elevator_stop"), "its own motor and door sounds");
  assert.ok(!g.sounds.some(n => ["bell_small", "door_glass_slide", "ui_click"].includes(n)), "nothing borrowed");
  assert.ok(fastest <= MAX_SPEED + 0.5 && jumps === 0, `smooth: top ${fastest}, jumps ${jumps}`);
  assert.ok(frames / 60 > 1.5 && frames / 60 < 12, `${frames / 60} s for 15 blocks`);
  assert.equal(world.cells.get(`0,${L},${VBACK}`), 0, "the parked spot is empty again");
});

test("floor panel data: highest first, Ground then 1, 2 ...; digits pick a floor, waiting only when a longer number could still fit", () => {
  assert.deepEqual(floorList([10, 15, 20], 15), [{y: 20, label: "2", here: false}, {y: 15, label: "1", here: true}, {y: 10, label: "Ground", here: false}]);
  assert.equal(floorLabel(0), "Ground");
  assert.deepEqual(typedFloor(5, "3"), {index: 3, final: true});
  assert.deepEqual(typedFloor(12, "1"), {index: 1, final: false});
  assert.deepEqual(typedFloor(12, "11"), {index: 11, final: true});
  assert.deepEqual(typedFloor(100, "9"), {index: 9, final: false}, "no cap: a hundred floors take two digits");
  assert.equal(typedFloor(5, "9"), null);
  assert.equal(typedFloor(5, ""), null);
});

test("board and ride: the console in the car opens the floor panel, the floor picked is sent for; doors shut first, nobody gets crushed", () => {
  const {world, g, lifts} = setup();
  const panel = () => { assert.ok(lifts.use({x: 1, y: plateY(world) + 1, z: VBACK, id: ID.elevator_console, fy: UPPER}, null, false)); return g.panels.at(-1); };
  const first = panel();
  assert.equal(first.type, "elevator");
  assert.deepEqual(first.floors.map(f => f.y), [...LANDINGS].reverse(), "every landing, highest first");
  assert.equal(first.floors.find(f => f.here).y, L);
  assert.equal(lifts.sessions.size, 0, "opening the panel starts nothing");
  first.pick(LANDINGS[1]);
  assert.equal(g.said.at(-1), "Floor 1");
  const standing = {x: 0.5, y: L + 1, z: VFRONT + 0.5};
  g.player.body = {...g.player.body, ...standing}; // in the doorway
  run(g, lifts, 2);
  assert.equal(plateY(world), L, "the car waits while somebody stands in the door");
  assert.ok(doorsAt(world, L).every(k => k !== "door"), "doors stay open");
  g.player.body.x = 0.5; g.player.body.z = VBACK - 0.5; // steps in
  run(g, lifts, 30, () => lifts.sessions.size === 0);
  assert.equal(plateY(world), LANDINGS[1]);
  assert.ok(doorsAt(world, LANDINGS[1]).every(k => k !== "door"));
  panel().pick(TOP);
  run(g, lifts, 30, () => lifts.sessions.size === 0);
  assert.equal(plateY(world), TOP);
  panel().pick(LANDINGS[2]);
  run(g, lifts, 30, () => lifts.sessions.size === 0);
  assert.equal(plateY(world), LANDINGS[2], "straight down to a middle floor");
  panel().pick(L);
  run(g, lifts, 30, () => lifts.sessions.size === 0);
  assert.equal(plateY(world), L, "and to Ground");
  panel().pick(L);
  assert.ok(doorsAt(world, L).every(k => k !== "door"), "picking the floor it stands at opens the doors");
  assert.equal(lifts.sessions.size, 0);
});

test("a second call waits for the trip in progress, then is served, with a wait at each stop", () => {
  const {world, g, lifts} = setup(), stops = [];
  callAt(lifts, LANDINGS[4]); callAt(lifts, LANDINGS[2]);
  let seen = null;
  run(g, lifts, 60, () => lifts.sessions.size === 0, () => { const y = plateY(world); if (y !== null && y !== seen && LANDINGS.includes(y)) { seen = y; stops.push(y); } });
  assert.deepEqual(stops.filter(y => y !== L), [LANDINGS[4], LANDINGS[2]]);
});

test("a blocked shaft: no trip starts, the car and doors stay as they were, the player is told", () => {
  const {world, g, lifts} = setup();
  world.setBlock(0, 22, VBACK, ID.stone);
  callAt(lifts, LANDINGS[3]);
  run(g, lifts, 2);
  assert.equal(g.said.at(-1), "The shaft is blocked");
  assert.equal(lifts.sessions.size, 0);
  assert.equal(plateY(world), L);
  assert.ok(doorsAt(world, L).every(k => k !== "door"));
  assert.ok(g.sounds.includes("elevator_buzz"));
  world.setBlock(0, 22, VBACK, 0);
  callAt(lifts, LANDINGS[3]);
  run(g, lifts, 30, () => lifts.sessions.size === 0);
  assert.equal(plateY(world), LANDINGS[3], "works once it is clear");
});

test("a block dropped into the shaft mid-trip: the car turns back to where it left, and its doors open", () => {
  const {world, g, lifts} = setup();
  callAt(lifts, TOP);
  run(g, lifts, 1.6);
  const asm = g.assemblies.list[0];
  assert.ok(asm && asm.pos[1] > L + 1, `moving: ${asm?.pos}`);
  world.setBlock(0, Math.ceil(asm.pos[1]) + 6, VBACK, ID.stone);
  run(g, lifts, 60, () => lifts.sessions.size === 0);
  assert.equal(plateY(world), L, "back at the start");
  assert.ok(doorsAt(world, L).every(k => k !== "door"));
  assert.match(g.said.join("|"), /blocked/);
});

test("an unloaded column ahead stops a trip before it starts", () => {
  const {world, g, lifts} = setup();
  world.unloaded = (x, y) => x === -1 && y > 22; // a chunk edge through the shaft: one column of the cab is not loaded above the second floor
  callAt(lifts, TOP);
  assert.equal(lifts.sessions.size, 0);
  assert.equal(g.said.at(-1), "The shaft is not loaded yet");
});

test("saved in the middle of a trip: the assembly's state carries on after a load", () => {
  const {world, g, lifts} = setup();
  callAt(lifts, LANDINGS[3]);
  run(g, lifts, 1.5);
  const asm = g.assemblies.list[0];
  assert.ok(asm, "in motion");
  asm.state = JSON.parse(JSON.stringify(asm.state)); asm.controller = null; // what the generic assembly loader restores
  const reloaded = new Elevators(g);
  reloaded.adopt();
  run(g, reloaded, 30, () => reloaded.sessions.size === 0);
  assert.equal(plateY(world), LANDINGS[3]);
  assert.ok(doorsAt(world, LANDINGS[3]).every(k => k !== "door"));
});

test("a car on its way takes more floors from its console", () => {
  const {world, g, lifts} = setup();
  callAt(lifts, LANDINGS[1]);
  run(g, lifts, 1);
  const asm = g.assemblies.list[0];
  assert.ok(lifts.useInAsm(asm, {id: ID.elevator_call}));
  const open = g.panels.at(-1);
  assert.deepEqual(open.floors.map(f => f.y), [...LANDINGS].reverse(), "a moving car lists the same floors");
  open.pick(LANDINGS[2]);
  assert.equal(g.said.at(-1), "Floor 2");
  const stops = [];
  let seen = null;
  run(g, lifts, 60, () => lifts.sessions.size === 0, () => { const y = plateY(world); if (y !== null && y !== seen) { seen = y; stops.push(y); } });
  assert.deepEqual(stops.filter(y => LANDINGS.includes(y) && y !== L), [LANDINGS[1], LANDINGS[2]]);
});

test("a console with no shaft shows the build hint, and a lone console is not a lift", () => {
  const world = makeWorld(), g = makeGame(world), lifts = new Elevators(g);
  world.setBlock(0, 5, 0, ID.elevator_console);
  assert.ok(lifts.use({x: 0, y: 5, z: 0, id: ID.elevator_console, fy: 0.5}, null, false));
  assert.match(g.said.at(-1), /Build a shaft/);
  assert.equal(lifts.use({x: 0, y: 5, z: 0, id: ID.stone, fy: 0.5}, null, false), false);
  assert.equal(lifts.sessions.size, 0);
});

test("idle costs nothing: with no trip going, a frame reads no block and writes none", () => {
  const {world, g, lifts} = setup();
  const reads = world.reads, writes = world.writes;
  for (let i = 0; i < 10000; i++) lifts.update(DT);
  assert.equal(world.reads, reads);
  assert.equal(world.writes, writes);
  assert.ok(DWELL_SECONDS > 0 && g.assemblies.list.length === 0);
});

test("a lift a player builds by hand from the four items works: two plates, a console, one rail column, doors at two floors", () => {
  const world = makeWorld(), g = makeGame(world), lifts = new Elevators(g), set = (x, y, z, id) => world.setBlock(x, y, z, id);
  const FLOORS = [40, 52];
  set(0, FLOORS[0], 0, ID.elevator_car); set(1, FLOORS[0], 0, ID.elevator_car); set(1, FLOORS[0] + 1, 0, ID.elevator_console);
  for (let y = FLOORS[0]; y <= FLOORS[1] + 3; y++) set(-1, y, 0, ID.elevator_rail);
  for (const y of FLOORS) { set(0, y + 1, -1, ID.elevator_door); set(0, y + 2, -1, ID.elevator_door); set(1, y + 1, -2, ID.elevator_console); }
  assert.ok(lifts.use({x: 1, y: FLOORS[1] + 1, z: -2, id: ID.elevator_console, fy: 0.5}, null, false), "the call console by the upper door");
  assert.equal(g.said.at(-1), "The car is coming");
  run(g, lifts, 30, () => lifts.sessions.size === 0);
  assert.equal(world.getBlock(0, FLOORS[1], 0), ID.elevator_car, "the car is at the upper floor");
  assert.ok([1, 2].every(r => kindOf(world.getBlock(0, FLOORS[1] + r, -1)) === "open" || kindOf(world.getBlock(0, FLOORS[1] + r, -1)) === "openTop"));
  assert.ok(lifts.use({x: 1, y: FLOORS[1] + 1, z: 0, id: ID.elevator_console, fy: LOWER}, null, false), "the console in the car");
  assert.deepEqual(g.panels.at(-1).floors.map(f => f.label), ["1", "Ground"], "a hand built lift gets the panel too");
  g.panels.at(-1).pick(FLOORS[0]);
  run(g, lifts, 30, () => lifts.sessions.size === 0);
  assert.equal(world.getBlock(0, FLOORS[0], 0), ID.elevator_car, "and back down");
});

console.log(`${passed} elevator tests passed`);
