/**
 * The Mill Yard demo build (`spec.build: "mill_yard"`, light/workshop.js BUILDS): power from the world instead of beams.
 *   - a stone millpond on a plinth feeds a channel that drops two blocks past a great water wheel; the wheel turns a pit cog, a cogwheel
 *     doubles its speed, and a gearbox drives a millstone (grain to flour) and a saw (logs to planks), each fed by a chute and emptying into one;
 *   - a spout pours onto a small water wheel that drives a second saw;
 *   - windmill sails on a stone tower turn a shaft down the tower to a mixing basin (flour to dough).
 * The water is laid out at rest (each flowing cell at the level the fluid sim would give it), so nothing floods when the yard is built.
 * Layout from the origin o (y = the first air cell above the pad floor): the water runs east (+x) along z = -5.
 */
import {ID} from "../blocks.js";
import {levelPad, placePart} from "./workshop.js";

/** Facings (light/constants.js): north, east, south, west. */
const N = 0, E = 2, S = 4, W = 6;
/** Level of falling water (sim.js FALLING_LEVEL). */
const FALLING = 7;
/** The big stream: its row (z) and half width, the millpond's x range, the spill column over the drop, the drop, the wheel's x, the tail race's last x. */
const STREAM_Z = -5, HALF = 1, POND_X = [0, 3], SPILL_X = 8, DROP = 2, WHEEL_X = 10, TAIL_X = 13;
/** The tail pond east of the race: x range, half width across z, depth. */
const TAIL_POND = {x0: 14, x1: 17, half: 2, depth: 2};
/** The spout: the source's cell (x, z) and the length of the channel the small wheel's water runs off along (+x). */
const SPOUT = {x: 2, z: 6}, SPOUT_RUN = 6;
/** The windmill tower: its middle (x, z), height of the axle above the pad, and the sails one block east of the tower. */
const TOWER = {x: 22, z: -5, axle: 7};
/** What the chutes start with: grain, logs and flour. */
const FILL = 16;
/** Where the player stands (from the origin) and the look: north over the wheel toward the tower. */
const VIEW = {x: 11.5, z: 18.5, yaw: -0.1, pitch: -0.12};

/**
 * Pure function. Level of the flowing water `steps` blocks downstream of a cell of level `from` (each block of travel loses one, sim.js).
 * @example levelAfter(8, 1) // 7
 * @example levelAfter(7, 3) // 4
 */
const levelAfter = (from, steps) => from - steps;

/** Command. A box of one block id through the world (corners in any order). */
export function box(world, [x0, y0, z0], [x1, y1, z1], id) {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) world.setBlock(x, y, z, id);
}

/** Command. Puts a chute with `n` of an item on top of a machine, and an empty chute where the machine puts its work out. */
function chutes(light, top, out, key) {
  placePart(light, "hopper", top, 0, 0, {inv: {in: [{key, n: FILL}], out: []}});
  placePart(light, "hopper", out, 0);
}

/**
 * Command. The big stream: millpond (sources, two deep, on a stone plinth), channel, the fall at SPILL_X, tail race on the pad, a lip into
 * a sunken tail pond; the great wheel's hub two blocks over the tail water.
 */
function buildStream(world, o) {
  const sb = ID.stone_brick, up = o.y + DROP, z0 = o.z + STREAM_Z - HALF, z1 = o.z + STREAM_Z + HALF, w = l => ID[`water_${l}`];
  const at = (dx, y) => [o.x + dx, y];
  // plinth under the millpond and the channel, and their walls
  box(world, [o.x + POND_X[0] - 1, o.y, z0 - 1], [o.x + SPILL_X - 1, up, z1 + 1], sb);
  box(world, [o.x + POND_X[0], up - 1, z0], [o.x + POND_X[1], up, z1], w(8));
  for (let dx = POND_X[1] + 1; dx <= SPILL_X; dx++) box(world, [...at(dx, up), z0], [...at(dx, up), z1], w(levelAfter(8, dx - POND_X[1])));
  box(world, [o.x + POND_X[0] - 1, up + 1, z0 - 1], [o.x + SPILL_X - 1, up + 1, z0 - 1], sb); box(world, [o.x + POND_X[0] - 1, up + 1, z1 + 1], [o.x + SPILL_X - 1, up + 1, z1 + 1], sb);
  box(world, [o.x + POND_X[0] - 1, up + 1, z0 - 1], [o.x + POND_X[0] - 1, up + 1, z1 + 1], sb);
  // the fall and the tail race: stone walls one high on the pad, the water a level less per block, the last cell a lip on the tail pond
  box(world, [o.x + SPILL_X, o.y, z0 - 1], [o.x + TAIL_X, o.y, z0 - 1], sb); box(world, [o.x + SPILL_X, o.y, z1 + 1], [o.x + TAIL_X, o.y, z1 + 1], sb);
  box(world, [o.x + SPILL_X, o.y, z0], [o.x + SPILL_X, up - 1, z1], w(FALLING));
  for (let dx = SPILL_X + 1; dx <= TAIL_X + 1; dx++) box(world, [o.x + dx, o.y, z0], [o.x + dx, o.y, z1], w(levelAfter(FALLING, dx - SPILL_X)));
  const tp = TAIL_POND, tz0 = o.z + STREAM_Z - tp.half, tz1 = o.z + STREAM_Z + tp.half;
  box(world, [o.x + tp.x0 - 1, o.y - tp.depth - 1, tz0 - 1], [o.x + tp.x1 + 1, o.y - 1, tz1 + 1], sb);
  box(world, [o.x + tp.x0, o.y - tp.depth, tz0], [o.x + tp.x1, o.y - 1, tz1], w(8));
  for (let dz = -HALF; dz <= HALF; dz++) world.setBlock(o.x + TAIL_X + 1, o.y, o.z + STREAM_Z + dz, w(levelAfter(FALLING, TAIL_X + 1 - SPILL_X))); // the lip, on the pond
}

