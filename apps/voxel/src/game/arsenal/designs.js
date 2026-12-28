/**
 * The arsenal: weapons of this game's own design, and the pure maths they run on (no THREE, no game state, so the tests run in node).
 *
 *   Rivet Bow       a heavy crossbow; its bolt carries a struck creature to the wall or tree behind and nails it there.
 *   Seeker Tube     a rocket that steers toward whatever is under the crosshair while it flies.
 *   Skip Mortar     a shell that skips along the ground, then bursts into bomblets that scatter and pop.
 *   Glint Beam      a steady beam while the trigger is held; it burns what it touches and bounces off mirrors.
 *   Volt Lance      hold to charge, let go to fire a bolt of light; a full charge passes through several creatures.
 *   Heave Gauntlet  right click lifts a creature or a loose block and holds it in the air; left click throws it, or shoves when empty.
 *   Burst Grenade   thrown by hand; it bounces and blows after a fuse.
 *   Sticky Grenade  thrown by hand; it sticks to the block or creature it touches and blows after a fuse.
 *   Bouncy Grenade  thrown by hand; it keeps most of its speed at every bounce, so it ricochets round corners and blows after a long fuse.
 *
 * Damage is in health points (the player has 20), speeds in blocks per second, times in seconds.
 */

/**
 * Ammunition. `per`: how many one recipe makes; `stack`: the most in one pack slot.
 * A power cell holds a few seconds of beam (`glint_beam.cellSeconds`) or a few lance shots (`volt_lance.shotsPerCell`).
 */
export const ARSENAL_AMMO = {
  heavy_bolt: {name: "Heavy Bolt", stack: 32, c1: "#9aa0a8", c2: "#c84a3a", desc: "An iron bolt for the rivet bow. Pick it up again."},
  seeker_rocket: {name: "Seeker Rocket", stack: 8, c1: "#d6dade", c2: "#ff8a3a", desc: "A small rocket that follows your aim."},
  cluster_shell: {name: "Cluster Shell", stack: 12, c1: "#5a6a3a", c2: "#e8c93e", desc: "A mortar shell full of bomblets."},
  power_cell: {name: "Power Cell", stack: 16, c1: "#3a8aa0", c2: "#9ff5ff", desc: "Stored light for beam and lance."},
};

/**
 * Weapon designs. Fields by `kind`:
 *   bolt:    dmg, speed, gravity, reload (s between shots), pinReach (blocks behind the creature searched for a surface), pinTime (s a living creature stays nailed)
 *   rocket:  dmg, speed, turn (most radians per second it can steer), blast (radius), arm (s before it starts to steer)
 *   cluster: dmg, speed, gravity, bounces, bounce (speed kept per skip), bomblets, bombletSpeed, bombletBlast, bombletDmg
 *   beam:    dps, range, cellSeconds, reflections (mirror bounces)
 *   charge:  dmg [least, full], charge (s to full), speed, pierce (creatures passed at full charge), shotsPerCell
 *   kinetic: reach, hold (blocks in front where the load floats), throwSpeed, shove, shoveReach, impact (damage per block/s of impact speed)
 *   grenade: speed, gravity, fuse, blast, dmg, bounce (speed kept per bounce), stick (true: it clings to the first block or creature it touches)
 * Common: name, ammo (item key or null), cooldown, zoom (field-of-view multiplier while raised), pose (hand pose), sfx, light (dynamic light level of its shot), desc.
 */
