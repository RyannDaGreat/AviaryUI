// The graveyard of every town (the plan chooses it: graveground.js, layout.js townPlan): in each stored plan, flat Frontier and Varied Land, the graveyard rectangle must be dry, level, on no lot, heap, lane or other town's graveyard,
// outside the square of the town's wall, and near a street; graves lie inside it. Run: node tests/frontier_graveground.mjs
import {SIM_CHOICES} from "../src/game/frontier/world/age.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {LAND_PLANS} from "../src/game/frontier/world/land/plan.js";
import {makeGround} from "../src/game/frontier/world/paint.js";
import {graveSpot} from "../src/game/frontier/world/graves.js";
import {laneCells} from "../src/game/frontier/world/streets.js";
import {GRAVEYARD, GRAVE_ROWS, GRAVES_PER_ROW, graveSpotIn, chooseGrave, placesNear, rectsMeet, distToRect} from "../src/game/frontier/world/graveground.js";
import {createAgeTerrain} from "../src/game/ages/terrainAge.js";
import {ageSeed} from "../src/game/ages/catalog.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
/** Blocks of height a graveyard may rise and fall over its 16 by 40 blocks (invented, not approved by owner: a body walks steps of 1 block, so a slope of 1 in 4 over the 40). */
const MAX_RANGE = 10;
/** Blocks a graveyard may be from the nearest lane cell when no good ground lies nearer (a town with one long street: its wall square is far from most lanes). */
const FAR_STREET = 80;

// graveground.js on its own
check(JSON.stringify(graveSpotIn([92, 244, 107, 283], 9)) === "[94,246]" && graveSpot({grave: [92, 244, 107, 283]}, 0).join() === "92,244", "graveSpotIn: rows of 8, a row every 2 blocks");
check(JSON.stringify(placesNear([0, 0], 2, 2).slice(0, 3)) === "[[0,0],[0,-2],[-2,0]]", "placesNear: nearest first");
check(JSON.stringify(chooseGrave([[0, 0]], {w: 4, d: 4}, r => (r[0] >= 2 ? null : "west"), () => 0)) === "[2,0,5,3]", "chooseGrave: the nearest good place");
check(JSON.stringify(chooseGrave([[0, 0]], {w: 4, d: 4}, r => (r[0] >= 2 ? null : "west"), r => (r[0] === 2 ? 99 : 1))) === "[4,0,7,3]", "chooseGrave: a place near a street wins over a nearer one far from every street");
check(JSON.stringify(chooseGrave([[0, 0]], {w: 4, d: 4}, r => (r[0] >= 2 ? null : "west"), r => 99 + r[0])) === "[2,0,5,3]", "chooseGrave: when no place is near a street, the one nearest a street wins (here the nearest to the start)");
let threw = "";
try { chooseGrave([[0, 0]], {w: 4, d: 4}, () => "always bad", () => 0); } catch (e) { threw = e.message; }
check(/always bad: \d+/.test(threw), "chooseGrave: no ground at all throws and says why");
check(rectsMeet([0, 0, 3, 3], [4, 0, 6, 3], 0) === false && rectsMeet([0, 0, 3, 3], [4, 0, 6, 3], 1) === true && distToRect([0, 0, 3, 3], 6, 7) === 5, "rectsMeet and distToRect");

for (const [label, plans, groundOf] of [["flat", PLANS, p => makeGround(p)], ["land", LAND_PLANS, (p, id) => createAgeTerrain(ageSeed("frontier", id + ":land")).frontierGround]]) {
  for (const id of SIM_CHOICES) {
    const plan = plans[id], ground = groundOf(plan, id), bad = [];
    for (const t of plan.towns) {
      const [x0, z0, x1, z1] = t.grave ?? [0, 0, -1, -1], tag = `${t.name}`;
      if (x1 - x0 + 1 !== GRAVEYARD.w || z1 - z0 + 1 !== GRAVEYARD.d) { bad.push(`${tag}: no ${GRAVEYARD.w} by ${GRAVEYARD.d} graveyard (${t.grave})`); continue; }
      let wet = 0, lo = Infinity, hi = -Infinity;
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { if (ground.waterAt(x, z)) wet++; const h = ground.heightAt(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (wet) bad.push(`${tag}: ${wet} cells under water`);
      if (hi - lo > MAX_RANGE) bad.push(`${tag}: rises and falls ${hi - lo} blocks`);
      for (const o of plan.towns) {
        if (o.lots.some(l => rectsMeet(t.grave, [l.x0, l.z0, l.x1, l.z1], 1) || (l.heap && rectsMeet(t.grave, l.heap, 1)))) bad.push(`${tag}: on a lot or a heap of ${o.name}`);
        if (o !== t && rectsMeet(t.grave, o.grave, 1)) bad.push(`${tag}: meets the graveyard of ${o.name}`);
      }
      const lanes = t.lanes.flatMap(ln => laneCells(ln, ln.from, ln.to));
      if (lanes.some(([x, z]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)) bad.push(`${tag}: a lane runs through it`);
      const gap = Math.min(...lanes.map(([x, z]) => distToRect(t.grave, x, z)));
      if (gap > FAR_STREET) bad.push(`${tag}: ${gap.toFixed(0)} blocks from the nearest lane cell`);
      const h = (t.wall || t.reach + 6) ; if (rectsMeet(t.grave, [t.cx - h, t.cz - h, t.cx + h, t.cz + h], 0)) bad.push(`${tag}: meets the square of the wall (half ${h})`);
      const last = graveSpot(t, GRAVE_ROWS * GRAVES_PER_ROW - 1);
      if (last[0] < x0 || last[0] > x1 || last[1] < z0 || last[1] > z1) bad.push(`${tag}: the last of ${GRAVE_ROWS * GRAVES_PER_ROW} graves lies outside it`);
    }
    check(bad.length === 0, `${label} ${id}: all ${plan.towns.length} graveyards are dry, level, free, outside the wall and near a street (${bad.length} bad${bad[0] ? ", e.g. " + bad[0] : ""})`);
  }
}
console.log(failed ? `${failed} FAILED` : "all graveyard checks pass");
process.exit(failed ? 1 : 0);