/** Command. The great wheel's machine room on a plank deck south of the race: pit cog, cogwheel, gearbox, millstone and saw with their chutes. */
function buildMill(light, o) {
  const world = light.g.world, y = o.y + DROP, p = (dx, dy, dz) => [o.x + dx, y + dy, o.z + dz];
  box(world, [o.x + WHEEL_X - 3, o.y, o.z + STREAM_Z + HALF + 2], [o.x + WHEEL_X + 4, y - 1, o.z + 2], ID.oak_planks);
  placePart(light, "great_water_wheel", p(WHEEL_X, 0, STREAM_Z), N);
  for (let dz = STREAM_Z + 1; dz <= -2; dz++) placePart(light, "shaft", p(WHEEL_X, 0, dz), N);
  placePart(light, "big_cog", p(WHEEL_X, 0, -1), N);
  placePart(light, "cog", p(WHEEL_X + 1, 0, -1), N);
  placePart(light, "shaft", p(WHEEL_X + 1, 0, 0), N);
  placePart(light, "gearbox", p(WHEEL_X + 1, 0, 1), 0);
  placePart(light, "millstone", p(WHEEL_X + 2, 0, 1), E);
  chutes(light, p(WHEEL_X + 2, 1, 1), p(WHEEL_X + 3, 0, 1), "grain");
  placePart(light, "saw", p(WHEEL_X, 0, 1), W);
  chutes(light, p(WHEEL_X, 1, 1), p(WHEEL_X - 1, 0, 1), "oak_log");
}

/** Command. The spout: a source in a stone cup on a pillar spills east and falls past a small water wheel, which drives a saw; the water runs off down a short channel. */
function buildSpout(light, o) {
  const world = light.g.world, sb = ID.stone_brick, x = o.x + SPOUT.x, z = o.z + SPOUT.z, y = o.y, w = l => ID[`water_${l}`];
  box(world, [x - 1, y, z - 1], [x, y + 1, z + 1], sb);
  box(world, [x - 1, y + 2, z - 1], [x, y + 2, z + 1], sb);
  world.setBlock(x, y + 2, z, w(8));
  world.setBlock(x + 1, y + 2, z, w(7));
  box(world, [x + 1, y, z], [x + 1, y + 1, z], w(FALLING));
  box(world, [x + 1, y, z - 1], [x + SPOUT_RUN + 1, y, z - 1], sb); box(world, [x + 1, y, z + 1], [x + SPOUT_RUN + 1, y, z + 1], sb);
  world.setBlock(x + SPOUT_RUN + 2, y, z, sb);
  for (let dx = 2; dx <= SPOUT_RUN + 1; dx++) world.setBlock(x + dx, y, z, w(levelAfter(FALLING, dx - 1)));
  box(world, [x + 2, y, z + 2], [x + 2, y, z + 3], sb); // the saw and its chute stand one block up, beside the wheel
  placePart(light, "water_wheel", [x + 2, y + 1, z], N);
  placePart(light, "shaft", [x + 2, y + 1, z + 1], N);
  placePart(light, "saw", [x + 2, y + 1, z + 2], S);
  chutes(light, [x + 2, y + 2, z + 2], [x + 2, y + 1, z + 3], "oak_log");
}

/** Command. The windmill: a hollow stone tower, sails on its east face, a shaft down its core to a gearbox and a mixing basin at its foot. */
function buildWindmill(light, o) {
  const world = light.g.world, x = o.x + TOWER.x, z = o.z + TOWER.z, y = o.y, top = y + TOWER.axle;
  box(world, [x - 1, y, z - 1], [x + 1, top + 1, z + 1], ID.stone_brick);
  box(world, [x, y, z], [x, top, z], 0);
  placePart(light, "windmill_sails", [x + 2, top, z], E);
  placePart(light, "shaft", [x + 1, top, z], E);
  placePart(light, "gearbox", [x, top, z], 0);
  for (let yy = y + 1; yy < top; yy++) placePart(light, "shaft", [x, yy, z], 8);
  placePart(light, "gearbox", [x, y, z], 0);
  placePart(light, "shaft", [x, y, z + 1], N);
  placePart(light, "mixer", [x, y, z + 2], S);
  chutes(light, [x, y + 1, z + 2], [x, y, z + 3], "flour");
}

/**
 * Command. Builds the Mill Yard around the origin and puts the player at the viewing spot.
 *
 * @param {import("./index.js").Light} light
 * @param {{x: number, y: number, z: number}} o - origin (see workshop.js runBuild)
 */
export function buildMillYard(light, o) {
  levelPad(light.g.world, o);
  buildStream(light.g.world, o);
  buildMill(light, o);
  buildSpout(light, o);
  buildWindmill(light, o);
  const p = light.g.player;
  p.teleport(o.x + VIEW.x, o.y, o.z + VIEW.z);
  p.yaw = VIEW.yaw; p.pitch = VIEW.pitch;
}