export const BASE_WEAPONS = {
  rivet_bow: {name: "Rivet Bow", kind: "bolt", ammo: "heavy_bolt", dmg: 14, speed: 74, gravity: 6, reload: 1.05, cooldown: 1.05, pinReach: 7, pinTime: 6, zoom: 0.62, pose: "arsenal_long", sfx: "ars_bow",
    desc: "A heavy crossbow. Its bolt nails a creature to the wall."},
  seeker_tube: {name: "Seeker Tube", kind: "rocket", ammo: "seeker_rocket", dmg: 18, speed: 26, turn: 3.4, blast: 3, arm: 0.12, cooldown: 1.3, zoom: 0.8, pose: "arsenal_tube", sfx: "ars_seeker", light: 9,
    desc: "Its rocket turns toward whatever you aim at while it flies."},
  skip_mortar: {name: "Skip Mortar", kind: "cluster", ammo: "cluster_shell", dmg: 8, speed: 24, gravity: 18, bounces: 3, bounce: 0.6, bomblets: 6, bombletSpeed: 7, bombletBlast: 1.6, bombletDmg: 7, cooldown: 1.2, zoom: 0.85, pose: "arsenal_tube", sfx: "ars_mortar",
    desc: "Lobs a shell that skips three times, then bursts into six bomblets."},
  glint_beam: {name: "Glint Beam", kind: "beam", ammo: "power_cell", dps: 22, range: 64, cellSeconds: 4, reflections: 4, cooldown: 0, zoom: 0.88, pose: "arsenal_hand", sfx: "ars_beam", light: 10,
    desc: "Hold to fire a steady beam. It burns and bounces off mirrors."},
  volt_lance: {name: "Volt Lance", kind: "charge", ammo: "power_cell", dmg: [6, 34], charge: 1.1, speed: 95, pierce: 3, shotsPerCell: 3, cooldown: 0.25, zoom: 0.75, pose: "arsenal_long", sfx: "ars_lance", light: 8,
    desc: "Hold to charge, release to fire. A full charge pierces three creatures."},
  heave_gauntlet: {name: "Heave Gauntlet", kind: "kinetic", ammo: null, reach: 14, hold: 2.6, throwSpeed: 30, shove: 13, shoveReach: 5, impact: 0.9, cooldown: 0.35, zoom: 1, pose: "arsenal_glove", sfx: "ars_heave",
    desc: "Right click lifts a creature or loose block. Left click throws it."},
  burst_grenade: {name: "Burst Grenade", kind: "grenade", ammo: null, speed: 17, gravity: 20, fuse: 2.4, blast: 2.8, dmg: 16, bounce: 0.38, cooldown: 0.6, zoom: 1, pose: "arsenal_throw", sfx: "ars_toss",
    desc: "Left click throws it. It bounces and blows after a moment."},
};

/**
 * Weapons added after the first release. Their items register at the very end of items.js (`registerLateArsenalItems`), so saved item ids never move.
 * The sticky grenade has the shorter blast and the longer fuse: it is for placing, not for throwing at a crowd.
 */
export const LATE_WEAPONS = {
  sticky_grenade: {name: "Sticky Grenade", kind: "grenade", stick: true, ammo: null, speed: 15, gravity: 20, fuse: 3, blast: 2.4, dmg: 14, bounce: 0, cooldown: 0.6, zoom: 1, pose: "arsenal_throw", sfx: "ars_toss",
    desc: "Left click throws it. It sticks to walls and creatures, then blows."},
  bouncy_grenade: {name: "Bouncy Grenade", kind: "grenade", ammo: null, speed: 16, gravity: 16, fuse: 4.5, blast: 2.2, dmg: 12, bounce: 0.88, cooldown: 0.6, zoom: 1, pose: "arsenal_throw", sfx: "ars_toss",
    desc: "Left click throws it. It bounces on and on, then blows late."},
};

/**
 * The weapon of the meteor storms. Its item registers in meteors/blockdefs.js `defineMeteorItems` (after the Asteroid Ingot its recipe needs), so saved item ids never move.
 *   Asteroid Laser  a quick light pulse: a short charge (hold a moment), a fast bolt that passes through two creatures; burns power cells like the lance (recipe in meteors/blockdefs.js).
 */
export const METEOR_WEAPONS = {
  asteroid_laser: {name: "Asteroid Laser", kind: "charge", ammo: "power_cell", dmg: [10, 17], charge: 0.22, speed: 150, pierce: 2, shotsPerCell: 8, cooldown: 0.18, zoom: 0.8, pose: "arsenal_long", sfx: "ars_lance", light: 9,
    desc: "Hold, then release: a fast pulse of light. Eight shots a cell."},
};

/** Every weapon design by item key. */
export const WEAPONS = {...BASE_WEAPONS, ...LATE_WEAPONS, ...METEOR_WEAPONS};

/** Pure function. Whether an item key is an arsenal weapon. @example isArsenalWeapon("rivet_bow") // true */
export const isArsenalWeapon = key => key in WEAPONS;

/**
 * Pure function. Turns a velocity toward a target by at most `maxTurn` radians, keeping its speed (a seeker rocket's steering).
 *
 * @param {number[]} vel - [x, y, z]
 * @param {number[]} toTarget - [x, y, z] from the rocket to the target (any length)
 * @param {number} maxTurn - radians this step
 * @returns {number[]} new velocity, same length as vel
 *
 * @example steer([10, 0, 0], [0, 0, 5], Math.PI / 2).map(v => Math.round(v * 1000) / 1000) // [0, 0, 10]
 * @example steer([10, 0, 0], [0, 0, 5], Math.PI / 4).map(v => Math.round(v * 1000) / 1000) // [7.071, 0, 7.071]
 */
