// Contact, limb direction and timing of the acted scenes, measured on real creature models in blocks (scenes/acts.js constants are held here).
// Poses a gnome and a zombie as the stage does, then measures: the spear tip against the zombie's body at the impact frame, the zombie's hand against the victim's body at the strike frame,
// the elbow-and-knee directions, and that the spear never goes through the zombie. Usage: node apps/voxel/tests/frontier_scene_contact.mjs [--print]
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {Activities} from "../src/game/frontier/world/activities.js";
import {workerAppearance} from "../src/game/frontier/world/life.js";
import {THRUST_CYCLE, THRUST_IMPACT, SPEAR_SPACING, HAND_SPACING, HAND_INSET, strikeArms, strikeFor, walkOfTheDead, ZOMBIE_SCALE, CHEST_Y, TAKE_SECONDS, GRASP_AT, RACK_SPACING, RACK_SIDE} from "../src/game/frontier/world/scenes/acts.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const PRINT = process.argv.includes("--print");

class Flat { constructor() { this.minY = -64; this.seed = "p"; } getBlock(x, y) { return y < 0 ? ID.stone : 0; } getLight() { return {sky: 15, block: 0}; } raycast() { return null; } }
const mobs = new Mobs(new THREE.Scene(), new Flat(), {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}});
const spawn = (kind, x, z, extra = {}) => { const m = mobs.spawn(kind, x, 0, z, extra); m.puppet = true; m.health = 1e9; m.yaw = 0; return m; };
const pose = (m, act, t) => { mobs.animate(m, 1 / 60); Activities.prototype.pose.call({now: 0}, m, act, t); m.model.group.updateMatrixWorld(true); };
const world = (node, local) => node.localToWorld(new THREE.Vector3(...local));

/** Boxes of a model part as a world bounding box (the body of a creature, to see whether a point is in it). */
const boxOf = (m, names) => { const b = new THREE.Box3(); for (const n of names) b.expandByObject(m.model.parts[n]); return b; };

// ---- spear: the gnome at the origin facing -z (yaw 0); the zombie stands SPEAR_SPACING in front. Tip = the far end of the spear's head box (prop local y 1.38 + 0.11).
const guard = spawn("gnome", 0, 0, {ages: ["adult"]});
const zombie = spawn("zombie", 0, -SPEAR_SPACING, {}); zombie.yaw = Math.PI; zombie.motion = undefined; // faces the guard
zombie.model.group.scale.setScalar(ZOMBIE_SCALE); // as the stage draws it
mobs.animate(zombie, 1 / 60);
zombie.model.group.updateMatrixWorld(true);
const zbody = boxOf(zombie, ["body"]); // the torso only: a tip in the head or arm would not count
const GRIP_HEIGHT = 0.68; // stage.js GRIP_HEIGHT
const HAND_LOCAL = [0, -0.34, -0.02];
const TIP = [0, 1.38 + 0.11, 0], SHAFT = [0, 0.45, 0];
const spearAt = k => { pose(guard, "thrust", k * THRUST_CYCLE); const node = guard.model.parts.g_spear; return {tip: world(node, TIP), shaft: world(node, SHAFT), hand: world(node.parent, [0, -0.34, 0])}; };
const impact = spearAt(THRUST_IMPACT);
if (PRINT) { const P = guard.model.parts, f = v => v.toArray().map(n => n.toFixed(2)).join(","); pose(guard, "thrust", THRUST_IMPACT * THRUST_CYCLE); console.log("shoulderR", f(world(P.armR, [0, 0, 0])), "hand", f(world(P.armR, HAND_LOCAL)), "tip", f(impact.tip), "armR.rot", P.armR.rotation.toArray().join(","), "tilt", P.g_spear.rotation.x, "zombie box", f(zbody.min), f(zbody.max)); }
const front = zbody.max.z; // the zombie faces +z? its body box's nearest face to the guard
check("spear tip is inside the zombie's body box at the impact frame", zbody.containsPoint(impact.tip), `tip ${impact.tip.toArray().map(v => v.toFixed(2))} box z ${zbody.min.z.toFixed(2)}..${zbody.max.z.toFixed(2)} y ${zbody.min.y.toFixed(2)}..${zbody.max.y.toFixed(2)}`);
const depth = zbody.max.z - impact.tip.z;
check("tip is no deeper than 0.25 blocks into the body (it meets the body, it does not pass through)", depth >= 0 && depth <= 0.25, `depth ${depth.toFixed(3)}`);
check("tip points at the zombie (the shaft runs from the hand to the tip towards -z)", impact.tip.z < impact.shaft.z && impact.shaft.z < impact.hand.z, `hand z ${impact.hand.z.toFixed(2)} shaft ${impact.shaft.z.toFixed(2)} tip ${impact.tip.z.toFixed(2)}`);
let through = 0;
for (let i = 0; i <= 100; i++) { const s = spearAt(i / 100); if (s.tip.z < zbody.min.z) through++; }
check("the spear tip never passes the back of the zombie over the whole thrust", through === 0, `${through} of 101 frames`);
const early = spearAt(0.3).tip, late = spearAt(0.9).tip;
check("the tip is out at the impact frame and drawn back before and after", impact.tip.z < early.z - 0.2 && impact.tip.z < late.z - 0.2, `z at 0.3 ${early.z.toFixed(2)}, impact ${impact.tip.z.toFixed(2)}, 0.9 ${late.z.toFixed(2)}`);

