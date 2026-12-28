/**
 * The machines of the Front (loadouts.js MACHINE_ROWS), as enemy plug-in entries: the Pale Drone, a quad rotor that hovers over you and fires pulse bolts, and the Pale Tank, a slow
 * armoured cannon. Both show what they do before they do it (owner msgs 169/172: every attack is fair and telegraphed): the drone's eye goes red and its body blinks, then three bolts;
 * the tank squares up, its muzzle glows red for over a second, then one shell that flies slowly enough to dodge. Pieces post them by name (pieces.js).
 */
import {blk} from "../enemies/kit.js";
import {inRange, hover, shootAtPlayer, eye, sees, puff, say as sayAt} from "../enemies/kit.js";
import {entry, go, steer, drive, warn, power} from "../bestiary/kit.js";
import {MACHINE_ROWS, kindOf} from "./loadouts.js";
import {frontEvents} from "./events.js";
import {hardness, level} from "./difficulty.js";

/** The push a hit gives an armoured machine, as a share of the push it gives a person (mobs.js `weight` multiplies a hit's knockback, 1 is a person): a bullet must not carry a tank or a walker away. */
export const ARMOUR_KNOCK = 0.15;

/** What the Pale Tank weighs, in people: a hit pushes it by 1 / mass (mobs.js), so a rifle does not move it and a tank shell moves it a little. */
export const TANK_MASS = 60;

/** Seconds a machine keeps fighting after it last saw you. */
const ALERT_HOLD = 14;
/** Drone: the distances it keeps from you [near, far], the height over your feet it hovers at, seconds of red eye before a burst, bolts in a burst, seconds between bolts, seconds of rest, bolt speed and damage, seconds between side changes. */
export const DRONE = {keep: [9, 17], height: 4.5, charge: 0.7, bolts: 3, gap: 0.14, rest: 2.4, speed: 24, damage: 1.6, side: 3.5, bob: 0.6};
/** Tank: the distances it keeps [near, far], seconds of aim (the muzzle glints red), seconds to reload, shell speed, damage and gravity (blocks per second squared: a slow arc), and the machine gun that answers a player who gets this close. */
export const TANK = {keep: [24, 52], aim: 1.4, reload: 3.6, shell: 24, damage: 3.5, gravity: 6, blast: 2.4, mg: {near: 20, gap: 0.5, damage: 1.2, speed: 40}};
/** The blink of a charging machine: its eye or muzzle colour. */
const RED_GLINT = [1, 0.25, 0.2];

const ROW = Object.fromEntries(MACHINE_ROWS.map(r => [r.id, r]));

/** Command. Sets up a machine on its first step: harder with the mission, health scaled, a home to return to. */
export function wake(a, row) {
  const {m} = a, bst = m.bst;
  if (bst.front) return;
  const hard = hardness(a.mobs.world.terrain.frontMission(m.body.x, m.body.z) ?? 0, level());
  bst.front = true; bst.power = hard.power;
  m.health = bst.maxHealth = row.health * hard.health; m.home ??= [m.body.x, m.body.z]; m.home3 = m.body.y;
}

/** Command. Whether the machine is in the fight: it has seen you lately (a clear line from `eyeUp` blocks over its feet to you) or been hit. Keeps the alert clock. */
export function alerted(a, row, eyeUp = 0.5) {
  const {m} = a, bst = m.bst;
  if (a.ctx.player.dead) { bst.alertT = 0; return false; } // nobody to fight: a creative or spectator player is not hunted
  bst.alertT = Math.max(0, (bst.alertT ?? 0) - a.dt);
  if (m.provoked > 0 || (inRange(a, row.sight) && sees(a, eye(a, eyeUp)))) bst.alertT = ALERT_HOLD;
  return bst.alertT > 0;
}

