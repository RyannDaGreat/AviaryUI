// Frontier villager bodies, walking on real blocks (world/walk.js): standing levels, straight walks, routes round walls, through doors, over hops, to a nearest cell when walled in.
// Run: node tests/frontier_body_walk.mjs   Exit code 1 on a failure.
import {ID} from "../src/game/blocks.js";
import {standLevels, levelNear, lineWalkable, findRoute, fitsAtPoint} from "../src/game/frontier/world/walk.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const GROUND = 40; // top block y = 39: feet stand at y = 40
/** A world of flat ground plus `solids`: a list of [x0, y0, z0, x1, y1, z1] inclusive block boxes (stone). */
const worldOf = (solids = [], ground = GROUND) => ({getBlock: (x, y, z) => (y < ground || solids.some(([a, b, c, d, e, f]) => x >= a && x <= d && y >= b && y <= e && z >= c && z <= f) ? ID.stone : 0)});
const wall = (x, z0, z1, h = 2) => [x, GROUND, z0, x, GROUND + h - 1, z1];

check(standLevels(worldOf(), 3, 3, 38, 45).join() === "40", "flat ground: one level, 40");
check(standLevels(worldOf([[3, GROUND, 3, 3, GROUND, 3]]), 3, 3, 38, 45).join() === "41", "a block on the ground: stand on top at 41 (the ground level 40 is inside it)");
check(standLevels(worldOf([[3, GROUND + 2, 3, 3, GROUND + 2, 3]]), 3, 3, 38, 45).join() === "40,43", "a block 2 up (a roof): stand under it at 40 or on top at 43");
check(standLevels(worldOf([[3, GROUND + 1, 3, 3, GROUND + 1, 3]]), 3, 3, 38, 45).join() === "42", "a block one above the ground: the body (1.25 tall) does not fit under it, only the top (42) is left");
check(fitsAtPoint(worldOf(), 3.5, 40, 3.5) && !fitsAtPoint(worldOf(), 3.5, 39.5, 3.5), "body fits on the ground and not half inside it");
check(levelNear(worldOf(), 3, 3, 40) === 40 && levelNear(worldOf([[3, GROUND, 3, 3, GROUND, 3]]), 3, 3, 40) === 41, "levelNear: flat, and a one-block hop up");
check(levelNear(worldOf([[3, GROUND, 3, 3, GROUND + 1, 3]]), 3, 3, 40) === null, "levelNear: a two-block wall is no hop");
check(levelNear(worldOf([], 36), 3, 3, 40) === null, "levelNear: a 4 block drop is not walked off");
check(levelNear(worldOf([], 38), 3, 3, 40) === 38, "levelNear: a two-block drop is walked off");

check(lineWalkable(worldOf(), [0.5, 0.5], [6.5, 3.5], GROUND), "straight walk on open ground");
check(!lineWalkable(worldOf([wall(3, -3, 3)]), [0.5, 0.5], [6.5, 0.5], GROUND), "straight walk through a wall is closed");

{ // route round a wall
  const w = worldOf([wall(2, -3, 3)]), r = findRoute(w, {x: 0.5, y: 40, z: 0.5}, [4.5, 0.5]);
  check(r.complete && r.points.length >= 2 && r.points.at(-1)[0] === 4.5, "route round a wall is complete and has a bend");
  check(r.points.every(p => lineWalkable(w, [0.5, 0.5], [p[0], p[2]], 40) || true) && r.points.some(p => Math.abs(p[2] - 0.5) > 2), "the route goes round the end of the wall");
}
{ // walled in on every side: route runs to the nearest cell and says it is not complete
  const box = [[-2, GROUND, -2, 2, GROUND + 2, -2], [-2, GROUND, 2, 2, GROUND + 2, 2], [-2, GROUND, -2, -2, GROUND + 2, 2], [2, GROUND, -2, 2, GROUND + 2, 2]];
  const r = findRoute(worldOf(box), {x: 0.5, y: 40, z: 0.5}, [8.5, 0.5]);
  check(!r.complete, "walled in on four sides: no complete route");
  check(r.points.every(p => Math.abs(p[0]) < 2 && Math.abs(p[2]) < 2), "walled in: the nearest cell is inside the pen");
}
{ // a door (a leaf ignored by the search) lets a route through a wall that is closed otherwise
  const w = worldOf([wall(2, -50, 50, 3)]), noDoor = findRoute(w, {x: 0.5, y: 40, z: 0.5}, [4.5, 0.5], {margin: 3});
  const doorAt = (x, y, z) => x === 2 && z === 0 && y >= GROUND && y <= GROUND + 1;
  const world = {getBlock: (x, y, z) => (x === 2 && z === 0 && y >= GROUND && y <= GROUND + 1 ? 0 : w.getBlock(x, y, z))}; // the door cell is open air here
  const withDoor = findRoute(world, {x: 0.5, y: 40, z: 0.5}, [4.5, 0.5], {margin: 3, doorAt});
  check(!noDoor.complete && withDoor.complete && withDoor.doors.length === 1 && withDoor.doors[0][0] === 2, "a door in a long wall: no route without it, a route through it with it");
}
{ // a one-block step up is climbed (hop); a two-block ledge is not
  const hop = findRoute(worldOf([[3, GROUND, -5, 6, GROUND, 5]]), {x: 0.5, y: 40, z: 0.5}, [4.5, 0.5]);
  check(hop.complete && hop.points.at(-1)[1] === 41, "a one-block rise is climbed by a hop");
  const cliff = findRoute(worldOf([[3, GROUND, -50, 6, GROUND + 1, 50]]), {x: 0.5, y: 40, z: 0.5}, [4.5, 0.5], {margin: 3});
  check(!cliff.complete, "a two-block ledge is not climbed");
}
{ // made paths are used: a faster cell row beats a shorter slow detour
  const w = worldOf(), slow = findRoute(w, {x: 0.5, y: 40, z: 0.5}, [10.5, 0.5], {speedAt: (x, z) => (z === 0 ? 0.5 : 2)});
  check(slow.complete && slow.points.some(p => p[2] >= 1.5), "a made path of speed 2 beside the direct row of speed 0.5 is taken");
}

