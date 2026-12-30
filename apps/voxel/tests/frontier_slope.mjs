// A town on a slope: every lot, the square, the lanes and the door paths stand on the ground at their own level (paint.js levelLots, paintLot's footing).
// Checked on the natural ground of the varied land (no pads) for every town of every land plan:
//  - under every lot and the square there is solid ground from the natural ground up to the lot's level (no floating floor, no hollow footing);
//  - the lot is the flat drawing lifted: its blocks are the flat painter's, shifted by (level - GROUND_Y), above the footing;
//  - every lane cell lies on the ground;
//  - every door path steps by at most one block from cell to cell (a villager can walk it).
import {makeGround, paintTown, paintLot, levelLots, doorRoute, laneSetOf, idOf, GROUND_Y} from "../src/game/frontier/world/paint.js";
import {LAND_PLANS} from "../src/game/frontier/world/land/plan.js";
import {LAND_DATA} from "../src/game/frontier/world/land/data.js";
import {createLand} from "../src/game/frontier/world/land/land.js";
import {laneCells} from "../src/game/frontier/world/streets.js";

const WORLD_HEIGHT = 256; // y range searched for a path block in a column
const MAX_STEP = 1; // a villager (and the player) climbs one block at a time
let failed = 0, towns = 0, lots = 0, raised = 0, sunk = 0, worstSteps = 0, worstSpread = 0, stepsOver = 0, doorPaths = 0;
const fail = (msg) => { failed++; if (failed < 30) console.log("FAIL", msg); };

for (const [sim, plan] of Object.entries(LAND_PLANS)) {
  const land = createLand({rivers: LAND_DATA.rivers, towns: plan.towns, pads: false}), ground = makeGround(plan, land);
  levelLots(plan, ground);
  for (const town of plan.towns) {
    towns++;
    const cells = new Map();
    paintTown((x, y, z, id) => cells.set(`${x},${y},${z}`, id), () => {}, town, ground, () => true);
    const solidUnder = (x, z, level, what) => {
      if (ground.waterAt(x, z)) return;
      const cutByPath = [...Array(level).keys()].some(y => cells.get(`${x},${y},${z}`) === idOf("path")); // a door path of a lower lot is cut through this margin: its own ground, not a hollow
      for (let y = ground.naturalHeightAt(x, z) + 1; y <= level && !cutByPath; y++) if (!cells.get(`${x},${y},${z}`)) { fail(`${sim} ${town.name} ${what} column ${x},${z} has no ground at y ${y} (level ${level})`); return; }
    };
    for (let z = town.square[1]; z <= town.square[3]; z++) for (let x = town.square[0]; x <= town.square[2]; x++) solidUnder(x, z, town.y, "square");
    for (const lot of town.lots) {
      lots++;
      if (lot.y > GROUND_Y) raised++; else if (lot.y < GROUND_Y) sunk++;
      const heights = []; for (let z = lot.z0; z <= lot.z1; z++) for (let x = lot.x0; x <= lot.x1; x++) if (!ground.waterAt(x, z)) heights.push(ground.naturalHeightAt(x, z));
      if (heights.length) worstSpread = Math.max(worstSpread, Math.max(...heights) - Math.min(...heights));
      for (let z = lot.z0 - 1; z <= lot.z1 + 1; z++) for (let x = lot.x0 - 1; x <= lot.x1 + 1; x++) solidUnder(x, z, lot.y, `lot ${lot.kind}`);
      // the lot is the flat drawing lifted
      const flat = new Map(), lifted = new Map(), {y, ...bare} = lot;
      paintLot((x, yy, z, id) => flat.set(`${x},${yy + y - GROUND_Y},${z}`, id), town, bare);
      paintLot((x, yy, z, id) => lifted.set(`${x},${yy},${z}`, id), town, lot);
      for (const [k, id] of flat) if (lifted.get(k) !== id) { fail(`${sim} ${town.name} lot ${lot.kind} at ${k}: flat+lift ${id}, lot ${lifted.get(k)}`); break; }
    }
    for (const lane of town.lanes ?? []) for (const [x, z] of laneCells(lane, lane.from, lane.to)) {
      const inSquare = x >= town.square[0] && x <= town.square[2] && z >= town.square[1] && z <= town.square[3], want = inSquare ? town.y : ground.waterAt(x, z) ? ground.waterY(x, z) /* a lane over water is a plank walk at the water's level */ : ground.heightAt(x, z);
      if (cells.get(`${x},${want},${z}`) === undefined) fail(`${sim} ${town.name} lane cell ${x},${z} not at y ${want}`);
    }
    const laneSet = laneSetOf(town);
    for (const lot of town.lots) {
      const route = doorRoute(lot, laneSet);
      if (!route) continue;
      doorPaths++;
      let prev = lot.y;
      for (const [x, z] of [...route.cells, route.lane]) {
        const top = [...Array(WORLD_HEIGHT).keys()].filter(yy => cells.get(`${x},${yy},${z}`) === idOf("path")).pop();
        if (top === undefined) { if (!ground.waterAt(x, z) && !town.lots.some(l => x >= l.x0 - 1 && x <= l.x1 + 1 && z >= l.z0 - 1 && z <= l.z1 + 1)) fail(`${sim} ${town.name} lot ${lot.kind} door path has no path block at ${x},${z}`); break; }
        const step = Math.abs(top - prev); prev = top; worstSteps = Math.max(worstSteps, step);
        if (step > MAX_STEP) { stepsOver++; fail(`${sim} ${town.name} lot ${lot.kind} door path steps ${step} blocks at ${x},${z}`); break; }
      }
    }
  }
}
console.log(`${towns} towns, ${lots} lots (${raised} above and ${sunk} below GROUND_Y), widest height spread under one lot ${worstSpread}, ${doorPaths} door paths walked, ${stepsOver} with a step over ${MAX_STEP} (worst ${worstSteps})`);
console.log(failed ? `${failed} FAILED` : "all lots, squares and lanes stand on the ground");
process.exit(failed ? 1 : 0);