// ---- zombie strike: the zombie at the origin (scaled as the stage draws it), the victim HAND_SPACING in front. The hands land on the victim's chest, whatever their age class.
const TOUCH = 0.05; // hands within 5 cm of the body count as touching (the old figure is shallower than the others)
const handBox = p => new THREE.Box3().setFromCenterAndSize(p, new THREE.Vector3(0.16, 0.14, 0.18)).expandByScalar(TOUCH); // the hand model is 0.16 x 0.14 x 0.18 (enemies/night.js handL)
const striker = spawn("zombie", 0, 0);
striker.model.group.scale.setScalar(ZOMBIE_SCALE);
for (const [name, look, scale] of [["adult", "adult", 1], ["youth", "adult", 0.88], ["child", "child", 1], ["old", "elder", 0.95]]) {
  const victim = spawn("gnome", 0, -HAND_SPACING, {ages: [look], spawnKey: "frontier:" + name, appearance: workerAppearance("farmer", name, [look])});
  victim.model.group.scale.setScalar(scale); victim.model.group.updateMatrixWorld(true);
  const vbox = boxOf(victim, ["body", "head"]), shoulderY = world(victim.model.parts.armL, [0, 0, 0]).y, aim = strikeFor(CHEST_Y[name], HAND_SPACING - HAND_INSET);
  const strikeAt = s => { mobs.animate(striker, 1 / 60); strikeArms(striker, s, aim); striker.model.group.updateMatrixWorld(true); return {l: world(striker.model.parts.handL, [0, 0, 0]), r: world(striker.model.parts.handR, [0, 0, 0])}; };
  const hit = strikeAt(1);
  if (PRINT) console.log(name, "aim", aim, "hands", hit.l, hit.r, "victim box", vbox.min, vbox.max, "shoulder", shoulderY);
  check(`${name}: CHEST_Y is the shoulder of the figure less a hand's height (shoulder ${shoulderY.toFixed(2)}, table ${CHEST_Y[name]})`, Math.abs(CHEST_Y[name] - (shoulderY - 0.1)) < 0.04);
  check(`${name}: zombie hands touch the victim's body at the strike frame (hand box overlaps the body box)`, vbox.intersectsBox(handBox(hit.l)) && vbox.intersectsBox(handBox(hit.r)), `L ${hit.l.toArray().map(v => v.toFixed(2))} R ${hit.r.toArray().map(v => v.toFixed(2))} body y ${vbox.min.y.toFixed(2)}..${vbox.max.y.toFixed(2)}`);
  check(`${name}: the hands land at the victim's chest height (${CHEST_Y[name]} +- 0.1), not over their head`, Math.abs(hit.l.y - CHEST_Y[name]) < 0.1 && Math.abs(hit.r.y - CHEST_Y[name]) < 0.1, `y ${hit.l.y.toFixed(2)}`);
  check(`${name}: the hands are not past the victim's back`, hit.l.z > vbox.min.z && hit.r.z > vbox.min.z);
  const raised = strikeAt(0);
  check(`${name}: the arms come down onto the victim: the hands are higher before the strike than at it`, raised.l.y > hit.l.y + 0.3, `y ${raised.l.y.toFixed(2)} -> ${hit.l.y.toFixed(2)}`);
  mobs.remove(victim);
}
striker.model.group.rotation.x = 0;
mobs.animate(striker, 1 / 60); walkOfTheDead(striker, 0); striker.model.group.updateMatrixWorld(true);
const walkL = world(striker.model.parts.handL, [0, 0, 0]), walkR = world(striker.model.parts.handR, [0, 0, 0]), shoulder = world(striker.model.parts.armL, [0, 0, 0]);
check("a walking zombie holds both hands out in front of it, at the height of its shoulders or lower", walkL.z < shoulder.z - 0.3 && walkR.z < shoulder.z - 0.3 && walkL.y <= shoulder.y + 0.05 && walkR.y <= shoulder.y + 0.05, `shoulder z ${shoulder.z.toFixed(2)} hands z ${walkL.z.toFixed(2)} ${walkR.z.toFixed(2)}`);

