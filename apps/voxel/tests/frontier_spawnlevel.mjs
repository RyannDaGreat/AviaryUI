// A villager is never put inside solid ground. life.js show() took the soles' level from the plan's ground (standY) without asking the world: a lot only the live plan has is levelled to the median natural height
// under it (paint.js levelLots) and the land there was never built to that level, so the body started inside the ground and every route from it failed ("the spot is inside dirt").
// Checks (Avatars.show on a fake world): plan floor = land -> feet on the land; plan floor 2 under the land -> no body and ONE town-log line, never a body inside the ground; plan floor 2 over the land -> feet on the land;
// a lake cell keeps its swimmer; a body carried in arms keeps its carrier's y. Exit code 1 on a failure.
// Run: node tests/frontier_spawnlevel.mjs
import {Avatars} from "../src/game/frontier/world/life.js";
import {fitsAtPoint} from "../src/game/frontier/world/walk.js";
import {ID} from "../src/game/blocks.js";

const LAND_TOP = 40, X = 808.5, Z = 447.5; // y of the top block of the land; the cell of the page's stuck villagers
const landWorld = (top, bed = null) => ({getBlock: (x, y, z) => (y <= (bed ?? top) ? ID.dirt : bed !== null && y <= top ? ID.water_8 : 0)});
const fakeAvatars = (world, planFloor) => {
  const spawned = [], events = [];
  const mobs = {spawn: (kind, x, y, z) => { const m = {x, y, z, model: {group: {scale: {setScalar() {}}}}}; spawned.push(m); return m; }};
  const av = {g: {mobs, world}, kept: new Map(), pass: 0, noBody: new Set(), openDoors: () => false, rt: {events, state: {snap: {day: 3}}}, standY: () => planFloor + 1};
  av.spawnY = Avatars.prototype.spawnY; av.tellNoBody = Avatars.prototype.tellNoBody;
  return {av, spawned, events};
};
const person = {id: 7, name: "Vera Stone", age: 30, job: "fisher"};
const entry = () => ({person, town: {id: 0}, indoors: false});
const show = (av, where = {x: X, z: Z}) => { const e = entry(); Avatars.prototype.show.call(av, e, where); return e; };
let failures = 0;
const check = (name, ok, detail = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${name} ${detail}`); };

{ const {av, spawned} = fakeAvatars(landWorld(LAND_TOP), LAND_TOP); const e = show(av);
  check("plan floor = land: feet on the land", e.mob && spawned[0].y === LAND_TOP + 1, `y ${spawned[0]?.y}`); }
{ const world = landWorld(LAND_TOP), {av, spawned, events} = fakeAvatars(world, LAND_TOP - 2); const e = show(av); show(av);
  check("plan floor 2 under the land: no body", !e.mob && spawned.length === 0, `spawned ${spawned.length}, feet would be ${LAND_TOP - 1} (fits: ${fitsAtPoint(world, X, LAND_TOP - 1, Z)})`);
  check("... told to the town once", events.length === 1 && events[0].text.includes("has no body") && events[0].actors[0] === 7 && events[0].body === true, `${events.length} events`); }
{ const {av, spawned} = fakeAvatars(landWorld(LAND_TOP), LAND_TOP + 2); const e = show(av);
  check("plan floor 2 over the land: feet on the land", e.mob && spawned[0].y === LAND_TOP + 1, `y ${spawned[0]?.y}`); }
{ const bed = 37, top = 39, {av, spawned} = fakeAvatars(landWorld(top, bed), bed); const e = show(av);
  check("lake cell (bed 37, water to 39): the swimmer is kept", e.mob && spawned[0].y === bed + 1, `y ${spawned[0]?.y}`); }
{ const {av, spawned} = fakeAvatars(landWorld(LAND_TOP), LAND_TOP - 2); show(av, {x: X, z: Z, carrier: {body: {x: X, y: LAND_TOP + 1, z: Z}}});
  check("carried: starts in the carrier's arms", spawned.length === 1 && spawned[0].y === LAND_TOP + 1, `y ${spawned[0]?.y}`); }
console.log(failures ? `FAIL: ${failures} checks` : "PASS");
process.exit(failures ? 1 : 0);
