/**
 * The gun machines of Act III (act3_loadouts.js ACT3_MACHINES), as enemy plug-in entries built from one table: the armoured car of the convoy ambushes, the Steel Hound (a boss tank that
 * fires twice), the coast gun that lays slow shells on boats and the flak gun of the strongholds. They share the tank's brain (machines.js): they wake when they see you, square up,
 * show a red muzzle for `aim` seconds, then fire a volley of slow shells you can dodge, then reload. Mobile ones keep their distance; fixed ones turn on the spot. The Iron Colossus has
 * its own brain (colossus.js).
 */
import {blk, limb, puff, say as sayAt, shootAtPlayer} from "../enemies/kit.js";
import {entry, go, steer, drive, warn, power} from "../bestiary/kit.js";
import {MACHINE_ROWS, kindOf} from "./loadouts.js";
import {level} from "./difficulty.js";
import {wake, alerted, death, SOUNDS, ARMOUR_KNOCK} from "./machines.js";
import {zoneState} from "./zone_state.js";

const ROW = Object.fromEntries(MACHINE_ROWS.map(r => [r.id, r]));
/** The body's red muzzle glow, and the smoke of a shot. */
const MUZZLE_RED = "#ff4a30", SMOKE = [0.35, 0.35, 0.35];

/**
 * Pure function. The parts of a tank-shaped machine from a colour set and a scale: hull, tracks, glacis, turret, a band, barrel with a glowing muzzle, hatch and aerial.
 * @param {number} k - scale (1 is the Pale Tank) @param {{hull: string, turret: string, band: string}} c
 * @example tankParts(1, {hull: "#4a5238", turret: "#3e4630", band: "#e4e4dc"}).length // 10
 */
export const tankParts = (k, c) => [
  blk("hull", "root", [2.4 * k, 0.8 * k, 3.8 * k], [0, 0.78 * k, 0], c.hull), blk("trackL", "root", [0.7 * k, 0.72 * k, 4.2 * k], [-1.5 * k, 0.42 * k, 0], "#2a2a2c"), blk("trackR", "root", [0.7 * k, 0.72 * k, 4.2 * k], [1.5 * k, 0.42 * k, 0], "#2a2a2c"),
  blk("glacis", "hull", [2.2 * k, 0.5 * k, 0.5 * k], [0, 0.12 * k, -1.95 * k], c.turret), blk("turret", "hull", [1.7 * k, 0.62 * k, 1.9 * k], [0, 0.7 * k, 0.1 * k], c.turret), blk("band", "turret", [1.72 * k, 0.1 * k, 0.5 * k], [0, 0.1 * k, 0.45 * k], c.band),
  blk("barrel", "turret", [0.28 * k, 0.28 * k, 2.6 * k], [0, 0.04 * k, -2.2 * k], "#25282a"), blk("muzzle", "barrel", [0.36 * k, 0.36 * k, 0.14 * k], [0, 0, -1.3 * k], MUZZLE_RED, {glow: true}),
  blk("hatch", "turret", [0.5 * k, 0.12 * k, 0.5 * k], [0.35 * k, 0.36 * k, 0.3 * k], "#2a2e22"), blk("aerial", "turret", [0.05, 1.1 * k, 0.05], [-0.65 * k, 0.8 * k, 0.7 * k], "#15161a"),
];

/** Pure function. The parts of an armoured car: a boxy hull on four wheels, a turret with a hull gun, a red muzzle. */
const apcParts = () => [
  blk("hull", "root", [2.0, 0.9, 3.6], [0, 0.95, 0], "#6a6a58"), blk("nose", "hull", [1.9, 0.5, 0.8], [0, -0.1, -1.9], "#5a5a4a"),
  ...[[-1, -1.2], [1, -1.2], [-1, 1.2], [1, 1.2]].map(([sx, sz], i) => blk(`wheel${i}`, "root", [0.5, 0.8, 0.8], [sx * 1.15, 0.4, sz], "#1e1e20")),
  blk("turret", "hull", [1.1, 0.5, 1.2], [0, 0.65, 0.2], "#5a5a4a"), blk("band", "turret", [1.12, 0.1, 0.3], [0, 0.05, 0.4], "#e4e4dc"),
  blk("barrel", "turret", [0.18, 0.18, 1.8], [0, 0.04, -1.5], "#25282a"), blk("muzzle", "barrel", [0.26, 0.26, 0.12], [0, 0, -0.9], MUZZLE_RED, {glow: true}),
];

