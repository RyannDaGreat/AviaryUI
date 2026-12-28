/**
 * How each kind of Tank Arena shot moves, one flight step at a time: plain shells, the splitting cluster, the roller that runs along the
 * ground, the digger that tunnels to a tank, the homing missile, the marker that calls stones down, the blink shell, and the falling stones.
 * Each step function is a Command on the match `m` (it moves the shot, changes the ground, emits events) and ends a shot by setting
 * `s.alive = false` (usually through `m.impact`). Shots: {kind, w (weapon), owner (tank), pos, vel, gravity, wind, age, ...state}.
 */
import {stepFlight} from "./ballistics.js";
import {surfaceAt, carve, isSolid} from "./terraform.js";

/** Splits of the cascade: yaw step between the three pieces (radians) at each split, and the fall speed (blocks/s) that sets off the second split. */
const SPLIT_YAW = [0.32, 0.17], SECOND_SPLIT_FALL = 9;
/** Roller: share of the landing speed it keeps, its start speed range (blocks/s), speed gained per block of drop, friction (blocks/s^2), tallest step it rolls up, the most seconds it rolls, the speed under which it stops, blocks between furrow cuts. */
const ROLL = {keep: 0.45, min: 4, max: 14, perDrop: 9, friction: 2.5, climb: 1.1, life: 8, stop: 0.8, cut: 0.6};
/** Digger: depth under the surface (blocks), speed (blocks/s), tunnel radius, the most seconds it digs, blocks between dust puffs, and how near (flat blocks) the tank's middle it must be to burst under it (inside the hull's half width). */
const DIG = {depth: 3, speed: 9, r: 1.25, life: 7, puff: 1.2, under: 2};
/** Seconds during which a new shot cannot hit the tank that fired it (it leaves the barrel inside the turret's reach). */
const OWN_GRACE = 0.3;
/** Seconds between roll and dig sounds. */
const SOUND_PERIOD = 0.3;

/**
 * Command. A ballistic step with hits: returns {tank} or {ground} when the shot hit something, null when it flies on (or was lost).
 */
function fly(m, s, dt) {
  stepFlight(s, m.wind, dt);
  const tank = m.tankAt(s.pos, s.age < OWN_GRACE ? s.owner : null);
  if (tank) return {tank};
  if (isSolid(m.env, Math.floor(s.pos[0]), Math.floor(s.pos[1]), Math.floor(s.pos[2]))) return {ground: true};
  if (m.outOfBounds(s.pos)) { s.alive = false; m.emit("lost", {shot: s}); }
  return null;
}

/** Pure function. A horizontal velocity turned by an angle (radians) about the vertical axis, vertical part kept. @example turned([1, 2, 0], Math.PI).map(Math.round) // [-1, 2, -0] */
export const turned = ([vx, vy, vz], a) => [vx * Math.cos(a) + vz * Math.sin(a), vy, -vx * Math.sin(a) + vz * Math.cos(a)];

/** Pure function. A unit horizontal direction of a velocity, or null when it barely moves sideways. @example flatDir([3, 9, 4]) // [0.6, 0.8] */
export const flatDir = v => { const h = Math.hypot(v[0], v[2]); return h < 1e-3 ? null : [v[0] / h, v[2] / h]; };

/**
 * Pure function. A vector turned toward another by at most `maxAngle` radians, keeping its length.
 * @example steer([1, 0, 0], [0, 1, 0], Math.PI).map(v => Math.round(v * 100) / 100) // [0, 1, 0]
 */
export function steer(v, want, maxAngle) {
  const len = Math.hypot(...v), wl = Math.hypot(...want);
  if (len < 1e-6 || wl < 1e-6) return [...v];
  const a = v.map(c => c / len), b = want.map(c => c / wl), dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), angle = Math.acos(dot);
  if (angle <= maxAngle) return b.map(c => c * len);
  const t = maxAngle / angle, mix = a.map((c, i) => c * (1 - t) + b[i] * t), ml = Math.hypot(...mix);
  return mix.map(c => c / ml * len);
}

/** Command. A plain shell (and a falling stone): flies until it hits. */
function shell(m, s, dt) {
  const hit = fly(m, s, dt);
  if (hit) m.impact(s, [...s.pos], hit.tank ?? null);
}

/** Command. The cascade: splits in three at the top of its arc, and each piece again once it falls fast; the last pieces land as shells. */
function split(m, s, dt) {
  const stage = s.stage ?? 0;
  if ((stage === 0 && s.vel[1] <= 0) || (stage === 1 && s.vel[1] < -SECOND_SPLIT_FALL)) {
    for (const k of [-1, 0, 1]) m.addShot({...s, vel: turned(s.vel, k * SPLIT_YAW[stage]).map((c, i) => i === 1 ? c : c * (1 + 0.06 * k)), pos: [...s.pos], stage: stage + 1, age: s.age});
    s.alive = false;
    m.emit("split", {shot: s, pos: [...s.pos]});
    return;
  }
  shell(m, s, dt);
}

