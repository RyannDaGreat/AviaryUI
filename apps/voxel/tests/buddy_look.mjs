// Buddy look checks that need no browser (owner msg 252): the collar and friendly face plans, and `dress` on every creature kind: each gets a
// collar of finite size, each formerly hostile kind with a pair of eyes gets the friendly face and its own eyes hidden, and a wild creature is untouched.
// Usage: node apps/voxel/tests/buddy_look.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {collarParts, friendlyFaceParts, heartPoints, dress, COLLARS} from "../src/game/buddies/look.js";
import {Buddies} from "../src/game/buddies/runtime.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const close = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-6);

// ---------- the plans ----------
const zombieHead = {min: [-0.22, -0.21, -0.21], max: [0.22, 0.21, 0.21]}, horseHead = {min: [-0.12, -0.13, -0.275], max: [0.12, 0.13, 0.275]};
const zc = collarParts(zombieHead, COLLARS[0]), hc = collarParts(horseHead, COLLARS[1]);
check("a cube head gets a band round its base and a tag at the front", close(zc[0].size, [0.5072, 0.0924, 0.4872]) && zc[0].at[1] < 0 && zc[1].at[2] < zombieHead.min[2], JSON.stringify(zc[0]));
check("a long head gets its band at the neck end", hc[0].at[2] > 0.2 && hc[0].size[2] < 0.15, JSON.stringify(hc[0]));
check("the collar wraps the head (wider than it on every side it circles)", zc[0].size[0] > 0.44 && zc[0].size[2] > 0.42 && hc[0].size[0] > 0.24 && hc[0].size[1] > 0.26);
const eye = (x, y = 0, z = -0.215) => ({centre: [x, y, z], size: [0.11, 0.08, 0.03]});
const face = friendlyFaceParts(eye(-0.1), eye(0.1));
check("a face is 4 arc strokes, 3 smile strokes and 2 cheeks", face.length === 9 && face.filter(p => p.name.startsWith("eyeHappy")).length === 4 && face.filter(p => p.name.startsWith("eyeSmile")).length === 3 && face.filter(p => p.name.startsWith("eyeCheek")).length === 2);
check("the smile sits below the eyes and between them", face.filter(p => p.name.startsWith("eyeSmile")).every(p => p.at[1] < 0 && Math.abs(p.at[0]) < 0.1));
check("the arcs tilt toward each other (an upturned arch)", face.filter(p => p.name.endsWith("L0")).every(p => p.tilt > 0) && face.filter(p => p.name.endsWith("L1")).every(p => p.tilt < 0));
check("the same eyes in the other order give the same face", JSON.stringify(friendlyFaceParts(eye(0.1), eye(-0.1))) === JSON.stringify(face));
check("two eyes one above the other are no face", friendlyFaceParts({centre: [0, 0, 0], size: [0.1, 0.1, 0.03]}, {centre: [0, 0.2, 0], size: [0.1, 0.1, 0.03]}).length === 0);
const heart = heartPoints(0.1);
check("a heart is 16 pixels, symmetric, widest in the middle", heart.length === 16 && heart.every(p => heart.some(q => Math.abs(q.right + p.right) < 1e-9 && q.up === p.up)) && Math.max(...heart.map(p => p.right)) === 0.2);

{
  const puffs = [], self = {g: {particles: {add: (p, v, rgb, size, life, gravity) => puffs.push({p, v, size, gravity})}, player: {yaw: 0}}};
  const mob = {body: {x: 10, y: 5, z: 20, h: 1.8}};
  Buddies.prototype.hearts.call(self, mob);
  check("a heart puff is 16 specks over the head, facing the player (yaw 0: spread along x, one z)", puffs.length === 16 && puffs.every(q => q.p[1] > 6.8 && q.p[2] === 20 && q.gravity === 0) && Math.max(...puffs.map(q => q.p[0])) > 10.1);
  puffs.length = 0; self.g.player.yaw = Math.PI / 2;
  Buddies.prototype.hearts.call(self, mob);
  check("turned a quarter, the heart spreads along z instead", new Set(puffs.map(q => q.p[0].toFixed(6))).size === 1 && Math.max(...puffs.map(q => Math.abs(q.p[2] - 20))) > 0.1);
}

// ---------- dress on every kind ----------
const flat = {minY: -64, seed: "penguin", terrain: {}, getBlock: (x, y) => (y < 0 ? 1 : 0), getLight: () => ({sky: 15, block: 0}), topY: () => -1, column: () => null, raycast: () => null};
const mobs = new Mobs(new THREE.Scene(), flat, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, say: () => {}});
const meshCount = m => { let n = 0; m.model.group.traverse(o => { if (o.isMesh && o.visible) n++; }); return n; };
const finite = m => { let ok = true; m.model.group.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); const {min, max} = o.geometry.boundingBox; ok &&= [min.x, min.y, min.z, max.x, max.y, max.z, o.position.x, o.position.y, o.position.z].every(Number.isFinite); } }); return ok; };
const kinds = Object.keys(KINDS), faced = [], bare = [];
let allFine = true, collars = 0;
for (const [i, kind] of kinds.entries()) {
  const m = mobs.spawn(kind, 0, 0, 0), before = meshCount(m);
  const r = dress(m, i);
  const added = meshCount(m) - before;
  if (r.face) faced.push(kind); else if (KINDS[kind].hostile) bare.push(kind);
  collars += 1;
  const ok = added >= 2 && (r.face ? added >= 2 + 5 - 2 : added === 2) && finite(m) && COLLARS.includes(r.collar); // a collar is 2 boxes; a face adds 9 (or 5 on a head without eyes) and hides 2 eyes
  if (!ok) { allFine = false; console.log("  problem with", kind, JSON.stringify({added, face: r.face, finite: finite(m)})); }
}
check(`every one of ${kinds.length} kinds takes a collar with finite boxes`, allFine && collars === kinds.length);
const hostile = kinds.filter(k => KINDS[k].hostile);
check("the zombie, the mite, the bandit and the dustleaper get a friendly face", ["zombie", "mite", "bandit", "dustleaper"].every(k => faced.includes(k)), faced.join(" "));
check("a gentle kind never gets the face", kinds.filter(k => !KINDS[k].hostile).every(k => !faced.includes(k)));
console.log(`     friendly face: ${faced.length} of ${hostile.length} hostile kinds; collar only (no head): ${bare.join(" ")}`);
const wild = mobs.spawn("zombie", 0, 0, 0), wildBefore = meshCount(wild);
const tame = mobs.spawn("zombie", 0, 0, 0, {variant: {hue: "0"}}), tameBefore = meshCount(tame);
dress(tame, 0);
check("a wild zombie of the same kind is untouched", meshCount(wild) === wildBefore && meshCount(tame) > tameBefore);
const zombie = mobs.spawn("zombie", 0, 0, 0, {variant: {hue: "0"}});
dress(zombie, 2);
check("the zombie's own eyes and glints are hidden", !zombie.model.parts.eyeL.visible && !zombie.model.parts.eyeR.visible);

if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("all Buddy look checks pass");
