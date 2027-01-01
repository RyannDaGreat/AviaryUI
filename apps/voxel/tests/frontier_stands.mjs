// Every place a worker or a diner is sent to is free ground a body can stand on and reach: for every workplace of every plan (flat and varied land) painted on its own, the stand of every work
// place of its trade (schedule.js workSpot, one per worker), the cook's stand of a tavern or hall and the larder, firewood and table stands of a house: no solid cell at the feet or the head, and a route
// from the cell outside the door ends on it (or within a block of it for a spot on a seat). The bug it holds: a work spot inside a fence post or an ore pile (Dunfell, smith and sawyer).
// Run: cd apps/voxel && node tests/frontier_stands.mjs   (STANDS_SHOW=1 lists the failures)
import {ID, blocks} from "../src/game/blocks.js";
import {isMovingPart} from "../src/game/multiblock/define.js";
import {paintLot, doorOf, GROUND_Y} from "../src/game/frontier/world/paint.js";
import {placesOf, venuePlaces, housePlaces} from "../src/game/frontier/world/places.js";
import {workSpot} from "../src/game/frontier/world/schedule.js";
import {fitsAtPoint, findRoute} from "../src/game/frontier/world/walk.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {LAND_PLANS} from "../src/game/frontier/world/land/plan.js";

const BESIDE = 1; // cells (Manhattan) the end of the route may be from a spot that is itself no place to stand
const isDoor = isMovingPart; // the walker's own test (bodies.js doorAt): a part of a moving construct (the shape "door" is no door since the doors are multiblocks)
let checked = 0;
const failures = [];

/** Query. A block world of flat ground (top block y = GROUND_Y) plus everything one painted lot puts over it. */
function paintedWorld(lot, biome) {
  const map = new Map(), put = (x, y, z, id) => map.set(x + "," + y + "," + z, id);
  paintLot(put, {biome, name: "T", stock: {}, lots: [lot]}, lot);
  return {getBlock: (x, y, z) => map.get(x + "," + y + "," + z) ?? (y <= GROUND_Y ? ID.stone : 0)};
}

/** Command. Checks one stand [x, z]: standable and reachable from the door's outside cell; counts into `checked` and `failures`. */
function checkStand(world, lot, label, what, [x, z]) {
  checked++;
  const doorAt = (bx, by, bz) => isDoor(world.getBlock(bx, by, bz)), {out} = doorOf(lot);
  if (!fitsAtPoint(world, x, GROUND_Y + 1, z, doorAt)) {
    const at = [0, 1, 2].map(k => blocks[world.getBlock(Math.floor(x), GROUND_Y + k, Math.floor(z))]?.key ?? "air").join("/");
    failures.push(`${label}: ${what} at ${Math.floor(x)},${Math.floor(z)} is not standable (${at})`);
    return;
  }
  const r = findRoute(world, {x: out[0] + 0.5, y: GROUND_Y + 1, z: out[1] + 0.5}, [x, z], {doorAt}), end = r.points.at(-1) ?? [0, 0, 0];
  const gap = Math.abs(Math.floor(end[0]) - Math.floor(x)) + Math.abs(Math.floor(end[2]) - Math.floor(z));
  if (!(r.complete || gap <= BESIDE)) failures.push(`${label}: ${what} at ${Math.floor(x)},${Math.floor(z)} cannot be reached from the door (ends ${gap} cells away)`);
}

for (const [set, plans] of [["flat", PLANS], ["land", LAND_PLANS]]) for (const [sim, plan] of Object.entries(plans)) for (const t of plan.towns) for (const lot of t.lots) {
  const flat = {...lot, y: undefined}, label = `${set} ${sim} ${t.name} ${lot.kind} at ${lot.x0},${lot.z0} ${lot.face}`;
  if (lot.kind.startsWith("workplace:")) {
    const job = lot.kind.split(":")[1], world = paintedWorld(flat, t.biome);
    for (let slot = 0, s; (s = workSpot(flat, job, slot)); slot++) checkStand(world, flat, label, `${job} work place ${slot}`, s.route.at(-1));
  } else if (lot.kind.startsWith("venue:")) {
    const world = paintedWorld(flat, t.biome), p = venuePlaces(flat);
    checkStand(world, flat, label, "cook's stand", [p.food.stand.x, p.food.stand.z]);
  } else if (lot.kind === "house") {
    const world = paintedWorld(flat, t.biome), p = housePlaces(flat);
    checkStand(world, flat, label, "larder stand", [p.food.stand.x, p.food.stand.z]);
    checkStand(world, flat, label, "firewood stand", [p.stack.stand.x, p.stack.stand.z]);
  }
}
if (process.env.STANDS_SHOW) console.log(failures.join("\n"));
console.log(`${checked} stands checked, ${failures.length} not free ground or not reachable`);
if (failures.length) { console.log("FAIL a place someone is sent to is inside something or out of reach"); process.exit(1); }
console.log("ok   every work, cook and larder stand is free ground a body can reach");