/** Pure function. The parts of the coast gun: a concrete base, a rotating mount, a very long barrel with a red muzzle, a shield plate. */
const coastParts = () => [
  blk("base", "root", [3.2, 1.2, 3.2], [0, 0.6, 0], "#6a6e72"), blk("ring", "base", [2.6, 0.3, 2.6], [0, 0.7, 0], "#4a4e52"),
  blk("turret", "base", [1.8, 1.0, 2.0], [0, 1.4, 0.1], "#5a5e62"), blk("shield", "turret", [2.2, 1.2, 0.2], [0, 0.2, -1.0], "#3a3e42"), blk("band", "turret", [1.82, 0.1, 0.4], [0, 0.4, 0.5], "#e4e4dc"),
  blk("barrel", "turret", [0.34, 0.34, 4.4], [0, 0.1, -3.0], "#25282a"), blk("muzzle", "barrel", [0.44, 0.44, 0.16], [0, 0, -2.2], MUZZLE_RED, {glow: true}),
];

/** Pure function. The parts of the flak gun: a round base, a mount and four barrels pointing up and west, a red muzzle on the first. */
const flakParts = () => [
  blk("base", "root", [2.0, 0.5, 2.0], [0, 0.25, 0], "#5a5a4a"), blk("mount", "base", [1.2, 1.0, 1.2], [0, 0.7, 0], "#4a4a3c"), blk("seat", "mount", [0.7, 0.4, 0.6], [0, 0.3, 0.5], "#2a2a22"),
  blk("barrelA", "mount", [0.16, 0.16, 2.2], [-0.3, 0.6, -1.0], "#25282a"), blk("barrelB", "mount", [0.16, 0.16, 2.2], [0.3, 0.6, -1.0], "#25282a"),
  blk("barrelC", "mount", [0.16, 0.16, 2.2], [-0.3, 0.9, -1.0], "#25282a"), blk("barrelD", "mount", [0.16, 0.16, 2.2], [0.3, 0.9, -1.0], "#25282a"), blk("muzzle", "barrelA", [0.24, 0.24, 0.1], [0, 0, -1.1], MUZZLE_RED, {glow: true}),
  blk("band", "base", [2.02, 0.1, 0.5], [0, 0.1, 0.8], "#e4e4dc"),
];

/** Pure function. The parts of the anti-tank gun: a low carriage on two wheels, a shield plate, a long barrel with a red muzzle. */
const atParts = () => [
  blk("carriage", "root", [2.0, 0.5, 2.4], [0, 0.55, 0], "#5a5e4a"), blk("wheelL", "root", [0.3, 0.9, 0.9], [-1.15, 0.45, 0.3], "#1e1e20"), blk("wheelR", "root", [0.3, 0.9, 0.9], [1.15, 0.45, 0.3], "#1e1e20"),
  blk("turret", "carriage", [1.0, 0.6, 1.2], [0, 0.5, 0], "#4a4e3c"), blk("shield", "turret", [1.9, 1.1, 0.14], [0, 0.2, -0.7], "#3a3e32"), blk("band", "turret", [1.02, 0.1, 0.3], [0, 0.35, 0.4], "#e4e4dc"),
  blk("barrel", "turret", [0.2, 0.2, 3.4], [0, 0.1, -2.2], "#25282a"), blk("muzzle", "barrel", [0.3, 0.3, 0.14], [0, 0, -1.7], MUZZLE_RED, {glow: true}),
];

/** Strider legs: the pod's height over the feet, how far out from the pod's axis each hip sits, the upper leg and shin lengths (blocks), the upper leg's splay and the shin's bend (radians), the walk swing. */
const STRIDER = {pod: 9.6, hipRadius: 0.8, upper: 4.6, shin: 5.2, splay: 0.65, bend: -0.45, swing: 0.3, pace: 2.2};
/** The three legs' compass turns (radians): one forward, two behind. */
const STRIDER_LEGS = [0, 2 * Math.PI / 3, -2 * Math.PI / 3];

/**
 * Pure function. The parts of the Pale Strider: a lanky tripod walker, three thin two-jointed legs under a small pod with a long gun on top and a red eye. Every part is a box (voxel style).
 * Leg parts are named hip0..2, shin0..2: striderPose bends them.
 * @example striderParts().filter(p => p.name.startsWith("shin")).length // 3
 */