/** Query. A machine's death: a kill event for the mission steps, and a burst of sparks. */
export const death = (mobs, m) => frontEvents.emit({type: "kill", kind: m.kind, x: m.body.x, z: m.body.z, key: m.spawnKey});

export const SOUNDS = {hurt: "foe_hurt", die: "foe_die"};

function droneEntry(row) {
  return entry(kindOf(row), {
    def: {name: row.name, note: row.note, size: [0.9, 0.5], health: row.health, speed: row.speed, cap: 24, danger: 4, hostile: true, fly: true, leash: 60, weight: 0.3, blood: [0.5, 0.5, 0.55], drops: row.drops, snd: SOUNDS},
    model: () => [
      blk("body", "root", [0.5, 0.16, 0.5], [0, 0.5, 0], "#34383e"), blk("armA", "body", [1.1, 0.05, 0.08], [0, 0.02, 0], "#202226"), blk("armB", "body", [0.08, 0.05, 1.1], [0, 0.02, 0], "#202226"),
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => blk(`rotor${i}`, "body", [0.44, 0.02, 0.44], [sx * 0.55, 0.08, sz * 0.55], "#9aa0a8")),
      blk("eye", "body", [0.14, 0.1, 0.04], [0, 0, -0.27], "#ffb0a0", {glow: true}), blk("gun", "body", [0.06, 0.06, 0.3], [0, -0.1, -0.3], "#15161a"), blk("band", "body", [0.52, 0.04, 0.12], [0, 0.08, 0.1], "#e4e4dc"),
    ],
    ai(a) {
      const {m, toP, dist, ctx} = a, b = m.body, bst = m.bst;
      wake(a, row);
      if (!alerted(a, row)) { hover(a, m.home3); steer(a, 0, 0, {fly: true, face: false}); return drive(a, {gravity: 0, drag: 2.5}); }
      hover(a, ctx.player.y + DRONE.height + Math.sin(m.age * 1.3) * DRONE.bob);
      bst.sideT = (bst.sideT ?? 0) - a.dt;
      if (bst.sideT <= 0) { bst.side = Math.random() < 0.5 ? -1 : 1; bst.sideT = DRONE.side * (0.6 + Math.random() * 0.8); }
      steer(a, dist < DRONE.keep[0] ? toP + Math.PI : dist > DRONE.keep[1] ? toP : toP + bst.side * Math.PI / 2, row.speed, {fly: true, face: false});
      a.face(toP);
      if (m.state === "charge") { if (m.timer <= 0) { bst.shots = DRONE.bolts; go(m, "burst", 0); } }
      else if (m.state === "burst") {
        if (m.timer <= 0) {
          if (bst.shots-- > 0) { sayAt(a, "foe_cast", 0.6); shootAtPlayer(a, {from: eye(a, 0.5), speed: DRONE.speed, damage: DRONE.damage * power(m), look: "pulse", gravity: 0, spread: [0.02, 0.02, 0.02]}); m.timer = DRONE.gap; }
          else go(m, "idle", DRONE.rest);
        }
      } else if (m.timer <= 0) { const t = DRONE.charge * level().aim; go(m, "charge", t); warn(m, t); }
      return drive(a, {gravity: 0, drag: 2.5});
    },
    anim(m, {set, P}) {
      const spin = m.age * 60, charge = m.state === "charge";
      for (let i = 0; i < 4; i++) set(`rotor${i}`, 0, spin * (i % 2 ? 1 : -1), 0);
      if (P.eye) P.eye.scale.set(charge ? 1.6 : 1, charge ? 1.6 : 1, 1);
    },
    death,
  });
}

/** Command. The tank's muzzle spot: out along the barrel toward you. */
const muzzle = (a, toP) => { const b = a.m.body; return [b.x - Math.sin(toP) * 2.6, b.y + 1.5, b.z - Math.cos(toP) * 2.6]; };

