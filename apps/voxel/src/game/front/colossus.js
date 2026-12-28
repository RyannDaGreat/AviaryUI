/**
 * The Iron Colossus, the last boss of the Front: a walking gun platform in the courtyard of Ironhold. Every attack is announced (owner msgs 169/172: fair and telegraphed):
 *   cannon    the muzzle glows red for `aim` s, then two slow shells, a second apart (dodge sideways)
 *   rockets   the shoulder pod glows, then a fan of six rockets (they fly flat and slowly: walk out of the fan)
 *   stomp     when you stand close it raises a leg for a second, then a shock ring races out along the ground: jump it
 * Under half health it is enraged: its eye turns white, it walks and reloads faster and the rocket fan is wider. It always faces you, so it is hit from the side only by circling.
 */
import {blk, puff, say as sayAt, shootAtPlayer} from "../enemies/kit.js";
import {entry, go, steer, drive, warn, power, hurtPlayer} from "../bestiary/kit.js";
import {MACHINE_ROWS, kindOf} from "./loadouts.js";
import {level} from "./difficulty.js";
import {wake, alerted, death, SOUNDS, ARMOUR_KNOCK} from "./machines.js";

/** The Colossus stays in the world while you are within this many blocks (mobs.js drops a creature at 72 by default; it holds the courtyard from 46 off). */
const COLOSSUS_KEEP_NEAR = 130;

const ROW = MACHINE_ROWS.find(r => r.id === "colossus");
const RED = "#ff4a30";
/** Distances (blocks) it keeps from you [near, far]; the stomp's trigger range and its shock ring's reach; how much of the player's height clears the ring (blocks over the ground). */
const KEEP = [16, 46], STOMP = {range: 9, reach: 12, jump: 1.1, warn: 1.1, damage: 5.5, knock: 9, cooldown: 7};
/** Cannon: seconds of aim, shells, gap, damage, speed, gravity, cooldown. Rockets: seconds of aim, count, fan angle (radians) normal and enraged, damage each, speed, cooldown. */
export const CANNON = {aim: 1.3, shells: 2, gap: 1, damage: 5, speed: 30, gravity: 4, cooldown: 4.5};
export const ROCKETS = {aim: 1.6, count: 6, fan: 0.5, fanEnraged: 0.8, damage: 2.6, speed: 20, gravity: 2.4, cooldown: 9};
/** Enrage: below this share of its health the Colossus is faster (walk and cooldown scale). */
export const ENRAGE = {below: 0.5, speed: 1.35, cooldown: 0.7};
/** Where the cannon's muzzle and the rocket pod are (blocks from the feet: forward, up), and sideways. */
const CANNON_AT = {len: 4.6, up: 5.2}, POD_AT = {len: 2.6, up: 6.4, side: 2.2};

/** Pure function. The parts of the Colossus: two legs and feet, hips, a torso with a cannon arm and a rocket pod, a head with a red eye and a band of red along the chest. */
const parts = () => [
  blk("hips", "root", [3.4, 0.9, 2.2], [0, 3.4, 0], "#3a3a42"),
  blk("legL", "hips", [1.0, 3.2, 1.2], [-1.2, -1.9, 0], "#2e2e36"), blk("legR", "hips", [1.0, 3.2, 1.2], [1.2, -1.9, 0], "#2e2e36"),
  blk("footL", "legL", [1.5, 0.5, 2.2], [0, -1.7, -0.3], "#22222a"), blk("footR", "legR", [1.5, 0.5, 2.2], [0, -1.7, -0.3], "#22222a"),
  blk("torso", "hips", [3.8, 2.4, 2.8], [0, 1.7, 0], "#44444e"), blk("band", "torso", [3.82, 0.35, 2.82], [0, 0.2, 0], "#d82828"),
  blk("head", "torso", [1.6, 1.0, 1.4], [0, 1.7, -0.3], "#34343c"), blk("eye", "head", [1.1, 0.3, 0.1], [0, 0.05, -0.72], RED, {glow: true}),
  blk("armL", "torso", [0.9, 0.9, 3.4], [-2.4, 0.4, -1.6], "#2e2e36"), blk("barrel", "armL", [0.45, 0.45, 3.4], [0, 0, -3.2], "#1e1e24"), blk("muzzle", "barrel", [0.6, 0.6, 0.16], [0, 0, -1.7], RED, {glow: true}),
  blk("pod", "torso", [1.6, 1.4, 1.6], [2.1, 1.2, 0], "#3a3a42"), blk("tubes", "pod", [1.3, 1.1, 0.2], [0, 0, -0.85], RED, {glow: true}),
  blk("plateL", "torso", [0.5, 0.7, 2.6], [-2.1, 1.1, 0], "#56565e"), blk("plateR", "torso", [0.5, 0.7, 2.6], [2.1, 1.9, 0], "#56565e"),
  blk("aerial", "torso", [0.06, 2.0, 0.06], [-1.3, 2.2, 0.9], "#15151a"),
];