// ---- limbs bend the right way: a gnome's knees and elbows cannot bend backwards. In every thrust frame the forearm hangs below or in front of the upper arm (arm rotation x is forward-positive).
const bad = [];
for (let i = 0; i <= 100; i++) {
  pose(guard, "thrust", i / 100 * THRUST_CYCLE);
  const P = guard.model.parts, armR = P.armR.rotation.x, legL = P.legL.rotation.x, legR = P.legR.rotation.x;
  if (armR < -0.3) bad.push(`armR ${armR.toFixed(2)} at ${i}`);
  if (Math.abs(legL) > 1.2 || Math.abs(legR) > 1.2) bad.push(`leg ${legL.toFixed(2)} ${legR.toFixed(2)} at ${i}`);
}
check("thrust: the spear arm never swings behind the body, legs stay within a stride", bad.length === 0, bad.slice(0, 3).join("; "));
pose(guard, "thrust", THRUST_IMPACT * THRUST_CYCLE);
const handW = world(guard.model.parts.armR, [0, -0.34, 0]), shoulderW = world(guard.model.parts.armR, [0, 0, 0]);
check("at the impact frame the spear hand is in front of the shoulder (the arm reaches forward)", handW.z < shoulderW.z - 0.15, `shoulder z ${shoulderW.z.toFixed(2)} hand z ${handW.z.toFixed(2)}`);

// ---- the rack: at the grasp frame the hand is on the spear shaft of the rack (RACK_SPACING in front of the body, RACK_SIDE to the right), at the height of the grip, and the spear is upright in it.
pose(guard, "take", GRASP_AT * TAKE_SECONDS + 1e-3);
const grip = world(guard.model.parts.armR, HAND_LOCAL), gnode = guard.model.parts.g_spear, gtip = world(gnode, TIP);
check("take: the hand closes on the rack spear's shaft on the grasp frame (within 0.1 block across and 0.15 in front)", Math.hypot(grip.x - RACK_SIDE, grip.z + RACK_SPACING) < 0.15, `hand x ${grip.x.toFixed(2)} z ${grip.z.toFixed(2)} wanted x ${RACK_SIDE} z ${-RACK_SPACING}`);
check("take: the grip is at the height of the shaft on the rack (0.68 +- 0.2) and the spear stands upright in the hand", Math.abs(grip.y - GRIP_HEIGHT) < 0.2 && gtip.y - grip.y > 1.3 && Math.abs(gtip.z - grip.z) < 0.15, `grip y ${grip.y.toFixed(2)} tip above ${(gtip.y - grip.y).toFixed(2)}`);
pose(guard, "take", GRASP_AT * TAKE_SECONDS - 0.05);
check("take: the spear is not in the hand before the grasp frame", !gnode.visible);
pose(guard, "stow", GRASP_AT * TAKE_SECONDS - 0.05);
check("stow: the spear is still in the hand just before the hand opens, and gone just after", gnode.visible && (pose(guard, "stow", GRASP_AT * TAKE_SECONDS + 0.05), !gnode.visible));

console.log(failed ? `${failed} FAILED` : "all scene contact checks pass");
process.exit(failed ? 1 : 0);
