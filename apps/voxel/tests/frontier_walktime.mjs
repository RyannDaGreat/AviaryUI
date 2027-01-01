// A walk's seconds are the sum over its route of length / (cell speed x pace x 1.7): the same number a real body takes. Run: node tests/frontier_walktime.mjs
import {routeSeconds} from "../src/game/frontier/world/day/walktime.js";
import {makeHeadTown, spawnBody} from "../src/game/frontier/match/headtown.js";
import {findRoute} from "../src/game/frontier/world/walk.js";
import {WALK_SPEED, paceOf} from "../src/game/frontier/world/life.js";
import {ID} from "../src/game/blocks.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const close = (a, b, tol) => Math.abs(a - b) <= tol;

check(close(routeSeconds([[0, 0, 0], [17, 0, 0]], () => 1, 1, 1.7), 10, 1e-9), "17 blocks of open ground at 1.7 a second take 10 s");
check(close(routeSeconds([[0, 0, 0.5], [10, 0, 0.5]], x => (x < 5 ? 2 : 1), 1, 1), 7.5, 1e-9), "five blocks at double speed and five at normal take 7.5 s");
check(routeSeconds([[0, 0, 0]], () => 1, 1, 1.7) === 0, "a route of one point takes no time");

// a real body on a made path: its game seconds from start to arrival match the route sum
const head = makeHeadTown({simId: "v8", townId: 4}), av = head.av, bodies = av.bodies;
const e = head.entries.find(en => en.person.age >= 18) ?? head.entries[0];
const start = {x: e.town.cx + 0.5, z: e.town.cz + 0.5};
const LENGTH = 24, PATH_FROM = 8, PATH_TO = 20; // blocks walked east; the made path runs between these x offsets
spawnBody(head, e, start);
const b = e.mob.body, floor = Math.round(b.y);
const solidFloor = x => { for (let z = Math.floor(start.z) - 1; z <= Math.floor(start.z) + 1; z++) { for (let y = floor; y < floor + 3; y++) head.world.setBlock(x, y, z, 0); head.world.setBlock(x, floor - 1, z, x >= Math.floor(start.x) + PATH_FROM && x < Math.floor(start.x) + PATH_TO ? ID.path : ID.stone); } };
for (let x = Math.floor(start.x) - 1; x <= Math.floor(start.x) + LENGTH + 1; x++) solidFloor(x);
Object.assign(b, {x: start.x, y: floor, z: start.z, vx: 0, vy: 0, vz: 0});
const goal = {x: start.x + LENGTH, z: start.z};
bodies.refY = floor;
const route = findRoute(head.world, b, [goal.x, goal.z], {speedAt: bodies.speedAt, maxSpeed: bodies.pathSpeed});
const pace = paceOf(e.person), expected = routeSeconds([[b.x, b.y, b.z], ...route.points], bodies.speedAt, pace, WALK_SPEED);
let t = 0; const DT = 0.25, LIMIT = 600;
const intent = {x: goal.x, z: goal.z, dx: 1, dz: 0, moving: true, hidden: false, doing: "is walking", lift: 0, needs: null, climb: null, emergent: true};
while (t < LIMIT) { bodies.frame(DT); const r = bodies.step(e, intent, DT, pace, WALK_SPEED / 1.5, false, floor); t += DT; if (r.arrived) break; } // frame: the search bank of a tick (the game calls it every tick; without it a body that needs a second stretch of route waits for ever, which is what this test did at the player's walk)
console.log(`body ${t.toFixed(2)} s, route sum ${expected.toFixed(2)} s, open ground would be ${(LENGTH / (pace * WALK_SPEED)).toFixed(2)} s`);
check(route.complete, "the route over the made path is complete");
check(close(t, expected, 1.0), "the body's seconds match the route sum (within a second: the arrival frame and the start-up)");
check(t < LENGTH / (pace * WALK_SPEED) - 1, "the made path saved real time");
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
