// The birth day at home (scenes/births.js): pure plan checks. Usage: node apps/voxel/tests/frontier_scene_births.mjs
import {sideSpot, walkerOf, planBirth, FIRST_VISIT, VISIT_GAP, VISIT_STAY, WALK, SIDE_SPOT, VISIT_OUT, GATHER_OUT} from "../src/game/frontier/world/scenes/births.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

check("sideSpot: the first two stand left and right of the mother, the third a step further back", JSON.stringify([sideSpot([0, 0], [0, 1], 0), sideSpot([0, 0], [0, 1], 1), sideSpot([0, 0], [0, 1], 2)]) === JSON.stringify([[-SIDE_SPOT, 0], [SIDE_SPOT, 0], [-SIDE_SPOT, -0.7]]));
const w = walkerOf(2, [[0, 0], [14, 0]], 1.5, 4);
check("walkerOf: out of sight before, walking out, standing as told, walking back, out of sight again", w.at(1) === null && near(w.at(2 + 5 / WALK).x, 5) && w.at(2 + 14 / WALK + 1).yaw === 1.5 && w.at(2 + 14 / WALK + 4 + 1).moving === true && w.at(w.endAt) === null);
check("walkerOf: without a stay they stand on for ever", walkerOf(0, [[0, 0], [14, 0]], 0, null).at(1000).moving === false);

const pathTo = (a, b) => [a, b], front = [0, 3], plan = planBirth({front, out: [0, 1], mother: [0, -20], household: [[5, -20], [-6, -20]], visitors: [[20, 3], [-20, 3], [0, 40]], pathTo});
check("planBirth: the gather spot is out in the lane in front of the door", near(plan.gather[1], 3 + GATHER_OUT) && near(plan.gather[0], 0));
check("planBirth: mother and household are at the door and stand there, the mother facing out", (() => { const t = 200; return [plan.mother, ...plan.household].every(p => p.at(t).moving === false) && near(plan.mother.at(t).x, 0); })());
check("planBirth: the visitors come one at a time (the second sets out a gap after the first) and go when they have looked", (() => {
  const v = plan.visitors, standing = t => v.map(x => { const p = x.at(t); return p && !p.moving; });
  const L = Math.hypot(20, 3 + GATHER_OUT + VISIT_OUT - 3) / WALK, first = FIRST_VISIT + L + 1, second = first + VISIT_GAP;
  return v[0].at(FIRST_VISIT - 0.1) === null && v[1].at(FIRST_VISIT + VISIT_GAP - 0.1) === null && standing(first)[0] === true && !standing(first)[1] && standing(second)[1] === true && v[0].at(FIRST_VISIT + L + VISIT_STAY + L + 1) === null;
})());
check("planBirth: nobody jumps (no step between two close moments is over a fifth of a block)", (() => {
  let worst = 0;
  for (const p of [plan.mother, ...plan.household, ...plan.visitors]) { let prev = null; for (let t = 0; t < plan.duration; t += 0.05) { const q = p.at(t); if (q && prev) worst = Math.max(worst, Math.hypot(q.x - prev.x, q.z - prev.z)); prev = q; } }
  return worst < 0.2;
})());
check("planBirth: the scene lasts past the last visitor's leaving", plan.duration > FIRST_VISIT + 2 * VISIT_GAP + VISIT_STAY);
check("planBirth: a household of none and no visitors is only the mother", (() => { const p = planBirth({front, out: [0, 1], mother: [0, -2], household: [], visitors: [], pathTo}); return p.household.length === 0 && p.visitors.length === 0 && p.mother.at(0).moving === true; })());

import {bornText} from "../src/game/frontier/world/scenes/births.js";
check("bornText: names the parents, and falls back to the sim words when they are not known", bornText({actors: [9, 2, 3], text: "Sven was born"}, [{id: 2, name: "Ada"}, {id: 3, name: "Bo"}]) === "A child is born to Ada and Bo: Sven was born" && bornText({actors: [9, 2, 3], text: "Sven was born"}, []) === "Sven was born");
if (failed) { console.log(failed + " FAILED"); process.exit(1); }
console.log("all birth scene checks pass");