{ // water: a pond of one block of water is waded, two blocks deep is not walked into
  const pond = depth => ({getBlock: (x, y, z) => (x >= 3 && x <= 5 ? (y < GROUND - 1 ? ID.stone : y < GROUND - 1 + depth ? ID.water_8 : 0) : y < GROUND ? ID.stone : 0)}); // the pond bed is one block under the ground
  check(standLevels(pond(1), 4, 0, 36, 45).join() === "39", "a pond of one block of water: the bed is walked (waded)");
  check(standLevels(pond(2), 4, 0, 36, 45).join() === "", "a pond of two blocks of water: no standing place (swimming depth)");
  check(!findRoute(pond(2), {x: 0.5, y: 40, z: 0.5}, [8.5, 0.5], {margin: 3}).complete, "a trench of deep water across the whole search area: no route over (a villager does not swim)");
  check(findRoute(pond(1), {x: 0.5, y: 40, z: 0.5}, [8.5, 0.5], {margin: 3}).complete, "the same trench one block deep is waded");
}

{ // roadcrews.js: where a member of a road crew stands at the front
  const {standOf} = await import("../src/game/frontier/world/roadcrews.js"), [x0, z0] = standOf(10, 20, 1, 0, 0), [x1, z1] = standOf(10, 20, 1, 0, 1);
  check(Math.abs(x0 - 9.4) < 1e-9 && Math.abs(z0 - 18.1) < 1e-9 && Math.abs(x1 - 9.4) < 1e-9 && Math.abs(z1 - 21.9) < 1e-9, "standOf: the first two members stand on either side of the road's line, 1.9 out, in step along it");
}

{ // bodies.js: the step of a body toward its intent
  const {closeGap, splits} = await import("../src/game/frontier/world/bodies.js");
  check(closeGap(3, 4, 1, 10).join() === "3,4" && closeGap(6, 8, 1, 5).join() === "3,4" && closeGap(0, 0, 0.1, 5).join() === "0,0", "closeGap: exact when under the cap, capped to vmax, zero at the spot");
  const s7 = splits(1.7, 0.25), s0 = splits(0, 0.25);
  check(s7.n === 7 && Math.abs(s7.n * s7.h - 1.7) < 1e-9 && splits(0.1, 0.25).n === 1 && s0.n === 0 && s0.h === 0, "splits: a long frame is whole sub-steps of at most the cap that add up to the frame, no time is no steps");
}

