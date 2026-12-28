// The grown Nookery (era 4): plan sanity, reachability entrance -> basement -> Backrooms seam and back to the exit, furniture counts.
// Run: node tests/superstore_grand.mjs     Exit code 1 on failure.
import {createTerrain} from "../src/game/terrain.js";
import {CS, colIndex, SEA} from "../src/game/constants.js";
import {blocks, ID} from "../src/game/blocks.js";
import {forcedStoreSpec, storeFrameOf, planStore} from "../src/game/superstore/index.js";
import * as lay from "../src/game/superstore/grand/layout.js";
import {GRAND_ROOM_SETS} from "../src/game/superstore/grand/sets.js";
import {drawRoom} from "../src/game/superstore/rooms.js";
import {paletteAt} from "../src/game/furniture/sets.js";
import {ROOM_W, ROOM_D} from "../src/game/superstore/layout.js";

const X = 1160, Z = -480, SIDE = 1, ERA = 4;
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };

const terrain = createTerrain("penguin", ERA);
const spec = forcedStoreSpec({x: X, z: Z, side: SIDE});
const {ox, oz, rot} = storeFrameOf(spec.cx, spec.cz, SIDE);
const L = Math.max(SEA + 1, terrain.surfaceY(X, Z));
const plan = planStore(terrain, {...spec, L});
check(plan && plan.parts.length > 0, `plan built, ${plan?.parts.length} parts`);

// Plan overlap: every part rect lies inside the plan rect.
const [r0, s0, r1, s1] = plan.rect;
check(plan.parts.every(p => p.rect[0] >= r0 && p.rect[1] >= s0 && p.rect[2] <= r1 && p.rect[3] <= s1), "every part rect is inside the plan rect");

// Every room set fits its room (7x7 footprint) - drawn into a probe by the real builder in the world below; here just count and names.
check(GRAND_ROOM_SETS.length >= 20, `${GRAND_ROOM_SETS.length} ordinary room sets (>= 20)`);
check(new Set(GRAND_ROOM_SETS).size === GRAND_ROOM_SETS.length, "room set names are distinct");

// Every room set stays inside its 7 x 7 room (u -1..7 with the side walls, v 0..7 with the back wall) and under the ceiling, for several palettes.
const outside = [];
for (const set of GRAND_ROOM_SETS) for (const seed of [0, 1, 2, 3, 4, 5]) for (const shared of [false, true]) {
  const F = 0, bad = [];
  const mark = (u, y, v) => { if (u < -1 || u > ROOM_W || v < 0 || v > ROOM_D || y < F || y > F + 6) bad.push([u, y, v]); };
  const cells = new Map();
  const f = {
    set: (u, y, v, id) => { mark(u, y, v); cells.set(`${u},${y},${v}`, id); },
    fill: (u0, y0, v0, u1, y1, v1, id) => { mark(u0, y0, v0); mark(u1, y1, v1); for (let u = u0; u <= u1; u++) for (let y = y0; y <= y1; y++) for (let v = v0; v <= v1; v++) cells.set(`${u},${y},${v}`, id); },
    get: (u, y, v) => cells.get(`${u},${y},${v}`) ?? 0,
    face: lf => lf, mb: (key, u, y, v) => mark(u, y, v), spawn: (kind, u, y, v) => mark(u, y, v),
  };
  let n = 0; const rnd = () => ((n = (n * 1103515245 + 12345 + seed) >>> 0) / 4294967296);
  drawRoom(f, F, {set, palette: paletteAt(seed), rnd, shared});
  if (bad.length) outside.push(`${set} seed ${seed} shared ${shared}: ${JSON.stringify(bad.slice(0, 3))}`);
}
check(outside.length === 0, `every room set stays inside its room${outside.length ? ": " + outside.slice(0, 5).join("; ") : ""}`);