function tankEntry(row) {
  return entry(kindOf(row), {
    def: {name: row.name, note: row.note, size: [3.2, 1.9], health: row.health, speed: row.speed, cap: 8, danger: 5, hostile: true, leash: 20, mass: TANK_MASS, blood: [0.4, 0.4, 0.4], drops: row.drops, snd: SOUNDS},
    model: () => [
      blk("hull", "root", [2.4, 0.8, 3.8], [0, 0.78, 0], "#4a5238"), blk("trackL", "root", [0.7, 0.72, 4.2], [-1.5, 0.42, 0], "#2a2a2c"), blk("trackR", "root", [0.7, 0.72, 4.2], [1.5, 0.42, 0], "#2a2a2c"),
      blk("glacis", "hull", [2.2, 0.5, 0.5], [0, 0.12, -1.95], "#3e4630"), blk("turret", "hull", [1.7, 0.62, 1.9], [0, 0.7, 0.1], "#3e4630"), blk("band", "turret", [1.72, 0.1, 0.5], [0, 0.1, 0.45], "#e4e4dc"),
      blk("barrel", "turret", [0.28, 0.28, 2.6], [0, 0.04, -2.2], "#25282a"), blk("muzzle", "barrel", [0.36, 0.36, 0.14], [0, 0, -1.3], "#ff4a30", {glow: true}),
      blk("hatch", "turret", [0.5, 0.12, 0.5], [0.35, 0.36, 0.3], "#2a2e22"), blk("aerial", "turret", [0.05, 1.1, 0.05], [-0.65, 0.8, 0.7], "#15161a"),
    ],
    ai(a) {
      const {m, toP, dist} = a, bst = m.bst;
      wake(a, row);
      if (!alerted(a, row)) { steer(a, 0, 0, {face: false}); return drive(a); }
      a.face(toP);
      steer(a, dist > TANK.keep[1] ? toP : dist < TANK.keep[0] ? toP + Math.PI : toP, dist > TANK.keep[1] ? row.speed : dist < TANK.keep[0] ? row.speed * 0.8 : 0);
      bst.mgT = Math.max(0, (bst.mgT ?? 0) - a.dt);
      if (m.state === "aim") {
        if (m.timer <= 0) { sayAt(a, "foe_cast", 1.3); puff(a, [0.35, 0.35, 0.35], 8, 2, 0.25, 0.9, -0.2, 0.9); shootAtPlayer(a, {from: muzzle(a, toP), speed: TANK.shell, damage: TANK.damage * power(m), look: "shell", gravity: TANK.gravity, blast: TANK.blast}); go(m, "reload", TANK.reload); }
      } else if (m.timer <= 0) { const t = TANK.aim * level().aim; go(m, "aim", t); warn(m, t); }
      if (m.state === "reload" && dist < TANK.mg.near && bst.mgT <= 0) { bst.mgT = TANK.mg.gap; shootAtPlayer(a, {from: [muzzle(a, toP)[0], muzzle(a, toP)[1] + 0.5, muzzle(a, toP)[2]], speed: TANK.mg.speed, damage: TANK.mg.damage * power(m), look: "bolt", gravity: 0, spread: [0.04, 0.04, 0.04]}); }
      return drive(a);
    },
    anim(m, {set, P}) {
      if (P.barrel) P.barrel.position.z = -2.2 + (m.state === "reload" ? Math.max(0, m.timer - 3.1) * 0.5 : 0); // the recoil, easing back over the first half second of the reload
      set("turret", 0, 0, 0);
    },
    death: (mobs, m) => { mobs.hooks.particles.burst([m.body.x, m.body.y + 1, m.body.z], [1, 0.6, 0.2], 40, 5, 0.3, 1.2, -4); death(mobs, m); },
  });
}

/** The machine kinds, for enemies/index.js. */
export const FRONT_MACHINES = {[kindOf(ROW.drone)]: droneEntry(ROW.drone), [kindOf(ROW.tank)]: tankEntry(ROW.tank)};