export function steer(vel, toTarget, maxTurn) {
  const speed = Math.hypot(...vel), tl = Math.hypot(...toTarget);
  if (speed === 0 || tl === 0) return [...vel];
  const a = vel.map(v => v / speed), b = toTarget.map(v => v / tl);
  const cos = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), angle = Math.acos(cos);
  if (angle <= maxTurn) return b.map(v => v * speed);
  // rotate a toward b by maxTurn in their common plane: a cos t + w sin t, w = the part of b at right angles to a
  const w = b.map((v, i) => v - a[i] * cos), wl = Math.hypot(...w);
  if (wl < 1e-9) return [...vel];  // straight away from the target: any turn is as good; keep flying
  return a.map((v, i) => (v * Math.cos(maxTurn) + w[i] / wl * Math.sin(maxTurn)) * speed);
}

/**
 * Pure function. Damage of a lance shot by how long it charged: from the least to the full damage, linear in the charge share.
 *
 * @example chargeDamage({dmg: [6, 34], charge: 1.1}, 0) // 6
 * @example chargeDamage({dmg: [6, 34], charge: 1.1}, 0.55) // 20
 * @example chargeDamage({dmg: [6, 34], charge: 1.1}, 3) // 34
 */
export const chargeDamage = (w, held) => w.dmg[0] + (w.dmg[1] - w.dmg[0]) * Math.min(1, held / w.charge);

/**
 * Pure function. Directions for bomblets bursting from a shell: evenly round a ring, tipped up, with a little jitter from `rand` (0..1 numbers).
 *
 * @param {number} n - how many
 * @param {number} speed - blocks per second
 * @param {() => number} rand - random numbers 0..1
 * @returns {number[][]} velocities [x, y, z]
 *
 * @example burstVelocities(4, 10, () => 0.5).map(v => v.map(c => Math.round(c))) // [[7, 7, 0], [0, 7, 7], [-7, 7, 0], [0, 7, -7]]
 */
export function burstVelocities(n, speed, rand) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const yaw = (i / n + (rand() - 0.5) * 0.3 / n) * Math.PI * 2, tip = Math.PI / 4 + (rand() - 0.5) * 0.4;
    out.push([Math.cos(yaw) * Math.cos(tip) * speed, Math.sin(tip) * speed, Math.sin(yaw) * Math.cos(tip) * speed]);
  }
  return out;
}

/**
 * Pure function. Where a grenade clinging to a creature is: the creature's feet plus the offset it struck at.
 *
 * @param {{x: number, y: number, z: number}} body - the creature's body (feet position)
 * @param {number[]} offset - [x, y, z] from the feet to where the grenade stuck
 * @returns {number[]} [x, y, z]
 *
 * @example clingPosition({x: 10, y: 4, z: -2}, [0.2, 0.9, 0]) // [10.2, 4.9, -2]
 */
export const clingPosition = (body, offset) => [body.x + offset[0], body.y + offset[1], body.z + offset[2]];

/**
 * Pure function. The velocity after a bounce off a surface with unit normal `n`, keeping `keep` of the speed.
 *
 * @example bounceOff([3, -4, 0], [0, 1, 0], 0.5) // [1.5, 2, 0]
 */
export function bounceOff(vel, n, keep) {
  const along = vel[0] * n[0] + vel[1] * n[1] + vel[2] * n[2];
  return vel.map((v, i) => (v - 2 * along * n[i]) * keep);
}

/**
 * Pure function. Where a pinned creature hangs: its body pressed against the surface the bolt struck (body centre half its width out along
 * the surface normal), at the height that keeps the bolt where it went into the body.
 *
 * @param {number[]} surface - point on the block face the bolt struck [x, y, z]
 * @param {number[]} normal - unit face normal [x, y, z] (out of the block)
 * @param {number} hitHeight - how far above the creature's feet the bolt struck it
 * @param {{w: number, h: number}} size - the creature's body width and height
 * @returns {number[]} feet position [x, y, z]
 *
 * @example pinPosition([10, 5.2, 3], [-1, 0, 0], 0.8, {w: 0.6, h: 1.8}) // [9.7, 4.4, 3]
 * @example pinPosition([0, 4, 0], [0, 1, 0], 0.5, {w: 0.6, h: 1}) // [0, 4, 0]: shot into the floor, it lies on it
 */
export function pinPosition(surface, normal, hitHeight, size) {
  if (normal[1] > 0.5) return [surface[0], surface[1], surface[2]];
  if (normal[1] < -0.5) return [surface[0], surface[1] - size.h, surface[2]];
  return [surface[0] + normal[0] * size.w / 2, surface[1] - hitHeight, surface[2] + normal[2] * size.w / 2];
}

/**
 * Pure function. A mirror reflection of a direction off a surface with unit normal `n`.
 * @example reflect([1, 0, -1], [0, 0, 1]) // [1, 0, 1]
 */
export const reflect = (d, n) => bounceOff(d, n, 1);
