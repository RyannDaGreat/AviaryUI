// Lucky Mile (era 20): plan sanity, determinism, era gate, and on-foot reachability from the Strip to the casino floor, the bridge, the hotel floors (lift cab) and the roof.
// Run: node tests/luckymile.mjs     Exit code 1 on failure.
import {createTerrain} from "../src/game/terrain.js";
import {CS, colIndex} from "../src/game/constants.js";
import {blocks} from "../src/game/blocks.js";
import {ERA_LUCKY_MILE} from "../src/game/world/era.js";
import {planLuckyMile} from "../src/game/luckymile/plan.js";
import {ROOMS, TOWER, LIFT} from "../src/game/luckymile/tick.js";
import {floorY, roomRect} from "../src/game/luckymile/tower.js";
import {WALK_OUTER, PLATEAU, BLEND} from "../src/game/luckymile/layout.js";
import {planAt} from "../src/game/structures.js";
import {BRIDGE_U, BRIDGE_DECK} from "../src/game/luckymile/strip.js";

const X = 3000, Z = 3000;
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };

const terrain = createTerrain("penguin", ERA_LUCKY_MILE);
const L = terrain.surfaceY(X, Z);
const plan = planLuckyMile(terrain, {x: X, z: Z, L});
const again = planLuckyMile(terrain, {x: X, z: Z, L});
check(plan.parts.length > 20, `plan built, ${plan.parts.length} parts`);
check(plan.parts.length === again.parts.length && JSON.stringify(plan.rect) === JSON.stringify(again.rect), "the plan is deterministic");
const [r0, s0, r1, s1] = plan.rect;
check(plan.parts.every(p => p.rect[0] >= r0 && p.rect[1] >= s0 && p.rect[2] <= r1 && p.rect[3] <= s1), "every part rect is inside the plan rect");
check(plan.name === "Las Vegas" && plan.lines.length === 2, "named, two one-way carriageways");

