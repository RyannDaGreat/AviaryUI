// Buddy assist checks that need no browser (owner msg 252): a Buddy helps its owner fight. A zombie Buddy walks up to the creature its owner hit
// and swings at it (it did not before: the stand-in target had no body width, so "touching" was never true), the target choice rule, and the
// sun no longer burns a tamed zombie. Runs the real creature step (mobs.js) with the Buddy hooks wired the way buddies/runtime.js wires them.
// Usage: node apps/voxel/tests/buddy_assist.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {ID} from "../src/game/blocks.js";
import {Mobs} from "../src/game/mobs.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {buddyStep, standIn} from "../src/game/buddies/ai.js";
import {chooseTarget} from "../src/game/buddies/assist.js";
import {Buddies} from "../src/game/buddies/runtime.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

// ---------- the target rule ----------
const fair = t => !!t && !t.gone, ally = {name: "ordered"}, old = {name: "current"}, gone = {name: "gone", gone: true}, near = {name: "threat"};
check("a waiting Buddy fights nothing", chooseTarget({stay: true, order: ally, current: old, fair, threat: () => near}) === null);
check("the creature the owner hit comes first", chooseTarget({stay: false, order: ally, current: old, fair, threat: () => near}) === ally);
check("without an order it keeps its current target", chooseTarget({stay: false, order: null, current: old, fair, threat: () => near}) === old);
check("a target that is gone is dropped for the next", chooseTarget({stay: false, order: gone, current: old, fair, threat: () => near}) === old);
check("with nothing else it guards against the nearest threat", chooseTarget({stay: false, order: null, current: gone, fair, threat: () => near}) === near);
check("with no threat either it has no target", chooseTarget({stay: false, order: null, current: null, fair, threat: () => null}) === null);
let asked = 0;
chooseTarget({stay: false, order: ally, current: null, fair, threat: () => { asked++; return null; }});
check("the threat search only runs when nothing else is picked", asked === 0);

// ---------- what the owner hits becomes the Buddy's order (runtime.js ownerHit, run on a stand-in `this`) ----------
const buddyMob = {name: "buddy"}, wild = {name: "wild"}, pet = {name: "pet", friend: true};
const owner = (active = {mob: buddyMob}) => ({active, order: null, taughtAssist: false, hints: [], showHint(t) { this.hints.push(t); }});
const hit = (self, mob) => Buddies.prototype.ownerHit.call(self, mob);
{
  const s = owner(); hit(s, wild);
  check("a creature the owner hits becomes the Buddy's order", s.order === wild);
  hit(s, buddyMob); hit(s, pet);
  check("hitting the Buddy itself or a friend changes nothing", s.order === wild);
  check("the first hit shows the rule once", s.hints.length === 1 && s.hints[0].includes("attacks what you attack"), s.hints.join("|"));
  hit(s, {name: "second"});
  check("later hits show no second hint", s.hints.length === 1);
  const none = owner(null); hit(none, wild);
  check("with no Buddy out a hit orders nothing", none.order === null && none.hints.length === 0);
}

// ---------- a zombie Buddy fights beside its owner (real creature step) ----------
const flat = {minY: -64, seed: "penguin", terrain: {}, getBlock: (x, y) => (y < 0 ? ID.stone : 0), getLight: () => ({sky: 15, block: 0}), topY: () => -1, column: () => null, raycast: () => null};
const SECONDS = 20, DT = 1 / 30, NIGHT = {day: 0}, NOON = {day: 1};

/**
 * Command. Runs a zombie Buddy ordered at a pig-sized target for SECONDS and returns what happened: the blows it landed and its health.
 * @param {{day: number}} sky - daylight of the run
 */
function fight(sky) {
  const blows = [];
  const player = {x: -3, y: 0, z: 0, w: 0.6, h: 1.8, yaw: 0, dead: false};
  const hooks = {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, say: () => {}, hurtPlayer: () => {}};
  const mobs = new Mobs(new THREE.Scene(), flat, hooks);
  const rt = {g: {mobs, player: {body: player}}, strike: (stand, amount) => { blows.push({to: stand.mob, amount}); return true; }};
  hooks.stand = m => (m.buddy && m.buddyTarget ? standIn(m.buddyTarget, m) : null);
  hooks.buddyStep = (m, dt) => buddyStep(rt, m, dt);
  hooks.faint = m => { m.fainted = true; };
  hooks.hurtPlayer = amount => { const s = mobs.ctx.player; if (s.mob) rt.strike(s, amount); };
  const zombie = mobs.spawn("zombie", 0, 0, 0, {variant: {hue: "0"}});
  zombie.buddy = {level: 1, stay: false}; zombie.friend = true;
  const target = mobs.spawn("pig", 4, 0, 0);
  target.health = 1000; // it must survive the run
  zombie.buddyTarget = target;
  for (let i = 0; i < SECONDS / DT; i++) {
    mobs.update(DT, {player, timeOfDay: 0.9, day: sky.day, lamp: 0, heldKey: null, spawning: false});
    if (zombie.fainted) break;
  }
  return {blows, zombie, target};
}

const night = fight(NIGHT);
check("a zombie Buddy lands blows on the creature its owner hit", night.blows.length > 0 && night.blows.every(b => b.to === night.target), `${night.blows.length} blows in ${SECONDS} s`);
const noon = fight(NOON);
check("a zombie Buddy is not burned by the noon sun", !noon.zombie.fainted && noon.zombie.health === 9 && noon.blows.length > 0, `health ${noon.zombie.health.toFixed(1)}, ${noon.blows.length} blows`);

if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("all Buddy assist checks pass");
