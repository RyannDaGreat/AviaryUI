// A woodcutter's look for a tree he can reach is done in pieces (body24): a search taken in pieces gives EXACTLY the answer of the same search run at once.
// R1 walk.js routeSearch: advance() in pieces gives findRoute's route, complete, clipped and expanded, for goals round a short wall, a long wall and in a closed ring.
// R2 bodies.js probeWalk in pieces gives the answer and the cell count of master's canWalkTo ladder (findRoute with the window doubled 12, 24 ... 128), for a grid of spots.
// R3 on the town rig with a wall between the woodcutter and the trees: the tree and the stand spot chosen by pickSteps in pieces are IDENTICAL to those of master's pickTree (canWalkTo asked for every side), for every body position tried.
// Run: node tests/frontier_looksteps.mjs   env: TOWN=4 SEED=1
import assert from "node:assert/strict";
import {Bodies} from "../src/game/frontier/world/bodies.js";
import {findRoute, routeSearch, MARGIN} from "../src/game/frontier/world/walk.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {markNearWork, markNearEat} from "../src/game/frontier/match/nearwork.js";
import {blocks} from "../src/game/blocks.js";

const GROUND_TOP = 40, WALL_HEIGHT = 4, SHORT_WALL = 8, LONG_WALL = 60, RING = 5, GRID = 40, GRID_STEP = 5, BODY_X = 0.5, BODY_Z = 0.5;
const PIECES = [1, 7, 300], WIDE_MAX = 128; // cells per piece; WIDE_MAX = bodies.js WIDE_MAX (the widest window of a walk test)
const wallBlock = (x, y, z, wallX, half) => y >= GROUND_TOP && y < GROUND_TOP + WALL_HEIGHT && x === wallX && Math.abs(z) <= half;
const ringBlock = (x, y, z) => y >= GROUND_TOP && y < GROUND_TOP + WALL_HEIGHT && Math.max(Math.abs(x - 20), Math.abs(z)) === RING;
const fixtures = {
  short: (x, y, z) => (y < GROUND_TOP || wallBlock(x, y, z, 10, SHORT_WALL) ? 1 : 0),
  long: (x, y, z) => (y < GROUND_TOP || wallBlock(x, y, z, 10, LONG_WALL) ? 1 : 0),
  ring: (x, y, z) => (y < GROUND_TOP || ringBlock(x, y, z) ? 1 : 0),
};
/** master's canWalkTo (bodies.js @ 70ac98f7b), written out: the window doubled from MARGIN while the search meets its edge. */
const oldCanWalkTo = (world, from, spot, doorAt) => {
  let margin = MARGIN, expanded = 0;
  for (;;) {
    const route = findRoute(world, from, [spot.x, spot.z], {doorAt, margin, goalY: spot.y});
    expanded += route.expanded;
    if (route.complete || !route.clipped || margin >= WIDE_MAX) return {reached: route.complete, expanded};
    margin = Math.min(WIDE_MAX, margin * 2);
  }
};
const drive = (gen, meter, piece) => { let steps = 0, r; for (;;) { meter.left = piece; steps++; r = gen.next(); if (r.done) return {value: r.value, steps}; } };

for (const [name, getBlock] of Object.entries(fixtures)) {
  const world = {getBlock}, stub = {g: {world}, doorAt: () => false}, from = {x: BODY_X, y: GROUND_TOP, z: BODY_Z};
  let spots = 0, routes = 0;
  for (let x = -GRID; x <= GRID; x += GRID_STEP) for (let z = -GRID; z <= GRID; z += GRID_STEP) {
    const spot = {x: x + 0.5, y: GROUND_TOP, z: z + 0.5}, old = oldCanWalkTo(world, from, spot, stub.doorAt);
    for (const piece of PIECES) {
      const meter = {left: 0}, {value} = drive(Bodies.prototype.probeWalk.call(stub, from, spot, meter), meter, piece);
      assert.deepEqual(value, old, `R2 ${name}: spot ${x},${z}, pieces of ${piece}`);
    }
    const whole = findRoute(world, from, [spot.x, spot.z], {margin: MARGIN, goalY: spot.y}), search = routeSearch(world, from, [spot.x, spot.z], {margin: MARGIN, goalY: spot.y});
    while (!search.done) search.advance(11);
    assert.deepEqual(search.route(), whole, `R1 ${name}: spot ${x},${z}: the resumed route differs from the uninterrupted one`);
    spots++; routes++;
  }
  console.log(`ok   R1 ${name}: ${routes} routes in pieces of 11 cells equal findRoute; R2 ${spots} spots x ${PIECES.length} piece sizes equal canWalkTo`);
}