const striderParts = () => [
  blk("pod", "root", [2.6, 1.8, 2.6], [0, STRIDER.pod, 0], "#3c3c46"), blk("podband", "pod", [2.64, 0.3, 2.64], [0, -0.3, 0], "#d82828"),
  blk("mount", "pod", [1.2, 0.6, 1.2], [0, 1.2, 0], "#2e2e36"), blk("gun", "mount", [0.5, 0.5, 4.2], [0, 0.4, -2.0], "#25282a"), blk("muzzle", "gun", [0.64, 0.64, 0.16], [0, 0, -2.1], MUZZLE_RED, {glow: true}),
  blk("eye", "pod", [1.3, 0.4, 0.1], [0, 0.2, -1.32], MUZZLE_RED, {glow: true}), blk("aerial", "pod", [0.06, 2.4, 0.06], [0.9, 2.1, 0.9], "#15161a"),
  ...STRIDER_LEGS.flatMap((turn, i) => [
    blk(`joint${i}`, "pod", [0.8, 0.8, 0.8], [-Math.sin(turn) * STRIDER.hipRadius, -0.9, -Math.cos(turn) * STRIDER.hipRadius], "#2e2e36"),
    limb(`hip${i}`, `joint${i}`, [0.5, STRIDER.upper, 0.5], [0, 0, 0], "#4a4a54"),
    limb(`shin${i}`, `hip${i}`, [0.36, STRIDER.shin, 0.36], [0, -STRIDER.upper, 0], "#34343e"),
    blk(`foot${i}`, `shin${i}`, [0.9, 0.3, 0.9], [0, -STRIDER.shin, 0], "#22222a"),
  ]),
];

/**
 * Pure function. The leg angles of a Strider at a time: [turn, upper rx, shin rx] per leg. Each leg is turned to its compass heading, splayed out and swung in a tripod gait (the front leg
 * against the two rear legs). `walking` false holds the stance.
 * @example striderPose(0, false)[0] // [0, 0.65, -0.45]
 * @example striderPose(Math.PI / 2 / STRIDER.pace, true)[0][1] > striderPose(0, true)[0][1] // true
 */
export const striderPose = (age, walking) => STRIDER_LEGS.map((turn, i) => {
  const swing = walking ? Math.sin(age * STRIDER.pace) * STRIDER.swing * (i === 0 ? 1 : -1) : 0;
  return [turn, STRIDER.splay + swing, STRIDER.bend - swing * 0.5];
});

/** Command. Sets the pose of a Strider's legs (the creature kit's `set`) from its state. */
function striderAnim(m, {set}) {
  const moving = m.state === "walk" || m.state === "chase" || m.state === "idle" || m.state === "aim" ? Math.hypot(m.body.vx ?? 0, m.body.vz ?? 0) > 0.3 : false;
  striderPose(m.age, moving).forEach(([turn, upper, shin], i) => { set(`joint${i}`, 0, turn, 0); set(`hip${i}`, upper, 0, 0); set(`shin${i}`, shin, 0, 0); });
}

/** The share of its damage an anti-tank gun does to a person on foot (it only answers fire then). */
const ON_FOOT_SHARE = 0.5;

/**
 * The table: size [w, h], the parts, the distances it keeps [near, far] (a fixed gun only uses `far` as its range), seconds of red muzzle before a volley (`aim`), shells in a volley and the gap
 * (s) between them, seconds of reload after, `eye` (optional: blocks over its feet that it sees from, default 0.5), the shell {speed, damage, gravity}, the hull gun {near, gap, damage, speed} or null, whether it moves, and the muzzle's place {len, up}.
 */
export const GUN_SPECS = {
  apc: {size: [2.4, 1.8], parts: apcParts, keep: [14, 38], aim: 0.8, volley: 1, volleyGap: 0, reload: 2.6, shell: {speed: 32, damage: 2.8, gravity: 3}, mg: {near: 34, gap: 0.2, damage: 0.9, speed: 44}, mobile: true, muzzle: {len: 2.0, up: 1.6}},
  tankace: {size: [3.8, 2.4], parts: () => tankParts(1.25, {hull: "#2a2a30", turret: "#22222a", band: "#d82828"}), keep: [20, 60], aim: 1.1, volley: 2, volleyGap: 0.7, reload: 3, shell: {speed: 28, damage: 4.6, gravity: 5}, mg: {near: 26, gap: 0.3, damage: 1.4, speed: 42}, mobile: true, muzzle: {len: 3.3, up: 1.9}},
  coastgun: {size: [3.2, 2.6], parts: coastParts, keep: [0, 130], aim: 1.9, volley: 1, volleyGap: 0, reload: 5, shell: {speed: 44, damage: 5.2, gravity: 7}, mg: null, mobile: false, muzzle: {len: 3.6, up: 2.2}},
  atgun: {size: [2.2, 1.6], parts: atParts, keep: [0, 70], aim: 1.3, volley: 1, volleyGap: 0, reload: 4.2, shell: {speed: 42, damage: 4, gravity: 3}, mg: null, mobile: false, vehiclesOnly: true, muzzle: {len: 2.6, up: 1.3}},
  strider: {size: [3.2, 11], eye: 10, parts: striderParts, anim: striderAnim, keep: [26, 64], aim: 1.4, volley: 3, volleyGap: 0.6, reload: 5, shell: {speed: 34, damage: 4.2, gravity: 5}, mg: {near: 30, gap: 0.3, damage: 1.2, speed: 44}, mobile: true, muzzle: {len: 4.2, up: 10.6}},
  flak: {size: [2.2, 2.2], parts: flakParts, keep: [0, 60], aim: 0.7, volley: 3, volleyGap: 0.18, reload: 1.8, shell: {speed: 36, damage: 1.7, gravity: 2}, mg: null, mobile: false, muzzle: {len: 2.0, up: 2.0}},
};