/** Command. The shock ring of a stomp: a ring of dust races out from the feet (the particles are the telegraph and the reach). */
function ring(a, radius) {
  const b = a.m.body, n = 28;
  for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; a.mobs.hooks.particles.add([b.x + Math.cos(t) * radius, b.y + 0.3, b.z + Math.sin(t) * radius], [Math.cos(t) * 3, 0.6, Math.sin(t) * 3], [0.6, 0.55, 0.5], 0.22, 0.6, 0); }
}

/** Command. A fan of rockets: `count` shots at the player, spread evenly across `fan` radians (the middle one straight at you). */
function fireRockets(a, enraged) {
  const {m, toP} = a, b = m.body, fan = enraged ? ROCKETS.fanEnraged : ROCKETS.fan;
  for (let i = 0; i < ROCKETS.count; i++) {
    const t = ROCKETS.count === 1 ? 0 : i / (ROCKETS.count - 1) - 0.5, side = POD_AT.side, across = t * fan * ROCKETS.speed; // across: sideways speed of this rocket (the fan)
    const from = [b.x - Math.sin(toP) * POD_AT.len - Math.cos(toP) * side, b.y + POD_AT.up, b.z - Math.cos(toP) * POD_AT.len + Math.sin(toP) * side];
    shootAtPlayer(a, {from, speed: ROCKETS.speed, damage: ROCKETS.damage * power(m), look: "shell", gravity: ROCKETS.gravity, spread: [Math.cos(toP) * across, 0, -Math.sin(toP) * across]});
  }
}

