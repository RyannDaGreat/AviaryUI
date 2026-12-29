// The legs stay joined to the body: for every act (the game's own and the Frontier's) over a full cycle, on gnomes of every age, the top of each leg stays at the
// body's hip within JOINT_TOLERANCE, and standing up again puts both back at rest. Run: node tests/pose_joints.mjs
import {poseOf, applyPose, sinkTo} from "../src/game/occupations/poses.js";
import {poseOf2, CYCLE} from "../src/game/frontier/world/activities.js";
import {hostScales} from "../src/game/people/designer.js";

/** Blocks the top of a leg may be off the body's hip (floating point only: the hips are one point on the model). */
const JOINT_TOLERANCE = 1e-6;
/** Samples per cycle of an act, and the longest cycle used for the game's own acts (seconds). */
const SAMPLES = 40, GAME_CYCLE = 6;
/** The game's own acts (poses.js poseOf); the others of CYCLE are the Frontier's (activities.js poseOf2). */
const GAME_ACTS = ["mine", "plant", "hand", "tidy", "eat", "repair", "sing", "play_lute", "play_accordion", "bow", "put", "stir", "write", "bake", "hammer", "cast", "water", "mop", "polish", "crank", "pick"];
/** Gnomes of every age and build, and one on stilts (the designer lifts the hips by the stilts). */
const BODIES = [["child", "average"], ["adult", "average"], ["elder", "lean"], ["adult", "stout"]];
const STILT_LIFT = 0.9;

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

/** Pure function. Fake model parts with every hip at height `hip`, as designer.js builds them (the torso and both legs hang at the leg length). */
const partsAt = hip => Object.fromEntries(["body", "head", "armL", "armR", "legL", "legR"].map(n => [n, {position: {y: ["body", "legL", "legR"].includes(n) ? hip : 0}, rotation: {x: 0, y: 0, z: 0}}]));
/** Command. Poses `P` and returns the largest distance of a leg's top from the body's hip. */
const gapAfter = (P, pose) => {
  applyPose(P, pose, [], (n, rx, ry = 0, rz = 0) => P[n].rotation = {x: rx, y: ry, z: rz}, 1);
  return Math.max(Math.abs(P.body.position.y - P.legL.position.y), Math.abs(P.body.position.y - P.legR.position.y));
};

const hips = [...BODIES.map(([age, build]) => [`${age} ${build}`, hostScales({template: "gnome", age, build}).dims.leg[1]]), ["adult on stilts", hostScales({template: "gnome", age: "adult", build: "average"}).dims.leg[1] + STILT_LIFT]];
const rows = [
  ...GAME_ACTS.map(act => [act, t => poseOf(act, t * GAME_CYCLE, GAME_CYCLE), GAME_CYCLE]),
  ...Object.keys(CYCLE).map(act => [act, t => poseOf2(act, t * CYCLE[act]), CYCLE[act]]), // also the game's acts the Frontier borrows
];
for (const [act, poseAt] of rows) {
  const worst = Math.max(...hips.flatMap(([, hip]) => Array.from({length: SAMPLES + 1}, (_, k) => gapAfter(partsAt(hip), poseAt(k / SAMPLES)))));
  check(worst <= JOINT_TOLERANCE, `${act}: legs stay at the hip over a full cycle on every body (worst gap ${worst.toFixed(4)} blocks)`);
}
for (const [name, hip] of hips) {
  const P = partsAt(hip); gapAfter(P, poseOf2("rest", 5)); sinkTo(P, 0);
  check(P.body.position.y === hip && P.legL.position.y === hip && P.legR.position.y === hip, `${name}: standing up puts the torso and legs back at rest height ${hip.toFixed(3)}`);
}
if (failed) { console.log(failed, "FAILED"); process.exit(1); }