/** Pure function. Where the muzzle of a machine is when it faces its target: out along the barrel toward it. @example gunMuzzle({x: 0, y: 0, z: 0}, 0, {len: 2, up: 1.5}) // [0, 1.5, -2] */
export const gunMuzzle = (b, toP, {len, up}) => [b.x - Math.sin(toP) * len, b.y + up, b.z - Math.cos(toP) * len];

/** Command. The entry of one gun machine from its row and spec. */
function gunEntry(row, S) {
  return entry(kindOf(row), {
    def: {name: row.name, note: row.note, size: S.size, health: row.health, speed: row.speed, cap: 6, danger: 5, hostile: true, leash: S.mobile ? 40 : 6, weight: ARMOUR_KNOCK, blood: [0.4, 0.4, 0.4], drops: row.drops, snd: SOUNDS},
    model: () => S.parts(),
    anim: S.anim,
    ai(a) {
      const {m, toP, dist} = a, bst = m.bst;
      wake(a, row);
      const fires = !S.vehiclesOnly || zoneState.driving || m.provoked > 0; // an anti-tank gun waits for vehicles, and answers a person who shoots it
      if (!alerted(a, row, S.eye) || !fires) { steer(a, 0, 0, {face: false}); return drive(a); }
      a.face(toP);
      const moves = S.mobile ? (dist > S.keep[1] ? row.speed : dist < S.keep[0] ? row.speed * 0.8 : 0) : 0;
      steer(a, dist < S.keep[0] ? toP + Math.PI : toP, moves, {face: false});
      bst.mgT = Math.max(0, (bst.mgT ?? 0) - a.dt);
      const foot = S.vehiclesOnly && !zoneState.driving ? ON_FOOT_SHARE : 1;
      const shoot = () => {
        sayAt(a, "foe_cast", 1.3); puff(a, SMOKE, 8, 2, 0.25, 0.9, -0.2, 0.9);
        const from = gunMuzzle(m.body, toP, S.muzzle), p = a.ctx.player;
        shootAtPlayer(a, {from, speed: S.shell.speed, damage: S.shell.damage * power(m) * foot, look: "shell", gravity: S.shell.gravity});
        if (S.vehiclesOnly) zoneState.shells.push({lands: a.mobs.time + Math.hypot(p.x - from[0], p.z - from[2]) / S.shell.speed, at: [p.x, p.z]}); // zones_rt.js: a shell that lands on the vehicle hurts its hull
      };
      if (m.state === "aim") {
        if (m.timer <= 0) { shoot(); bst.left = S.volley - 1; if (bst.left > 0) go(m, "volley", S.volleyGap); else go(m, "reload", S.reload); }
      } else if (m.state === "volley") {
        if (m.timer <= 0) { shoot(); bst.left--; if (bst.left > 0) m.timer = S.volleyGap; else go(m, "reload", S.reload); }
      } else if (m.timer <= 0 && dist < S.keep[1] + 20) { const t = S.aim * level().aim; go(m, "aim", t); warn(m, t); }
      if (S.mg && m.state !== "aim" && dist < S.mg.near && bst.mgT <= 0) {
        bst.mgT = S.mg.gap;
        const f = gunMuzzle(m.body, toP, S.muzzle);
        shootAtPlayer(a, {from: [f[0], f[1] + 0.5, f[2]], speed: S.mg.speed, damage: S.mg.damage * power(m), look: "bolt", gravity: 0, spread: [0.04, 0.04, 0.04]});
      }
      return drive(a);
    },
    death: (mobs, m) => { mobs.hooks.particles.burst([m.body.x, m.body.y + 1, m.body.z], [1, 0.6, 0.2], 40, 5, 0.3, 1.2, -4); death(mobs, m); },
  });
}

/** The Act III gun machines by kind, for enemies/index.js (the Colossus is colossus.js). */
export const ACT3_GUN_MACHINES = Object.fromEntries(Object.entries(GUN_SPECS).map(([id, S]) => [kindOf(ROW[id]), gunEntry(ROW[id], S)]));