/** Command. The roller: flies, then rolls on the ground cutting a furrow, faster downhill; bursts on a tank, at a wall, or when it stops. */
function roller(m, s, dt) {
  if (s.mode !== "roll") {
    const hit = fly(m, s, dt);
    if (hit?.tank) { m.impact(s, [...s.pos], hit.tank); return; }
    if (!hit) return;
    const g = surfaceAt(m.env, s.pos[0], s.pos[2], s.pos[1] + 2, 8);
    s.dir = flatDir(s.vel) ?? [1, 0];
    s.speed = Math.max(ROLL.min, Math.min(ROLL.max, Math.hypot(s.vel[0], s.vel[2]) * ROLL.keep));
    s.pos = [s.pos[0], Number.isFinite(g) ? g : s.pos[1], s.pos[2]];
    s.mode = "roll"; s.rolled = 0; s.cutAt = 0; s.tick = 0; s.rollAge = 0;
    m.emit("roll", {shot: s});
    return;
  }
  s.rollAge += dt; s.tick -= dt;
  const ax = s.pos[0] + s.dir[0] * s.speed * dt, az = s.pos[2] + s.dir[1] * s.speed * dt;
  const g = surfaceAt(m.env, ax, az, s.pos[1] + 2, 10);
  if (!Number.isFinite(g)) { s.mode = "fly"; s.vel = [s.dir[0] * s.speed, 0, s.dir[1] * s.speed]; return; } // off a cliff: it flies again
  if (g - s.pos[1] > ROLL.climb) { m.impact(s, [...s.pos], null); return; }
  s.speed = Math.max(0, s.speed + (s.pos[1] - g) * ROLL.perDrop - ROLL.friction * dt);
  s.rolled += Math.hypot(ax - s.pos[0], az - s.pos[2]);
  s.pos = [ax, g, az];
  if (s.rolled - s.cutAt >= ROLL.cut) { s.cutAt = s.rolled; carve(m.env, [ax, g - 0.5, az], 0.9); }
  if (s.tick <= 0) { s.tick = SOUND_PERIOD; m.emit("rolling", {shot: s}); }
  const tank = m.tankAt([ax, g + 0.5, az], s.rollAge < OWN_GRACE ? s.owner : null, 0.6);
  if (tank) { m.impact(s, [ax, g + 0.5, az], tank); return; }
  if (s.rollAge > ROLL.life || s.speed < ROLL.stop) m.impact(s, [ax, g + 0.5, az], null);
}

/** Command. The digger: flies, then tunnels toward the nearest enemy 3 blocks under the ground and bursts up beneath it. */
function digger(m, s, dt) {
  if (s.mode !== "dig") {
    const hit = fly(m, s, dt);
    if (hit?.tank) { m.impact(s, [...s.pos], hit.tank); return; }
    if (!hit) return;
    s.target = m.nearestEnemy(s.owner, s.pos);
    if (!s.target) { m.impact(s, [...s.pos], null); return; }
    s.mode = "dig"; s.digAge = 0; s.puffAt = 0; s.dug = 0; s.tick = 0;
    m.emit("dig", {shot: s});
    return;
  }
  s.digAge += dt; s.tick -= dt;
  const t = s.target, dx = t.pos[0] - s.pos[0], dz = t.pos[2] - s.pos[2], d = Math.hypot(dx, dz);
  if (d < DIG.under || s.digAge > DIG.life || !t.alive) {
    const top = surfaceAt(m.env, s.pos[0], s.pos[2], s.pos[1] + 12, 16), under = d < DIG.under + 0.5 && t.alive;
    m.impact(s, under ? [s.pos[0], t.pos[1] - 0.3, s.pos[2]] : [s.pos[0], Number.isFinite(top) ? top : s.pos[1], s.pos[2]], under ? t : null);
    return;
  }
  const step = Math.min(d, DIG.speed * dt), x = s.pos[0] + dx / d * step, z = s.pos[2] + dz / d * step;
  const top = surfaceAt(m.env, x, z, s.pos[1] + DIG.depth + 6, 14);
  s.pos = [x, Number.isFinite(top) ? Math.min(top, t.pos[1]) - DIG.depth : s.pos[1], z];
  s.dug += step;
  if (s.dug - s.puffAt >= DIG.puff * 0.5) carve(m.env, s.pos, DIG.r);
  if (s.dug - s.puffAt >= DIG.puff) { s.puffAt = s.dug; m.emit("digging", {shot: s, top: Number.isFinite(top) ? [x, top, z] : null, sound: s.tick <= 0}); if (s.tick <= 0) s.tick = SOUND_PERIOD; }
}

/** Command. The homing missile: a shell until the top of its arc, then it locks on the nearest enemy, turns toward it and speeds up. */
function homing(m, s, dt) {
  if (!s.target && s.vel[1] <= 0) {
    s.target = m.nearestEnemy(s.owner, s.pos);
    if (s.target) { s.gravity = 0; s.wind = 0; m.emit("lock", {shot: s, target: s.target}); } // a rocket from here on: it flies where it steers
  }
  if (!s.target || !s.target.alive) { shell(m, s, dt); return; }
  const t = s.target, aim = [t.pos[0] - s.pos[0], t.pos[1] + 1.5 - s.pos[1], t.pos[2] - s.pos[2]];
  s.vel = steer(s.vel, aim, s.w.turn * dt);
  const speed = Math.hypot(...s.vel), faster = Math.min(s.w.top, speed + s.w.accel * dt) / (speed || 1);
  s.vel = s.vel.map(c => c * faster);
  const hit = fly(m, s, dt);
  if (hit) m.impact(s, [...s.pos], hit.tank ?? null);
}

/** Command. The marker: a shell that, where it lands, calls the stones down a moment later (match.js `callStones`). */
function marker(m, s, dt) {
  const hit = fly(m, s, dt);
  if (hit) { s.alive = false; m.callStones(s, [...s.pos]); }
}

/** Command. The blink shell: where it lands, its tank jumps there if it fits. */
function blink(m, s, dt) {
  const hit = fly(m, s, dt);
  if (hit) { s.alive = false; m.blink(s.owner, [...s.pos]); }
}

/** Step function of each shot kind. */
export const SHOT_STEPS = {shell, stone: shell, split, roller, digger, homing, marker, blink};