// Generate the columns of the store.
const cols = new Map();
const extras = [{kind: "superstore", x: X, z: Z, side: SIDE}];
for (let cz = Math.floor(s0 / CS); cz <= Math.floor(s1 / CS); cz++) for (let cx = Math.floor(r0 / CS); cx <= Math.floor(r1 / CS); cx++) cols.set(`${cx},${cz}`, terrain.generateColumn(cx, cz, extras));
const rot2 = (u, v) => rot === 0 ? [u, v] : rot === 1 ? [-v, u] : rot === 2 ? [-u, -v] : [v, -u];
const get = (u, y, v) => {
  const [dx, dz] = rot2(u, v), wx = ox + dx, wz = oz + dz, col = cols.get(`${Math.floor(wx / CS)},${Math.floor(wz / CS)}`);
  const wy = L + y;
  if (!col || wy < 0 || wy >= col.blocks.length / (CS * CS)) return -1;
  return col.blocks[colIndex(wx - Math.floor(wx / CS) * CS, wy, wz - Math.floor(wz / CS) * CS)];
};
const isDoor = id => blocks[id]?.key?.startsWith("door_");
const solid = id => id === -1 ? true : blocks[id].solid && !isDoor(id);

// Walking: a cell is standable when its body (y, y+1) is free and the cell below is solid. Step up 1 (jump), fall any drop.
const key = (u, y, v) => `${u},${y},${v}`;
const free = (u, y, v) => !solid(get(u, y, v)) && !solid(get(u, y + 1, v));
function reach(start) {
  const seen = new Map([[key(...start), start]]), queue = [start];
  while (queue.length) {
    const [u, y, v] = queue.pop();
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nu = u + du, nv = v + dv;
      for (const ny of [y + 1, y, y - 1, y - 2, y - 3, y - 4, y - 5, y - 6, y - 7, y - 8]) {
        if (!free(nu, ny, nv)) continue;
        if (ny > y && !free(u, y + 1, v) ) continue; // headroom to jump
        if (ny > y && solid(get(u, y + 2, v))) continue;
        if (!solid(get(nu, ny - 1, nv))) { continue; } // nothing under it: it is a fall, handled by the lower candidate
        const k = key(nu, ny, nv);
        if (!seen.has(k)) { seen.set(k, [nu, ny, nv]); queue.push([nu, ny, nv]); }
        break;
      }
    }
  }
  return seen;
}

const entrance = [Math.round((lay.ENTRANCE.u0 + lay.ENTRANCE.u1) / 2), 1, -12];
const start = reach(entrance);
check(start.has(key(...entrance)), `entrance cell ${entrance} is standable`);

// Find the seam cell.
let seam = null;
for (let u = -85; u <= 85 && !seam; u++) for (let v = -2; v <= 75 && !seam; v++) for (let y = -25; y <= -14; y++) if (get(u, y, v) === ID.lim_seam) { seam = [u, y, v]; break; }
check(!!seam, `seam block found at ${seam}`);
if (seam) {
  const near = [...start.values()].filter(([u, y, v]) => Math.abs(u - seam[0]) + Math.abs(v - seam[2]) <= 1 && Math.abs(y - seam[1]) <= 1);
  check(near.length > 0, "the seam is reachable on foot from the entrance");
  const back = near.length ? reach(near[0]) : new Map();
  const exitCell = [Math.round((lay.EXIT.u0 + lay.EXIT.u1) / 2), 1, -12];
  check(back.has(key(...exitCell)), "from the seam the way back reaches the exit door");
}
const levels = [-7, -14, -21].map(y => [...start.values()].some(c => c[1] <= y + 1 && c[1] >= y - 1));
check(levels.every(Boolean), "all three basement levels are reachable");
// Floor 2 and the roof deck.
check([...start.values()].some(c => c[1] >= lay.PL), "the showroom floor is reachable");
check([...start.values()].some(c => c[1] >= lay.RF), "the roof deck is reachable");
process.exit(failed ? 1 : 0);
