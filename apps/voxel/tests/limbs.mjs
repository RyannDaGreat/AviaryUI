// Limbs: the two-segment arms and legs of every person (people/designer.js), their forward kinematics checked against three.js, and the inverse kinematics helper (people/limbs.js):
// reachable targets are hit, out of reach targets give the nearest pose and a flag, joints bend one way only. Run: node tests/limbs.mjs
import * as THREE from "three";
import {designParts, hostScales} from "../src/game/people/designer.js";
import {makeAppearance} from "../src/game/people/appearance.js";
import {rigOfParts, armPoints, legPoints, solveArm, solveLeg, solveChain, checkFlex, eulerMatrix, eulerOf, apply, MAX_FLEX, IDENTITY, length, sub} from "../src/game/people/limbs.js";

/** Largest distance (blocks) a solved tip may be from its target: floating point only. */
const TOLERANCE = 1e-6;
/** Random targets per limb and per body; a fixed seed so a failure repeats. */
const SAMPLES = 400, SEED = 12345;
/** Bodies: age and build, as designer.js hostScales. */
const BODIES = [["child", "average"], ["adult", "average"], ["elder", "lean"], ["adult", "stout"]];

let failed = 0;
const check = (ok, label, detail = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label, detail); };
let state = SEED;
/** Near-pure function (advances the seed). A number in [0, 1). */
const rand = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 2 ** 32; };
const between = (a, b) => a + (b - a) * rand();

for (const [age, build] of BODIES) {
  const a = makeAppearance({seed: `limbs:${age}:${build}`, age, build}), parts = designParts(a, {}), rig = rigOfParts(parts), name = `${age} ${build}`;
  const by = Object.fromEntries(parts.filter(p => !p.deco).map(p => [p.name, p]));
  check(rig && ["foreL", "foreR", "shinL", "shinR", "hat"].every(n => by[n]), `${name}: has elbows, knees and a hat part`);
  const dims = hostScales(a).dims;
  check(Math.abs(by.armL.size[1] + by.foreL.size[1] - dims.arm[1]) < 1e-9 && Math.abs(by.legL.size[1] + by.shinL.size[1] - dims.leg[1]) < 1e-9, `${name}: the two boxes of a limb add up to the old limb`);

  // forward kinematics against three.js nodes with the same rotations
  const node = (parent, pivot) => { const o = new THREE.Object3D(); o.position.set(...pivot); parent.add(o); return o; };
  const root = new THREE.Object3D(), body = node(root, by.body.pivot), arm = node(body, by.armR.pivot), fore = node(arm, by.foreR.pivot), tip = node(fore, rig.grip);
  const leg = node(root, by.legL.pivot), shin = node(leg, by.shinL.pivot), sole = node(shin, rig.sole);
  let worst = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const b = [between(-0.6, 0.6), between(-0.6, 0.6), between(-0.3, 0.3)], drop = between(0, 0.1), r = [between(-3, 3), between(-1.5, 1.5), between(-1.5, 1.5)], flex = between(0, MAX_FLEX), lr = [between(-1.5, 1.5), between(-0.5, 0.5), between(-0.5, 0.5)], kf = between(0, MAX_FLEX);
    body.rotation.set(...b); body.position.y = rig.hipY - drop; arm.rotation.set(...r); fore.rotation.set(flex, 0, 0);
    leg.position.y = rig.hipY - drop; leg.rotation.set(...lr); shin.rotation.set(-kf, 0, 0);
    root.updateMatrixWorld(true);
    const ours = armPoints(rig, "R", {body: b, drop, rot: r, flex}).tip, theirs = tip.getWorldPosition(new THREE.Vector3()).toArray();
    const ourLeg = legPoints(rig, "L", {drop, rot: lr, flex: kf}).tip, theirLeg = sole.getWorldPosition(new THREE.Vector3()).toArray();
    worst = Math.max(worst, length(sub(ours, theirs)), length(sub(ourLeg, theirLeg)));
  }
  check(worst < TOLERANCE, `${name}: forward kinematics of arm and leg agree with three.js nodes (worst ${worst.toExponential(2)})`);

  // inverse kinematics: a target made by forward kinematics is reached, and no joint bends backwards
  for (const [limb, side] of [["arm", "R"], ["arm", "L"], ["leg", "L"], ["leg", "R"]]) {
    let miss = 0, worstFlex = 0, bad = 0;
    for (let i = 0; i < SAMPLES; i++) {
      const b = [between(-0.5, 0.5), between(-0.5, 0.5), 0], drop = between(0, 0.08), flex = between(0.05, 2.4);
      if (limb === "arm") {
        const made = armPoints(rig, side, {body: b, drop, rot: [between(0, 2.5), between(-0.4, 0.4), between(-0.4, 0.4)], flex}).tip, got = solveArm(rig, side, {target: made, body: b, drop});
        const back = armPoints(rig, side, {body: b, drop, rot: got.rot, flex: got.flex}).tip;
        miss = Math.max(miss, length(sub(back, made))); worstFlex = Math.max(worstFlex, got.flex); if (got.flags.some(f => f !== "shoulder_back") || got.flex < 0) bad++;
      } else {
        const made = legPoints(rig, side, {drop, rot: [between(-1, 1), between(-0.3, 0.3), between(-0.3, 0.3)], flex}).tip, got = solveLeg(rig, side, {target: made, drop});
        const back = legPoints(rig, side, {drop, rot: got.rot, flex: got.flex}).tip;
        miss = Math.max(miss, length(sub(back, made))); worstFlex = Math.max(worstFlex, got.flex); if (got.flags.length || got.flex < 0) bad++;
      }
    }
    check(miss < TOLERANCE && bad === 0, `${name}: ${limb} ${side} reaches every reachable target (worst miss ${miss.toExponential(2)}, largest bend ${worstFlex.toFixed(2)})`);
  }

  // out of reach: stretched straight, aimed at the target, flagged and the miss reported
  const far = solveLeg(rig, "L", {target: [-0.13, -5, 0]});
  check(far.flags.includes("too_far") && far.flex === 0 && Math.abs(far.miss - (5 - (rig.hipY - 0) - 0)) < 2 * rig.thigh + 0.01 && far.miss > 4, `${name}: a leg told to reach 5 blocks down stretches and says too_far (miss ${far.miss.toFixed(2)})`);
  const near = solveArm(rig, "R", {target: add3(rig.shoulder.R, [0, rig.hipY, 0])});
  check(near.flags.includes("too_near") && near.flex === MAX_FLEX, `${name}: a hand told to sit on the shoulder folds the elbow fully and says too_near`);
}

/** Pure function. A sum. */
function add3(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }

// the helpers
check(Math.abs(eulerOf(eulerMatrix([0.7, -0.4, 0.9])).reduce((s, v, i) => s + Math.abs(v - [0.7, -0.4, 0.9][i]), 0)) < TOLERANCE, "eulerOf undoes eulerMatrix");
check(apply(IDENTITY, [1, 2, 3]).join() === "1,2,3", "the identity turns nothing");
const refused = v => { try { checkFlex(v, "elbow"); return false; } catch { return true; } };
check(refused(-0.2) && refused(MAX_FLEX + 0.2) && !refused(0) && !refused(MAX_FLEX), "a bend below 0 or above the most is refused (an elbow does not bend backwards)");
check(solveChain({kind: "arm", upper: 0.2, tip: [0, -0.2, 0], target: [0, -0.4, 0], pole: [0, -1, 0.6]}).flex === 0, "a hand straight below the shoulder at full length needs no bend");

if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all ok");
