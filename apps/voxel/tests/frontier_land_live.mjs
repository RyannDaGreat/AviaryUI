// The varied Frontier is DRAWN from the baked plan (land/plan.js, the terrain generator) and then kept in step by the runtime with the live plan (worldPlan of the sim's snapshot, as runtime.js take() lays it).
// When the two disagree every lot of every town is repainted over the old drawing at load: houses half drawn, buildings built on top of each other (the owner's "a lot of the houses were broken", "things built on top
// of each other"; Penguin Voxel 2.3.32 shipped a baked plan of which 1 lot of 315 was where the live plan put it). This test holds: (1) at year 100 the live plan's lots are the baked lots, for every sim;
// (2) no two lots of a plan touch, and no two lots paint a different block into the same cell above the ground. Run: node tests/frontier_land_live.mjs   (about 1 minute: it runs every sim for 100 years)
import {createDemoSim} from "../src/game/frontier/world/demosim.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {worldPlan} from "../src/game/frontier/world/layout.js";
import {makeGround, paintLot} from "../src/game/frontier/world/paint.js";
import {LAND_PLANS} from "../src/game/frontier/world/land/plan.js";
import {LAND_DATA} from "../src/game/frontier/world/land/data.js";
import {createLand, siteBlocked, siteSteep} from "../src/game/frontier/world/land/land.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

/** Margin (blocks) kept between two lots: layout.js lays lots with a gap; frontier_lots.mjs counts lots closer than this as touching. */
const LOT_MARGIN = 1;

/**
 * Pure function. Whether two lots touch or overlap (their rectangles, with the margin).
 * @param {{x0: number, z0: number, x1: number, z1: number}} a @param {{x0: number, z0: number, x1: number, z1: number}} b
 * @returns {boolean}
 * @example lotsTouch({x0: 0, z0: 0, x1: 6, z1: 6}, {x0: 5, z0: 5, x1: 11, z1: 11}) // true (a stacked pair)
 * @example lotsTouch({x0: 0, z0: 0, x1: 6, z1: 6}, {x0: 9, z0: 0, x1: 15, z1: 6}) // false
 */
const lotsTouch = (a, b) => a.x0 <= b.x1 + LOT_MARGIN && b.x0 <= a.x1 + LOT_MARGIN && a.z0 <= b.z1 + LOT_MARGIN && b.z0 <= a.z1 + LOT_MARGIN;

/**
 * Query (calls the painter). How many cells above the ground two lots both write a different block into when each is painted alone.
 * @param {object} town @param {object} a @param {object} b - lots of the town @param {object} ground - makeGround result
 * @returns {number} cells
 * @example paintedClash(town, lot, lot, ground) // 0 (a lot never clashes with itself)
 */
function paintedClash(town, a, b, ground) {
  const paint = lot => { const cells = new Map(); paintLot((x, y, z, id) => cells.set(`${x},${y},${z}`, id), town, lot, ground); return cells; };
  const [pa, pb] = [paint(a), paint(b)];
  let n = 0;
  for (const [key, id] of pa) {
    const other = pb.get(key);
    if (other === undefined || !id || !other || id === other) continue;
    const [x, y, z] = key.split(",").map(Number);
    if (y > ground.heightAt(x, z)) n++;
  }
  return n;
}

const siteLand = createLand({rivers: LAND_DATA.rivers}), site = {blocked: siteBlocked(siteLand.buildBlocked, LAND_DATA.sites), wet: siteBlocked(siteLand.wetAt, LAND_DATA.sites), steep: siteSteep(siteLand.steepIn, LAND_DATA.sites)}; // as land/terrain.js frontierSite
for (const [simId, BASE] of Object.entries(LAND_PLANS)) {
  const sim = createDemoSim(simId, DEMO.seed, BASE.simOptions);
  sim.step(DEMO.years * sim.snapshot().daysPerYear);
  const live = worldPlan(sim.snapshot(), BASE.paths, site, new Map()), key = l => `${l.kind.replace(/:\d+$/, "")}@${l.x0},${l.z0},${l.x1},${l.z1},${l.face}`;
  let baked = 0, found = 0;
  for (const t of BASE.towns) { const keys = new Set(live.towns.find(x => x.id === t.id).lots.map(key)); for (const l of t.lots) { baked++; if (keys.has(key(l))) found++; } }
  check(found === baked, `sim ${simId}: the baked plan's ${baked} lots are the live plan's lots at year ${DEMO.years} (${found} are; else run node tests/frontier_land.mjs --write)`);
  const ground = makeGround(BASE, createLand({rivers: LAND_DATA.rivers, towns: BASE.towns, pads: true}));
  let touching = 0, clashing = 0;
  for (const t of BASE.towns) for (let i = 0; i < t.lots.length; i++) for (let j = i + 1; j < t.lots.length; j++) {
    if (lotsTouch(t.lots[i], t.lots[j])) touching++;
    else if (paintedClash(t, t.lots[i], t.lots[j], ground)) clashing++; // lots whose rectangles keep apart can still paint into one another (a footing, a roof, a ramp)
  }
  check(touching === 0 && clashing === 0, `sim ${simId}: no two lots touch (${touching}) or paint into one another (${clashing})`);
}
{ // the test can fail: a lot laid over another is caught, by its rectangle and by its blocks
  const BASE = LAND_PLANS[DEMO.iteration], town = BASE.towns[0], ground = makeGround(BASE, createLand({rivers: LAND_DATA.rivers, towns: BASE.towns, pads: true}));
  const house = town.lots.find(l => l.kind === "house"), stacked = {...house, x0: house.x0 + 3, z0: house.z0 + 3, x1: house.x1 + 3, z1: house.z1 + 3};
  check(lotsTouch(house, stacked), "a house laid three blocks over another house touches it");
  check(paintedClash(town, house, stacked, ground) > 0, "a house laid three blocks over another house paints into it");
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
