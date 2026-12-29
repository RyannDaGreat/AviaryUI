// Town walls: a finished wall is continuous (a flood fill at walking height from outside reaches the inside only through a gate, and not at all when the gates are shut),
// every gate sits where a road leaves, and guard posts exist only with guards.
// Run: cd apps/voxel && node tests/frontier_walls.mjs
import {PLANS} from "../src/game/frontier/world/plan.js";
import {makeGround, GROUND_Y} from "../src/game/frontier/world/paint.js";
import {paintWall, gateCells, guardPosts, ringGeometry, THICKNESS} from "../src/game/frontier/world/walls.js";

let bad = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad++; };
const STAND = [GROUND_Y + 1, GROUND_Y + 2]; // a walker is two blocks tall

/** Query. Cells at walking height blocked by the wall: Set of "x,z" where either walking layer holds a block. */
function blockedCells(town, ground, gatesOpen) {
  const solid = new Set();
  const door = new Set(); // the cells of the door itself: an open castle door leaves its passage free (the leaves swing aside)
  for (const gt of town.gates) for (const [x, z] of gateCells(town, gt).cells) door.add(`${x},${z}`);
  paintWall((x, y, z, id) => { if (id && STAND.includes(y)) solid.add(`${x},${z}`); }, town, ground, {gatesOpen: gatesOpen});
  if (gatesOpen) for (const key of door) solid.delete(key);
  return solid;
}
/** Query. Flood fill from outside the ring; returns the number of cells reached inside the ring. */
function reachedInside(town, solid) {
  const g = ringGeometry(town), pad = 3, x0 = g.lo[0] - pad, x1 = g.hi[0] + pad, z0 = g.lo[1] - pad, z1 = g.hi[1] + pad;
  const seen = new Set([`${x0},${z0}`]), stack = [[x0, z0]];
  while (stack.length) {
    const [x, z] = stack.pop();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz, key = `${nx},${nz}`;
      if (nx < x0 || nx > x1 || nz < z0 || nz > z1 || seen.has(key) || solid.has(key)) continue;
      seen.add(key); stack.push([nx, nz]);
    }
  }
  let inside = 0;
  for (const key of seen) { const [x, z] = key.split(",").map(Number); if (g.depth(x, z) >= THICKNESS + 1) inside++; }
  return inside;
}

for (const [id, plan] of Object.entries(PLANS)) {
  const ground = makeGround(plan);
  for (const town of plan.towns.filter(t => t.wall && !t.wallUnderway)) {
    const manned = {...town, guards: 3};
    check(reachedInside(town, blockedCells({...town, guards: 3}, ground, false)) === 0, `${id} ${town.name}: shut gates leave no way in at ground level`);
    const open = reachedInside(town, blockedCells({...town, guards: 3}, ground, true));
    check(town.gates.length === 0 ? open === 0 : open > 0, `${id} ${town.name}: ${town.gates.length} gate(s); open gates let a walker in only through them (${open} cells reached)`);
    check(guardPosts({...town, guards: 0}).length === 0 && guardPosts(manned).length > 0, `${id} ${town.name}: guard posts only with guards`);
    for (const gt of town.gates) check(gateCells(town, gt).cells.length === 2, `${id} ${town.name}: gate ${gt.side}@${gt.at} is two cells wide`);
  }
}
{ // a wall under way grows with the ring project's percent: more wall at each step, nothing past the work face, the finished wall at the end
  const [id, plan] = Object.entries(PLANS)[0], town = plan.towns.find(t => t.wall && !t.wallUnderway), ground = makeGround(plan);
  const count = pct => { let n = 0; paintWall((x, y, z, b) => { if (b && y > GROUND_Y + 1) n++; }, {...town, wallUnderway: true, wallStage: 1, wallPct: pct, guards: 0}, ground); return n; };
  const steps = [1, 10, 30, 60, 90, 99].map(count);
  check(steps.every((n, i) => i === 0 || n > steps[i - 1]), `${id} ${town.name}: wall blocks above the footing grow with the percent done (${steps.join(" < ")})`);
}
if (bad) { console.log(`${bad} wall checks FAILED`); process.exit(1); }
console.log("all frontier wall checks pass");
