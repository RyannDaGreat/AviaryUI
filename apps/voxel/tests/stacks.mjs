// The Stacks level, in node: every Places row stands on a free spot with ground under it, the origin zones have the kinds the rows need, the
// upside-down room of every world is flipped inside and normal outside its doors, the stair tower reaches the roof, and the roof closet's portal exists.
// Run: node tests/stacks.mjs     Exit code 1 on any failure.
import {createTerrain} from "../src/game/terrain.js";
import {blocks} from "../src/game/blocks.js";
import {CS, colIndex} from "../src/game/constants.js";
import {STACKS} from "../src/game/liminal/levels/stacks/index.js";
import {STOREY, STOREYS, ZONE_KIND, FIXED_INVERTED, zoneKind, ringStep, RING_FROM, RING_SIDE} from "../src/game/liminal/levels/stacks/terrain.js";
import {seedToInt} from "../src/game/noise.js";

/** Steps in the ring of a tower (a storey's climb: one step up per step). */
const RING_STEPS = STOREY;
const SEEDS = ["penguin", "walrus", "lemming"];
let failed = 0;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failed++; };

for (const name of SEEDS) {
  const terrain = createTerrain(`age:stacks:${name}`), gen = terrain.liminal, seed = seedToInt(name);
  const cols = new Map();
  const blockAt = (x, y, z) => {
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS), key = `${cx},${cz}`;
    if (!cols.has(key)) cols.set(key, terrain.generateColumn(cx, cz).blocks);
    return cols.get(key)[colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)];
  };
  const solid = (x, y, z) => !!blocks[blockAt(Math.floor(x), Math.floor(y), Math.floor(z))]?.solid;

  check(zoneKind(seed, 0, 0) === ZONE_KIND.ATRIUM && zoneKind(seed, -1, 0) === ZONE_KIND.ARCHIPELAGO && zoneKind(seed, 0, -1) === ZONE_KIND.HALL, `${name}: the zones round the origin are atrium, archipelago and hall`);
  for (const p of STACKS.places) {
    const [x, y, z] = [p.x, p.y, p.z];
    check(!solid(x, y, z) && !solid(x, y + 1, z) && solid(x, y - 1, z), `${name}: place "${p.key}" at ${x},${y},${z} has feet and head free and ground below`);
  }
  const up = STACKS.places.find(p => p.key === "upside");
  check(gen.flipAt(up.x + 4, up.y + 4, up.z) !== null && gen.flipAt(up.x, up.y + 4, up.z) === null, `${name}: the upside-down room is flipped inside its door and normal in the corridor outside (room ${JSON.stringify(FIXED_INVERTED)})`);
  check(gen.flipAt(up.x + 4, up.y + 4, up.z) === 2 * STOREY * FIXED_INVERTED.k + STOREY + 1, `${name}: the room's mirror constant matches its storey`);
  // the stair tower: every step of the ring on every storey is a stair block and the well is open
  let stairs = 0, wellOpen = true;
  for (let k = 0; k < STOREYS - 1; k++) for (let dz = RING_FROM; dz < RING_FROM + RING_SIDE; dz++) for (let dx = RING_FROM; dx < RING_FROM + RING_SIDE; dx++) {
    const step = ringStep(dx, dz);
    if (step >= 0 && blocks[blockAt(dx, k * STOREY + step, dz)]?.key?.startsWith("stone_stair")) stairs++;
    if (step < 0 && solid(dx, k * STOREY + 5, dz)) wellOpen = false;
  }
  check(stairs === (STOREYS - 1) * RING_STEPS && wellOpen, `${name}: every step of the tower is a stair block (${stairs} of ${(STOREYS - 1) * RING_STEPS}) and the well is open`);
  const portal = STACKS.portals().find(p => p.id === "roof_closet"), found = [-3, -2, -1, 0, 1, 2, 3].map(d => blocks[blockAt(portal.at[0], portal.at[1] + d, portal.at[2])]).find(b => b?.liminal === "portal");
  check(!!found && gen.portalAt(portal.at[0], portal.at[1], portal.at[2])?.to === "yellowrooms", `${name}: the roof closet holds a portal to the Yellow Rooms`);
}

// the ring is one path: step i + 1 is next to step i, and the last step is next to the first (which lies a storey higher)
{
  const at = new Map();
  for (let dz = RING_FROM; dz < RING_FROM + RING_SIDE; dz++) for (let dx = RING_FROM; dx < RING_FROM + RING_SIDE; dx++) { const i = ringStep(dx, dz); if (i >= 0) at.set(i, [dx, dz]); }
  const next = i => at.get((i + 1) % RING_STEPS), adjacent = i => Math.abs(at.get(i)[0] - next(i)[0]) + Math.abs(at.get(i)[1] - next(i)[1]) === 1;
  check(at.size === RING_STEPS && [...at.keys()].every(adjacent), "the tower's ring is one closed path of twelve steps, each next to the one after");
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
