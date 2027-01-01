// Frontier villager bodies, walking on real blocks (world/walk.js): standing levels, straight walks, routes round walls, through doors, over hops, to a nearest cell when walled in.
// Run: node tests/frontier_body_walk.mjs   Exit code 1 on a failure.
import {ID} from "../src/game/blocks.js";
import {standLevels, levelNear, lineWalkable, lineFits, findRoute, fitsAtPoint, waterSurfaces, surfaceOver, lineSwimmable} from "../src/game/frontier/world/walk.js";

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
check(levelNear(worldOf([[3, GROUND, 3, 3, GROUND, 3]]), 3, 3, 39.98) === 41, "levelNear: a body a hair under its top (a ladder's end at 39.98) still hops the one block up (HOP_MARGIN)");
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
{ // a body beside a fence post (it stands off the cell's centre, against the post): its first step is not through the post (Ashglade: 16 villagers pressed on a wall of posts for ever, the route led through it)
  const fenceWorld = {getBlock: (x, y, z) => (y < GROUND ? ID.stone : y === GROUND && x === 5 && z >= 0 && z <= 6 ? ID.stone_wall : 0)};
  const r = findRoute(fenceWorld, {x: 5.99, y: 40, z: 3.5}, [2.5, 3.5]);
  check(r.complete && r.points[0][0] > 5 && r.points.some(p => p[2] < 0 || p[2] > 7), "beside a fence post, the route goes round the wall, not through the post");
  check(lineFits(fenceWorld, [5.99, 3.5], [4.5, 3.5], 40) === false && lineFits(fenceWorld, [5.99, 3.5], [6.5, 3.5], 40) === true, "lineFits: a slide west across the post is closed, east is open");
}
{ // a goal point 0.12 from a pillar's side (the body would stand 0.18 inside it): the route ends at the cell's centre, not on the point (Hana Vane of Ashglade pressed on the pillar for ever)
  const pillarWorld = worldOf([[2, GROUND, 4, 2, GROUND + 1, 4]]), r = findRoute(pillarWorld, {x: 3.3, y: 40, z: 3.88}, [2.47, 3.88]);
  check(r.complete && r.points.length === 1 && r.points[0][0] === 2.5 && r.points[0][2] === 3.5, "a goal point inside a pillar's reach: the route ends at the cell's centre " + JSON.stringify(r.points));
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

{ // water: a lake one block deep is waded (the bed is walked), deeper water is swum (a surface node), a bank the player could not pull out onto is not left by swimming
  const lake = (depth, bank = GROUND) => ({getBlock: (x, y, z) => (x >= 3 && x <= 5 ? (y < GROUND - depth ? ID.stone : y < GROUND ? ID.water_8 : 0) : y < bank ? ID.stone : 0)}); // lake cells x 3..5, the water surface at GROUND, the ground top at `bank`
  const across = world => findRoute(world, {x: 0.5, y: bank(world), z: 0.5}, [8.5, 0.5], {margin: 3}), bank = world => (world.getBlock(0, GROUND, 0) ? GROUND + 1 : GROUND);
  check(standLevels(lake(1), 4, 0, 36, 45).join() === "39", "a lake of one block of water: the bed is walked (waded)");
  check(standLevels(lake(2), 4, 0, 36, 45).join() === "", "a lake of two blocks of water: no bed to stand on");
  check(waterSurfaces(lake(2), 4, 0, 36, 45).join() === "40" && waterSurfaces(lake(1), 4, 0, 36, 45).length === 0 && waterSurfaces(lake(2), 8, 0, 36, 45).length === 0, "waterSurfaces: the top of two blocks of water is a swimming level; one block and dry ground are not");
  check(surfaceOver(lake(2), 4, 0, 38) === 40 && surfaceOver(lake(2), 8, 0, 40) === null, "surfaceOver: the surface over a body in the water, null on dry ground");
  check(lineSwimmable(lake(2), [3.5, 0.5], [5.5, 3.5], GROUND) && !lineSwimmable(lake(2), [2.5, 0.5], [5.5, 0.5], GROUND), "lineSwimmable: a line over water yes, a line that starts on the bank no");
  const deepRoute = across(lake(2));
  check(deepRoute.complete && deepRoute.points.some(p => p[0] >= 3 && p[0] <= 6 && p[1] === GROUND), "a lake of two blocks across the way: a complete route that swims over it (a point on the water surface)");
  check(across(lake(1)).complete, "the same lake one block deep is waded");
  check(!across(lake(2, GROUND + 1)).complete, "a bank one block above the water is not climbed out of (the player's pull-out reaches 0.3 above the surface)");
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
  const {Bodies, blockThere, climbY, RUN_MAX} = await import("../src/game/frontier/world/bodies.js");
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
  { // a climb intent for a body 50 blocks from the ladder: it walks (a step of a second moves it at most RUN_MAX blocks), it is not set on the rung (the regression: a miner who could not reach the pit jumped 50 blocks)
    const ground = {getBlock: (x, y) => (y < 40 ? ID.stone : 0), getLight: () => ({sky: 15, block: 0})}, far = new Bodies({g: {world: ground, mobs: {skyScale: 1}}, events: [], state: null});
    const f = {person: {id: 6, name: "Bo"}, town: {id: 0}, mob: {body: {x: 60.5, y: 40, z: 20.5, vx: 0, vy: 0, vz: 0, w: 0.5, h: 1.25, onGround: true}}};
    const bound = RUN_MAX * far.pathSpeed;
    far.step(f, {x: 10.5, z: 20.5, dx: 0, dz: 1, moving: true, doing: "mines", climb: {x: 10.5, z: 20.5, y0: 40, y1: 45, u: 0.5}}, 1, 1, 1.7, false, 40);
    check(Math.hypot(f.mob.body.x - 60.5, f.mob.body.z - 20.5) <= bound && f.mob.body.x > 10.5, `a climber 50 blocks from the ladder walks toward it (moved ${(60.5 - f.mob.body.x).toFixed(1)} blocks in a second), it is not set on the rung`);
  }
  { // a climb down a shaft from the lip: the spot lies below the body, no route over the blocks reaches it, and the body walks straight onto the rung (a waiting body failed every miner's errand: "no way through the blocks")
    const inShaft = (x, y, z) => x === 10 && z === 20 && y >= 36, shaft = {getBlock: (x, y, z) => (inShaft(x, y, z) ? ID.ladder_w : y < 40 ? ID.stone : 0), getLight: () => ({sky: 15, block: 0})};
    const lip = new Bodies({g: {world: shaft, mobs: {skyScale: 1}}, events: [], state: null}), l = {person: {id: 7, name: "Cy"}, town: {id: 0}, mob: {body: {x: 11.5, y: 40, z: 20.5, vx: 0, vy: 0, vz: 0, w: 0.5, h: 1.25, onGround: true}}};
    for (let i = 0; i < 40; i++) lip.step(l, {x: 10.7, z: 20.5, dx: -1, dz: 0, moving: true, doing: "mines", climb: {x: 10.7, z: 20.5, y0: 40, y1: 36, u: 0}}, 0.1, 1, 1.7, false, 40);
    check(Math.abs(l.mob.body.x - 10.7) <= 0.3 && !l.bd?.blocked, `a climber at the lip of a shaft walks onto the ladder (stands at x ${l.mob.body.x.toFixed(2)}, blocked ${JSON.stringify(l.bd?.blocked?.reason)})`);
  }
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
{ // an errand's own seconds: moving and waiting apart
  const {statsSince} = await import("../src/game/frontier/world/bodies.js");
  check(JSON.stringify(statsSince({moving: 50, standing: 12, blocked: 3, resting: 0}, {moving: 20, standing: 12})) === '{"moving":30,"standing":0,"blocked":3,"resting":0}' && statsSince(undefined, undefined).moving === 0, "statsSince: the seconds between two readings of a body's account, per state");
}

{ // walk.js: the work of a search is counted in cells (bodies.js budgets route searches in it, not in milliseconds, so a run does not depend on the machine)
  const open = findRoute(worldOf(), {x: 0.5, y: GROUND, z: 0.5}, [6.5, 0.5]), again = findRoute(worldOf(), {x: 0.5, y: GROUND, z: 0.5}, [6.5, 0.5]), walled = findRoute(worldOf([wall(3, -8, 8)]), {x: 0.5, y: GROUND, z: 0.5}, [6.5, 0.5]);
  check(open.expanded > 0 && open.expanded === again.expanded, "findRoute: expanded is the same on every run (" + open.expanded + " cells for 6 blocks of open ground)");
  check(walled.expanded > open.expanded, "findRoute: a search round a wall takes more cells (" + walled.expanded + ") than an open one");
}

{ // a wall longer than the search window: the first search is clipped, the second (wide) one goes round it
  const {Bodies} = await import("../src/game/frontier/world/bodies.js"), world = worldOf([[3, GROUND, -30, 4, GROUND + 2, 30]]), from = {x: 2.5, y: GROUND, z: 0.5};
  const narrow = findRoute(world, from, [8.5, 0.5]), wide = findRoute(world, from, [8.5, 0.5], {margin: 48});
  check(!narrow.complete && narrow.clipped && wide.complete && !wide.clipped, "findRoute: a 2-wide 3-high wall of 61 blocks is not passed in the default window (clipped), is in a window of 48");
}

{ // schedule.js: people at an exact place (a table, a bench, a lamp) are never moved, and the others step round them
  const {separate} = await import("../src/game/frontier/world/schedule.js"), out = separate([{x: 0, z: 0, moving: false, exact: true}, {x: 0.2, z: 0, moving: true}, {x: 0.1, z: 0, moving: false, exact: true}]);
  check(out[0].join() === "0,0" && out[2].join() === "0.1,0" && Math.hypot(out[1][0] - out[0][0], out[1][1] - out[0][1]) >= 0.5, "separate: exact people stay where they are (two exact ones too), a walker is pushed out of them");
}

{ // bodies.js restTop: a sitter finds the bench while the plan's lift is still small, when the intent says the full height (liftTo)
  const {Bodies} = await import("../src/game/frontier/world/bodies.js"), world = worldOf([[5, GROUND, 5, 5, GROUND, 5]]), bodies = new Bodies({g: {world}, events: [], state: null}), e = {person: {id: 3, name: "Ila"}, town: {id: 0}, bd: {}};
  const at = (lift, liftTo) => bodies.restTop(e, {x: 5.5, z: 5.5, lift, liftTo, doing: "sits on the bench"}, 5.5, 5.5, GROUND); // a full cube stands in for the bench: its top is 1 above the plan's floor
  check(at(0.1, 1) === GROUND + 1 && at(1, undefined) === GROUND + 1, "restTop: the seat is found at 10% of the lift when the full height is given, and at the full lift without it");
  check(at(0.1, undefined) === null, "restTop: without the full height a small lift finds no seat (what the intent has to carry)");
}

{ // bodies.js: path speed, path wear, light (pure parts)
  const {isPathId, wearLifetime, lightLevel, sees, needsSight} = await import("../src/game/frontier/world/bodies.js");
  check(isPathId(ID.path) && !isPathId(ID.stone) && !isPathId(0), "isPathId: the trodden path is a path; stone and air are not");
  check(wearLifetime(10, 20, 7, 1000) === wearLifetime(10, 20, 7, 1000) && wearLifetime(10, 20, 7, 1) === 1, "wearLifetime: the same for the same cell, 1 when every crossing wears");
  check(wearLifetime(10, 20, 7, 1000) !== wearLifetime(10, 21, 7, 1000) || wearLifetime(11, 20, 7, 1000) !== wearLifetime(10, 20, 7, 1000), "wearLifetime: cells differ");
  const lives = Array.from({length: 4000}, (_, i) => wearLifetime(i, i * 7 % 311, 7, 100)), mean = lives.reduce((a, b) => a + b, 0) / lives.length;
  check(lives.every(n => n >= 1) && mean > 70 && mean < 130, "wearLifetime: about 'oneIn' crossings on average (" + mean.toFixed(1) + " for 100)");
  check(lightLevel({sky: 15, block: 0}, 0.15) === 2.25 && lightLevel({sky: 0, block: 12}, 0.15) === 12 && lightLevel({sky: 0, block: 0}, 1) === 0, "lightLevel: moon, torch, closed cellar");
  check(sees(2.25, false) && !sees(0.4, false) && !sees(1.2, true) && sees(1.6, true), "sees: moonlight yes, near dark no, and a little more to see again");
  const {seesToWork} = await import("../src/game/frontier/world/bodies.js");
  check(seesToWork(15) &&!seesToWork(2.25) && !seesToWork(4) && seesToWork(4.5) && seesToWork(12), "seesToWork: daylight yes, the moon's 2.25 no (it can walk, not work), the game's DARK_SPAWN 4 itself is dark, a lamp yes");
  check(needsSight({moving: false, act: "pick"}) && !needsSight({moving: true, act: "pick"}) && !needsSight({moving: false, lift: 0.6, act: "sleep"}) && !needsSight({moving: false}), "needsSight: an act in place yes; walking, asleep, nothing no");
}

{ // a wall of 201 blocks: the search window doubles frame by frame until the way round is found; a goal walled off ends once with a report
  const {Bodies} = await import("../src/game/frontier/world/bodies.js"), world = worldOf([[3, GROUND, -100, 4, GROUND + 2, 100]]), events = [], bodies = new Bodies({g: {world}, events, state: null});
  bodies.rt.events = events; const e = {person: {id: 9, name: "Ora"}, town: {id: 0}}, st = {}, b = {x: 2.5, y: GROUND, z: 0.5}, w = {x: 8.5, z: 0.5};
  let frames = 0; for (; frames < 10 && !(st.route && !st.blocked && st.route.points.at(-1)[0] === 8.5); frames++) { bodies.clock += 1; bodies.searchBank = 1e9; bodies.findRouteFor(e, st, b, w); }
  check(frames <= 6 && st.route && !st.blocked, "a 201-block wall: a complete route after " + frames + " searches (window 12, 24, 48, 96, 128)");
  const ring = worldOf([[3, GROUND, -100, 4, GROUND + 2, 100], [3, GROUND, 99, 40, GROUND + 2, 100], [3, GROUND, -100, 40, GROUND + 2, -99], [40, GROUND, -100, 41, GROUND + 2, 100]]), ev2 = [], bw = new Bodies({g: {world: ring}, events: ev2, state: null}), sw = {};
  bw.rt.events = ev2; for (let i = 0; i < 12; i++) { bw.clock += 3; bw.searchBank = 1e9; bw.findRouteFor(e, sw, b, w); }
  check(sw.blocked && ev2.filter(v => /cannot get/.test(v.text ?? "")).length === 1, "a goal walled off completely: blocked, said once");
}

{ // bodies.js: a body that cannot see to work asks for light (entry.needsLight) and knows the nearest lamp
  const {Bodies} = await import("../src/game/frontier/world/bodies.js"), world = worldOf([[6, GROUND, 4, 6, GROUND, 4]]), bodies = new Bodies({g: {world, mobs: {skyScale: 0.15}}, events: [], state: null});
  const e = {person: {id: 4, name: "Siv"}, town: {id: 0}, mob: {body: {x: 5.5, y: GROUND, z: 5.5, h: 1.25}}}, st = {}, lit = {...world, getLight: () => ({sky: 0, block: 0}), getBlock: (x, y, z) => (x === 7 && y === GROUND && z === 5 ? ID.torch : world.getBlock(x, y, z))};
  bodies.g.world = {...lit, getLight: () => ({sky: 0, block: 0})};
  bodies.watchLight(e, st, {moving: false, act: "hammer"});
  check(st.dim && st.interrupt?.why === "dark" && e.needsLight?.lamp?.join() === "7,40,5", "needsLight: in the dark with an act, the entry asks for light and names the nearest lamp (" + JSON.stringify(e.needsLight?.lamp) + ")");
  bodies.g.world = {...lit, getLight: () => ({sky: 0, block: 14})};
  bodies.watchLight(e, st, {moving: false, act: "hammer"});
  check(!st.dim && e.needsLight === null && st.interrupt === null, "needsLight: by a lamp the request and the interrupt are gone");
}

if (failed) { console.log(failed + " FAILED"); process.exit(1); }
console.log("all ok");