// R3 needs a town.
const TOWN = Number(process.env.TOWN ?? 4), SEED = Number(process.env.SEED ?? 1), SETUP_DAYS = 0.2, MARK_EVERY_TICKS = 50, WALL_HEIGHT_BLOCKS = 40, WALL_DEPTH = 2, TOWN_PIECE = 40;
const OFFSETS = [[0, 0], [3, 0], [-3, 0]], DIG_FROM = 8; // master's way runs a 22,500-cell ladder for every side of every tree behind the wall: each position takes minutes, so three
let seed = SEED; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const head = await makeNearTown({townId: TOWN, farming: true, errands: ["woodcutter"]}), {rt} = head;
let ticks = 0;
await runNearDays(head, SETUP_DAYS, {marks: true, onTick: async h => { if (ticks++ % MARK_EVERY_TICKS === 0) { await markNearWork(h, ["woodcutter"]); await markNearEat(h, h.entries.filter(e => e.mob).map(e => e.person.id)); } }});
const trades = rt.actors.trades, world = rt.g.world, realGet = world.getBlock.bind(world), bodies = rt.avatars.bodies;
const woodcutter = head.entries.find(x => x.person.job === "woodcutter" && x.mob && trades.states.get(x.person.id));
assert.ok(woodcutter, `town ${TOWN} has a woodcutter with a body`);
const grove = rt.ground.groves.find(g => g.town === woodcutter.town.id), get = (x, y, z) => world.getBlock(x, y, z), b = woodcutter.mob.body;
const clear = () => { trades.claimed.clear(); trades.failedAt.clear(); trades.unreachable.clear(); };
clear();
const near = trades.pickTree(woodcutter, grove, get), tree = near.foot[0];
const alongX = Math.abs(tree.x - b.x) >= Math.abs(tree.z - b.z), plane = Math.floor((alongX ? b.x + tree.x : b.z + tree.z) / 2), stone = blocks.findIndex(x => x?.name === "Stone Bricks");
const home = {x: b.x, y: b.y, z: b.z};
const groundY = (x, z) => { let y = Math.floor(home.y) + DIG_FROM; while (y > 0 && !realGet(Math.floor(x), y - 1, Math.floor(z))) y--; return y; };
const same = (a, c) => (a === null && c === null) || (a && c && a.tree === c.tree && a.stand.side === c.stand.side && a.stand.spot.x === c.stand.spot.x && a.stand.spot.y === c.stand.spot.y && a.stand.spot.z === c.stand.spot.z);
world.getBlock = (x, y, z) => ((alongX ? x : z) >= plane && (alongX ? x : z) < plane + WALL_DEPTH && y >= Math.floor(home.y) && y < Math.floor(home.y) + WALL_HEIGHT_BLOCKS ? stone : realGet(x, y, z));
const newProbe = bodies.probeWalk;
try {
  let compared = 0, stepsTotal = 0;
  for (const [dx, dz] of OFFSETS) {
    const x = home.x + dx, z = home.z + dz;
    b.x = x; b.z = z; b.y = groundY(x, z);
    clear(); bodies.probeWalk = function* (from, spot) { return oldCanWalkTo(world, from, spot, this.doorAt); }; // master's way: one whole canWalkTo ladder for every candidate
    const old = trades.pickTree(woodcutter, grove, get, {});
    bodies.probeWalk = newProbe;
    clear(); const L = {left: 0, looked: 0, report: {}, floods: trades.floods},{value, steps} = drive(trades.pickSteps(woodcutter, grove, get, L), L, TOWN_PIECE);
    assert.ok(same(value, old), `R3 body at ${dx},${dz}: tree/stand differ: pieces ${value && JSON.stringify([value.tree.x, value.tree.z, value.stand])}, master ${old && JSON.stringify([old.tree.x, old.tree.z, old.stand])}`);
    compared++; stepsTotal += steps;
  }
  console.log(`ok   R3 ${compared} body positions: the same tree and stand spot as master's pickTree, in ${stepsTotal} steps of ${TOWN_PIECE} cells`);
} finally { bodies.probeWalk = newProbe; world.getBlock = realGet; b.x = home.x; b.y = home.y; b.z = home.z; }
process.exit(0);