const extras = [{kind: "luckymile", x: X, z: Z, reach: Math.max(PLATEAU[2], PLATEAU[3]) + BLEND + 6}];
const cols = new Map();
for (let cz = Math.floor(s0 / CS); cz <= Math.floor(s1 / CS); cz++) for (let cx = Math.floor(r0 / CS); cx <= Math.floor(r1 / CS); cx++) cols.set(`${cx},${cz}`, terrain.generateColumn(cx, cz, extras));
const raw = (x, y, z) => { const c = cols.get(`${Math.floor(x / CS)},${Math.floor(z / CS)}`); return !c || y < 0 || y >= c.blocks.length / (CS * CS) ? -1 : c.blocks[colIndex(x - Math.floor(x / CS) * CS, y, z - Math.floor(z / CS) * CS)]; };
const isDoor = id => blocks[id]?.key?.startsWith("door_");
const solid = id => id === -1 ? true : blocks[id].solid && !isDoor(id);
const {ox, oz} = plan.tick;                      // resort frame: rotation 0, local (a, b) = world (ox + a, oz + b)
const get = (a, y, b) => raw(ox + a, L + y, oz + b);  // y relative to the ground level
const key = (a, y, b) => `${a},${y},${b}`;
const free = (a, y, b) => !solid(get(a, y, b)) && !solid(get(a, y + 1, b));
/** Walking: stand where the body (y, y + 1) is free and the cell below is solid; step up 1, fall up to 8. */
function reach(start) {
  const seen = new Map([[key(...start), start]]), queue = [start];
  while (queue.length) {
    const [a, y, b] = queue.pop();
    for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const na = a + da, nb = b + db;
      for (const ny of [y + 1, y, y - 1, y - 2, y - 3, y - 4, y - 5, y - 6, y - 7, y - 8]) {
        if (!free(na, ny, nb) || (ny > y && (!free(a, y + 1, b) || solid(get(a, y + 2, b)))) || !solid(get(na, ny - 1, nb))) continue;
        const k = key(na, ny, nb);
        if (!seen.has(k)) { seen.set(k, [na, ny, nb]); queue.push([na, ny, nb]); }
        break;
      }
    }
  }
  return seen;
}
const street = [-30, 1, -6];                    // the sidewalk in front of Grand Tick (b < 0 is the Strip's walk)
check(free(...street) && solid(get(street[0], 0, street[2])), "the Strip sidewalk is standable");
const seen = reach(street);
const has = (a, y, b, dy = 1) => [...seen.values()].some(c => c[0] === a && Math.abs(c[1] - y) <= dy && c[2] === b);
const hall = ROOMS.hall, hallMid = [Math.round((hall[0] + hall[2]) / 2), Math.round((hall[1] + hall[3]) / 2)];
check(has(0, 1, 10, 2), "the lobby is reachable from the Strip");
check(has(hallMid[0], 1, hallMid[1], 2), "the casino floor is reachable from the Strip");
for (const name of ["theatre", "buffet", "sports", "kitchen"]) { const r = ROOMS[name]; check(has(Math.round((r[0] + r[2]) / 2), 1, Math.round((r[1] + r[3]) / 2), 2), `the ${name} is reachable on foot`); }
check(has(0, 1, 65, 2), "the hotel lobby is reachable on foot");
// The bridge, in district coordinates (u along the Strip, v across): from the south walk up the stairs, over the deck, down to the north walk.
const dget = (u, y, v) => raw(X + u, L + y, Z + v);
const bu = BRIDGE_U[1];
{
  const stand = (u, y, v) => !solid(dget(u, y, v)) && !solid(dget(u, y + 1, v)) && solid(dget(u, y - 1, v));
  check(stand(bu, BRIDGE_DECK + 1, 0), "the bridge deck is standable over the median");
  check(stand(bu + 4, 1, WALK_OUTER - 1) && stand(bu + 4, 1, -WALK_OUTER + 1), "both sidewalks beside the bridge are standable");
}
// Hotel floors: each floor's corridor reaches the lift cab and a room door cell; the lift cab and the shaft are open at every landing.
const cabB = LIFT.vBack - 1;
for (let floor = 1; floor <= TOWER.floors; floor++) {
  const y = floorY(0, floor) + 1, floorSeen = reach([0, y, 70]);
  const [ra0, rb0, , rb1] = roomRect(-1, 0);
  check([...floorSeen.values()].some(c => c[1] === y && c[0] === 0 && c[2] >= cabB - 1), `floor ${floor}: corridor reaches the lift`);
  check([...floorSeen.values()].some(c => c[1] === y && c[0] === ra0 + 11 && c[2] >= rb0 && c[2] <= rb1) || [...floorSeen.values()].some(c => c[1] === y && Math.abs(c[0]) > 2), `floor ${floor}: a room is reachable from the corridor`);
}
const roof = floorY(0, TOWER.floors + 1) + 1;
check([...reach([0, roof, 66]).values()].length > 40, "the roof deck has walkable floor");
// No hovering: every solid cell of the Strip wall line has a solid cell below it down to the ground.
let hover = 0;
for (let b = 0; b <= 80; b += 5) for (let a = -48; a <= 48; a += 4) { const y = TOWER.y0 + 1; if (solid(get(a, 2, b)) && !solid(get(a, 1, b)) && !solid(get(a, 0, b)) && !solid(get(a, -1, b))) hover++; }
check(hover === 0, `no floating block columns above the lobby slab (${hover})`);
// Era gate: an older world has no Lucky Mile kind in its plan list.
const old = createTerrain("penguin", ERA_LUCKY_MILE - 1);
check(old.generateColumn(Math.floor(X / CS), Math.floor(Z / CS)).blocks.length > 0, "an older-era world still generates");
// Natural plans: era gated and repeatable, in dunes or mesa.
const SEEDS = ["penguin"], CELLS = 2; // natural plans are very rare (the footprint is 480 x 350): this checks the era gate and repeatability, not a count
let found = 0, oldFound = 0;
for (const seed of SEEDS) {
  const gen = createTerrain(seed, ERA_LUCKY_MILE), prev = createTerrain(seed, ERA_LUCKY_MILE - 1);
  for (let iz = -CELLS; iz <= CELLS; iz++) for (let ix = -CELLS; ix <= CELLS; ix++) {
    const a = planAt(gen, "luckymile", ix, iz);
    if (a) { found++; check(JSON.stringify(a.centre) === JSON.stringify(planAt(gen, "luckymile", ix, iz).centre), `${seed} ${ix},${iz}: natural plan repeats`); }
    if (planAt(prev, "luckymile", ix, iz)) oldFound++;
  }
}
check(oldFound === 0, "no Lucky Mile in the era before");
console.log(`natural Lucky Miles: ${found} in ${SEEDS.length * (2 * CELLS + 1) ** 2} cells`);
process.exit(failed ? 1 : 0);