const colossus = entry(kindOf(ROW), {
  def: {name: ROW.name, note: ROW.note, phaseMarks: [ENRAGE.below], icon: "mdi:robot-industrial", size: [3.8, 7], health: ROW.health, speed: ROW.speed, cap: 2, danger: 5, hostile: true, leash: 70, keepNear: COLOSSUS_KEEP_NEAR, weight: ARMOUR_KNOCK / 3, blood: [0.3, 0.3, 0.3], drops: ROW.drops, snd: SOUNDS},
  model: parts,
  ai(a) {
    const {m, toP, dist, ctx} = a, b = m.body, bst = m.bst;
    wake(a, ROW);
    if (!alerted(a, ROW)) { steer(a, 0, 0, {face: false}); return drive(a); }
    const enraged = m.health < (bst.maxHealth ??= m.health) * ENRAGE.below, pace = enraged ? ENRAGE.cooldown : 1;
    bst.stompT = Math.max(0, (bst.stompT ?? 3) - a.dt); bst.cannonT = Math.max(0, (bst.cannonT ?? 2) - a.dt); bst.rocketT = Math.max(0, (bst.rocketT ?? 5) - a.dt);
    a.face(toP);
    const walk = enraged ? ROW.speed * ENRAGE.speed : ROW.speed;
    switch (m.state) {
      case "stompwarn": steer(a, 0, 0, {face: false}); if (m.timer <= 0) { sayAt(a, "foe_cast", 1.5); ring(a, STOMP.reach * 0.5); ring(a, STOMP.reach); if (dist < STOMP.reach && ctx.player.y - b.y < STOMP.jump) hurtPlayer(a, STOMP.damage * power(m), STOMP.knock, m.kind); bst.stompT = STOMP.cooldown * pace; go(m, "recover", 0.8); } break;
      case "aim": steer(a, 0, 0, {face: false}); if (m.timer <= 0) { bst.left = CANNON.shells; go(m, "shell", 0); } break;
      case "shell": steer(a, 0, 0, {face: false}); if (m.timer <= 0) {
        sayAt(a, "foe_cast", 1.5); puff(a, [0.35, 0.35, 0.35], 10, 2, 0.3, 1, -0.2, 0.8);
        shootAtPlayer(a, {from: [b.x - Math.sin(toP) * CANNON_AT.len, b.y + CANNON_AT.up, b.z - Math.cos(toP) * CANNON_AT.len], speed: CANNON.speed, damage: CANNON.damage * power(m), look: "shell", gravity: CANNON.gravity});
        if (--bst.left > 0) m.timer = CANNON.gap; else { bst.cannonT = CANNON.cooldown * pace; go(m, "recover", 0.6); }
      } break;
      case "rockwarn": steer(a, 0, 0, {face: false}); if (m.timer <= 0) { sayAt(a, "foe_cast", 1.5); fireRockets(a, enraged); bst.rocketT = ROCKETS.cooldown * pace; go(m, "recover", 0.8); } break;
      case "recover": steer(a, 0, 0, {face: false}); if (m.timer <= 0) go(m, "walk", 0); break;
      default: {
        steer(a, dist > KEEP[1] ? toP : dist < KEEP[0] ? toP + Math.PI : toP, dist > KEEP[1] ? walk : dist < KEEP[0] ? walk * 0.7 : walk * 0.4, {face: false});
        const aimT = s => s * level().aim;
        if (dist < STOMP.range && bst.stompT <= 0) { const t = aimT(STOMP.warn); go(m, "stompwarn", t); warn(m, t); ring(a, 3); }
        else if (bst.rocketT <= 0 && dist > 14) { const t = aimT(ROCKETS.aim); go(m, "rockwarn", t); warn(m, t); }
        else if (bst.cannonT <= 0 && dist > 12) { const t = aimT(CANNON.aim); go(m, "aim", t); warn(m, t); }
        m.state = m.state === "idle" ? "walk" : m.state;
      }
    }
    return drive(a);
  },
  anim(m, {set, P}) {
    const walking = m.state === "walk" || m.state === "chase" || m.state === "idle", s = walking ? Math.sin(m.age * 3) * 0.5 : 0;
    set("legL", s, 0, 0); set("legR", -s, 0, 0);
    if (m.state === "stompwarn") set("legL", -1.2, 0, 0);
    const enraged = m.health < (m.bst?.maxHealth ?? m.def.health) * ENRAGE.below, charge = m.state === "aim" || m.state === "shell" || m.state === "rockwarn" || m.state === "stompwarn";
    if (P.eye) P.eye.scale.set(charge ? 1.4 : 1, charge ? 1.6 : 1, 1);
    if (P.eye) P.eye.visible = !enraged || Math.floor(m.age * 8) % 2 === 0; // enraged: the eye flickers
  },
  death: (mobs, m) => {
    for (let i = 0; i < 6; i++) mobs.hooks.particles.burst([m.body.x + (Math.random() - 0.5) * 3, m.body.y + 1 + Math.random() * 5, m.body.z + (Math.random() - 0.5) * 3], [1, 0.6, 0.2], 40, 6, 0.35, 1.4, -4);
    death(mobs, m);
  },
});

export const COLOSSUS = {[kindOf(ROW)]: colossus};
