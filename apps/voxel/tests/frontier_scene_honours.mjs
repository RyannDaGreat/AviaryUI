// The master rank honoured at the workplace (scenes/honours.js): pure plan checks. Usage: node apps/voxel/tests/frontier_scene_honours.mjs
import {ringSpot, planHonour, standNear, RING, HONOUR_STAY} from "../src/game/frontier/world/scenes/honours.js";
import {liveLine, MASTER_WORDS} from "../src/game/frontier/world/storyview.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

check("ringSpot: the first spot is a RING out, the second a quarter round of four", near(ringSpot([0, 0], 0, 4)[0], RING) && near(ringSpot([0, 0], 1, 4)[1], RING) && near(ringSpot([3, 4], 2, 4)[0], 3 - RING));
const plan = planHonour([10, 10], [[30, 10], [10, 40], [-5, -5]], (a, b) => [a, b]);
check("planHonour: the fellows come, stand a RING from the master raising their hands, then go back and are the town's again", plan.fellows.every((f, k) => f.at(0).moving === true && f.at(plan.duration) === null) && (() => { const t = 25; return plan.fellows.every(f => { const p = f.at(t); return p && !p.moving && near(Math.hypot(p.x - 10, p.z - 10), RING); }); })());
check("planHonour: the master stands at their spot throughout", plan.master.at(0).x === 10 && plan.master.at(plan.duration - 1).z === 10 && plan.master.at(plan.duration) === null);
check("planHonour: nobody jumps", (() => { let worst = 0; for (const p of plan.fellows) { let prev = null; for (let t = 0; t < plan.duration; t += 0.05) { const q = p.at(t); if (q && prev) worst = Math.max(worst, Math.hypot(q.x - prev.x, q.z - prev.z)); prev = q; } } return worst < 0.2; })());
check("planHonour: with no fellows the master is honoured alone for the short scene", planHonour([1, 2], [], (a, b) => [a, b]).fellows.length === 0);
check("planHonour: the ring stays HONOUR_STAY seconds", plan.duration > HONOUR_STAY);
check("standNear: an open goal is stood on, a shut cell gives the next one over, a pocket nobody can walk into is passed by, taken cells are skipped", (() => { const a = standNear(() => true, [0.5, 0.5], [3.2, 2.7], new Set()), b = standNear((x, z) => x !== 3, [0.5, 0.5], [3.5, 0.5], new Set()), pocket = (x, z) => !(x >= 10 && x <= 12 && z >= 0 && z <= 2) || (x === 11 && z === 1), c = standNear(pocket, [0.5, 0.5], [11.5, 1.5], new Set()), t = standNear(() => true, [0.5, 0.5], [3.5, 0.5], new Set(["3.5,0.5"])); return a.stand[0] === 3.2 && b.stand[0] === 2.5 && c.stand.join() !== "11.5,1.5" && t.stand.join() !== "3.5,0.5"; })());
const e = {kind: "plan_done", day: 5, town: 1, index: 3, actors: [4], text: "Ada Stone became a master smith (skill 70)", data: {goal: "master"}};
check("liveLine: a master rank is in the log with a link to the person, other finished goals are not", liveLine(e)?.person === 4 && liveLine({...e, text: "Ada Stone has put by 100 coin for old age"}) === null && MASTER_WORDS.test(e.text));

if (failed) { console.log(failed + " FAILED"); process.exit(1); }
console.log("all honours scene checks pass");