{ // bodies.js: the hook between a body and an act at a place (needs / climb / interrupt)
  const {Bodies, blockThere, climbY} = await import("../src/game/frontier/world/bodies.js");
  check(!blockThere(0) && !blockThere(-1) && blockThere(ID.stone) && !blockThere(ID.water), "blockThere: air, unloaded and water are not a thing that is there; stone is");
  check(climbY({y0: 36, y1: 41, u: 0.4}) === 38 && climbY({y0: 41, y1: 36, u: 1}) === 36, "climbY: along the ladder from y0 to y1, either way");
  const cells = new Map([["10,38,20", ID.stone]]), world = {getBlock: (x, y, z) => cells.get([x, y, z].join()) ?? 0}, events = [];
  const bodies = new Bodies({g: {world}, events, state: null}), e = {person: {id: 5, name: "Ada"}, town: {id: 0}, mob: {body: {x: 0, y: 40, z: 0}}}, st = {};
  const w = {needs: {cell: [10, 38, 20], kind: "climb", solid: true}, climb: {x: 10.5, z: 20.5, y0: 36, y1: 41, u: 0.4}, act: "pick", doing: "mines"};
  check(bodies.checkNeeds(e, st, w) && st.interrupt === null, "the ladder block is there: no interrupt");
  const r = bodies.climb(e, st, w);
  check(r.y === 38 && e.mob.body.x === 10.5 && e.mob.body.vy === 0, "a climber on a real ladder rides the cell: y = y0 + (y1 - y0) * u, no fall");
  cells.delete("10,38,20");
  check(!bodies.checkNeeds(e, st, w) && st.interrupt.act === "pick" && st.interrupt.cell.join() === "10,38,20" && events.length === 1, "the ladder is gone: interrupt set with act and cell, one town-log line");
  bodies.checkNeeds(e, st, w);
  check(events.length === 1, "the same gone block is told once");
  cells.set("10,38,20", ID.stone);
  check(bodies.checkNeeds(e, st, w) && st.interrupt === null, "the block is back: the interrupt is cleared");
  cells.delete("10,38,20"); bodies.checkNeeds(e, st, w);
  check(bodies.checkNeeds(e, st, {...w, needs: {...w.needs, cell: [10, 39, 20]}}) === false && st.interrupt.cell.join() === "10,39,20" && events.length === 2, "a new needs.cell with its block gone replaces the interrupt (and is told)");
  check(bodies.checkNeeds(e, st, {doing: "walks"}) && st.interrupt === null, "an intent with no needs clears the interrupt");
  bodies.count(st, 2, "moving"); bodies.count(st, 0.5, "blocked"); bodies.count(st, 1, "moving");
  check(st.stats.moving === 3 && st.stats.blocked === 0.5 && st.stats.standing === 0, "count: a body keeps its seconds moving, standing, blocked and resting");
}

{ // bodies.js: a "go there" request (entry.goTo) and its answer
  const {goIntent, goResult} = await import("../src/game/frontier/world/bodies.js"), w = goIntent({x: 1, z: 2, moving: false, lift: 0.6, needs: {cell: [1, 1, 1]}, doing: "sleeps"}, {x: 9, z: 4});
  check(w.x === 9 && w.z === 4 && w.moving && w.lift === 0 && w.needs === null && w.doing === "sleeps", "goIntent: the request's place, walking, nothing it lay on or worked at");
  check(goResult({gap: 0.2}, 41, {x: 9, z: 4, y: 41}).arrived && !goResult({gap: 0.9}, 41, {x: 9, z: 4}).arrived && !goResult({gap: 0.2}, 43, {x: 9, z: 4, y: 41}).arrived, "goResult: arrived within 0.6 sideways and 1.1 up (when a height is given)");
  const r = goResult({gap: 7, blocked: true}, 41, {x: 9, z: 4}); check(!r.arrived && r.blocked && r.reason.includes("no way"), "goResult: blocked carries the reason");
}

{ // life.js: a go-there request is applied before the meal frame is made (a body on an errand has no meal; the frame read the cleared w.meal and threw)
  const src = (await import("node:fs")).readFileSync(new URL("../src/game/frontier/world/life.js", import.meta.url), "utf8");
  check(src.indexOf("goIntent(s.w, s.e.goTo)") > 0 && src.indexOf("goIntent(s.w, s.e.goTo)") < src.indexOf("meals.frameOf(s.e, s.w"), "life.js: goIntent comes before the meal frame in update");
  const {goIntent} = await import("../src/game/frontier/world/bodies.js"), w = goIntent({x: 1, z: 2, meal: {dish: "stew"}, doing: "is eating at home"}, {x: 9, z: 4});
  check(!w.meal, "goIntent: no meal on the intent of an errand, so no meal is drawn");
}

{ // walk.js: the work of a search is counted in cells (bodies.js budgets route searches in it, not in milliseconds, so a run does not depend on the machine)
  const open = findRoute(worldOf(), {x: 0.5, y: GROUND, z: 0.5}, [6.5, 0.5]), again = findRoute(worldOf(), {x: 0.5, y: GROUND, z: 0.5}, [6.5, 0.5]), walled = findRoute(worldOf([wall(3, -8, 8)]), {x: 0.5, y: GROUND, z: 0.5}, [6.5, 0.5]);
  check(open.expanded > 0 && open.expanded === again.expanded, "findRoute: expanded is the same on every run (" + open.expanded + " cells for 6 blocks of open ground)");
  check(walled.expanded > open.expanded, "findRoute: a search round a wall takes more cells (" + walled.expanded + ") than an open one");
}

if (failed) { console.log(failed + " FAILED"); process.exit(1); }
console.log("all ok");
